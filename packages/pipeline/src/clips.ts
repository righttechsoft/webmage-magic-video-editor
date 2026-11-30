import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Screen } from '@magic-video/core';
import { ffbin, probeDuration } from './media.js';
import { loadProject, type Project } from './project.js';

const FPS = 25;

/** Where a slot's retimed clip goes; the render uses it in place of `src` once it exists. */
export const clipPath = (project: Project, slotId: string): string => join(project.workDir, 'clips', `${slotId}.mp4`);

/** The ffmpeg filter graph that plays each anchor-to-anchor stretch at the speed that joins them, then holds the last frame. */
export function retimeGraph(slot: Pick<Screen, 'id' | 'start' | 'end' | 'retime'>): string {
  if (!slot.retime) throw new Error(`${slot.id} has no retime`);
  const dur = slot.end - slot.start;
  const segs: string[] = [];
  slot.retime.parts.forEach((part, pi) => {
    for (let i = 0; i + 1 < part.anchors.length; i++) {
      const [a, oa] = part.anchors[i]!;
      const [b, ob] = part.anchors[i + 1]!;
      if (b <= a || ob <= oa) throw new Error(`${slot.id}: anchors must increase in both recording and slot time (part ${pi + 1}, anchor ${i + 2})`);
      const speed = (b - a) / (ob - oa);
      segs.push(`[${pi}:v]trim=start=${a}:end=${b},setpts=(PTS-STARTPTS)/${speed.toFixed(5)},fps=${FPS}[s${segs.length}]`);
    }
  });
  const lastOut = slot.retime.parts.at(-1)!.anchors.at(-1)![1];
  const hold = Math.max(0, dur - lastOut + 0.2);
  return `${segs.join(';')};${segs.map((_, i) => `[s${i}]`).join('')}concat=n=${segs.length}:v=1:a=0,tpad=stop_mode=clone:stop_duration=${hold.toFixed(3)},trim=duration=${dur.toFixed(3)},setpts=PTS-STARTPTS[v]`;
}

/**
 * vedit clips <project> [slot ...]
 *
 * Cuts each screen slot that has `retime` into work/clips/<slot>.mp4, timed to its narration: anchors are
 * [recording seconds, slot seconds] pairs, so a click lands on the word that names it and long waits collapse.
 */
export function makeClips(projectName: string, only: string[]): void {
  const project = loadProject(projectName);
  const slots = project.plan.screens.filter((s) => s.retime && (!only.length || only.includes(s.id)));
  if (!slots.length) throw new Error(only.length ? `No slots ${only.join(', ')} with retime` : 'No screen slots have `retime` anchors');
  mkdirSync(join(project.workDir, 'clips'), { recursive: true });
  for (const slot of slots) {
    const inputs = slot.retime!.parts.flatMap((p) => ['-i', join(project.dir, p.src)]);
    const out = clipPath(project, slot.id);
    execFileSync(ffbin('ffmpeg'), ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', retimeGraph(slot), '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), out]);
    console.log(`${slot.id.padEnd(12)} ${(slot.end - slot.start).toFixed(2)}s slot -> ${probeDuration(out).toFixed(2)}s clip`);
  }
}
