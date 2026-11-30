import type { Page } from 'playwright';

/**
 * Injected into every page. Browser video doesn't capture the real mouse pointer, so this draws one
 * that follows mouse events, with a ripple on each click, the way tutorial recordings usually look.
 * Only the top frame draws. A same-origin iframe (e.g. a site preview inside an editor) passes its mouse
 * events up, offset by where it sits, so there is one pointer and it keeps moving over the iframe.
 * Cross-origin iframes can't reach their parent; over those the pointer holds at the iframe's edge.
 */
export const CURSOR_SCRIPT = `
(() => {
  if (window.__recCursor) return;
  window.__recCursor = true;
  if (window !== window.top) {
    const up = (x, y, down) => {
      try {
        const r = window.frameElement && window.frameElement.getBoundingClientRect();
        if (r && window.parent.__recPoint) window.parent.__recPoint(x + r.left, y + r.top, down);
      } catch (e) {}
    };
    window.__recPoint = up;
    addEventListener('mousemove', (e) => up(e.clientX, e.clientY, false), true);
    addEventListener('mousedown', (e) => up(e.clientX, e.clientY, true), true);
    return;
  }
  const add = () => {
    const cursor = document.createElement('div');
    cursor.style.cssText = 'position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s;will-change:transform;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))';
    cursor.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M4 2 L4 22 L9.2 17.4 L12.6 25 L16 23.6 L12.7 16.2 L19.6 16 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(cursor);
    const style = document.createElement('style');
    style.textContent = '@keyframes __rec_ripple{from{transform:translate(-50%,-50%) scale(.3);opacity:.55}to{transform:translate(-50%,-50%) scale(1.5);opacity:0}}';
    document.documentElement.appendChild(style);
    const move = (x, y) => {
      cursor.style.opacity = '1';
      cursor.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    };
    const ripple = (x, y) => {
      const r = document.createElement('div');
      r.style.cssText = 'position:fixed;left:' + x + 'px;top:' + y + 'px;width:56px;height:56px;border-radius:50%;background:rgba(255,190,40,.4);border:3px solid rgba(255,170,0,.95);box-sizing:border-box;z-index:2147483646;pointer-events:none;animation:__rec_ripple .5s ease-out forwards';
      document.documentElement.appendChild(r);
      setTimeout(() => r.remove(), 600);
    };
    window.__recPoint = (x, y, down) => { move(x, y); if (down) ripple(x, y); };
    addEventListener('mousemove', (e) => move(e.clientX, e.clientY), true);
    addEventListener('mousedown', (e) => ripple(e.clientX, e.clientY), true);
  };
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add);
})();
`;

export type Pt = { x: number; y: number };

/** Ease-in-out, so the pointer accelerates and settles like a hand rather than a robot. */
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * Points along a gently curved path from `from` to `to`. The curve bows sideways by a few percent of the
 * distance and is deterministic, so the same script always produces the same motion.
 */
export function pathPoints(from: Pt, to: Pt, steps: number): Pt[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const bow = Math.min(60, dist * 0.06);
  // Unit normal to the straight line.
  const nx = dist === 0 ? 0 : -dy / dist;
  const ny = dist === 0 ? 0 : dx / dist;
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = easeInOut(i / steps);
    const arc = Math.sin(Math.PI * t) * bow;
    out.push({ x: from.x + dx * t + nx * arc, y: from.y + dy * t + ny * arc });
  }
  return out;
}

/** How long a pointer move takes: quick for short hops, up to a second across the screen. */
export const glideMs = (from: Pt, to: Pt) => Math.round(Math.max(300, Math.min(1000, 300 + Math.hypot(to.x - from.x, to.y - from.y) * 0.8)));

/** Moves the pointer along a human-looking path, on a fixed schedule so the duration is predictable. */
export async function glideTo(page: Page, from: Pt, to: Pt): Promise<void> {
  const total = glideMs(from, to);
  const steps = Math.max(8, Math.round(total / 16));
  const start = Date.now();
  let i = 0;
  for (const p of pathPoints(from, to, steps)) {
    i++;
    await page.mouse.move(p.x, p.y);
    const wait = start + (total * i) / steps - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
  }
}

/**
 * Init script that blurs every block (paragraph, list item, table cell, form field…) whose own text contains one of
 * `words`, case-insensitive, and keeps doing so as the page changes. Inline elements are skipped up to their block, so a
 * whole line or paragraph is blurred rather than a single word (which would still give its length away).
 */
export function blurScript(words: string[]): string {
  return `(() => {
  const words = ${JSON.stringify(words.map((w) => w.toLowerCase()))};
  if (!words.length) return;
  const hit = (s) => { s = (s || '').toLowerCase(); return words.some((w) => s.includes(w)); };
  const block = (el) => {
    // A form field's text is its own; inline-block things (buttons, badges) count as blocks. Only plain inline text climbs.
    if (el && el.closest('textarea, input, select')) return el.closest('textarea, input, select');
    while (el && el !== document.body && getComputedStyle(el).display === 'inline') el = el.parentElement;
    return el && el !== document.body ? el : null;
  };
  const mark = (el) => { if (el && !el.dataset.recBlur) { el.dataset.recBlur = '1'; el.style.setProperty('filter', 'blur(6px)', 'important'); } };
  const scan = () => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (hit(n.nodeValue)) mark(block(n.parentElement));
    for (const f of document.querySelectorAll('input, textarea')) if (hit(f.value) || hit(f.placeholder)) mark(f);
  };
  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; scan(); }); } };
  const start = () => { scan(); new MutationObserver(later).observe(document.body, { subtree: true, childList: true, characterData: true }); };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
})();`;
}
