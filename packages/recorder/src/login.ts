import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from './runner.js';

/**
 * Opens a visible browser so a human can log in by hand, saving the session as it goes. Passwords never pass
 * through this tool or the plan; the saved file is the login itself, so it lives in a gitignored folder.
 */
export async function recordLogin(url: string, stateFile: string): Promise<void> {
  mkdirSync(dirname(stateFile), { recursive: true });
  const browser = await chromium.launch(launchOptions(true));
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  await page.goto(url);
  console.log('Log in in the browser window, then close the window. Your session is saved to:\n  ' + stateFile);
  // Closing the window closes its pages but not the browser process, so watch the pages, not the browser.
  // Save only while a page is open: with none open, storageState() opens throwaway pages to read
  // localStorage, which flashed windows open and shut in a loop.
  let disconnected = false;
  browser.on('disconnected', () => (disconnected = true));
  const open = () => !disconnected && context.pages().some((p) => !p.isClosed());
  while (open()) {
    await context.storageState({ path: stateFile }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 1500));
  }
  await browser.close().catch(() => undefined);
  console.log('Saved.');
}
