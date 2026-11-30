import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fal } from '@fal-ai/client';
import { CostTracker, loadConfig, requireKey, type Broll } from '@magic-video/core';
import { REPO_ROOT, savePlan, type Project } from './project.js';

/** Endpoints chosen for B-roll: a still first (cheap, approvable), then image-to-video. */
export const STILL_ENDPOINT = 'fal-ai/flux-pro/v1.1';
export const VIDEO_ENDPOINT = 'fal-ai/kling-video/v3/pro/image-to-video';

const STILL_SIZE = { width: 1536, height: 864 };

type KlingDuration = '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | '11' | '12' | '13' | '14' | '15';

interface Price {
  unitPrice: number;
  unit: string;
}

/** Live price from fal's platform API (GET /v1/models/pricing). */
async function fetchPrice(endpointId: string, key: string): Promise<Price> {
  const res = await fetch(`https://api.fal.ai/v1/models/pricing?endpoint_id=${encodeURIComponent(endpointId)}`, {
    headers: { Authorization: `Key ${key}` },
  });
  if (!res.ok) throw new Error(`fal pricing lookup failed for ${endpointId}: HTTP ${res.status}`);
  const body = (await res.json()) as { prices?: { unit_price: number; unit: string }[] };
  const p = body.prices?.[0];
  if (!p) throw new Error(`fal returned no price for ${endpointId}`);
  return { unitPrice: p.unit_price, unit: p.unit };
}

/** Converts a unit price to dollars for this request, based on what the unit measures. */
export function estimateUsd(price: Price, { megapixels = 1, seconds = 1 }: { megapixels?: number; seconds?: number }): number {
  const unit = price.unit.toLowerCase();
  if (unit.includes('megapixel')) return price.unitPrice * megapixels;
  if (unit.includes('second')) return price.unitPrice * seconds;
  return price.unitPrice; // per image / per video
}

const hashOf = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

async function download(url: string, dest: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed (${res.status}) for ${dest}`);
  mkdirSync(join(dest, '..'), { recursive: true });
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

interface Ctx {
  project: Project;
  tracker: CostTracker;
  key: string;
  dryRun: boolean;
}

function context(project: Project, dryRun: boolean): Ctx {
  const cfg = loadConfig(REPO_ROOT);
  const key = requireKey(cfg.falKey, 'FAL_KEY');
  fal.config({ credentials: key });
  return { project, key, dryRun, tracker: new CostTracker(cfg.runSpendCapUsd, join(project.workDir, 'costs.jsonl')) };
}

/** Skips work whose output exists and was made from identical inputs (so re-runs never re-bill). */
function cachedFor(output: string, input: unknown): boolean {
  const sidecar = `${output}.json`;
  return existsSync(output) && existsSync(sidecar) && (JSON.parse(readFileSync(sidecar, 'utf8')) as { hash: string }).hash === hashOf(input);
}

function writeSidecar(output: string, input: unknown, requestId: string, usd: number): void {
  writeFileSync(`${output}.json`, JSON.stringify({ hash: hashOf(input), requestId, usd, at: new Date().toISOString() }, null, 2));
}

async function makeStill(ctx: Ctx, b: Broll): Promise<void> {
  const rel = `work/broll/${b.id}.png`;
  const out = join(ctx.project.dir, rel);
  const input = { prompt: b.imagePrompt, image_size: STILL_SIZE, seed: seedFor(b.id), num_images: 1, output_format: 'png' as const, safety_tolerance: '2' as const };
  if (cachedFor(out, input)) return console.log(`${b.id}: still cached, no charge`);

  const price = await fetchPrice(STILL_ENDPOINT, ctx.key);
  const usd = estimateUsd(price, { megapixels: (STILL_SIZE.width * STILL_SIZE.height) / 1e6 });
  console.log(`${b.id}: still via ${STILL_ENDPOINT} ~ $${usd.toFixed(3)} (${price.unitPrice}/${price.unit})`);
  if (ctx.dryRun) return;

  ctx.tracker.reserve({ provider: 'fal', operation: `still:${b.id}`, usd });
  const result = await fal.subscribe(STILL_ENDPOINT, { input });
  const url = (result.data as { images: { url: string }[] }).images[0]?.url;
  if (!url) throw new Error(`${b.id}: fal returned no image`);
  await download(url, out);
  writeSidecar(out, input, result.requestId, usd);
  b.stillPath = rel;
  b.status = 'still-ready';
  savePlan(ctx.project);
}

async function makeClip(ctx: Ctx, b: Broll): Promise<void> {
  if (!b.stillPath) throw new Error(`${b.id}: no approved still to animate`);
  const rel = `work/broll/${b.id}.mp4`;
  const out = join(ctx.project.dir, rel);
  const stillFile = join(ctx.project.dir, b.stillPath);
  const stillHash = createHash('sha256').update(readFileSync(stillFile)).digest('hex').slice(0, 16);
  const durationArg = String(b.clipSeconds) as KlingDuration; // schema limits clipSeconds to 3-15
  const input = { prompt: b.motionPrompt, duration: durationArg, generate_audio: false, stillHash };
  if (cachedFor(out, input)) return console.log(`${b.id}: clip cached, no charge`);

  const price = await fetchPrice(VIDEO_ENDPOINT, ctx.key);
  const usd = estimateUsd(price, { seconds: b.clipSeconds });
  console.log(`${b.id}: ${b.clipSeconds}s clip via ${VIDEO_ENDPOINT} ~ $${usd.toFixed(2)} (${price.unitPrice}/${price.unit})`);
  if (ctx.dryRun) return;

  ctx.tracker.reserve({ provider: 'fal', operation: `clip:${b.id}`, usd });
  const imageUrl = await fal.storage.upload(new Blob([readFileSync(stillFile)], { type: 'image/png' }));
  const result = await fal.subscribe(VIDEO_ENDPOINT, {
    input: { start_image_url: imageUrl, prompt: b.motionPrompt, duration: durationArg, generate_audio: false },
  });
  const url = (result.data as { video: { url: string } }).video.url;
  await download(url, out);
  writeSidecar(out, input, result.requestId, usd);
  b.clipPath = rel;
  b.status = 'clip-ready';
  savePlan(ctx.project);
}

function seedFor(id: string): number {
  return parseInt(hashOf(id).slice(0, 7), 16);
}

/** Generates stills for B-roll that has none yet. */
export async function brollStills(project: Project, dryRun: boolean): Promise<void> {
  const ctx = context(project, dryRun);
  for (const b of project.plan.broll) if (!b.stillPath || b.status === 'proposed') await makeStill(ctx, b);
  console.log(`spent this run: $${ctx.tracker.totalUsd.toFixed(3)}`);
}

/** Animates only stills a human has approved (status "approved" in plan.json). */
export async function brollClips(project: Project, dryRun: boolean): Promise<void> {
  const ctx = context(project, dryRun);
  const approved = project.plan.broll.filter((b) => b.status === 'approved' || b.status === 'clip-ready');
  if (approved.length === 0) throw new Error('No approved stills. Set status to "approved" in plan.json after reviewing the stills.');
  for (const b of approved) await makeClip(ctx, b);
  console.log(`spent this run: $${ctx.tracker.totalUsd.toFixed(3)}`);
}
