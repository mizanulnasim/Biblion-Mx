// node --test barcode.test.mjs : made-up barcodes drawn on a made-up cover, at any turn, small, blurred and noisy.
// No real photo was at hand: every picture here is drawn by this file. The numbers are draws of a random-number
// maker with a 978 or 979 put in front and the right check digit behind; none is taken from a book.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture } from './colour.js';
import { findBarcode } from './barcode.js';

function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- The printed code, as the standard lays it out (written out here on its own, not taken from barcode.js). ----
const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const RIGHT = LEFT.map((c) => [...c].map((b) => 1 - b).join('')), EVEN = RIGHT.map((c) => [...c].reverse().join(''));
const SETS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const SETS5 = ['GGLLL', 'GLGLL', 'GLLGL', 'GLLLG', 'LGGLL', 'LLGGL', 'LLLGG', 'LGLGL', 'LGLLG', 'LLGLG'];
const check = (twelve) => (10 - [...twelve].reduce((s, c, i) => s + c * (i % 2 ? 3 : 1), 0) % 10) % 10;
// A made-up number: the prefix, nine drawn digits, the check digit.
function madeUp(seed, prefix = '978') { const r = rng(seed); let s = prefix; while (s.length < 12) s += Math.floor(r() * 10); return s + check(s); }
// The 95 modules of a 13-digit code, 1 for a bar.
function bars13(code) {
  const d = [...code].map(Number), left = d.slice(1, 7).map((v, i) => (SETS[d[0]][i] === 'L' ? LEFT : EVEN)[v]);
  return [...('101' + left.join('') + '01010' + d.slice(7).map((v) => RIGHT[v]).join('') + '101')].map(Number);
}
// The 47 modules of a five-digit price add-on.
function bars5(code) {
  const d = [...code].map(Number), sets = SETS5[(3 * (d[0] + d[2] + d[4]) + 9 * (d[1] + d[3])) % 10];
  return [...('1011' + d.map((v, i) => (sets[i] === 'L' ? LEFT : EVEN)[v]).join('01'))].map(Number);
}

