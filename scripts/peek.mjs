// A quick look at the page while working on it. Saves a few frames at each size to a new folder under test-artifacts/.
// Usage: npm run peek [-- --sizes=1440x900,375x812] [-- --calm] [-- --path=missing]
// --calm asks for less motion, the way a reader's system setting would. Nothing is deleted.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const sizes = String(args.sizes || '1440x900,375x812').split(',').map(s => s.split('x').map(Number));
const out = join(ROOT, 'test-artifacts', 'peek-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
mkdirSync(out, { recursive: true });
const PORT = 4300 + Math.floor(Math.random() * 400);
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--hide-scrollbars'] });
try {
  for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(args.dpr || 1), reducedMotion: args.calm ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') console.log(`${w}x${h} console: ${m.text()}`); });
    page.on('pageerror', e => console.log(`${w}x${h} error: ${e}`));
    await page.goto(`http://127.0.0.1:${PORT}/${String(args.path || '').replace(/^\/+/, '')}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    for (const [name, wait] of [['a', 600], ['b', 2500]]) {
      await page.waitForTimeout(wait);
      await page.screenshot({ path: join(out, `${w}x${h}-${name}.png`) });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}
console.log(out);
