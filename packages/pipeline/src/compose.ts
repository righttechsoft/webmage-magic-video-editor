import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { parseBrandKit, speechIntervals, type Overlay } from '@magic-video/core';
import type { BrollSource, KitProps, RenderProps, ScreenTrack, TalkingHeadProps } from '@magic-video/remotion/node';
import { probeDuration, stage } from './media.js';
import { stageSfx } from './sfx.js';
import { clipPath } from './clips.js';
import { loadTranscriptWords, type Project } from './project.js';
import { loadShortClips } from './short.js';

/** Where a plan's brand kit lives, if it has one. */
export const kitDir = (project: Project): string | undefined => (project.plan.kit ? resolve(project.dir, project.plan.kit) : undefined);

/** Stages the kit's fonts and mascot art and returns what the composition needs to look like the series. */
function stageKit(project: Project): KitProps | undefined {
  const dir = kitDir(project);
  if (!dir) return undefined;
  const file = join(dir, 'brand.json');
  if (!existsSync(file)) throw new Error(`No brand.json in ${dir}`);
  const kit = parseBrandKit(JSON.parse(readFileSync(file, 'utf8')));
  return {
    theme: kit.theme,
    seriesName: kit.name,
    total: kit.total,
    fonts: kit.fonts.map((f) => ({ family: f.family, weight: f.weight, src: stage(project, join(dir, f.file), 'kit/fonts') })),
    mascots: Object.fromEntries(Object.entries(kit.mascots).map(([key, f]) => [key, stage(project, join(dir, f), 'kit/mascots')])),
  };
}

export const FPS = 25;

/** Prepares and stages every media file and returns the props for the Remotion composition (a short's if it is one). */
export function buildProps(project: Project): RenderProps {
  const props = buildTalkingHeadProps(project);
  const short = project.plan.short;
  if (project.plan.mode !== 'short' || !short) return props;
  const clips = loadShortClips(project);
  const clipsEnd = clips.frames / FPS;
  return {
    ...props,
    words: loadTranscriptWords(project),
    spans: clips.spans.map((s) => ({ id: s.id, start: s.start, end: s.end, ...(s.day ? { day: s.day } : {}) })),
    clipsEnd,
    durationInFrames: clips.frames + Math.round(short.endCard.seconds * FPS),
  };
}

function buildTalkingHeadProps(project: Project): TalkingHeadProps {
  const { plan } = project;
  const basePath = join(project.dir, plan.base ?? '');
  if (!existsSync(basePath)) throw new Error(`No base video at ${basePath}${plan.mode === 'short' ? `. Run: vedit short-base "${project.name}" --encode` : ''}`);
  const baseSrc = stage(project, basePath);
  const durationInFrames = Math.round(probeDuration(basePath) * FPS);

  const musicSrc = plan.music ? stage(project, join(project.dir, plan.music.path)) : undefined;
  const outroSrc = plan.music?.outro ? stage(project, join(project.dir, plan.music.outro.path)) : undefined;
  const speech = speechIntervals(loadTranscriptWords(project));

  const broll: Record<string, BrollSource> = {};
  for (const b of plan.broll) {
    const clip = b.clipPath && join(project.dir, b.clipPath);
    const still = b.stillPath && join(project.dir, b.stillPath);
    if (clip && existsSync(clip)) broll[b.id] = { src: stage(project, clip, 'broll'), kind: 'video' };
    else if (still && existsSync(still)) broll[b.id] = { src: stage(project, still, 'broll'), kind: 'image' };
  }
  const screens: Record<string, ScreenTrack> = {};
  for (const b of plan.broll) {
    if (!b.screen) continue;
    const file = join(project.dir, b.screen.track);
    if (!existsSync(file)) throw new Error(`${b.id} needs its screen tracked first. Run: vedit track-screens ${project.name}`);
    screens[b.id] = JSON.parse(readFileSync(file, 'utf8')) as ScreenTrack;
  }
  const screenSrc: Record<string, string> = {};
  const clipped = new Set<string>();
  for (const s of plan.screens) {
    // A retimed clip (vedit clips) replaces the raw recording; it is already trimmed and timed to the slot.
    const clip = s.retime ? clipPath(project, s.id) : undefined;
    if (clip && existsSync(clip)) {
      screenSrc[s.id] = stage(project, clip, 'screens/clips');
      clipped.add(s.id);
      continue;
    }
    const file = s.src && join(project.dir, s.src);
    // Keep the source folders: recordings are all called screen.mp4, so a flat folder would let one overwrite another.
    // `..` steps are dropped so a recording from another project (`../../Episode 1/...`) still lands inside the public folder.
    if (!file || !existsSync(file)) continue;
    const sub = dirname(s.src!).replace(/\\/g, '/').split('/').filter((p) => p !== '..' && p !== '.');
    screenSrc[s.id] = stage(project, file, posix.join('screens', ...sub));
  }
  const kit = stageKit(project);
  const renderPlan = clipped.size ? { ...plan, screens: plan.screens.map((s) => (clipped.has(s.id) ? { ...s, trimStart: 0, speed: 1 } : s)) } : plan;
  return { plan: renderPlan, baseSrc, ...(musicSrc ? { musicSrc } : {}), ...(outroSrc ? { outroSrc } : {}), speech, broll, screens, sfxSrc: stageSfx(project), screenSrc, ...(kit ? { kit } : {}), fps: FPS, durationInFrames };
}

/** The moment an overlay has fully revealed all of its timed items. */
export function settledTime(o: Overlay): number {
  const items =
    'items' in o ? o.items.map((i) => i.at)
    : 'chips' in o ? o.chips.map((c) => c.at)
    : 'nodes' in o ? o.nodes.map((n) => n.at)
    : 'notes' in o ? o.notes.map((n) => n.at)
    : 'chipAt' in o ? [o.chipAt]
    : 'rightAt' in o ? [o.rightAt]
    : 'strikeAt' in o ? [o.strikeAt]
    : [];
  const last = Math.max(o.start + 1.0, ...items.map((t) => t + 0.8));
  return Math.min(last, o.end - 0.3);
}

export interface PreviewFrame {
  label: string;
  seconds: number;
}

/** Two frames per overlay (mid-entrance and settled), the middle of each B-roll cutaway, and the middle of each camera shot. */
export function previewFrames(project: Project): PreviewFrame[] {
  const out: PreviewFrame[] = [];
  for (const o of project.plan.overlays) {
    out.push({ label: `${o.id}-enter`, seconds: Math.min(o.start + 0.4, o.end - 0.1) });
    out.push({ label: `${o.id}-settled`, seconds: settledTime(o) });
  }
  for (const b of project.plan.broll) out.push({ label: `${b.id}-mid`, seconds: (b.start + b.end) / 2 });
  for (const s of project.plan.screens) out.push({ label: `${s.id}-mid`, seconds: (s.start + s.end) / 2 });
  for (const s of project.plan.camera) out.push({ label: `${s.id}-mid`, seconds: (s.start + s.end) / 2 });
  const short = project.plan.short;
  if (project.plan.mode === 'short' && short) {
    const clipsEnd = loadShortClips(project).frames / FPS;
    if (short.hook) out.push({ label: 'hook', seconds: 0 });
    out.push({ label: 'endcard', seconds: clipsEnd + Math.min(1.5, short.endCard.seconds - 0.2) });
  }
  return out.sort((a, b) => a.seconds - b.seconds);
}