// ---- The scene. ----
// A cover: a mid-grey ground; with text, rows of dashes like lines of print; with stripes, a block of even stripes
// (a ruled ornament) next to where the label goes, turned as the label is, and a second one turned otherwise.
// On it a white label carrying the code: bars `tall` modules high, the guard bars a little longer, small marks under
// the bars where the digits are printed, and, if asked, a price add-on to the right, set lower as printed ones are.
// o: { w, h, code, c: [x, y] of the code's middle, turn (degrees, clockwise as seen), m (module in pixels), tall,
//      addon, lower (a second code for the lower half of the bars), text, stripes, bare (no label at all),
//      blur, noise, light (uneven), seed }
function shot(o) {
  const { w = 360, h = 480, code, turn = 0, m = 2.5, tall = 50, addon, lower, text, stripes, bare, blur = 0.5, noise = 0.005, light, seed = 1 } = o;
  const [cx, cy] = o.c ?? [w / 2, h / 2], a = turn * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const B = code && bars13(code), B2 = lower && bars13(lower), A = addon && bars5(addon), right = A ? 95 + 9 + 47 + 5 : 95 + 7;
  const local = (u, v) => [((u - cx) * ca + (v - cy) * sa) / m + 47.5, (-(u - cx) * sa + (v - cy) * ca) / m + tall / 2];
  const scene = (u, v) => {
    const [x, y] = local(u, v);
    if (!bare && x >= -11 && x < right && y >= -4 && y < tall + 12) {
      if (B && x >= 0 && x < 95) {
        const k = Math.floor(x), guard = k < 3 || k >= 92 || (k >= 45 && k < 50);
        if (y >= 0 && y < tall) return (B2 && y >= tall / 2 ? B2 : B)[k] ? 0.06 : 0.9;
        if (y >= tall && y < tall + 5 && guard) return B[k] ? 0.06 : 0.9;
        if (y >= tall + 3 && y < tall + 10 && !guard) return hash(Math.floor(x / 1.5), Math.floor(y / 1.5)) > 0.55 ? 0.06 : 0.9;
      }
      if (A && x >= 104 && x < 151) {
        if (y >= 9 && y < tall + 5) return A[Math.floor(x - 104)] ? 0.06 : 0.9;
        if (y >= 0 && y < 7) return hash(Math.floor(x / 1.5), Math.floor(y / 1.5)) > 0.55 ? 0.06 : 0.9;
      }
      return 0.9;
    }
    if (stripes) {
      if (x >= -11 && x < 110 && y >= tall + 16 && y < tall + 40) return Math.floor(x / 2.2) % 2 ? 0.08 : 0.8;
      const p = u * 0.8 + v * 0.6, q = -u * 0.6 + v * 0.8;
      if (p > 40 && p < 150 && q > -60 && q < -20) return Math.floor(p / 3) % 2 ? 0.1 : 0.7;
    }
    if (text && v % 9 < 4 && u > 12 && u < w - 12 && hash(Math.floor(u / 3), Math.floor(v / 9)) > 0.4) return 0.08;
    return 0.42;
  };
  // Each pixel gathers nine points of the scene; the light falls off across the picture if uneven.
  let g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) s += scene(x + (i + 0.5) / 3, y + (j + 0.5) / 3);
    g[y * w + x] = s / 9 * (light ? 0.45 + 0.6 * x / w + 0.25 * Math.cos(3 * y / h) : 1);
  }
  if (blur) {
    const R = Math.ceil(3 * blur), k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * blur * blur))), ks = k.reduce((s, v) => s + v, 0);
    const pass = (src, n, n2, idx) => {
      const out = new Float32Array(src.length);
      for (let j = 0; j < n2; j++) for (let i = 0; i < n; i++) { let s = 0; for (let t = -R; t <= R; t++) s += k[t + R] * src[idx(Math.max(0, Math.min(n - 1, i + t)), j)]; out[idx(i, j)] = s / ks; }
      return out;
    };
    g = pass(pass(g, w, h, (i, j) => j * w + i), h, w, (i, j) => i * w + j);
  }
  const p = picture(w, h), r = rng(seed), tint = [1, 0.96, 0.88];
  for (let i = 0; i < g.length; i++) for (let c = 0; c < 3; c++) p.d[i * 3 + c] = Math.min(1, Math.max(0, tint[c] * g[i] + noise * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())));
  // Where the bars' four corners truly are, in the code's own reading order: top left, top right, bottom right,
  // bottom left.
  const corner = (x, y) => [cx + ((x - 47.5) * ca - (y - tall / 2) * sa) * m, cy + ((x - 47.5) * sa + (y - tall / 2) * ca) * m];
  return { p, corners: [corner(0, 0), corner(95, 0), corner(95, tall), corner(0, tall)] };
}
const reads = (o, note = '') => {
  const f = findBarcode(shot(o).p);
  assert.ok(f, `nothing found ${note}`);
  assert.equal(f.digits, o.code, note);
  assert.equal(f.unsure, false, `unsure ${note}`);
  return f;
};

test('the made-up numbers are well formed, and the drawing follows the standard', () => {
  const code = madeUp(1);
  assert.match(code, /^978\d{10}$/);
  assert.equal(check('400638133393'), 1);   // the worked example of the EAN check sum
  assert.equal(bars13(code).length, 95);
  assert.equal(bars5('51299').length, 47);
  assert.notEqual(madeUp(1), madeUp(2));
});

test('a plain code, upright: the number, that it is an ISBN, four corners, not unsure', () => {
  const code = madeUp(3), f = findBarcode(shot({ code }).p);
  assert.deepEqual(Object.keys(f).sort(), ['at', 'digits', 'isbn', 'unsure']);
  assert.equal(f.digits, code);
  assert.equal(f.isbn, true);
  assert.equal(f.unsure, false);
  assert.equal(f.at.length, 4);
});

test('read at any turn', () => {
  for (const [i, turn] of [0, 7, 30, 45, 61, 90, 118, 135, 163, 180, 202, 225, 270, 299, 315, 352].entries()) {
    const code = madeUp(100 + i, i % 2 ? '979' : '978');
    assert.equal(reads({ code, turn, seed: i }, `at ${turn}°`).isbn, true);
  }
});

