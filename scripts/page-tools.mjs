// Small helpers shared by the check scripts.

// Waits until the fonts are in and the page has had a moment to lay out and draw.
export async function settle(page, wait = 350) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(wait);
}

// How far down the page, in screens, the lines about the company are all the way out. Earth moves in over the first screen
// scrolled and the lines come out over the next, done at 1.8, where a page stopped part way down glides to. This is a little
// past it, where nothing moves on by itself.
export const OUT = 1.8, SHOWN = 1.85;

// Reads the picture's canvas as it is drawn right now: its size on the page, the size of its bitmap,
// how many pixels are lit, how many are the sun's colours (star), white (nodes: satellites, ice and bright stars) and
// Earth's sea and land (earth), where the sun and Earth sit across it, and a coarse 48 x 48 picture of how bright each
// part is, that two moments can be compared by. Brightness, not only coverage, so a change of colour counts.
// The sky fills the screen, so the 48 x 48 picture covers the square around Earth and its orbits, as the canvas did when
// it held only Earth's box, and sunRight is the share of the sun's colours to the right of Earth's disk.
export const sphere = page => page.evaluate(() => {
  const c = document.querySelector('canvas.dot-sphere');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const out = { box: [Math.round(r.width), Math.round(r.height)], bitmap: [c.width, c.height], lit: 0, star: 0, nodes: 0, earth: 0, starX: 0, earthX: 0, edgeStar: 0, sunRight: null, sig: [] };
  if (!c.width || !c.height) return out;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const b = document.getElementById('earth'), e = b && !b.hidden ? b.getBoundingClientRect() : null, k0 = c.width / r.width;
  const side = e ? Math.min(e.width * 1.6 * k0, c.width, c.height) : 0;
  const sx = e ? Math.max(0, Math.min(c.width - side, (e.left + e.width / 2 - r.left) * k0 - side / 2)) : 0, sy = e ? Math.max(0, Math.min(c.height - side, (e.top + e.height / 2 - r.top) * k0 - side / 2)) : 0;
  const sw = e ? side : c.width, sh = e ? side : c.height, rim = e ? (e.right - r.left) * k0 : 0;
  const N = 48, sum = new Float64Array(N * N), count = new Float64Array(N * N);
  let right = 0, sun = 0;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4, a = d[i + 3];
      const R = d[i], G = d[i + 1], B = d[i + 2];
      if (x >= sx && x < sx + sw && y >= sy && y < sy + sh) {
        const k = Math.min(N - 1, Math.floor(((y - sy) / sh) * N)) * N + Math.min(N - 1, Math.floor(((x - sx) / sw) * N));
        sum[k] += ((0.3 * R + 0.59 * G + 0.11 * B) * a) / 255; count[k]++;
      }
      if (a < 60) continue;
      out.lit++;
      if (R > 235 && G > 90 && B < 140 && R - B > 100) { sun++; if (x > rim) right++; } // the sun's own colours, solid, not the desert's
      if (R > 200 && G > 90 && B < 170 && R - B > 70) { out.star++; out.starX += x; if (x >= c.width - 3) out.edgeStar++; }
      else if (R > 180 && G > 180 && B > 180) out.nodes++;
      else if ((B > 150 && R < 120) || (G > 120 && R < 120 && B < 120)) { out.earth++; out.earthX += x; }
    }
  if (e) out.sunRight = sun ? right / sun : 0;
  out.starX = out.star ? out.starX / out.star / c.width : 0; // where across the picture, 0 left and 1 right
  out.earthX = out.earth ? out.earthX / out.earth / c.width : 0;
  out.sig = [...sum].map((s, k) => Math.round(s / Math.max(1, count[k])));
  return out;
});

// How many of the 48 x 48 blocks differ between two readings of the sphere.
export const changed = (a, b) => a.sig.reduce((n, v, i) => n + (Math.abs(v - b.sig[i]) > 6 ? 1 : 0), 0);

// The box Earth sits in on the home screen. The picture itself fills the screen behind the words, so the room the
// picture has is measured here, not by the canvas.
export const artBox = page => page.evaluate(() => { const r = document.querySelector('.art').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });

// Earth as drawn: its middle and radius in page pixels, from the mark the script keeps over it.
export const earthAt = page => page.evaluate(() => {
  const b = document.getElementById('earth');
  if (!b || b.hidden) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
});

