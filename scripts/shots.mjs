// Opens the site in a headless browser at each test size, saves screenshots, and checks that the first screen fits
// the window, that its parts do not overlap, that the sphere is drawn, and that there are no console errors
// or accessibility violations.
// Usage: npm run shots [-- --only=1440x900] [-- --quick]
// Nothing is deleted. Each run writes to a new folder under test-artifacts/.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { artBox, layout, settle, SHOWN, sphere } from './page-tools.mjs';

const require = createRequire(import.meta.url);
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
// The owner's wide monitor, a desktop, a laptop, a tablet upright, a phone, a small phone, and a phone on its side.
const SIZES = [[3440, 1305], [1920, 1080], [1440, 900], [768, 1024], [375, 812], [320, 640], [740, 360]]
  .filter(s => !args.only || args.only.split(',').includes(`${s[0]}x${s[1]}`));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = join(ROOT, 'test-artifacts', stamp);
mkdirSync(out, { recursive: true });

const PORT = 4300 + Math.floor(Math.random() * 400);
const server = await serve(PORT);
const browser = await chromium.launch({ channel: args.browser || 'msedge', headless: true, args: ['--hide-scrollbars'] });
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const problems = [];
const report = [];
let scans = 0;

try {
  for (const [w, h] of SIZES) {
    const tag = `${w}x${h}`;
    for (const calm of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' });
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', e => errors.push(String(e)));
      page.on('requestfailed', r => errors.push(`request failed: ${r.url()} ${r.failure()?.errorText || ''}`));
      await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
      await settle(page, 900);
      const info = await layout(page);
      const art = await sphere(page), room = await artBox(page); // the sky fills the screen; Earth's room is the picture's box
      const mode = calm ? ' (less motion)' : '';
      if (info.sideways > 0) problems.push(`${tag}${mode}: page scrolls sideways by ${info.sideways}px`);
      if (info.screen > h) problems.push(`${tag}${mode}: the first screen is ${info.screen}px tall in a ${h}px window. It is meant to fit the window`);
      for (const o of info.overlaps) problems.push(`${tag}${mode}: ${o} overlap`);
      for (const l of info.lost) problems.push(`${tag}${mode}: "${l}" reaches past the page`);
      if (!art) problems.push(`${tag}${mode}: no picture on the page`);
      else {
        if (Math.min(...room) < 140) problems.push(`${tag}${mode}: the picture has only ${room.join(' x ')}px to draw in`);
        if (art.star < 200 || art.earth < 200) problems.push(`${tag}${mode}: the picture is not drawn (${art.earth} sea and land pixels, ${art.star} sun pixels)`);
      }
      for (const e of errors) problems.push(`${tag}${mode}: console: ${e}`);
      await page.screenshot({ path: join(out, `${tag}-${calm ? '2-still' : '1-moving'}.png`) });
      if (!calm) { // scrolled down, with the lines about the company out, and the end of the page
        await page.evaluate(y => scrollTo(0, innerHeight * y), SHOWN);
        await page.waitForTimeout(500);
        await page.screenshot({ path: join(out, `${tag}-4-scrolled.png`) });
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(out, `${tag}-5-contact.png`) });
        const end = await page.evaluate(() => { const r = document.getElementById('contact').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; });
        if (end[0] < -1 || end[1] > h + 1) problems.push(`${tag}: at the end of the page the contact section is at ${end.join(' to ')}px, not wholly in the window`);
      }
      if (!calm) report.push(`${tag}: first screen ${info.screen}px tall in a ${h}px window, page ${info.height}px, sideways ${info.sideways}px, h1 ${Math.round(info.h1Size)}px on ${info.h1Lines} line${info.h1Lines === 1 ? '' : 's'}, `
        + `Earth's box ${room.join(' x ')}px, sky ${art ? art.box.join(' x ') : 'nothing'}px, words ${Math.round(info.parts.copy.w)} x ${Math.round(info.parts.copy.h)}px`);
      await ctx.close();
    }

    if (!args.quick) {
      // The site's own content policy blocks injected scripts, so the accessibility scan runs in a context that bypasses it.
      const ctx2 = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, bypassCSP: true });
      const scan = await ctx2.newPage();
      for (const path of ['/', '/missing-page']) {
        await scan.goto(`http://127.0.0.1:${PORT}${path}`, { waitUntil: 'load' });
        await settle(scan);
        await scan.addScriptTag({ content: axeSource });
        const axe = await scan.evaluate(async () => {
          const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
          return r.violations.map(v => `${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')}`);
        });
        problems.push(...axe.map(v => `${tag} ${path}: accessibility: ${v}`));
        scans++;
        if (path !== '/') {
          const lost = await layout(scan);
          if (lost.sideways > 0) problems.push(`${tag} not-found page: scrolls sideways by ${lost.sideways}px`);
          if (lost.height > h) problems.push(`${tag} not-found page: ${lost.height}px tall in a ${h}px window`);
          for (const o of lost.overlaps) problems.push(`${tag} not-found page: ${o} overlap`);
          await scan.screenshot({ path: join(out, `${tag}-3-notfound.png`) });
        }
      }
      await ctx2.close();
    }
  }
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}

const text = ['Screenshots: ' + out, '', ...report, `Accessibility scans run: ${scans}`, '', problems.length ? 'PROBLEMS' : 'No problems found.', ...problems].join('\n');
writeFileSync(join(out, 'report.txt'), text);
console.log(text);
process.exitCode = problems.length ? 1 : 0;
