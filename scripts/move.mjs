// Sets where the first screen says the owner is: npm run move -- "Chennai" "India"
// The line lives on the page, in the probe's words and among the approved names, so this changes all three at once,
// or none of them. Then run npm run verify. The share image and the page description leave the city out, so a move
// needs no new picture. The owner chose on 5 Dec 2026 to say when they move rather than have the laptop work it out.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2).map(s => s.trim().replace(/\s+/g, ' ').replace(/'/g, '’'));
const [city, country] = args;
if (args.length !== 2 || !city || !country || /[^\p{L}\p{M} .’-]/u.test(city + country)) {
  console.error('Usage: npm run move -- "City" "Country"   (letters, spaces, dots, hyphens and apostrophes only)');
  process.exit(1);
}
const line = `Right now I’m in ${city}, ${country}.`;
const places = [
  ['public/index.html', /(<p class="lede">)[^<]*(<\/p>)/g, `$1${line}$2`],
  ['scripts/probe.mjs', /(\n {2}lede: ')[^'\n]*(',)/g, `$1${line}$2`],
  ['scripts/check-copy.mjs', /(\nconst HERE = )\[[^\]\n]*\];/g, `$1['${city}', '${country}'];`],
];
const out = places.map(([file, re, to]) => {
  const path = fileURLToPath(new URL(`../${file}`, import.meta.url));
  const text = readFileSync(path, 'utf8');
  const found = (text.match(re) || []).length;
  if (found !== 1) {
    console.error(`${file}: found the city line ${found} times, expected once. Nothing was changed.`);
    process.exit(1);
  }
  return [path, text.replace(re, to)];
});
for (const [path, text] of out) writeFileSync(path, text);
console.log(`The page now says "${line}" Run npm run verify next.`);
