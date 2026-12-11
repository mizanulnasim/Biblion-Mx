// node --test stack.test.mjs : a made-up board with rulers and a made-up page, photographed at two focus settings.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture } from './colour.js';
import { sharpness, scoreOf, align, stack } from './stack.js';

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
const cover = (u, v) => (within(u, v, BOOK) ? 1 : 0);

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
function grey(a, noise = 0, seed = 1) {
  const p = picture(W, H), r = rng(seed);
  for (let i = 0; i < a.length; i++) for (let c = 0; c < 3; c++) p.d[i * 3 + c] = a[i] + noise * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  return p;
}
const mix = (under, over, alpha) => under.map((v, i) => v * (1 - alpha[i]) + over[i] * alpha[i]);

// Frame A is focused on the board: the page above it is soft, and its soft edge spreads over the board beside it.
// Frame B is focused on the page: the board is soft, the page's edge is crisp and hides the board under it; refocusing
// has made the view a little larger and nudged it.
const cov = fallen(cover), truth = grey(mix(render(board), render(page), cov));
const softCov = blurred(cov), A = grey(mix(render(board), blurred(render(page).map((v, i) => v * cov[i])).map((v, i) => v / Math.max(softCov[i], 1e-6)), softCov), NOISE, 11);
const B = grey(mix(blurred(render(board, SCALE, DX, DY)), render(page, SCALE, DX, DY), fallen(cover, SCALE, DX, DY)), NOISE, 12);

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
  const picked = (m, k) => { let n = 0, t = 0; for (let i = 0; i < m.length; i++) if (m[i]) { t++; if (S.from[i] === k) n++; } return n / t; };
  // The plain patch is left out: no frame is sharper there, so neither is rightly the source.
  const marked = onBoard.map((v, i) => v & (within(i % W, Math.floor(i / W), FLAT, -8) ? 0 : 1));
  assert.ok(picked(marked, 0) > 0.98 && picked(onPage, 1) > 0.98, `board from A ${picked(marked, 0).toFixed(3)}, page from B ${picked(onPage, 1).toFixed(3)}`);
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
