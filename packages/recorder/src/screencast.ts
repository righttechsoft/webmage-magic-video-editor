import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CDPSession, Page } from 'playwright';

interface Frame {
  file: string;
  /** Seconds, from Chrome's clock. */
  ts: number;
}

/**
 * Captures the page as JPEG frames via Chrome's screencast, with exact timestamps. Frames only arrive when
 * the page changes, so a static screen costs nothing and the encoder holds the last frame.
 */
export class Screencast {
  private session?: CDPSession;
  private frames: Frame[] = [];
  private pending: Promise<unknown>[] = [];

  constructor(
    private page: Page,
    private dir: string,
    private size: { width: number; height: number },
  ) {}

  /** Wall-clock time (ms) the first frame was captured, aligning script time with video time. */
  firstFrameMs?: number;

  async start(): Promise<void> {
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.session = await this.page.context().newCDPSession(this.page);
    this.session.on('Page.screencastFrame', (e) => {
      const index = this.frames.length;
      const file = join(this.dir, `f${String(index).padStart(6, '0')}.jpg`);
      this.frames.push({ file, ts: e.metadata.timestamp ?? Date.now() / 1000 });
      if (index === 0) this.firstFrameMs = (e.metadata.timestamp ?? Date.now() / 1000) * 1000;
      writeFileSync(file, Buffer.from(e.data, 'base64'));
      // Chrome pauses the stream until each frame is acknowledged.
      this.pending.push(this.session!.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => undefined));
    });
    await this.session.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 95,
      maxWidth: this.size.width,
      maxHeight: this.size.height,
      everyNthFrame: 1,
    });
    // The stream starts on the first visual change; wait for it so timing has an anchor.
    const deadline = Date.now() + 5000;
    while (this.frames.length === 0 && Date.now() < deadline) await this.page.waitForTimeout(50);
    if (this.frames.length === 0) throw new Error('Screencast produced no frames (is the page blank?)');
  }

  /** Seconds since the first captured frame. */
  elapsed(): number {
    return this.firstFrameMs === undefined ? 0 : (Date.now() - this.firstFrameMs) / 1000;
  }

  /** Wall-clock time (seconds) recording stopped, so a page that went still near the end isn't cut short. */
  private stoppedAt?: number;

  async stop(): Promise<number> {
    this.stoppedAt = Date.now() / 1000;
    await this.session?.send('Page.stopScreencast').catch(() => undefined);
    await Promise.all(this.pending);
    return this.frames.length;
  }

  /**
   * Encodes the frames to a constant-frame-rate H.264 MP4, holding each frame until the next arrives and the
   * last one until recording stopped (or for `holdLastSeconds` if it was never stopped).
   */
  encode(ffmpeg: string, output: string, fps: number, holdLastSeconds: number): void {
    if (this.frames.length === 0) throw new Error('No frames to encode');
    const lines: string[] = [];
    let total = 0;
    this.frames.forEach((f, i) => {
      const next = this.frames[i + 1];
      const hold = this.stoppedAt !== undefined ? this.stoppedAt - f.ts : holdLastSeconds;
      const duration = next ? Math.max(0.001, next.ts - f.ts) : Math.max(0.04, hold);
      total += duration;
      lines.push(`file '${f.file.replace(/\\/g, '/')}'`, `duration ${duration.toFixed(4)}`);
    });
    // The concat demuxer ignores the last duration unless the final file is repeated, and then plays the repeat
    // for that long again, so the output is cut at the real length.
    lines.push(`file '${this.frames[this.frames.length - 1]!.file.replace(/\\/g, '/')}'`);
    const list = join(this.dir, 'frames.txt');
    writeFileSync(list, lines.join('\n'));
    execFileSync(
      ffmpeg,
      ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-t', total.toFixed(3), '-vf', `fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-movflags', '+faststart', output],
      { stdio: 'inherit' },
    );
    // The JPEG frames are only an intermediate: one video's recordings left 66,000 of them (20 GB) behind. Once the MP4
    // exists they go, unless RECORD_KEEP_FRAMES=1 asks to keep them (e.g. to re-encode at another quality).
    if (process.env.RECORD_KEEP_FRAMES !== '1') rmSync(this.dir, { recursive: true, force: true });
  }
}
