/** Pure helpers for vertical shorts: choosing where to cut between words, joining clips, and caption pages. */

export interface Word {
  word: string;
  start: number;
  end: number;
}

/** Where the cut into and out of one clip may land: the gaps around its first and last spoken words. */
export interface CutWindows {
  words: Word[];
  /** Search window for the cut in: after the previous word, up to the first word's onset. */
  inWindow: [number, number];
  /** Search window for the cut out: from the last word's end, before the next word. */
  outWindow: [number, number];
}

/**
 * The words a clip covers (those starting inside `[start, end]`, with a little slack for rounded times) and the
 * quiet gaps either side where its cuts can go, never reaching into a neighbouring word.
 */
export function cutWindows(all: Word[], start: number, end: number, slack = 0.15, reach = 0.35): CutWindows {
  const sorted = [...all].sort((a, b) => a.start - b.start);
  const firstIdx = sorted.findIndex((w) => w.start >= start - slack);
  let lastIdx = -1;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i]!.start <= end + slack && sorted[i]!.end <= end + slack + 0.6) {
      lastIdx = i;
      break;
    }
  }
  if (firstIdx < 0 || lastIdx < firstIdx) throw new Error(`no words between ${start}s and ${end}s`);
  const first = sorted[firstIdx]!;
  const last = sorted[lastIdx]!;
  const prev = sorted[firstIdx - 1];
  const next = sorted[lastIdx + 1];
  const inWindow: [number, number] = [Math.max(prev?.end ?? 0, first.start - reach), first.start + 0.02];
  const outWindow: [number, number] = [last.end - 0.02, Math.min(next?.start ?? Infinity, last.end + reach)];
  return { words: sorted.slice(firstIdx, lastIdx + 1), inWindow, outWindow };
}

/** Index of the quietest run of `span` samples in `rms` (one value per analysis window). Ties go to `prefer`. */
export function quietest(rms: number[], span = 2, prefer: 'early' | 'late' = 'early'): number {
  let best = 0;
  let bestSum = Infinity;
  for (let i = 0; i + span <= Math.max(span, rms.length); i++) {
    let sum = 0;
    for (let k = 0; k < span; k++) sum += rms[i + k] ?? 0;
    const better = prefer === 'early' ? sum < bestSum - 1e-9 : sum <= bestSum + 1e-9;
    if (better) {
      best = i;
      bestSum = sum;
    }
  }
  return Math.min(rms.length - 1, best + Math.floor(span / 2));
}

export interface ClipCut {
  id: string;
  day?: number;
  /** Cut points in the source, in whole frames. */
  inFrame: number;
  outFrame: number;
  words: Word[];
}

export interface JoinedSpan {
  id: string;
  day?: number;
  /** Where the clip sits on the short's timeline (seconds). */
  start: number;
  end: number;
  /** The source time that plays at `start`. */
  sourceIn: number;
}

/** Lays the clips end to end and moves their words onto the short's timeline. */
export function joinClips(cuts: ClipCut[], fps: number): { spans: JoinedSpan[]; words: Word[]; frames: number } {
  const spans: JoinedSpan[] = [];
  const words: Word[] = [];
  let at = 0;
  for (const c of cuts) {
    if (c.outFrame <= c.inFrame) throw new Error(`${c.id}: cut out (${c.outFrame}) is not after cut in (${c.inFrame})`);
    const sourceIn = c.inFrame / fps;
    const length = c.outFrame - c.inFrame;
    const start = at / fps;
    const end = (at + length) / fps;
    spans.push({ id: c.id, ...(c.day ? { day: c.day } : {}), start, end, sourceIn });
    for (const w of c.words) {
      const ws = Math.max(start, start + (w.start - sourceIn));
      const we = Math.min(end, start + (w.end - sourceIn));
      if (we > ws) words.push({ word: w.word, start: round3(ws), end: round3(we) });
    }
    at += length;
  }
  return { spans, words, frames: at };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export interface CaptionPage {
  start: number;
  end: number;
  words: Word[];
}

/** A word as it should read on screen: no stray spaces or trailing commas and full stops (questions keep their mark). */
export function captionText(word: string): string {
  return word.trim().replace(/[,.;:]+$/, '');
}

/**
 * Groups words into short caption pages: a new page after `maxWords` words, after `maxChars` characters, at the end
 * of a sentence, or across a pause. Each page stays up until the next begins (or briefly after its last word).
 */
export function captionPages(all: Word[], maxWords = 4, maxChars = 22, pause = 0.45): CaptionPage[] {
  // Whisper splits "mobile-friendly" into "mobile" + "-friendly" and "$10,000" into "$10" + ",000"; glue them back.
  const words: Word[] = [];
  for (const w of all) {
    const t = w.word.trim();
    const prev = words[words.length - 1];
    if (prev && /^([-'’]|,\d)/.test(t)) words[words.length - 1] = { word: prev.word.trim() + t, start: prev.start, end: w.end };
    else if (t) words.push({ word: t, start: w.start, end: w.end });
  }
  const pages: CaptionPage[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) pages.push({ start: cur[0]!.start, end: cur[cur.length - 1]!.end, words: cur });
    cur = [];
  };
  for (const w of words) {
    const last = cur[cur.length - 1];
    const chars = cur.reduce((n, x) => n + captionText(x.word).length + 1, 0) + captionText(w.word).length;
    if (cur.length && (cur.length >= maxWords || chars > maxChars || (last && w.start - last.end > pause))) flush();
    cur.push(w);
    if (/[.?!]["”]?$/.test(w.word.trim())) flush();
  }
  flush();
  for (let i = 0; i < pages.length; i++) {
    const next = pages[i + 1];
    const page = pages[i]!;
    page.end = next ? Math.min(next.start, page.end + 0.6) : page.end + 0.4;
  }
  return pages;
}
