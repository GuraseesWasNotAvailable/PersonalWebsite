// Films the sphere so its motion can be judged without watching it: the clock is driven by hand, so frames are
// exactly a tenth of a second apart, and they are laid out side by side in one picture.
// Usage: npm run film [-- --script=path/to/sphere.js] [-- --out=folder] [-- --sizes=1440x900,375x812] [-- --at=14] [-- --move]
// --move also films the page scrolled down and back to the top, as a strip of whole screens.
// --script films another version of the script on the real page, without touching public/.
// Saves, for each size: a still, a strip of 8 frames a tenth of a second apart, a strip of 6 frames a second apart,
// and the whole page. Prints how alike neighbouring frames are (1 is identical, low is flicker), how busy the
// script keeps the laptop, its size, and whether it keeps to itself. Nothing is deleted.
// Only one film runs at a time on this laptop: a second one waits for the first to finish.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { serve } from './serve.mjs';
import { SHOWN } from './page-tools.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; }));
const script = args.script ? resolve(String(args.script)) : join(ROOT, 'public', 'assets', 'sphere-3.js');
const sizes = String(args.sizes || '1440x900,375x812').split(',').map(s => s.split('x').map(Number));
const at = Number(args.at ?? 4); // seconds into the animation the film starts
const out = resolve(String(args.out || join(ROOT, 'test-artifacts', 'film-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19))));
mkdirSync(out, { recursive: true });
const source = readFileSync(script, 'utf8');

// One film at a time: holding this port is the turn. It is let go when the process ends.
async function turn() {
  for (let i = 0; i < 900; i++) {
    const s = createServer();
    const mine = await new Promise(r => { s.once('error', () => r(false)); s.listen(4398, '127.0.0.1', () => r(true)); });
    if (mine) return s;
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('another film has held the laptop for fifteen minutes');
}

// The page's clock, driven by hand. The script under test must take its time from the stamp handed to its
// animation callback, as the site's own script does.
const CLOCK = () => {
  window.__now = 0;
  window.__queue = [];
  performance.now = () => window.__now;
  window.requestAnimationFrame = cb => { window.__queue.push(cb); return window.__queue.length; };
  window.cancelAnimationFrame = () => { window.__queue = []; };
  window.__tick = (dt, times) => {
    for (let i = 0; i < times; i++) {
      window.__now += dt;
      const q = window.__queue; window.__queue = [];
      for (const cb of q) cb(window.__now);
    }
  };
};

// Lays frames out in rows and measures how alike neighbours are. Runs in a blank page.
const LAB = async ({ frames, labels, cols, cell }) => {
  const bitmaps = [];
  for (const f of frames) bitmaps.push(await createImageBitmap(await (await fetch('data:image/png;base64,' + f)).blob()));
  const gap = 8, rows = Math.ceil(bitmaps.length / cols);
  const sheet = new OffscreenCanvas(cols * cell + (cols + 1) * gap, rows * cell + (rows + 1) * gap);
  const g = sheet.getContext('2d');
  g.fillStyle = '#121413'; g.fillRect(0, 0, sheet.width, sheet.height);
  g.font = '14px monospace'; g.textBaseline = 'top';
  const gray = [];
  bitmaps.forEach((b, i) => {
    const x = gap + (i % cols) * (cell + gap), y = gap + Math.floor(i / cols) * (cell + gap);
    g.drawImage(b, x, y, cell, cell);
    g.strokeStyle = '#2a2d2b'; g.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    g.fillStyle = '#8d928e'; g.fillText(labels[i], x + 8, y + 8);
    // brightness of each pixel at a quarter of the size, which is about what an eye resolves at a glance
    const s = new OffscreenCanvas(240, 240), sg = s.getContext('2d', { willReadFrequently: true });
    sg.fillStyle = '#121413'; sg.fillRect(0, 0, 240, 240); sg.drawImage(b, 0, 0, 240, 240);
    const d = sg.getImageData(0, 0, 240, 240).data, v = new Float32Array(240 * 240);
    for (let k = 0; k < v.length; k++) v[k] = 0.3 * d[k * 4] + 0.59 * d[k * 4 + 1] + 0.11 * d[k * 4 + 2];
    gray.push(v);
  });
  const alike = (a, b) => {
    let ma = 0, mb = 0; for (let k = 0; k < a.length; k++) { ma += a[k]; mb += b[k]; }
    ma /= a.length; mb /= b.length;
    let ab = 0, aa = 0, bb = 0; for (let k = 0; k < a.length; k++) { const x = a[k] - ma, y = b[k] - mb; ab += x * y; aa += x * x; bb += y * y; }
    return aa && bb ? ab / Math.sqrt(aa * bb) : 1;
  };
  const pairs = [];
  for (let i = 1; i < gray.length; i++) pairs.push(alike(gray[i - 1], gray[i]));
  const blob = await sheet.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { png: btoa(bin), alike: pairs.length ? pairs.reduce((a, b) => a + b, 0) / pairs.length : 1 };
};

const lock = await turn();
const PORT = 4300 + Math.floor(Math.random() * 400);
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--hide-scrollbars'] });
const report = { script, out, at, sizes: {} };
const notes = [];
try {
  for (const [w, h] of sizes) {
    const tag = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(CLOCK);
    await page.route('**/assets/sphere-3.js', r => r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: source }));
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    const tick = (dt, times = 1) => page.evaluate(([d, n]) => window.__tick(d, n), [dt, times]);
    // a square around Earth and its orbits, from the mark the script keeps over Earth, or the canvas's middle without it
    const clip = await page.evaluate(() => {
      const b = document.getElementById('earth'), c = document.querySelector('canvas.dot-sphere').getBoundingClientRect();
      const r = b && !b.hidden ? b.getBoundingClientRect() : null, s = Math.round(r ? Math.min(r.width * 1.6, innerWidth, innerHeight) : Math.min(c.width, c.height));
      const x = r ? r.left + r.width / 2 : c.left + c.width / 2, y = r ? r.top + r.height / 2 : c.top + c.height / 2;
      return { x: Math.round(Math.max(0, Math.min(innerWidth - s, x - s / 2))), y: Math.round(Math.max(0, Math.min(innerHeight - s, y - s / 2))), width: s, height: s };
    });
    const shot = async () => (await page.screenshot({ clip, type: 'png' })).toString('base64');
    await tick(100, Math.round(at * 10)); // some seconds in (four unless --at says), so anything that builds up is there
    await page.screenshot({ path: join(out, `${tag}-page.png`) });
    await page.screenshot({ path: join(out, `${tag}-still.png`), clip });
    const fast = [await shot()], fastLabels = ['start'];
    for (let i = 1; i < 8; i++) { await tick(100); fast.push(await shot()); fastLabels.push(`+${(i / 10).toFixed(1)} s`); }
    const slow = [await shot()], slowLabels = ['start'];
    for (let i = 1; i < 6; i++) { await tick(100, 10); slow.push(await shot()); slowLabels.push(`+${i} s`); }
    const blink = [await shot()];
    for (let i = 1; i < 6; i++) { await tick(33); blink.push(await shot()); }
    const lab = await ctx.newPage();
    const a = await lab.evaluate(LAB, { frames: fast, labels: fastLabels, cols: 4, cell: 480 });
    const b = await lab.evaluate(LAB, { frames: slow, labels: slowLabels, cols: 3, cell: 480 });
    const c = await lab.evaluate(LAB, { frames: blink, labels: blink.map((_, i) => String(i)), cols: 6, cell: 240 });
    writeFileSync(join(out, `${tag}-strip-tenths.png`), Buffer.from(a.png, 'base64'));
    writeFileSync(join(out, `${tag}-strip-seconds.png`), Buffer.from(b.png, 'base64'));
    report.sizes[tag] = { alikeAThirtiethApart: +c.alike.toFixed(3), alikeATenthApart: +a.alike.toFixed(3), alikeASecondApart: +b.alike.toFixed(3), errors };
    // --move: the page scrolled down in ten steps to where the lines are out, and back up, so the move can be judged frame by
    // frame. It follows the scroll, so each step shows where it stands. A page stopped part way glides on, but each step
    // scrolls again before the glide's first frame, and the glide lets go.
    if (args.move && await page.$('#earth')) {
      const frames = [], labels = [];
      for (const [dir, y0, y1] of [['in', 0, SHOWN], ['back out', SHOWN, 0]]) {
        for (let i = 0; i <= 9; i++) {
          const y = y0 + ((y1 - y0) * i) / 9;
          await page.evaluate(y => scrollTo(0, innerHeight * y), y);
          await page.waitForTimeout(50); // the scroll reaches the page
          await tick(16, 2);
          frames.push((await page.screenshot({ type: 'png' })).toString('base64')); labels.push(`${dir}, scrolled ${y.toFixed(2)} of a screen`);
        }
      }
      const lab = await ctx.newPage();
      const png = await lab.evaluate(async ({ frames, labels }) => {
        const bm = []; for (const f of frames) bm.push(await createImageBitmap(await (await fetch('data:image/png;base64,' + f)).blob()));
        const cw = 640, ch = Math.round((cw * bm[0].height) / bm[0].width), cols = 5, gap = 8, rows = Math.ceil(bm.length / cols);
        const sheet = new OffscreenCanvas(cols * cw + (cols + 1) * gap, rows * ch + (rows + 1) * gap), g = sheet.getContext('2d');
        g.fillStyle = '#121413'; g.fillRect(0, 0, sheet.width, sheet.height); g.font = '14px monospace';
        bm.forEach((b, i) => { const x = gap + (i % cols) * (cw + gap), y = gap + Math.floor(i / cols) * (ch + gap); g.drawImage(b, x, y, cw, ch); g.fillStyle = '#8d928e'; g.fillText(labels[i], x + 8, y + 18); });
        const bytes = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/png' })).arrayBuffer());
        let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(bin);
      }, { frames, labels });
      writeFileSync(join(out, `${tag}-strip-move.png`), Buffer.from(png, 'base64'));
      await lab.close();
    }
    for (const e of errors) notes.push(`FAIL  ${tag}: console: ${e}`);
    await ctx.close();
  }

  // How busy the script keeps the laptop, on the real clock.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__cost = [];
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = cb => ask(t => { const s = performance.now(); cb(t); window.__cost.push(performance.now() - s); });
    });
    await page.route('**/assets/sphere-3.js', r => r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: source }));
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { window.__cost.length = 0; });
    await page.waitForTimeout(2500);
    const cost = await page.evaluate(() => window.__cost);
    report.busyPercent = +((cost.reduce((x, y) => x + y, 0) / 2500) * 100).toFixed(1);
    report.dearestTurnMs = +Math.max(0, ...cost).toFixed(1);
    await ctx.close();
  }
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
  await new Promise(r => lock.close(r));
}

// The rules a script on this site must keep.
report.gzipKB = +(gzipSync(source, { level: 9 }).length / 1024).toFixed(1);
const reach = ['fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'localStorage', 'sessionStorage', 'indexedDB', '.cookie', 'eval(', 'Function(', 'import(', 'innerHTML', 'insertAdjacent', 'document.write', 'location', 'navigator', 'postMessage', 'http:', 'https:'];
report.reaches = reach.filter(x => source.includes(x));
if (report.reaches.length) notes.push(`FAIL  the script must keep to itself. Found: ${report.reaches.join(', ')}`);
if (report.gzipKB > 8) notes.push(`FAIL  the script is ${report.gzipKB} KB compressed, over the 8 KB limit`);
if (report.busyPercent > 12) notes.push(`FAIL  the script keeps the laptop busy ${report.busyPercent} percent of the time, over the limit of 12`);
if (/\bgrid\b/i.test(source)) notes.push('FAIL  the word "grid" must not appear in the script. Say lattice or cells');
writeFileSync(join(out, 'film.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(notes.length ? notes.join('\n') : 'ok    no console errors, keeps to itself, within size and time limits');
console.log('Pictures: ' + out);
