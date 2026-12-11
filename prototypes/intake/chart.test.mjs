// node --test chart.test.mjs : made-up charts (invented colours, no real chart's table) on a made-up board.
import test from 'node:test'; import assert from 'node:assert/strict';
import { picture, homography } from './colour.js';
import { findChart, findGrids, fitColour, orientations, merge, localChange } from './chart.js';

const W = 400, H = 300, ORDER = ['gain', 'matrix', 'matrix+curve', 'curve+root-polynomial'], DARK = [0.03, 0.03, 0.03];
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
// A made-up phone look: colours pushed 30% further from grey, then a mild tone curve; nothing above full.
const look = (c) => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((v) => Math.min(Math.max(l + 1.3 * (v - l), 0) ** 0.9, 1)); };
function inverse(M) {
  const [[a, b, c], [d, e, f], [g, h, i]] = M, A = e * i - f * h, B = c * h - b * i, C = b * f - c * e, det = a * A + d * B + g * C;
  return [[A / det, B / det, C / det], [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det], [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]];
}
const through = (M, u, v) => { const z = M[2][0] * u + M[2][1] * v + M[2][2]; return [(M[0][0] * u + M[0][1] * v + M[0][2]) / z, (M[1][0] * u + M[1][1] * v + M[1][2]) / z]; };

// The board with a ruler-like strip near the bottom and whatever is laid on it. A chart (`tab` and what goes with it,
// and any further ones in `more`) has squares `pitch` pixels apart with a gap between them and a rim round the grid;
// it is turned, and its far side is a little smaller (perspective); with `mark`, every square carries a small pale
// mark, as a key its letter. `spots` are loose discs. `glint` is a bulb's shine: a soft blob of added light.
function scene({ tab, more = [], w = W, h = H, fine = 3, fall = 0.25, noise = 0.004, seed = 1, glint, spots = [], ...first }) {
  const p = picture(w, h), { bell } = chance(seed), edge = 0.3;
  const charts = [...(tab ? [{ tab, ...first }] : []), ...more].map(({ tab: t, pitch = 30, turn = 12, gap = 0.16, rim = DARK, centre = [w / 2, 0.45 * h], mark = false }) => {
    const rows = t.length, cols = t[0].length, a = (turn * Math.PI) / 180, hw = ((cols + 2 * edge) * pitch) / 2, hh = ((rows + 2 * edge) * pitch) / 2;
    const M = homography([[-0.96, -1], [0.96, -1], [1, 1], [-1, 1]].map(([x, y]) => [centre[0] + x * hw * Math.cos(a) - y * hh * Math.sin(a), centre[1] + x * hw * Math.sin(a) + y * hh * Math.cos(a)]));
    const place = (c, r) => through(M, (c + edge) / (cols + 2 * edge), (r + edge) / (rows + 2 * edge));
    return { tab: t, rows, cols, gap, rim, mark, pitch, back: inverse(M), place, corners: [[0, 0], [cols, 0], [cols, rows], [0, rows]].map(([c, r]) => place(c, r)) };
  });
  const fallAt = (x, y) => 1 - fall * (((x - 0.375 * w) / (0.5 * w)) ** 2 + ((y - h / 3) / (0.5 * w)) ** 2);
  const glintAt = (x, y) => (glint ? glint.peak * Math.exp(-((x - glint.x) ** 2 + (y - glint.y) ** 2) / (2 * glint.r ** 2)) : 0);
  const colourAt = (x, y) => {
    for (const { tab: t, rows, cols, gap, rim, mark, back } of charts) {
      const [u, v] = through(back, x, y);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const gc = u * (cols + 2 * edge) - edge, gr = v * (rows + 2 * edge) - edge, c = Math.floor(gc), r = Math.floor(gr), fc = gc - c, fr = gr - r;
      if (c < 0 || c >= cols || r < 0 || r >= rows || Math.abs(fc - 0.5) > 0.5 - gap / 2 || Math.abs(fr - 0.5) > 0.5 - gap / 2) return rim;
      return mark && fc > 0.25 && fc < 0.42 && fr > 0.25 && fr < 0.42 ? [0.7, 0.7, 0.7] : t[r][c];
    }
    for (const s of spots) if (Math.hypot(x - s.x, y - s.y) < s.r) return s.colour;
    // The ruler: a pale strip with a short dark mark every 4 pixels and a full one every 20.
    if (y >= 274 && y < 290 && x >= 30 && x < 370) return (x - 30) % 4 < 1.5 && (y < 282 || (x - 30) % 20 < 1.5) ? [0.05, 0.05, 0.05] : [0.75, 0.72, 0.6];
    return [0.4, 0.4, 0.4];
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const m = [0, 0, 0];
    for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) { const c = colourAt(x + (i + 0.5) / fine, y + (j + 0.5) / fine); for (let k = 0; k < 3; k++) m[k] += c[k] / (fine * fine); }
    const f = fallAt(x + 0.5, y + 0.5), g = glintAt(x + 0.5, y + 0.5);
    p.d.set(look(m.map((v) => (v + g) * f)).map((v) => Math.min(Math.max(v + noise * bell(), 0), 1)), (y * w + x) * 3);
  }
  return { p, charts, fallAt, glintAt };
}
// A grid found matches the k-th chart of the scene: its size, its corners, and every square's colour as the phone
// showed it; and, there being no shine and nothing out of view, no square is bad and no side is cut.
function assertRead(block, sc, k = 0) {
  const laid = sc.charts[k];
  assert.ok(block, 'a chart is found');
  assert.deepEqual([block.rows, block.cols], [laid.rows, laid.cols]);
  block.corners.forEach((q, i) => assert.ok(Math.hypot(q[0] - laid.corners[i][0], q[1] - laid.corners[i][1]) < Math.max(2, laid.pitch / 12), `corner ${i}: ${q} for ${laid.corners[i]}`));
  assert.deepEqual(block.cut, []);
  for (const s of block.squares) {
    const f = sc.fallAt(s.at[0], s.at[1]), want = look(laid.tab[s.r][s.c].map((v) => v * f));
    s.rgb.forEach((v, ch) => assert.ok(Math.abs(v - want[ch]) < 0.01, `square ${s.r},${s.c} channel ${ch}: ${v} for ${want[ch]}`));
    assert.ok(s.spread < 0.02);
    assert.equal(s.bad, null, `square ${s.r},${s.c}`);
  }
}
const meanErr = (got, truth) => got.reduce((s, g, i) => s + Math.hypot(g[0] - truth[i][0], g[1] - truth[i][1], g[2] - truth[i][2]) / Math.hypot(...truth[i]), 0) / got.length;
const noisy = (list, seed, noise = 0.002) => { const { bell } = chance(seed); return list.map((c) => c.map((v) => v + noise * bell())); };

