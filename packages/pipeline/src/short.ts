import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { captionText, cutWindows, joinClips, quietest, type ClipCut, type JoinedSpan, type Word } from '@magic-video/core';
import { ffbin } from './media.js';
import type { Project } from './project.js';

/** What `short-base` decided, read back by the renderer: where each clip sits on the short's timeline. */
export interface ShortClips {
  fps: number;
  frames: number;
  spans: JoinedSpan[];
  cuts: { id: string; source: string; in: number; out: number }[];
}

export const clipsPath = (project: Project) => join(project.workDir, 'clips.json');

export function loadShortClips(project: Project): ShortClips {
  const file = clipsPath(project);
  if (!existsSync(file)) throw new Error(`No clips yet. Run: vedit short-base "${project.name}"`);
  return JSON.parse(readFileSync(file, 'utf8')) as ShortClips;
}

function readWords(file: string): Word[] {
  const t = JSON.parse(readFileSync(file, 'utf8')) as { segments: { words: Word[] }[] };
  return t.segments.flatMap((s) => s.words);
}

const WINDOW = 0.01; // seconds per loudness reading

/** Loudness (RMS) every 10 ms over `[from, to]` of a file's audio. */
function loudness(file: string, from: number, to: number): number[] {
  const rate = 16000;
  const pcm = execFileSync(ffbin('ffmpeg'), ['-v', 'error', '-ss', from.toFixed(3), '-t', Math.max(0.02, to - from).toFixed(3), '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'], { maxBuffer: 64 * 1024 * 1024 });
  const per = Math.round(rate * WINDOW);
  const out: number[] = [];
  for (let i = 0; i + per * 2 <= pcm.length; i += per * 2) {
    let sum = 0;
    for (let k = 0; k < per; k++) {
      const v = pcm.readInt16LE(i + k * 2) / 32768;
      sum += v * v;
    }
    out.push(Math.sqrt(sum / per));
  }
  return out;
}

/** The quietest moment in a window of the source (where a cut can't be heard), and how loud it is there. */
function quietPoint(file: string, [a, b]: [number, number], prefer: 'early' | 'late'): { t: number; level: number } {
  if (b - a < 0.03) return { t: (a + b) / 2, level: 0 };
  const rms = loudness(file, a, b);
  if (!rms.length) return { t: (a + b) / 2, level: 0 };
  const i = quietest(rms, 3, prefer);
  return { t: a + (i + 0.5) * WINDOW, level: rms[i] ?? 0 };
}

/** Typical speaking loudness of a stretch, to judge whether a cut point is really quiet. */
function speechLevel(file: string, from: number, to: number): number {
  const rms = loudness(file, from, Math.min(to, from + 6)).sort((x, y) => x - y);
  return rms[Math.floor(rms.length * 0.7)] ?? 0;
}

/**
 * Joins the plan's clips into the short's base. Each cut lands on the quietest point in the gap next to the clip's
 * first and last words (never inside a neighbouring word), on a whole frame. Writes `work/clips.json` and the moved
 * word transcript (`work/transcript.json`); with `encode`, also cuts `work/base.mp4` (720p is plenty for the bubble).
 */
export function shortBase(project: Project, opts: { encode: boolean; fps: number }): ShortClips {
  const short = project.plan.short;
  if (!short) throw new Error('This plan has no `short` section');
  const { fps } = opts;
  const cuts: (ClipCut & { source: string })[] = [];
  for (const c of short.clips) {
    const source = resolve(project.dir, c.source);
    if (!existsSync(source)) throw new Error(`${c.id}: no source video at ${source}`);
    const win = cutWindows(readWords(resolve(project.dir, c.transcript)), c.start, c.end);
    const cin = quietPoint(source, win.inWindow, 'late');
    const cout = quietPoint(source, win.outWindow, 'early');
    // Transcript word times run a little late and attacks are soft, so keep at least 80 ms of air either side.
    cin.t = Math.max(win.inWindow[0], Math.min(cin.t, win.words[0]!.start - 0.08));
    cout.t = Math.min(win.outWindow[1], Math.max(cout.t, win.words[win.words.length - 1]!.end + 0.08));
    // Whole frames, without stepping back over the window's edge into the neighbouring word.
    let inFrame = Math.round(cin.t * fps);
    if (inFrame / fps < win.inWindow[0]) inFrame = Math.ceil(win.inWindow[0] * fps);
    let outFrame = Math.round(cout.t * fps);
    if (outFrame / fps > win.outWindow[1]) outFrame = Math.floor(win.outWindow[1] * fps);
    const speech = speechLevel(source, win.words[0]!.start, win.words[win.words.length - 1]!.end);
    for (const [edge, p] of [['in', cin], ['out', cout]] as const) {
      if (speech > 0 && p.level > speech * 0.25) console.warn(`  ! ${c.id}: the cut ${edge} at ${p.t.toFixed(2)}s isn't quiet (${Math.round((100 * p.level) / speech)}% of speech); check it by ear`);
    }
    cuts.push({ id: c.id, ...(c.day ? { day: c.day } : {}), inFrame, outFrame, words: win.words, source });
  }
  const joined = joinClips(cuts, fps);
  const result: ShortClips = {
    fps,
    frames: joined.frames,
    spans: joined.spans,
    cuts: cuts.map((c) => ({ id: c.id, source: c.source, in: c.inFrame / fps, out: c.outFrame / fps })),
  };
  writeFileSync(clipsPath(project), JSON.stringify(result, null, 2) + '\n');
  writeFileSync(join(project.workDir, 'transcript.json'), JSON.stringify({ segments: [{ words: joined.words }] }, null, 1) + '\n');
  for (const [i, s] of joined.spans.entries()) {
    const c = result.cuts[i]!;
    const text = joined.words.filter((w) => w.start >= s.start && w.start < s.end).map((w) => captionText(w.word)).join(' ');
    console.log(`${s.id}: source ${c.in.toFixed(2)}-${c.out.toFixed(2)}s -> short ${s.start.toFixed(2)}-${s.end.toFixed(2)}s\n  "${text}"`);
  }
  console.log(`total ${(joined.frames / fps).toFixed(2)}s of clips (+ ${short.endCard.seconds}s end card)`);
  if (opts.encode) encodeBase(project, result);
  return result;
}

function encodeBase(project: Project, clips: ShortClips): void {
  const args = ['-v', 'error', '-y'];
  const chains: string[] = [];
  clips.cuts.forEach((c, i) => {
    const dur = c.out - c.in;
    args.push('-ss', c.in.toFixed(3), '-t', dur.toFixed(3), '-i', c.source);
    // 15 ms fades at every join so a cut never clicks.
    chains.push(`[${i}:v]fps=${clips.fps},scale=1280:720,setsar=1,format=yuv420p[v${i}]`);
    chains.push(`[${i}:a]aresample=48000,afade=t=in:d=0.015,afade=t=out:st=${Math.max(0, dur - 0.015).toFixed(3)}:d=0.015[a${i}]`);
  });
  const pairs = clips.cuts.map((_, i) => `[v${i}][a${i}]`).join('');
  chains.push(`${pairs}concat=n=${clips.cuts.length}:v=1:a=1[v][a]`);
  const out = join(project.workDir, 'base.mp4');
  args.push('-filter_complex', chains.join(';'), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-threads', '2', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out);
  execFileSync(ffbin('ffmpeg'), args, { stdio: 'inherit' });
  console.log(`base -> ${out}`);
}
