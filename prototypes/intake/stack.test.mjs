// node --test stack.test.mjs : a made-up board with rulers and a made-up page, photographed at two focus settings.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture } from './colour.js';
import { noiseOf, sharpness, scoreOf, align, stack } from './stack.js';

const W = 300, H = 400, NOISE = 0.004, BLUR = 2.5, LENS = 0.7, SCALE = 1.015, DX = 1.3, DY = -0.7;
const BOOK = [110, 90, 250, 290], FLAT = [45, 310, 100, 385];
const within = (u, v, [x0, y0, x1, y1], m = 0) => u >= x0 + m && u < x1 - m && v >= y0 + m && v < y1 - m;
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// The scene, at any point: a speckled grey board with two rulers' tick marks and one plain patch; on it a light page
// with rows of dashes for print.
const board = (u, v) => {
  if (within(u, v, FLAT)) return 0.4;
  if ((v >= 12 && v < 30 && u % 6 < 2) || (u >= 12 && u < 30 && v % 6 < 2)) return 0.08;
  return 0.4 + 0.1 * (hash(Math.floor(u / 2), Math.floor(v / 2)) - 0.5);
};
const page = (u, v) => (v % 5 < 2 && hash(Math.floor(u / 3), Math.floor(v / 5)) > 0.35 ? 0.1 : 0.8);

// A layer as it falls on the sensor when the view is made larger by s about the middle and moved by (dx, dy): each
// pixel gathers nine points of the scene, as a real pixel gathers light over its face.
function fallen(fn, s = 1, dx = 0, dy = 0) {
  const a = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sum += fn(W / 2 + (x + (i + 0.5) / 3 - W / 2 - dx) / s, H / 2 + (y + (j + 0.5) / 3 - H / 2 - dy) / s);
    a[y * W + x] = sum / 9;
  }
  return a;
}
// How much of each pixel the book covers, exactly: a few points per pixel would put its edge a sixth of a pixel out.
function covered(s = 1, dx = 0, dy = 0) {
  const a = new Float32Array(W * H), span = (lo, hi, c, d, i) => Math.max(0, Math.min(i + 1, c + s * (hi - c) + d) - Math.max(i, c + s * (lo - c) + d));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = span(BOOK[0], BOOK[2], W / 2, dx, x) * span(BOOK[1], BOOK[3], H / 2, dy, y);
  return a;
}
function blurred(a, sigma = BLUR) {
  const R = Math.ceil(3 * sigma), k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma))), ks = k.reduce((s, v) => s + v, 0);
  const pass = (src, n, m, idx) => {
    const out = new Float32Array(src.length);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let s = 0; for (let t = -R; t <= R; t++) s += k[t + R] * src[idx(Math.max(0, Math.min(n - 1, i + t)), j)]; out[idx(i, j)] = s / ks; }
    return out;
  };
  return pass(pass(a, W, H, (i, j) => j * W + i), H, W, (i, j) => i * W + j);
}
// Even in focus a phone lens spreads a point over a pixel or so.
const render = (fn, s, dx, dy) => blurred(fallen(fn, s, dx, dy), LENS);
// gain: a frame taken with that much more exposure.
function grey(a, noise = 0, seed = 1, gain = 1) {
  const p = picture(W, H), r = rng(seed);
  for (let i = 0; i < a.length; i++) for (let c = 0; c < 3; c++) p.d[i * 3 + c] = gain * (a[i] + noise * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()));
  return p;
}
const mix = (under, over, alpha) => under.map((v, i) => v * (1 - alpha[i]) + over[i] * alpha[i]);

