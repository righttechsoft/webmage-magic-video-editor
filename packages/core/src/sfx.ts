import type { Plan, Sfx } from './plan.js';

/** Built-in sounds the pipeline can synthesise; a file of the same name in a project's sfx/ folder replaces one. */
export const BUILTIN_SOUNDS = ['whoosh', 'whooshOut', 'pop', 'tick', 'ding', 'hit'] as const;

/** Cues closer together than this are thinned so effects never pile up into mush. */
const MIN_GAP = 0.18;

/** Whooshes closer together than this are thinned: one every few seconds starts to grate. */
const WHOOSH_GAP = 6;

const isWhoosh = (c: Sfx) => c.sound === 'whoosh' || c.sound === 'whooshOut';

// Clamped at 0: a cutaway at the very start would otherwise put its whoosh before the video begins.
const cue = (at: number, sound: string, volume: number): Sfx => ({ at: Math.max(0, Math.round(at * 100) / 100), sound, volume });

/**
 * Proposes sound effects from what is on screen: a pop or tick as each item reveals, a ding on check marks, a
 * hit on the burst, and a whoosh only for the big transitions (either end of a cutaway, full-frame cards),
 * at least WHOOSH_GAP apart. Graphics enter silently; a whoosh on every one got grating.
 * Camera cuts get no sound on purpose; a jump cut is cleaner without one.
 */
export function proposeSfx(plan: Plan): Sfx[] {
  const cues: Sfx[] = [];
  for (const o of plan.overlays) {
    switch (o.kind) {
      case 'browserBuild':
        cues.push(cue(o.chipAt, 'pop', 0.3));
        break;
      case 'badge':
        cues.push(...o.chips.map((c) => cue(c.at, 'tick', 0.25)));
        break;
      case 'steps':
        cues.push(...o.items.map((i) => cue(i.at, 'pop', 0.3)));
        break;
      case 'programBadge':
        cues.push(cue(o.start + 0.3, 'ding', 0.22));
        break;
      case 'checks':
        cues.push(...o.items.map((i) => cue(i.at, 'ding', 0.25)));
        break;
      case 'burst':
        cues.push(cue(o.start, 'hit', 0.45));
        break;
      case 'arrowCue':
        cues.push(cue(o.start, 'tick', 0.25));
        break;
      case 'stat':
        cues.push(cue(o.start + 1.0, 'ding', 0.22));
        break;
      case 'crosses':
        cues.push(...o.items.map((i) => cue(i.at, 'hit', 0.28)));
        break;
      case 'strike':
        cues.push(cue(o.strikeAt, 'hit', 0.3));
        break;
      case 'section':
        if (o.style === 'full') cues.push(cue(o.start, 'whoosh', 0.22), cue(o.start + 0.45, 'ding', 0.24));
        break;
      case 'seriesCard':
        cues.push(cue(o.start + 0.5, 'ding', 0.3));
        break;
      case 'chips':
        cues.push(...o.items.map((i) => cue(i.at, 'pop', 0.28)));
        break;
      case 'compare':
        cues.push(cue(o.rightAt, 'pop', 0.3));
        break;
      case 'flow':
        cues.push(...o.nodes.map((n) => cue(n.at, 'pop', 0.28)));
        break;
      case 'question':
        cues.push(cue(o.start + 0.35, 'tick', 0.25));
        break;
      case 'bars':
        cues.push(...o.items.map((i) => cue(i.at, 'pop', 0.22)));
        break;
      case 'search':
        cues.push(cue(o.start + 0.4, 'tick', 0.25));
        break;
      case 'wireframe':
        cues.push(...o.notes.map((n) => cue(n.at, 'hit', 0.25)));
        break;
      case 'callout':
        cues.push(cue(o.start, 'tick', 0.25));
        break;
      case 'mascot':
        cues.push(cue(o.start + 0.25, 'ding', 0.2));
        break;
    }
  }
  // Cutaways (B-roll and screen recordings) get a whoosh in and out. Runs that touch or overlap count as one,
  // so a montage of stills is one whoosh, not one per still.
  const cutaways = [...plan.broll, ...plan.screens].map((c) => [c.start, c.end] as const).sort((a, b) => a[0] - b[0]);
  const runs: [number, number][] = [];
  for (const [start, end] of cutaways) {
    const last = runs[runs.length - 1];
    if (last && start - last[1] < 0.6) last[1] = Math.max(last[1], end);
    else runs.push([start, end]);
  }
  for (const [start, end] of runs) cues.push(cue(start - 0.05, 'whoosh', 0.22), cue(end - 0.3, 'whooshOut', 0.16));

  // Whooshes grate when they come thick and fast, so keep them apart; a scene coming in beats one going out.
  const whooshes: Sfx[] = [];
  for (const c of cues.filter(isWhoosh).sort((a, b) => a.at - b.at)) {
    const last = whooshes[whooshes.length - 1];
    if (!last || c.at - last.at >= WHOOSH_GAP) whooshes.push(c);
    else if (last.sound === 'whooshOut' && c.sound === 'whoosh') whooshes[whooshes.length - 1] = c;
  }
  cues.splice(0, cues.length, ...cues.filter((c) => !isWhoosh(c)), ...whooshes);

  // Louder cues win when two land too close together.
  const kept: Sfx[] = [];
  for (const c of [...cues].sort((a, b) => a.at - b.at)) {
    const last = kept[kept.length - 1];
    if (last && c.at - last.at < MIN_GAP) {
      if (c.volume > last.volume) kept[kept.length - 1] = c;
    } else kept.push(c);
  }
  return kept;
}
