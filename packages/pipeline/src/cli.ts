import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, proposeCamera, proposeSfx } from '@magic-video/core';
import { bundleProject, renderStills, renderVideo } from '@magic-video/remotion/node';
import { buildProps, FPS, previewFrames } from './compose.js';
import { brollClips, brollStills } from './fal.js';
import { ffbin, masterLoudness, probeDuration } from './media.js';
import { loadProject, loadTranscriptWords, REPO_ROOT, savePlan } from './project.js';
import { record, recordLoginCommand } from './record.js';
import { usePrivateTemp } from './runTemp.js';
import { narrate } from './narrate.js';
import { joinNarration } from './joinNarration.js';
import { makeClips } from './clips.js';
import { shortBase } from './short.js';

const COMMANDS = ['doctor', 'transcribe', 'camera-plan', 'sfx-plan', 'track-screens', 'record', 'record-login', 'previews', 'render', 'broll-stills', 'broll-clips', 'short-base', 'narrate', 'join-narration', 'clips'] as const;

function tool(name: 'ffmpeg' | 'ffprobe'): string | undefined {
  try {
    return execFileSync(ffbin(name), ['-version'], { encoding: 'utf8' }).split('\n')[0]?.trim();
  } catch {
    return undefined;
  }
}

function doctor(): number {
  const cfg = loadConfig(REPO_ROOT);
  const checks: [string, string | undefined][] = [
    ['node', process.version],
    ['ffmpeg', tool('ffmpeg')],
    ['ffprobe', tool('ffprobe')],
    ['ELEVENLABS_API_KEY (optional)', cfg.elevenlabsApiKey ? 'set' : undefined],
    ['FAL_KEY (optional)', cfg.falKey ? 'set' : undefined],
  ];
  let missing = 0;
  for (const [name, value] of checks) {
    if (!value && !name.includes('optional')) missing++;
    console.log(`${value ? 'ok     ' : 'MISSING'} ${name}${value ? `  ${value}` : ''}`);
  }
  console.log(`spend cap per run: $${cfg.runSpendCapUsd}`);
  return missing === 0 ? 0 : 1;
}

/** The Python in tools/.venv (Scripts/python.exe on Windows, bin/python elsewhere). */
function venvPython(): string {
  const python = process.platform === 'win32' ? join(REPO_ROOT, 'tools', '.venv', 'Scripts', 'python.exe') : join(REPO_ROOT, 'tools', '.venv', 'bin', 'python');
  if (!existsSync(python)) throw new Error('No Python venv at tools/.venv. See the README section "Python tools".');
  return python;
}

function transcribe(projectName: string): void {
  const project = loadProject(projectName);
  const media = join(project.dir, project.plan.base ?? '');
  execFileSync(venvPython(), [join(REPO_ROOT, 'tools', 'transcribe.py'), media, join(project.workDir, 'transcript.json')], { stdio: 'inherit' });
}

/** Tracks the screen corners in every B-roll clip that pins the presenter onto a screen. */
function trackScreens(projectName: string): void {
  const project = loadProject(projectName);
  const python = venvPython();
  for (const b of project.plan.broll) {
    if (!b.screen) continue;
    if (!b.clipPath) throw new Error(`${b.id}: generate its clip first (broll-clips)`);
    const debug = join(project.workDir, `${b.id}-screen-track.png`);
    execFileSync(python, ['-I', join(REPO_ROOT, 'tools', 'track_screen.py'), join(project.dir, b.clipPath), join(project.dir, b.screen.track), '--debug', debug], { stdio: 'inherit' });
    console.log(`${b.id}: tracked; check ${debug}`);
  }
}

/** Rewrites plan.camera: a framing change on a sentence start every few seconds, clear of cutaways. Hand edits are replaced. */
function cameraPlan(projectName: string): void {
  const project = loadProject(projectName);
  const duration = probeDuration(join(project.dir, project.plan.base ?? ''));
  project.plan.camera = proposeCamera(project.plan, loadTranscriptWords(project), duration);
  savePlan(project);
  for (const s of project.plan.camera) {
    const move = s.scaleEnd ? `push ${s.scale}→${s.scaleEnd}` : `${s.scale}x pan ${s.panX}`;
    console.log(`${s.id.padEnd(7)} ${s.start.toFixed(2).padStart(7)}s-${s.end.toFixed(2).padStart(7)}s  ${move}`);
  }
  console.log(`${project.plan.camera.length} shots`);
}

/** Rewrites plan.sfx from what is on screen. Hand edits to the list are replaced, so run this before tuning by hand. */
function sfxPlan(projectName: string, flags: string[]): void {
  const project = loadProject(projectName);
  // `--scale 0.7` turns every cue down, for a presenter recorded quieter than the volumes were tuned for.
  const scale = Number(flagList(flags, '--scale')?.[0] ?? 1);
  project.plan.sfx = proposeSfx(project.plan).map((c) => ({ ...c, volume: Math.round(c.volume * scale * 100) / 100 }));
  savePlan(project);
  for (const c of project.plan.sfx) console.log(`${c.at.toFixed(2).padStart(6)}s  ${c.sound.padEnd(9)} vol ${c.volume}`);
}

/** The value of a `--name a,b,c` flag, split on commas. */
const flagList = (flags: string[], name: string): string[] | undefined => {
  const i = flags.indexOf(name);
  // indexOf is -1 when the flag is absent, and flags[0] would then be read as its value (`--resume` became `--at NaN`).
  return i < 0 ? undefined : flags[i + 1]?.split(',').filter(Boolean);
};