test('a 4x6 chart, turned 12 degrees under uneven light, is found and every square read', () => {
  const tab = table(4, 6, 11), sc = scene({ tab, pitch: 34 });
  assertRead(findChart(sc.p), sc);
});
test('a 10x14 chart of small squares is found and every square read', () => {
  const tab = table(10, 14, 12), sc = scene({ tab, pitch: 17, turn: -9 });
  assertRead(findChart(sc.p), sc);
});
test('a 2x3 chart with white gaps, turned the other way, is found though the ruler has more cells', () => {
  const tab = table(2, 3, 13), sc = scene({ tab, pitch: 50, turn: -18, rim: [0.85, 0.85, 0.85] });
  assertRead(findChart(sc.p), sc);
});
test('a square the colour of the gap round it is still read at its place', () => {
  const tab = table(4, 6, 14); tab[1][2] = [0.03, 0.03, 0.03]; tab[3][5] = [0.03, 0.03, 0.03];
  const sc = scene({ tab, pitch: 34 });
  assertRead(findChart(sc.p), sc);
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
  assert.ok(way.plausible);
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

test('squares only 6 pixels apart are found, the picture being searched at double size too', () => {
  const sc = scene({ tab: table(10, 14, 101), pitch: 6, noise: 0.002 }), chart = findChart(sc.p);
  assert.deepEqual([chart.rows, chart.cols], [10, 14]);
  for (const s of chart.squares) { const f = sc.fallAt(s.at[0], s.at[1]), want = look(sc.charts[0].tab[s.r][s.c].map((v) => v * f)); s.rgb.forEach((v, ch) => assert.ok(Math.abs(v - want[ch]) < 0.03, `square ${s.r},${s.c}: ${v} for ${want[ch]}`)); }
});
test('a chart of 64-pixel squares in a 1600x1200 picture is found, quickly, and read at full size', () => {
  const sc = scene({ tab: table(10, 14, 102), pitch: 64, w: 1600, h: 1200, fine: 1 }), t0 = performance.now(), chart = findChart(sc.p), took = performance.now() - t0;
  assertRead(chart, sc);
  assert.ok(took < 2000, `took ${took} ms`);
});
test('a chart partly out of view is given as far as seen, with the side it is cut at', () => {
  // A whole column out of view: the rest reads as a smaller grid, which must not pass for the whole chart.
  const tab = table(4, 6, 103), sc = scene({ tab, pitch: 34, centre: [70, 135] }), chart = findChart(sc.p);
  assert.deepEqual([chart.rows, chart.cols, chart.cut], [4, 5, ['left']]);
  for (const s of chart.squares) { const f = sc.fallAt(s.at[0], s.at[1]), want = look(tab[s.r][s.c + 1].map((v) => v * f)); s.rgb.forEach((v, ch) => assert.ok(Math.abs(v - want[ch]) < 0.01)); }
  assert.equal(orientations(chart, tab).plausible, false);
  // The edge running through a column, and through a row at the top: the squares it cuts are bad.
  const part = findChart(scene({ tab, pitch: 34, centre: [86, 135] }).p), high = findChart(scene({ tab, pitch: 34, centre: [200, 40] }).p);
  assert.deepEqual(part.cut, ['left']);
  assert.ok(part.squares.some((s) => s.bad === 'cut') && part.squares.every((s) => (s.bad === 'cut') === (s.c === 0 && s.at[0] < 14)), `${part.squares.filter((s) => s.bad).map((s) => [s.r, s.c, s.bad, s.at[0]])}`);
  assert.deepEqual(high.cut, ['top']);
});
test('a grid with a row of larger grey squares beside it: both are given, and fitted together', () => {
  const tab = table(4, 6, 104), greys = [[0.09, 0.2, 0.4, 0.7].map((v) => [v, v, v])];
  const sc = scene({ tab, pitch: 26, turn: 6, centre: [200, 100], fall: 0, more: [{ tab: greys, pitch: 40, turn: 6, centre: [190.4, 191.5] }] }), chart = findChart(sc.p);
  assert.equal(chart.blocks.length, 2);
  assertRead(chart, sc, 0); assertRead(chart.blocks[0], sc, 0); assertRead(chart.blocks[1], sc, 1);
  const way = orientations(chart, [tab, greys]);
  assert.deepEqual(way.ways, [{ block: 0, turn: 0, mirrored: false }, { block: 1, turn: 0, mirrored: false }]);
  assert.ok(way.fit.used === 28 && way.plausible && way.fit.looError < 0.01, `${way.fit.model} ${way.fit.looError}`);
});
test('a chart of two panels: both are given, each matched to its own table', () => {
  const one = table(3, 4, 105), two = table(3, 4, 106);
  const sc = scene({ tab: one, pitch: 30, turn: 8, centre: [110, 135], fall: 0, more: [{ tab: two, pitch: 30, turn: 5, centre: [290, 140] }] }), chart = findChart(sc.p);
  assert.equal(chart.blocks.length, 2);
  const [left, right] = [...chart.blocks].sort((a, b) => a.corners[0][0] - b.corners[0][0]);
  assertRead(left, sc, 0); assertRead(right, sc, 1);
  // The tables handed over in the other order, and the second panel's listed upside down.
  const way = orientations(chart, [[...two].reverse().map((row) => [...row].reverse()), one]);
  assert.deepEqual(way.ways.map((x) => [chart.blocks[x.block], x.turn, x.mirrored]), [[right, 180, false], [left, 0, false]]);
  assert.ok(way.fit.used === 24 && way.plausible && way.fit.looError < 0.01, `${way.fit.looError}`);
});
test('discs lying about in no order are no chart', () => {
  const { one } = chance(107), at = [[60, 50], [130, 70], [215, 40], [300, 85], [345, 160], [250, 150], [170, 135], [85, 140], [120, 215], [205, 225], [290, 230]];
  assert.equal(findChart(scene({ spots: at.map(([x, y]) => ({ x, y, r: 13, colour: [0.1 + 0.5 * one(), 0.1 + 0.5 * one(), 0.1 + 0.5 * one()] })) }).p), null);
});

// A bulb's shine on a glossy chart, strong enough to cut the squares under it off at full.
const SHINE = { x: 262, y: 118, r: 20, peak: 2 };
test('squares under a shine are marked bad and left out, and the correction is still right', () => {
  const tab = table(4, 6, 108), sc = scene({ tab, pitch: 34, fall: 0, glint: SHINE }), chart = findChart(sc.p);
  assert.deepEqual([chart.rows, chart.cols], [4, 6]);
  for (const s of chart.squares) {
    const added = sc.glintAt(s.at[0], s.at[1]);
    if (added > 0.02) assert.ok(s.bad, `square ${s.r},${s.c} has ${added} of shine`);
    if (added < 0.0001) assert.equal(s.bad, null, `square ${s.r},${s.c}`);
  }
  const bad = chart.squares.filter((s) => s.bad);
  assert.ok(bad.some((s) => s.bad === 'clipped') && bad.length >= 4 && bad.length <= 12, `${bad.map((s) => s.bad)}`);
  const way = orientations(chart, tab), good = chart.squares.filter((s) => !s.bad), truth = good.map((s) => tab[s.r][s.c]);
  assert.equal(way.fit.used, good.length);
  assert.ok(way.plausible && meanErr(good.map((s) => way.fit.apply(s.rgb)), truth) < 0.01);
  // Judged on colours the fit has not seen; and against a fit that took the spoilt squares too.
  const fresh = table(5, 8, 23).flat(), blind = fitColour(chart.squares.map((s) => s.rgb), chart.squares.map((s) => tab[s.r][s.c]));
  const after = meanErr(fresh.map(look).map(way.fit.apply), fresh), spoilt = meanErr(fresh.map(look).map(blind.apply), fresh);
  assert.ok(after < 0.02 && spoilt > 3 * after, `after ${after}, with the spoilt squares ${spoilt}`);
});
test('a faint veil of shine, cutting nothing off, is seen in the gaps', () => {
  const tab = table(4, 6, 108), sc = scene({ tab, pitch: 34, fall: 0, glint: { x: 262, y: 118, r: 30, peak: 0.15 } }), chart = findChart(sc.p);
  const bad = chart.squares.filter((s) => s.bad), way = orientations(chart, tab), fresh = table(5, 8, 23).flat();
  assert.ok(bad.length >= 6 && bad.every((s) => s.bad === 'glare') && chart.squares.every((s) => s.bad || sc.glintAt(s.at[0], s.at[1]) < 0.04), `${bad.length} bad`);
  assert.ok(way.plausible && meanErr(fresh.map(look).map(way.fit.apply), fresh) < 0.02);
});
test('a square that does not fit the rest (a shadow on it, say) is dropped from the fit', () => {
  const truth = table(4, 6, 111).flat(), read = noisy(truth.map(look), 112);
  read[7] = read[7].map((v) => v * 0.6);
  const fit = fitColour(read, truth), fresh = table(5, 8, 23).flat();
  assert.deepEqual([fit.dropped, fit.used], [[7], 23]);
  assert.ok(meanErr(fresh.map(look).map(fit.apply), fresh) < 0.01);
});
test('the chart put down a second time, turned half round, fills the squares the shine spoilt', () => {
  const tab = table(4, 6, 108), turned = [...tab].reverse().map((row) => [...row].reverse());
  const first = findChart(scene({ tab, pitch: 34, fall: 0, glint: SHINE }).p), second = findChart(scene({ tab: turned, pitch: 34, fall: 0, glint: SHINE, centre: [150, 150], seed: 2 }).p);
  const both = merge([first, second]), filled = both.squares.filter((s) => s.from);
  assert.equal(filled.length, first.squares.filter((s) => s.bad).length);
  assert.ok(filled.length >= 4 && both.squares.every((s) => !s.bad) && both.blocks[0].squares.every((s) => !s.bad));
  for (const s of both.squares) look(tab[s.r][s.c]).forEach((v, ch) => assert.ok(Math.abs(s.rgb[ch] - v) < 0.01, `square ${s.r},${s.c}`));
  assert.equal(orientations(both, tab).fit.used, 24);
});

test('a keyboard (keys all one grey, each with a mark) is not taken for a chart', () => {
  const keys = Array.from({ length: 4 }, () => new Array(10).fill([0.2, 0.2, 0.21])), sc = scene({ tab: keys, pitch: 30, turn: 4, mark: true, rim: [0.08, 0.08, 0.08] });
  assert.equal(findChart(sc.p), null);
  const grids = findGrids(sc.p);
  assert.ok(grids.length && grids[0].rows === 4 && grids[0].cols === 10, 'the grid itself is seen');
  assert.ok(grids[0].doubts.includes('marks inside the squares') && grids[0].doubts.includes('squares too alike'), `${grids[0].doubts}`);
  assert.equal(orientations(grids[0], table(4, 10, 109)).plausible, false);
});
test('a cover tiled in two colours is not taken for a chart, and no table fits it', () => {
  const tiles = Array.from({ length: 4 }, (_, r) => Array.from({ length: 6 }, (_, c) => ((r + c) % 2 ? [0.5, 0.2, 0.15] : [0.15, 0.3, 0.5]))), sc = scene({ tab: tiles, pitch: 34 });
  assert.equal(findChart(sc.p), null);
  const grids = findGrids(sc.p);
  assert.deepEqual(grids[0].doubts, ['squares too alike', 'too few hues and greys']);
  const way = orientations(grids[0], table(4, 6, 110));
  assert.ok(!way.plausible && way.fit.looError > 0.3, `${way.fit.looError}`);
});
