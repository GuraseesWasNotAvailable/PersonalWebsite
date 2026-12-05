/* The game in the picture, an Easter egg, so it has no name and the page never mentions it. Pressing a spacecraft on the
   page loads this script: the view zooms into the craft, which becomes the ship, with Earth's curve along the bottom to
   defend. Asteroids fall in waves, more and faster each time, and big ones split when shot. Clearing the fifth wave wins,
   and the game can go on for a higher score. Drawn in the page's own dot matrix. It stores nothing, so the best score lasts
   for the visit. Pressing the space observatory opens a deep field instead, dots of Webb's First Deep Field that sharpen
   into the photo itself, the one file this script loads, from this site. See README.md and docs/DECISIONS.md. */
(() => {
  // Where this script came from, so the photos beside it are found from any page
  const SRC = (document.currentScript || {}).src;
  // Every word the game shows. npm run check holds them to the house style
  const SAY = {
    how: 'Asteroids are falling on Earth. Shoot every one before it lands.',
    keys: 'Arrow keys to fly, space to fire.',
    touch: 'Drag to fly. It fires by itself.',
    start: 'Start',
    wave: 'Wave',
    last: 'Last wave',
    clear: 'Wave cleared',
    won: 'Earth is safe',
    hit: 'Earth was hit',
    lost: 'Out of ships',
    score: 'Score',
    best: 'Best',
    more: 'Keep going',
    again: 'Play again',
    leave: 'Back to the site',
    paused: 'Paused',
    resume: 'Go on',
    sound: 'Sound',
    deep: 'Deep field',
    credit: 'Webb’s First Deep Field, image by NASA and STScI',
  };

  const LEVELS = 8, RUN = 16, STEP = 1 / 120, WIN = 5;
  const INK = 0, ORANGE = 1, SEA = 2, LAND = 3, DRY = 4, AIR = 6, SUN = 8, WARM = 9, BLUE = 10, PALE = 11, GREY = 12, FAINT = 13, RED = 15, GOLD = 16;
  const EXTRA = ['#9a8e7f', '#5f5852']; // rock, and rock in shadow
  const SIZE = [0, 1, 1.7, 2.6], POINTS = [0, 100, 50, 20], DAMAGE = [0, 6, 12, 20];
  const BIG = [4, 5, 6, 7, 8]; // big rocks in each of the five waves. Each splits in two, twice: seven hits to clear one
  // The observatory's deep field is Webb's First Deep Field, from NASA's copy, in three widths (5 Dec 2026). The one that
  // fits the screen loads when the observatory is pressed. Its dots take the nearest of these colours
  const PHOTOS = [[1600, 'photos/deep-field-1600.avif'], [2400, 'photos/deep-field-2400.avif'], [3200, 'photos/deep-field-3200.avif']];
  const HUES = [INK, PALE, WARM, ORANGE, RED, GOLD, BLUE, AIR];
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const ease = (u) => u * u * (3 - 2 * u);
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  const coarse = matchMedia('(pointer: coarse)');

  let D = null, mode = 'game', state = 'shut', calm = false, art = null, road = null, back = null, sphere = null, origin = [0, 0];
  let PAL = [], ROCK = 17, DUSK = 18, world = null, mw = 180, mh = 90;
  let root, field, ctx, hud, waveEl, scoreEl, livesEl, shieldEl, card, banner, live, shut, sound, img, credit;
  let W = 0, H = 0, dpr = 1, g = 8, cell = 8, cols = 0, rows = 0, fx0 = 0, fx1 = 0, hE = 0, Rc = 0, ecx = 0, ecy = 0, unit = 2;
  let colour, level, shown, dots, todo = [], stars = [], ground = [], deep = null;
  // the deep field's photo: its stage, the image once ready, time in the stage, the dot sizes it sharpens through
  let look = '', pic = null, pt = 0, steps = [], sk = 0, ticket = 0;
  let raf = 0, last = 0, acc = 0, t0 = 0, clock = 0, shake = 0, rise = 0, fade = 1, flash = 0, flyer = null;
  let ship = null, shots = [], rocks = [], bits = [], drops = [], glows = [], bonus = null, bonusSeen = false;
  let wave = 0, phase = '', phaseT = 0, toSpawn = 0, spawnT = 0, endless = false, score = 0, best = 0, lives = 3, shield = 100;
  let nextLife = 5000, spread = 0, banT = 0, ending = 0, why = '', hudKey = '';
  const keys = new Set(), touch = { on: false, x: 0, y: 0, pen: false }, asleep = [];
  let muted = false, ac = null, master = null, noise = null, lastBoom = 0;

  // ---------- Sound, made as it plays ----------
  function audio() {
    if (muted) return null;
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      try { ac = new A(); } catch { return null; }
      master = ac.createGain(); master.gain.value = 0.16; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f0, f1, dur, type, vol, at = 0) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + at, o = a.createOscillator(), v = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v); v.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(dur, from, vol) {
    const a = audio();
    if (!a) return;
    if (!noise) { noise = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(60, t + dur);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(v); v.connect(master); s.start(t); s.stop(t + dur);
  }
  const SFX = {
    shot: () => tone(1500, 420, 0.07, 'square', 0.05),
    crack: (n) => { const now = performance.now(); if (now - lastBoom < 45) return; lastBoom = now; hiss(0.16 + n * 0.08, 3200 - n * 700, 0.35); },
    ground: () => { hiss(0.8, 900, 0.7); tone(110, 35, 0.6, 'sine', 0.5); },
    ship: () => { hiss(0.7, 1800, 0.6); tone(440, 55, 0.7, 'sawtooth', 0.12); },
    wave: () => { tone(523, 523, 0.1, 'square', 0.07); tone(784, 784, 0.16, 'square', 0.07, 0.12); },
    power: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.08, 'square', 0.06, i * 0.06)),
    life: () => [784, 1047, 1319].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.12, i * 0.08)),
    over: () => [392, 311, 247].forEach((f, i) => tone(f, f * 0.97, 0.3, 'triangle', 0.18, i * 0.24)),
    won: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.16, 'square', 0.06, i * 0.1)),
  };
  function mute(m) {
    muted = m;
    sound.setAttribute('aria-pressed', m ? 'false' : 'true');
    if (ac) { if (m) ac.suspend(); else if (state === 'play') ac.resume(); }
  }

  // ---------- The overlay ----------
  function build() {
    if (root) return;
    const make = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent.appendChild(e); return e; };
    root = make('div', 'game', document.body);
    root.hidden = true; root.tabIndex = -1;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    field = make('canvas', 'game-field', root); field.setAttribute('aria-hidden', 'true');
    ctx = field.getContext('2d');
    img = make('img', 'game-photo', root); img.alt = ''; img.decoding = 'async'; img.draggable = false;
    credit = make('p', 'game-credit', root); credit.textContent = SAY.credit; credit.hidden = true;
    hud = make('div', 'game-hud', root); hud.setAttribute('aria-hidden', 'true');
    waveEl = make('span', 'game-wave', hud); scoreEl = make('span', 'game-score', hud);
    shieldEl = make('span', 'game-shield', hud); make('b', '', shieldEl);
    livesEl = make('span', 'game-lives', hud);
    banner = make('p', 'game-banner', root); banner.setAttribute('aria-hidden', 'true');
    card = make('div', 'game-card', root);
    live = make('p', 'game-live', root); live.setAttribute('aria-live', 'polite');
    sound = make('button', 'game-sound', root); sound.type = 'button'; sound.setAttribute('aria-label', SAY.sound); sound.setAttribute('aria-pressed', 'true');
    shut = make('button', 'game-shut', root); shut.type = 'button'; shut.setAttribute('aria-label', SAY.leave);
    sound.addEventListener('click', () => mute(!muted));
    shut.addEventListener('click', leave);
    field.addEventListener('pointerdown', down);
    field.addEventListener('pointermove', (e) => { if (touch.on) aim(e); });
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) field.addEventListener(e, () => { touch.on = false; });
    root.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    root.addEventListener('contextmenu', (e) => { if (e.target === field) e.preventDefault(); });
  }
  const aim = (e) => { const r = field.getBoundingClientRect(); touch.x = (e.clientX - r.left) / g; touch.y = (e.clientY - r.top) / g - (touch.pen ? 8 : 0); };
  function down(e) {
    if (mode === 'deep') { if (state === 'deep') leave(); return; }
    if (state === 'ready') begin();
    if (state !== 'play') return;
    try { field.setPointerCapture(e.pointerId); } catch { /* a pointer the page no longer has */ }
    touch.on = true; touch.pen = e.pointerType !== 'mouse'; aim(e);
  }

  function show(title, lines = [], buttons = []) {
    card.replaceChildren();
    card.hidden = !title && !lines.length;
    if (card.hidden) return;
    if (title) { const h = document.createElement('h2'); h.textContent = title; card.appendChild(h); }
    for (const [text, big] of lines) { const p = document.createElement('p'); p.textContent = text; if (big) p.className = 'game-big'; card.appendChild(p); }
    const row = document.createElement('div');
    row.className = 'game-btns'; card.appendChild(row);
    buttons.forEach(([text, act], i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = i ? 'pill game-quiet' : 'pill'; b.textContent = text;
      b.addEventListener('click', act); row.appendChild(b);
    });
    const first = row.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  const say = (text) => { live.textContent = text; };
  const set = (s) => {
    state = s; root.dataset.state = s;
    hud.hidden = mode === 'deep' || s === 'ready' || s === 'intro' || s === 'outro';
    sound.hidden = mode === 'deep';
    // while playing, space fires and must not press these. Esc leaves and M mutes, from the keyboard
    sound.tabIndex = shut.tabIndex = s === 'play' ? -1 : 0;
  };

  // ---------- The grid of dots ----------
  const surface = (x) => ecy - Math.sqrt(Math.max(0, Rc * Rc - (x - ecx) * (x - ecx)));
  function size() {
    const was = cols ? [cols, rows, fx0, fx1] : null;
    W = innerWidth; H = innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    cell = Math.max(4, Math.round(clamp(Math.round(Math.min(W, H) / 90), 5, 10) * dpr)); g = cell / dpr;
    field.width = Math.round(W * dpr); field.height = Math.round(H * dpr);
    cols = Math.ceil(field.width / cell); rows = Math.ceil(field.height / cell);
    const n = cols * rows, span = Math.min(cols, Math.round(rows * 1.6));
    colour = new Uint8Array(n); level = new Uint8Array(n); shown = new Uint16Array(n);
    fx0 = Math.floor((cols - span) / 2); fx1 = fx0 + span;
    hE = Math.max(7, Math.round(rows * 0.12)); Rc = cols * 2.4 + rows; ecx = cols / 2; ecy = rows - hE + Rc;
    unit = clamp(span * 0.017, 1.4, 3.2);
    todo = Array.from({ length: PAL.length * (LEVELS + 1) }, () => []);
    dots = document.createElement('canvas'); dots.width = RUN * cell; dots.height = todo.length * cell;
    const d = dots.getContext('2d');
    for (let s = 1; s < todo.length; s++) {
      if (!(s % (LEVELS + 1))) continue;
      d.fillStyle = PAL[(s / (LEVELS + 1)) | 0]; d.beginPath();
      d.arc(cell / 2, s * cell + cell / 2, (cell / 2) * Math.sqrt((s % (LEVELS + 1)) / LEVELS), 0, 7); d.fill();
    }
    for (let w = cell; w < RUN * cell; w *= 2) d.drawImage(dots, 0, 0, w, dots.height, w, 0, w, dots.height);
    stars = [];
    for (let k = 0; k < n; k++) {
      const gx = k % cols, gy = (k / cols) | 0;
      if (gy < surface(gx + 0.5) - 3 && Math.random() < 0.012) stars.push(k, [FAINT, GREY, GREY, INK, BLUE, WARM][(Math.random() * 6) | 0], Math.random() < 0.1 ? 4 : 1 + ((Math.random() * 2) | 0));
    }
    // Earth's curve, seen from above India: north at the far edge, the ground turning east under the ship
    ground = [];
    for (let gx = 0; gx < cols; gx++) {
      const top = surface(gx + 0.5);
      for (let gy = Math.max(0, Math.floor(top)); gy < rows; gy++) {
        const q = clamp((gy + 0.5 - top) / hE);
        if (gy + 0.5 < top) continue;
        ground.push(gy * cols + gx, 36 - 30 * Math.pow(q, 0.6), (gx + 0.5 - ecx) * (60 / span) * (1 + 0.5 * (1 - q)), q);
      }
    }
    if (was && ship) { // keep the game where it was on the new grid
      const sx = (x) => fx0 + ((x - was[2]) * (fx1 - fx0)) / (was[3] - was[2]), sy = rows / was[1];
      for (const o of [ship, ...rocks, ...shots, ...bits, ...drops, ...glows]) { o.x = sx(o.x); if (o.y !== undefined) o.y *= sy; }
      for (const a of rocks) a.r = unit * SIZE[a.size];
    }
    if (mode === 'deep') {
      deep = pic ? photoDots() : look === 'none' ? deepField() : null;
      if (look === 'finer') { stage('photo'); pt = 1; img.style.opacity = credit.style.opacity = 1; credit.hidden = false; } // resized part way
    }
    ctx.clearRect(0, 0, field.width, field.height);
  }
  const put = (x, y, col, lv) => {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= cols || y >= rows || lv < 1) return;
    colour[y * cols + x] = col; level[y * cols + x] = Math.min(LEVELS, lv);
  };
  // a drawing of dots, turned (0 nose up) and scaled, its edges partly lit so it slides smoothly between dots
  function blit(s, x, y, a, sc, k0) {
    const ca = Math.cos(a), sa = Math.sin(a), R = (Math.hypot(s.w, s.h) * sc) / 2 + 1;
    const lvAt = (i, j) => (i < 0 || j < 0 || i >= s.w || j >= s.h ? 0 : s.lv[j * s.w + i]);
    for (let gy = Math.max(0, Math.floor(y - R)); gy <= Math.min(rows - 1, y + R); gy++)
      for (let gx = Math.max(0, Math.floor(x - R)); gx <= Math.min(cols - 1, x + R); gx++) {
        const dx = gx + 0.5 - x, dy = gy + 0.5 - y;
        const u = (dx * ca + dy * sa) / sc + s.w / 2 - 0.5, v = (-dx * sa + dy * ca) / sc + s.h / 2 - 0.5;
        if (u < -1 || v < -1 || u > s.w || v > s.h) continue;
        const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
        const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
        const l00 = lvAt(i, j), l10 = lvAt(i + 1, j), l01 = lvAt(i, j + 1), l11 = lvAt(i + 1, j + 1);
        const lv = Math.round((w00 * l00 + w10 * l10 + w01 * l01 + w11 * l11) * k0);
        if (lv < 1) continue;
        let bi = i, bj = j, bw = l00 ? w00 : -1;
        if (l10 && w10 > bw) { bi = i + 1; bj = j; bw = w10; }
        if (l01 && w01 > bw) { bi = i; bj = j + 1; bw = w01; }
        if (l11 && w11 > bw) { bi = i + 1; bj = j + 1; }
        const k = gy * cols + gx;
        colour[k] = s.col[bj * s.w + bi]; level[k] = Math.min(LEVELS, lv);
      }
  }
  // only the dots that changed are drawn again, each stamped from one set made up front
  function flush() {
    for (let k = 0; k < colour.length; k++) {
      const now = level[k] ? colour[k] * (LEVELS + 1) + level[k] : 0;
      if (now === shown[k]) continue;
      if (shown[k]) ctx.clearRect((k % cols) * cell, ((k / cols) | 0) * cell, cell, cell);
      if (now) todo[now].push(k);
      shown[k] = now;
    }
    for (let s = 1; s < todo.length; s++) {
      const list = todo[s];
      for (let i = 0, n; i < list.length; i += n) {
        const k = list[i];
        for (n = 1; n < RUN && list[i + n] === k + n && (k + n) % cols; n++);
        ctx.drawImage(dots, 0, s * cell, n * cell, cell, (k % cols) * cell, ((k / cols) | 0) * cell, n * cell, cell);
      }
      list.length = 0;
    }
  }

  // ---------- The game ----------
  function rock(size, x, y, vx, vy) {
    const f = [], pits = [];
    for (let i = 0, n = 9 + size * 2; i < n; i++) f.push(0.78 + Math.random() * 0.32);
    for (let i = 0; i < size; i++) if (Math.random() < 0.75) { const a = rnd(0, 7), d = rnd(0.1, 0.55); pits.push([Math.cos(a) * d, Math.sin(a) * d, rnd(0.16, 0.3)]); }
    return { size, x, y, vx, vy, r: unit * SIZE[size], f, pits, rot: rnd(0, 7), spin: rnd(-1.2, 1.2) / size, flash: 0 };
  }
  const reach = (a, ang) => {
    const n = a.f.length, u = (((((ang - a.rot) / (2 * Math.PI)) % 1) + 1) % 1) * n, i = Math.floor(u), w = u - i;
    return a.r * (a.f[i % n] * (1 - w) + a.f[(i + 1) % n] * w);
  };
  function respawn() {
    const x = (fx0 + fx1) / 2;
    ship = { x, y: surface(x) - art.h / 2 - 5, vx: 0, vy: 0, live: true, safe: 2.2, cool: 0.3, wait: 0 };
  }
  function reset() {
    score = 0; wave = 0; lives = 3; shield = 100; nextLife = 5000; endless = false; spread = 0; ending = 0; why = '';
    rocks = []; shots = []; bits = []; drops = []; glows = []; bonus = null; bonusSeen = false; banT = 0; flash = 0; shake = 0;
    phase = ''; toSpawn = 0; respawn();
  }
  function add(p) {
    score += p;
    if (score >= nextLife) { nextLife += 5000; if (lives < 5) { lives++; SFX.life(); } }
  }
  function headline(text) { banner.textContent = text; banT = 1.6; say(text); }
  function nextWave() {
    wave++; phase = 'in'; phaseT = 1.6; toSpawn = wave <= WIN ? BIG[wave - 1] : Math.min(30, BIG[WIN - 1] + 2 * (wave - WIN)); spawnT = 0;
    headline(wave === WIN && !endless ? SAY.last : `${SAY.wave} ${wave}`);
    SFX.wave();
  }
  function spawnRock() {
    const size = wave >= 3 && Math.random() < 0.3 ? 2 : 3, r = unit * SIZE[size];
    const x = rnd(fx0 + r + 2, fx1 - r - 2), to = rnd(fx0 + 4, fx1 - 4), fall = rows * Math.min(0.27, 0.07 + 0.015 * wave) * (size === 2 ? 1.15 : 1);
    rocks.push(rock(size, x, -r - 1, ((to - x) * fall * 0.8) / (rows + r), fall));
  }
  function waves(dt) {
    phaseT -= dt;
    if (ending) { ending -= dt; if (ending <= 0) over(); return; }
    if (phase === 'in') { if (phaseT <= 0) phase = 'fight'; return; }
    if (phase === 'fight') {
      spawnT -= dt;
      if (toSpawn > 0 && spawnT <= 0) { spawnRock(); toSpawn--; spawnT = Math.max(0.7, 2.8 - 0.28 * wave) * rnd(0.75, 1.25); }
      if (!toSpawn && !rocks.length) { phase = 'clear'; phaseT = 2.2; add(Math.round(shield) * 5); shield = Math.min(100, shield + 15); headline(SAY.clear); }
      return;
    }
    if (phase === 'clear' && phaseT <= 0) { if (wave >= WIN && !endless) win(); else nextWave(); }
  }
  function touches(a) {
    if (Math.abs(a.x - ship.x) > a.r * 1.2 + art.w / 2 + 1 || Math.abs(a.y - ship.y) > a.r * 1.2 + art.h / 2 + 1) return false;
    for (let j = 0; j < art.h; j++)
      for (let i = 0; i < art.w; i++) {
        if (!art.lv[j * art.w + i] || Math.abs(i + 0.5 - art.w / 2) > 1.5) continue; // only its middle three columns: wings and fins are spared, so every ship plays alike
        const dx = ship.x + i + 0.5 - art.w / 2 - a.x, dy = ship.y + j + 0.5 - art.h / 2 - a.y;
        if (Math.hypot(dx, dy) < reach(a, Math.atan2(dy, dx)) - 0.2) return true;
      }
    return false;
  }
  function burst(x, y, n, sp, cols_, life, vx = 0, vy = 0) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 7), v = rnd(0.3, 1) * sp, t = rnd(life * 0.5, life);
      bits.push({ x, y, vx: Math.cos(a) * v + vx, vy: Math.sin(a) * v + vy, life: t, max: t, col: cols_[i % cols_.length], lv: 8 });
    }
  }
  function crack(j, shot, whole) { // whole: it hit the ship and shatters, nothing left to fall
    const a = rocks[j];
    rocks.splice(j, 1);
    if (shot) add(Math.round(POINTS[a.size] * (1 + (wave - 1) * 0.25)));
    burst(a.x, a.y, 5 + a.size * 5, a.r * 3 + 4, [ROCK, ROCK, ORANGE, DUSK, SUN], 0.8, a.vx * 0.4, a.vy * 0.4);
    if (!calm) shake = Math.max(shake, 0.12 * a.size);
    SFX.crack(a.size);
    if (a.size > 1 && !whole) {
      const h = Math.atan2(a.vy, a.vx), sp = Math.hypot(a.vx, a.vy) * 1.15;
      for (const s of [-1, 1]) {
        const t = h + s * rnd(0.3, 0.55);
        rocks.push(rock(a.size - 1, a.x + s * a.r * 0.3, a.y, Math.cos(t) * sp, Math.max(Math.sin(t) * sp, sp * 0.45)));
      }
    }
    if (shot && Math.random() < [0, 0, 0.05, 0.1][a.size]) drops.push({ x: a.x, y: a.y, kind: Math.random() < 0.55 ? 'spread' : 'fix' });
  }
  function land(j) {
    const a = rocks[j], y = surface(a.x);
    rocks.splice(j, 1);
    shield = Math.max(0, shield - DAMAGE[a.size]);
    glows.push({ x: a.x, t: 3, r: a.r });
    burst(a.x, y - 1, 10 + a.size * 6, a.r * 4 + 6, [ORANGE, SUN, WARM, ROCK], 1, 0, -a.r * 3);
    flash = 0.18;
    if (!calm) shake = Math.max(shake, 0.35 * a.size);
    SFX.ground();
    if (shield <= 0 && !ending) { why = 'hit'; ending = 1.4; }
  }
  function crash() {
    ship.live = false; ship.wait = 1.4; lives--;
    for (let j = 0; j < art.h; j++)
      for (let i = 0; i < art.w; i++) {
        const q = j * art.w + i;
        if (!art.lv[q]) continue;
        const dx = i + 0.5 - art.w / 2, dy = j + 0.5 - art.h / 2, t = rnd(0.6, 1.3);
        bits.push({ x: ship.x + dx, y: ship.y + dy, vx: dx * rnd(4, 9) + rnd(-3, 3), vy: dy * rnd(4, 9) + rnd(-3, 3), life: t, max: t, col: art.col[q], lv: art.lv[q] });
      }
    burst(ship.x, ship.y, 18, 16, [ORANGE, SUN, INK], 0.7);
    if (!calm) shake = 1;
    SFX.ship();
    if (lives <= 0 && !ending) { why = 'lost'; ending = 1.4; }
  }
  function steer(dt) {
    if (!ship.live) { ship.wait -= dt; if (ship.wait <= 0 && lives > 0 && !ending) respawn(); return; }
    if (ship.safe > 0) ship.safe -= dt;
    const vmax = (fx1 - fx0) * 0.85, vup = rows * 0.6;
    let tx, ty;
    if (touch.on) { tx = clamp((touch.x - ship.x) * 9, -vmax, vmax); ty = clamp((touch.y - ship.y) * 9, -vup, vup); }
    else { tx = ((keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0)) * vmax; ty = ((keys.has('n') ? 1 : 0) - (keys.has('u') ? 1 : 0)) * vup; }
    const k = Math.min(1, dt * 12);
    ship.vx += (tx - ship.vx) * k; ship.vy += (ty - ship.vy) * k;
    ship.x = clamp(ship.x + ship.vx * dt, fx0 + art.w / 2, fx1 - art.w / 2);
    ship.y = clamp(ship.y + ship.vy * dt, rows * 0.42, surface(ship.x) - art.h / 2 - 1.5);
    ship.cool -= dt;
    if (spread > 0) spread -= dt;
    if ((keys.has('f') || touch.on) && ship.cool <= 0 && !ending) {
      const v = rows * 1.3, y = ship.y - art.h / 2;
      for (const s of spread > 0 ? [-0.2, 0, 0.2] : [0]) shots.push({ x: ship.x, y, vx: Math.sin(s) * v, vy: -Math.cos(s) * v });
      ship.cool = spread > 0 ? 0.17 : 0.13;
      SFX.shot();
    }
  }
  function update(dt) {
    clock += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 2.5);
    if (flash > 0) flash -= dt;
    if (banT > 0) banT -= dt;
    steer(dt);
    waves(dt);
    if (state !== 'play') return;
    for (const a of rocks) {
      a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.spin * dt;
      if (a.flash > 0) a.flash -= dt;
      if ((a.x < fx0 + a.r && a.vx < 0) || (a.x > fx1 - a.r && a.vx > 0)) a.vx = -a.vx;
    }
    for (let i = shots.length; i-- > 0;) {
      const s = shots[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.y < -3 || s.x < fx0 - 2 || s.x > fx1 + 2) { shots.splice(i, 1); continue; }
      if (bonus && Math.abs(s.x - bonus.x) < road.w / 2 + 1 && Math.abs(s.y - bonus.y) < road.h / 2 + 1) {
        shots.splice(i, 1);
        if (lives < 5) lives++;
        add(500); burst(bonus.x, bonus.y, 16, 10, [GOLD, INK, RED], 0.9); SFX.life(); bonus = null;
        continue;
      }
      for (let j = rocks.length; j-- > 0;) {
        const a = rocks[j], dx = s.x - a.x, dy = s.y - a.y;
        if (dx * dx + dy * dy > (a.r * 1.2 + 1) ** 2 || Math.hypot(dx, dy) > reach(a, Math.atan2(dy, dx)) + 0.6) continue;
        shots.splice(i, 1);
        crack(j, true);
        break;
      }
    }
    for (let j = rocks.length; j-- > 0;) {
      const a = rocks[j];
      if (a.y + a.r * 0.55 >= surface(a.x)) land(j);
      else if (ship.live && ship.safe <= 0 && touches(a)) { crash(); crack(j, false, true); }
    }
    for (let i = drops.length; i-- > 0;) {
      const p = drops[i];
      p.y += rows * 0.09 * dt;
      if (ship.live && Math.abs(p.x - ship.x) < art.w / 2 + 1.5 && Math.abs(p.y - ship.y) < art.h / 2 + 1.5) {
        drops.splice(i, 1);
        if (p.kind === 'spread') spread = 10; else shield = Math.min(100, shield + 25);
        SFX.power();
      } else if (p.y > surface(p.x)) drops.splice(i, 1);
    }
    // now and then the roadster drifts over the top. Hit it for one more ship
    if (!bonus && !bonusSeen && wave >= 2 && phase === 'fight' && Math.random() < dt * 0.03) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      bonusSeen = true;
      bonus = { x: dir > 0 ? fx0 - 4 : fx1 + 4, y: rows * rnd(0.1, 0.2), vx: (dir * (fx1 - fx0)) / 7, a: 0 };
    }
    if (bonus) { bonus.x += bonus.vx * dt; bonus.a += dt * 1.4; if (bonus.x < fx0 - 6 || bonus.x > fx1 + 6) bonus = null; }
    motes(dt);
  }
  function motes(dt) {
    for (let i = bits.length; i-- > 0;) {
      const b = bits[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - dt * 1.6; b.vy *= 1 - dt * 1.6; b.life -= dt;
      if (b.life <= 0) bits.splice(i, 1);
    }
    for (let i = glows.length; i-- > 0;) if ((glows[i].t -= dt) <= 0) glows.splice(i, 1);
  }

  // ---------- States ----------
  function begin() {
    reset(); set('play'); show(null); nextWave(); root.focus({ preventScroll: true });
  }
  function more() {
    endless = true; set('play'); show(null); nextWave(); root.focus({ preventScroll: true });
  }
  function over() {
    best = Math.max(best, score);
    set('over'); keys.clear(); touch.on = false;
    const title = why === 'hit' ? SAY.hit : SAY.lost;
    show(title, [[`${SAY.score} ${score}`, 1], [`${SAY.best} ${best}`]], [[SAY.again, begin], [SAY.leave, leave]]);
    say(`${title}. ${SAY.score} ${score}`);
    SFX.over();
  }
  function win() {
    best = Math.max(best, score);
    set('won'); keys.clear(); touch.on = false;
    show(SAY.won, [[`${SAY.score} ${score}`, 1], [`${SAY.best} ${best}`]], [[SAY.more, more], [SAY.again, begin], [SAY.leave, leave]]);
    say(`${SAY.won}. ${SAY.score} ${score}`);
    SFX.won();
  }
  function pause() {
    if (state !== 'play') return;
    set('paused'); keys.clear(); touch.on = false;
    show(SAY.paused, [[`${SAY.score} ${score}`, 1]], [[SAY.resume, resume], [SAY.leave, leave]]);
    if (ac) ac.suspend();
  }
  function resume() {
    if (state !== 'paused') return;
    set('play'); show(null); root.focus({ preventScroll: true });
    if (ac && !muted) ac.resume();
  }
  function ready() {
    set('ready');
    // No heading, since the game has no name: the card opens on how to play
    show('', [[SAY.how], [coarse.matches ? SAY.touch : SAY.keys]], [[SAY.start, begin], [SAY.leave, leave]]);
  }

  const MOVE = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'n', s: 'n', S: 'n', ' ': 'f', Spacebar: 'f' };
  function key(e) {
    if (state === 'shut') return;
    const k = e.key, onButton = e.target instanceof HTMLButtonElement;
    if (k === 'Escape') { e.preventDefault(); return leave(); }
    if (k === 'Tab') {
      const stops = [...root.querySelectorAll('button')].filter((b) => !b.hidden && b.tabIndex >= 0 && b.offsetParent);
      if (!stops.length) return e.preventDefault();
      const i = stops.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === stops.length - 1 || i < 0) { e.preventDefault(); stops[e.shiftKey ? stops.length - 1 : 0].focus(); }
      return;
    }
    if (k === 'PageUp' || k === 'PageDown' || k === 'Home' || k === 'End') return e.preventDefault(); // the page under it holds still
    if (mode === 'deep') { if (k === 'Enter' || k === ' ') { e.preventDefault(); leave(); } return; }
    if (k === 'p' || k === 'P') { e.preventDefault(); return state === 'play' ? pause() : resume(); }
    if (k === 'm' || k === 'M') return mute(!muted);
    if (MOVE[k]) {
      if (state === 'play') { e.preventDefault(); keys.add(MOVE[k]); return; }
      if (k === ' ' && onButton) return; // space presses the button in focus
      e.preventDefault();
      if (k === ' ' && state === 'ready') begin();
    }
    if (k === 'Enter' && state === 'ready' && !onButton) begin();
  }
  const keyUp = (e) => { if (MOVE[e.key]) { keys.delete(MOVE[e.key]); if (state === 'play') e.preventDefault(); } };
  const hidden = () => { if (document.hidden) pause(); };
  const blur = () => pause();
  const resized = () => { size(); hudKey = ''; };

  // ---------- Drawing a frame ----------
  function earth() {
    const off = Math.round(rise * (hE + 6)), turn = -clock * 0.9, lo = clamp(shield / 100), warn = shield < 35 && (clock * 4) % 2 < 1;
    for (let i = 0; i < ground.length; i += 4) {
      const k = ground[i] + off * cols;
      if (k >= colour.length) continue;
      const lon = 80 + ground[i + 2] + turn, j = clamp(Math.floor(((90 - ground[i + 1]) / 180) * mh), 0, mh - 1);
      const m = world[j * mw + Math.floor((((((lon + 180) % 360) + 360) % 360) / 360) * mw)], q = ground[i + 3];
      colour[k] = m === 0 ? SEA : m === 1 ? LAND : m === 2 ? DRY : INK;
      level[k] = Math.max(1, Math.round(LEVELS * (0.3 + 0.42 * Math.sin(Math.PI * Math.min(1, q * 1.3 + 0.12)))));
    }
    // the air over it is the shield, thinner as it is spent
    const air = flash > 0 ? INK : warn ? ORANGE : AIR;
    for (let gx = 0; gx < cols; gx++) {
      const top = Math.floor(surface(gx + 0.5)) + off;
      put(gx, top - 1, air, Math.round(6 * (0.3 + 0.7 * lo))); put(gx, top - 2, air, Math.round(3 * (0.3 + 0.7 * lo)));
    }
    for (const w of glows) {
      const y = surface(w.x) + off, R = w.r + 2;
      for (let gy = Math.floor(y - 2); gy <= y + R; gy++)
        for (let gx = Math.floor(w.x - R); gx <= w.x + R; gx++) {
          const d = Math.hypot(gx + 0.5 - w.x, (gy + 0.5 - y) * 1.6);
          if (d < R && gy + 0.5 >= surface(gx + 0.5) + off - 0.5) put(gx, gy, d < R * 0.4 ? SUN : ORANGE, Math.round(LEVELS * (w.t / 3) * (1 - d / R)));
        }
    }
  }
  function drawRock(a) {
    const R = a.r * 1.2 + 1, c = Math.cos(a.rot), s = Math.sin(a.rot);
    for (let gy = Math.max(0, Math.floor(a.y - R)); gy <= Math.min(rows - 1, a.y + R); gy++)
      for (let gx = Math.max(0, Math.floor(a.x - R)); gx <= Math.min(cols - 1, a.x + R); gx++) {
        const dx = gx + 0.5 - a.x, dy = gy + 0.5 - a.y, cov = clamp(reach(a, Math.atan2(dy, dx)) - Math.hypot(dx, dy) + 0.5);
        if (cov <= 0) continue;
        let lit = 0.62 + (0.38 * (dx * 0.6 - dy * 0.8)) / a.r, col = ROCK; // lit from the upper right
        for (const [px, py, pr] of a.pits) {
          const e = Math.hypot(dx / a.r - (c * px - s * py), dy / a.r - (s * px + c * py));
          if (e < pr) { lit *= 0.45 + 0.35 * (e / pr); col = DUSK; }
        }
        if (lit < 0.42) col = DUSK;
        const lv = Math.round(LEVELS * cov * clamp(lit, 0.25, 1));
        if (lv) { const k = gy * cols + gx; colour[k] = a.flash > 0 ? INK : col; level[k] = lv; }
      }
  }
  function render() {
    const own = mode === 'deep' && (look === 'finer' || look === 'photo'); // the photo's own dots, then the photo, took over
    colour.fill(0); level.fill(0);
    if (mode === 'deep') {
      if (deep && !own) for (let k = 0; k < colour.length; k++) if (deep[1][k]) { colour[k] = deep[0][k]; level[k] = Math.round(deep[1][k] * fade); }
    } else {
      for (let i = 0; i < stars.length; i += 3) { const lv = Math.round(stars[i + 2] * fade); if (lv) { colour[stars[i]] = stars[i + 1]; level[stars[i]] = lv; } }
      earth();
      const pulse = 5 + Math.round(3 * Math.abs(Math.sin(clock * 6)));
      for (const p of drops) { const col = p.kind === 'spread' ? ORANGE : AIR; put(p.x, p.y, INK, pulse); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(p.x + i, p.y + j, col, pulse - 1); }
      for (const a of rocks) drawRock(a);
      if (bonus) blit(road, bonus.x, bonus.y, bonus.a, 1, 1);
      for (const s of shots) { put(s.x, s.y, INK, 8); put(s.x - s.vx * 0.012, s.y - s.vy * 0.012, ORANGE, 5); }
      for (const b of bits) put(b.x, b.y, b.col, Math.ceil((b.lv * b.life) / b.max));
      if (ship && ship.live && state !== 'intro' && !(ship.safe > 0 && (clock * 10) % 2 < 1)) {
        if (art.flame) { const f = 3 + ((clock * 30) % 3 | 0); put(ship.x, ship.y + art.h / 2 + 0.5, ORANGE, f + 3); put(ship.x, ship.y + art.h / 2 + 1.5, SUN, f); }
        blit(art, ship.x, ship.y, 0, 1, 1);
      }
    }
    if (flyer) blit(flyer.s, flyer.x, flyer.y, flyer.a, flyer.k, flyer.l);
    if (!own) flush();
    field.style.transform = shake > 0.01 ? `translate(${(Math.random() - 0.5) * shake * 10}px, ${(Math.random() - 0.5) * shake * 10}px)` : '';
    banner.style.opacity = banT > 0 ? clamp(Math.min(banT / 0.4, (1.6 - banT) / 0.2)) : 0;
    const now = `${wave}|${score}|${lives}|${Math.round(shield)}|${spread > 0}`;
    if (now !== hudKey && mode === 'game') {
      hudKey = now;
      waveEl.textContent = wave ? `${SAY.wave} ${wave}` : '';
      scoreEl.textContent = score;
      shieldEl.style.setProperty('--s', Math.round(shield) + '%');
      shieldEl.classList.toggle('low', shield < 35);
      while (livesEl.children.length < Math.max(0, lives)) livesEl.appendChild(document.createElement('i'));
      while (livesEl.children.length > Math.max(0, lives)) livesEl.lastChild.remove();
      Object.assign(root.dataset, { wave, score, lives, shield: Math.round(shield) });
    }
  }

  // ---------- The zoom in and out ----------
  function tween(now) {
    const intro = state === 'intro', u = clamp((now - t0) / (intro ? 1100 : 650));
    if (intro) {
      const a = clamp(u / 0.55), big = clamp((rows * 0.5) / D.art.h, 2, 9), from = [D.at[0] / g, D.at[1] / g], mid = [cols / 2, rows / 2];
      if (sphere) sphere.style.transform = u < 0.62 ? `scale(${1 + 7 * a * a * a})` : '';
      root.style.backgroundColor = `rgba(18, 20, 19, ${clamp((u - 0.1) / 0.4)})`;
      fade = clamp((u - 0.5) / 0.4);
      rise = mode === 'deep' ? 0 : 1 - ease(clamp((u - 0.45) / 0.55));
      if (u < 0.5) { const e = ease(u / 0.5); flyer = { s: D.art, x: from[0] + (mid[0] - from[0]) * e, y: from[1] + (mid[1] - from[1]) * e, a: D.angle * (1 - e), k: D.cell / g + (big - D.cell / g) * e, l: 1 }; }
      else {
        const e = ease((u - 0.5) / 0.5);
        if (mode === 'deep') flyer = { s: D.art, x: mid[0], y: mid[1], a: 0, k: big * (1 - 0.85 * e), l: 1 - e };
        else flyer = { s: D.art, x: mid[0] + (ship.x - mid[0]) * e, y: mid[1] + (ship.y - mid[1]) * e, a: 0, k: big + (1 - big) * e, l: 1 };
      }
      if (u >= 1) arrive();
    } else {
      const e = ease(u);
      root.style.opacity = 1 - e;
      if (sphere) sphere.style.transform = `scale(${1 + 7 * Math.pow(1 - e, 3)})`;
      if (u >= 1) finish();
    }
  }
  function arrive() {
    flyer = null; fade = 1; rise = 0;
    root.style.backgroundColor = '';
    if (sphere) sphere.style.transform = '';
    if (mode === 'deep') { set('deep'); show(null); headline(SAY.deep); root.focus({ preventScroll: true }); }
    else ready();
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (state === 'intro' || state === 'outro') tween(now);
    else if (state === 'play') {
      acc += dt;
      while (acc >= STEP && state === 'play') { update(STEP); acc -= STEP; }
    } else if (state !== 'paused') {
      clock += dt; motes(dt); if (banT > 0) banT -= dt; if (shake > 0) shake = Math.max(0, shake - dt * 2.5);
      if (mode === 'deep') sharpen(dt);
    }
    if (state !== 'shut') render();
  }

  function open(d) {
    if (state !== 'shut' || !d) return;
    D = d; calm = !!d.calm; mode = d.kind === 'webb' ? 'deep' : 'game';
    PAL = d.palette.concat(EXTRA); ROCK = d.palette.length; DUSK = ROCK + 1;
    [world, , mw, mh] = d.map;
    art = d.art; road = d.road;
    build();
    root.hidden = false; root.style.opacity = '1';
    root.setAttribute('aria-label', mode === 'deep' ? SAY.deep : SAY.how);
    cols = 0; ship = null; deep = null; pic = null; stage(mode === 'deep' ? 'wait' : '');
    img.style.opacity = credit.style.opacity = 0; credit.hidden = true;
    size(); reset(); hudKey = ''; show(null); banner.textContent = ''; say('');
    if (mode === 'deep') photo();
    back = document.activeElement;
    for (const e of document.body.children) if (e !== root && !e.inert) { e.inert = true; asleep.push(e); }
    sphere = document.querySelector('canvas.dot-sphere');
    if (sphere) { const r = sphere.getBoundingClientRect(); origin = [d.at[0] - r.left, d.at[1] - r.top]; sphere.style.transformOrigin = `${origin[0]}px ${origin[1]}px`; }
    document.addEventListener('keydown', key, true); document.addEventListener('keyup', keyUp, true);
    document.addEventListener('visibilitychange', hidden); addEventListener('blur', blur); addEventListener('resize', resized);
    last = t0 = performance.now(); acc = 0; clock = 0;
    if (calm) arrive();
    else { set('intro'); root.style.backgroundColor = 'rgba(18, 20, 19, 0)'; fade = 0; rise = 1; }
    root.focus({ preventScroll: true });
    if (state === 'intro') render();
    raf = requestAnimationFrame(loop);
  }
  function leave() {
    if (state === 'shut' || state === 'outro') return;
    keys.clear(); touch.on = false; show(null); banner.textContent = ''; flyer = null;
    if (ac) ac.suspend();
    if (calm) return finish();
    set('outro'); t0 = performance.now();
  }
  function finish() {
    cancelAnimationFrame(raf);
    set('shut');
    ticket++; pic = null; stage(''); credit.hidden = true; // a photo still on its way is no longer wanted
    root.hidden = true; root.style.opacity = ''; root.style.backgroundColor = ''; field.style.transform = '';
    if (sphere) { sphere.style.transform = ''; sphere.style.transformOrigin = ''; }
    for (const e of asleep.splice(0)) e.inert = false;
    document.removeEventListener('keydown', key, true); document.removeEventListener('keyup', keyUp, true);
    document.removeEventListener('visibilitychange', hidden); removeEventListener('blur', blur); removeEventListener('resize', resized);
    if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
    const done = D && D.done;
    D = null;
    if (done) done();
  }

  // ---------- The deep field, for the observatory ----------
  // Galaxies of every size and tilt, the faint small ones reddest, a cluster bending the light behind it into arcs, and a few
  // nearby stars with the observatory's six long spikes and two short ones
  function deepField() {
    const n = cols * rows, C = new Uint8Array(n), Lv = new Uint8Array(n);
    let seed = 7712;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dab = (x, y, col, lv) => {
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= cols || y >= rows || lv < 1) return;
      const k = y * cols + x;
      if (lv > Lv[k]) { Lv[k] = Math.min(LEVELS, lv); C[k] = col; }
    };
    const galaxy = (x, y, s, q, ang, spiral, col, b) => {
      const R = Math.ceil(s * 3), ca = Math.cos(ang), sa = Math.sin(ang);
      for (let gy = Math.floor(y - R); gy <= y + R; gy++)
        for (let gx = Math.floor(x - R); gx <= x + R; gx++) {
          const dx = gx + 0.5 - x, dy = gy + 0.5 - y, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / q, d = Math.hypot(u, v);
          let lum = Math.exp(-d / (s * 0.5)) * b;
          if (spiral) lum = lum * (0.5 + 0.5 * Math.cos(2 * Math.atan2(v, u) - 3 * Math.log(d + 0.6))) + Math.exp(-d / (s * 0.15)) * 0.7;
          dab(gx, gy, lum > 0.75 ? (col === RED ? ORANGE : PALE) : col, Math.round(lum * LEVELS * 1.3));
        }
    };
    for (let i = 0, m = Math.round(n / 70); i < m; i++) {
      const s = 0.45 + Math.pow(r(), 2.6) * 5;
      galaxy(r() * cols, r() * rows, s, 0.25 + r() * 0.75, r() * Math.PI, s > 2 && r() < 0.45,
        s < 1.1 ? [RED, ORANGE, WARM, ORANGE][(r() * 4) | 0] : [WARM, PALE, INK, BLUE, ORANGE][(r() * 5) | 0], 0.45 + r() * 0.55);
    }
    const cx = cols * (0.3 + r() * 0.4), cy = rows * (0.3 + r() * 0.4);
    for (let i = 0; i < 6; i++) galaxy(cx + (r() - 0.5) * 10, cy + (r() - 0.5) * 8, 1.4 + r() * 1.6, 0.6 + r() * 0.4, r() * 3, false, WARM, 0.9);
    for (let i = 0; i < 4; i++) {
      const rr = 9 + r() * 7, a0 = r() * 6.3, span = 0.5 + r() * 0.6;
      for (let a = a0; a < a0 + span; a += 0.4 / rr) dab(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, i % 2 ? WARM : ORANGE, 3 + ((r() * 3) | 0));
    }
    for (let i = 0, m = n > 20000 ? 7 : 4; i < m; i++) {
      const x = r() * cols, y = r() * rows, L = 4 + r() * 9, col = r() < 0.5 ? INK : PALE;
      dab(x, y, col, 8);
      for (let k = 0; k < 8; k++) {
        const a = k < 6 ? (k * Math.PI) / 3 + Math.PI / 2 : k === 6 ? 0 : Math.PI, len = k < 6 ? L : L * 0.45;
        for (let s = 1; s < len; s++) dab(x + Math.cos(a) * s, y - Math.sin(a) * s, col, Math.round(7 * (1 - s / len)));
      }
    }
    return [C, Lv];
  }

  // ---------- The photo, for the observatory ----------
  // Webb's First Deep Field. It shows first as the page's own dots, then the dots halve in size a step at a time in the
  // photo's own colours, then the photo comes up over them. With less motion it shows at once. If it cannot be shown, the
  // drawn deep field above stays, with no credit
  const stage = (s) => { look = s; pt = 0; if (root) root.dataset.photo = s; };
  function photo() {
    // it covers the screen and is 0.98 as wide as it is tall, so this many device pixels across are seen
    const need = Math.max(W, H * 0.98) * dpr, mine = ++ticket;
    const url = new URL('../' + (PHOTOS.find(([w]) => w * 1.1 >= need) || PHOTOS[PHOTOS.length - 1])[1], SRC || document.baseURI).href;
    if (img.src !== url) img.src = url;
    img.decode().then(() => mine === ticket && got(), () => mine === ticket && missed());
  }
  function got() {
    pic = img; deep = photoDots();
    if (calm) { stage('photo'); img.style.opacity = credit.style.opacity = 1; credit.hidden = false; return; }
    stage('dots');
    if (state === 'deep') fade = 0; // it came after the zoom, so its dots fade in
  }
  function missed() {
    stage('none'); deep = deepField();
    if (state === 'deep' && !calm) fade = 0;
  }
  function sharpen(dt) {
    if (fade < 1) fade = Math.min(1, fade + dt / 0.3);
    if (look === 'dots' && fade === 1 && (pt += dt) >= 0.4) {
      steps = [];
      for (let c = cell >> 1; c >= 2; c >>= 1) steps.push(c);
      stage('finer'); sk = 0; finer(steps[0]);
    } else if (look === 'finer' && (pt += dt) >= 0.2) {
      if (++sk < steps.length) { finer(steps[sk]); pt = 0; } else { stage('photo'); credit.hidden = false; }
    } else if (look === 'photo' && !calm) img.style.opacity = credit.style.opacity = clamp((pt += dt) / 0.45);
  }
  // The photo where it covers the screen, at one pixel for every c device pixels, each the photo's mean colour there
  function shrink(c) {
    const t = document.createElement('canvas');
    t.width = Math.ceil(field.width / c); t.height = Math.ceil(field.height / c);
    const x = t.getContext('2d'), iw = pic.naturalWidth, ih = pic.naturalHeight, s = Math.max(field.width / iw, field.height / ih) / c;
    x.imageSmoothingQuality = 'high';
    x.drawImage(pic, (field.width / c - iw * s) / 2, (field.height / c - ih * s) / 2, iw * s, ih * s);
    return t;
  }
  // The photo in the page's own dots: each as bright as the photo there, in the colour nearest the photo's
  function photoDots() {
    const n = cols * rows, C = new Uint8Array(n), Lv = new Uint8Array(n), px = shrink(cell).getContext('2d').getImageData(0, 0, cols, rows).data;
    const hue = HUES.map((i) => { const v = [1, 3, 5].map((j) => parseInt(PAL[i].slice(j, j + 2), 16)), m = Math.max(...v); return [i, v[0] / m, v[1] / m, v[2] / m]; });
    for (let k = 0; k < n; k++) {
      const r = px[k * 4], gr = px[k * 4 + 1], b = px[k * 4 + 2], m = Math.max(r, gr, b, 1);
      // the sky averages about 24 at this size, so dots start above 32, and the cluster's faint glow stays in small dots
      const lv = Math.round(LEVELS * Math.pow(clamp((0.2126 * r + 0.7152 * gr + 0.0722 * b - 32) / 150), 1.1));
      if (!lv) continue;
      let best = INK, bd = 9;
      for (const [i, hr, hg, hb] of hue) { const e = (r / m - hr) ** 2 + (gr / m - hg) ** 2 + (b / m - hb) ** 2; if (e < bd) { bd = e; best = i; } }
      C[k] = best; Lv[k] = lv;
    }
    return [C, Lv];
  }
  // The photo in round dots c device pixels apart, each in the photo's own colour there
  function finer(c) {
    const t = shrink(c), dot = document.createElement('canvas');
    dot.width = dot.height = c;
    const d = dot.getContext('2d');
    d.arc(c / 2, c / 2, c * 0.46, 0, 7); d.fill();
    ctx.clearRect(0, 0, field.width, field.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, t.width * c, t.height * c); ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = ctx.createPattern(dot, 'repeat');
    ctx.fillRect(0, 0, field.width, field.height); ctx.globalCompositeOperation = 'source-over';
    shown.fill(0);
  }

  document.addEventListener('asteroids', (e) => open(e.detail));
  // For the checks only: a page that set window.__test before loading can read the game and run it without drawing
  if (window.__test) window.__test.game = {
    peek: () => ({ kind: D && D.kind, photo: look, state, wave, phase, score, lives, shield, endless, ship: ship && { x: ship.x, y: ship.y, live: ship.live }, rocks: rocks.map((a) => [a.x, a.y, a.r, a.vx, a.vy]), field: [fx0, fx1, rows], art: [art.w, art.h] }),
    run(seconds, bot) {
      for (let n = Math.round(seconds / STEP); n > 0 && state === 'play'; n--) { if (bot) bot(this.peek(), touch); update(STEP); }
      return this.peek();
    },
  };
})();