/**
 * Preview stills. `--at 12.5,40` renders exactly those seconds; `--kinds stat,flow` keeps only those overlay kinds;
 * `--resume` skips stills already in work/previews (to finish a run that stopped partway).
 */
async function previews(projectName: string, flags: string[]): Promise<void> {
  const project = loadProject(projectName);
  const props = buildProps(project);
  console.log('bundling...');
  const ctx = await bundleProject(project.publicDir);
  const at = flagList(flags, '--at');
  const kinds = flagList(flags, '--kinds');
  const wanted = at
    ? at.map((s) => ({ label: `at`, seconds: Number(s) }))
    : previewFrames(project).filter((f) => {
        if (!kinds) return true;
        const o = project.plan.overlays.find((x) => f.label.startsWith(`${x.id}-`));
        return o ? kinds.includes(o.kind) : false;
      });
  const all = wanted.map((f) => ({
    frame: Math.min(props.durationInFrames - 1, Math.round(f.seconds * FPS)),
    output: join(project.workDir, 'previews', `${f.label}-t${f.seconds.toFixed(1)}.png`),
  }));
  const frames = flags.includes('--resume') ? all.filter((f) => !existsSync(f.output)) : all;
  if (frames.length < all.length) console.log(`resuming: ${all.length - frames.length} stills already done, ${frames.length} to go`);
  await renderStills(ctx, props, frames);
  console.log(`${frames.length} preview stills in ${join(project.workDir, 'previews')}`);
}

async function render(projectName: string, flags: string[]): Promise<void> {
  const project = loadProject(projectName);
  const props = buildProps(project);
  const test = flags.includes('--test');
  const draft = flags.includes('--draft');
  console.log('bundling...');
  const ctx = await bundleProject(project.publicDir);
  const raw = join(project.workDir, test ? 'test-raw.mp4' : draft ? 'draft-raw.mp4' : 'composite-raw.mp4');
  // `--test` renders the first 10 s; `--test --range 160-170` renders that stretch (seconds) instead.
  const range = flags.includes('--range') ? flags[flags.indexOf('--range') + 1]?.split('-').map(Number) : undefined;
  if (range && (range.length !== 2 || range.some((n) => !Number.isFinite(n)) || range[1]! <= range[0]!)) throw new Error('--range needs <start>-<end> in seconds, e.g. 160-170');
  const last1 = props.durationInFrames - 1;
  const frameRange: [number, number] = range
    ? [Math.min(last1, Math.round(range[0]! * FPS)), Math.min(last1, Math.round(range[1]! * FPS))]
    : [0, Math.min(last1, 10 * FPS)];
  let last = -1;
  await renderVideo(ctx, props, {
    output: raw,
    draft,
    ...(test ? { frameRange } : {}),
    onProgress: (p) => {
      const pct = Math.floor(p * 10) * 10;
      if (pct !== last) console.log(`render ${pct}%`), (last = pct);
    },
  });
  const target = project.plan.music?.targetLufs ?? -14;
  const final = join(project.outDir, test ? 'test.mp4' : draft ? 'draft.mp4' : 'final.mp4');
  const m = masterLoudness(raw, final, target);
  console.log(`measured ${m.input_i} LUFS (peak ${m.input_tp} dBTP); normalised to ${target} LUFS -> ${final}`);
}

const [command, projectName, ...flags] = process.argv.slice(2);
// Renders and previews: keep Remotion's temp copies in a folder of our own that is deleted on exit.
if (command === 'render' || command === 'previews') usePrivateTemp();
try {
  switch (command) {
    case 'doctor':
      process.exitCode = doctor();
      break;
    case 'transcribe':
      transcribe(projectName ?? '');
      break;
    case 'record':
      await record(projectName ?? '', flags);
      break;
    case 'record-login':
      await recordLoginCommand(projectName ?? '');
      break;
    case 'track-screens':
      trackScreens(projectName ?? '');
      break;
    case 'camera-plan':
      cameraPlan(projectName ?? '');
      break;
    case 'sfx-plan':
      sfxPlan(projectName ?? '', flags);
      break;
    case 'previews':
      await previews(projectName ?? '', flags);
      break;
    case 'render':
      await render(projectName ?? '', flags);
      break;
    case 'broll-stills':
      await brollStills(loadProject(projectName ?? ''), flags.includes('--dry-run'));
      break;
    case 'short-base':
      // Without --encode it only works out the cut points and the moved transcript (seconds of audio reads, no video).
      shortBase(loadProject(projectName ?? ''), { encode: flags.includes('--encode'), fps: FPS });
      break;
    case 'narrate':
      // Voice-only narration from narration.json, one file per script section (--sections 1,3 picks some; --dry-run prices it).
      await narrate(projectName ?? '', flags);
      break;
    case 'broll-clips':
      await brollClips(loadProject(projectName ?? ''), flags.includes('--dry-run'));
      break;
    case 'join-narration':
      // Joins the narrated sections with paragraph pauses at quiet points; writes narration-base.wav, transcript.json, paragraphs.json.
      joinNarration(projectName ?? '');
      break;
    case 'clips':
      // Retimes recordings to their slots from `retime` anchors (vedit clips <project> [slot ...]).
      makeClips(projectName ?? '', flags.filter((f) => !f.startsWith('--')));
      break;
    default:
      console.log(`usage: vedit <${COMMANDS.join('|')}> [project]`);
      process.exitCode = command ? 1 : 0;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  // A hung render can leave Chrome holding the event loop open; exit now so the private temp folder is removed.
  process.exit(1);
}
