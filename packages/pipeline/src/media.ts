import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { Project } from './project.js';

/** Finds an FFmpeg tool on PATH, falling back to winget's link folder for shells started before the install. */
export function ffbin(name: 'ffmpeg' | 'ffprobe'): string {
  const onPath = spawnSync(name, ['-version'], { stdio: 'ignore' });
  if (!onPath.error) return name;
  const local = process.env.LOCALAPPDATA;
  const winget = local ? join(local, 'Microsoft', 'WinGet', 'Links', `${name}.exe`) : '';
  if (winget && existsSync(winget)) return winget;
  throw new Error(`${name} not found on PATH. Install FFmpeg (Windows: winget install Gyan.FFmpeg, macOS: brew install ffmpeg, Linux: your package manager).`);
}

export function probeDuration(file: string): number {
  const out = execFileSync(ffbin('ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(out.trim());
}

/** Copies a file into the public folder (if changed) and returns its public-relative path. */
export function stage(project: Project, file: string, subdir = ''): string {
  const rel = subdir ? `${subdir}/${basename(file)}` : basename(file);
  const dest = join(project.publicDir, rel);
  mkdirSync(dirname(dest), { recursive: true });
  const src = statSync(file);
  if (!existsSync(dest) || statSync(dest).size !== src.size || statSync(dest).mtimeMs < src.mtimeMs) copyFileSync(file, dest);
  return rel;
}

interface Loudness {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** Two-pass EBU R128 loudness normalisation of the audio; the video stream is copied unchanged. */
export function masterLoudness(input: string, output: string, targetLufs: number): Loudness {
  const ff = ffbin('ffmpeg');
  const filter = `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`;
  const probe = spawnSync(ff, ['-hide_banner', '-nostats', '-i', input, '-af', `${filter}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' });
  const json = /\{[^{}]*"input_i"[^{}]*\}/.exec(probe.stderr)?.[0];
  if (!json) throw new Error('Could not measure loudness:\n' + probe.stderr.slice(-800));
  const m = JSON.parse(json) as Loudness;
  const second =
    `${filter}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  execFileSync(ff, ['-v', 'error', '-y', '-i', input, '-c:v', 'copy', '-af', second, '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', output], { stdio: 'inherit' });
  return m;
}
