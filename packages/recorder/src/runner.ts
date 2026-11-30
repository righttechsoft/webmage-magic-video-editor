import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ActionLog, RecordingScript, Step, Target } from '@magic-video/core';
import { chromium, type Locator, type Page } from 'playwright';
import { blurScript, CURSOR_SCRIPT, easeInOut, glideMs, glideTo, type Pt } from './cursor.js';
import { Screencast } from './screencast.js';

export interface RunOptions {
  /** The project folder (storage state and outputs are relative to it). */
  projectDir: string;
  ffmpeg: string;
  headed: boolean;
  /** Allow steps marked `writes: true` to run. */
  allowWrites: boolean;
  /** Dry run: perform the steps and screenshot each one, but record no video. */
  check: boolean;
  /** Where the video, action log and check screenshots go (default `work/recording`). */
  outDir?: string;
}

export interface RunResult {
  video?: string;
  actionsFile: string;
  /** Steps that started later than their `at` time, with how late (seconds). */
  late: { step: number; by: number }[];
  checkDir?: string;
}

/** Browser to drive: the installed Chrome unless RECORDER_BROWSER=chromium asks for Playwright's own build. */
export const launchOptions = (headed: boolean) => ({
  headless: !headed,
  ...(process.env.RECORDER_BROWSER === 'chromium' ? {} : { channel: 'chrome' as const }),
  args: ['--hide-scrollbars', '--disable-infobars'],
});

export function locate(page: Page, t: Target): Locator {
  const base = t.role
    ? page.getByRole(t.role as Parameters<Page['getByRole']>[0], t.name ? { name: t.name } : {})
    : t.text
      ? page.getByText(t.text)
      : t.label
        ? page.getByLabel(t.label)
        : t.placeholder
          ? page.getByPlaceholder(t.placeholder)
          : page.locator(t.css!);
  return base.nth(t.nth);
}

const describeTarget = (t: Target) => t.role ? `${t.role}${t.name ? ` "${t.name}"` : ''}` : (t.text ?? t.label ?? t.placeholder ?? t.css ?? '?');

/** Refuses to run if any step would change real data and the caller hasn't allowed that. */
export function writeSteps(script: RecordingScript): number[] {
  return script.steps.flatMap((s, i) => (s.writes ? [i + 1] : []));
}

const POINTER_STEPS = new Set<Step['do']>(['click', 'hover', 'type', 'paste']);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runRecording(script: RecordingScript, opts: RunOptions): Promise<RunResult> {
  const writes = writeSteps(script);
  if (writes.length > 0 && !opts.allowWrites && !opts.check) {
    throw new Error(
      `Steps ${writes.join(', ')} are marked as changing real data. Re-run with --allow-writes only once the app's owner has approved recording against it.`,
    );
  }

  const origins = new Set([new URL(script.baseUrl).origin, ...script.allowedOrigins.map((o) => new URL(o).origin)]);
  const recordingDir = opts.outDir ?? join(opts.projectDir, 'work', 'recording');
  const checkDir = join(recordingDir, 'check');
  mkdirSync(recordingDir, { recursive: true });
  if (opts.check) mkdirSync(checkDir, { recursive: true });

  const browser = await chromium.launch(launchOptions(opts.headed));
  const statePath = script.storageState ? join(opts.projectDir, script.storageState) : undefined;
  if (statePath && !existsSync(statePath)) {
    await browser.close();
    throw new Error(`No saved login at ${statePath}. Run: vedit record-login <project>`);
  }
  const context = await browser.newContext({
    viewport: script.viewport,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    ...(script.mobile ? { isMobile: true, hasTouch: true } : {}),
    ...(statePath ? { storageState: statePath } : {}),
  });
  if (script.cursor) await context.addInitScript(CURSOR_SCRIPT);
  if (script.blurText.length) await context.addInitScript(blurScript(script.blurText));
  const page = await context.newPage();

  // Only top-level navigations are fenced; pages still load their fonts, scripts and images from anywhere.
  let blocked: string | undefined;
  await context.route('**/*', (route) => {
    const req = route.request();
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
      const url = req.url();
      const ok = url.startsWith('about:') || url.startsWith('data:') || origins.has(new URL(url).origin);
      if (!ok) {
        blocked = url;
        return route.abort();
      }
    }
    return route.continue();
  });

  const actions: ActionLog[] = [];
  const late: RunResult['late'] = [];
  let cast: Screencast | undefined;
  let pointer: Pt = { x: script.viewport.width * 0.55, y: script.viewport.height * 0.6 };
  const now = () => (cast ? cast.elapsed() : 0);

  try {
    await page.goto(script.baseUrl, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
    await page.mouse.move(pointer.x, pointer.y);
    if (!opts.check) {
      cast = new Screencast(page, join(recordingDir, 'frames'), script.viewport);
      await cast.start();
      await sleep(script.leadIn * 1000);
    }

    let n = 0;
    for (const step of script.steps) {
      n++;
      if (blocked) throw new Error(`Navigation to ${blocked} was blocked: outside allowedOrigins`);
      if (opts.check && step.writes) {
        console.log(`step ${n}: SKIPPED in check mode (changes real data): ${step.note ?? step.do}`);
        continue;
      }
      // `at` is when the action lands: for pointer steps that is the click or arrival, after the glide.
      const syncTo = async (lead: number) => {
        if (step.at === undefined || !cast) return;
        const wait = step.at - lead - now();
        if (wait > 0) await sleep(wait * 1000);
        else if (-wait > 0.5) late.push({ step: n, by: Math.round(-wait * 100) / 100 });
      };
      if (!POINTER_STEPS.has(step.do)) await syncTo(0);
      let log: Awaited<ReturnType<typeof perform>>;
      try {
        log = await perform(page, step, script, pointer, (p) => (pointer = p), opts.check, syncTo, now, opts.projectDir);
      } catch (e) {
        // A dry run skips the steps that change data, so a later wait for their result can't succeed.
        if (!(opts.check && step.do === 'waitFor' && writes.length > 0)) throw e;
        console.log(`step ${n}: not found in check mode (probably depends on a skipped step that changes data)`);
        continue;
      }
      const { landed, ...where } = log;
      const t = landed ?? now();
      actions.push({ t: Math.round(t * 1000) / 1000, kind: step.do, ...(step.note ? { note: step.note } : {}), ...where });
      console.log(`step ${n}/${script.steps.length}  t=${t.toFixed(2)}s  ${step.do}${'target' in step ? ' ' + describeTarget(step.target) : ''}${step.note ? '  — ' + step.note : ''}`);
      if (opts.check) await page.screenshot({ path: join(checkDir, `step-${String(n).padStart(2, '0')}.png`) });
    }

    let video: string | undefined;
    if (cast) {
      await sleep(script.leadOut * 1000);
      await cast.stop();
      video = join(recordingDir, 'screen.mp4');
      cast.encode(opts.ffmpeg, video, script.fps, script.leadOut);
    }
    const actionsFile = join(recordingDir, 'actions.json');
    writeFileSync(actionsFile, JSON.stringify({ viewport: script.viewport, fps: script.fps, actions }, null, 2));
    return { ...(video ? { video } : {}), actionsFile, late, ...(opts.check ? { checkDir } : {}) };
  } finally {
    await browser.close();
  }
}

