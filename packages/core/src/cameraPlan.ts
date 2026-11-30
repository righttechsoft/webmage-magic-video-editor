import type { Overlay, Plan, Shot } from './plan.js';
import type { TimedWord } from './speech.js';

/** A transcribed word with its text, so sentence ends can be found from the punctuation. */
export type SpokenWord = TimedWord & { word: string };

/** Which side of the frame an overlay occupies, so the presenter can shift away from it. */
function sideOf(o: Overlay): 'left' | 'right' | 'both' | undefined {
  switch (o.kind) {
    case 'browserBuild':
    case 'steps':
    case 'lowerThird':
      return 'left';
    case 'badge':
    case 'programBadge':
    case 'burst':
      return 'right';
    case 'compare':
      return 'both';
    case 'keyword':
    case 'checks':
    case 'stat':
    case 'crosses':
    case 'strike':
    case 'chips':
    case 'question':
    case 'bars':
    case 'search':
    case 'wireframe':
      return o.side === 'center' ? undefined : o.side;
    case 'mascot':
      return o.side;
    default:
      return undefined;
  }
}

/** Overlays that cover the presenter completely, so a camera move under them would be wasted. */
const coversPresenter = (o: Overlay) => (o.kind === 'section' && o.style === 'full') || o.kind === 'seriesCard';

type Beat = 'wide' | 'medium' | 'drift' | 'tight';
/** The rhythm of framings. Wide beats are the base framing (no shot); each change is a cut on a sentence start. */
const RHYTHM: Beat[] = ['wide', 'medium', 'wide', 'drift', 'tight', 'wide', 'medium', 'drift'];
/**
 * Inside a look (the presenter playing a role), each speaker change is already a cut, so every framing must differ
 * clearly from the last: no drifts, which start at the base framing and end only a little tighter.
 */
const TURN_RHYTHM: Beat[] = ['wide', 'medium', 'wide', 'tight'];
const LENGTH: Record<Beat, number> = { wide: 4.4, medium: 4.8, drift: 5.4, tight: 3.6 };

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Proposes camera moves for a presenter-only video: the framing changes about every 4-5 seconds, always on the
 * first word of a sentence, cycling between the base framing, a medium punch-in, a slow push and a tight
 * punch-in. Nothing is placed under B-roll, screen recordings or full-frame cards, and the presenter is nudged
 * away from whichever side a card is on.
 */
export function proposeCamera(plan: Plan, words: SpokenWord[], duration: number): Shot[] {
  const floor = plan.zoom?.scale ?? 1;
  const startsAfter = (end: RegExp) => words.filter((w, i) => i === 0 || end.test(words[i - 1]!.word)).map((w) => w.start);
  const sentenceStarts = startsAfter(/[.?!]["')]?$/);
  // Long run-on sentences fall back to a clause break so a shot never drags on.
  const clauseStarts = startsAfter(/[,;:.?!]["')]?$/);

  const blocked = [
    ...plan.broll.map((b) => [b.start, b.end] as const),
    ...plan.screens.map((s) => [s.start, s.end] as const),
    ...plan.overlays.filter(coversPresenter).map((o) => [o.start, o.end] as const),
  ].sort((a, b) => a[0] - b[0]);

  // A change of look (mirrored, greyed, a new speaker tag) is a cut of its own. Framing changes land exactly on it,
  // never a few frames before or after, which reads as a flicker: the scene changes, then crops in.
  const lookCuts = [...new Set(plan.looks.flatMap((l) => [l.start, l.end]))].sort((a, b) => a - b);
  const inLook = (x: number) => plan.looks.some((l) => x >= l.start - 0.05 && x < l.end - 0.05);

  const shots: Shot[] = [];
  let t = 0;
  let n = 0;
  let m = 0;
  let last: Beat | undefined;
  let flip = 1;
  while (t < duration - 2) {
    const inside = blocked.find(([s, e]) => t >= s - 0.05 && t < e);
    if (inside) {
      t = inside[1];
      continue;
    }
    let beat: Beat;
    if (inLook(t)) {
      beat = TURN_RHYTHM[m++ % TURN_RHYTHM.length]!;
      if (beat === last) beat = TURN_RHYTHM[m++ % TURN_RHYTHM.length]!;
    } else {
      beat = RHYTHM[n++ % RHYTHM.length]!;
      if (beat === last) beat = RHYTHM[n++ % RHYTHM.length]!;
    }
    const nextBlock = blocked.find(([s]) => s > t);
    // End on the first sentence start at least ~80% of the beat length away, or at the next cutaway.
    const want = t + LENGTH[beat];
    let end = sentenceStarts.find((s) => s >= want - 0.8 && s <= want + 2.5 && s > t + 2.4) ?? clauseStarts.find((s) => s >= want - 0.4 && s > t + 2.4) ?? want;
    // A look change inside the shot, or just after it, ends the shot there instead.
    const lookCut = lookCuts.find((c) => c > t + 0.05);
    const onLook = lookCut !== undefined && lookCut < end + 1.2;
    if (onLook) end = lookCut;
    if (nextBlock && end > nextBlock[0]) end = nextBlock[0];
    end = Math.min(end, duration);
    if (end - t < (onLook ? 1.2 : 2)) {
      t = end;
      continue;
    }
    last = beat;
    if (beat !== 'wide') {
      const active = plan.overlays.filter((o) => o.start < end && o.end > t).map(sideOf);
      const left = active.includes('left');
      const right = active.includes('right');
      // Cards on both sides leave no room to shift the presenter, so those beats only scale (a gentler cut).
      const boxedIn = active.includes('both') || (left && right);
      // A card on the right means the presenter moves left (positive pan), and vice versa.
      const dir = boxedIn ? 0 : right ? 1 : left ? -1 : (flip *= -1);
      const id = `cam-${shots.length + 1}`;
      if (beat === 'drift') {
        const base = Math.max(floor, 1);
        shots.push({ id, start: round(t), end: round(end), scale: base, scaleEnd: round(base + (boxedIn ? 0.07 : 0.1)), panX: 0, enter: 'cut', exit: 'cut' });
      } else {
        const scale = boxedIn ? (beat === 'tight' ? 1.14 : 1.1) : beat === 'tight' ? 1.32 : 1.18;
        shots.push({ id, start: round(t), end: round(end), scale: Math.max(floor, scale), panX: round(dir * (beat === 'tight' ? 0.25 : 0.15)), enter: 'cut', exit: 'cut' });
      }
    }
    t = end;
  }
  return shots;
}
