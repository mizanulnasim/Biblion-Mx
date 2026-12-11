// node --test chart.test.mjs : made-up charts (invented colours, no real chart's table) on a made-up board.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture, homography } from './colour.js';
import { findChart, fitColour, orientations, localChange } from './chart.js';

const W = 400, H = 300, ORDER = ['gain', 'matrix', 'matrix+curve', 'curve+root-polynomial'];
// Repeatable chance, so a failure can be met again.
function chance(seed) {
  let s = seed;
  const one = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  return { one, bell: () => Math.sqrt(-2 * Math.log(one() + 1e-12)) * Math.cos(2 * Math.PI * one()) };
}
// An invented table: any brightness from dark to light, each channel between half and one and a half times it.
function table(rows, cols, seed) {
  const { one } = chance(seed);
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => { const l = 0.06 + 0.44 * one(); return [l * (0.5 + one()), l * (0.5 + one()), l * (0.5 + one())]; }));
}
// A made-up phone look: colours pushed 30% further from grey, then a mild tone curve.
const look = (c) => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((v) => Math.max(l + 1.3 * (v - l), 0) ** 0.9); };
const fallAt = (x, y, fall) => 1 - fall * (((x - 150) / 200) ** 2 + ((y - 100) / 200) ** 2);
function inverse(M) {
  const [[a, b, c], [d, e, f], [g, h, i]] = M, A = e * i - f * h, B = c * h - b * i, C = b * f - c * e, det = a * A + d * B + g * C;
  return [[A / det, B / det, C / det], [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det], [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]];
}
const through = (M, u, v) => { const z = M[2][0] * u + M[2][1] * v + M[2][2]; return [(M[0][0] * u + M[0][1] * v + M[0][2]) / z, (M[1][0] * u + M[1][1] * v + M[1][2]) / z]; };

// The board with a ruler-like strip along the bottom and, if a table is given, a chart: squares `pitch` pixels apart
// with a gap between them and a rim round the grid, turned, its far side a little smaller (perspective).
function scene({ tab, pitch = 30, turn = 12, gap = 0.16, rim = [0.03, 0.03, 0.03], fall = 0.25, noise = 0.004, seed = 1 }) {
  const p = picture(W, H), { bell } = chance(seed), rows = tab ? tab.length : 0, cols = tab ? tab[0].length : 0, edge = 0.3;
  const a = (turn * Math.PI) / 180, hw = ((cols + 2 * edge) * pitch) / 2, hh = ((rows + 2 * edge) * pitch) / 2;
  const M = homography([[-0.96, -1], [0.96, -1], [1, 1], [-1, 1]].map(([x, y]) => [200 + x * hw * Math.cos(a) - y * hh * Math.sin(a), 135 + x * hw * Math.sin(a) + y * hh * Math.cos(a)]));
  const back = inverse(M), toUnit = (g, n) => (g + edge) / (n + 2 * edge);
  const colourAt = (x, y) => {
    const [u, v] = tab ? through(back, x, y) : [-1, -1];
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      const gc = u * (cols + 2 * edge) - edge, gr = v * (rows + 2 * edge) - edge, c = Math.floor(gc), r = Math.floor(gr);
      const inside = c >= 0 && c < cols && r >= 0 && r < rows && Math.abs(gc - c - 0.5) < 0.5 - gap / 2 && Math.abs(gr - r - 0.5) < 0.5 - gap / 2;
      return inside ? tab[r][c] : rim;
    }
    // The ruler: a pale strip with a short dark mark every 4 pixels and a full one every 20.
    if (y >= 274 && y < 290 && x >= 30 && x < 370) return (x - 30) % 4 < 1.5 && (y < 282 || (x - 30) % 20 < 1.5) ? [0.05, 0.05, 0.05] : [0.75, 0.72, 0.6];
    return [0.4, 0.4, 0.4];
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const m = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const c = colourAt(x + (i + 0.5) / 3, y + (j + 0.5) / 3); for (let k = 0; k < 3; k++) m[k] += c[k] / 9; }
    const f = fallAt(x + 0.5, y + 0.5, fall);
    p.d.set(look(m.map((v) => v * f)).map((v) => v + noise * bell()), (y * W + x) * 3);
  }
  return { p, corners: [[0, 0], [cols, 0], [cols, rows], [0, rows]].map(([c, r]) => through(M, toUnit(c, cols), toUnit(r, rows))), fall };
}
// The chart found matches the scene: its size, its corners, and every square's colour as the phone showed it.
function assertRead(chart, tab, sc) {
  assert.ok(chart, 'a chart is found');
  assert.deepEqual([chart.rows, chart.cols], [tab.length, tab[0].length]);
  chart.corners.forEach((q, i) => assert.ok(Math.hypot(q[0] - sc.corners[i][0], q[1] - sc.corners[i][1]) < 2, `corner ${i} within 2 pixels`));
  for (const s of chart.squares) {
    const f = fallAt(s.at[0], s.at[1], sc.fall), want = look(tab[s.r][s.c].map((v) => v * f));
    s.rgb.forEach((v, k) => assert.ok(Math.abs(v - want[k]) < 0.01, `square ${s.r},${s.c} channel ${k}: ${v} for ${want[k]}`));
    assert.ok(s.spread < 0.02);
  }
}
const meanErr = (got, truth) => got.reduce((s, g, i) => s + Math.hypot(g[0] - truth[i][0], g[1] - truth[i][1], g[2] - truth[i][2]) / Math.hypot(...truth[i]), 0) / got.length;
const noisy = (list, seed, noise = 0.002) => { const { bell } = chance(seed); return list.map((c) => c.map((v) => v + noise * bell())); };

