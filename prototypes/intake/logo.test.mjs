// node --test logo.test.mjs : made-up publisher marks, drawn here, photographed at any turn, size, colour and polarity,
// with blur, noise and uneven light. None is a real publisher's mark. No real photo is used.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture } from './colour.js';
import { describe, match, findMarks } from './logo.js';

function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- The marks: each says whether a point of the square −1..1 is inked. ----
const disc = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 < r * r;
const rect = (x, y, x0, y0, x1, y1) => x > x0 && x < x1 && y > y0 && y < y1;
function poly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < xi + (y - yi) * (xj - xi) / (yj - yi)) inside = !inside;
  }
  return inside;
}
const ring = (x, y, outer, inner) => disc(x, y, 0, 0, outer) && !disc(x, y, 0, 0, inner);
const TRIANGLE = [[0, -0.9], [-0.9, 0.75], [0.9, 0.75]];
const STAR = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.38 : 0.92, a = i * Math.PI / 5; return [r * Math.sin(a), -r * Math.cos(a)]; });
const HEXAGON = Array.from({ length: 6 }, (_, i) => [0.9 * Math.cos(i * Math.PI / 3), 0.9 * Math.sin(i * Math.PI / 3)]);

const KNOWN = {
  target: (x, y) => ring(x, y, 0.9, 0.6) || disc(x, y, 0, 0, 0.28),
  moon: (x, y) => disc(x, y, 0, 0, 0.9) && !disc(x, y, 0.4, -0.1, 0.75),
  delta: (x, y) => poly(x, y, TRIANGLE) && !disc(x, y, 0, 0.25, 0.28),
  steps: (x, y) => rect(x, y, -0.85, 0.2, -0.4, 0.85) || rect(x, y, -0.22, -0.3, 0.22, 0.85) || rect(x, y, 0.4, -0.85, 0.85, 0.85),
  dagger: (x, y) => rect(x, y, -0.18, -0.9, 0.18, 0.9) || rect(x, y, -0.7, -0.45, 0.7, -0.12),
  sunrise: (x, y) => (disc(x, y, 0, 0.1, 0.7) && y < 0.1) || rect(x, y, -0.9, 0.3, 0.9, 0.6),
  chevrons: (x, y) => { const v = y - 0.8 * Math.abs(x); return Math.abs(x) < 0.85 && ((v > -0.75 && v < -0.4) || (v > -0.1 && v < 0.25)); },
  corner: (x, y) => rect(x, y, -0.8, -0.8, 0.8, 0.8) && !rect(x, y, 0, -0.8, 0.8, 0),
  arrow: (x, y) => poly(x, y, [[0, -0.9], [-0.7, 0], [0.7, 0]]) || rect(x, y, -0.22, 0, 0.22, 0.9),
  snowman: (x, y) => disc(x, y, 0, 0.35, 0.55) || disc(x, y, 0, -0.5, 0.35),
  hook: (x, y) => (ring(x, y, 0.88, 0.5) && !(x > 0.1 && Math.abs(y) < 0.4)) || disc(x, y, 0, 0, 0.2),
  kite: (x, y) => Math.abs(x) + Math.abs(y) < 0.9 && !rect(x, y, -0.45, 0.12, 0.45, 0.32),
  house: (x, y) => (rect(x, y, -0.7, -0.1, 0.7, 0.85) || poly(x, y, [[0, -0.9], [-0.9, -0.1], [0.9, -0.1]])) && !rect(x, y, -0.18, 0.3, 0.18, 0.85),
  leaf: (x, y) => (disc(x, y, -0.6, -0.1, 1) && disc(x, y, 0.6, -0.1, 1)) || rect(x, y, -0.07, 0.6, 0.07, 0.95),
};
// Near-twins of three known marks: the dot larger or gone, the crescent thinner, the triangle not pierced.
const TWINS = {
  bullseye: ['target', (x, y) => ring(x, y, 0.9, 0.6) || disc(x, y, 0, 0, 0.42)],
  hoop: ['target', (x, y) => ring(x, y, 0.9, 0.6)],
  sliver: ['moon', (x, y) => disc(x, y, 0, 0, 0.9) && !disc(x, y, 0.28, -0.07, 0.8)],
  wedge: ['delta', (x, y) => poly(x, y, TRIANGLE)],
};
const UNSEEN = {
  star: (x, y) => poly(x, y, STAR),
  tee: (x, y) => rect(x, y, -0.85, -0.85, 0.85, -0.45) || rect(x, y, -0.2, -0.45, 0.2, 0.85),
  nut: (x, y) => poly(x, y, HEXAGON) && !disc(x, y, 0, 0, 0.4),
  flag: (x, y) => rect(x, y, -0.8, -0.9, -0.55, 0.9) || poly(x, y, [[-0.55, -0.9], [0.85, -0.45], [-0.55, 0]]),
  dots: (x, y) => disc(x, y, -0.5, 0.45, 0.35) || disc(x, y, 0.5, 0.45, 0.35) || disc(x, y, 0, -0.45, 0.35),
  stepsMirrored: (x, y) => KNOWN.steps(-x, y),
};

