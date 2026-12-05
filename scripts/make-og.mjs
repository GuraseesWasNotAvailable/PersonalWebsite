// Renders the share image (public/og/gurasees-og-1.jpg, 1200 x 630): the hello and the picture of Earth with the sky behind
// it and the rocket climbing from India. It leaves out where the owner is, so a move needs no new picture.
// The sky is read from the canvas on public/index.html, where scripts/earth-stars.py writes it.
// Run: npm run og
// The page below is never deployed. It is handed to a headless browser in memory and uses the site's own styles
// and the site's own script, with the page's clock driven by hand to a moment in the sphere scene.
// When the picture changes, save it under a new file name and point the page at it. Sites that show link
// previews keep the old picture for days if the name stays the same.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { CLOCK } from './page-tools.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'public', 'og', 'gurasees-og-1.jpg');
// every data- attribute of the page's canvas: Earth's map, its night lights, the stars and the constellation lines
const SKY = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8').match(/<canvas class="dot-sphere"[^>]*>/)[0].match(/ data-[\w-]+="[^"]*"/g).join('');
// Keep everything 48px or more from the edges, and the bottom left 360 x 90 empty: X lays the site address over that corner.
const PAGE = `<!doctype html><html lang="en-US"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/screen-3.css">
<style>
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  .screen { --pad: 64px; min-height: 0; height: 630px; padding: 52px var(--pad) 64px; grid-template-rows: minmax(0, 1fr); }
  .stage { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; }
  .copy { padding-bottom: 40px; }
  h1 { font-size: 96px; }
</style>
<script src="/assets/sphere-3.js" defer></script></head><body>
<div class="screen">
  <div class="rules" aria-hidden="true"></div>
  <main class="stage">
    <section class="copy">
      <h1>Hi, I am <span class="dotword">Gurasees</span>.</h1>
    </section>
    <div class="art"></div>
  </main>
  <canvas class="dot-sphere"__SKY__></canvas>
</div>
</body></html>`;

const PORT = 4300 + Math.floor(Math.random() * 400);
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--hide-scrollbars'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.addInitScript(CLOCK);
  await page.route('**/__og', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE.replace('__SKY__', SKY) }));
  await page.goto(`http://127.0.0.1:${PORT}/__og`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // The picture measures itself when the browser first reports its size. A clock started before that finds nothing to
  // draw on its first frame and stops, and the image keeps the first moment, with no rocket. That happened once on
  // 5 Dec 2026 while the laptop was busy, so wait for the canvas to take its size first
  await page.waitForFunction(() => { const c = document.querySelector('canvas.dot-sphere'), r = c.getBoundingClientRect(); return c.width > 0 && c.width === Math.round(r.width * Math.min(devicePixelRatio || 1, 2)); });
  await page.evaluate(() => window.__tick(100, 50)); // the rocket climbing from India, the same moment as the still picture
  await page.waitForTimeout(200);
  mkdirSync(dirname(OUT), { recursive: true });
  await page.screenshot({ path: OUT, type: 'jpeg', quality: 90 });
  console.log(`${OUT}: ${statSync(OUT).size} bytes`);
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}
