// Weighs what a visit downloads and fails if anything is over budget. Also checks that the site holds two scripts and
// no more, the picture and the game it loads, that picture files carry no camera data, and that every file a page, the styles
// or the game points at is there.
// Run: npm run check
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const PUBLIC = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const gz = f => gzipSync(readFileSync(join(PUBLIC, f)), { level: 9 }).length;
const raw = f => statSync(join(PUBLIC, f)).size;
const kb = n => (n / 1024).toFixed(1) + ' KB';
const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const rel = f => relative(PUBLIC, f).replace(/\\/g, '/');

const SCRIPT = 'assets/sphere-3.js'; // the one script the owner asked for on 2 Dec 2026
// The game, loaded only when a visitor presses a spacecraft in the picture (5 Dec 2026), so it is not part of a visit
const GAME = 'assets/game.js';
const STYLES = 'assets/screen-3.css';
const PAGES = ['index.html', '404.html'];
const html = Object.fromEntries(PAGES.map(p => [p, readFileSync(join(PUBLIC, p), 'utf8')]));
const fonts = readdirSync(join(PUBLIC, 'fonts')).filter(f => extname(f) === '.woff2');
const photos = existsSync(join(PUBLIC, 'photos')) ? readdirSync(join(PUBLIC, 'photos')) : [];
const scripts = walk(PUBLIC).map(rel).filter(f => extname(f) === '.js');
const share = (html['index.html'].match(/property="og:image" content="https:\/\/gurasees\.com\/([^"]+)"/) || [])[1];

let bad = false;
const fail = msg => { bad = true; console.log('FAIL  ' + msg); };

const rows = [
  ['Page, gzip', gz('index.html'), 35 * 1024],
  ['Styles, gzip', gz(STYLES), 15 * 1024],
  // 8 KB until the rocket and 9 KB until the spacecraft, the observatory, the far satellites and the sun's move, 5 Dec 2026
  ['Script, gzip', existsSync(join(PUBLIC, SCRIPT)) ? gz(SCRIPT) : 0, 16 * 1024],
  ['Fonts', fonts.reduce((s, f) => s + raw('fonts/' + f), 0), 180 * 1024],
];
if (share && existsSync(join(PUBLIC, share))) rows.push(['Share image', raw(share), 200 * 1024]);
else fail(`The page's share image is missing: ${share || 'no og:image on the page'}`);
// What a visit loads: the page, the styles, the script and every font. There are no pictures on the page.
rows.push(['Whole visit', rows[0][1] + rows[1][1] + rows[2][1] + rows[3][1], 200 * 1024]);
// The game on its own, for the visitor who plays
rows.push(['Game, gzip', existsSync(join(PUBLIC, GAME)) ? gz(GAME) : 0, 16 * 1024]);
// Each photo. The deep field's three widths (5 Dec 2026) load only when the observatory is pressed, the one that fits the screen
for (const f of photos) rows.push([`Photo ${f}`, raw('photos/' + f), 300 * 1024]);

if (fonts.length > 4) fail(`Too many font files: ${fonts.length} (limit 4)`);
if (scripts.slice().sort().join() !== [GAME, SCRIPT].sort().join()) fail(`public/ must hold two scripts, ${SCRIPT} and ${GAME}. Found: ${scripts.join(', ') || 'none'}`);
for (const [name, size, limit] of rows) {
  if (size > limit) bad = true;
  console.log(`${size > limit ? 'OVER ' : 'ok   '} ${name}: ${kb(size)} of ${kb(limit)}`);
}

// Camera data. Picture files are written fresh, so none of these markers should be present.
const marks = ['Exif', '<x:xmpmeta', 'NIKON', 'photoshop', 'GPS'];
const pictures = walk(PUBLIC).map(rel).filter(f => /\.(jpe?g|png|webp|avif)$/i.test(f));
const tagged = pictures.filter(f => { const b = readFileSync(join(PUBLIC, f)).toString('latin1'); return marks.some(m => b.includes(m)); });
if (tagged.length) fail(`Picture files that still carry camera data: ${tagged.join(', ')}`);
else console.log(`ok    No camera data in ${pictures.length} picture files`);

// Every file a page or the styles point at must exist.
let refs = 0;
for (const page of PAGES) {
  const found = new Set();
  for (const m of html[page].matchAll(/\b(?:src|href)="([^"#]+)"/g)) found.add(m[1]);
  for (const m of html[page].matchAll(/\bsrcset="([^"]+)"/g)) for (const part of m[1].split(',')) found.add(part.trim().split(/\s+/)[0]);
  for (const m of html[page].matchAll(/content="https:\/\/gurasees\.com\/([^"]+\.\w+)"/g)) found.add(m[1]);
  for (const ref of found) {
    if (/^(https?:|mailto:)/.test(ref) || ref === '/') continue;
    refs++;
    if (!existsSync(join(PUBLIC, ref.replace(/^\//, '')))) fail(`${page} points at a missing file: ${ref}`);
  }
}
for (const m of readFileSync(join(PUBLIC, STYLES), 'utf8').matchAll(/url\("([^"]+)"\)/g)) {
  refs++;
  if (!existsSync(resolve(PUBLIC, 'assets', m[1]))) fail(`${STYLES} points at a missing file: ${m[1]}`);
}
// The photos the game loads, named in it as 'photos/...'
const gameText = existsSync(join(PUBLIC, GAME)) ? readFileSync(join(PUBLIC, GAME), 'utf8') : '';
for (const m of gameText.matchAll(/'(photos\/[^']+)'/g)) {
  refs++;
  if (!existsSync(join(PUBLIC, m[1]))) fail(`${GAME} points at a missing file: ${m[1]}`);
}
console.log(`ok    ${refs} file references checked`);

// Nothing idle: every font, photo and share image in public/ must be used, by a page, the styles or a script.
const used = [...Object.values(html), readFileSync(join(PUBLIC, STYLES), 'utf8'), gameText, existsSync(join(PUBLIC, SCRIPT)) ? readFileSync(join(PUBLIC, SCRIPT), 'utf8') : ''].join('\n');
const idle = [...fonts.map(f => 'fonts/' + f), ...photos.map(f => 'photos/' + f), ...walk(join(PUBLIC, 'og')).map(rel)].filter(f => !used.includes(f.replace(/^fonts\//, '../fonts/')) && !used.includes(f));
if (idle.length) fail(`Files nothing uses: ${idle.join(', ')}`);
else console.log(`ok    All ${fonts.length} font files, ${photos.length} photos and the share image are in use`);

process.exitCode = bad ? 1 : 0;
