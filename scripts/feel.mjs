// Scrolls the page in a real Edge window, with the browser's own smooth scrolling, and reports every frame that took longer
// than the screen allows. `npm run probe` runs in a browser without a screen, which does not show how long a real screen's
// graphics process takes to draw: on 3 Dec 2026 the owner saw the move stutter on their laptop though every timing in the
// probe passed. This is how it was found and how its fix was measured. It opens a window for about fifteen seconds.
// Run: npm run feel [-- WxH [pixel ratio]]   (default 1707x950 at 1.5, the owner's laptop screen in Edge)
// The browser profile is kept in test-artifacts/feel-profile, so the second run measures what a returning visitor gets:
// the first scroll in a new profile also pays once for the graphics process to set itself up.
import { chromium } from 'playwright-core';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const [W, H] = (process.argv[2] || '1707x950').split('x').map(Number), DPR = +(process.argv[3] || 1.5);
const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const ctx = await chromium.launchPersistentContext(join(ROOT, 'test-artifacts', 'feel-profile'), {
  channel: 'msedge', headless: false, viewport: { width: W, height: H }, deviceScaleFactor: DPR, args: [`--window-size=${W + 20},${H + 160}`, '--window-position=0,0'],
});
try {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { window.__frames = []; const f = t => { window.__frames.push([t, scrollY]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const cdp = await ctx.newCDPSession(page);
  const gesture = dy => cdp.send('Input.synthesizeScrollGesture', { x: Math.round(W / 2), y: Math.round(H / 2), yDistance: -dy, gestureSourceType: 'mouse', speed: dy > 1000 || dy < -1000 ? 2000 : 1500 });
  const now = () => page.evaluate(() => performance.now());
  const marks = [['at rest at the top', await now()]];
  await page.waitForTimeout(1500);
  for (const [name, dy] of [['scrolled down 300 px and let go', 300], ['scrolled up 300 px and let go', -300], ['scrolled down 2600 px in one go', 2600], ['scrolled up 2600 px in one go', -2600]]) {
    marks.push([name, await now()]);
    await gesture(dy);
    await page.waitForTimeout(dy > 1000 || dy < -1000 ? 1500 : 2500);
  }
  marks.push(['end', await now()]);
  const { frames, ih } = await page.evaluate(() => ({ frames: window.__frames, ih: innerHeight }));
  const all = frames.slice(1).map((r, i) => r[0] - frames[i][0]).sort((a, b) => a - b), frame = all[all.length >> 1]; // the screen's own frame time
  console.log(`Edge at ${W}x${H}, pixel ratio ${DPR}: the screen draws a frame every ${frame.toFixed(1)} ms. Frames that took more than one and a half of those:`);
  let bad = 0;
  for (let m = 0; m < marks.length - 1; m++) {
    const [name, t0] = marks[m], t1 = marks[m + 1][1];
    const seg = frames.filter(r => r[0] >= t0 && r[0] < t1);
    const slow = seg.slice(1).map((r, i) => [r[0] - seg[i][0], seg[i][1] / ih]).filter(g => g[0] > frame * 1.5);
    bad += slow.length;
    console.log(`  ${name}: ${slow.length ? slow.map(g => `${Math.round(g[0])} ms at ${g[1].toFixed(2)} screens down`).join(', ') : 'none'}`);
  }
  console.log(errors.length ? 'Errors: ' + errors.join(' | ') : `${bad} slow frames in all. No errors.`);
} finally {
  await ctx.close();
  server.close();
}