test('read small and large: modules of 1.5 to 5 pixels', () => {
  for (const [i, m] of [1.5, 1.7, 2, 3].entries()) for (const turn of [0, 23, 90, 247]) reads({ code: madeUp(200 + i), m, turn, seed: i }, `module ${m} px at ${turn}°`);
  for (const [i, m] of [4, 5].entries()) for (const turn of [0, 38, 90]) reads({ w: 600, h: 800, code: madeUp(210 + i), m, turn }, `module ${m} px at ${turn}°`);
});

test('read through blur', () => {
  for (const [i, [m, blur]] of [[2.5, 1], [2.5, 1.5], [2, 1.2], [1.5, 0.8], [3, 2]].entries()) for (const turn of [0, 72, 200]) {
    reads({ code: madeUp(300 + i), m, blur, turn, seed: i }, `module ${m} px, blur ${blur} px, at ${turn}°`);
  }
});

test('read through noise', () => {
  for (const [i, [m, noise]] of [[2.5, 0.02], [2.5, 0.04], [2, 0.03], [1.5, 0.015]].entries()) for (const turn of [0, 141, 290]) {
    reads({ code: madeUp(400 + i), m, noise, turn, seed: 7 * i + 1 }, `module ${m} px, noise ${noise}, at ${turn}°`);
  }
});

test('read under uneven light, with blur and noise together', () => {
  for (const [i, turn] of [0, 55, 180, 262].entries()) reads({ code: madeUp(500 + i), m: 2, turn, light: true, blur: 0.9, noise: 0.015, seed: i }, `at ${turn}°`);
});

test('read off centre, near the border of the picture', () => {
  reads({ code: madeUp(600), m: 1.6, c: [95, 70], turn: 12 }, 'top left');
  reads({ code: madeUp(601), m: 1.6, c: [270, 400], turn: 190 }, 'bottom right');
});

test('a price add-on beside the code is not taken for it', () => {
  for (const [i, turn] of [0, 33, 90, 180, 251].entries()) for (const m of [1.5, 2.2]) {
    reads({ code: madeUp(700 + i), addon: String(51000 + 733 * i).slice(0, 5), m, turn, c: [180 - 20 * Math.cos(turn * Math.PI / 180), 240 - 20 * Math.sin(turn * Math.PI / 180)], seed: i }, `module ${m} px at ${turn}°`);
  }
});

test('an add-on alone is not a code', () => {
  for (const turn of [0, 120]) assert.equal(findBarcode(shot({ addon: '51299', turn, m: 2.5 }).p), null);
});

test('print and ruled stripes around the code do not disturb it', () => {
  for (const [i, turn] of [0, 15, 90, 143, 180, 270, 322].entries()) {
    reads({ code: madeUp(800 + i), m: 2, turn, text: true, stripes: true, seed: i }, `at ${turn}°`);
    reads({ code: madeUp(820 + i), addon: '90000', m: 1.5, turn, c: [165, 225], text: true, stripes: true, light: true, noise: 0.01, seed: i }, `with add-on, at ${turn}°`);
  }
});

test('the corners are the bars\' corners, in the code\'s own reading order, whatever the turn', () => {
  for (const [i, turn] of [0, 90, 180, 270, 37, 205].entries()) {
    const code = madeUp(900 + i), s = shot({ code, turn, m: 2.5, addon: i % 2 ? '12345' : undefined, c: [170, 240] }), f = findBarcode(s.p);
    assert.equal(f.digits, code);
    for (const [k, [x, y]] of s.corners.entries()) {
      const gap = Math.hypot(f.at[k][0] - x, f.at[k][1] - y);
      assert.ok(gap < 5, `at ${turn}°, corner ${k}: ${gap.toFixed(1)} px from where it is`);
    }
  }
});

test('a 13-digit code that is not a book\'s is read, and not called an ISBN', () => {
  const code = madeUp(1000, '750'), f = reads({ code, turn: 20 });
  assert.equal(f.isbn, false);
});