// Bright stars of the part of the sky behind Earth, at their 2000 places from standard tables: right ascension and
// declination in degrees, and magnitude. Typed in here, not read from the catalog the site is built from, so the check
// below stands apart from it. The site moves stars to 2026, a third of a degree, which is inside the reach allowed.
export const BRIGHT = [
  ['Procyon', 114.825, 5.225, 0.34], ['Gomeisa', 111.788, 8.289, 2.89], ['Alphard', 141.897, -8.659, 1.98], ['Regulus', 152.093, 11.967, 1.35],
  ['Canopus', 95.988, -52.696, -0.74], ['Suhail', 136.999, -43.433, 2.21], ['Avior', 125.628, -59.509, 1.86], ['Markeb', 140.528, -55.011, 2.5],
  ['Alsephina', 131.176, -54.708, 1.96], ['Aspidiske', 139.273, -59.275, 2.21], ['Miaplacidus', 138.3, -69.717, 1.68], ['mu Vel', 161.692, -49.42, 2.69],
  ['tau Pup', 102.484, -50.615, 2.93], ['Phact', 84.912, -34.074, 2.65], ['Rigel', 78.634, -8.202, 0.13], ['Betelgeuse', 88.793, 7.407, 0.5],
  ['Bellatrix', 81.283, 6.35, 1.64], ['Mintaka', 83.002, -0.299, 2.23], ['Alnilam', 84.053, -1.202, 1.69], ['Alnitak', 85.19, -1.943, 1.77],
  ['Saiph', 86.939, -9.67, 2.09], ['Arneb', 83.183, -17.822, 2.58], ['Gienah', 183.952, -17.542, 2.59], ['Kraz', 188.597, -23.397, 2.65],
  ['Spica', 201.298, -11.161, 0.97], ['Pollux', 116.329, 28.026, 1.14],
];

// Where each bright star should be drawn, worked out here from the view at the top of the script (YAW, PITCH and SKY, read
// from its text) and from Earth's middle and radius, and whether a bright dot is drawn there. Stars behind Earth, the sun
// or the words, or off the screen, are not counted. A bright dot is one with enough pixels lit brighter than the faint stars.
// Since 4 Dec 2026 the canvas reaches a screen below the window, behind the contact section, where the sky is always drawn as
// seen moved in, the only way it is ever seen; so only the part of the canvas in the window is judged, as when the two were one.
export const skyCheck = (page, view) => page.evaluate(({ BRIGHT, view }) => {
  const c = document.querySelector('canvas.dot-sphere'), box = c.getBoundingClientRect(), k = c.width / box.width;
  const b = document.getElementById('earth').getBoundingClientRect(), cx = b.left + b.width / 2 - box.left, cy = b.top + b.height / 2 - box.top, r = b.width / 2;
  const V = [Math.sin(view.YAW) * Math.cos(view.PITCH), Math.sin(view.PITCH), Math.cos(view.YAW) * Math.cos(view.PITCH)], R = [Math.cos(view.YAW), 0, -Math.sin(view.YAW)];
  const U = [V[1] * R[2] - V[2] * R[1], V[2] * R[0] - V[0] * R[2], V[0] * R[1] - V[1] * R[0]], dot = (a, e) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const words = [...document.querySelectorAll('.copy, .about-a, .about-b, .foot, #contact > *')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => e.getBoundingClientRect()).filter(e => e.width);
  const reach = Math.max(10, r * 0.05), out = { checked: [], found: [], missing: [] };
  for (const [name, ra, de] of BRIGHT) {
    const a = (ra * Math.PI) / 180, e = (de * Math.PI) / 180, w = [-Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
    const f = -dot(w, V), x = cx + (2 * dot(w, R) / (1 + f)) * view.SKY * r, y = cy - (2 * dot(w, U) / (1 + f)) * view.SKY * r;
    if (x < reach || y < reach || x > box.width - reach || y > box.height - reach || Math.hypot(x - cx, y - cy) < r * 1.3) continue;
    if (x + box.left < reach || y + box.top < reach || x + box.left > innerWidth - reach || y + box.top > innerHeight - reach) continue; // off the window
    if (words.some(q => x + box.left > q.left - reach && x + box.left < q.right + reach && y + box.top > q.top - reach && y + box.top < q.bottom + reach)) continue;
    let bright = 0, sun = 0;
    for (let yy = Math.floor((y - reach) * k); yy <= (y + reach) * k; yy++)
      for (let xx = Math.floor((x - reach) * k); xx <= (x + reach) * k; xx++) {
        if (xx < 0 || yy < 0 || xx >= c.width || yy >= c.height || Math.hypot(xx / k - x, yy / k - y) > reach) continue;
        const i = (yy * c.width + xx) * 4, red = d[i], g = d[i + 1], bl = d[i + 2], lum = (0.3 * red + 0.59 * g + 0.11 * bl) * d[i + 3] / 255;
        if (red > 200 && g > 90 && bl < 140 && red - bl > 90) sun++;
        if (lum > 150) bright++;
      }
    if (sun > 20) continue; // behind the sun
    out.checked.push(name);
    // On a phone a cell is four pixels across and a bright star's dot only a few pixels, so two bright pixels is a star.
    // The faint stars never get this bright, so a dot this bright is one of the few hundred brightest stars.
    (bright >= 2 * k * k ? out.found : out.missing).push(name);
  }
  return out;
}, { BRIGHT, view });

// The boxes of the three parts of the screen, and whether any two of them overlap.
export const layout = page => page.evaluate(() => {
  const box = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, r: r.right + scrollX, b: r.bottom + scrollY }; };
  const parts = { copy: box('.copy'), art: box('.art'), foot: box('.foot') };
  const names = Object.keys(parts).filter(k => parts[k]);
  const overlaps = [];
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) {
      const a = parts[names[i]], b = parts[names[j]];
      if (a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5) overlaps.push(`${names[i]} and ${names[j]}`);
    }
  const doc = document.documentElement;
  // words that reach past the page, where nobody could scroll to them. Words not on show, like the lines about the
  // company before the picture is pressed, are not lost
  const lost = [...document.querySelectorAll('h1, .lede, .pill, .foot > *')].filter(e => e.checkVisibility()).filter(e => {
    const r = e.getBoundingClientRect();
    return r.width === 0 || r.left + scrollX < -0.5 || r.top + scrollY < -0.5 || r.right + scrollX > doc.scrollWidth + 0.5 || r.bottom + scrollY > doc.scrollHeight + 0.5;
  }).map(e => (e.textContent || '').trim().slice(0, 24));
  const h1 = document.querySelector('h1');
  return {
    parts, overlaps, lost,
    height: doc.scrollHeight, sideways: doc.scrollWidth - innerWidth, window: [innerWidth, innerHeight],
    // the first screen, which holds still while the page scrolls one screen more. It must fit the window
    screen: Math.round(document.querySelector('.screen').getBoundingClientRect().height),
    h1Lines: Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight)),
    h1Size: parseFloat(getComputedStyle(h1).fontSize),
  };
});