// ---- Print: blocky capitals five dots wide and seven high. ----
const FONT = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 30, 17, 17, 17, 30], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], I: [14, 4, 4, 4, 4, 4, 14],
  L: [16, 16, 16, 16, 16, 16, 31], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
};

// ---- Things laid on the book: { inside(x, y), cx, cy, rad, ink }, in the book's own pixels. ----
function mark(shape, cx, cy, across, turn, ink) {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), half = across / 2;
  return { cx, cy, rad: half * 1.45, ink, inside: (x, y) => shape(((x - cx) * c + (y - cy) * s) / half, ((y - cy) * c - (x - cx) * s) / half) };
}
// A line of capitals `tall` pixels high, its middle at (cx, cy), running at `turn` degrees.
function line(text, cx, cy, tall, turn, ink) {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), dot = tall / 7, wide = (text.length * 6 - 1) * dot;
  const inside = (x, y) => {
    const u = ((x - cx) * c + (y - cy) * s + wide / 2) / dot, v = ((y - cy) * c - (x - cx) * s + tall / 2) / dot;
    if (u < 0 || v < 0 || v >= 7 || u >= text.length * 6) return false;
    const rows = FONT[text[Math.floor(u / 6)]], col = Math.floor(u) % 6;
    return !!rows && col < 5 && !!(rows[Math.floor(v)] >> (4 - col) & 1);
  };
  return { cx, cy, rad: Math.hypot(wide, tall) / 2 + 1, ink, inside };
}

// A photo w by h of the book lying at `turn` degrees about the picture's middle: ground(x, y) is the colour under the
// things. Each pixel near a thing gathers nine points; then the lens blur, the uneven light (brighter towards one
// corner by `light`), and the sensor noise.
function photo(w, h, ground, things, { turn = 0, blur = 0.7, noise = 0, light = 0, seed = 1 } = {}) {
  const p = picture(w, h), c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), r = rng(seed);
  const bookX = (u, v) => w / 2 + (u - w / 2) * c + (v - h / 2) * s, bookY = (u, v) => h / 2 + (v - h / 2) * c - (u - w / 2) * s;
  const floor = typeof ground === 'function' ? ground : () => ground, busy = new Uint8Array(w * h);
  for (const t of things) {
    const [tu, tv] = landed(w, h, turn, t.cx, t.cy), reach = t.rad + 2;
    for (let v = Math.max(0, Math.floor(tv - reach)); v < Math.min(h, tv + reach); v++) for (let u = Math.max(0, Math.floor(tu - reach)); u < Math.min(w, tu + reach); u++) busy[v * w + u] = 1;
  }
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    const x = bookX(u + 0.5, v + 0.5), y = bookY(u + 0.5, v + 0.5), near = busy[v * w + u] ? things.filter((t) => Math.hypot(x - t.cx, y - t.cy) < t.rad + 1) : [];
    const n = near.length ? 3 : 1, sum = [0, 0, 0];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const uu = u + (i + 0.5) / n, vv = v + (j + 0.5) / n, xx = bookX(uu, vv), yy = bookY(uu, vv), on = near.find((t) => t.inside(xx, yy)), col = on ? on.ink : floor(xx, yy);
      for (let k = 0; k < 3; k++) sum[k] += col[k];
    }
    for (let k = 0; k < 3; k++) p.d[(v * w + u) * 3 + k] = sum[k] / (n * n);
  }
  if (blur > 0) {
    const R = Math.ceil(3 * blur), ker = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * blur * blur))), ks = ker.reduce((a, b) => a + b, 0);
    const pass = (n, m, along, across) => {
      const src = p.d.slice();
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
        let a = 0;
        for (let t = -R; t <= R; t++) a += ker[t + R] * src[(j * across + Math.max(0, Math.min(n - 1, i + t)) * along) * 3 + k];
        p.d[(j * across + i * along) * 3 + k] = a / ks;
      }
    };
    pass(w, h, 1, w); pass(h, w, w, 1);
  }
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) for (let k = 0; k < 3; k++) {
    const i = (v * w + u) * 3 + k, lit = 1 + light * ((u / w + v / h) - 1), g = noise ? noise * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) : 0;
    p.d[i] = Math.min(1, Math.max(0, p.d[i] * lit + g));
  }
  return p;
}
// Where a point of the book lands in the photo.
function landed(w, h, turn, x, y) {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  return [w / 2 + (x - w / 2) * c - (y - h / 2) * s, h / 2 + (x - w / 2) * s + (y - h / 2) * c];
}

