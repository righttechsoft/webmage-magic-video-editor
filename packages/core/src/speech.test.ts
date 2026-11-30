import { describe, expect, it } from 'vitest';
import { musicGain, outroGain, presenterGain, speechIntervals } from './speech.js';

describe('speechIntervals', () => {
  it('merges words separated by short gaps and splits on long ones', () => {
    const words = [
      { start: 0, end: 0.4 },
      { start: 0.5, end: 0.9 },
      { start: 2.0, end: 2.4 },
    ];
    expect(speechIntervals(words, 0.5)).toEqual([
      [0, 0.9],
      [2.0, 2.4],
    ]);
  });

  it('sorts unordered input', () => {
    expect(speechIntervals([{ start: 3, end: 4 }, { start: 0, end: 1 }], 0.1)).toEqual([
      [0, 1],
      [3, 4],
    ]);
  });
});

describe('musicGain', () => {
  const m = { duckedVolume: 0.1, openVolume: 0.3, fadeInSeconds: 1, fadeOutSeconds: 2 };
  const speech: [number, number][] = [[2, 4]];

  it('is ducked inside speech and open well away from it', () => {
    expect(musicGain(3, speech, m, 100)).toBeCloseTo(0.1);
    expect(musicGain(10, speech, m, 100)).toBeCloseTo(0.3);
  });

  it('rises smoothly between ducked and open', () => {
    const g = musicGain(4.4, speech, m, 100);
    expect(g).toBeGreaterThan(0.1);
    expect(g).toBeLessThan(0.3);
  });

  it('fades in at the start and out at the end', () => {
    expect(musicGain(0, [], m, 100)).toBe(0);
    expect(musicGain(0.5, [], m, 100)).toBeCloseTo(0.15);
    expect(musicGain(100, [], m, 100)).toBe(0);
    expect(musicGain(99, [], m, 100)).toBeCloseTo(0.15);
  });

  it('fades out by endAt and stays silent after it (an intro bed)', () => {
    const intro = { ...m, endAt: 24 };
    expect(musicGain(20, [], intro, 100)).toBeCloseTo(0.3);
    expect(musicGain(23, [], intro, 100)).toBeCloseTo(0.15);
    expect(musicGain(24, [], intro, 100)).toBe(0);
    expect(musicGain(60, [], intro, 100)).toBe(0);
  });
});

describe('presenterGain', () => {
  const mute = [{ start: 10, end: 11 }];
  it('is silent inside a muted span and full outside it', () => {
    expect(presenterGain(10.5, mute)).toBe(0);
    expect(presenterGain(9, mute)).toBe(1);
    expect(presenterGain(12, mute)).toBe(1);
  });
  it('fades at the edges', () => {
    expect(presenterGain(9.98, mute)).toBeCloseTo(0.5);
    expect(presenterGain(11.02, mute)).toBeCloseTo(0.5);
  });
});

describe('outroGain', () => {
  const m = { duckedVolume: 0.1, openVolume: 0.2 };
  it('is silent before the cue and fades in after it', () => {
    expect(outroGain(9.9, [], m, 10, 2)).toBe(0);
    expect(outroGain(11, [], m, 10, 2)).toBeCloseTo(0.1);
    expect(outroGain(13, [], m, 10, 2)).toBeCloseTo(0.2);
  });
  it('ducks under speech', () => {
    expect(outroGain(13, [[12.5, 14]], m, 10, 2)).toBeCloseTo(0.1);
  });
});
