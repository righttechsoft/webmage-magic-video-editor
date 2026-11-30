import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CostTracker, loadConfig, requireKey } from '@magic-video/core';
import { REPO_ROOT } from './project.js';

/**
 * `projects/<name>/narration.json`: generate a voice-only narration with ElevenLabs, one audio file per script section
 * (the `## N. Title` headings of a markdown script). Works before a plan.json exists.
 */
interface NarrationConfig {
  /** Markdown script, relative to the project folder. Text after the first `---` line; `##` headings split sections. */
  script: string;
  voiceId: string;
  /** e.g. eleven_v4; the voice must be fine-tuned on it (professional clones train per model). */
  model: string;
  /** Optional voice_settings; omitted means the voice's own saved settings. */
  voiceSettings?: Record<string, number | boolean>;
  /** Dollars per 1,000 characters, for the spend cap. Subscription characters cost nothing extra; this is a ceiling. */
  usdPer1kChars?: number;
}

interface Section {
  index: number;
  title: string;
  text: string;
}

export function scriptSections(markdown: string): Section[] {
  const body = markdown.split(/^---\s*$/m).slice(1).join('\n');
  return body
    .split(/^## /m)
    .slice(1)
    .map((chunk) => {
      const [heading = '', ...rest] = chunk.split('\n');
      const m = /^(\d+)\.\s*(.*)$/.exec(heading.trim());
      return { index: Number(m?.[1] ?? NaN), title: (m?.[2] ?? heading).trim(), text: rest.join('\n').trim() };
    })
    .filter((s) => s.text && Number.isFinite(s.index));
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A section's file name without extension, e.g. `03-meet-the-team`. */
export const narrationBaseName = (s: { index: number; title: string }): string => `${String(s.index).padStart(2, '0')}-${slug(s.title)}`;
const hashOf = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

/** Character timings to word timings, in the transcript shape the rest of the pipeline reads. */
export function wordsFromAlignment(a: Alignment): { word: string; start: number; end: number }[] {
  const words: { word: string; start: number; end: number }[] = [];
  let cur: { word: string; start: number; end: number } | undefined;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = undefined;
      return;
    }
    const start = a.character_start_times_seconds[i] ?? 0;
    const end = a.character_end_times_seconds[i] ?? start;
    if (cur) {
      cur.word += ch;
      cur.end = end;
    } else cur = { word: ch, start, end };
  });
  if (cur) words.push(cur);
  return words;
}

/** vedit narrate <project> [--sections 1,3] [--dry-run] */
export async function narrate(projectName: string, flags: string[]): Promise<void> {
  const dir = join(REPO_ROOT, 'projects', projectName);
  const cfgPath = join(dir, 'narration.json');
  if (!existsSync(cfgPath)) throw new Error(`No narration.json in ${dir}`);
  const ncfg = JSON.parse(readFileSync(cfgPath, 'utf8')) as NarrationConfig;
  const all = scriptSections(readFileSync(join(dir, ncfg.script), 'utf8'));
  const pick = flags[flags.indexOf('--sections') + 1];
  const wanted = flags.includes('--sections') && pick ? new Set(pick.split(',').map(Number)) : undefined;
  const sections = wanted ? all.filter((s) => wanted.has(s.index)) : all;
  if (!sections.length) throw new Error('No script sections matched');
  const dryRun = flags.includes('--dry-run');

  const cfg = loadConfig(REPO_ROOT);
  const key = requireKey(cfg.elevenlabsApiKey, 'ELEVENLABS_API_KEY');
  const outDir = join(dir, 'work', 'narration');
  mkdirSync(outDir, { recursive: true });
  const tracker = new CostTracker(cfg.runSpendCapUsd, join(dir, 'work', 'costs.jsonl'));
  const rate = ncfg.usdPer1kChars ?? 0.3;

  for (const s of sections) {
    const base = narrationBaseName(s);
    const mp3 = join(outDir, `${base}.mp3`);
    const input = { text: s.text, voiceId: ncfg.voiceId, model: ncfg.model, voiceSettings: ncfg.voiceSettings ?? null };
    const sidecar = `${mp3}.json`;
    if (existsSync(mp3) && existsSync(sidecar) && (JSON.parse(readFileSync(sidecar, 'utf8')) as { hash: string }).hash === hashOf(input)) {
      console.log(`${base}: cached, no charge`);
      continue;
    }
    const usd = (s.text.length / 1000) * rate;
    if (dryRun) {
      console.log(`${base}: ${s.text.length} chars, would reserve $${usd.toFixed(2)}`);
      continue;
    }
    tracker.reserve({ provider: 'elevenlabs', operation: 'tts', usd, note: `${projectName} ${base} (${s.text.length} chars)` });

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(ncfg.voiceId)}/with-timestamps?output_format=mp3_44100_192`,
      {
        method: 'POST',
        headers: { 'xi-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ text: s.text, model_id: ncfg.model, ...(ncfg.voiceSettings ? { voice_settings: ncfg.voiceSettings } : {}) }),
      },
    );
    if (!res.ok) throw new Error(`${base}: ElevenLabs HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { audio_base64: string; alignment?: Alignment; normalized_alignment?: Alignment };
    writeFileSync(mp3, Buffer.from(body.audio_base64, 'base64'));
    const align = body.alignment ?? body.normalized_alignment;
    if (align) writeFileSync(join(outDir, `${base}.words.json`), JSON.stringify(wordsFromAlignment(align), null, 1));
    writeFileSync(sidecar, JSON.stringify({ hash: hashOf(input), chars: s.text.length, usd, requestId: res.headers.get('request-id'), at: new Date().toISOString() }, null, 2));
    console.log(`${base}: wrote ${mp3}`);
  }
}
