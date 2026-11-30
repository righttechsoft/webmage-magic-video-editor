import { describe, expect, it } from 'vitest';
import { parsePlan } from './plan.js';
import { captionPages, captionText, cutWindows, joinClips, quietest, type Word } from './short.js';

const w = (word: string, start: number, end: number): Word => ({ word, start, end });
const words = [w(' One', 1.0, 1.3), w(' two', 1.4, 1.7), w(' three.', 1.8, 2.2), w(' Four', 3.0, 3.3), w(' five', 3.4, 3.8), w(' six', 4.5, 4.9)];

describe('cutWindows', () => {
  it('takes the words inside the span and stops the windows at the neighbouring words', () => {
    const c = cutWindows(words, 3.0, 3.8);
    expect(c.words.map((x) => x.word.trim())).toEqual(['Four', 'five']);
    expect(c.inWindow[0]).toBeCloseTo(2.65); // 0.35 s before "Four", still after "three." ends at 2.2
    expect(c.inWindow[1]).toBeCloseTo(3.02);
    expect(c.outWindow[1]).toBeCloseTo(4.15); // capped 0.35 s after "five", before "six" at 4.5
  });
  it('never reaches back into the previous word', () => {
    const c = cutWindows(words, 1.4, 2.2);
    expect(c.inWindow[0]).toBeCloseTo(1.3);
  });
  it('fails loudly when the span has no words', () => {
    expect(() => cutWindows(words, 10, 12)).toThrow(/no words/);
  });
});

describe('quietest', () => {
  it('finds the lowest-energy run', () => {
    expect(quietest([5, 4, 0.1, 0.1, 3, 6], 2)).toBe(3);
  });
});

describe('joinClips', () => {
  it('lays clips end to end on whole frames and moves the words with them', () => {
    const { spans, words: out, frames } = joinClips(
      [
        { id: 'a', day: 1, inFrame: 25, outFrame: 60, words: [words[0]!, words[1]!] },
        { id: 'b', day: 3, inFrame: 74, outFrame: 96, words: [words[3]!] },
      ],
      25,
    );
    expect(frames).toBe(57);
    expect(spans[1]).toMatchObject({ id: 'b', day: 3, start: 1.4, sourceIn: 2.96 });
    expect(out[0]).toEqual({ word: ' One', start: 0, end: 0.3 });
    expect(out[2]!.start).toBeCloseTo(1.44);
  });
});

describe('captionPages', () => {
  it('breaks on sentence ends, pauses and the word limit', () => {
    const pages = captionPages(words, 4);
    expect(pages.map((p) => p.words.map((x) => captionText(x.word)).join(' '))).toEqual(['One two three', 'Four five', 'six']);
  });
  it('glues split hyphenated words back together', () => {
    const pages = captionPages([w(' mobile', 0, 0.4), w(' -friendly', 0.4, 0.8)]);
    expect(pages[0]!.words.map((x) => x.word)).toEqual(['mobile-friendly']);
    expect(captionPages([w(' $10', 0, 0.3), w(' ,000', 0.3, 0.6)])[0]!.words.map((x) => x.word)).toEqual(['$10,000']);
  });
  it('keeps question marks but drops commas', () => {
    expect(captionText(' right?')).toBe('right?');
    expect(captionText(' Okay,')).toBe('Okay');
  });
});

describe('short plans', () => {
  it('needs clips', () => {
    expect(() => parsePlan({ version: 1, name: 's', mode: 'short', sources: [] })).toThrow(/short/);
  });
  it('fills in the end card and caption defaults', () => {
    const plan = parsePlan({ version: 1, name: 's', mode: 'short', sources: [], short: { clips: [{ id: 'a', source: 'x.mp4', transcript: 't.json', start: 1, end: 2 }] } });
    expect(plan.short?.endCard.keyword).toBe('GUIDE');
    expect(plan.short?.endCard.url).toBeUndefined();
    expect(plan.short?.captions.maxWords).toBe(4);
    expect(plan.short?.bubble.show).toBe(true);
  });
});
