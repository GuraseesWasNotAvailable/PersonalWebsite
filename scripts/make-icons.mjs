// Draws the icon files in public/. There is no logo, so the icon is the first letter of the name on a dark tile.
// Run: npm run icons
// The page below is never deployed. It is handed to a headless browser in memory and uses the site's own font.
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const PUBLIC = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const PAGE = `<!doctype html><html lang="en-US"><head><meta charset="utf-8"><style>
  @font-face { font-family: "Archivo"; src: url("/fonts/archivo-latin-wdth-normal.woff2") format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; }
  html, body { margin: 0; background: #fff; }
  #tile { --s: 512px; --fill: 0.74; width: var(--s); height: var(--s); background: #070A10; display: grid; place-items: center; overflow: hidden; }
  #tile span { display: block; font: 700 calc(var(--s) * var(--fill)) / 1 "Archivo", Arial, sans-serif; font-stretch: 112.5%; color: #FFF8EC; transform: translateY(-1.5%); }
</style></head><body><div id="tile"><span>G</span></div></body></html>`;

// name, size in px, how much of the tile the letter's line box fills
const FILES = [['icon-512.png', 512, 0.74], ['icon-512-maskable.png', 512, 0.5], ['icon-192.png', 192, 0.74], ['apple-touch-icon.png', 180, 0.74]];
const ICO = [16, 32, 48];

// A .ico file may hold PNG data as it is: a 6-byte header, one 16-byte entry per image, then the images.
function packIco(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at); head.writeUInt8(size, at + 1); head.writeUInt8(0, at + 2); head.writeUInt8(0, at + 3);
    head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6); head.writeUInt32LE(data.length, at + 8); head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map(i => i.data)]);
}

const PORT = 4300 + Math.floor(Math.random() * 400);
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--hide-scrollbars'] });
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 });
  await page.route('**/__icons', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  await page.goto(`http://127.0.0.1:${PORT}/__icons`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.load('700 100px Archivo').then(() => document.fonts.ready));
  const shot = async (size, fill) => {
    await page.evaluate(([s, f]) => { const t = document.getElementById('tile'); t.style.setProperty('--s', s + 'px'); t.style.setProperty('--fill', f); }, [size, fill]);
    return page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: size, height: size } });
  };
  for (const [name, size, fill] of FILES) {
    const data = await shot(size, fill);
    writeFileSync(join(PUBLIC, name), data);
    console.log(`${name}: ${data.length} bytes`);
  }
  const small = [];
  for (const size of ICO) small.push({ size, data: await shot(size, 0.8) });
  const ico = packIco(small);
  writeFileSync(join(PUBLIC, 'favicon.ico'), ico);
  console.log(`favicon.ico: ${ico.length} bytes, sizes ${ICO.join(', ')}`);
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}
