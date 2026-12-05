/* The script every page loads: Earth as a moving dot matrix, the real sky behind it, satellites to scale, a rocket from India
   and spacecraft drifting by. Pressing a spacecraft loads assets/game.js, the game, and pressing the sun brings it to the
   middle of the screen. See README.md. */
(() => {
  const SRC = (document.currentScript || {}).src;
  const c = document.querySelector('canvas.dot-sphere'), art = document.querySelector('.art'), stage = document.querySelector('.stage');
  if (!c || !c.getContext || !art || !stage) return;
  let ctx = c.getContext('2d');
  if (!ctx) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const globe = document.getElementById('earth'), about = document.getElementById('about'), box = c.parentNode;

  const CELLS = 30, LEVELS = 8;
  const PACE = 31, SHARE = 10, RUN = 16;
  const INK = 0, ORANGE = 1, SEA = 2, LAND = 3, DRY = 4, LIGHTS = 5, AIR = 6, PATH = 7, SUN = 8, WARM = 9, BLUE = 10, PALE = 11, GREY = 12, FAINT = 13, LINE = 14, RED = 15, GOLD = 16;
  const PALETTE = ['#e9ebe7', '#ff8a1f', '#2f6fd0', '#4a9a4b', '#cdac70', '#ffd27a', '#8cc4ff', '#7b827e', '#ffd480', '#ffcf9e', '#c6d8ff', '#ffe7bd', '#868c88', '#4b514e', '#273d56', '#e2483d', '#d9b45f'];

  // Earth's radius 1: x away from the sun, y north, z to 6h
  const YAW = 3.66, PITCH = 0.44;
  const DAY = 120, T = 20;
  const RN = 1.11, RR = 1.086; // orbit radii: 700 km and 550 km up
  const BETA = 40, INCL = 53, LEAD = -8; // second orbit: degrees to the sunlight and the equator
  const NEAR = 35, AIR_TOP = 1 + 100 / 6371; // power goes within this many degrees, clear of the air
  const GO = 0.3, ZOOM = 1.6, SIDE = 230, WING = 1;

  const rad = (d) => (d * Math.PI) / 180;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const nx = Math.sin(rad(BETA)), ny = Math.cos(rad(INCL));
  const NR = [nx, -ny, Math.sqrt(1 - nx * nx - ny * ny)];
  const L = unit(cross([1, 0, 0], NR)), M = cross([1, 0, 0], L), E = cross(NR, L);
  const VIEW = [Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)];
  const RIGHT = [Math.cos(YAW), 0, -Math.sin(YAW)], UP = cross(VIEW, RIGHT);
  const on = (r, a, b, th, o) => { const cs = Math.cos(th), sn = Math.sin(th); for (let i = 0; i < 3; i++) o[i] = r * (cs * a[i] + sn * b[i]); return o; };
  const power = (t, o) => on(RN, L, M, (2 * Math.PI * t) / T + rad(LEAD), o);
  const other = (t, o) => on(RR, L, E, (2 * Math.PI * t) / T, o);
  const shade = (p) => (p[0] <= 0 ? 0 : Math.min(1, Math.max(0, (1 - Math.hypot(p[1], p[2])) / 0.012 + 0.5))); // 1 in shadow
  const lowest = (a, b) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = Math.max(0, Math.min(1, -dot(a, d) / dot(d, d)));
    return Math.hypot(a[0] + s * d[0], a[1] + s * d[1], a[2] + s * d[2]);
  };
  // IN: when it goes dark. SENDS: when power goes
  let IN = 0;
  const SENDS = [];
  {
    const a = [0, 0, 0], b = [0, 0, 0], N = 3600, dark = [], send = [];
    for (let i = 0; i < N; i++) {
      const t = (i / N) * T;
      other(t, a); power(t, b);
      dark.push(shade(a) > 0.5);
      send.push((Math.acos(dot(a, b) / (RR * RN)) * 180) / Math.PI < NEAR && lowest(b, a) > AIR_TOP);
    }
    for (let i = 0; i < N; i++) if (dark[i] && !dark[(i + N - 1) % N]) IN = (i / N) * T;
    for (let i = 0; i < N; i++) send[i] = send[i] && (dark[i] || ((IN - (i / N) * T + T) % T) < 1);
    for (let i = 0; i < N; i++)
      if (send[i] && !send[(i + N - 1) % N]) {
        let j = i;
        while (send[j % N] && j < i + N) j++;
        SENDS.push([(i / N) * T, (j / N) * T]);
      }
  }
  const SHIFT = IN - 14, STILL = 4.9; // dark 14 s in, once the rocket is gone; the still shows the rocket climbing

  // A rocket from Sriharikota, India, an hour past dawn there: the first a second in, then once a day. It flies northeast,
  // on a bearing of 52 degrees, into a 400 km orbit of its own, tilted 40 degrees to the equator: below both satellites
  // and apart from their orbits, so it never runs along their lines. It goes up, leans over and gains speed as its fuel
  // burns off, then passes behind Earth where the second orbit is hidden. Earth starts turned to match. u: seconds after the launch
  const FIRST = 1, BURN = 4, LIFE = 12, RK = 1 + 400 / 6371, LAT = rad(13.72), TH = Math.PI + rad(15), COURSE = rad(52), SPIN = (2 * Math.PI) / DAY;
  const TURN0 = TH - rad(80.23) - SPIN * FIRST;
  const PAD = [Math.cos(LAT) * Math.sin(TH), Math.sin(LAT), Math.cos(LAT) * Math.cos(TH)];
  const EAST = unit(cross([0, 1, 0], PAD)), POLEWARD = cross(PAD, EAST);
  const HEAD = [0, 1, 2].map((i) => Math.cos(COURSE) * POLEWARD[i] + Math.sin(COURSE) * EAST[i]);
  const spin = (p, a) => { const c = Math.cos(a), s = Math.sin(a), x = p[0]; p[0] = x * c + p[2] * s; p[2] = p[2] * c - x * s; return p; }; // east with the ground
  // It leaves the pad moving east with the ground, is carried less as it speeds up, and from burnout its orbit holds still in space
  const rocket = (u, o) => {
    const g = Math.min(u / BURN, 1);
    on(1 + (RK - 1) * g * (2 - g), PAD, HEAD, ((2 * Math.PI) / T) * BURN * (g * g * g / 3 + Math.max(0, u / BURN - 1)), o);
    return spin(o, SPIN * BURN * (g - g * g / 2));
  };

  // Further out, to scale. A navigation plane 20,180 km up, tilted 55 degrees, whose four satellites go round twice a day of
  // the picture, as theirs go round twice a day. And the belt 35,786 km up over the equator, where a satellite goes round
  // once a day and so hangs over its own longitude. Both reach past a laptop's first screen. The belt shows behind the
  // contact section and on tall or very wide screens
  const RM = 1 + 20180 / 6371, RG = 1 + 35786 / 6371;
  const M0 = [Math.sin(rad(75)), 0, Math.cos(rad(75))], M1 = cross([-Math.sin(rad(55)) * M0[2], Math.cos(rad(55)), Math.sin(rad(55)) * M0[0]], M0);
  const G0 = [0, 0, 1], G1 = [1, 0, 0], SLOTS = [74, 83, 93.5, 55, 19.2, 0, -75, -137, 140.7, 110.5].map(rad);

  // Small drawings in dots, nose up: the craft that drift past, the space observatory, and the launcher the game flies when the
  // rocket is pressed. Those with an engine fly nose first, the rest turn slowly as they go
  const INKS = { W: [INK, 8], w: [INK, 5], g: [GREY, 7], k: [FAINT, 7], s: [SEA, 7], b: [BLUE, 5], d: [GOLD, 8], r: [RED, 8] };
  const SPR = {};
  for (const [name, rows, flame] of [
    ['booster', '..W../.wWw./.wWw./gwWwg/.wWw./.wWw./.wWw./.wWw./.wWw./.wWw./g.k.g', 1], // grid fins near the top, legs folded
    ['capsule', '..W../.WWW./WWWWW/.ggg./.ggg.'],
    ['shuttle', '..W../..W../.WWW./.WWW./.WWW./WWWWW/WWWWW/.kgk.', 1],
    ['sat', 'sss.d.sss/sssgdgsss/sss.d.sss'],
    ['station', 'ss.....ss/ssggWggss/ss..W..ss/....W....'],
    ['road', '..W...../.rWrrr../rrrrrrrr/.k...k..'],
    ['launcher', '..W../.WWW./.WWW./.WWW./wWWWw/wWWWw/wWWWw/wWWWw/wWWWw/wgWgw/g.k.g', 1],
    ['webb', '..ddd../.ddddd./..ddd../...g.../bbbbbbb/.bbbbb./..bbb..'],
  ]) {
    const r = rows.split('/'), w = r[0].length, h = r.length, col = new Uint8Array(w * h), lv = new Uint8Array(w * h);
    r.forEach((row, j) => [...row].forEach((ch, i) => { const v = INKS[ch]; if (v) { col[j * w + i] = v[0]; lv[j * w + i] = v[1]; } }));
    SPR[name] = { w, h, col, lv, flame };
  }
  const KINDS = ['booster', 'booster', 'booster', 'capsule', 'capsule', 'shuttle', 'shuttle', 'sat', 'sat', 'station', 'road', 'road'];
  // where the observatory may sit, in Earth's radii from its middle: away from the sun, in clear sky
  const SPOTS = [[-1.7, -1.25], [-1.75, 1.15], [-2.25, -0.15], [-1.25, 1.5], [-0.6, 1.62], [1.3, 1.5]];

  const MAP = c.dataset.map || '';
  const MAP_W = 180, MAP_H = 90, ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const world = new Uint8Array(MAP_W * MAP_H), lights = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0, k = 0; i < MAP.length; i++) {
    const v = ABC.indexOf(MAP[i]);
    for (let n = (v % 15) + 1; n > 0 && k < world.length; n--) world[k++] = (v / 15) | 0;
  }

  // Sky, from scripts/earth-stars.py
  const SPAN = 2.75, DOWN = 6, SKY = 2.52; // Earth's radii to a unit of sky
  const num = (s, k, n) => { let v = 0; while (n--) v = v * 62 + ABC.indexOf(s[k++]); return v; }, wide = (n, a = SPAN) => (n / 3843) * (SPAN + a) - a;
  const LIT = c.dataset.lights || '';
  for (let i = 0, k = -1; i < LIT.length; i += 2) lights[(k += num(LIT, i, 2))] = 1;
  const ST = c.dataset.stars || '', LI = c.dataset.lines || '', NS = (ST.length / 5) | 0;
  const su = new Float32Array(NS), sv = new Float32Array(NS), sl = new Uint8Array(NS), sc = new Uint8Array(NS), join = new Uint16Array(LI.length / 3);
  for (let i = 0, k = 0; i < NS; i++, k += 5) {
    const b = ABC.indexOf(ST[k + 4]), m = (b % 15) * 0.6 - 1.5;
    su[i] = wide(num(ST, k, 2)); sv[i] = wide(num(ST, k + 2, 2), DOWN);
    sl[i] = Math.max(1, Math.min(LEVELS, Math.round(1 + (4.2 - m) * 1.5)));
    sc[i] = m > 5.4 ? FAINT : m > 4.2 ? GREY : [BLUE, INK, PALE, WARM][(b / 15) | 0];
  }
  for (let k = 0; k < join.length; k++) join[k] = num(LI, k * 3, 3);

  let px = 0, cols = 0, rows = 0, vr, dpr = 1, ex, ey, er, zoom = -1, bare = 0, part = 0, home, near, sun;
  let ex0, ey0, er0, ex1, ey1, er1;
  let baseC, baseL, colour, level, shown, earthAt, cellLat, cellLon, cellLit, hush, dots, spare, kept, was = 0;
  let raf = 0, alive = !document.hidden, last = -1e9, stamp = 0, born = null, took = 0;
  let goal = 0, held = -1, froze = 0, inView = 1; // goal: 0 at home, 1 moved in
  // the craft drifting by, the observatory's place for each view, the sun's place and its move to the middle (0 to 1), the game
  let fleet = [], soon = 5, made = 0, seed = 11, then = 0, hot = null, webbAt = [null, null], sunC = [0, 0, 0];
  let sunOn = 0, sunGoal = 0, sunFrom = 0, panT = null, pA = null, pB = null, keptB = null, fadeA = 0, game = 0, paused = 0, ready = 0;
  const wb = { kind: 'webb', s: SPR.webb, a: 0, r: 3, on: 0, off: 0 }, rk = { kind: 'rocket', s: SPR.launcher, a: 0, r: 2, on: 0, off: 0 };
  const rnd = () => (made > 1 ? Math.random() : (seed = (seed * 16807) % 2147483647) / 2147483647); // the first two the same each visit
  const todo = Array.from({ length: PALETTE.length * (LEVELS + 1) }, () => []);
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function size() {
    const r = c.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    cols = 0;
    if (!w || !h) return;
    c.width = w; c.height = h;
    // at home, in the picture's box
    const a = art.getBoundingClientRect(), aw = (r.right - a.left) * dpr, ah = a.height * dpr;
    const R = Math.min(aw, ah) * 0.31;
    px = Math.max(2, Math.round(R / CELLS));
    er0 = R / px;
    if (er0 < 8) return;
    cols = Math.ceil(w / px); rows = Math.ceil(h / px); vr = Math.ceil((box.offsetHeight * dpr) / px);
    const at = (v) => (v * dpr) / px, ax = at(a.left - r.left);
    ex0 = ax + Math.max((aw / px) * 0.4, er0 * 1.45); ey0 = at(a.top - r.top) + ah / px / 2;
    // moved in: the screen's middle, or in place when narrow
    const s = stage.getBoundingClientRect();
    if (about && getComputedStyle(about).position === 'absolute') {
      ex1 = at(s.left - r.left + s.width / 2); ey1 = at(s.top - r.top + s.height / 2);
      er1 = Math.min(er0 * ZOOM, at(s.height) * 0.44, at(s.width / 2 - SIDE) / 1.15);
      stage.style.setProperty('--hole', ((er1 * 2.3 * px) / dpr).toFixed(1) + 'px');
    } else {
      ex1 = at(a.left - r.left + a.width / 2); ey1 = ey0; er1 = Math.min(er0 * ZOOM, at(Math.min(a.width, a.height)) / 2.2);
    }
    const all = cols * rows;
    baseC = new Uint8Array(all); baseL = new Uint8Array(all); colour = new Uint8Array(all); level = new Uint8Array(all); hush = new Uint8Array(all);
    shown = new Uint16Array(all); earthAt = new Uint8Array(all); cellLat = new Float32Array(all); cellLon = new Float32Array(all); cellLit = new Float32Array(all);
    zoom = -1; home = near = sun = pA = pB = null; spare = [];
    if (sunOn !== sunGoal) sunOn = sunGoal;
    // dots to stamp: circles are slow to draw
    dots = document.createElement('canvas'); dots.width = RUN * px; dots.height = todo.length * px;
    const g = dots.getContext('2d');
    for (let s = 1; s < todo.length; s++) { g.fillStyle = PALETTE[(s / (LEVELS + 1)) | 0]; g.beginPath(); g.arc(px / 2, s * px + px / 2, (px / 2) * Math.sqrt((s % (LEVELS + 1)) / LEVELS), 0, 7); g.fill(); }
    for (let w = px; w < RUN * px; w *= 2) g.drawImage(dots, 0, 0, w, dots.height, w, 0, w, dots.height);
  }

  function sky(dot, x0, y0, r) {
    const F = r * SKY, X = (i) => x0 + su[i] * F, Y = (i) => y0 - sv[i] * F;
    for (let k = 0; k < join.length; k += 2) {
      const x = X(join[k]), y = Y(join[k]), dx = X(join[k + 1]) - x, dy = Y(join[k + 1]) - y, len = Math.hypot(dx, dy);
      if (Math.max(x, x + dx) < 0 || Math.min(x, x + dx) > cols || Math.max(y, y + dy) < 0 || Math.min(y, y + dy) > rows) continue;
      for (let s = 1.5; s < len - 1.5; s += 1.2) dot(x + (dx * s) / len, y + (dy * s) / len, LINE, 2);
    }
    for (let i = 0; i < NS; i++) dot(X(i), Y(i), sc[i], sl[i]);
  }

  const sunAt = (x, r, z) => { const e0 = Math.min(cols - r * 0.35, x + r * 1.75); return e0 + (cols + r * 0.4 - e0) * z + r * 1.35; };
  // how far the view slides sideways, in dots, to bring the sun to the middle
  const shift = () => (cols / 2 - sunAt(ex0, er0, 0)) * sunOn;

  function layout(z) {
    zoom = z;
    er = er0 + (er1 - er0) * z; ex = ex0 + (ex1 - ex0) * z; ey = ey0 + (ey1 - ey0) * z;
    const sunR = er * 1.35, ox = shift() * (1 - z), sunX = sunAt(ex, er, z) + ox;
    ex += ox;
    baseC.fill(0); baseL.fill(0); earthAt.fill(0); hush.fill(0);
    // no stars round the words on show. The headline fades while the sun is moved to the middle
    const at = (v) => Math.floor((v * dpr) / px), marks = [];
    for (const e of document.querySelectorAll('.foot > *, .contact > *, ' + (z < 0.5 ? '.copy' : '.about-a, .about-b'))) {
      if (!e.offsetWidth || (sunOn && e.matches('.copy'))) continue;
      let x = 0, y = 0;
      for (let n = e; n && n !== box; n = n.offsetParent) { x += n.offsetLeft; y += n.id == 'contact' ? box.offsetHeight : n.offsetTop; }
      marks.push([Math.max(0, at(x) - 1), Math.max(0, at(y) - 1), Math.min(cols - 1, at(x + e.offsetWidth) + 1), Math.min(rows - 1, at(y + e.offsetHeight) + 1)]);
    }
    if (!bare) for (const [x0, y0, x1, y1] of marks) for (let gy = y0; gy <= y1; gy++) hush.fill(1, gy * cols + x0, gy * cols + x1 + 1);
    // below the first screen (lo), the view moved in
    const fill = (lo) => (x, y, col, lv) => {
      const gx = Math.floor(x), gy = Math.floor(y), k = gy * cols + gx;
      if (gx < 0 || gy < 0 || gx >= cols || gy >= rows || gy < vr == lo || hush[k] || (col !== LINE && baseC[k] !== LINE && lv <= baseL[k])) return;
      baseC[k] = col; baseL[k] = lv;
    };
    if (part < 2) sky(fill(0), ex, ey, er);
    if (!bare) sky(fill(1), ex1, ey1, er1);
    for (let gy = 0, k = 0; gy < vr; gy++)
      for (let gx = 0; gx < cols; gx++, k++) {
        const cx = gx + 0.5, cy = gy + 0.5;
        const ds = part === 1 ? 9e9 : Math.hypot(cx - sunX, cy - ey) - sunR, fade = clamp(Math.min(cy, vr - cy) / (vr * 0.12));
        if (ds < 0) { baseC[k] = ds > -er * 0.1 ? ORANGE : SUN; baseL[k] = Math.round(LEVELS * (ds > -er * 0.1 ? 1 : 0.8) * fade); }
        else if (ds < er * 0.35) { const g = Math.round(LEVELS * 0.5 * Math.pow(1 - ds / (er * 0.35), 1.6) * fade); if (g) { baseC[k] = ORANGE; baseL[k] = g; } }
        const sx = (cx - ex) / er, sy = (ey - cy) / er, d2 = part > 1 ? 9 : sx * sx + sy * sy;
        if (d2 < 1) {
          const sz = Math.sqrt(1 - d2), n = [0, 1, 2].map((i) => sx * RIGHT[i] + sy * UP[i] + sz * VIEW[i]);
          earthAt[k] = 1; cellLat[k] = Math.asin(n[1]); cellLon[k] = Math.atan2(n[0], n[2]); cellLit[k] = -n[0];
        } else if (d2 < 1.09) {
          const lit = -(sx * RIGHT[0] + sy * UP[0]) / Math.sqrt(d2);
          if (lit > 0) { baseC[k] = AIR; baseL[k] = Math.round(LEVELS * 0.55 * Math.sqrt(lit) * (1 - (Math.sqrt(d2) - 1) / 0.044)); }
        }
      }
    if (part < 2) {
      rings(ex, ey, er, 0);
      if (!bare) rings(ex1, ey1, er1, 1);
      if (!sunOn) perch(z, marks, sunX, sunR);
    }
    if (!bare) { sunC = [sunX, ey, sunR + er * 0.2]; place(ex, ey, er); }
  }
  const place = (x, y, e) => { // a mark over Earth for the checks
    if (!globe) return;
    const r = c.getBoundingClientRect(), s = stage.getBoundingClientRect(), half = (e * px) / dpr;
    Object.assign(globe.style, { left: r.left - s.left + (x * px) / dpr - half + 'px', top: r.top - s.top + (y * px) / dpr - half + 'px', width: 2 * half + 'px', height: 2 * half + 'px' });
  };
  // the far orbits, faint and dotted, on empty sky only, so they hide no star
  const rings = (x0, y0, r, lo) => {
    for (const [R, a, b] of [[RM, M0, M1], [RG, G0, G1]])
      for (let th = 0; th < 2 * Math.PI; th += 0.9 / (R * r)) {
        on(R, a, b, th, S);
        if (!seen(S)) continue;
        const gx = Math.floor(x0 + dot(S, RIGHT) * r), gy = Math.floor(y0 - dot(S, UP) * r), k = gy * cols + gx;
        if (gx < 0 || gy < 0 || gx >= cols || gy >= rows || (gy < vr) == lo || (gx + 2 * gy) % 3 || hush[k] || baseL[k] || earthAt[k]) continue;
        baseC[k] = FAINT; baseL[k] = 3;
      }
  };
  // The space observatory, drawn far out on the side away from the sun as a sign, not to scale: the first place on the list
  // that is on the screen and clear of Earth, the sun, the words and the bright stars
  function perch(z, marks, sunX, sunR) {
    const s = SPR.webb, hw = s.w / 2 + 1, hh = s.h / 2 + 1, F = er * SKY;
    webbAt[z ? 1 : 0] = null;
    for (const [u, v] of SPOTS) {
      const x = ex + u * er, y = ey - v * er;
      if (x - hw < 1 || y - hh < 1 || x + hw > cols - 1 || y + hh > vr - 1 || Math.hypot(u, v) * er < er * 1.12 + hw || Math.hypot(x - sunX, y - ey) < sunR * 1.3 + hw) continue;
      if (marks.some(([a, b, c2, d]) => x + hw > a && x - hw < c2 + 1 && y + hh > b && y - hh < d + 1)) continue;
      let clear = 1;
      for (let i = 0; i < NS && clear; i++) if (sl[i] > 2 && Math.abs(ex + su[i] * F - x) < hw + 1 && Math.abs(ey - sv[i] * F - y) < hh + 1) clear = 0;
      if (clear) return (webbAt[z ? 1 : 0] = [u, v]);
    }
  }

  const P = [0, 0, 0], Q = [0, 0, 0], S = [0, 0, 0], N2 = [0, 0, 0];
  const put = (gx, gy, col, lv) => {
    gx = Math.floor(gx); gy = Math.floor(gy);
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return;
    colour[gy * cols + gx] = col; level[gy * cols + gx] = lv;
  };
  const seen = (p) => dot(p, VIEW) > 0 || Math.hypot(dot(p, RIGHT), dot(p, UP)) > 1; // not behind Earth
  const toX = (p) => ex + dot(p, RIGHT) * er, toY = (p) => ey - dot(p, UP) * er;
  function satellite(p, wings, wingLevel, bodyLevel) {
    const x = toX(p), y = toY(p);
    for (let i = 1; i <= WING; i++) { put(x - i, y, wings, wingLevel); put(x + i, y, wings, wingLevel); }
    put(x, y, INK, bodyLevel);
  }
  // a bright star in the sky behind: what is drawn in the sky passes behind these, so they are always where the sky puts them
  const bright = (k) => baseL[k] > 2 && (baseC[k] === INK || (baseC[k] >= WARM && baseC[k] <= PALE));
  const dab = (gx, gy, col, lv) => {
    gx = Math.floor(gx); gy = Math.floor(gy);
    const k = gy * cols + gx;
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows || hush[k] || bright(k)) return;
    colour[k] = col; level[k] = lv;
  };
  const speck = (p) => { const x = toX(p), y = toY(p); dab(x - 1, y, BLUE, 4); dab(x + 1, y, BLUE, 4); dab(x, y, INK, 7); };
  // A small drawing turned to angle a (0 nose up, then clockwise) at (x, y), its edges partly lit so it glides between dots. It
  // is hidden by Earth, its air and the words. Returns how many dots it showed
  function sprite(s, x, y, a, f) {
    const ca = Math.cos(a), sa = Math.sin(a), R = Math.hypot(s.w, s.h) / 2 + 1, lit = (i, j) => (i < 0 || j < 0 || i >= s.w || j >= s.h ? 0 : s.lv[j * s.w + i]);
    let n = 0;
    for (let gy = Math.max(0, Math.floor(y - R)); gy <= Math.min(vr - 1, y + R); gy++)
      for (let gx = Math.max(0, Math.floor(x - R)); gx <= Math.min(cols - 1, x + R); gx++) {
        const k = gy * cols + gx;
        if (hush[k] || earthAt[k] || baseC[k] === AIR || bright(k)) continue;
        const dx = gx + 0.5 - x, dy = gy + 0.5 - y, u = dx * ca + dy * sa + s.w / 2 - 0.5, v = dy * ca - dx * sa + s.h / 2 - 0.5;
        if (u < -1 || v < -1 || u > s.w || v > s.h) continue;
        const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
        const w = [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv], l = [lit(i, j), lit(i + 1, j), lit(i, j + 1), lit(i + 1, j + 1)];
        const lv = Math.round((w[0] * l[0] + w[1] * l[1] + w[2] * l[2] + w[3] * l[3]) * f);
        if (lv < 1) continue;
        let m = -1, q = 0;
        for (let e = 0; e < 4; e++) if (l[e] && w[e] > m) { m = w[e]; q = e; }
        colour[k] = s.col[(j + (q >> 1)) * s.w + i + (q & 1)]; level[k] = Math.min(LEVELS, lv); n++;
      }
    return n;
  }

  // a flicker of flame behind a craft with an engine, hidden where the craft would be
  const fire = (x, y, a, h, t) => {
    const sa = Math.sin(a), ca = Math.cos(a);
    for (let i = 0; i < 3; i++) {
      const d = h / 2 + 0.5 + i, gx = Math.floor(x - sa * d), gy = Math.floor(y + ca * d), k = gy * cols + gx;
      if (gx < 0 || gy < 0 || gx >= cols || gy >= vr || hush[k] || earthAt[k] || baseC[k] === AIR || bright(k)) continue;
      colour[k] = i ? ORANGE : SUN; level[k] = Math.max(1, Math.round((7 - 2 * i) * (0.75 + 0.25 * Math.sin(t * 31 + i * 2))));
    }
  };
  // A new craft comes in from beyond an edge of the first screen and crosses it, weaving either side of its line. The first
  // starts near the top, a quarter of the way across, so it is there from the start. Paths are in Earth's radii about its middle
  function spawn() {
    const U0 = -ex / er, U1 = (cols - ex) / er, V0 = (ey - vr) / er, V1 = ey / er;
    let u = U0 + 0.25 * (U1 - U0), v = V1 - 0.12 * (V1 - V0), h = -0.12;
    if (made) {
      const side = (rnd() * 4) | 0, f = rnd();
      u = side === 0 ? U0 - 0.5 : side === 1 ? U1 + 0.5 : U0 + f * (U1 - U0);
      v = side === 2 ? V0 - 0.5 : side === 3 ? V1 + 0.5 : V0 + f * (V1 - V0);
      h = Math.atan2(V0 + (0.2 + 0.6 * rnd()) * (V1 - V0) - v, U0 + (0.2 + 0.6 * rnd()) * (U1 - U0) - u);
    }
    const kind = made ? KINDS[(rnd() * KINDS.length) | 0] : 'booster', s = SPR[kind];
    made++;
    fleet.push({ kind, s, u, v, h, sp: 0.14 + 0.08 * rnd(), A: 0.06 + 0.2 * rnd(), w: 0.25 + 0.3 * rnd(), ph: 6.3 * rnd(), turn: s.flame ? 0 : (rnd() - 0.5) * (kind === 'road' ? 1.2 : 0.6), tau: 0, k: 1, r: Math.max(s.w, s.h) / 2, inside: 0, on: 0, x: 0, y: 0, a: 0 });
  }
  // Moves the fleet on to time t. A craft under the pointer slows almost to a stop, so it is easy to press
  function fly(t) {
    const dt = calm.matches ? Math.max(0, t - then) : Math.min(1, Math.max(0, t - then)), U0 = -ex / er, U1 = (cols - ex) / er, V0 = (ey - vr) / er, V1 = ey / er;
    then = t;
    if (!made) spawn();
    fleet = fleet.filter((o) => {
      o.k += ((o === hot ? 0.12 : 1) - o.k) * Math.min(1, dt * 5);
      o.tau += dt * o.k;
      const cu = Math.cos(o.h), sn = Math.sin(o.h), q = Math.sin(o.w * o.tau + o.ph), p = Math.cos(o.w * o.tau + o.ph), m = o.r / er + 0.3;
      o.pu = o.u + cu * o.sp * o.tau - sn * o.A * q; o.pv = o.v + sn * o.sp * o.tau + cu * o.A * q;
      o.a = o.turn ? o.turn * o.tau + o.ph : Math.atan2(cu * o.sp - sn * o.A * o.w * p, sn * o.sp + cu * o.A * o.w * p);
      const inside = o.pu > U0 && o.pu < U1 && o.pv > V0 && o.pv < V1;
      o.inside ||= inside;
      const by = (n) => o.pu > U0 - n && o.pu < U1 + n && o.pv > V0 - n && o.pv < V1 + n; // within n radii of the screen
      return o.tau < 300 && by(3) && (inside || !o.inside || by(m));
    });
    if (fleet.length < 2 && t >= soon && !calm.matches) { spawn(); soon = t + 3 + 5 * rnd(); }
  }

  function paint(time, z) {
    const t = calm.matches ? STILL : (time - (born || 0)) / 1000;
    if (z !== zoom) layout(z);
    const turn = TURN0 + (2 * Math.PI * t) / DAY;
    for (let k = 0; k < colour.length; k++) {
      if (!earthAt[k]) { colour[k] = baseC[k]; level[k] = baseL[k]; continue; }
      let lon = cellLon[k] - turn;
      lon -= Math.floor((lon + Math.PI) / (2 * Math.PI)) * 2 * Math.PI;
      const j = Math.min(MAP_H - 1, Math.max(0, Math.floor(((Math.PI / 2 - cellLat[k]) / Math.PI) * MAP_H)));
      const at = j * MAP_W + Math.min(MAP_W - 1, Math.floor(((lon + Math.PI) / (2 * Math.PI)) * MAP_W)), m = world[at], lit = cellLit[k];
      if (lit > -0.06) { colour[k] = m === 0 ? SEA : m === 1 ? LAND : m === 2 ? DRY : INK; level[k] = Math.max(1, Math.round(LEVELS * (lit > 0.06 ? 0.3 + 0.7 * Math.sqrt(lit) : 0.12 + 1.5 * (lit + 0.06)))); }
      else if (lights[at]) { colour[k] = LIGHTS; level[k] = 2; }
      else { colour[k] = m === 0 ? SEA : m === 3 ? INK : LAND; level[k] = 1; }
    }
    if (part < 2) {
    // far behind: the craft drifting by and the observatory
    if (!bare) fly(t);
    for (const o of fleet) {
      const x = ex + o.pu * er, y = ey - o.pv * er, n = sprite(o.s, x, y, o.a, o === hot ? 1 : 0.85);
      if (o.s.flame && n) fire(x, y, o.a, o.s.h, t);
      if (!bare) Object.assign(o, { x, y, on: n > 2 });
    }
    const jv = webbAt[z ? 1 : 0];
    if (jv && !wb.off) { const x = ex + jv[0] * er, y = ey - jv[1] * er, n = sprite(SPR.webb, x, y, 0, 0.9); if (!bare) Object.assign(wb, { x, y, on: n > 4 }); }
    else if (!bare) wb.on = 0;
    // the far satellites: four in the navigation plane and the belt's, each over its own longitude
    for (let i = 0; i < 4; i++) if (seen(on(RM, M0, M1, (4 * Math.PI * t) / DAY + (i * Math.PI) / 2, S))) speck(S);
    for (const l of SLOTS) if (seen(on(RG, G0, G1, l + turn, S))) speck(S);
    // faint orbits, a gap round each satellite
    const ph = ((((t + SHIFT) % T) + T) % T);
    power(t + SHIFT, P); other(t + SHIFT, Q);
    const x1 = toX(P), y1 = toY(P), x2 = toX(Q), y2 = toY(Q);
    for (let s = 0; s < 2; s++)
      for (let a = 0; a < 2 * Math.PI; a += 0.9 / er) {
        on(s ? RR : RN, L, s ? E : M, a, S);
        if (!seen(S)) continue;
        const x = toX(S), y = toY(S);
        if ((Math.floor(x) + Math.floor(y)) % 2 || Math.hypot(x - x1, y - y1) < 3.5 || Math.hypot(x - x2, y - y2) < 3.5) continue;
        put(x, y, s ? PATH : ORANGE, 2);
      }
    // power reaches out, holds, lets go
    let front = 0, back = 1, lit = 0;
    for (const [a, b] of SENDS)
      for (const p of [ph, ph + T]) {
        if (p < a || p > b + GO) continue;
        front = clamp((p - a) / GO); back = clamp((p - b) / GO); lit = p > a + GO && p < b ? 1 : 0;
      }
    if (front > back) {
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      for (let s = back * len; s <= front * len; s += 0.5) {
        const f = s / len;
        for (let i = 0; i < 3; i++) S[i] = P[i] + f * (Q[i] - P[i]);
        if (!seen(S)) continue;
        put(x1 + f * (x2 - x1), y1 + f * (y2 - y1), ORANGE, ((s - t * 14) % 6 + 6) % 6 < 2 ? LEVELS : 5);
      }
    }
    // the rocket: the trail it leaves in the air, which turns with the ground as it fades, then the rocket itself, three dots
    // long along its way, with its flame behind it while it burns
    const u = (((t - FIRST) % DAY) + DAY) % DAY;
    if (!bare) rk.on = 0;
    if (u < LIFE) {
      for (let w = Math.max(0, u - 3); w < Math.min(u, BURN); w += 0.02)
        if (seen(spin(rocket(w, S), SPIN * (u - w)))) put(toX(S), toY(S), ORANGE, Math.ceil(LEVELS * (1 - (u - w) / 3)));
      const lv = Math.round(LEVELS * clamp((LIFE - u) / 2));
      if (lv && !rk.off && seen(rocket(u, S))) {
        const x = toX(S), y = toY(S);
        rocket(u + 0.15, N2);
        let dx = toX(N2) - x, dy = toY(N2) - y;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l;
        if (u < BURN) for (let i = 2; i < 5; i++) put(x - dx * i, y - dy * i, i > 2 ? ORANGE : SUN, Math.max(1, Math.round(LEVELS * (1 - i / 6) * (0.8 + 0.2 * Math.sin(t * 37 + i * 2)))));
        put(x - dx, y - dy, INK, Math.ceil(lv * 0.7)); put(x, y, INK, lv); put(x + dx, y + dy, INK, lv);
        if (!bare) Object.assign(rk, { x, y, a: Math.atan2(dx, -dy), on: 1 });
      }
    }
    if (seen(P)) satellite(P, ORANGE, 6, LEVELS);
    if (seen(Q)) {
      if (lit) satellite(Q, ORANGE, 7, LEVELS);
      else if (shade(Q) > 0.5) satellite(Q, PATH, 3, 4); // dark
      else satellite(Q, INK, 5, LEVELS);
    }
    }
    for (let k = 0, n = bare ? vr * cols : colour.length; k < n; k++) {
      const now = level[k] ? colour[k] * (LEVELS + 1) + level[k] : 0;
      if (now === shown[k]) continue;
      if (shown[k]) ctx.clearRect((k % cols) * px, ((k / cols) | 0) * px, px, px);
      if (now) todo[now].push(k);
      shown[k] = now;
    }
    for (let s = 1; s < todo.length; s++) {
      const list = todo[s];
      for (let i = 0, n; i < list.length; i += n) {
        const k = list[i];
        for (n = 1; n < RUN && list[i + n] === k + n && (k + n) % cols; n++);
        ctx.drawImage(dots, 0, s * px, n * px, px, (k % cols) * px, ((k / cols) | 0) * px, n * px, px);
      }
      list.length = 0;
    }
  }

  // A picture drawn aside: all, no sun (p 1), or only the sun (p 2), kept in its own slot n
  function aside(time, z, p, copy, n = p) { // copy: from the screen, drawing what differs
    const o = (spare[n] ||= Object.assign(document.createElement('canvas'), { width: c.width, height: vr * px })), keep = ctx;
    ctx = o.getContext('2d'); ctx.clearRect(0, 0, o.width, o.height);
    if (copy) ctx.drawImage(c, 0, 0); else shown.fill(0, 0, vr * cols);
    bare = 1; part = p; zoom = -1;
    paint(time, z);
    ctx = keep; bare = part = 0; zoom = -1;
    return o;
  }

  function draw(time) {
    const z = goal;
    if (pA && z) { // scrolled while the sun was on its way: it gets there at once, and the view moves in from there
      sunOn = sunGoal; pA = pB = null; born += time - froze; ctx.clearRect(0, 0, c.width, vr * px); shown.fill(0, 0, vr * cols); veil();
    }
    if (z > 0 && z < 1) { // on the way: pictures carried with the view
      if (!home && !near) { froze = time; if (was) far(1); else return (home = aside(time, 0, 1, 1)); }
      else if (!sun) sun = aside(froze, 0, 2);
      else if (!home) home = aside(froze, 0, 1);
      else if (!near) far();
      else if (z === held) return;
      held = z;
      // the view moved to the sun goes back as Earth comes in
      const drift = shift(), o = drift * (1 - z);
      const r = er0 + (er1 - er0) * z, x = ex0 + (ex1 - ex0) * z + o, y = ey0 + (ey1 - ey0) * z, w = home ? (near ? clamp((z - 0.85) / 0.15) : 0) : 1;
      place(x, y, r);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, c.width, vr * px); ctx.clip(); ctx.clearRect(0, 0, c.width, c.height);
      [[home, er0, ex0 + drift, ey0, 1 - w], [near, er1, ex1, ey1, w]].forEach(([p, s0, x0, y0, a], i) => {
        const f = r / s0;
        ctx.globalAlpha = a; ctx.globalCompositeOperation = i ? 'lighter' : 'source-over';
        if (a && p) ctx.drawImage(p, (x - x0 * f) * px, (y - y0 * f) * px, p.width * f, p.height * f);
      });
      const sx = sunAt(x - o, r, z) + o, f = r / er0;
      ctx.globalAlpha = 1;
      if (sun) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath(); ctx.arc(sx * px, y * px, r * 1.6 * px, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(sun, (sx - (sunAt(ex0, er0, 0) + drift) * f) * px, (y - ey0 * f) * px, sun.width * f, sun.height * f);
      }
      return ctx.restore();
    }
    if (home || near || sun) { // arrived
      ctx.clearRect(0, 0, c.width, vr * px);
      if (z && near) { ctx.drawImage(near, 0, 0); shown.set(kept); } else shown.fill(0, 0, vr * cols);
      home = near = sun = null; held = -1; born += time - froze;
      if (z) { sunOn = sunGoal = 0; veil(); }
    }
    if (sunOn !== sunGoal) return pan(time);
    paint(time, (was = z));
  }
  const far = (copy) => { near = aside(froze, 1, 0, copy); kept = shown.slice(); };

  // The sun comes to the middle of the screen, or goes back: the view as it is and as it will be, drawn aside once each and
  // slid across together, the picture held still on the way, as Earth's move in is
  const PAN = 1200;
  function pan(time) {
    if (calm.matches) { sunOn = sunGoal; veil(); ctx.clearRect(0, 0, c.width, vr * px); shown.fill(0, 0, vr * cols); zoom = -1; return paint(time, (was = 0)); }
    if (!pA) { froze = time; panT = null; sunFrom = sunOn; pA = aside(time, 0, 0, 1, 3); return; }
    if (!pB) { const s = sunOn; sunOn = sunGoal; pB = aside(froze, 0, 0, 0, 4); keptB = shown.slice(); sunOn = s; return; }
    if (panT === null) panT = time;
    const e = clamp((time - panT) / PAN), OX = cols / 2 - sunAt(ex0, er0, 0);
    sunOn = sunFrom + (sunGoal - sunFrom) * e * e * (3 - 2 * e);
    const o = OX * sunOn, b = (o - OX * sunGoal) * px;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, c.width, vr * px); ctx.clip(); ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(pA, (o - OX * sunFrom) * px, 0); ctx.clearRect(b, 0, c.width, vr * px); ctx.drawImage(pB, b, 0);
    ctx.restore();
    place(ex0 + o, ey0, er0); veil();
    if (e >= 1) { sunOn = sunGoal; shown.set(keptB); pA = pB = null; born += time - froze; zoom = -1; }
  }
  const veil = () => { stage.style.setProperty('--a', Math.max(fadeA, sunOn)); stage.classList.toggle('sunny', sunOn > 0.98); };
  const toSun = (to) => { if (to === sunGoal || goal || game || pA) return; sunGoal = to; redraw(); };

  function frame(time) {
    if (!cols) return;
    const still = calm.matches, moving = (goal > 0 && goal < 1) || sunOn !== sunGoal;
    if (alive && !still) raf = requestAnimationFrame(tick); // first, so an error cannot freeze it
    if (!still && !moving && time - last < Math.min(125, Math.max(PACE, took * SHARE))) return;
    last = stamp = time;
    const began = performance.now();
    draw(time);
    if (!moving) took += (performance.now() - began - took) * 0.1;
  }
  function tick(time) { // the only clock read
    if (born === null) born = time;
    frame(time);
  }

  const redraw = () => { cancelAnimationFrame(raf); last = -1e9; raf = requestAnimationFrame(tick); };
  const resize = () => { size(); cancelAnimationFrame(raf); last = -1e9; frame(stamp); };
  const reflow = () => { zoom = -1; redraw(); };
  const fit = new ResizeObserver(resize);
  fit.observe(c); fit.observe(art);
  const words = new ResizeObserver(reflow);
  for (const e of document.querySelectorAll('#about, .copy, .contact > *')) words.observe(e);
  (function sharper() {
    matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)').addEventListener('change', () => { sharper(); resize(); }, { once: true });
  })();
  c.addEventListener('contextrestored', resize);
  const wake = () => { // hidden, off screen or under the game: no drawing
    cancelAnimationFrame(raf);
    alive = inView && !document.hidden && !game;
    if (alive) raf = requestAnimationFrame(tick);
  };
  document.addEventListener('visibilitychange', wake);
  new IntersectionObserver((e) => { inView = e[e.length - 1].isIntersecting; wake(); }).observe(box);
  calm.addEventListener('change', () => { if (!calm.matches) born = null; redraw(); });
  if (globe) globe.hidden = false;

  // Scrolling moves the view in, then the lines out. Left part way, it glides on
  const OUT = 1.8, soft = { passive: true };
  let y0 = scrollY, t1 = 0, v = 0, way = 1, rest = 0, nudge = 0, glide = 0, aim = 0, touch = 0;
  const top = () => Math.max(0, box.offsetHeight - innerHeight);
  const wait = () => { clearTimeout(rest); rest = setTimeout(finish, 180); };
  const finish = () => {
    const to = top() + (way > 0 ? OUT : 0) * innerHeight, q = (scrollY - top()) / innerHeight;
    if (calm.matches || touch || glide || game || q <= 0 || q >= OUT - 0.005) return;
    let from, D, d, m, t0;
    const plan = (t, speed) => { from = aim = scrollY; t0 = t; D = to - from; d = 400 + (550 * Math.abs(D)) / innerHeight; m = 3 * clamp((speed * d) / D / 3); };
    plan(performance.now(), performance.now() - t1 < 60 ? v : 0);
    const step = (t) => {
      let u = clamp((t - t0) / d);
      if (Math.abs(scrollY - aim) > 2) {
        if ((scrollY - aim) * way < 0 || (to - scrollY) * way < 1) return (glide = 0);
        plan(t, (D / d) * (6 * u * (1 - u) + m * (1 - u) * (1 - 3 * u)));
        u = 0;
      }
      scrollTo(0, (aim = from + D * (u * u * (3 - 2 * u) + m * u * (1 - u) * (1 - u))));
      glide = u < 1 ? requestAnimationFrame(step) : 0;
    };
    glide = requestAnimationFrame(step);
  };
  const look = () => {
    const y = scrollY, now = performance.now(), q = (y - top()) / innerHeight, k = (a, b) => (calm.matches ? +(q > 0.02) : clamp((q - a) / (b - a))), s = k(0, 1), b = k(0.9, OUT), g = s * s * (3 - 2 * s);
    fadeA = k(0, 0.3); veil(); stage.style.setProperty('--b', b); stage.classList.toggle('open', b > 0);
    if (g !== goal) { goal = g; redraw(); }
    if (y !== y0) { v = (y - y0) / Math.max(1, now - t1); way = y > y0 ? 1 : -1; t1 = now; }
    y0 = y; wait();
  };
  addEventListener('scroll', look, soft);
  for (const e of ['wheel', 'keydown', 'pointerdown', 'touchstart', 'touchend', 'touchcancel'])
    addEventListener(e, (ev) => {
      if (e[0] === 't') touch = e[5] === 's';
      if (e !== 'wheel' || ev.deltaY * way < 0) { cancelAnimationFrame(glide); glide = 0; if (ev.deltaY) way = Math.sign(ev.deltaY); }
      if (e === 'wheel' || e === 'keydown') { clearTimeout(nudge); nudge = setTimeout(finish, 100); } else wait();
    }, soft);
  calm.addEventListener('change', look);
  look();

  // ---------- Pressing things in the picture ----------
  // What a point of the window lands on: a craft, the observatory, the rocket, or the sun. Nothing while the view is moving
  function pick(x, y, wide) {
    if (!cols || game || (goal > 0 && goal < 1) || sunOn !== sunGoal) return null;
    const r = c.getBoundingClientRect(), gx = ((x - r.left) * dpr) / px, gy = ((y - r.top) * dpr) / px;
    if (gx < 0 || gy < 0 || gx >= cols || gy >= vr) return null;
    let best = null, d0 = ((wide ? 22 : 12) * dpr) / px;
    for (const o of [...fleet, wb, rk]) if (o.on) { const d = Math.hypot(gx - o.x, gy - o.y) - o.r; if (d < d0) { d0 = d; best = o; } }
    return best || (Math.hypot(gx - sunC[0], gy - sunC[1]) < sunC[2] ? 'sun' : null);
  }
  // The game, loaded the first time it is asked for. The view zooms into what was pressed, which becomes the ship; the
  // observatory opens a deep field instead. The picture holds still under it and goes on where it was after
  function launch(o) {
    if (game || !cols || pA) return;
    game = 1; hot = null;
    document.documentElement.classList.remove('aim');
    const r = c.getBoundingClientRect(), d = {
      kind: o.kind, art: o.s, road: SPR.road, angle: o.a || 0, cell: px / dpr, calm: calm.matches,
      at: [r.left + (o.x * px) / dpr, r.top + (o.y * px) / dpr], palette: PALETTE, map: [world, lights, MAP_W, MAP_H],
      done: () => { game = wb.off = rk.off = 0; if (born !== null) born += performance.now() - paused; last = -1e9; zoom = -1; wake(); },
    };
    fleet = fleet.filter((f) => f !== o);
    o.off = 1;
    if (zoom >= 0 && !(goal > 0 && goal < 1)) paint(stamp, zoom); // the picture without it
    paused = performance.now(); wake();
    const go = () => document.dispatchEvent(new CustomEvent('asteroids', { detail: d }));
    if (ready) return go();
    const s = document.createElement('script');
    s.src = new URL('game.js', SRC || document.baseURI).href;
    s.addEventListener('load', () => { ready = 1; go(); });
    s.addEventListener('error', d.done);
    document.head.appendChild(s);
  }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const o = pick(e.clientX, e.clientY), over = !!o && !(e.target.closest && e.target.closest('a, button'));
    hot = over && o !== 'sun' ? o : null;
    document.documentElement.classList.toggle('aim', over);
  }, soft);
  addEventListener('pointerout', (e) => { if (!e.relatedTarget) { hot = null; document.documentElement.classList.remove('aim'); } }, soft);
  document.addEventListener('click', (e) => {
    if (game || e.button || (e.target.closest && e.target.closest('a, button, [role=dialog]'))) return;
    const o = pick(e.clientX, e.clientY, e.pointerType !== 'mouse');
    if (o === 'sun') toSun(sunGoal ? 0 : 1);
    else if (o) launch(o);
    else if (sunGoal) toSun(0);
  });
  // Esc takes the sun back. Up, up, down, down, left, right, left, right, B, A sends the roadster into the game
  let code = '';
  addEventListener('keydown', (e) => {
    if (game) return;
    if (e.key === 'Escape') toSun(0);
    code = (code + ({ ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', b: 'B', B: 'B', a: 'A', A: 'A' }[e.key] || '.')).slice(-10);
    if (code === 'UUDDLRLRBA') { code = ''; launch({ kind: 'road', s: SPR.road, x: cols / 2, y: vr / 2, a: 0 }); }
  });
  // From the keyboard: a button that shows when it has focus, and starts the game from the craft in view
  const play = document.querySelector('.play');
  if (play) {
    play.hidden = false;
    play.addEventListener('click', () => launch(fleet.find((o) => o.on) || { kind: 'booster', s: SPR.booster, x: cols / 2, y: vr / 2, a: 0 }));
  }
  // For the checks only: a page that set window.__test before loading can find what can be pressed
  if (window.__test) window.__test.launch = (kind) => launch({ kind, s: SPR[kind], x: cols / 2, y: vr / 2, a: 0 });
  if (window.__test) window.__test.sphere = () => {
    const r = c.getBoundingClientRect(), at = (o) => (o.on ? [r.left + (o.x * px) / dpr, r.top + (o.y * px) / dpr, o.kind] : null);
    return { crafts: fleet.map(at).filter(Boolean), webb: at(wb), rocket: at(rk), sun: [r.left + (sunC[0] * px) / dpr, r.top + (sunC[1] * px) / dpr, (sunC[2] * px) / dpr], pan: sunOn, game };
  };
})();
