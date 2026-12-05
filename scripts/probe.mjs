// Drives the page the way a visitor would and reports what happened. Run: npm run probe
// Checks: the site holds one script, the picture of Earth, and it keeps to itself. The picture is drawn, moves,
// stands still for readers who ask for less motion, and stops when the tab is hidden. Nothing is stored and nothing
// leaves the site. The page says only what the owner approved. Every control works from the keyboard, the
// words stay readable at every size, and the page holds together in small windows and without its script.
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { serve } from './serve.mjs';
import { artBox, BRIGHT, changed, CLOCK, earthAt, layout, motion, OUT, settle, SHOWN, skyCheck, sphere } from './page-tools.mjs';

const PUBLIC = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const PORT = 4300 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--hide-scrollbars'] });
const results = [];
const say = (name, ok, detail = '') => results.push(`${ok ? 'pass' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
const kb = n => (n / 1024).toFixed(0) + ' KB';
// With the lines shown on a wide screen: Earth in the middle of the screen, the two blocks of lines either side of it
// and clear of Earth and its orbits.
const centred = async page => {
  const e = await earthAt(page);
  const m = await page.evaluate(() => {
    const box = s => document.querySelector(s).getBoundingClientRect();
    return { w: innerWidth, a: box('.about-a'), b: box('.about-b'), stage: box('.stage') };
  });
  const middle = m.stage.left + m.stage.width / 2, ring = e.r * 1.1;
  const ok = Math.abs(e.x - middle) < m.w * 0.01 && m.a.right < e.x - ring && m.b.left > e.x + ring && m.a.width > 150 && m.b.width > 150;
  return { ok, detail: `Earth's middle at ${Math.round(e.x)} of ${m.w}, radius ${Math.round(e.r)}; lines at ${Math.round(m.a.left)} to ${Math.round(m.a.right)} and ${Math.round(m.b.left)} to ${Math.round(m.b.right)}` };
};

// What the owner approved for the home page on 5 Dec 2026, when gurasees.com took over the starchoke.com look. A change to
// the page's words must be made here too, on purpose.
const WORDS = {
  // The owner's words of 5 Dec 2026, "Hi, I am gurasees ... Right now im at {city}, {country}". npm run move sets the lede
  h1: 'Hi, I am Gurasees.',
  lede: 'Right now I’m in Bangalore, India.',
  talk: ['Talk to me', 'https://www.linkedin.com/in/gurasees-singh-dhanoa-9aa7a221b/'],
  foot: ['© 2026 Gurasees Singh Dhanoa', 'X'],
  x: 'https://x.com/Gurasees0',
  github: 'https://github.com/GuraseesWasNotAvailable',
  // Shown in the headline's place once the page is scrolled: the work the owner picked on 5 Dec 2026, Gantry taken off the same day
  about: ['Propulsion lead on Asia’s largest student-built hybrid rocket engine (5.3 kN), with Team Abhyuday. Won an award at IREC 2025.',
    'Started Starchoke, to beam power to satellites in Earth’s shadow.',
    'Started Frobotix, to make robot deployments 10x faster.',
    'Co-founded Xenova Dynamics, counter-drone radar.', 'Talk to me'],
  // The end of the page: the two links starchoke.com had and GitHub, which the old gurasees.com had, each named for where it
  // leads ("in contact dont say my name just say what the links lead to", 5 Dec 2026)
  contact: ['Contact', 'X', 'LinkedIn', 'GitHub'],
  // The game in the picture, 5 Dec 2026: the keyboard's way in, its name, its first card, the deep field's name and the
  // first card on a touch screen
  play: 'Play Asteroid Destroyer',
  game: ['Asteroid Destroyer', ['Asteroids are falling on Earth. Shoot every one before it lands.', 'Arrow keys to fly, space to fire.'], 'Deep field',
    ['Asteroids are falling on Earth. Shoot every one before it lands.', 'Drag to fly. It fires by itself.']],
  // The deep field's photo credit, 5 Dec 2026: the owner chose NASA's copy of Webb's First Deep Field, with this line
  credit: 'Webb’s First Deep Field, image by NASA and STScI',
};

// How alike the picture must be a tenth of a second apart, and how much of it must change clearly each second.
// Until 2 Dec 2026 the second number was how alike it could be a second apart, at most 0.97, which suited a sphere
// that filled the picture and turned. The owner then asked for Earth with small satellites to scale, and most of that
// picture holds still by design, so the measure is now the share that clearly changes. A frozen picture scores 0.
const MOTION = { smooth: 0.9, moves: 0.004 };
// A moment in seconds from the start: the satellite reaching Earth's shadow, so the run covers the power being sent.
// It follows the timings at the top of public/assets/sphere-3.js.
const SCENES = [['the picture', 3]];

// ---------- What is in the files ----------

