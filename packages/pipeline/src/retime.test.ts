import { describe, expect, it } from 'vitest';
import { retimeGraph } from './clips.js';
import { quietest } from './joinNarration.js';

describe('retimeGraph', () => {
  it('plays each anchor span at the speed that joins it, then holds to the slot length', () => {
    const g = retimeGraph({ id: 's', start: 10, end: 20, retime: { parts: [{ src: 'a.mp4', anchors: [[0, 0], [6, 2], [7, 8]] }] } });
    expect(g).toContain('trim=start=0:end=6,setpts=(PTS-STARTPTS)/3.00000'); // 6 s of recording in 2 s of slot
    expect(g).toContain('trim=start=6:end=7,setpts=(PTS-STARTPTS)/0.16667'); // 1 s stretched over 6 s
    expect(g).toContain('stop_duration=2.200'); // slot is 10 s, last anchor at 8 s, plus 0.2 s margin
    expect(g).toContain('trim=duration=10.000');
  });
  it('joins several takes, one input each', () => {
    const g = retimeGraph({ id: 's', start: 0, end: 5, retime: { parts: [{ src: 'a.mp4', anchors: [[1, 0], [2, 2]] }, { src: 'b.mp4', anchors: [[0, 2], [3, 5]] }] } });
    expect(g).toContain('[0:v]trim=start=1:end=2');
    expect(g).toContain('[1:v]trim=start=0:end=3');
    expect(g).toContain('concat=n=2');
  });
  it('rejects anchors that go backwards', () => {
    expect(() => retimeGraph({ id: 's', start: 0, end: 5, retime: { parts: [{ src: 'a.mp4', anchors: [[2, 0], [1, 2]] }] } })).toThrow(/increase/);
  });
});

describe('quietest', () => {
  it('finds the silent stretch between two loud ones', () => {
    const sr = 1000;
    const x = new Float32Array(sr); // 1 s: loud, quiet from 0.40 to 0.50, loud
    for (let i = 0; i < x.length; i++) x[i] = i >= 400 && i < 500 ? 0 : Math.sin(i);
    const c = quietest(x, sr, 0.2, 0.8, 0.6);
    expect(c).toBeGreaterThan(0.4);
    expect(c).toBeLessThan(0.5);
  });
});
