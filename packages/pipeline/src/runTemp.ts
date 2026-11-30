import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Points this process's temp folder (and the Chrome it starts) at a private `vedit-<pid>-<time>` folder and
 * deletes it when the process exits. Remotion copies the project's media into a new temp folder for every bundle
 * and every still, and never removes them: on one machine they filled the system drive (over 300 GB).
 * A run that is killed leaves one clearly named `vedit-*` folder behind instead of hundreds.
 */
export function usePrivateTemp(): string {
  const dir = join(tmpdir(), `vedit-${process.pid}-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  for (const k of ['TEMP', 'TMP', 'TMPDIR']) process.env[k] = dir;
  process.on('exit', () => {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // A file still locked by a dying Chrome; the folder name says what it is.
    }
  });
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => process.exit(130));
  return dir;
}