// One view of the board with something (top) lying on it, the board out of focus by softBoard and the top by softTop.
// A top out of focus is soft at its edge too, and spreads over the board beside it; in focus its edge is crisp and
// hides the board under it.
function shot(top, softBoard, softTop, s, dx, dy) {
  const cov = covered(s, dx, dy), ground = softBoard ? blurred(render(board, s, dx, dy), softBoard) : render(board, s, dx, dy);
  if (!softTop) return mix(ground, render(top, s, dx, dy), cov);
  const softCov = blurred(cov, softTop);
  return mix(ground, blurred(render(top, s, dx, dy).map((v, i) => v * cov[i]), softTop).map((v, i) => v / Math.max(softCov[i], 1e-6)), softCov);
}
// Frame A is focused on the board, frame B on the page; refocusing has made B's view a little larger and nudged it.
const truth = grey(shot(page, 0, 0)), A = grey(shot(page, 0, BLUR), NOISE, 11), B = grey(shot(page, BLUR, 0, SCALE, DX, DY), NOISE, 12);
// The same with a plain speckled card for the book, whose edges can be found to a fraction of a pixel; a third frame
// is focused between the two.
const card = (u, v) => 0.65 + 0.08 * (hash(Math.floor(u / 2) + 7, Math.floor(v / 2) + 3) - 0.5);
const CARD = { scale: 1.02, shot: shot(card, BLUR, 0, 1.02, DX, DY) };
const truth2 = grey(shot(card, 0, 0)), A2 = grey(shot(card, 0, BLUR), NOISE, 41), B2 = grey(CARD.shot, NOISE, 42), C2 = grey(shot(card, 1.2, 1.2, 1.008, -0.6, 0.4), NOISE, 43);

// Parts of the picture: well inside the page, the board well away from it and from the border, a band along the page's
// edge, the inside of the plain patch.
const part = (yes) => { const m = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (yes(x + 0.5, y + 0.5)) m[y * W + x] = 1; return m; };
const onPage = part((u, v) => within(u, v, BOOK, 12)), onBoard = part((u, v) => within(u, v, [0, 0, W, H], 12) && !within(u, v, BOOK, -12));
const edge = part((u, v) => within(u, v, BOOK, -6) && !within(u, v, BOOK, 6)), plain = part((u, v) => within(u, v, FLAT, 4));
const either = onPage.map((v, i) => v | onBoard[i]);
function rms(p, mask, q = truth) {
  let s = 0, n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) for (let c = 0; c < 3; c++) { const d = p.d[i * 3 + c] - q.d[i * 3 + c]; s += d * d; n++; }
  return Math.sqrt(s / n);
}
function spread(p, mask) {
  let s = 0, s2 = 0, n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { const v = p.d[i * 3 + 1]; s += v; s2 += v * v; n++; }
  return { mean: s / n, sd: Math.sqrt(s2 / n - (s / n) ** 2) };
}
const f4 = (v) => v.toFixed(4);
const picked = (from, m, k) => { let n = 0, t = 0; for (let i = 0; i < m.length; i++) if (m[i]) { t++; if (from[i] === k) n++; } return n / t; };
// Where the card's four edges are, to a fraction of a pixel: where the level, averaged along the edge, passes half way
// between the board's and the card's.
function edgesOf(p) {
  const along = (n, lo, hi, idx) => Array.from({ length: n }, (_, i) => { let s = 0; for (let j = lo; j < hi; j++) s += p.d[idx(i, j) * 3 + 1]; return s / (hi - lo); });
  const cross = (prof, near) => {
    const mean = (a, b) => prof.slice(a, b).reduce((s, v) => s + v, 0) / (b - a), mid = (mean(near - 10, near - 5) + mean(near + 5, near + 10)) / 2;
    for (let i = near - 5; i < near + 5; i++) if ((prof[i] - mid) * (prof[i + 1] - mid) <= 0) return i + 0.5 + (mid - prof[i]) / (prof[i + 1] - prof[i]);
    return NaN;
  };
  const cols = along(W, BOOK[1] + 20, BOOK[3] - 20, (i, j) => j * W + i), rows = along(H, BOOK[0] + 20, BOOK[2] - 20, (i, j) => i * W + j);
  return [cross(cols, BOOK[0]), cross(cols, BOOK[2]), cross(rows, BOOK[1]), cross(rows, BOOK[3])];
}
const TRUE_EDGES = edgesOf(truth2);
const edgeGap = (p) => Math.max(...edgesOf(p).map((e, k) => (Number.isFinite(e) ? Math.abs(e - TRUE_EDGES[k]) : Infinity)));
const S = stack([A, B]);