const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(PUBLIC).map(f => relative(PUBLIC, f).replace(/\\/g, '/'));
const STANDALONE = ['aeroclub.html']; // an older page kept at its address, outside this design
const pages = files.filter(f => extname(f) === '.html' && !STANDALONE.includes(f)).map(f => [f, readFileSync(join(PUBLIC, f), 'utf8')]);
const css = readFileSync(join(PUBLIC, 'assets/screen-3.css'), 'utf8');
const js = readFileSync(join(PUBLIC, 'assets/sphere-3.js'), 'utf8'), gameJs = readFileSync(join(PUBLIC, 'assets/game.js'), 'utf8');
// The view the sky is drawn for, read from the script: the bright stars are placed by the probe's own reckoning from it
const VIEW = { YAW: +(js.match(/YAW = (-?[\d.]+)/) || [])[1], PITCH: +(js.match(/PITCH = (-?[\d.]+)/) || [])[1], SKY: +(js.match(/SKY = ([\d.]+)/) || [])[1] };
const scriptFiles = files.filter(f => extname(f) === '.js');
// Two since 5 Dec 2026: the sphere, and the game it loads when a spacecraft in the picture is pressed
say('two script files, the sphere and the game it loads', scriptFiles.slice().sort().join() === 'assets/game.js,assets/sphere-3.js', scriptFiles.join(', '));
say('every page loads that script from the site and no other, with no inline script, video or frame', pages.every(([, t]) => {
  const tags = [...t.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]).filter(s => !/application\/ld\+json/.test(s));
  return tags.length === 1 && /^<script src="\/?assets\/sphere-3\.js" defer>$/.test(tags[0]) && !/<(video|audio|iframe|object|embed)\b/i.test(t) && !/\son\w+\s*=/i.test(t);
}));
// the home page has a second Talk to me button among the lines shown once it is scrolled, and the three buttons of the contact
// section, each with its arrow. Every drawing is an arrow in a button
say('one canvas per page, and the only drawings beside it are the arrows in the buttons', pages.every(([, t]) => (t.match(/<canvas\b/gi) || []).length === 1 && (t.match(/<svg\b/gi) || []).length === (t.match(/class=\"pill[^\"]*\"[^>]*>[^<]*<svg\b/g) || []).length && (t.match(/<svg\b/gi) || []).length <= 5 && !/<img\b/i.test(t)));
// The scripts draw and listen to the pointer and the keys. They must not fetch, store, read the address, write markup or look at
// the device. The game builds its own few elements and sets their text.
const reach = ['fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'localStorage', 'sessionStorage', 'indexedDB', '.cookie', 'eval(', 'Function(', 'import(', 'innerHTML', 'insertAdjacent', 'document.write', 'location', 'navigator', 'postMessage', 'http:', 'https:'];
say('the scripts keep to themselves', !reach.some(w => js.includes(w) || gameJs.includes(w)), reach.filter(w => js.includes(w) || gameJs.includes(w)).join(', '));
// On 3 Dec 2026 the owner asked for a smoother move in and out, so the headline fades in place, and then for the lines
// about the company to "pop out from behind the earth and then go back behind earth". So besides the picture only those
// move: no animation anywhere, and no transition of anything but opacity, transform (the lines) and display (to let a
// fade finish).
const fades = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/gi)].map(m => m[1].trim());
const onlyFades = fades.every(v => v === 'none' || v.split(/,(?![^(]*\))/).every(p => /^(opacity|display|transform)\b/.test(p.trim()))); // commas inside a curve are not separators
say('no animation in the styles, and no transition but the headline fading and the lines coming out from behind Earth', !/@keyframes|animation\s*:|animation-name|scroll-behavior\s*:\s*smooth/i.test(css) && onlyFades, fades.join(' | '));
say('no logo file and no logo in the page data', !files.some(f => /logo|favicon\.svg/i.test(f)) && pages.every(([, t]) => !/"logo"\s*:/.test(t)));

try {
  // ---------- A laptop visit ----------
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [], responses = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => responses.push(r));
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await settle(page, 600);
  let bytes = 0;
  for (const r of responses) {
    const body = await r.body().catch(() => Buffer.alloc(0));
    // The live host compresses text. The preview server does not, so text is weighed as gzip here.
    bytes += /\.(html|css|js|webmanifest)$|\/$/.test(new URL(r.url()).pathname) ? gzipSync(body, { level: 9 }).length : body.length;
  }
  const urls = responses.map(r => r.url());
  const outside = urls.filter(u => !u.startsWith(BASE + '/'));
  const asked = responses.filter(r => r.request().resourceType() === 'script').map(r => new URL(r.url()).pathname);
  say('every request stays on the site', outside.length === 0, `${urls.length} requests, ${outside.length} to other hosts`);
  say('the only script requested is the sphere', asked.join() === '/assets/sphere-3.js', asked.join(', '));
  say('the whole visit is light', bytes <= 200 * 1024, `${kb(bytes)} in ${responses.length} requests, limit 200 KB`);

  const fit = await layout(page);
  say('the first screen fits the window, with nothing overlapping', fit.screen <= 900 && fit.sideways <= 0 && fit.overlaps.length === 0 && fit.lost.length === 0, `${fit.screen}px tall in a 900px window${fit.overlaps.length ? ', ' + fit.overlaps.join(', ') : ''}`);

  // The picture: drawn, moving, and at a steady pace.
  const a = await sphere(page);
  await page.waitForTimeout(700);
  const b = await sphere(page);
  say('Earth is drawn, with the sun beside it', a.earth > 2000 && a.star > 2000, `${a.earth} sea and land pixels, ${a.star} sun pixels in ${a.box.join(' x ')}px`);
  say('the picture moves', changed(a, b) >= 40, `${changed(a, b)} of 2304 blocks changed in 0.7 seconds`);
  // Until 2 Dec 2026 the canvas held only Earth's box and this compared where the sun's colours and Earth's sat across it.
  // The sky now fills the screen, so it asks the same thing directly: the sun's colours lie right of Earth's disk.
  say('the sun is to the right of Earth and runs off the edge of the screen', a.sunRight > 0.8 && a.edgeStar > 0, `${Math.round(a.sunRight * 100)} percent of the sun's colours right of Earth, ${a.edgeStar} sun pixels at the right edge`);
  // The real sky, asked for on 2 Dec 2026: the bright stars are drawn where the sky puts them, among thousands of fainter ones
  const sky = await skyCheck(page, VIEW);
  say('the bright stars behind Earth are where the real sky puts them', sky.checked.length >= 8 && sky.missing.length === 0, `${sky.found.length} of ${sky.checked.length} found${sky.missing.length ? ', missing ' + sky.missing.join(', ') : ''}`);
  const field = await page.evaluate(() => { const c = document.querySelector('canvas.dot-sphere'); return { stars: (c.dataset.stars || '').length / 5, lines: (c.dataset.lines || '').length / 6 }; });
  say('the sky holds thousands of stars and the constellation lines', field.stars >= 4000 && field.lines >= 300, `${field.stars} stars and ${field.lines} constellation lines on the page`);
  // Hidden tab: the drawing stops, and starts again when the tab comes back.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(150);
  const h1 = await sphere(page);
  await page.waitForTimeout(600);
  const h2 = await sphere(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(700);
  const h3 = await sphere(page);
  say('the picture stops while the tab is hidden and starts again after', changed(h1, h2) === 0 && changed(h2, h3) >= 40, `${changed(h1, h2)} blocks changed while hidden, ${changed(h2, h3)} after`);

  const stored = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
  const cookies = await ctx.cookies();
  say('no cookies and nothing stored', cookies.length === 0 && stored.local === 0 && stored.session === 0, `${cookies.length} cookies, ${stored.local + stored.session} stored items`);

  // The words: only what the owner approved, where they asked for it.
  const said = await page.evaluate(() => {
    const text = e => (e.textContent || '').replace(/\s+/g, ' ').trim();
    return {
      bar: [...document.querySelectorAll('header, .bar, .brand')].map(text),
      opens: document.querySelector('.screen > :not(.rules)').tagName,
      copy: [...document.querySelectorAll('.copy > *')].map(e => e.tagName + ' ' + text(e)),
      talk: [text(document.querySelector('.pill')), document.querySelector('.pill').href],
      foot: [...document.querySelectorAll('.foot > *')].map(text),
      x: document.querySelector('.foot a').href,
      artRight: document.querySelector('.art').getBoundingClientRect().left > document.querySelector('.copy').getBoundingClientRect().right,
      fonts: [getComputedStyle(document.querySelector('h1')).fontFamily, getComputedStyle(document.querySelector('.dotword')).fontFamily].map(f => f.split(',')[0].replace(/"/g, '')),
      loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')),
    };
  });
  // asked for on 5 Dec 2026: "also remove my name from top left"
  say('nothing at the top left: no top bar and no name there, the screen opens with the hello', said.bar.length === 0 && said.opens === 'MAIN', `${said.bar.join(' | ') || 'no bar'}, first ${said.opens}`);
  say('the page says only the approved words', said.copy.join(' | ') === `H1 ${WORDS.h1} | P ${WORDS.lede} | P ${WORDS.talk[0]}` && said.foot.join(' | ') === WORDS.foot.join(' | '), said.copy.concat(said.foot).join(' | '));
  say('the two links point to the approved profiles', said.talk[1] === WORDS.talk[1] && said.x === WORDS.x, `${said.talk[1]} , ${said.x}`);
  say('the sphere is on the right of the words on a laptop', said.artRight);
  say('the dot-matrix letters and the text font are loaded', said.fonts.join() === 'Archivo,Doto' && said.loaded.includes('Archivo') && said.loaded.includes('Doto'), said.loaded.join(', '));

  // Keyboard: every control can be reached in reading order, and each shows a focus ring.
  await page.reload({ waitUntil: 'load' });
  // the controls on show: the lines about the company and their button stay hidden until the page is scrolled
  const controls = await page.evaluate(() => [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter(e => e.checkVisibility({ visibilityProperty: true })).length);
  const want = [WORDS.talk[0], WORDS.play, WORDS.foot[1], WORDS.contact[1], WORDS.contact[2], WORDS.contact[3]];
  const stops = [];
  for (let i = 0; i < want.length; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => {
      const el = document.activeElement, cs = getComputedStyle(el), r = el.getBoundingClientRect();
      return { name: ((el.textContent || '').trim() || el.getAttribute('aria-label') || '').slice(0, 30), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, seen: r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.left >= 0 && r.right <= innerWidth, tall: Math.round(r.height) };
    }));
  }
  say('keyboard reaches every control in reading order', controls === want.length && want.every((w, i) => stops[i] && stops[i].name === w), stops.map(s => s.name).join(' > ') + `, ${controls} controls on the page`);
  say('every keyboard stop is on screen with a focus ring, and tall enough to press', stops.every(s => s.ring && s.seen && s.tall >= 24), stops.map(s => `${s.name} ${s.tall}px`).join(', '));
  // Scrolling: Earth moves in and the approved lines about the company come out from behind it, as the owner asked on 3 Dec
  // 2026. They follow the scroll: "more I scroll the more the text comes out ... and if I scroll past it shouldnt be
  // lagging". Later that day the owner asked for twice the scrolling, and for a page stopped part way to finish on its own:
  // "make the person scroll more to look at everything and if they stop scrolling in between it should reveal the text fully
  // and not get stuck, similarly for scrolling up". The view is read one frame after each scroll, and every frame after it.
  {
    const state = () => page.evaluate(() => {
      const text = e => (e.textContent || '').replace(/\s+/g, ' ').trim(), seen = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      const a = document.querySelector('.about-a').getBoundingClientRect(), mid = document.querySelector('.stage').getBoundingClientRect();
      return { copy: seen(document.getElementById('intro')), lines: seen(document.querySelector('.about-a')), top: Math.round(document.querySelector('.screen').getBoundingClientRect().top),
        aMid: Math.round(a.left + a.width / 2), stageMid: Math.round(mid.left + mid.width / 2), y: +(scrollY / innerHeight).toFixed(3),
        words: [...document.querySelectorAll('#about h2, #about p:not(.cta), #about li, #about .cta > *')].map(text), screen: Math.round(document.querySelector('.screen').getBoundingClientRect().height), sideways: document.documentElement.scrollWidth - innerWidth };
    });
    const to = y => page.evaluate(y => new Promise(r => { scrollTo(0, y * innerHeight); requestAnimationFrame(() => requestAnimationFrame(r)); }), y); // scrolled, and the next frame drawn
    // Where the page is every frame for a while after a scroll stops: how far it went on by itself, how, and how smoothly
    const watch = (ms = 1800) => page.evaluate(ms => new Promise(done => {
      const log = [], t0 = performance.now();
      const f = t => { log.push([t, scrollY / innerHeight]); if (t - t0 < ms) requestAnimationFrame(f); else done(log); };
      requestAnimationFrame(f);
    }), ms).then(log => {
      const moved = log.map((r, i) => i && Math.abs(r[1] - log[i - 1][1]) > 1e-4 ? i : 0).filter(Boolean), a = moved[0] - 1, b = moved.at(-1);
      const steps = moved.length ? log.slice(a, b + 1) : [], gaps = steps.slice(1).map((r, i) => r[0] - steps[i][0]), dir = moved.length ? Math.sign(log[b][1] - log[a][1]) : 0;
      return { from: +log[0][1].toFixed(3), end: +log.at(-1)[1].toFixed(3), frames: moved.length, took: moved.length ? Math.round(log[b][0] - log[a][0]) : 0,
        oneWay: steps.every((r, i) => !i || Math.sign(r[1] - steps[i - 1][1]) !== -dir), worst: Math.round(Math.max(0, ...gaps)) };
    });
    const glided = (w, goal) => w.frames >= 20 && w.took >= 400 && w.took <= 1600 && w.oneWay && Math.abs(w.end - goal) < 0.01 && w.worst <= 50;
    const told = w => `from ${w.from} to ${w.end} screens down, over ${w.took} ms in ${w.frames} frames${w.oneWay ? '' : ', turning back on the way'}, longest frame ${w.worst} ms`;
    await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); }); // tabbing to the contact section scrolled the page
    await page.waitForTimeout(800);
    const before = await sphere(page), home = await earthAt(page);
    // Earth takes no press any more: the owner asked for the press to go and the scroll to do it. Since 5 Dec 2026 the rocket
    // from India, pressed, opens the game, and it climbs across Earth's middle, so Earth is pressed low on the right, where it never flies
    await page.mouse.click(home.x + home.r * 0.4, home.y + home.r * 0.4);
    await page.waitForTimeout(1200);
    const pressed = await state(), still = await sphere(page);
    say('pressing Earth does nothing: only scrolling moves the view in', pressed.copy && !pressed.lines && still.earth < before.earth * 1.2 && page.url() === `${BASE}/`, `headline ${pressed.copy ? 'shown' : 'hidden'}, Earth ${before.earth} pixels, then ${still.earth}`);
    // Straight to where the lines are out: Earth in the middle and the lines out in the next frame, with no catching up
    await to(SHOWN);
    const open = await state(), close = await sphere(page);
    say('scrolled straight to where the lines are out, Earth is moved in and the approved lines are shown, in the next frame', !open.copy && open.lines && close.earth > before.earth * 1.5 && open.words.join(' | ') === WORDS.about.join(' | '),
      `${open.words.join(' | ')}. Earth ${before.earth} pixels before, ${close.earth} after`);
    say('while they are shown the first screen holds still and still fits the window', open.top === 0 && open.screen <= 900 && open.sideways <= 0, `its top at ${open.top}px, ${open.screen}px tall in a 900px window`);
    const rested = await watch(600);
    say('scrolled past the end of the move, nothing moves on by itself', rested.frames === 0 && rested.end === open.y, told(rested));
    // Asked for on 2 Dec 2026: Earth comes to the middle with the lines on its left and right, and the stars move with it
    const mid2 = await centred(page), moved = await skyCheck(page, VIEW);
    say('scrolled, Earth moves to the middle of the screen with the lines either side of it', mid2.ok, mid2.detail);
    say('the stars move with Earth: the bright stars are still where the sky puts them, seen from the moved view', moved.checked.length >= 6 && moved.missing.length === 0, `${moved.found.length} of ${moved.checked.length} found${moved.missing.length ? ', missing ' + moved.missing.join(', ') : ''}`);
    // The end of the page: the contact section, its heading and the two approved links, and nothing after it
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    const end = await page.evaluate(() => {
      const text = e => (e.textContent || '').replace(/\s+/g, ' ').trim(), box = document.getElementById('contact'), r = box.getBoundingClientRect();
      return { words: [...box.querySelectorAll('h2, a')].map(text), links: [...box.querySelectorAll('a')].map(a => a.href), whole: r.top >= -1 && r.bottom <= innerHeight + 1, last: document.body.lastElementChild === box };
    });
    say('the page ends with the contact section: its heading and the three approved links, wholly in the window', end.whole && end.last && end.words.join(' | ') === WORDS.contact.join(' | ') && end.links.join() === [WORDS.x, WORDS.talk[1], WORDS.github].join(), `${end.words.join(' | ')}, ${end.links.join(' , ')}`);
    // Asked for on 4 Dec 2026: "continue everything till the bottom so the contact thing also has the same background". The sky goes on
    // behind the contact section, the same view as above it, moved in: its bright stars where the real sky puts them, at the end of the
    // page and half way there, where the first screen and the contact section share the window
    const below = await skyCheck(page, VIEW);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight - innerHeight * 1.5)); // the contact section's top at the window's middle
    await page.waitForTimeout(500);
    const seam = await skyCheck(page, VIEW), behind = below.missing.concat(seam.missing);
    say('the sky goes on behind the contact section: its bright stars are where the real sky puts them, seen from the moved view', below.checked.length >= 4 && seam.checked.length >= 4 && behind.length === 0,
      `${below.found.length} of ${below.checked.length} found at the end, ${seam.found.length} of ${seam.checked.length} half way${behind.length ? ', missing ' + behind.join(', ') : ''}`);
    // Straight back to the top: the headline back and Earth home in the next frame, nothing left to catch up
    await to(0);
    const shut = await state(), back = await earthAt(page);
    say('scrolled straight back to the top, the headline is back and Earth home in the next frame', shut.copy && !shut.lines && Math.abs(back.x - home.x) < 1 && Math.abs(back.r - home.r) < 1, `headline ${shut.copy ? 'shown' : 'hidden'}, Earth's middle ${Math.round(back.x)}, at the top ${Math.round(home.x)}`);
    await page.waitForTimeout(400);
    // A little scrolled: Earth a little way in, in the next frame. Stopped there, the page glides on down to the lines out
    await to(0.2);
    const part = await earthAt(page), partState = await state();
    const mid = await page.evaluate(() => (r => r.left + r.width / 2)(document.querySelector('.stage').getBoundingClientRect()));
    const down = await watch();
    const landed = await state();
    say('scrolled a little, Earth has moved a little of the way in, in the next frame, with no lines yet', part.x < home.x - 5 && part.x > mid + 5 && part.r > home.r && !partState.lines && partState.y === 0.2,
      `Earth's middle ${Math.round(home.x)} at the top, ${Math.round(part.x)} scrolled a fifth of a screen`);
    say('stopped part way down, the page glides on by itself, smoothly, to where the lines are all the way out', glided(down, OUT) && landed.lines && !landed.copy && Math.abs(landed.aMid - open.aMid) <= 1, told(down));
    // Back up into the lines: part of the way in, in the next frame. Stopped there, the page glides on up to the top
    await to(1.2);
    const half = await state();
    const up = await watch(), top = await state(), topEarth = await earthAt(page);
    say('scrolled back up into the lines, they are part of the way back behind Earth, in the next frame', half.lines && half.aMid > open.aMid + 5 && half.aMid < open.stageMid - 5,
      `the first block's middle at ${half.aMid}, out at ${open.aMid}, behind Earth at ${open.stageMid}`);
    say('stopped part way up, the page glides on by itself, smoothly, back to the top, with the headline back and Earth home', glided(up, 0) && top.copy && !top.lines && Math.abs(topEarth.x - home.x) < 1, told(up));
    // Turning the wheel back during a glide takes over from it: the page lets go and, stopped again, glides back the other way
    await to(0.3);
    await page.waitForTimeout(450);
    const caught = await state();
    await page.mouse.move(mid, 300);
    await page.mouse.wheel(0, -100);
    const turned = await watch();
    say('a reader who turns the wheel back during a glide takes over from it, and the page then glides back to the top', caught.y > 0.32 && caught.y < OUT && turned.end === 0, `gliding at ${caught.y} when the wheel turned back, then ${told(turned)}`);
    // The keyboard: Page Down scrolls part way and the page glides on to the lines; Home takes them back
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(2200);
    const keyed = await state();
    await page.keyboard.press('Home');
    await page.waitForTimeout(800);
    const homed = await state();
    say('the keyboard scrolls the page down to bring the lines out, and Home takes them back', keyed.lines && !keyed.copy && Math.abs(keyed.y - OUT) < 0.01 && !homed.lines && homed.copy, `${keyed.lines ? 'out' : 'not out'} after Page Down, at ${keyed.y} screens; ${homed.lines ? 'out' : 'back'} after Home`);
  }
  say('no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  const lost = await page.goto(`${BASE}/no-such-page`, { waitUntil: 'load' });
  await settle(page, 500);
  const lostInfo = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent, home: document.querySelector('main a').getAttribute('href'), robots: document.querySelector('meta[name=robots]').content }));
  const lostArt = await sphere(page);
  say('an unknown address gets the not-found page, with the picture', lost.status() === 404 && lostInfo.h1 === 'Page not found' && lostInfo.home === '/' && lostInfo.robots === 'noindex' && lostArt.star > 2000 && lostArt.earth > 2000, `status ${lost.status()}`);
  await ctx.close();

  // ---------- Scrolling on the owner's wide monitor and on a phone ----------
  for (const [w, h] of [[3440, 1305], [375, 812]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const p = await c.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 500);
    const home = await skyCheck(p, VIEW);
    await p.evaluate(y => scrollTo(0, innerHeight * y), SHOWN);
    await p.waitForTimeout(500);
    const open = await skyCheck(p, VIEW);
    // On a phone, scrolled, Earth fills the top and the lines the rest, so little sky shows: any star there must be right
    say(`at ${w}x${h} the bright stars are where the real sky puts them, before and after the page is scrolled`, home.checked.length >= 6 && (w < 1000 || open.checked.length >= 4) && home.missing.length + open.missing.length === 0,
      `${home.found.length} of ${home.checked.length} found, then ${open.found.length} of ${open.checked.length}${home.missing.concat(open.missing).length ? ', missing ' + home.missing.concat(open.missing).join(', ') : ''}`);
    if (w > 1000) {
      const mid = await centred(p); say(`at ${w}x${h} scrolled, Earth moves to the middle with the lines either side`, mid.ok, mid.detail);
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await p.waitForTimeout(500);
      const below = await skyCheck(p, VIEW);
      say(`at ${w}x${h} the sky goes on behind the contact section, its bright stars where the real sky puts them`, below.checked.length >= 4 && below.missing.length === 0, `${below.found.length} of ${below.checked.length} found${below.missing.length ? ', missing ' + below.missing.join(', ') : ''}`);
    }
    else {
      const q = await p.evaluate(() => ({ height: Math.round(document.querySelector('.screen').getBoundingClientRect().height), about: document.querySelector('.about-a').checkVisibility({ visibilityProperty: true }) }));
      const e = await earthAt(p), room = await p.evaluate(() => (r => ({ x: r.left + r.width / 2, w: r.width }))(document.querySelector('.art').getBoundingClientRect()));
      say(`at ${w}x${h} scrolled, Earth grows where it is and the lines take the headline's place`, q.about && q.height <= h && Math.abs(e.x - room.x) < room.w * 0.06, `page ${q.height}px tall, Earth's middle ${Math.round(e.x)}, its box's ${Math.round(room.x)}`);
    }
    await c.close();
  }

  // ---------- The move in and out runs at the screen's own pace ----------
  // The owner found the move rough on 3 Dec 2026: it ran at about 25 frames a second, unevenly. Since then it follows the
  // scroll, so the page is scrolled smoothly down to where the lines are out, over 2.4 s, and back up, and every frame the
  // screen offers must be taken, with no long stall once under way. Timed on the real clock. The start, where the two pictures
  // the move is made from are drawn, is left out of the pace and reported on its own. Then the page is left a little way
  // down, and the glide it makes on its own to the lines out is held to the same pace.
  // Later that day the owner found it stuttered on their laptop, though these timings passed: each picture of the move was
  // thousands of circles, which a real screen's graphics process took 20 to 50 ms to draw and a browser without a screen
  // does not show. The dots are now stamped from one drawn set, so while Earth moves at most two circles a frame are drawn
  // as shapes (the gap the sun leaves). The count is the check.
  for (const [w, h] of [[1440, 900], [3440, 1305]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const p = await c.newPage();
    await p.addInitScript(() => {
      const arc = CanvasRenderingContext2D.prototype.arc;
      let n = 0;
      window.__arcMost = 0;
      CanvasRenderingContext2D.prototype.arc = function (...a) { n++; return arc.apply(this, a); };
      const f = () => { window.__arcMost = Math.max(window.__arcMost, n); n = 0; requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 800);
    await p.evaluate(() => { window.__arcMost = 0; }); // the set of dots is drawn once, at the start
    const runs = [];
    for (const [from, to] of [[0, SHOWN], [SHOWN, 0]]) {
      runs.push(await p.evaluate(([from, to]) => new Promise(done => {
        const t0 = performance.now(), log = [];
        const step = now => { const k = Math.min(1, (now - t0) / 2400); scrollTo(0, innerHeight * (from + (to - from) * k)); log.push(now); if (k < 1) requestAnimationFrame(step); else done(log); };
        requestAnimationFrame(step);
      }).then(log => {
        const gaps = log.slice(1).map((x, i) => [log[i] - log[0], x - log[i]]), late = gaps.filter(([at]) => at > 150).map(g => g[1]);
        return { fps: (late.length / late.reduce((a, b) => a + b, 0)) * 1000, worst: Math.max(0, ...late), start: Math.max(0, ...gaps.filter(([at]) => at <= 150).map(g => g[1])) };
      }), [from, to]));
      await p.waitForTimeout(500);
    }
    say(`scrolling through the move in and back out is smooth at ${w}x${h}`, runs.every(r => r.fps >= 45 && r.worst <= 50 && r.start <= 200), runs.map(r => `${Math.round(r.fps)} frames a second, longest gap ${Math.round(r.worst)} ms, ${Math.round(r.start)} ms at the start`).join('; back up '));
    const glide = await p.evaluate(() => new Promise(done => {
      scrollTo(0, innerHeight * 0.3);
      const log = [], t0 = performance.now();
      const f = t => { log.push([t, scrollY]); if (t - t0 < 2000) requestAnimationFrame(f); else done(log); };
      requestAnimationFrame(f);
    }).then(log => {
      const moving = log.filter((r, i) => i && r[1] !== log[i - 1][1]), first = log.indexOf(moving[0]) - 1, last = log.indexOf(moving.at(-1));
      const gaps = log.slice(first + 1, last + 1).map((r, i) => r[0] - log[first + i][0]);
      return { frames: gaps.length, fps: gaps.length ? (gaps.length / gaps.reduce((a, b) => a + b, 0)) * 1000 : 0, worst: Math.max(0, ...gaps), end: log.at(-1)[1] / innerHeight };
    }));
    const arcs = await p.evaluate(() => window.__arcMost);
    say(`while Earth moves, the dots are stamped, not drawn as thousands of circles, at ${w}x${h}`, arcs <= 2, `at most ${arcs} circles drawn as shapes in a frame, through the move down and up and a glide`);
    say(`a page stopped part way glides on smoothly at ${w}x${h}`, glide.frames >= 20 && glide.fps >= 45 && glide.worst <= 50 && Math.abs(glide.end - OUT) < 0.01, `${glide.frames} frames at ${Math.round(glide.fps)} a second, longest gap ${Math.round(glide.worst)} ms, ending ${glide.end.toFixed(3)} screens down`);
    await c.close();
  }

  // ---------- The motion reads ----------
  // The first sphere passed every check and still could not be understood: its dots sparkled in place.
  // Its pictures a tenth of a second apart were 0.64 alike. This holds any later picture to smooth motion.
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const p = await c.newPage();
    await p.addInitScript(CLOCK);
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 400);
    for (const [scene, from] of SCENES) {
      await p.reload({ waitUntil: 'load' });
      await settle(p, 400);
      const m = await motion(p, from);
      say(`${scene} moves smoothly and does not sparkle at ${w}x${h}`, m.tenth >= MOTION.smooth, `pictures a tenth of a second apart are ${m.tenth.toFixed(2)} alike, and must be ${MOTION.smooth} or more`);
      say(`${scene} goes somewhere at ${w}x${h}`, m.moved >= MOTION.moves && m.second < m.tenth, `${(m.moved * 100).toFixed(1)} percent of it changes clearly each second, and must be ${MOTION.moves * 100} or more`);
    }
    await c.close();
  }

  // ---------- The work in one picture ----------
  // Every turn the script takes is timed from outside it. The phone is run with the processor slowed four times.
  for (const [w, h, dpr, slow] of [[1440, 900, 1, 1], [3440, 1305, 1, 1], [375, 812, 3, 4]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const p = await c.newPage();
    await p.addInitScript(() => {
      window.__cost = [];
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = cb => ask(t => { const s = performance.now(); cb(t); window.__cost.push(performance.now() - s); });
    });
    if (slow > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__cost.length = 0; });
    await p.waitForTimeout(2500);
    // The script skips most turns and draws on the rest. What matters is how much of the time it keeps the device busy.
    const cost = await p.evaluate(() => window.__cost);
    const busy = cost.reduce((a, b) => a + b, 0);
    const dearest = Math.max(0, ...cost), share = (busy / 2500) * 100, limit = slow > 1 ? 35 : 12;
    say(`drawing is light work at ${w}x${h}${slow > 1 ? ', on a processor slowed ' + slow + ' times' : ''}`, cost.length >= 20 && share <= limit, `busy ${share.toFixed(0)} percent of the time, limit ${limit}. The dearest turn took ${dearest.toFixed(1)} ms`);
    await c.close();
  }

  // ---------- Less motion ----------
  {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const p = await c.newPage();
    await p.addInitScript(() => { window.__test = {}; });
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 500);
    const s1 = await sphere(p);
    await p.mouse.move(100, 100);
    await p.mouse.move(1300, 800, { steps: 8 });
    await p.waitForTimeout(700);
    const s2 = await sphere(p);
    say('readers who ask for less motion get one still frame, and the pointer moves nothing', s1.star > 2000 && s1.earth > 2000 && changed(s1, s2) === 0, `${changed(s1, s2)} blocks changed in 0.7 seconds`);
    // Nothing glides for them either: scrolled part way and stopped, the page stays where it was left, the lines shown at once
    await p.evaluate(() => scrollTo(0, innerHeight * 0.5));
    await p.waitForTimeout(1200);
    const left = await p.evaluate(() => ({ y: scrollY / innerHeight, lines: document.querySelector('.about-a').checkVisibility({ visibilityProperty: true, opacityProperty: true }) }));
    say('for them, a page stopped part way stays where it was left, with the lines shown at once', left.y === 0.5 && left.lines, `${left.y} screens down 1.2 s later, lines ${left.lines ? 'shown' : 'hidden'}`);
    // The spacecraft hold still for them too, and pressing one opens the game at once, with no zoom
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForTimeout(600);
    const still = await p.evaluate(() => window.__test.sphere());
    if (still.crafts[0]) await p.mouse.click(still.crafts[0][0], still.crafts[0][1]);
    await p.waitForTimeout(200);
    const calmGame = await p.evaluate(() => document.querySelector('.game')?.dataset.state || 'not opened');
    say('for them, a craft holds still and pressing it opens the game at once, with no zoom', still.crafts.length >= 1 && calmGame === 'ready', `${still.crafts.length} craft on screen, game ${calmGame}`);
    // and the observatory shows its photo at once, with no dots on the way (5 Dec 2026)
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    const calmSky = await p.evaluate(() => window.__test.sphere());
    await p.evaluate(() => { window.__looks = []; new MutationObserver(ms => ms.forEach(m => window.__looks.push(m.target.dataset.photo))).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-photo'] }); });
    if (calmSky.webb) await p.mouse.click(calmSky.webb[0], calmSky.webb[1]);
    const calmPhoto = await p.waitForFunction(() => document.querySelector('.game')?.dataset.photo === 'photo', null, { timeout: 6000 }).then(() => true, () => false);
    const calmSeen = await p.evaluate(() => ({ looks: window.__looks, op: getComputedStyle(document.querySelector('.game-photo')).opacity }));
    say('for them, the observatory shows its photo at once, with no dots on the way', !!calmSky.webb && calmPhoto && calmSeen.op === '1' && calmSeen.looks.join() === 'wait,photo',
      `${calmSky.webb ? calmSeen.looks.join(' > ') : 'no observatory on screen'}, photo opacity ${calmSeen.op}`);
    await c.close();
  }

  // ---------- The game in the picture ----------
  // Asked for on 5 Dec 2026: spacecraft drift across the sky, slow enough to press, and pressing one zooms into it and starts
  // Asteroid Destroyer, five waves and then a win, with the choice to keep going. Pressing the sun brings it to the middle of
  // the screen. The page is opened with a hook for checks, which the scripts add only when a page asks for it before they load.
  {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const p = await c.newPage();
    const errs = [], got = [];
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('pageerror', e => errs.push(String(e)));
    p.on('response', r => got.push(r.url()));
    await p.addInitScript(() => { window.__test = {}; });
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 1500);
    const spots = () => p.evaluate(() => window.__test.sphere());
    const card = () => p.evaluate(() => {
      const g = document.querySelector('.game');
      return g ? { state: g.dataset.state, title: g.querySelector('.game-card h2')?.textContent || '', label: g.getAttribute('aria-label'),
        lines: [...g.querySelectorAll('.game-card p')].map(e => e.textContent), buttons: [...g.querySelectorAll('.game-card button')].map(b => b.textContent),
        focus: (document.activeElement?.textContent || '').trim() } : { state: 'none' };
    });
    const until = (state, ms = 5000) => p.waitForFunction(s => document.querySelector('.game')?.dataset.state === s, state, { timeout: ms }).then(() => true, () => false);
    const peek = () => p.evaluate(() => window.__test.game.peek());
    const near = (list, at) => list.reduce((a, b) => (Math.hypot(b[0] - at[0], b[1] - at[1]) < Math.hypot(a[0] - at[0], a[1] - at[1]) ? b : a));
    let s = await spots();
    say('spacecraft drift across the sky, with a space observatory and the rocket from India', s.crafts.length >= 1 && !!s.webb && !!s.rocket,
      `${s.crafts.map(c => c[2]).join(', ')} on screen, the observatory ${s.webb ? 'shown' : 'missing'}, the rocket ${s.rocket ? 'climbing' : 'missing'}`);
    // The pointer over a craft slows it almost to a stop and becomes a hand, so the craft is easy to press
    const f0 = s.crafts[0];
    await p.waitForTimeout(1000);
    const f1 = near((await spots()).crafts, f0), free = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]);
    await p.mouse.move(f1[0], f1[1]);
    await p.waitForTimeout(700);
    const h0 = near((await spots()).crafts, f1);
    await p.waitForTimeout(1000);
    const h1 = near((await spots()).crafts, h0), held = Math.hypot(h1[0] - h0[0], h1[1] - h0[1]);
    const hand = await p.evaluate(() => getComputedStyle(document.body).cursor);
    say('a craft under the pointer slows almost to a stop, and the pointer becomes a hand', held < free / 4 && hand === 'pointer',
      `${free.toFixed(0)} px a second on its own, ${held.toFixed(1)} under the pointer; pointer ${hand}`);
    // Pressed, the view zooms into it and the game opens, ready, with Start in focus
    const asked = got.length;
    await p.mouse.click(h1[0], h1[1]);
    const opened = await until('ready');
    const ready = await card();
    say('pressing a craft zooms into it and opens Asteroid Destroyer, ready to start', opened && ready.title === WORDS.game[0] && ready.lines.join(' | ') === WORDS.game[1].join(' | ') && ready.buttons.join(' | ') === 'Start | Back to the site' && ready.focus === 'Start',
      `${ready.state}, ${ready.title}, ${ready.lines.join(' | ')}, ${ready.buttons.join(' | ')}, focus on ${ready.focus}`);
    const later = got.slice(asked).map(u => new URL(u, BASE).href);
    say('the game is loaded from the site, only once a craft is pressed', later.includes(`${BASE}/assets/game.js`) && later.every(u => u.startsWith(BASE + '/')), later.map(u => new URL(u).pathname).join(', '));
    const under = await sphere(p);
    await p.waitForTimeout(700);
    say('the picture holds still under the game', changed(under, await sphere(p)) === 0);
    // A careful player: it shoots the rock due to land first, where that rock will be, and keeps out of the way of the rest
    await p.keyboard.press('Enter');
    const started = await peek();
    const ace = await p.evaluate(() => {
      const g = window.__test.game;
      const bot = (s, touch) => {
        const [fx0, fx1, rows] = s.field, ship = s.ship;
        touch.pen = false; touch.on = !!(ship && ship.live); touch.y = rows;
        if (!touch.on || !s.rocks.length) { if (ship) touch.x = ship.x; return; }
        let best = s.rocks[0], soon = 1e9;
        for (const r of s.rocks) { const t = (rows * 0.88 - r[1]) / Math.max(0.1, r[4]); if (t < soon && r[1] > -r[2]) { soon = t; best = r; } }
        let tx = best[0] + best[3] * Math.max(0, (ship.y - best[1]) / (rows * 1.3 + best[4]));
        for (const r of s.rocks)
          for (let k = 1; k <= 6; k++) {
            const x = r[0] + r[3] * k * 0.1, y = r[1] + r[4] * k * 0.1;
            if (Math.abs(y - ship.y) < r[2] + s.art[1] / 2 + 1 && Math.abs(x - tx) < r[2] + s.art[0] / 2 + 2) { tx = x + (x > ship.x ? -1 : 1) * (r[2] + s.art[0] + 3); break; }
          }
        touch.x = Math.max(fx0, Math.min(fx1, tx));
      };
      let s = g.peek(), secs = 0;
      while (s.state === 'play' && secs < 400) { s = g.run(5, bot); secs += 5; }
      return { ...s, secs };
    });
    const won = await card();
    say('Start begins the first wave, and a careful player clears all five and wins', started.state === 'play' && started.wave === 1 && ace.state === 'won' && ace.wave === 5,
      `${ace.state} after wave ${ace.wave}, ${ace.score} points, ${ace.lives} ships left, Earth's air at ${Math.round(ace.shield)}, ${ace.secs} seconds of play`);
    say('the win shows the score and offers to keep going', won.title === 'Earth is safe' && won.lines.some(l => l.startsWith('Score ')) && won.buttons.join(' | ') === 'Keep going | Play again | Back to the site' && won.focus === 'Keep going',
      `${won.title}, ${won.lines.join(' | ')}, ${won.buttons.join(' | ')}`);
    await p.keyboard.press('Enter');
    const more = await peek();
    say('Keep going plays on past the fifth wave, for a higher score', more.state === 'play' && more.wave === 6 && more.endless, `${more.state}, wave ${more.wave}`);
    await p.keyboard.press('p');
    const stopped = await card();
    await p.keyboard.press('p');
    const goes = await peek();
    say('P pauses the game and P again goes on', stopped.state === 'paused' && stopped.title === 'Paused' && goes.state === 'play', `${stopped.state}, then ${goes.state}`);
    // Doing nothing loses: the rocks reach Earth
    const idle = await p.evaluate(() => { const g = window.__test.game; let s = g.peek(); for (let i = 0; i < 80 && s.state === 'play'; i++) s = g.run(5, (_, t) => { t.on = false; }); return s; });
    const over = await card();
    say('a player who does nothing loses, and sees the score and the best score', idle.state === 'over' && ['Earth was hit', 'Out of ships'].includes(over.title) && over.lines.some(l => l.startsWith('Best ')) && over.buttons.join(' | ') === 'Play again | Back to the site' && over.focus === 'Play again',
      `${over.title}, ${over.lines.join(' | ')}, ${over.buttons.join(' | ')}`);
    await p.keyboard.press('Enter');
    const again = await peek();
    say('Play again starts over from the first wave', again.state === 'play' && again.wave === 1 && again.score === 0, `${again.state}, wave ${again.wave}, ${again.score} points`);
    // Esc leaves: the page is usable again and the picture goes on
    await p.keyboard.press('Escape');
    const shut = await until('shut', 3000);
    await p.waitForTimeout(300);
    const back1 = await sphere(p);
    await p.waitForTimeout(700);
    const back2 = await sphere(p);
    const inert = await p.evaluate(() => [...document.body.children].filter(e => e.inert).length);
    say('Esc leaves the game, the page works again and the picture goes on', shut && inert === 0 && changed(back1, back2) >= 40, `${inert} parts of the page still asleep, ${changed(back1, back2)} blocks changed in 0.7 seconds after`);
    // The space observatory opens a deep field. Since 5 Dec 2026 it is the real photo (the owner: it "should stop being
    // pixelated and show real deep field"), shown first in the page's dots, then in finer dots, then itself
    const photosBefore = got.filter(u => u.includes('/photos/')).length;
    s = await spots();
    await p.evaluate(() => { window.__looks = []; new MutationObserver(ms => ms.forEach(m => window.__looks.push(m.target.dataset.photo))).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-photo'] }); });
    if (s.webb) await p.mouse.click(s.webb[0], s.webb[1]);
    const deep = await until('deep');
    const field = await card();
    const sharp = await p.waitForFunction(() => document.querySelector('.game').dataset.photo === 'photo' && getComputedStyle(document.querySelector('.game-photo')).opacity === '1', null, { timeout: 6000 }).then(() => true, () => false);
    const pic = await p.evaluate(() => {
      const g = document.querySelector('.game'), i = g.querySelector('.game-photo'), c = g.querySelector('.game-credit'), r = c.getBoundingClientRect();
      return { looks: window.__looks, src: i.currentSrc && new URL(i.currentSrc).pathname, w: i.naturalWidth, credit: c.textContent, seen: !c.hidden && getComputedStyle(c).opacity === '1' && r.left >= 0 && r.bottom <= innerHeight };
    });
    const photos = got.filter(u => u.includes('/photos/'));
    say('only a press on the observatory loads its photo, one file from the site, the width that fits the screen', photosBefore === 0 && photos.length === 1 && photos[0].startsWith(BASE) && pic.src === '/photos/deep-field-1600.avif' && pic.w === 1600,
      `${photosBefore} before the press, then ${photos.map(u => new URL(u).pathname).join(', ') || 'none'}, ${pic.w} px wide`);
    say('the deep field starts as the real photo in the page\'s dots, which sharpen into the photo itself', sharp && pic.looks.filter(l => l !== 'wait').join() === 'dots,finer,photo', pic.looks.join(' > '));
    say('the photo carries its credit, in view', pic.credit === WORDS.credit && pic.seen, pic.credit);
    await p.keyboard.press('Escape');
    say('the deep field is named, and Esc closes it', deep && field.label === WORDS.game[2] && await until('shut', 3000), `${field.state}, named ${field.label}`);
    // The sun comes to the middle of the screen and the headline steps aside; Esc takes it back
    await p.waitForTimeout(400);
    s = await spots();
    const sunAt = s.sun;
    await p.mouse.click(Math.min(1434, sunAt[0] - sunAt[2] * 0.5), sunAt[1]);
    await p.waitForTimeout(1800);
    const mid = await spots(), headline = () => p.evaluate(() => document.getElementById('intro').checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    const aside = await headline();
    say('pressing the sun brings it to the middle of the screen, and the headline steps aside', Math.abs(mid.sun[0] - 720) < 15 && mid.pan === 1 && !aside, `the sun's middle at ${Math.round(mid.sun[0])} of 1440, the headline ${aside ? 'shown' : 'hidden'}`);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1800);
    const home = await spots(), returned = await headline();
    say('Esc takes the sun back, and the headline returns', Math.abs(home.sun[0] - sunAt[0]) < 2 && home.pan === 0 && returned, `the sun's middle back at ${Math.round(home.sun[0])}, from ${Math.round(sunAt[0])}`);
    // From the keyboard: a button, shown while it has focus, opens the game, and focus comes back to it after
    await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    await p.waitForTimeout(500);
    await p.keyboard.press('Tab');
    await p.keyboard.press('Tab');
    const btn = await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { text: e.textContent, seen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; });
    await p.keyboard.press('Enter');
    const keyed = await until('ready');
    const kc = await card();
    await p.keyboard.press('Escape');
    await until('shut', 3000);
    const refocus = await p.evaluate(() => document.activeElement.textContent);
    say('the keyboard finds Play Asteroid Destroyer, which opens the game, and focus comes back to it after', btn.text === WORDS.play && btn.seen && keyed && kc.focus === 'Start' && refocus === WORDS.play,
      `${btn.text} ${btn.seen ? 'on screen' : 'off screen'}, focus on ${kc.focus} in the game, then on ${refocus}`);
    // An old cheat code flies the roadster in
    await p.evaluate(() => document.activeElement.blur());
    for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) await p.keyboard.press(k);
    const cheat = await until('ready');
    const ship = await peek();
    await p.keyboard.press('Escape');
    await until('shut', 3000);
    say('up, up, down, down, left, right, left, right, B, A flies the roadster into the game', cheat && ship.kind === 'road', `${cheat ? 'opened' : 'not opened'}, ship ${ship.kind}`);
    say('no console errors in the game', errs.length === 0, errs.slice(0, 2).join(' | '));
    await c.close();
  }

  // ---------- The game on a phone, by touch ----------
  // Real touch events, sent through the browser's own input layer rather than the game's hook: a tap on a drifting craft,
  // which keeps its speed with no pointer over it, a tap on Start, a finger dragged right and back for 16 seconds, then a
  // tap on the close button
  {
    const c = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await c.newPage();
    const errs = [];
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('pageerror', e => errs.push(String(e)));
    await p.addInitScript(() => { window.__test = {}; });
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 1500);
    const cdp = await c.newCDPSession(p);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const tap = async ([x, y]) => { await touch('touchStart', x, y); await touch('touchEnd'); };
    const until = (state, ms = 5000) => p.waitForFunction(s => document.querySelector('.game')?.dataset.state === s, state, { timeout: ms }).then(() => true, () => false);
    const peek = () => p.evaluate(() => window.__test.game.peek());
    const at = (sel, text) => p.evaluate(([q, t]) => { const e = [...document.querySelectorAll(q)].find(b => !t || b.textContent === t), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [sel, text]);
    const craft = (await p.evaluate(() => window.__test.sphere())).crafts[0];
    await tap(craft);
    const opened = await until('ready');
    const lines = await p.evaluate(() => [...document.querySelectorAll('.game-card p')].map(e => e.textContent));
    say('on a phone, a tap on a drifting craft opens the game, which says how to play by touch', opened && lines.join(' | ') === WORDS.game[3].join(' | '), `${craft[2]} tapped, ${lines.join(' | ')}`);
    await tap(await at('.game-card button', 'Start'));
    await p.waitForTimeout(400);
    const begun = await peek();
    await touch('touchStart', 60, 640);
    await p.waitForTimeout(600);
    const xs = [(await peek()).ship.x];
    for (let k = 0; k <= 160; k++) {
      await touch('touchMove', 40 + 295 * (1 - Math.cos((k / 160) * Math.PI * 4)) / 2, 640);
      await p.waitForTimeout(100);
      if (k === 40 || k === 80) xs.push((await peek()).ship.x);
    }
    const swept = await peek();
    await touch('touchEnd');
    const moved = await p.evaluate(() => scrollX + scrollY);
    say('a tap on Start begins the game, and the ship follows a finger dragged right and back left', begun.state === 'play' && xs[1] > xs[0] + 10 && xs[2] < xs[1] - 10,
      `${begun.state}, ship at ${xs.map(x => x.toFixed(0)).join(', then ')} cells with the finger left, right, left`);
    say('the ship fires by itself while the finger is down, and dragging never scrolls the page', swept.score > 0 && moved === 0, `${swept.score} points after 16 seconds of sweeping, page scrolled ${moved}px`);
    await tap(await at('.game-shut'));
    say('a tap on the close button leaves the game, with no errors on the way', await until('shut', 3000) && errs.length === 0, errs.slice(0, 2).join(' | ') || 'closed');
    await c.close();
  }

  // ---------- Sharp screens ----------
  for (const [w, h, dpr] of [[1440, 900, 2], [375, 812, 3], [3440, 1305, 1]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const p = await c.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 500);
    const s = await sphere(p);
    const ratio = s.bitmap[0] / s.box[0], wantRatio = Math.min(dpr, 2);
    say(`the picture is sharp at ${w}x${h}, pixel ratio ${dpr}`, Math.abs(ratio - wantRatio) < 0.05 && s.star > 200 && s.earth > 200, `${s.bitmap.join(' x ')} pixels drawn into ${s.box.join(' x ')}px`);
    await c.close();
  }

  // ---------- The words stay readable against what is really behind them ----------
  // The page's own content policy blocks injected styles, so this runs in a context that bypasses it.
  // Since 2 Dec 2026 the sky fills the screen behind the words, so each size is measured at the top, again scrolled with
  // the lines about the company shown either side of Earth, and at the end of the page. Each time, what is in the window.
  let worst = { ratio: 99 };
  const failing = [];
  for (const [w, h] of [[3440, 1305], [1920, 1080], [1440, 900], [1024, 768], [768, 1024], [375, 812], [320, 640], [740, 360]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, bypassCSP: true });
    const p = await c.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p, 500);
    for (const [step, y] of [['', 0], [' scrolled', SHOWN], [' at the end', 9]]) {
      if (y) { await p.evaluate(y => scrollTo(0, y > 1 ? document.documentElement.scrollHeight : innerHeight * y), y); await p.waitForTimeout(500); }
      const where = `${w}x${h}${step}`;
      const lines = await p.evaluate(() => {
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (!node.nodeValue.trim()) continue;
          const el = node.parentElement, cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (r.width < 2 || r.height < 2 || r.top < 0 || r.bottom > innerHeight) continue;
            out.push({ x: Math.floor(r.left), y: Math.floor(r.top), w: Math.ceil(r.width), h: Math.ceil(r.height), color: cs.color, size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight), text: node.nodeValue.trim().slice(0, 28) });
          }
        }
        return out;
      });
      const veil = await p.addStyleTag({ content: '* { color: transparent !important; text-decoration-color: transparent !important; text-shadow: none !important; } svg { visibility: hidden !important; }' });
      const png = (await p.screenshot({ type: 'png' })).toString('base64');
      await veil.evaluate(e => e.remove());
      const lab = await c.newPage();
      const measured = await lab.evaluate(async ({ png, lines }) => {
        const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
        const canvas = new OffscreenCanvas(bmp.width, bmp.height);
        const g = canvas.getContext('2d', { willReadFrequently: true });
        g.drawImage(bmp, 0, 0);
        const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lum = (r, gr, b) => 0.2126 * lin(r) + 0.7152 * lin(gr) + 0.0722 * lin(b);
        return lines.map(l => {
          const x = Math.max(0, l.x), y = Math.max(0, l.y), w = Math.min(l.w, bmp.width - x), h = Math.min(l.h, bmp.height - y);
          if (w < 1 || h < 1) return null;
          const d = g.getImageData(x, y, w, h).data, ls = new Float32Array(d.length / 4);
          for (let i = 0; i < ls.length; i++) ls[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
          ls.sort();
          // The darkest and brightest the background gets behind the line, ignoring the outer 2 percent of pixels.
          const lo = ls[Math.floor(ls.length * 0.02)], hi = ls[Math.min(ls.length - 1, Math.floor(ls.length * 0.98))];
          const m = l.color.match(/[\d.]+/g).map(Number), t = lum(m[0], m[1], m[2]);
          const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          return { ...l, ratio: Math.min(cr(t, lo), cr(t, hi)) };
        }).filter(Boolean);
      }, { png, lines });
      for (const m of measured) {
        const large = m.size >= 24 || (m.size >= 18.66 && m.weight >= 700);
        if (m.ratio < worst.ratio) worst = { ...m, at: where };
        if (m.ratio < (large ? 3 : 4.5)) failing.push(`${where} "${m.text}" ${m.ratio.toFixed(2)}`);
      }
      await lab.close();
    }
    await c.close();
  }
  say('text contrast against what is really behind it, at eight sizes, at the top, scrolled and at the end', failing.length === 0,
    failing.length ? failing.slice(0, 6).join('; ') : `lowest ${worst.ratio.toFixed(1)} to 1, "${worst.text}" at ${worst.at}`);

  // ---------- Hard cases ----------
  // Wider text spacing, as some readers set it (WCAG 1.4.12), on a phone. The page may grow and scroll. Nothing may be cut.
  {
    const c = await browser.newContext({ viewport: { width: 375, height: 812 }, bypassCSP: true });
    const p = await c.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await p.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }' });
    await settle(p);
    const o = await layout(p);
    const cut = await p.evaluate(() => [...document.querySelectorAll('h1, p, a, span')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').length);
    say('wider text spacing cuts nothing on a phone', o.sideways <= 0 && cut === 0 && o.overlaps.length === 0 && o.lost.length === 0, `page ${o.height}px tall, ${o.overlaps.join(', ') || 'no overlaps'}`);
    await c.close();
  }
  // Small and short windows, which is also what zooming in on a laptop looks like. 320 x 256 is a 1280 x 1024 screen at 400 percent.
  for (const [w, h] of [[720, 450], [640, 360], [1024, 500], [900, 1400], [320, 256]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h } });
    const p = await c.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p);
    const o = await layout(p);
    const s = await sphere(p), room = await artBox(p);
    say(`window ${w}x${h} holds together`, o.sideways <= 0 && o.overlaps.length === 0 && o.lost.length === 0 && Math.min(...room) >= 140 && s.star > 200 && s.earth > 200,
      `first screen ${o.screen}px tall, picture ${room.join(' x ')}px${o.overlaps.length ? ', ' + o.overlaps.join(', ') : ''}${o.lost.length ? ', lost ' + o.lost.join(', ') : ''}`);
    // Scrolled, with the lines about the company shown: the first screen still fits, except at 400 percent zoom, where it
    // is taller than the window and scrolls to its end before it holds
    await p.evaluate(y => scrollTo(0, Math.max(0, document.querySelector('.screen').offsetHeight - innerHeight) + innerHeight * y), SHOWN);
    await p.waitForTimeout(500);
    const q = await p.evaluate(() => ({ height: Math.round(document.querySelector('.screen').getBoundingClientRect().height), about: document.querySelector('.about-a').checkVisibility({ visibilityProperty: true }), sideways: document.documentElement.scrollWidth - innerWidth }));
    say(`window ${w}x${h} holds together with the lines about the company shown`, q.about && q.sideways <= 0 && (q.height <= h || (w <= 320 && h <= 256)), `first screen ${q.height}px tall in a ${h}px window`);
    await c.close();
  }
  // Text set a third larger, as a reader's browser setting would, on a phone.
  {
    const c = await browser.newContext({ viewport: { width: 375, height: 812 }, bypassCSP: true });
    const p = await c.newPage();
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await p.addStyleTag({ content: 'h1 { font-size: 56px !important; } .lede { font-size: 22px !important; } .pill { font-size: 20px !important; } .foot { font-size: 15px !important; }' });
    await settle(p);
    const o = await layout(p);
    say('larger text on a phone cuts nothing', o.sideways <= 0 && o.overlaps.length === 0 && o.lost.length === 0, `page ${o.height}px tall, ${o.overlaps.join(', ') || 'no overlaps'}`);
    await c.close();
  }
  // A script that fails to load must leave a readable page.
  {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await c.newPage();
    await p.route('**/assets/sphere-3.js', r => r.abort());
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await settle(p);
    const o = await layout(p);
    const read = await p.evaluate(() => ({ h1: document.querySelector('h1').getBoundingClientRect().height > 0, bg: getComputedStyle(document.body).backgroundColor, link: !!document.querySelector('.pill').href }));
    say('the page still reads when the script fails to load', read.h1 && read.link && read.bg === 'rgb(18, 20, 19)' && o.sideways <= 0 && o.overlaps.length === 0 && o.screen <= 900, JSON.stringify(read));
    await c.close();
  }
  // Fonts that fail to load must leave a readable page that still fits.
  {
    const c = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const p = await c.newPage();
    await p.route('**/fonts/**', r => r.abort());
    await p.goto(`${BASE}/`, { waitUntil: 'load' });
    await p.waitForTimeout(500);
    const o = await layout(p);
    say('the page still fits a phone when the fonts fail to load', o.sideways <= 0 && o.overlaps.length === 0 && o.lost.length === 0 && o.screen <= 812, `first screen ${o.screen}px tall in a 812px window`);
    await c.close();
  }
} finally {
  await browser.close();
  await new Promise(r => server.close(r));
}
console.log(results.join('\n'));
const failed = results.filter(r => r.startsWith('FAIL')).length;
console.log(`${results.length - failed} pass, ${failed} fail`);
process.exitCode = failed ? 1 : 0;