test('a 4x6 chart, turned 12 degrees under uneven light, is found and every square read', () => {
  const tab = table(4, 6, 11), sc = scene({ tab, pitch: 34 });
  assertRead(findChart(sc.p), tab, sc);
});
test('a 10x14 chart of small squares is found and every square read', () => {
  const tab = table(10, 14, 12), sc = scene({ tab, pitch: 17, turn: -9 });
  assertRead(findChart(sc.p), tab, sc);
});
test('a 2x3 chart with white gaps, turned the other way, is found though the ruler has more cells', () => {
  const tab = table(2, 3, 13), sc = scene({ tab, pitch: 50, turn: -18, rim: [0.85, 0.85, 0.85] });
  assertRead(findChart(sc.p), tab, sc);
});
test('a square the colour of the gap round it is still read at its place', () => {
  const tab = table(4, 6, 14); tab[1][2] = [0.03, 0.03, 0.03]; tab[3][5] = [0.03, 0.03, 0.03];
  const sc = scene({ tab, pitch: 34 });
  assertRead(findChart(sc.p), tab, sc);
});
test('a board with only a ruler strip has no chart', () => {
  assert.equal(findChart(scene({}).p), null);
});

test('the correction undoes the phone look, more finely with 140 squares than with 6', () => {
  const few = table(2, 3, 21).flat(), many = table(10, 14, 22).flat(), fresh = table(5, 8, 23).flat();
  const a = fitColour(noisy(few.map(look), 31), few), b = fitColour(noisy(many.map(look), 32), many);
  assert.ok(ORDER.indexOf(a.model) < ORDER.indexOf(b.model), `${a.model} for 6 squares, ${b.model} for 140`);
  assert.ok(ORDER.indexOf(b.model) >= 2);
  // Judged on colours neither fit has seen.
  const before = meanErr(fresh.map(look), fresh), after = meanErr(fresh.map(look).map(b.apply), fresh);
  assert.ok(before > 0.15 && after < 0.01 && after < before / 30, `before ${before}, after ${after}`);
  assert.ok(meanErr(fresh.map(look).map(a.apply), fresh) < before / 2);
  assert.ok(b.fitError <= b.looError && b.looError < 0.015);
});
test('a look that also pushes one hue alone calls for the hue-selective model, given squares enough', () => {
  const vivid = (c) => { const [r, g, b] = look(c); return [r + 0.5 * Math.max(r - Math.max(g, b), 0), g, b]; };
  const few = table(2, 3, 21).flat(), many = table(10, 14, 22).flat(), fresh = table(5, 8, 23).flat();
  const a = fitColour(noisy(few.map(vivid), 31), few), b = fitColour(noisy(many.map(vivid), 32), many);
  assert.equal(b.model, 'curve+root-polynomial');
  assert.ok(ORDER.indexOf(a.model) < 2, `${a.model} for 6 squares`);
  const before = meanErr(fresh.map(vivid), fresh), after = meanErr(fresh.map(vivid).map(b.apply), fresh);
  assert.ok(after < 0.025 && after < before / 10, `before ${before}, after ${after}`);
});
test('where only the channels\' strengths are off, the plain gain model is kept', () => {
  for (const [rows, cols] of [[2, 3], [4, 6], [10, 14]]) {
    const truth = table(rows, cols, 40 + rows).flat(), fit = fitColour(noisy(truth.map((c) => [c[0] * 1.3, c[1], c[2] * 0.8]), 50 + rows), truth);
    assert.equal(fit.model, 'gain');
    assert.ok(fit.looError < 0.03);
  }
});
test('from picture to correction: chart found, read, and the look undone', () => {
  const tab = table(10, 14, 61), sc = scene({ tab, pitch: 17, fall: 0 }), chart = findChart(sc.p), way = orientations(chart, tab);
  assert.deepEqual([way.turn, way.mirrored], [0, false]);
  const read = chart.squares.map((s) => s.rgb), before = meanErr(read, way.truth), after = meanErr(read.map(way.fit.apply), way.truth);
  assert.ok(after < 0.03 && after < before / 8, `before ${before}, after ${after}`);
});

test('a chart laid turned half round and mirrored is matched to its table', () => {
  const tab = table(4, 6, 71), laid = tab.map((_, r) => tab[3 - r]), sc = scene({ tab: laid, pitch: 34, fall: 0 });
  const chart = findChart(sc.p), way = orientations(chart, tab);
  assert.deepEqual([way.turn, way.mirrored], [180, true]);
  chart.squares.forEach((s, i) => assert.equal(way.truth[i], tab[3 - s.r][s.c]));
});
test('a chart laid a quarter turn round is matched too', () => {
  const tab = table(4, 6, 72), squares = [];
  // Turned clockwise, the table's top left square lies at the top right.
  for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) squares.push({ r, c, rgb: look(tab[3 - c][r]) });
  const way = orientations({ rows: 6, cols: 4, squares }, tab);
  assert.deepEqual([way.turn, way.mirrored], [90, false]);
});

test('a change over the whole picture is no local change; one brightened region is', () => {
  const base = table(4, 6, 81).flat();
  const whole = localChange([noisy(base, 91, 0.0005), noisy(base.map((c) => [c[0] * 1.2, c[1] * 1.1, c[2] * 0.9]), 92, 0.0005), noisy(base.map((c) => c.map((v) => v * 0.7)), 93, 0.0005)]);
  assert.ok(whole.worst < 0.06 && whole.median < 0.01, `worst ${whole.worst}`);
  const part = localChange([noisy(base, 91, 0.0005), noisy(base.map((c, i) => c.map((v) => v * 1.2 * (i % 6 < 2 ? 1.15 : 1))), 94, 0.0005)]);
  assert.ok(part.worst > 0.12 && part.worst < 0.2 && part.median < 0.02, `worst ${part.worst}, median ${part.median}`);
});