// Ink and ground, linear light: dark on light, reversed, coloured both ways, and two pairs of low contrast.
const WAYS = [
  [[0.02, 0.02, 0.02], [0.85, 0.85, 0.82]], [[0.9, 0.9, 0.9], [0.03, 0.05, 0.2]], [[0.55, 0.03, 0.03], [0.8, 0.75, 0.55]],
  [[0.85, 0.7, 0.1], [0.03, 0.2, 0.08]], [[0.25, 0.25, 0.27], [0.5, 0.5, 0.5]], [[0.75, 0.6, 0.3], [0.3, 0.05, 0.05]],
];
// A mark cropped by hand: alone on its ground, off-centre, with some room round it.
function crop(shape, { across = 64, turn = 0, way = 0, blur = 0.7, noise = 0, light = 0, seed = 1 } = {}) {
  const r = rng(seed + 99), w = Math.round(across * (1.6 + 0.4 * r())), h = Math.round(across * (1.6 + 0.4 * r()));
  const at = mark(shape, w / 2 + (r() - 0.5) * 0.1 * across, h / 2 + (r() - 0.5) * 0.1 * across, across, turn, WAYS[way][0]);
  return photo(w, h, WAYS[way][1], [at], { blur, noise, light, seed });
}
// What a person has named so far: each mark seen once, at one size and turn, dark on light.
const learnt = (marks, opts = {}) => Object.entries(marks).map(([name, shape]) => ({ name, desc: describe(crop(shape, { across: 64, turn: 20, blur: 0.6, noise: 0.005, ...opts })) }));
// Later sightings of one mark: every colour pair, at any turn, with blur, noise and uneven light.
function* sightings(shape, sizes, seed) {
  const r = rng(seed);
  for (const across of sizes) for (let way = 0; way < WAYS.length; way++) {
    const o = { across, way, turn: 360 * r(), blur: 0.5 + 0.6 * r(), noise: 0.02 * r(), light: 0.4 * r(), seed: Math.floor(1e6 * r()) };
    yield { ...o, got: describe(crop(shape, o)) };
  }
}
const tally = (marks, library, sizes, seed = 7) => {
  const t = { all: 0, right: 0, unsure: 0, wrong: [] };
  for (const [name, shape] of Object.entries(marks)) for (const s of sightings(shape, sizes, seed + t.all)) {
    const m = s.got && match(s.got, library); t.all++;
    if (!m || !m.sure) t.unsure++; else if (m.name === name) t.right++; else t.wrong.push(`${name}→${m.name} at ${s.across}px (${m.score.toFixed(2)})`);
  }
  return t;
};

const LIBRARY = learnt(KNOWN);

test('there are at least twelve made-up marks and each can be described', () => {
  assert.ok(LIBRARY.length >= 12);
  for (const e of LIBRARY) assert.ok(e.desc, e.name);
});

test('each mark is matched to itself at any turn, size 24 to 80, colour and polarity', (t) => {
  const got = tally(KNOWN, LIBRARY, [24, 32, 48, 80]);
  t.diagnostic(`${got.right} of ${got.all} named, ${got.unsure} not sure, ${got.wrong.length} wrong`);
  assert.deepEqual(got.wrong, []);
  assert.ok(got.right >= 0.97 * got.all, `${got.right} of ${got.all}`);
});

test('a mark learnt small is still matched when seen large, and the other way round', (t) => {
  const got = tally(KNOWN, learnt(KNOWN, { across: 28, turn: 250, way: 1 }), [28, 80]);
  t.diagnostic(`${got.right} of ${got.all} named, ${got.unsure} not sure, ${got.wrong.length} wrong`);
  assert.deepEqual(got.wrong, []);
  assert.ok(got.right >= 0.9 * got.all, `${got.right} of ${got.all}`);
});

