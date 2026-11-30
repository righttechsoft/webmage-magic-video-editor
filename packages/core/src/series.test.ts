import { describe, expect, it } from 'vitest';
import { proposeCamera } from './cameraPlan.js';
import { parseBrandKit } from './kit.js';
import { parsePlan, type Plan } from './plan.js';
import { proposeSfx } from './sfx.js';

const emptyPlan = (over: Record<string, unknown> = {}): Plan =>
  parsePlan({ version: 1, name: 't', mode: 'talking-head', sources: [], ...over });

/** One word every 0.5 s, with a sentence ending every 8 words (so a sentence start lands every 4 s). */
const words = Array.from({ length: 120 }, (_, i) => ({
  word: i % 8 === 7 ? 'end.' : 'word',
  start: i * 0.5,
  end: i * 0.5 + 0.4,
}));

describe('new overlay kinds', () => {
  it('parse with their defaults', () => {
    const plan = emptyPlan({
      overlays: [
        { id: 'a', start: 0, end: 3, kind: 'stat', value: '$500', label: 'Site' },
        { id: 'b', start: 3, end: 6, kind: 'strike', text: 'x', strikeAt: 4 },
        { id: 'c', start: 6, end: 9, kind: 'section', title: 'Hi' },
      ],
    });
    expect(plan.overlays[0]).toMatchObject({ side: 'right' });
    expect(plan.overlays[1]).toMatchObject({ side: 'left', typed: false });
    expect(plan.overlays[2]).toMatchObject({ style: 'banner' });
  });

  it('rejects an unknown icon', () => {
    expect(() => emptyPlan({ overlays: [{ id: 'a', start: 0, end: 3, kind: 'keyword', text: 'x', icon: 'rocket', side: 'left' }] })).toThrow();
  });

  it('gets sound cues', () => {
    const plan = emptyPlan({ overlays: [{ id: 'a', start: 1, end: 5, kind: 'strike', text: 'x', strikeAt: 3 }] });
    expect(proposeSfx(plan).map((c) => c.sound)).toEqual(['hit']);
  });
});

describe('screen recordings and cutaways', () => {
  it('a screen slot needs no footage yet', () => {
    const plan = emptyPlan({ screens: [{ id: 's', start: 2, end: 8, label: 'R1' }] });
    expect(plan.screens[0]).toMatchObject({ speed: 1, bubble: 'bottom-right', frame: 'browser' });
  });

  it('touching cutaways share one whoosh in and one out', () => {
    const still = { imagePrompt: 'p', motionPrompt: 'm', clipSeconds: 3 };
    const plan = emptyPlan({
      broll: [
        { id: 'a', start: 10, end: 11.5, ...still },
        { id: 'b', start: 11.3, end: 13, ...still },
        { id: 'c', start: 13.2, end: 18, ...still },
      ],
    });
    expect(proposeSfx(plan).map((c) => c.sound)).toEqual(['whoosh', 'whooshOut']);
  });
});

describe('proposeCamera', () => {
  it('changes framing on sentence starts and never under a cutaway', () => {
    const plan = emptyPlan({ screens: [{ id: 's', start: 20, end: 30, label: 'R1' }] });
    const shots = proposeCamera(plan, words, 60);
    expect(shots.length).toBeGreaterThan(3);
    const starts = new Set(words.filter((_, i) => i === 0 || i % 8 === 0).map((w) => w.start));
    for (const s of shots) {
      expect(starts.has(s.start) || s.start === 30).toBe(true);
      expect(s.end <= 20 || s.start >= 30).toBe(true);
    }
  });

  it('shifts the presenter away from a card, and scales only when cards are on both sides', () => {
    const card = (side: string) => ({ id: side, start: 0, end: 60, kind: 'keyword', text: 'x', icon: 'star', side });
    const right = proposeCamera(emptyPlan({ overlays: [card('right')] }), words, 60);
    expect(right.filter((s) => s.panX !== 0).every((s) => s.panX > 0)).toBe(true);
    const both = proposeCamera(emptyPlan({ overlays: [card('right'), { ...card('left'), id: 'l' }] }), words, 60);
    expect(both.every((s) => s.panX === 0)).toBe(true);
  });

  it('keeps every shot at or above the base zoom', () => {
    const plan = emptyPlan({ zoom: { scale: 1.15, anchor: 'top' } });
    const shots = proposeCamera(plan, words, 60);
    expect(Math.min(...shots.map((s) => Math.min(s.scale, s.scaleEnd ?? s.scale)))).toBeGreaterThanOrEqual(1.15);
    expect(() => emptyPlan({ zoom: { scale: 1.15, anchor: 'top' }, camera: shots })).not.toThrow();
  });
});

describe('brand kit', () => {
  it('parses and rejects an unknown theme', () => {
    const kit = parseBrandKit({ name: 'S', theme: 'magic', total: 3, mascots: { hero: 'a.png' } });
    expect(kit.fonts).toEqual([]);
    expect(() => parseBrandKit({ name: 'S', theme: 'pink', total: 3 })).toThrow();
  });
});
