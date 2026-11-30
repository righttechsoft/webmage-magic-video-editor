import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BUILTIN_SOUNDS } from '@magic-video/core';
import { ffbin } from './media.js';
import type { Project } from './project.js';

const RATE = 48000;
/** Every sound is normalised to this peak so plan volumes mean the same thing for all of them. */
const PEAK_DB = -6;

/** A band of noise shaped by a bell-curve loudness envelope centred at `peak` seconds. */
const band = (seconds: number, filter: string, peak: number, width: number, gain: number) =>
  `anoisesrc=d=${seconds}:c=white:r=${RATE}:a=1,${filter},aeval='val(0)*${gain}*exp(-pow((t-${peak})/${width},2))'`;

/** Sine with an exponential decay and a 1 ms attack ramp so it never clicks. */
const tone = (seconds: number, phase: string, decay: number) =>
  `aevalsrc='sin(2*PI*(${phase}))*exp(-t*${decay})*(1-exp(-t*3000))':s=${RATE}:d=${seconds}`;

const whooshGraph = (peaks: [number, number, number]) =>
  `${band(0.9, 'lowpass=f=700', peaks[0], 0.13, 1.0)}[a];` +
  `${band(0.9, 'bandpass=f=1900:width_type=h:w=2200', peaks[1], 0.11, 0.8)}[b];` +
  `${band(0.9, 'highpass=f=4500', peaks[2], 0.09, 0.45)}[c];` +
  `[a][b][c]amix=inputs=3:normalize=0,afade=t=in:d=0.04,afade=t=out:st=0.75:d=0.15`;

/** ffmpeg filtergraphs (ending in an unlabelled output) for each built-in sound. */
const RECIPES: Record<(typeof BUILTIN_SOUNDS)[number], string> = {
  // Brightness rises as the whoosh passes: low rumble, then mid, then air.
  whoosh: whooshGraph([0.3, 0.42, 0.55]),
  whooshOut: whooshGraph([0.55, 0.42, 0.3]),
  // A soft bubble: a short upward chirp that decays quickly.
  pop: tone(0.16, '380*t+2600*t*t', 30),
  tick: tone(0.07, '2400*t', 75),
  // A bell: a fundamental (E6) with two decaying overtones.
  ding:
    `aevalsrc='(0.6*sin(2*PI*1318.5*t)+0.25*sin(2*PI*2637*t)+0.1*sin(2*PI*3951*t))*exp(-t*5)*(1-exp(-t*600))':s=${RATE}:d=1.1,` +
    `afade=t=out:st=0.95:d=0.15`,
  // A low thud (pitch falling from ~140 Hz to 40 Hz) with a short burst of noise for the impact.
  hit:
    `aevalsrc='sin(2*PI*(40*t+11.1*(1-exp(-9*t))))*exp(-t*4.5)*(1-exp(-t*800))':s=${RATE}:d=1.0[a];` +
    `anoisesrc=d=1.0:c=white:r=${RATE}:a=0.5,lowpass=f=1400,aeval='val(0)*exp(-t*16)'[b];` +
    `[a][b]amix=inputs=2:normalize=0:weights=1 0.5,afade=t=out:st=0.85:d=0.15`,
};

function run(args: string[]): void {
  execFileSync(ffbin('ffmpeg'), ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
}

/** Peak level in dB of an audio file, as reported by ffmpeg's volumedetect. */
function peakDb(file: string): number {
  const r = spawnSync(ffbin('ffmpeg'), ['-hide_banner', '-nostats', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /max_volume:\s*(-?[\d.]+) dB/.exec(r.stderr);
  if (!m) throw new Error(`Could not measure ${file}:\n${r.stderr.slice(-400)}`);
  return Number(m[1]);
}

/** Synthesises one built-in sound to `dest` (stereo WAV) at the standard peak level. */
export function synthesize(name: (typeof BUILTIN_SOUNDS)[number], dest: string): void {
  const raw = `${dest}.raw.wav`;
  run(['-filter_complex', `${RECIPES[name]}[out]`, '-map', '[out]', '-ac', '2', '-ar', String(RATE), raw]);
  normalise(raw, dest);
  rmSync(raw);
}

/** Converts any audio file to stereo WAV with its peak at the standard level, so plan volumes mean the same for every sound. */
export function normalise(src: string, dest: string): void {
  const gain = PEAK_DB - peakDb(src);
  run(['-i', src, '-af', `volume=${gain.toFixed(2)}dB`, '-ac', '2', '-ar', String(RATE), dest + '.tmp.wav']);
  renameSync(dest + '.tmp.wav', dest);
}

/**
 * Finds a file for each sound the plan uses, staged into the render's public folder. A file in the project's
 * `sfx/` folder (e.g. from a downloaded pack), or in its series kit's, wins over the built-in synthesised sound of the same name.
 */
export function stageSfx(project: Project): Record<string, string> {
  const used = new Set(project.plan.sfx.map((s) => s.sound));
  const synthDir = join(project.workDir, 'sfx');
  const outDir = join(project.publicDir, 'sfx');
  mkdirSync(synthDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const result: Record<string, string> = {};
  // The project's own sounds win over the series kit's, which win over the built-ins.
  const kit = project.plan.kit ? resolve(project.dir, project.plan.kit) : undefined;
  const dirs = [join(project.dir, 'sfx'), ...(kit ? [join(kit, 'sfx')] : [])];
  for (const name of used) {
    const custom = dirs.flatMap((d) => ['.wav', '.mp3', '.ogg', '.m4a'].map((ext) => join(d, name + ext))).find(existsSync);
    let source: string;
    if (custom) {
      source = join(synthDir, `${name}.custom.wav`);
      if (!existsSync(source) || statSync(source).mtimeMs < statSync(custom).mtimeMs) normalise(custom, source);
    } else {
      if (!(BUILTIN_SOUNDS as readonly string[]).includes(name)) throw new Error(`Unknown sound "${name}": add ${name}.wav to ${join(project.dir, 'sfx')}`);
      source = join(synthDir, `${name}.wav`);
      if (!existsSync(source)) synthesize(name as (typeof BUILTIN_SOUNDS)[number], source);
    }
    const ext = source.slice(source.lastIndexOf('.'));
    copyFileSync(source, join(outDir, name + ext));
    result[name] = `sfx/${name}${ext}`;
  }
  return result;
}