test('a code whose check digit is misprinted is never called an ISBN, nor sure', () => {
  for (const turn of [0, 100]) {
    const good = madeUp(1100), bad = good.slice(0, 12) + (Number(good[12]) + 3) % 10, f = findBarcode(shot({ code: bad, turn }).p);
    assert.ok(f === null || (f.isbn === false && f.unsure === true), JSON.stringify(f));
  }
});

test('scan lines that disagree: two different codes, one over the other, come out unsure', () => {
  for (const turn of [0, 64]) {
    const code = madeUp(1200), lower = madeUp(1201), f = findBarcode(shot({ code, lower, turn }).p);
    assert.ok(f, 'nothing found');
    assert.equal(f.unsure, true);
    assert.ok(f.digits === code || f.digits === lower, f.digits);
  }
});

test('too little of the bars left for several lines to agree: unsure or nothing, never a sure wrong number', () => {
  for (const [i, tall] of [1.5, 3, 5].entries()) {
    const code = madeUp(1300 + i), f = findBarcode(shot({ code, tall, m: 2, turn: 10 * i }).p);
    assert.ok(f === null || f.unsure || f.digits === code, JSON.stringify(f));
  }
});

test('no code in the picture: nothing', () => {
  const none = (o, note) => assert.equal(findBarcode(shot(o).p), null, note);
  none({ bare: true, noise: 0 }, 'a plain cover');
  none({ bare: true, noise: 0.05 }, 'a noisy plain cover');
  none({ bare: true, text: true }, 'print');
  none({ bare: true, text: true, stripes: true, light: true, noise: 0.02 }, 'print and ruled stripes');
  for (const turn of [0, 45, 90, 200]) none({ bare: true, stripes: true, turn, blur: 1 }, `ruled stripes at ${turn}°`);
  none({ noise: 0.01 }, 'an empty label');
});

test('stripes drawn at random are not read as codes', () => {
  // Bars of 1 to 4 modules at random, between quiet margins as a code has them: 40 of them, turned every way.
  for (let k = 0; k < 40; k++) {
    const r = rng(5000 + k), w = 360, h = 480, m = 1.5 + 2 * r(), a = 2 * Math.PI * r(), ca = Math.cos(a), sa = Math.sin(a), n = 95;
    const bars = []; while (bars.length < n) { const run = 1 + Math.floor(r() * 4), v = bars.length ? 1 - bars[bars.length - 1] : 1; for (let i = 0; i < run && bars.length < n; i++) bars.push(v); }
    const p = picture(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const lx = ((x + 0.5 - w / 2) * ca + (y + 0.5 - h / 2) * sa) / m + n / 2, ly = (-(x + 0.5 - w / 2) * sa + (y + 0.5 - h / 2) * ca) / m;
      const v = Math.abs(ly) < 25 && lx >= -10 && lx < n + 10 ? (lx >= 0 && lx < n && bars[Math.floor(lx)] ? 0.06 : 0.9) : 0.42;
      for (let c = 0; c < 3; c++) p.d[(y * w + x) * 3 + c] = v;
    }
    assert.equal(findBarcode(p), null, `random stripes ${k}`);
  }
});

test('never throws: pictures too small to hold anything, all black, all white', () => {
  for (const [w, h] of [[1, 1], [2, 7], [10, 10], [40, 3], [64, 64]]) for (const v of [0, 0.5, 1]) {
    const p = picture(w, h); p.d.fill(v);
    assert.equal(findBarcode(p), null);
  }
});

test('a 600 x 800 picture takes well under a second', () => {
  const code = madeUp(1400), { p } = shot({ w: 600, h: 800, code, m: 2, turn: 27, addon: '51999', text: true, stripes: true, light: true, noise: 0.01 });
  findBarcode(p);   // once to warm up
  const t0 = performance.now(), f = findBarcode(p), ms = performance.now() - t0;
  assert.equal(f.digits, code);
  assert.equal(f.unsure, false);
  assert.ok(ms < 1000, `${ms.toFixed(0)} ms`);
});
