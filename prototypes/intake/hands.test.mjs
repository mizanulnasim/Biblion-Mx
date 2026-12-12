// node --test hands.test.mjs : drawn hands, drawn books and bare boards under the fixed camera.
// The hands here are flat shapes of one colour (a palm, capsules for fingers, a tapering arm): far simpler than a real
// hand. Passing here shows the geometry is sound, not that a real camera will agree.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture } from './colour.js';
import { handIn, signOver, SIGNS } from './hands.js';

const W = 600, H = 800, MM = 0.7, NOISE = 0.004, rad = Math.PI / 180;
function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const between = (r, lo, hi) => lo + (hi - lo) * r();

// ---- The board: mid grey under warm bulbs, darker towards the corners, a pale ruler along the top and the left, a
// black light trap near one corner. ----
const LAMP = [1.15, 1, 0.8];
function boardAt(x, y, c) {
  const fall = 1 - 0.25 * (((x - W / 2) / W) ** 2 + ((y - H / 2) / H) ** 2) * 2;
  const ruler = (y >= 18 && y < 40) || (x >= 18 && x < 40), tick = ruler && ((y < 40 ? x : y) % 14 < 2);
  if (x >= 520 && x < 548 && y >= 700 && y < 728) return 0.004;
  return (tick ? 0.04 : ruler ? 0.55 : 0.2) * LAMP[c] * fall;
}
const BOARD = new Float32Array(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) BOARD[(y * W + x) * 3 + c] = boardAt(x, y, c);
// Sensor noise: bell-shaped numbers drawn once, then picked from at random.
const BELL = Float32Array.from({ length: 65536 }, ((r) => () => gauss(r))(rng(5)));
// A shape's distance at every pixel, worked out once: exactly near its outline, by blocks of 8 far from it.
const FIELDS = new WeakMap();
function field(sdf) {
  if (FIELDS.has(sdf)) return FIELDS.get(sdf);
  const f = new Float32Array(W * H);
  for (let by = 0; by < H; by += 8) for (let bx = 0; bx < W; bx += 8) {
    const d = sdf(bx + 4, by + 4), far = Math.abs(d) > 50;
    for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) f[y * W + x] = far ? d : sdf(x + 0.5, y + 0.5);
  }
  FIELDS.set(sdf, f);
  return f;
}
// A photo of a scene: layers painted in order over the board, shadows first, then the sensor's noise. gain: the bulbs
// brighter or dimmer than when the empty board was taken.
function photo(layers = [], shadows = [], seed = 1, gain = 1, noise = NOISE) {
  const p = picture(W, H), col = [0, 0, 0], L = layers.map((l) => ({ ...l, f: field(l.sdf) })), S = shadows.map((s) => ({ ...s, f: field(s.sdf), dx: Math.round(s.dx), dy: Math.round(s.dy) }));
  const clamp = (v, n) => Math.min(n - 1, Math.max(0, v));
  let at = Math.imul(seed, 2654435761) | 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let dark = 1;
    for (const s of S) dark *= 1 - s.depth * Math.min(1, Math.max(0, 0.5 - s.f[clamp(y - s.dy, H) * W + clamp(x - s.dx, W)] / s.soft));
    for (let c = 0; c < 3; c++) col[c] = BOARD[i * 3 + c] * dark;
    for (const l of L) {
      const a = Math.min(1, Math.max(0, 0.5 - l.f[i] / 1.5));
      if (a > 0) { const k = l.shade ? l.shade(x, y) : 1; for (let c = 0; c < 3; c++) col[c] += a * (l.col[c] * LAMP[c] * k - col[c]); }
    }
    for (let c = 0; c < 3; c++) { at = (Math.imul(at, 1664525) + 1013904223) | 0; p.d[i * 3 + c] = Math.min(1, Math.max(0, gain * col[c] + noise * BELL[at >>> 16])); }
  }
  return p;
}
const EMPTY = photo([], [], 99);

// ---- Shapes, as distance to the outline (negative inside). ----
const capsule = (x, y, ax, ay, bx, by, ra, rb = ra) => {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) - (ra + (rb - ra) * t);
};
const roundBox = (x, y, hw, hh, r) => { const qx = Math.abs(x) - hw + r, qy = Math.abs(y) - hh + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };

