import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePlan, type Plan } from '@magic-video/core';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

export interface Project {
  name: string;
  dir: string;
  workDir: string;
  /** Media staged here is what Remotion's `staticFile()` can see. */
  publicDir: string;
  outDir: string;
  planPath: string;
  plan: Plan;
}

export function loadProject(name: string): Project {
  const dir = join(REPO_ROOT, 'projects', name);
  const planPath = join(dir, 'plan.json');
  if (!existsSync(planPath)) throw new Error(`No plan.json in ${dir}`);
  const project: Project = {
    name,
    dir,
    workDir: join(dir, 'work'),
    publicDir: join(dir, 'work', 'public'),
    outDir: join(dir, 'out'),
    planPath,
    plan: parsePlan(JSON.parse(readFileSync(planPath, 'utf8'))),
  };
  for (const d of [project.workDir, project.publicDir, project.outDir]) mkdirSync(d, { recursive: true });
  return project;
}

export function savePlan(project: Project): void {
  writeFileSync(project.planPath, JSON.stringify(project.plan, null, 2) + '\n');
}

export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
}

export function loadTranscriptWords(project: Project): TranscriptWord[] {
  const path = join(project.workDir, 'transcript.json');
  if (!existsSync(path)) throw new Error('No transcript yet. Run: vedit transcribe <project>');
  const t = JSON.parse(readFileSync(path, 'utf8')) as { segments: { words: TranscriptWord[] }[] };
  return t.segments.flatMap((s) => s.words);
}
