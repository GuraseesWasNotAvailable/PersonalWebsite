// Loads the deployed site in a headless browser and reports what a visitor really gets.
// The other checks run against the files on the laptop. This one catches what only the host can cause,
// such as a script the host adds to pages on its own.
// Run after a deploy: npm run live            (checks https://gurasees.com)
//                     npm run live -- <url>   (checks a preview address)
// Screenshots go to a new folder under test-artifacts/. Nothing is deleted.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changed, layout, SHOWN, sphere } from './page-tools.mjs';

const BASE = (process.argv[2] || 'https://gurasees.com').replace(/\/$/, '');
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = join(ROOT, 'test-artifacts', 'live-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
mkdirSync(out, { recursive: true });

const results = [];
const say = (name, ok, detail = '') => results.push(`${ok ? 'pass' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--hide-scrollbars'] });
const OWN = BASE + '/assets/sphere-3.js'; // the one script the site is meant to have

try {
  // What the host sends with the page.
  const res = await fetch(BASE + '/', { headers: { 'Accept-Encoding': 'br, gzip' } }), head = res.headers, body = await res.text();
  // GitHub Pages cannot send headers of the site's own, so the page carries its policy in a meta tag
  const policy = head.get('content-security-policy') || (body.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1] || '';
  say('the page comes with its content policy, from the host or in the page', /script-src 'self'/.test(policy) && /default-src 'none'/.test(policy) && !/unsafe/.test(policy), policy ? '' : 'no policy sent');
  say('the page is compressed', /br|gzip/.test(head.get('content-encoding') || ''), head.get('content-encoding') || 'not compressed');
  const indexable = !/noindex/.test(head.get('x-robots-tag') || '');
  say(BASE.endsWith('gurasees.com') ? 'search engines may list the live site' : 'search engines are told to skip this preview', BASE.endsWith('gurasees.com') ? indexable : !indexable, head.get('x-robots-tag') || 'no robots header');

  for (const [w, h, dpr] of [[1440, 900, 1], [375, 812, 3], [3440, 1305, 1]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    const errors = [], hosts = new Set(), failed = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
    page.on('pageerror', e => errors.push(String(e).slice(0, 140)));
    page.on('requestfailed', r => failed.push(`${r.url().slice(0, 100)} ${r.failure()?.errorText || ''}`));
    page.on('response', r => { hosts.add(new URL(r.url()).host); if (r.status() >= 400) failed.push(`${r.status()} ${r.url().slice(0, 100)}`); });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => ({
      scripts: [...document.querySelectorAll('script:not([type="application/ld+json"])')].map(s => s.src || 'inline'),
      h1: document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(),
      font: getComputedStyle(document.querySelector('h1')).fontFamily.split(',')[0].replace(/"/g, ''),
      loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')),
      stars: (document.querySelector('canvas.dot-sphere').dataset.stars || '').length / 5,
    }));
    const fit = await layout(page);
    const a = await sphere(page);
    await page.waitForTimeout(700);
    const b = await sphere(page);
    const cookies = await ctx.cookies();
    await page.screenshot({ path: join(out, `${w}x${h}.png`) });
    const tag = `${w}x${h}`;
    say(`${tag}: the only script is the site's own, and the host added none`, info.scripts.length === 1 && info.scripts[0] === OWN, info.scripts.map(s => s.slice(0, 70)).join(', '));
    say(`${tag}: no console errors and no failed requests`, errors.length === 0 && failed.length === 0, [...errors, ...failed].slice(0, 2).join(' | '));
    say(`${tag}: every request stays on the site`, hosts.size === 1, [...hosts].join(', '));
    say(`${tag}: the first screen fits the window, with its fonts, and no cookies`, fit.screen <= h && fit.sideways <= 0 && fit.overlaps.length === 0 && info.h1 === 'Hi, I am Gurasees.' && info.font === 'Archivo' && info.loaded.includes('Doto') && cookies.length === 0,
      `${fit.screen}px tall in a ${h}px window, fonts ${[...new Set(info.loaded)].join(', ')}, ${cookies.length} cookies`);
    say(`${tag}: the picture is drawn and moving, with the stars`, a.star > 200 && a.earth > 200 && changed(a, b) >= 40 && info.stars >= 4000, `${a.earth} sea and land pixels, ${a.star} sun pixels, ${changed(a, b)} of 2304 blocks changed in 0.7 seconds, ${info.stars} stars`);
    // Scrolling down brings the lines about the company out, and the page ends with the contact section
    await page.evaluate(y => scrollTo(0, innerHeight * y), SHOWN);
    await page.waitForTimeout(500);
    const opened = await page.evaluate(() => document.querySelector('.about-a').checkVisibility({ visibilityProperty: true }) && !document.getElementById('intro').checkVisibility({ visibilityProperty: true }));
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    const end = await page.evaluate(() => { const r = document.getElementById('contact').getBoundingClientRect(); return { inView: r.top >= -1 && r.bottom <= innerHeight + 1, links: [...document.querySelectorAll('#contact a')].map(a => a.textContent.trim()) }; });
    // Its links are named for where they lead, X, LinkedIn and GitHub, since decision 15 (5 Dec 2026). starchoke.com had two
    say(`${tag}: scrolling shows the lines about the company, and the page ends with the contact section`, opened && end.inView && end.links.join() === 'X,LinkedIn,GitHub', `${opened ? 'lines shown' : 'lines NOT shown'}, contact ${end.inView ? 'in view' : 'not in view'} with ${end.links.join(', ') || 'no links'}`);
    await ctx.close();
  }

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text().slice(0, 140)); });
  const lost = await page.goto(BASE + '/no-such-page', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const li = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent, scripts: [...document.querySelectorAll('script')].map(s => s.src || 'inline') }));
  const art = await sphere(page);
  say('an unknown address gets the not-found page, with the picture and no errors', lost.status() === 404 && li.h1 === 'Page not found' && li.scripts.length === 1 && li.scripts[0] === OWN && art && art.star > 200 && art.earth > 200 && errors.length === 0, `status ${lost.status()}, ${li.scripts.length} script${errors.length ? ', ' + errors[0] : ''}`);
  await page.screenshot({ path: join(out, 'notfound.png') });
  await ctx.close();
} finally {
  await browser.close();
}

console.log(`Checked ${BASE}\nScreenshots: ${out}\n` + results.join('\n'));
const failedCount = results.filter(r => r.startsWith('FAIL')).length;
console.log(`${results.length - failedCount} pass, ${failedCount} fail`);
process.exitCode = failedCount ? 1 : 0;