/** Performs one step; returns where it happened for the action log. */
async function perform(
  page: Page,
  step: Step,
  script: RecordingScript,
  pointer: Pt,
  setPointer: (p: Pt) => void,
  check: boolean,
  /** Waits until the step should start so its action lands on its `at` time; `lead` is how long the step takes before landing. */
  syncTo: (lead: number) => Promise<void>,
  now: () => number,
  projectDir: string,
): Promise<Pick<ActionLog, 'x' | 'y' | 'box'> & { landed?: number }> {
  const moveTo = async (loc: Locator, preClick = 0) => {
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (!box) throw new Error('Element has no visible box');
    const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await syncTo(glideMs(pointer, to) / 1000 + preClick);
    await glideTo(page, pointer, to);
    setPointer(to);
    pointer = to;
    return { x: Math.round(to.x), y: Math.round(to.y), box: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) } };
  };
  const click = async (loc: Locator) => {
    const where = await moveTo(loc, 0.18);
    await sleep(180);
    const landed = now();
    await page.mouse.down();
    await sleep(70);
    await page.mouse.up();
    return { ...where, landed };
  };

  switch (step.do) {
    case 'goto': {
      await page.goto(new URL(step.url, script.baseUrl).toString(), { waitUntil: 'load' });
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
      return {};
    }
    case 'click': {
      const where = await click(locate(page, step.target));
      await sleep(250);
      return where;
    }
    case 'hover': {
      const where = await moveTo(locate(page, step.target));
      return { ...where, landed: now() };
    }
    case 'type': {
      const where = await click(locate(page, step.target));
      await page.keyboard.type(step.text, { delay: step.delayMs });
      return where;
    }
    case 'paste': {
      const text = step.text ?? readFileSync(join(projectDir, step.textFile!), 'utf8').trim();
      const where = await click(locate(page, step.target));
      await page.keyboard.insertText(text);
      return where;
    }
    case 'press':
      await page.keyboard.press(step.key);
      return {};
    case 'scroll': {
      // Eased, so a long showcase scroll starts and settles gently, and paced by the clock rather than a
      // step count, so it takes `seconds` however slow each round trip to the browser is.
      const ms = step.seconds * 1000;
      if (script.mobile) {
        // Phones have no wheel: animate the page scroll inside the page, one move per frame. Sent as a
        // string because tsx wraps named functions in a helper that doesn't exist in the page.
        await page.evaluate(`new Promise((done) => {
          const html = document.documentElement, before = html.style.scrollBehavior;
          html.style.scrollBehavior = 'auto';
          const by = ${step.by}, ms = ${ms}, y0 = window.scrollY, t0 = performance.now();
          const frame = (t) => {
            const p = Math.min(1, (t - t0) / ms);
            window.scrollTo(0, y0 + by * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2));
            if (p < 1) requestAnimationFrame(frame);
            else { html.style.scrollBehavior = before; done(); }
          };
          requestAnimationFrame(frame);
        })`);
        return {};
      }
      // The wheel scrolls whatever is under the pointer (a page, or a text box), so desktop keeps using it.
      const t0 = Date.now();
      let moved = 0;
      for (;;) {
        const p = Math.min(1, (Date.now() - t0) / ms);
        const dy = step.by * easeInOut(p) - moved;
        if (dy !== 0) {
          await page.mouse.wheel(0, dy);
          moved += dy;
        }
        if (p >= 1) break;
        await sleep(16);
      }
      return {};
    }
    case 'waitFor': {
      const timeout = check ? Math.min(step.timeoutMs, 2000) : step.timeoutMs;
      const loc = locate(page, step.target);
      if (step.state === 'enabled' || step.state === 'disabled') {
        await loc.waitFor({ state: 'attached', timeout });
        const want = step.state === 'enabled';
        const deadline = Date.now() + timeout;
        while ((await loc.isEnabled()) !== want) {
          if (Date.now() > deadline) throw new Error(`Timed out after ${timeout} ms waiting for ${describeTarget(step.target)} to be ${step.state}`);
          await sleep(250);
        }
      } else {
        await loc.waitFor({ state: step.state, timeout });
      }
      return {};
    }
    case 'wait':
      await sleep(step.seconds * 1000);
      return {};
  }
}
