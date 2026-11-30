import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ffbin, probeDuration } from './media.js';
import { REPO_ROOT } from './project.js';
import { narrationBaseName, scriptSections } from './narrate.js';

/** Pauses (seconds) inserted when the sections are joined; set any of them in narration.json under `pauses`. */
interface Pauses {
  /** Silence before the first word. */
  leadIn: number;
  /** Between paragraphs. ElevenLabs runs paragraphs together; a short breath makes it sound read, not recited. */
  paragraph: number;
  /** Before each new section. */
  section: number;
  /** After the last word. */
  tail: number;
  /** Extra silence after a paragraph, for a graphic that needs time on screen: { "3.2": 1.5 } = after section 3, paragraph 2. */
  extra: Record<string, number>;
  /** Longer pauses before particular sections (e.g. ones that open with a full-screen title card): { "4": 1.6 }. */
  beforeSection: Record<string, number>;
}

const DEFAULTS: Pauses = { leadIn: 0.8, paragraph: 0.45, section: 1.0, tail: 1.5, extra: {}, beforeSection: {} };
const r2 = (n: number) => Math.round(n * 100) / 100;

interface Word {
  word: string;
  start: number;
  end: number;
}

type Piece = { file: string; from: number; to: number } | { silence: number };

/** Mono 48 kHz samples of an audio file, for finding quiet cut points. */
function samples(file: string): Float32Array {
  const buf = execFileSync(ffbin('ffmpeg'), ['-v', 'error', '-i', file, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
}

/**
 * Centre (seconds) of the quietest 30 ms window between `from` and `to`, gently preferring windows near `near`.
 * TTS alignment can be ~0.2 s out, so cutting at the plain midpoint between two words can clip one (heard as a skip).
 */
export function quietest(x: Float32Array, sr: number, from: number, to: number, near: number): number {
  const win = Math.round(0.03 * sr);
  const hop = Math.round(0.005 * sr);
  let best = near;
  let bestE = Infinity;
  for (let i = Math.max(0, Math.round(from * sr)); i + win <= Math.min(x.length, Math.round(to * sr)); i += hop) {
    let e = 0;
    for (let k = i; k < i + win; k++) e += x[k]! * x[k]!;
    const c = (i + win / 2) / sr;
    e *= 1 + Math.abs(c - near) * 0.5;
    if (e < bestE) {
      bestE = e;
      best = c;
    }
  }
  return best;
}

/** The section's audio: an edited copy in work/narration-clean (same file names), if you made one, wins over work/narration. */
function sectionAudio(dir: string, base: string): { audio: string; words: string } {
  const clean = join(dir, 'work', 'narration-clean');
  const raw = join(dir, 'work', 'narration');
  const audio = [join(clean, `${base}.wav`), join(clean, `${base}.mp3`), join(raw, `${base}.mp3`)].find(existsSync);
  const words = [join(clean, `${base}.words.json`), join(raw, `${base}.words.json`)].find(existsSync);
  if (!audio || !words) throw new Error(`${base}: no audio and word timings yet. Run: vedit narrate <project>`);
  return { audio, words };
}

/**
 * vedit join-narration <project>
 *
 * Joins the narrated sections into one track with breathing room, cutting at the quietest point between paragraphs,
 * and writes:
 *   work/narration-base.wav   the joined narration at -16 LUFS (the final mix is mastered again)
 *   work/transcript.json      every word's time on that track, one segment per section (from the TTS alignment)
 *   work/paragraphs.json      { "section.paragraph": { start, end } } and each section's start, for laying out graphics
 */
export function joinNarration(projectName: string): void {
  const dir = join(REPO_ROOT, 'projects', projectName);
  const cfgPath = join(dir, 'narration.json');
  if (!existsSync(cfgPath)) throw new Error(`No narration.json in ${dir}`);
  const ncfg = JSON.parse(readFileSync(cfgPath, 'utf8')) as { script: string; pauses?: Partial<Pauses> };
  const pauses: Pauses = { ...DEFAULTS, ...ncfg.pauses };
  const sections = scriptSections(readFileSync(join(dir, ncfg.script), 'utf8'));
  if (!sections.length) throw new Error('No `## N. Title` sections in the script');

  const pieces: Piece[] = [];
  const segments: { section: number; title: string; start: number; words: Word[] }[] = [];
  const paragraphs: Record<string, { start: number; end: number }> = {};
  let t = 0;
  const silence = (s: number) => {
    if (s > 0) pieces.push({ silence: s });
    t += s;
  };

  sections.forEach((sec, i) => {
    const { audio, words: wordsFile } = sectionAudio(dir, narrationBaseName(sec));
    const w = JSON.parse(readFileSync(wordsFile, 'utf8')) as Word[];
    const paras = sec.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    const counts = paras.map((p) => p.split(/\s+/).filter(Boolean).length);
    const scriptWords = counts.reduce((a, b) => a + b, 0);
    if (scriptWords !== w.length) throw new Error(`section ${sec.index}: the script has ${scriptWords} words but the audio's timings have ${w.length}. Re-run narrate for it.`);
    const sectionStart = t;
    silence(i === 0 ? pauses.leadIn : (pauses.beforeSection[String(sec.index)] ?? pauses.section));
    const x = samples(audio);
    const dur = probeDuration(audio);
    const out: Word[] = [];
    let wi = 0;
    let cut = 0;
    counts.forEach((c, p) => {
      const first = w[wi]!;
      const last = w[wi + c - 1]!;
      const next = w[wi + c];
      const end = next ? quietest(x, 48000, last.end - 0.25, next.start + 0.25, (last.end + next.start) / 2) : dur;
      const offset = t - cut;
      for (let k = wi; k < wi + c; k++) out.push({ word: w[k]!.word, start: r2(w[k]!.start + offset), end: r2(w[k]!.end + offset) });
      paragraphs[`${sec.index}.${p + 1}`] = { start: r2(first.start + offset), end: r2(last.end + offset) };
      pieces.push({ file: audio, from: cut, to: end });
      t += end - cut;
      cut = end;
      wi += c;
      if (next) silence(pauses.paragraph + (pauses.extra[`${sec.index}.${p + 1}`] ?? 0));
    });
    segments.push({ section: sec.index, title: sec.title, start: r2(sectionStart), words: out });
  });
  silence(pauses.tail);

  // One ffmpeg pass: trim each piece with 15 ms fades, add the silences, join; then two-pass loudnorm to -16 LUFS.
  const inputs = [...new Set(pieces.flatMap((p) => ('file' in p ? [p.file] : [])))];
  const labels = pieces.map((p, i) =>
    'silence' in p
      ? `anullsrc=r=48000:cl=mono,atrim=0:${p.silence.toFixed(3)}[p${i}]`
      : `[${inputs.indexOf(p.file)}]atrim=${p.from.toFixed(4)}:${p.to.toFixed(4)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,afade=t=in:d=0.015,afade=t=out:st=${Math.max(0, p.to - p.from - 0.015).toFixed(4)}:d=0.015[p${i}]`,
  );
  const graph = `${labels.join(';')};${pieces.map((_, i) => `[p${i}]`).join('')}concat=n=${pieces.length}:v=0:a=1[cat]`;
  const work = join(dir, 'work');
  const raw = join(work, 'narration-base.raw.wav');
  const ff = ffbin('ffmpeg');
  execFileSync(ff, ['-y', '-hide_banner', '-loglevel', 'error', ...inputs.flatMap((f) => ['-i', f]), '-filter_complex', graph, '-map', '[cat]', '-c:a', 'pcm_s16le', raw]);
  const ln = 'loudnorm=I=-16:TP=-1.5:LRA=11';
  const probe = spawnSync(ff, ['-hide_banner', '-nostats', '-i', raw, '-af', `${ln}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' });
  const json = /\{[^{}]*"input_i"[^{}]*\}/.exec(probe.stderr)?.[0];
  if (!json) throw new Error('loudnorm measurement failed');
  const m = JSON.parse(json) as Record<string, string>;
  const base = join(work, 'narration-base.wav');
  execFileSync(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-i', raw, '-af', `${ln}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`, '-ar', '48000', '-c:a', 'pcm_s16le', base]);

  writeFileSync(join(work, 'transcript.json'), JSON.stringify({ language: 'en', duration: r2(t), segments }, null, 1));
  writeFileSync(join(work, 'paragraphs.json'), JSON.stringify({ sections: Object.fromEntries(segments.map((s) => [s.section, s.start])), paragraphs }, null, 1));
  console.log(`${sections.length} sections joined: ${r2(t)} s -> work/narration-base.wav, work/transcript.json, work/paragraphs.json`);
}