test('the smallest size that works: never a wrong name at any size, and how many are named at each', (t) => {
  for (const across of [12, 14, 16, 20, 24]) {
    const got = tally(KNOWN, LIBRARY, [across], 31);
    t.diagnostic(`${across}px: ${got.right} of ${got.all} named, ${got.unsure} not sure, ${got.wrong.length} wrong ${got.wrong.join(', ')}`);
    assert.deepEqual(got.wrong, [], `${across}px`);
    if (across >= 20) assert.ok(got.right >= (across >= 24 ? 0.97 : 0.85) * got.all, `${across}px: ${got.right} of ${got.all}`);
  }
});

test('a mark never seen before is refused', (t) => {
  const got = tally(UNSEEN, LIBRARY, [24, 40, 80], 11);
  t.diagnostic(`${got.unsure} of ${got.all} refused; named: ${got.wrong.join(', ') || 'none'}`);
  assert.deepEqual(got.wrong, []);
});

test('near-twins, both known: told apart or not sure, never the wrong one', (t) => {
  const both = { ...KNOWN, ...Object.fromEntries(Object.entries(TWINS).map(([name, [, shape]]) => [name, shape])) };
  const got = tally(both, learnt(both), [24, 40, 80], 17);
  t.diagnostic(`${got.right} of ${got.all} named, ${got.unsure} not sure, ${got.wrong.length} wrong ${got.wrong.join(', ')}`);
  assert.deepEqual(got.wrong, []);
});

test('a near-twin of a known mark, itself never seen, is refused and not taken for the known one', (t) => {
  for (const [name, [of, shape]] of Object.entries(TWINS)) {
    const got = tally({ [name]: shape }, LIBRARY, [12, 16, 20, 24, 40, 80], 23);
    t.diagnostic(`${name} (twin of ${of}): ${got.unsure} of ${got.all} refused, ${got.wrong.length} taken for a known mark`);
    assert.deepEqual(got.wrong, [], name);
  }
});

test('match says how far the mark is turned from the kept one', () => {
  for (const turn of [0, 33, 90, 171, 262, 305]) {
    const m = match(describe(crop(KNOWN.arrow, { across: 50, turn: 20 + turn, way: 3 })), LIBRARY), off = Math.abs((m.turn - turn + 540) % 360 - 180);
    assert.ok(m.name === 'arrow' && off < 3, `${turn}: ${m.name} ${m.turn}`);
  }
});

test('nothing to describe on a plain crop, and nothing to match in an empty library', () => {
  assert.equal(describe(photo(60, 60, [0.5, 0.4, 0.3], [], { noise: 0.02, light: 0.4 })), null);
  assert.equal(match(LIBRARY[0].desc, []), null);
  assert.equal(match(null, LIBRARY), null);
});

// ---- Whole photos, 600 by 800: a spine on a table, its title along it and the mark at its foot. ----
const TABLE = [0.22, 0.17, 0.12];
function spine(name, { turn = 0, way = 0, across = 44, wide = 70, seed = 1, title = ['LIBRO', 'ANTERIOR'], tall = 16 } = {}) {
  const [ink, cloth] = WAYS[way], x0 = 300 - wide / 2, x1 = 300 + wide / 2, ground = (x, y) => (x > x0 && x < x1 && y > 120 && y < 680 ? cloth : TABLE);
  const things = [mark(KNOWN[name], 300, 610, across, 90, ink), ...title.map((word, i) => line(word, 300 + (i - (title.length - 1) / 2) * tall * 1.6, 330, tall, 90, ink))];
  return { p: photo(600, 800, ground, things, { turn, blur: 0.8, noise: 0.008, light: 0.3, seed }), at: landed(600, 800, turn, 300, 610), across };
}
const holds = (m, [x, y]) => x > m.x && x < m.x + m.w && y > m.y && y < m.y + m.h;

