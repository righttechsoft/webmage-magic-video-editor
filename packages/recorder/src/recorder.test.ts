import { parseRecordingScript } from '@magic-video/core';
import { describe, expect, it } from 'vitest';
import { glideMs, pathPoints } from './cursor.js';
import { writeSteps } from './runner.js';

describe('pathPoints', () => {
  const pts = pathPoints({ x: 0, y: 0 }, { x: 400, y: 300 }, 20);

  it('ends exactly on the target', () => {
    expect(pts[pts.length - 1]).toEqual({ x: 400, y: 300 });
  });

  it('is deterministic and eases in and out (small steps at the ends, big in the middle)', () => {
    expect(pathPoints({ x: 0, y: 0 }, { x: 400, y: 300 }, 20)).toEqual(pts);
    const step = (i: number) => Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.y - pts[i]!.y);
    expect(step(9)).toBeGreaterThan(step(0) * 3);
    expect(step(9)).toBeGreaterThan(step(17) * 3);
  });

  it('handles a zero-length move', () => {
    expect(pathPoints({ x: 5, y: 5 }, { x: 5, y: 5 }, 8).every((p) => p.x === 5 && p.y === 5)).toBe(true);
  });
});

describe('glideMs', () => {
  it('scales with distance within 300-1000 ms', () => {
    expect(glideMs({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(308);
    expect(glideMs({ x: 0, y: 0 }, { x: 5000, y: 0 })).toBe(1000);
  });
});

describe('recording script', () => {
  const base = { baseUrl: 'https://app.example.com' };

  it('applies defaults and finds the steps that change data', () => {
    const script = parseRecordingScript({
      ...base,
      steps: [
        { do: 'click', target: { role: 'button', name: 'Save' } },
        { do: 'click', target: { text: 'Delete' }, writes: true },
      ],
    });
    expect(script.viewport).toEqual({ width: 1920, height: 1080 });
    expect(script.fps).toBe(25);
    expect(writeSteps(script)).toEqual([2]);
  });

  it('rejects a target with nothing to find it by', () => {
    expect(() => parseRecordingScript({ ...base, steps: [{ do: 'click', target: {} }] })).toThrow();
  });

  it('needs exactly one of text or textFile on a paste', () => {
    const paste = (extra: object) => ({ ...base, steps: [{ do: 'paste', target: { placeholder: 'Describe' }, ...extra }] });
    expect(() => parseRecordingScript(paste({ text: 'hi' }))).not.toThrow();
    expect(() => parseRecordingScript(paste({ textFile: 'build-prompt.md' }))).not.toThrow();
    expect(() => parseRecordingScript(paste({}))).toThrow();
    expect(() => parseRecordingScript(paste({ text: 'hi', textFile: 'x.md' }))).toThrow();
  });

  it('defaults waitFor to visible and accepts enabled/disabled', () => {
    const s = parseRecordingScript({ ...base, steps: [{ do: 'waitFor', target: { role: 'button', name: 'Send' } }, { do: 'waitFor', target: { role: 'button', name: 'Send' }, state: 'enabled', timeoutMs: 600000 }] });
    expect(s.steps.map((x) => (x.do === 'waitFor' ? x.state : ''))).toEqual(['visible', 'enabled']);
  });

  it('rejects an empty script', () => {
    expect(() => parseRecordingScript({ ...base, steps: [] })).toThrow();
  });
});