// The page's clock, driven by hand, so frames can be taken an exact time apart. Hand this to addInitScript
// before the page loads. The sphere's script takes its time from the stamp given to its animation callback.
export const CLOCK = () => {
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

// How the sphere moves, on a page whose clock is driven by hand: how alike its pictures are a tenth of a second
// apart and a second apart. 1 is identical. A picture that turns smoothly is 0.9 or more alike a tenth of a
// second on and clearly less alike a second on. One that sparkles is far less alike a tenth of a second on.
// Pictures are compared at a quarter of their size, which is about what an eye takes in at a glance. The square
// compared is the one around Earth and its orbits, as the picture's own box was before the sky filled the screen.
export const motion = (page, from = 4) => page.evaluate((from) => {
  const c = document.querySelector('canvas.dot-sphere');
  const grab = () => {
    const box = c.getBoundingClientRect(), k = c.width / box.width, b = document.getElementById('earth');
    const e = b && !b.hidden ? b.getBoundingClientRect() : null;
    const s = e ? Math.min(e.width * 1.6 * k, c.width, c.height) : Math.min(c.width, c.height);
    const mx = e ? (e.left + e.width / 2 - box.left) * k : c.width / 2, my = e ? (e.top + e.height / 2 - box.top) * k : c.height / 2;
    const o = document.createElement('canvas');
    o.width = o.height = 240;
    const g = o.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#121413'; g.fillRect(0, 0, 240, 240);
    g.drawImage(c, mx - s / 2, my - s / 2, s, s, 0, 0, 240, 240);
    const d = g.getImageData(0, 0, 240, 240).data, v = new Float32Array(240 * 240);
    for (let k = 0; k < v.length; k++) v[k] = 0.3 * d[k * 4] + 0.59 * d[k * 4 + 1] + 0.11 * d[k * 4 + 2];
    return v;
  };
  const alike = (a, b) => {
    let ma = 0, mb = 0; for (let k = 0; k < a.length; k++) { ma += a[k]; mb += b[k]; }
    ma /= a.length; mb /= b.length;
    let ab = 0, aa = 0, bb = 0; for (let k = 0; k < a.length; k++) { const x = a[k] - ma, y = b[k] - mb; ab += x * y; aa += x * x; bb += y * y; }
    return aa && bb ? ab / Math.sqrt(aa * bb) : 1;
  };
  // the share of the picture that visibly changes, a clear step in brightness and not a flicker of a dot's edge
  const share = (a, b) => { let n = 0; for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - b[k]) > 24) n++; return n / a.length; };
  const run = (dt, times, frames) => {
    let last = grab(), sum = 0, moved = 0;
    for (let i = 1; i < frames; i++) { window.__tick(dt, times); const now = grab(); sum += alike(last, now); moved += share(last, now); last = now; }
    return [sum / (frames - 1), moved / (frames - 1)];
  };
  window.__tick(100, Math.round(from * 10)); // some seconds in, four unless asked, so anything that builds up is there
  const [tenth] = run(100, 1, 8), [second, moved] = run(100, 10, 6);
  return { tenth, second, moved };
}, from);
