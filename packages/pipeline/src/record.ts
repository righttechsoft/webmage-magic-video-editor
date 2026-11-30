import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseRecordingScript } from '@magic-video/core';
import { ffbin } from './media.js';
import { REPO_ROOT } from './project.js';

/** `recording.json`, or `recordings/<name>.json` when a project has several recordings (`--script <name>`). */
function scriptFor(projectName: string, name?: string) {
  const dir = join(REPO_ROOT, 'projects', projectName);
  const file = name ? join(dir, 'recordings', `${name}.json`) : join(dir, 'recording.json');
  if (!existsSync(file)) throw new Error(`No ${name ? `recordings/${name}.json` : 'recording.json'} in ${dir}`);
  return { dir, script: parseRecordingScript(JSON.parse(readFileSync(file, 'utf8'))) };
}

function flagValue(flags: string[], name: string): string | undefined {
  const i = flags.indexOf(name);
  if (i === -1) return undefined;
  const v = flags[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`${name} needs a value`);
  return v;
}

/**
 * Runs projects/<name>/recording.json (or `--script R2` for recordings/R2.json, output to work/recording/R2/)
 * in a browser. `--check` performs the steps and screenshots each one without recording; `--allow-writes`
 * lets steps marked `writes` run; `--headed` shows the browser window.
 */
export async function record(projectName: string, flags: string[]): Promise<void> {
  const name = flagValue(flags, '--script');
  if (name && !/^[\w-]+$/.test(name)) throw new Error(`--script takes a plain name like R2, not "${name}"`);
  const { dir, script } = scriptFor(projectName, name);
  const { runRecording } = await import('@magic-video/recorder'); // loaded on demand: Playwright is slow to import
  const check = flags.includes('--check');
  const result = await runRecording(script, {
    projectDir: dir,
    ffmpeg: ffbin('ffmpeg'),
    headed: flags.includes('--headed'),
    allowWrites: flags.includes('--allow-writes'),
    check,
    ...(name ? { outDir: join(dir, 'work', 'recording', name) } : {}),
  });
  if (result.video) console.log(`recorded ${result.video}`);
  if (result.checkDir) console.log(`step screenshots in ${result.checkDir}`);
  console.log(`action log ${result.actionsFile}`);
  for (const l of result.late) console.log(`warning: step ${l.step} started ${l.by}s after its "at" time`);
}

/** Opens a browser for a human to log in by hand; the session is saved under projects/<name>/auth/. */
export async function recordLoginCommand(projectName: string): Promise<void> {
  const { dir, script } = scriptFor(projectName);
  const { recordLogin } = await import('@magic-video/recorder');
  const state = join(dir, script.storageState ?? 'auth/state.json');
  await recordLogin(script.baseUrl, state);
}