// ---- A hand, in its own millimetres: palm centre at 0,0, fingers towards +y, the arm away towards -y. ----
// up: which of thumb, index, middle, ring, little are raised. A folded finger leaves a knuckle bump.
const KNUCKLE = [-31, -10.5, 10.5, 31], FAN = [-13, -4, 5, 15], LENGTH = [72, 80, 74, 58], THICK = [8.5, 8.5, 8, 7];
function handShape(up, r, { spread = 1, fist = false, thick = 0 } = {}) {
  const parts = [], jit = () => between(r, -3, 3);
  if (fist) {
    // As long as the open palm (the back of the hand is all there), the knuckles a bumpy far end, the thumb a lump at the side.
    parts.push((x, y) => roundBox(x, y - 2, 44, 46, 22), (x, y) => capsule(x, y, -38, 2, -41, 20, 9));
    for (const kx of KNUCKLE) parts.push((x, y) => capsule(x, y, kx, 38, kx, 41, 9));
  } else {
    parts.push((x, y) => roundBox(x, y, 42.5, 47.5, 18));
    for (let i = 0; i < 4; i++) {
      const a = (FAN[i] * spread + jit()) * rad, len = up[i + 1] ? LENGTH[i] * between(r, 0.94, 1.06) - THICK[i] : 4, kx = KNUCKLE[i];
      parts.push((x, y) => capsule(x, y, kx, 40, kx + len * Math.sin(a), 40 + len * Math.cos(a), THICK[i] + thick, THICK[i] * 0.9 + thick));
    }
    if (up[0]) { const a = (-58 * spread + jit()) * rad; parts.push((x, y) => capsule(x, y, -30, -22, -30 + 66 * Math.sin(a), -22 + 66 * Math.cos(a), 11, 9.5)); }
  }
  parts.push((x, y) => capsule(x, y, 0, -30, 0, -700, 29, 60));
  return (x, y) => { let d = Infinity; for (const f of parts) d = Math.min(d, f(x, y)); return d; };
}
// The hand put into the picture: palm centre at (cx, cy) pixels, fingers pointing along dir (degrees, 0 = to the
// right, 90 = down the picture), size times the usual, mirrored for the other hand.
function placed(shape, cx, cy, dir, size = 1, mirror = false) {
  const k = MM / size, c = Math.cos(dir * rad), s = Math.sin(dir * rad);
  return (u, v) => { const X = (u - cx) * k, Y = (v - cy) * k, x = X * s - Y * c, y = X * c + Y * s; return shape(mirror ? -x : x, y) / k; };
}
const SKINS = { light: [0.62, 0.42, 0.33], olive: [0.42, 0.27, 0.18], brown: [0.22, 0.13, 0.085], dark: [0.1, 0.062, 0.045] };
const COVERS = { 'blue glove': [0.1, 0.25, 0.6], 'black glove': [0.03, 0.03, 0.03], 'white glove': [0.8, 0.8, 0.77], 'yellow glove': [0.7, 0.55, 0.08] };
const SLEEVES = [[0.05, 0.07, 0.2], [0.55, 0.08, 0.08], [0.75, 0.75, 0.72], [0.03, 0.03, 0.03], [0.1, 0.3, 0.12]];
const EDGES = { bottom: [-90, 0, 1], top: [90, 0, -1], left: [0, -1, 0], right: [180, 1, 0] };
const RAISED = { 0: [[0, 0, 0, 0, 0]], 1: [[0, 1, 0, 0, 0]], 2: [[0, 1, 1, 0, 0], [1, 1, 0, 0, 0]], 3: [[0, 1, 1, 1, 0], [1, 1, 1, 0, 0]], 4: [[0, 1, 1, 1, 1]], 5: [[1, 1, 1, 1, 1]] };