test('the mark at the foot of a spine is found without cropping and named, and the title is not offered', (t) => {
  let found = 0, named = 0, all = 0, extra = 0; const r = rng(5), names = Object.keys(KNOWN);
  for (let k = 0; k < 18; k++) {
    const name = names[k % names.length], s = spine(name, { turn: 360 * r(), way: k % WAYS.length, across: 22 + 33 * r(), seed: k + 1 });
    const marks = findMarks(s.p), hit = marks.find((m) => holds(m, s.at)); all++;
    extra += marks.length - (hit ? 1 : 0);
    if (!hit) continue;
    found++;
    const m = match(hit.desc, LIBRARY);
    assert.ok(!m || !m.sure || m.name === name, `${name} named ${m && m.name}`);
    if (m && m.sure) named++;
  }
  t.diagnostic(`${found} of ${all} found, ${named} named, ${extra} other things offered`);
  assert.equal(extra, 0);
  assert.ok(found >= all - 1 && named >= all - 2, `${found} found, ${named} named of ${all}`);
});

test('a mark with the publisher\'s name under it: named when the name stands clear, never misnamed when it does not', (t) => {
  const r = rng(3), names = Object.keys(KNOWN);
  for (const gap of [1.5, 0.4]) {
    let named = 0, all = 0, extra = 0;
    for (let k = 0; k < names.length; k++) {
      const way = k % WAYS.length, across = 28 + 30 * r(), tall = Math.max(8, across / 4), turn = 360 * r();
      const things = [mark(KNOWN[names[k]], 300, 400, across, 0, WAYS[way][0]), line('EDITORIAL', 300, 400 + across / 2 + (gap + 0.5) * tall, tall, 0, WAYS[way][0])];
      const marks = findMarks(photo(600, 800, WAYS[way][1], things, { turn, blur: 0.8, noise: 0.008, light: 0.3, seed: k })), hit = marks.find((m) => holds(m, landed(600, 800, turn, 300, 400)));
      const m = hit && match(hit.desc, LIBRARY); all++; extra += marks.length - (hit ? 1 : 0);
      assert.ok(!m || !m.sure || m.name === names[k], `${names[k]} named ${m && m.name}`);
      if (m && m.sure) named++;
    }
    t.diagnostic(`name ${gap} letter heights under the mark: ${named} of ${all} named, ${extra} other things offered`);
    if (gap > 1) assert.ok(named >= all - 2, `${named} of ${all}`);
  }
});

test('lines of print alone, at any turn and size, are not taken for marks', (t) => {
  const r = rng(9), words = ['EDITORIAL', 'LIBROS', 'TIERRA', 'NORTE', 'SOLES', 'ARBOL', 'ANTES', 'BARRIO']; let offered = 0, pages = 0;
  for (const tall of [7, 10, 14, 20, 28]) for (let way = 0; way < 2; way++) {
    const things = [];
    for (let y = 90; y < 720; y += tall * 3.2) things.push(line(words[things.length % words.length], 300 + 60 * (r() - 0.5), y, tall, 0, WAYS[way][0]));
    offered += findMarks(photo(600, 800, WAYS[way][1], things, { turn: 360 * r(), blur: 0.8, noise: 0.008, light: 0.3, seed: tall + way })).length; pages++;
  }
  t.diagnostic(`${offered} things offered on ${pages} pages of print`);
  assert.equal(offered, 0);
});

test('a larger photo is searched as well, and the place is given in its own pixels', () => {
  const things = [mark(KNOWN.arrow, 800, 1100, 150, 200, WAYS[2][0]), line('EDITORIAL', 800, 400, 44, 0, WAYS[2][0])];
  const p = photo(1500, 2000, WAYS[2][1], things, { turn: 12, blur: 1.5, noise: 0.008, light: 0.3 }), marks = findMarks(p);
  assert.equal(marks.length, 1);
  assert.ok(holds(marks[0], landed(1500, 2000, 12, 800, 1100)));
  const m = match(marks[0].desc, LIBRARY);
  assert.ok(m.sure && m.name === 'arrow');
});

test('fast enough for a phone: a photo searched and a mark named in well under a second', (t) => {
  const s = spine('house', { turn: 33 }), big = Array.from({ length: 300 }, (_, i) => ({ ...LIBRARY[i % LIBRARY.length], name: `n${i}` }));
  const t0 = performance.now(); const marks = findMarks(s.p);
  const t1 = performance.now(); const d = describe(s.p, marks[0]);
  const t2 = performance.now(); assert.equal(match(d, big).name, 'n12');
  const t3 = performance.now();
  t.diagnostic(`findMarks 600x800 ${(t1 - t0).toFixed(0)} ms, describe ${(t2 - t1).toFixed(1)} ms, match against 300 kept marks ${(t3 - t2).toFixed(1)} ms`);
  assert.ok(t3 - t0 < 1000);
});
