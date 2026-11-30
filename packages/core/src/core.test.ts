import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CostTracker, loadConfig, parsePlan, requireKey } from './index.js';

describe('PlanSchema', () => {
  const base = {
    version: 1,
    name: 'demo',
    mode: 'tutorial',
    sources: [{ id: 'screen', path: 'screen.mp4', kind: 'screen' }],
  };

  it('accepts a minimal plan and defaults the lists', () => {
    const plan = parsePlan(base);
    expect(plan.segments).toEqual([]);
    expect(plan.cuts).toEqual([]);
  });

  it('rejects a segment whose span ends before it starts', () => {
    expect(() =>
      parsePlan({
        ...base,
        segments: [
          {
            id: 's1',
            text: 'hello',
            source: { sourceId: 'screen', start: 5, end: 2 },
            target: { start: 0, end: 3 },
            speed: 1,
            confidence: 0.9,
          },
        ],
      }),
    ).toThrow();
  });

  it('rejects an unknown mode', () => {
    expect(() => parsePlan({ ...base, mode: 'vlog' })).toThrow();
  });
});

describe('CostTracker', () => {
  it('refuses spend past the cap and does not record it', () => {
    const t = new CostTracker(1);
    t.reserve({ provider: 'fal', operation: 'still', usd: 0.6 });
    expect(t.wouldExceed(0.5)).toBe(true);
    expect(() => t.reserve({ provider: 'fal', operation: 'clip', usd: 0.5 })).toThrow(/cap/);
    expect(t.totalUsd).toBeCloseTo(0.6);
  });

  it('appends each reservation to the JSONL log', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cost-'));
    try {
      const log = join(dir, 'work', 'costs.jsonl');
      const t = new CostTracker(5, log);
      t.reserve({ provider: 'elevenlabs', operation: 'stt', usd: 0.1 });
      const lines = readFileSync(log, 'utf8').trim().split('\n');
      expect(lines).toHaveLength(1);
      expect(JSON.parse(lines[0]!)).toMatchObject({ provider: 'elevenlabs', usd: 0.1 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('loadConfig', () => {
  it('treats PASTE_..._HERE placeholders as unset and keeps real values', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cfg-'));
    const names = ['ELEVENLABS_API_KEY', 'FAL_KEY', 'RUN_SPEND_CAP_USD'];
    const saved = names.map((n) => process.env[n]);
    try {
      for (const n of names) delete process.env[n];
      writeFileSync(
        join(dir, '.env'),
        'ELEVENLABS_API_KEY=PASTE_ELEVENLABS_KEY_HERE\nFAL_KEY=real-looking-key\nRUN_SPEND_CAP_USD=2\n',
      );
      const cfg = loadConfig(dir);
      expect(cfg.elevenlabsApiKey).toBeUndefined();
      expect(cfg.falKey).toBe('real-looking-key');
      expect(cfg.runSpendCapUsd).toBe(2);
    } finally {
      names.forEach((n, i) => {
        if (saved[i] === undefined) delete process.env[n];
        else process.env[n] = saved[i];
      });
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('requireKey', () => {
  it('names the missing variable without leaking values', () => {
    expect(() => requireKey(undefined, 'FAL_KEY')).toThrow(/FAL_KEY/);
    expect(requireKey('abc', 'FAL_KEY')).toBe('abc');
  });
});