// One hand showing n fingers, drawn at random within what the worker may do: any edge, up to 25° off square, small
// to large, either hand, any skin, sometimes a sleeve or a glove, sometimes a shadow.
function handScene(n, r, o = {}) {
  const edge = o.edge ?? pick(r, Object.keys(EDGES)), [base, ex, ey] = EDGES[edge], size = o.size ?? between(r, 0.82, 1.18);
  const dir = base + (o.tilt ?? between(r, -25, 25)), reach = (o.reach ?? between(r, 170, 250)) * size / MM, side = between(r, 0.38, 0.62);
  const cx = ex < 0 ? reach : ex > 0 ? W - reach : W * side, cy = ey < 0 ? reach : ey > 0 ? H - reach : H * side;
  const up = o.up ?? pick(r, RAISED[n]), sdf = placed(handShape(up, r, { spread: o.spread ?? between(r, 0.9, 1.3), fist: n === 0 && !o.up, thick: o.thick }), cx, cy, dir, size, o.mirror ?? r() < 0.5);
  const tone = o.tone ?? pick(r, Object.keys(SKINS)), layers = [{ sdf, col: o.glove ? COVERS[o.glove] : SKINS[tone], shade: (u, v) => 1 + 0.08 * Math.sin(u / 23) * Math.cos(v / 31) }];
  if (o.sleeve ?? r() < 0.4) {
    // A sleeve: a wider band over the arm from its cuff, a little behind the wrist, to the edge.
    const k = MM / size, c = Math.cos(dir * rad), s = Math.sin(dir * rad), from = o.cuff ?? between(r, 62, 120), half = o.cuffWidth ?? between(r, 36, 46);
    layers.push({ sdf: (u, v) => { const X = (u - cx) * k, Y = (v - cy) * k, y = X * c + Y * s; return Math.max(capsule(X * s - Y * c, y, 0, -from, 0, -700, half, half + 22), y + from) / k; }, col: pick(r, SLEEVES) });
  }
  const shadows = (o.shadow ?? r() < 0.6) ? [[1, 0.3], [-1, 0.25]].map(([way, depth]) => ({ sdf, dx: way * between(r, 6, 22), dy: between(r, -8, 8), soft: between(r, 8, 20), depth })) : [];
  return { layers, shadows, edge, cx, cy, size };
}
const see = (scene, seed, gain = 1) => handIn(photo(scene.layers, scene.shadows, seed, gain), EMPTY);

// ---- Books: a cover of one colour with a band across it, turned any way. ----
const BOOKS = [[0.6, 0.1, 0.1], [0.08, 0.15, 0.45], [0.85, 0.82, 0.7], [0.03, 0.03, 0.03], [0.1, 0.35, 0.15], [0.75, 0.6, 0.1], [0.45, 0.28, 0.2], [0.2, 0.2, 0.2], [0.5, 0.2, 0.5], [0.9, 0.9, 0.9]];
function book(cx, cy, wmm, hmm, turn, col) {
  const c = Math.cos(turn * rad), s = Math.sin(turn * rad), local = (u, v) => [((u - cx) * c + (v - cy) * s) * MM, (-(u - cx) * s + (v - cy) * c) * MM];
  return [
    { sdf: (u, v) => { const [x, y] = local(u, v); return roundBox(x, y, wmm / 2, hmm / 2, 1.5) / MM; }, col },
    { sdf: (u, v) => { const [x, y] = local(u, v); return roundBox(x, y + hmm * 0.2, wmm * 0.35, hmm * 0.07, 1) / MM; }, col: col.map((k) => (k > 0.4 ? k * 0.3 : Math.min(1, k * 3 + 0.2))) },
  ];
}
const FORMATS = [[105, 148], [110, 178], [125, 190], [135, 210], [150, 230], [170, 240], [210, 280], [148, 148], [120, 120]];

test('a bare board is not a hand, however the bulbs drift', () => {
  for (const [seed, gain] of [[1, 1], [2, 0.9], [3, 1.1], [4, 1.05]]) assert.equal(handIn(photo([], [], seed, gain), EMPTY), null);
  assert.equal(handIn(photo([], [], 5, 1, 3 * NOISE), EMPTY), null, 'three times the noise');
});

