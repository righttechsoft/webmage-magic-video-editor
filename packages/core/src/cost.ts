import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface CostEntry {
  provider: string;
  operation: string;
  usd: number;
  note?: string;
}

/**
 * Tracks paid API spend for one pipeline run and refuses to go over the cap.
 * Every paid call must `reserve` its estimate first, so a run can never silently overspend.
 */
export class CostTracker {
  private spent = 0;

  constructor(
    private readonly capUsd: number,
    private readonly logPath?: string,
  ) {}

  get totalUsd(): number {
    return this.spent;
  }

  wouldExceed(estimateUsd: number): boolean {
    return this.spent + estimateUsd > this.capUsd;
  }

  /** Records the spend (and appends it to the JSONL log). Throws before recording if it would exceed the cap. */
  reserve(entry: CostEntry): void {
    if (entry.usd < 0) throw new Error('cost must be non-negative');
    if (this.wouldExceed(entry.usd)) {
      throw new Error(
        `Spend cap reached: ${entry.provider}/${entry.operation} needs $${entry.usd.toFixed(2)} ` +
          `but only $${(this.capUsd - this.spent).toFixed(2)} of $${this.capUsd.toFixed(2)} remains.`,
      );
    }
    this.spent += entry.usd;
    if (this.logPath) {
      mkdirSync(dirname(this.logPath), { recursive: true });
      appendFileSync(this.logPath, JSON.stringify({ ...entry, at: new Date().toISOString() }) + '\n');
    }
  }
}
