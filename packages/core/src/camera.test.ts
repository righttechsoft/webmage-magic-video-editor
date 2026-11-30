import { describe, expect, it } from 'vitest';
import { cameraAt, cropOrigin, EASE_SECONDS } from './camera.js';
import { parsePlan, type Shot } from './plan.js';
import { project, rectToQuad, type Point } from './homography.js';
import { proposeSfx } from './sfx.js';

const base = { scale: 1.15, panX: 0 };
const shot = (over: Partial<Shot> & { id: string; start: number; end: number }): Shot => ({
  scale: 1.3,
  panX: 0,
  enter: 'cut',
  exit: 'cut',
  ...over,
});

describe('cameraAt', () => {
  it('stays on the base framing outside every shot', () => {
    expect(cameraAt(5, [shot({ id: 'a', start: 10, end: 12 })], base)).toEqual(base);
  });

  it('jumps instantly on a cut and back again at the end', () => {
    const shots = [shot({ id: 'a', start: 10, end: 12, panX: 0.2 })];
    expect(cameraAt(9.99, shots, base)).toEqual(base);
    expect(cameraAt(10, shots, base)).toEqual({ scale: 1.3, panX: 0.2 });
    expect(cameraAt(12, shots, base)).toEqual(base);
  });

  it('drifts linearly between scale and scaleEnd', () => {
    const shots = [shot({ id: 'a', start: 0, end: 10, scale: 1.15, scaleEnd: 1.25 })];
    expect(cameraAt(5, shots, base).scale).toBeCloseTo(1.2);
  });

  it('glides in from the previous framing on an eased entrance', () => {
    const shots = [shot({ id: 'a', start: 10, end: 14, enter: 'ease' })];
    expect(cameraAt(10, shots, base).scale).toBeCloseTo(1.15);
    const mid = cameraAt(10 + EASE_SECONDS / 2, shots, base).scale;
    expect(mid).toBeGreaterThan(1.15);
    expect(mid).toBeLessThan(1.3);
    expect(cameraAt(10 + EASE_SECONDS, shots, base).scale).toBeCloseTo(1.3);
  });

  it('glides back to the base framing on an eased exit', () => {
    const shots = [shot({ id: 'a', start: 10, end: 14, exit: 'ease' })];
    const mid = cameraAt(14 + EASE_SECONDS / 2, shots, base).scale;
    expect(mid).toBeGreaterThan(1.15);
    expect(mid).toBeLessThan(1.3);
    expect(cameraAt(14 + EASE_SECONDS, shots, base).scale).toBeCloseTo(1.15);
  });
});

describe('cropOrigin', () => {
  it('pins the top edge and centres horizontally at pan 0', () => {
    const o = cropOrigin({ scale: 2, panX: 0 }, 'top', 1920, 1080);
    expect(o).toEqual({ x: 480, y: 0 });
  });

  it('reaches the source edges at pan -1 and +1', () => {
    expect(cropOrigin({ scale: 2, panX: -1 }, 'top').x).toBe(0);
    expect(cropOrigin({ scale: 2, panX: 1 }, 'top').x).toBe(960);
  });
});

const planWith = (extra: object) =>
  parsePlan({ version: 1, name: 't', mode: 'talking-head', sources: [], zoom: { scale: 1.15, anchor: 'top' }, ...extra });

describe('plan camera rules', () => {
  const s = (id: string, start: number, end: number, scale: number) => ({ id, start, end, scale });

  it('rejects a shot that zooms out past the base zoom (the logo would reappear)', () => {
    expect(() => planWith({ camera: [s('a', 0, 2, 1.05)] })).toThrow(/zooms out/);
  });

  it('rejects overlapping shots', () => {
    expect(() => planWith({ camera: [s('a', 0, 3, 1.3), s('b', 2, 4, 1.3)] })).toThrow(/overlap/);
  });
});

describe('proposeSfx', () => {
  it('cues a ding per check, with no whoosh as a graphic enters', () => {
    const plan = planWith({
      overlays: [{ id: 'c', kind: 'checks', start: 10, end: 14, items: [{ text: 'a', at: 10.1 }, { text: 'b', at: 12 }] }],
    });
    const cues = proposeSfx(plan);
    expect(cues.map((c) => c.sound)).toEqual(['ding', 'ding']);
    expect(cues.map((c) => c.at)).toEqual([10.1, 12]);
  });

  it('keeps whooshes at least six seconds apart, preferring a scene coming in over one going out', () => {
    const plan = planWith({
      screens: [{ id: 'a', start: 10, end: 14, label: 'A' }, { id: 'b', start: 17, end: 30, label: 'B' }],
      overlays: [{ id: 's', kind: 'section', style: 'full', start: 32, end: 35, title: 'x' }],
    });
    const whooshes = proposeSfx(plan).filter((c) => c.sound.startsWith('whoosh'));
    expect(whooshes.map((c) => [c.sound, c.at])).toEqual([['whoosh', 9.95], ['whoosh', 16.95], ['whoosh', 32]]);
  });
});

describe('homography', () => {
  it('maps the corners of the rectangle exactly onto the quad', () => {
    const quad: [Point, Point, Point, Point] = [[120, 80], [900, 130], [860, 620], [100, 540]];
    const h = rectToQuad(1600, 1000, quad);
    const corners: Point[] = [[0, 0], [1600, 0], [1600, 1000], [0, 1000]];
    corners.forEach((c, i) => {
      const [x, y] = project(h, c);
      expect(x).toBeCloseTo(quad[i]![0], 6);
      expect(y).toBeCloseTo(quad[i]![1], 6);
    });
  });

  it('is the identity for a quad equal to the rectangle', () => {
    const h = rectToQuad(100, 50, [[0, 0], [100, 0], [100, 50], [0, 50]]);
    const [x, y] = project(h, [40, 20]);
    expect(x).toBeCloseTo(40);
    expect(y).toBeCloseTo(20);
  });
});