test('fingers are counted for every skin, size, edge and angle; never a wrong count held as sure', (t) => {
  const r = rng(7), table = Array.from({ length: 6 }, () => ({ right: 0, unsure: 0, none: 0, wrong: [] }));
  let palmOff = 0, edgeWrong = 0, ms = 0, shots = 0;
  for (let n = 0; n <= 5; n++) for (let k = 0; k < 40; k++) {
    const s = handScene(n, r, { tone: Object.keys(SKINS)[k % 4], edge: Object.keys(EDGES)[(k >> 2) % 4] }), p = photo(s.layers, s.shadows, 100 + n * 50 + k, between(r, 0.93, 1.07));
    const t0 = performance.now(), got = handIn(p, EMPTY); ms += performance.now() - t0; shots++;
    if (!got) table[n].none++;
    else if (!got.sure) table[n].unsure++;
    else if (got.fingers !== n) table[n].wrong.push(got.fingers);
    else { table[n].right++; palmOff = Math.max(palmOff, Math.hypot(got.palm[0] - s.cx, got.palm[1] - s.cy) * MM / s.size); if (got.edge !== s.edge) edgeWrong++; }
  }
  for (let n = 0; n <= 5; n++) t.diagnostic(`${n} fingers: ${table[n].right}/40 right, ${table[n].unsure} unsure, ${table[n].none} not seen, wrong: [${table[n].wrong}]`);
  t.diagnostic(`palm at most ${palmOff.toFixed(1)} mm off; edge wrong ${edgeWrong} times; ${(ms / shots).toFixed(1)} ms per ${W}x${H} frame`);
  for (let n = 0; n <= 5; n++) { assert.deepEqual(table[n].wrong, [], `${n} fingers read as another count`); assert.ok(table[n].right >= 38, `${n} fingers: only ${table[n].right}/40`); }
  assert.equal(edgeWrong, 0);
  assert.ok(palmOff < 20, `palm ${palmOff} mm off`);
  assert.ok(ms / shots < 40, `${ms / shots} ms per frame`);
});

test('dimmer, brighter or redder bulbs and a noisier camera lose signs at worst, and never change one', (t) => {
  const lines = [];
  for (const [what, gain, red, noise] of [['a fifth dimmer', 0.8, 1, NOISE], ['a fifth brighter', 1.2, 1, NOISE], ['a tenth redder', 1, 1.1, NOISE], ['three times the noise', 1, 1, 3 * NOISE]]) {
    const r = rng(37); let right = 0;
    for (let k = 0; k < 24; k++) {
      const s = handScene(k % 6, r), p = photo(s.layers, s.shadows, 1500 + k, gain, noise);
      for (let i = 0; i < p.d.length; i += 3) p.d[i] *= red;
      const got = handIn(p, EMPTY);
      if (got?.sure) { assert.equal(got.fingers, k % 6, what); right++; }
    }
    lines.push(`${what}: ${right}/24`);
    assert.ok(right >= 21, `${what}: only ${right}/24`);
  }
  t.diagnostic(lines.join('; '));
});

test('gloves and sleeves of any colour count the same', (t) => {
  const r = rng(11); let right = 0, all = 0; const missed = [];
  for (const glove of Object.keys(COVERS)) for (let n = 0; n <= 5; n++) {
    const got = see(handScene(n, r, { glove, sleeve: true }), 300 + all); all++;
    if (got?.sure && got.fingers === n) right++; else { assert.ok(!got?.sure, `${glove}, ${n} fingers read as ${got?.fingers}`); missed.push(`${glove} ${n}`); }
  }
  t.diagnostic(`${right}/${all} right; missed: [${missed}]`);
  assert.ok(right >= all - 1);
});

test('deep shadows beside the hand do not add or hide fingers', () => {
  const r = rng(13);
  for (let n = 0; n <= 5; n++) for (const tone of ['light', 'dark']) {
    const s = handScene(n, r, { tone, shadow: false, sleeve: false });
    s.shadows = [{ sdf: s.layers[0].sdf, dx: 26, dy: 10, soft: 14, depth: 0.5 }, { sdf: s.layers[0].sdf, dx: -20, dy: -6, soft: 30, depth: 0.3 }];
    const got = see(s, 400 + n);
    assert.ok(got?.sure && got.fingers === n, `${tone} hand, ${n} fingers: ${JSON.stringify(got)}`);
  }
});

test('a hand that cannot be counted gives no sure count', (t) => {
  const r = rng(17), seen = [];
  // Fingers pressed together, a hand reaching in only as far as the knuckles, fingers running off the far edge, a
  // cuff as wide as the hand right behind it (no wrist to be seen).
  for (let k = 0; k < 6; k++) seen.push(['pressed together', see(handScene(4, r, { spread: 0, thick: 2.5, shadow: false }), 500 + k), 4]);
  for (let k = 0; k < 6; k++) seen.push(['barely in', see(handScene(k, r, { reach: 60, tilt: 0, sleeve: false }), 520 + k), k]);
  for (let k = 0; k < 4; k++) seen.push(['off the far edge', see(handScene(5, r, { edge: 'left', reach: 520, tilt: 0, size: 1 }), 540 + k), 5]);
  for (let k = 0; k < 6; k++) seen.push(['wide cuff', see(handScene(k, r, { sleeve: true, cuff: 40, cuffWidth: 46 }), 560 + k), k]);
  t.diagnostic(seen.map(([what, got, n]) => `${what} ${n}: ${got ? (got.sure ? got.fingers : 'unsure') : 'null'}`).join('; '));
  for (const [what, got, n] of seen) assert.ok(!got?.sure || got.fingers === n, `${what}: ${n} fingers read as ${got?.fingers}`);
  for (const [what, got] of seen) if (what === 'pressed together' || what === 'off the far edge') assert.ok(!got?.sure, what);
});