test('the sharper of two frames scores higher, part by part and as a whole', () => {
  const sharp = grey(truth.d.filter((_, i) => i % 3 === 0), NOISE, 21), soft = grey(blurred(truth.d.filter((_, i) => i % 3 === 0), 1.2), NOISE, 22);
  assert.ok(scoreOf(sharp) > 2 * scoreOf(soft), `sharp ${scoreOf(sharp).toExponential(2)} against slightly blurred ${scoreOf(soft).toExponential(2)}`);
  assert.ok(scoreOf(A, onBoard) > 2 * scoreOf(B, onBoard), 'the board is sharper in the frame focused on it');
  assert.ok(scoreOf(B, onPage) > 2 * scoreOf(A, onPage), 'the page is sharper in the frame focused on it');
  assert.equal(sharpness(A).length, W * H);
});
test('noise alone does not look sharp', () => {
  const flat = new Float32Array(W * H).fill(0.4), sharp = scoreOf(A, onBoard);
  for (const n of [NOISE, 5 * NOISE]) { const s = scoreOf(grey(flat, n, 31)); assert.ok(s < 0.01 * sharp, `noise ${n} scores ${s.toExponential(2)}, the sharp board ${sharp.toExponential(2)}`); }
  assert.equal(scoreOf(grey(flat)), 0);
});
test('a refocused frame is fitted: scale to 0.002, shift to 0.3 px, sharp in different places or not', () => {
  const a = align(B, A);
  assert.ok(Math.abs(a.scale - SCALE) < 0.002, `scale ${a.scale.toFixed(5)}, true ${SCALE}`);
  assert.ok(Math.abs(a.dx - DX) < 0.3 && Math.abs(a.dy - DY) < 0.3, `shift ${a.dx.toFixed(3)}, ${a.dy.toFixed(3)}, true ${DX}, ${DY}`);
  assert.ok(rms(a.frame, onPage) < 0.5 * rms(B, onPage), `the page lines up after fitting: ${f4(rms(a.frame, onPage))} from ${f4(rms(B, onPage))}`);
  const back = align(A, B);
  assert.ok(Math.abs(back.scale - 1 / SCALE) < 0.002 && Math.abs(back.dx + DX / SCALE) < 0.3 && Math.abs(back.dy + DY / SCALE) < 0.3, `the other way round: ${back.scale.toFixed(5)}, ${back.dx.toFixed(3)}, ${back.dy.toFixed(3)}`);
  const same = align(A, A);
  assert.ok(Math.abs(same.scale - 1) < 1e-4 && Math.hypot(same.dx, same.dy) < 0.01, 'a frame fits itself as it is');
});
test('the stacked picture is sharp on the board and on the page', () => {
  const e = (m) => [rms(A, m), rms(B, m), rms(S.picture, m)], [aB, bB, sB] = e(onBoard), [aP, bP, sP] = e(onPage), [aE, bE, sE] = e(either);
  const said = `RMS error A / B / stacked: board ${f4(aB)} / ${f4(bB)} / ${f4(sB)}, page ${f4(aP)} / ${f4(bP)} / ${f4(sP)}, both ${f4(aE)} / ${f4(bE)} / ${f4(sE)}`;
  assert.ok(sE < 0.5 * Math.min(aE, bE), `closer to the truth than either frame over both parts. ${said}`);
  assert.ok(sB < 0.3 * bB && sB < 1.5 * aB, `the board is as in the frame focused on it. ${said}`);
  assert.ok(sP < 0.3 * aP && sP < 0.3 * bP, `the page is far closer than in either frame as taken. ${said}`);
  assert.ok(Math.abs(S.scales[1] - SCALE) < 0.002 && S.scales[0] === 1 && S.shifts.length === 2, 'the fits are reported');
  // The plain patch is left out: no frame is sharper there, so neither is rightly the source.
  const marked = onBoard.map((v, i) => v & (within(i % W, Math.floor(i / W), FLAT, -8) ? 0 : 1));
  assert.ok(picked(S.from, marked, 0) > 0.98 && picked(S.from, onPage, 1) > 0.98, `board from A ${picked(S.from, marked, 0).toFixed(3)}, page from B ${picked(S.from, onPage, 1).toFixed(3)}`);
});
test('no seam or halo along the page edge', () => {
  const a = rms(A, edge), b = rms(align(B, A).frame, edge), s = rms(S.picture, edge);
  assert.ok(s <= Math.max(a, b), `RMS error in the band along the edge: A ${f4(a)}, B fitted ${f4(b)}, stacked ${f4(s)}`);
});
test('a plain grey patch stays plain', () => {
  const s = spread(S.picture, plain), a = spread(A, plain);
  assert.ok(s.sd <= a.sd, `spread ${f4(s.sd)}, in one frame ${f4(a.sd)}`);
  assert.ok(Math.abs(s.mean - 0.4) < 0.001, `level ${f4(s.mean)}, true 0.4`);
});
test('a brighter frame is fitted as well, and the stack has one brightness', () => {
  for (const g of [1.15, 1.4]) {
    const bright = grey(CARD.shot, NOISE, 42, g), a = align(bright, A2), T = stack([A2, bright]);
    assert.ok(a.ok && Math.abs(a.scale - CARD.scale) < 0.002 && Math.abs(a.dx - DX) < 0.3 && Math.abs(a.dy - DY) < 0.3, `${g} times brighter: scale ${a.scale?.toFixed(5)}, true ${CARD.scale}; shift ${a.dx?.toFixed(3)}, ${a.dy?.toFixed(3)}, true ${DX}, ${DY}`);
    assert.ok(Math.abs(a.gain * g - 1) < 0.01 && Math.abs(T.gains[1] * g - 1) < 0.01, `${g} times brighter: brought back by ${a.gain?.toFixed(4)}, true ${(1 / g).toFixed(4)}`);
    assert.ok(edgeGap(a.frame) < 0.2 && edgeGap(T.picture) < 0.2, `${g} times brighter: the card's edges are off by ${edgeGap(a.frame).toFixed(3)} px fitted, ${edgeGap(T.picture).toFixed(3)} px stacked`);
    const level = (m) => spread(T.picture, m).mean / spread(truth2, m).mean;
    assert.ok(Math.abs(level(onPage) - 1) < 0.01 && Math.abs(level(onBoard) - 1) < 0.01, `${g} times brighter: card at ${level(onPage).toFixed(4)} and board at ${level(onBoard).toFixed(4)} of their true levels`);
    assert.ok(picked(T.from, onPage, 1) > 0.98, 'the card still comes from the frame focused on it');
  }
});
test('a fit that cannot be trusted moves nothing, and the frame is left out of the stack', () => {
  const flat = new Float32Array(W * H).fill(0.4), stripes = (u, v) => (v % 16 < 8 ? 0.3 : 0.6), checks = (u, v) => ((Math.floor(u / 7) + Math.floor(v / 7)) % 2 ? 0.3 : 0.6);
  const cases = {
    'plain frames with noise': [grey(flat, NOISE, 51), grey(flat, NOISE, 52)],
    'plain frames of different brightness': [grey(flat, NOISE, 51), grey(flat, NOISE, 53, 1.3)],
    'stripes one way only': [grey(render(stripes), NOISE, 54), grey(render(stripes, 1, 3, 0), NOISE, 55)],
    'a view far larger than refocusing makes it': [A, grey(shot(page, 0, BLUR, 1.09, 0, 0), NOISE, 56)],
    'a view moved further than refocusing moves it': [A, grey(shot(page, 0, BLUR, 1, 30, -20), NOISE, 57)],
  };
  for (const [name, [ref, frame]] of Object.entries(cases)) {
    const a = align(frame, ref), T = stack([ref, frame]);
    assert.ok(a.ok === false && typeof a.why === 'string' && a.why, `${name}: refused (${a.why}); would have been scale ${a.scale}, shift ${a.dx}, ${a.dy}`);
    assert.ok(a.scale === 1 && a.dx === 0 && a.dy === 0 && a.gain === 1 && a.frame === frame, `${name}: the frame is not moved (scale ${a.scale}, shift ${a.dx}, ${a.dy})`);
    assert.ok(Number.isFinite(a.residual), `${name}: what is left over is reported`);
    assert.deepEqual(T.leftOut, [1], `${name}: left out of the stack`);
    assert.deepEqual(T.picture.d, ref.d, `${name}: the stack is the first frame alone`);
  }
  // Squares moved by exactly their own width look the same moved either way: any answer must at least line up.
  const ref = grey(render(checks), NOISE, 58), a = align(grey(render(checks, 1, 7, 0), NOISE, 59), ref), all = new Uint8Array(W * H).fill(1);
  assert.ok(!a.ok || rms(a.frame, all, ref) < 0.03, `squares moved by their own width: ${a.ok ? 'fitted' : `refused (${a.why})`}, scale ${a.scale.toFixed(4)}, shift ${a.dx.toFixed(2)}, ${a.dy.toFixed(2)}, off by ${f4(rms(a.frame, all, ref))}`);
  assert.deepEqual(stack([A, B]).leftOut, [], 'a good frame is kept');
});
test('where everything is textured, faintly or strongly, the sharp frame still wins everywhere', () => {
  const rough = (u, v) => 0.4 + (u < W / 2 ? 0.3 : 0.05) * (hash(Math.floor(u / 2), Math.floor(v / 2)) - 0.5);
  const sharp = grey(render(rough), NOISE, 61), soft = grey(blurred(render(rough)), NOISE, 62), T = stack([soft, sharp]);
  const strong = part((u, v) => within(u, v, [0, 0, W / 2, H], 12)), faint = part((u, v) => within(u, v, [W / 2, 0, W, H], 12));
  assert.ok(picked(T.from, strong, 1) > 0.98 && picked(T.from, faint, 1) > 0.98, `taken from the sharp frame: ${picked(T.from, strong, 1).toFixed(3)} of the strong half, ${picked(T.from, faint, 1).toFixed(3)} of the faint half`);
  const clean = grey(render(rough));
  assert.ok(rms(T.picture, faint, clean) < 1.2 * rms(sharp, faint, clean) && rms(T.picture, faint, clean) < 0.7 * rms(soft, faint, clean), `faint half, RMS error: sharp ${f4(rms(sharp, faint, clean))}, soft ${f4(rms(soft, faint, clean))}, stacked ${f4(rms(T.picture, faint, clean))}`);
  // Two frames of one view scored against each other share one noise level, measured from both.
  const noise = noiseOf([sharp, soft]), s = scoreOf(sharp, faint, noise), b = scoreOf(soft, faint, noise);
  assert.ok(s > 2 * b && s > 0, `scored with the noise of both, the faint half has ${s.toExponential(2)} sharp, ${b.toExponential(2)} soft`);
  assert.equal(sharpness(sharp, noise).length, W * H);
});
test('no frames, or frames of different sizes, are refused in plain words; one frame comes back as it is', () => {
  assert.throws(() => stack([]), /at least one frame/);
  assert.throws(() => stack([A, picture(10, 10)]), /same size/);
  assert.throws(() => align(picture(10, 10), A), /same size/);
  const one = stack([A]);
  assert.ok(one.picture === A && one.from.length === W * H && one.from.every((v) => v === 0));
  assert.deepEqual([one.scales, one.shifts, one.gains, one.leftOut], [[1], [[0, 0]], [1], []]);
});
test('moving a frame by part of a pixel makes nothing darker than black or lighter than white', () => {
  const hard = grey(covered()), a = align(grey(covered(1.01, 0.5, 0.5)), hard);
  let lo = Infinity, hi = -Infinity; for (const v of a.frame.d) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  // White is 1 in the frame as taken, and so the gain found in the frame as fitted.
  assert.ok(a.ok && lo >= 0 && hi <= Math.fround(a.gain) && Math.abs(a.gain - 1) < 0.01, `fitted ${a.ok}, values from ${lo} to ${hi}, gain ${a.gain}`);
});
test('with the same exposure a hard edge stays within 0.1 px, stacking two frames or three', () => {
  const two = stack([A2, B2]), three = stack([A2, B2, C2]);
  assert.ok(edgeGap(two.picture) < 0.1 && edgeGap(three.picture) < 0.1, `the card's edges are off by ${edgeGap(two.picture).toFixed(3)} px with two frames, ${edgeGap(three.picture).toFixed(3)} px with three`);
  assert.deepEqual(three.leftOut, [], 'all three frames are used');
  assert.ok(rms(three.picture, either, truth2) < 0.7 * Math.min(rms(A2, either, truth2), rms(B2, either, truth2)), `RMS error over board and card: A ${f4(rms(A2, either, truth2))}, B ${f4(rms(B2, either, truth2))}, three stacked ${f4(rms(three.picture, either, truth2))}`);
});
