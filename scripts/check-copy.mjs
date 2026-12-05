// Reads every page in public/ the way a visitor would and fails on anything the site must not say.
// It also reads the words drawn into the share image, the words the game shows and the names of the files a visitor can see.
// Run: npm run check
//
// The rules here are generic. Names and specific terms that must stay private live in a list outside
// this repo. Its path is COPY_DENYLIST, from the environment or from .env.local, which git ignores. Entries are never printed.
//
// One exemption: a photo credit must match an approved credit line exactly, instead of the rules for copy. On a page it is
// marked data-copy-lint="skip", and no page shows a photograph today. In the game it is the line called credit, for the deep
// field's photo (5 Dec 2026), and it is still read against the private list.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// An optional folder argument lets the checker be tested against a copy of the site.
const PUBLIC = resolve(process.argv[2] || fileURLToPath(new URL('../public', import.meta.url)));
// This repo is public, so the list's path stays out of it.
const LOCAL = fileURLToPath(new URL('../.env.local', import.meta.url));
if (!process.env.COPY_DENYLIST && existsSync(LOCAL)) process.loadEnvFile(LOCAL);
const DENYLIST = process.env.COPY_DENYLIST || '';

const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(PUBLIC);
const rel = f => relative(PUBLIC, f).replace(/\\/g, '/');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = s => new RegExp(`(?<![\\p{L}\\p{N}])${esc(s).replace(/\\ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu');
const problems = [];
const fail = (file, rule, detail) => problems.push(`${file}: ${rule}: ${detail}`);

// ---------- What each page says ----------

const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/’/g, "'");
const META = ['description', 'og:title', 'og:description', 'og:image:alt', 'og:site_name', 'twitter:title', 'twitter:description', 'twitter:image:alt'];

// The last is the deep field's, from NASA's copy of Webb's First Deep Field, chosen by the owner on 5 Dec 2026
const CREDITS = ['Photographs courtesy of NASA.', 'Photograph courtesy of NASA.', 'Photograph courtesy of NASA', 'Webb’s First Deep Field, image by NASA and STScI'];

function read(html) {
  const out = [];   // { text, where }
  const add = (text, where) => { const t = decode(text).replace(/\s+/g, ' ').trim(); if (t) out.push({ text: t, where }); };
  let body = html.replace(/<!--[\s\S]*?-->/g, ' ');
  // Photo credits are lifted out first and held to the approved lines.
  body = body.replace(/<(\w+)\b[^>]*\bdata-copy-lint="skip"[^>]*>([\s\S]*?)<\/\1>/g, (_, tag, inner) => { add(inner.replace(/<[^>]+>/g, ''), 'credit'); return ' '; });
  // Structured data: every string that is not a link.
  body = body.replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g, (_, json) => {
    const visit = v => { if (typeof v === 'string') { if (!/^https?:\/\//.test(v) && !v.startsWith('@') && !/^[A-Z][A-Za-z]+$/.test(v)) add(v, 'structured data'); } else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => { if (!k.startsWith('@')) visit(x); }); };
    visit(JSON.parse(json));
    return ' ';
  });
  body = body.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ');
  for (const m of body.matchAll(/<meta\b[^>]*>/g)) {
    const name = (m[0].match(/\b(?:name|property)="([^"]*)"/) || [])[1], content = (m[0].match(/\bcontent="([^"]*)"/) || [])[1];
    if (name && content && META.includes(name)) add(content, `meta ${name}`);
  }
  for (const m of body.matchAll(/\b(alt|title|aria-label|placeholder)="([^"]*)"/g)) add(m[2], m[1]);
  // Everything else: split at element edges so each block is checked as its own piece of copy.
  const contact = body.match(/<(section|div)\b[^>]*id="contact"[\s\S]*?<\/\1>/);
  const mark = '\u0001';
  const blocks = t => t.replace(/<\/?(?:p|h[1-6]|li|title|desc|text|button|a|figcaption|section|div|header|footer|main|ol|ul|figure|svg|span class="fact[^"]*")\b[^>]*>/g, mark).replace(/<[^>]+>/g, '').split(mark);
  for (const b of blocks(body.replace(contact ? contact[0] : mark, mark))) add(b, 'copy');
  if (contact) for (const b of blocks(contact[0])) add(b, 'contact');
  return out;
}

// ---------- Rules ----------

const PHRASES = {
  'banned phrase': ['power grid in space', 'power grid for space', 'orbital power grid', 'energy grid in space', 'grid', 'power satellite', 'power station'],
  'quantity word': ['thousand', 'million', 'billion', 'percent', 'kilometer', 'kilometre', 'kilometers', 'kilometres', 'meter', 'metre', 'meters', 'metres', 'watt', 'watts', 'kilowatt', 'kilowatts', 'megawatt', 'megawatts', 'dollar', 'dollars'],
  'technical detail': ['wavelength', 'wavelengths', 'color', 'colour', 'colors', 'colours', 'aperture', 'mirror', 'mirrors', 'altitude', 'efficiency', 'efficient', 'receiver', 'retrofit', 'no changes', 'plug and play', 'drop-in'],
  'stage claim': ['has flown', 'have flown', 'tested at range', 'demonstrated', 'proven', 'operational', 'available now', 'in orbit', 'flight-ready', 'flight-proven'],
  'money or proof word': ['funded', 'funding', 'raised', 'backed by', 'seed', 'pre-seed', 'series', 'accelerator', 'y combinator', 'entrepreneurs first', 'partner', 'partners', 'customer', 'customers', 'letter of intent', 'letters of intent', 'pipeline', 'waitlist', 'nasa', 'esa'],
  'soft claim': ['indian', 'made in india', 'cheap', 'low-cost', 'our data', 'our software', 'software platform', 'test lab', 'evaluation', 'benchmark'],
  'comparison': ['the first', 'the only', 'unlike others', "world's first", 'leading'],
  'hype word': ['revolutionary', 'game-changing', 'unprecedented', 'breakthrough', 'disrupt', 'unlimited', 'infinite', 'limitless', 'endless', '24/7', 'always-on', 'never runs out'],
  'British spelling': ['organisation', 'licence', 'centre', 'ageing', 'programme', 'favour', 'behaviour', 'optimise', 'utilise', 'analyse', 'defence', 'labelled', 'catalogue'],
};
const RULES = Object.entries(PHRASES).flatMap(([rule, list]) => list.map(p => ({ rule, p, re: word(p) })));
// 5.3 (kN), 2025 (IREC) and 10 (10x) are in the lines the owner picked on 5 Dec 2026
const NUMBERS = { 'index.html': ['2026', '5', '3', '2025', '10'], '404.html': ['2026'], 'share image': [] };
// Where the owner is now, said on the first screen. npm run move sets it, with the page and the probe's words.
const HERE = ['Bangalore', 'India'];
// Only the names the pages use today. A new name fails the check until it is added here on purpose.
// India is also where the rocket in the picture flies from. Asteroid Destroyer is the game in the picture, 5 Dec 2026.
const NAMES = new Set(['Gurasees', 'Singh', 'Dhanoa', 'I', 'Asia', 'IIT', 'Madras', 'Earth', 'Team', 'Abhyuday', 'IREC',
  'Starchoke', 'Frobotix', 'Xenova', 'Dynamics', 'LinkedIn', 'GitHub', 'X', 'India', 'Asteroid', 'Destroyer', ...HERE.flatMap(n => [n, ...n.split(' ')])]);
const UNIT = /\d\s?(?:W|kW|MW|km|nm|µm|m²|kg)(?![\p{L}])|[%$]/u;
const DASH = /[\u2012\u2013\u2014\u2015]/, DOTS = /\u2026|\.\.\./;

function check(file, items) {
  const allowed = NUMBERS[file] || [];
  for (const { text, where } of items) {
    const show = text.length > 70 ? text.slice(0, 67) + '...' : text;
    if (where === 'credit') { if (!CREDITS.includes(text)) fail(file, 'credit', `not an approved credit line: ${show}`); continue; }
    const copyright = /^© \d{4} /.test(text);
    for (const r of RULES) {
      if (!r.re.test(text)) continue;
      if (r.rule === 'stage claim' && r.p === 'has flown' && !word('has flown').test(text.replace(/nothing has flown yet/gi, ''))) continue;
      fail(file, r.rule, `"${r.p}" in ${where}: ${show}`);
    }
    if (where !== 'contact' && word('investor').test(text.replace(/investors/gi, 'investor'))) fail(file, 'money or proof word', `"investor" outside the contact section: ${show}`);
    for (const n of text.match(/\d+/g) || []) if (!allowed.includes(n)) fail(file, 'number', `${n} in ${where}: ${show}`);
    if (UNIT.test(text)) fail(file, 'unit', `in ${where}: ${show}`);
    if (DASH.test(text)) fail(file, 'voice', `dash used as punctuation in ${where}: ${show}`);
    if (DOTS.test(text)) fail(file, 'voice', `ellipsis in ${where}: ${show}`);
    if (/!/.test(text)) fail(file, 'voice', `exclamation mark in ${where}: ${show}`);
    if (/:/.test(text)) fail(file, 'voice', `colon in ${where}: ${show}`);
    if (/\p{Extended_Pictographic}/u.test(copyright ? text.replace('©', '') : text)) fail(file, 'voice', `emoji or symbol in ${where}: ${show}`);
    // A capital letter inside a sentence must belong to an approved name.
    for (const part of text.split(/(?<=[.?])\s+|\s\|\s/)) {
      const words = part.split(/\s+/).slice(1);
      for (const w of words) {
        const bare = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/'(?:s|m|re|ve|ll|d)$/, ''); // Earth's, I'm
        if (/^\p{Lu}/u.test(bare) && !NAMES.has(bare)) fail(file, 'name', `"${bare}" is not an approved name, in ${where}: ${show}`);
      }
    }
  }
}

// ---------- Run ----------

// aeroclub.html is an older page kept at its address as it was, outside this design, so no rule here reads it.
const STANDALONE = ['aeroclub.html'];
// The private list was written for starchoke.com, where the owner's other ventures were kept off the page. Here the owner
// chose to name them, so an entry that is one of the names approved above is not private on this site.
const OWN = new Set([...NAMES].map(n => n.toLowerCase()));
const pages = files.filter(f => extname(f) === '.html' && !STANDALONE.includes(rel(f)));
let count = 0;
for (const f of pages) { const items = read(readFileSync(f, 'utf8')); count += items.length; check(rel(f), items); }

// The words drawn into the share image.
const og = readFileSync(fileURLToPath(new URL('./make-og.mjs', import.meta.url)), 'utf8').match(/const PAGE = `([\s\S]*?)`;/);
if (!og) fail('share image', 'check', 'could not find the share image text in scripts/make-og.mjs');
else { const items = read(og[1]); count += items.length; check('share image', items); }

// The words the game shows, all kept in one block at the top of its script.
const GAME = join(PUBLIC, 'assets/game.js');
const said = existsSync(GAME) ? readFileSync(GAME, 'utf8').match(/const SAY = \{([\s\S]*?)\};/) : null;
const gameWords = said ? [...said[1].matchAll(/^\s*(\w+): '([^']*)',?$/gm)].map(m => ({ text: m[2], where: m[1] === 'credit' ? 'credit' : 'game' })) : [];
if (!gameWords.length) fail('game', 'check', 'could not find the words in public/assets/game.js');
else { count += gameWords.length; check('game', gameWords); }

// File names a visitor can see. Sizes in a name, such as 1920, are not copy.
const named = f => rel(f).replace(/\.[a-z0-9]+$/i, '').replace(/[-_./]+/g, ' ');
for (const f of files) {
  if (/grid/i.test(rel(f))) fail(rel(f), 'banned phrase', 'file name contains "grid"');
  for (const r of RULES) if (r.re.test(named(f))) fail(rel(f), r.rule, `"${r.p}" in a file name`);
}

let private_ = 0;
if (existsSync(DENYLIST)) {
  const entries = readFileSync(DENYLIST, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  private_ = entries.length;
  const TEXT = ['.html', '.js', '.css', '.svg', '.webmanifest', '.txt', '.xml', ''];
  const texts = files.filter(f => TEXT.includes(extname(f)) && !STANDALONE.includes(rel(f))).map(f => {
    const raw = readFileSync(f, 'utf8'), isPage = extname(f) === '.html';
    return [rel(f), isPage ? read(raw).filter(i => i.where !== 'credit').map(i => i.text).join('\n') : raw, isPage];
  });
  if (og) texts.push(['share image', read(og[1]).filter(i => i.where !== 'credit').map(i => i.text).join('\n'), true]);
  texts.push(['game words', gameWords.map(i => i.text).join('\n'), true]);
  // Names made up for this site's own pictures. Plumbing names such as index.html are fixed by the web, not chosen.
  texts.push(['picture file names', files.filter(f => /^(photos|og)\//.test(rel(f))).map(named).join('\n'), true]);
  for (const [name, hay, isPage] of texts) {
    entries.forEach((e, i) => {
      if (OWN.has(e.toLowerCase())) return;
      // Pages are matched without regard to case. Code is matched as written, so a name never trips on an ordinary word in a script.
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(e).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, isPage ? 'iu' : 'u');
      const m = re.exec(hay);
      if (m) fail(name, 'private term', `entry ${i + 1} of the private list appears (near character ${m.index})`);
    });
  }
} else fail('private list', 'not loaded', 'set COPY_DENYLIST in .env.local to where the list is kept');

console.log(`Copy check: ${pages.length} pages, ${count} pieces of copy, ${RULES.length} generic rules, private list ${private_ ? private_ + ' entries' : 'NOT LOADED'}.`);
if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; } else console.log('No hits.');