// Known and kept: the thumb is short, and laid along the hand it is part of the palm's outline. Five then reads as
// four, so the two commands on four and five must be ones that may be mistaken for each other.
test('a thumb not held out is not counted', () => {
  const r = rng(18);
  for (let k = 0; k < 4; k++) {
    const got = see(handScene(5, r, { spread: 0.25, shadow: false }), 580 + k);
    assert.ok(!got?.sure || got.fingers === 4, JSON.stringify(got));
  }
});

test('a book lying on the board is never a hand', () => {
  const r = rng(19);
  for (let k = 0; k < 40; k++) {
    const [bw, bh] = FORMATS[k % FORMATS.length], layers = book(between(r, 190, 410), between(r, 240, 560), bw, bh, between(r, -180, 180), BOOKS[k % BOOKS.length]);
    assert.equal(handIn(photo(layers, [], 600 + k), EMPTY), null, `book ${k}`);
  }
  // Half off the board, across the picture's border: it touches the edge as an arm would.
  for (let k = 0; k < 16; k++) {
    const [bw, bh] = FORMATS[k % FORMATS.length], at = [[between(r, 150, 450), 20], [between(r, 150, 450), H - 30], [15, between(r, 200, 600)], [W - 25, between(r, 200, 600)]][k % 4];
    assert.equal(handIn(photo(book(at[0], at[1], bw, bh, between(r, -180, 180), BOOKS[(k * 3) % BOOKS.length]), [], 650 + k), EMPTY), null, `book at the border ${k}`);
  }
});

// A book carried in: the hand grips one side from above (thumb and palm over the cover, or all the fingers spread on
// it), or holds it from beneath so that only the arm shows. The book sits where the palm is, turned any way.
function carried(r, k) {
  const how = ['thumb over', 'beneath', 'spread on top', 'fist on top'][k % 4], [bw, bh] = FORMATS[k % FORMATS.length], n = how === 'thumb over' ? 1 : how === 'fist on top' ? 0 : 5;
  const s = handScene(n, r, { up: how === 'thumb over' ? [1, 0, 0, 0, 0] : undefined, sleeve: r() < 0.5 }), [, ex, ey] = EDGES[s.edge], out = how === 'spread on top' ? between(r, 0, 30) : between(r, 20, Math.min(bw, bh) * 0.45);
  const b = book(s.cx - ex * out / MM + between(r, -15, 15), s.cy - ey * out / MM + between(r, -15, 15), bw, bh, between(r, -180, 180), BOOKS[(k * 7) % BOOKS.length]);
  return { how, book: b, layers: how === 'beneath' ? [...s.layers, ...b] : [...b, ...s.layers], shadows: s.shadows };
}
test('a hand carrying a book gives no sign', (t) => {
  const r = rng(23), tally = {};
  for (let k = 0; k < 72; k++) {
    const s = carried(r, k), got = see(s, 700 + k);
    tally[s.how] ??= { none: 0, unsure: 0 };
    tally[s.how][got ? 'unsure' : 'none']++;
    assert.ok(!got?.sure, `${s.how}, book ${FORMATS[k % FORMATS.length]} (${k}) read as ${got?.fingers} fingers`);
  }
  t.diagnostic(Object.entries(tally).map(([how, c]) => `${how}: ${c.none} null, ${c.unsure} unsure`).join('; '));
});

test('a hand beside a book on the board gives no sign', () => {
  const r = rng(29);
  for (let n = 0; n <= 5; n++) {
    const s = handScene(n, r, { edge: 'bottom', sleeve: false });
    assert.equal(see({ layers: [...book(s.cx < W / 2 ? 450 : 150, 200, 125, 190, between(r, -30, 30), BOOKS[n]), ...s.layers], shadows: s.shadows }, 800 + n), null);
  }
});

// ---- Over time. ----
const reading = (fingers, x = 300, y = 500, edge = 'bottom', sure = true) => ({ fingers, edge, palm: [x, y], sure });
const NONE = [null, null, null];

test('a sign is given once, when the same sure reading has been held still', () => {
  const held = (n, k) => Array.from({ length: k }, (_, i) => reading(n, 300 + (i % 2), 500));
  assert.equal(signOver([...NONE, ...held(2, 4)]), null, 'not yet');
  assert.deepEqual(signOver([...NONE, ...held(2, 5)]), { sign: SIGNS[2], fingers: 2, edge: 'bottom' });
  assert.equal(signOver([...NONE, ...held(2, 6)]), null, 'given once, not again while the hand stays');
  assert.equal(signOver([...NONE, ...held(2, 12)]), null);
  assert.equal(signOver([...NONE, ...held(2, 7), null, ...held(2, 5)]), null, 'one lost frame does not make a second sign');
  assert.deepEqual(signOver([...NONE, ...held(2, 7), ...NONE, ...held(2, 5)])?.sign, SIGNS[2], 'again after the hand has gone');
  assert.equal(signOver(held(2, 9)), null, 'a list that starts with the hand already there is not trusted');
  assert.equal(new Set(SIGNS).size, 6);
});

test('changing, moving or doubtful readings give nothing', () => {
  assert.equal(signOver([...NONE, reading(2), reading(2), reading(3), reading(2), reading(2)]), null, 'a flicker');
  assert.equal(signOver([...NONE, ...Array.from({ length: 8 }, (_, i) => reading(1, 300, 700 - 25 * i))]), null, 'still coming in');
  assert.equal(signOver([...NONE, ...Array.from({ length: 5 }, (_, i) => reading(4, 300, 500, 'bottom', i !== 2))]), null, 'one unsure frame');
  assert.equal(signOver([...NONE, ...Array.from({ length: 5 }, (_, i) => reading(4, 300, 500, i < 2 ? 'left' : 'bottom'))]), null, 'two edges');
  assert.equal(signOver([]), null);
  // The count settles as the hand comes to rest: the sign is that of the held count, not of what was seen on the way.
  const settle = [...NONE, reading(1, 300, 600), reading(3, 300, 540), ...Array.from({ length: 5 }, () => reading(5))];
  assert.equal(signOver(settle)?.sign, SIGNS[5]);
});

test('whole sequences: a held sign is given, a book being put down gives none', (t) => {
  const r = rng(31), given = [];
  // The hand slides in over six frames, rests for six, and leaves.
  for (const n of [0, 1, 2, 3, 4, 5]) {
    const o = { edge: 'bottom', tilt: between(r, -15, 15), size: between(r, 0.9, 1.1), up: n ? RAISED[n][0] : undefined, tone: pick(r, Object.keys(SKINS)), mirror: false, spread: 1.1, sleeve: n % 2 === 0, shadow: true }, rest = between(r, 180, 240);
    const reads = [null, null, null];
    for (let f = 0; f < 15; f++) {
      const reach = f < 6 ? rest - (6 - f) * 28 : f < 12 ? rest + (f % 2) : rest - (f - 11) * 40, s = handScene(n, rng(1000 + n), { ...o, reach });
      reads.push(see(s, 900 + n * 20 + f));
      const sign = signOver(reads); if (sign) given.push([n, sign.sign, f]);
    }
  }
  t.diagnostic(`signs given (fingers, sign, frame): ${given.map((g) => g.join(' ')).join('; ')}`);
  assert.deepEqual(given.map((g) => g[1]), SIGNS, 'each held sign once, and nothing else');
  // A book is carried in, left, and the hand goes away; then the book lies there.
  for (let k = 0; k < 4; k++) {
    const reads = [null, null, null], s0 = carried(rng(40 + k), k);
    for (let f = 0; f < 8; f++) reads.push(see(s0, 1200 + k * 10 + f));
    for (let f = 0; f < 4; f++) reads.push(handIn(photo(s0.book, [], 1300 + k * 10 + f), EMPTY));
    for (let i = 4; i <= reads.length; i++) assert.equal(signOver(reads.slice(0, i)), null, `book ${k}, frame ${i}`);
  }
});
