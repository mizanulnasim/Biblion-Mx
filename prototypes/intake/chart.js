// A colour chart on the board at set-up: found, read, and turned into a colour correction.
//
// At set-up, and only then, a colour chart is laid on the grey board. Which chart is not yet known (owner: "a very
// basic one or a very advanced one. I don't know the patch numbers or what they cover yet"), so nothing here knows any
// chart: a chart is any regular grid of flat coloured squares with a darker or lighter gap between them. Its true
// colours come from the maker's table and are handed in by the caller.
//
// Finding goes by shape alone. Every stretch of the picture with no step in it is a piece; the board is one huge piece,
// a ruler a long thin one, and a chart's squares are many solid pieces of one size standing in rows and columns. The
// rows and columns are followed from square to neighbouring square, so a square that was not seen as a piece (one the
// colour of the gap round it) is still read at its place in the grid.
// The correction is as fine as the squares can bear: each model is tried on every square with that square left out of
// the fitting, and a finer model is taken only if it foretells the left-out squares clearly better.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1. A full phone photo should be made smaller first
// (a chart a few hundred pixels across is plenty); the squares are read as medians, so nothing is lost by it.

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
const dot = (k, x) => k.reduce((s, v, i) => s + v * x[i], 0);

// ---- A little linear algebra. ----
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}
// The x that brings rows·x nearest ys, each row counted by its weight. A whisker is added to the diagonal so that
// squares which cannot tell two terms apart (all greys, say) still give an answer and not a division by nothing.
function leastSquares(rows, ys, ws) {
  const n = rows[0].length, A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
  rows.forEach((row, i) => {
    const w2 = ws[i] * ws[i];
    for (let j = 0; j < n; j++) { b[j] += w2 * row[j] * ys[i]; for (let k = 0; k < n; k++) A[j][k] += w2 * row[j] * row[k]; }
  });
  const tr = A.reduce((s, r, j) => s + r[j], 0);
  for (let j = 0; j < n; j++) A[j][j] += 1e-10 * tr + 1e-300;
  return solve(A, b);
}

// ---- Where the picture is flat. ----
// A pixel is flat if it differs from its neighbours by no more than the picture's own grain. The grain is measured
// from the picture (most of it is plain board), so a noisy phone does not break the board into crumbs. Slow light
// fall-off is far below it. The picture is smoothed over 3x3 first, which thins the grain threefold.
function flatMask(p) {
  const { w, h, d } = p, n = w * h, s = new Float32Array(n * 3), step = new Float32Array(n * 2), some = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let t = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += d[(Math.min(Math.max(y + j, 0), h - 1) * w + Math.min(Math.max(x + i, 0), w - 1)) * 3 + c];
    s[(y * w + x) * 3 + c] = t / 9;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    for (let c = 0; c < 3; c++) {
      if (x < w - 1) step[i * 2] = Math.max(step[i * 2], Math.abs(s[i * 3 + c] - s[i * 3 + 3 + c]));
      if (y < h - 1) step[i * 2 + 1] = Math.max(step[i * 2 + 1], Math.abs(s[i * 3 + c] - s[(i + w) * 3 + c]));
    }
    if (i % 7 === 0) some.push(step[i * 2], step[i * 2 + 1]);
  }
  const grain = 0.004 + 6 * median(some), flat = new Uint8Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    const limit = grain + 0.02 * Math.max(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]);
    if (step[i * 2] > limit) flat[i] = flat[i + 1] = 0;
    if (step[i * 2 + 1] > limit) flat[i] = flat[i + w] = 0;
  }
  return flat;
}

// ---- The solid pieces. ----
// Each joined stretch of flat pixels, kept if it is solid and not long: a filled rectangle or disc covers 12 times the
// root of the product of its two spreads, while a frame, a comb or the web of gaps round the squares covers far less.
// A piece cut by the picture's edge is not a whole square.
function solidPieces(flat, w, h) {
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), out = [];
  for (let start = 0; start < w * h; start++) {
    if (!flat[start] || seen[start]) continue;
    let top = 0, n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, cut = false;
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const i = stack[--top], x = i % w, y = (i - x) / w;
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) cut = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && flat[j] && !seen[j]) { seen[j] = 1; stack[top++] = j; }
    }
    if (cut || n < 20) continue;
    const cx = sx / n, cy = sy / n, vxx = sxx / n - cx * cx, vyy = syy / n - cy * cy, vxy = sxy / n - cx * cy;
    const mid = (vxx + vyy) / 2, off = Math.hypot((vxx - vyy) / 2, vxy), long = mid + off, short = mid - off;
    if (short > 0 && long <= 6.25 * short && n > 0.85 * 12 * Math.sqrt(long * short)) out.push({ x: cx + 0.5, y: cy + 0.5, n });
  }
  return out;
}

// ---- From grid places (column, row) to the picture: the best fit through all the squares found. ----
function gridToPicture(got, scale) {
  const rows = [], ys = [];
  for (const { s, i, j } of got) {
    const x = s.x / scale, y = s.y / scale;
    rows.push([i, j, 1, 0, 0, 0, -i * x, -j * x], [0, 0, 0, i, j, 1, -i * y, -j * y]); ys.push(x, y);
  }
  const k = leastSquares(rows, ys, ys.map(() => 1));
  return (c, r) => { const z = k[6] * c + k[7] * r + 1; return [(scale * (k[0] * c + k[1] * r + k[2])) / z, (scale * (k[3] * c + k[4] * r + k[5])) / z]; };
}

// ---- A grid among pieces of one size. ----
// The usual step to the nearest neighbour sideways and to the nearest one up or down gives the two directions of the
// grid (a chart turned past 45° is simply read with rows and columns exchanged; orientations() puts that right). From
// a first square the grid is walked a step at a time, each step taking the length and direction of the one before it,
// so that a slight perspective is followed. The largest grid so walked is the chart.
function gridOf(p, sq) {
  const us = [], vs = [];
  for (const a of sq) {
    let u = null, v = null;
    for (const b of sq) {
      if (b === a) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = dx * dx + dy * dy, across = Math.abs(dx) > Math.abs(dy), sign = (across ? dx : dy) < 0 ? -1 : 1;
      if (across && (!u || d < u.d)) u = { d, st: [sign * dx, sign * dy] };
      if (!across && (!v || d < v.d)) v = { d, st: [sign * dx, sign * dy] };
    }
    if (u) us.push(u.st);
    if (v) vs.push(v.st);
  }
  if (!us.length || !vs.length) return null;
  const u0 = [median(us.map((s) => s[0])), median(us.map((s) => s[1]))], v0 = [median(vs.map((s) => s[0])), median(vs.map((s) => s[1]))];
  const lu = Math.hypot(...u0), lv = Math.hypot(...v0);
  if (Math.max(lu, lv) > 3 * Math.min(lu, lv) || Math.abs(u0[0] * v0[0] + u0[1] * v0[1]) > 0.5 * lu * lv) return null;

  const free = new Set(sq);
  let best = [];
  for (const seed of sq) {
    if (!free.has(seed)) continue;
    const got = [{ s: seed, i: 0, j: 0, u: u0, v: v0 }];
    free.delete(seed);
    for (let k = 0; k < got.length; k++) {
      const g = got[k];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const st = di ? g.u : g.v, sign = di + dj, x = g.s.x + sign * st[0], y = g.s.y + sign * st[1];
        let hit = null, near = 0.3 * Math.hypot(...st);
        for (const s of free) { const dist = Math.hypot(s.x - x, s.y - y); if (dist < near) { near = dist; hit = s; } }
        if (!hit) continue;
        free.delete(hit);
        const now = [sign * (hit.x - g.s.x), sign * (hit.y - g.s.y)];
        got.push({ s: hit, i: g.i + di, j: g.j + dj, u: di ? now : g.u, v: dj ? now : g.v });
      }
    }
    if (got.length > best.length) best = got;
  }
  const i0 = Math.min(...best.map((g) => g.i)), j0 = Math.min(...best.map((g) => g.j));
  for (const g of best) { g.i -= i0; g.j -= j0; }
  const cols = 1 + Math.max(...best.map((g) => g.i)), rows = 1 + Math.max(...best.map((g) => g.j));
  // A chart has at least 2 x 3 squares, and most of them must have been seen as pieces of their own.
  if (Math.min(rows, cols) < 2 || Math.max(rows, cols) < 3 || best.length < 0.6 * rows * cols) return null;
  const at = gridToPicture(best, Math.max(p.w, p.h));
  if (median(best.map((g) => { const q = at(g.i, g.j); return Math.hypot(q[0] - g.s.x, q[1] - g.s.y); })) > 0.2 * Math.min(lu, lv)) return null;

  // Each square is read over the middle half of its place, well clear of the gap and of the blur at its rim.
  const m = Math.min(15, Math.max(3, Math.round(Math.min(lu, lv) / 2))), squares = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const vals = [[], [], []];
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
      const [x, y] = at(c + ((a + 0.5) / m - 0.5) / 2, r + ((b + 0.5) / m - 0.5) / 2);
      const i = (Math.min(Math.max(Math.floor(y), 0), p.h - 1) * p.w + Math.min(Math.max(Math.floor(x), 0), p.w - 1)) * 3;
      for (let k = 0; k < 3; k++) vals[k].push(p.d[i + k]);
    }
    const rgb = vals.map(median);
    squares.push({ r, c, at: at(c, r), rgb, spread: Math.max(...vals.map((v, k) => v.reduce((s, x) => s + Math.abs(x - rgb[k]), 0) / v.length)) });
  }
  // Print, a photograph or a keyboard can stand in rows too, but their places are not flat inside.
  if (squares.filter((s) => s.spread < 0.03).length < 0.8 * squares.length) return null;
  // The corners lie half a step outside the outermost squares' centres: in the middle of the gap round the grid.
  return { rows, cols, corners: [at(-0.5, -0.5), at(cols - 0.5, -0.5), at(cols - 0.5, rows - 0.5), at(-0.5, rows - 0.5)], squares };
}

// The chart in the picture, or null. Rows run down the picture and columns across it; square (0, 0) is the one nearest
// the picture's top left. `spread` is how uneven a square is inside (mean distance from its median, worst channel).
// The pieces are tried a size at a time, the most numerous size first, so that many small things elsewhere (the cells
// between a ruler's marks) cannot hide a chart of few squares.
export function findChart(p) {
  let pieces = solidPieces(flatMask(p), p.w, p.h);
  while (pieces.length >= 4) {
    let alike = [];
    for (const a of pieces) { const g = pieces.filter((b) => b.n > a.n / 1.7 && b.n < a.n * 1.7); if (g.length > alike.length) alike = g; }
    const chart = alike.length >= 4 ? gridOf(p, alike) : null;
    if (chart) return chart;
    pieces = pieces.filter((s) => !alike.includes(s));
  }
  return null;
}

// ---- The correction. ----
// Errors are relative (a share of the true colour), with a small floor so that the darkest squares, where the grain is
// as large as the colour, do not rule the fit. Every fit weighs the squares the same way.
const FLOOR = 0.02;
const size = (t) => Math.hypot(t[0], t[1], t[2]);
const relErr = (a, t) => Math.hypot(a[0] - t[0], a[1] - t[1], a[2] - t[2]) / (size(t) + FLOOR);
const mapFit = (xs, truth, ws) => [0, 1, 2].map((c) => leastSquares(xs, truth.map((t) => t[c]), ws));
// A tone curve through 0 and 1 with two bends, written as a factor on the value so that its logarithm is plain in
// both: a power (which moves the darks) and a slope that only tells near the top (which moves the lights).
const curveTerms = (a) => [Math.log(a), a - 1];
const bend = (q) => (x) => x.map((v, c) => { const a = Math.max(v, 1e-6); return a * Math.exp(dot(q[c], curveTerms(a))); });
// Root-polynomial terms: the mixed roots let one hue be moved without the others, and, unlike plain squares and
// products, they keep a colour's make-up the same when it is only lit brighter.
const rooted = (x) => { const [r, g, b] = x.map((v) => Math.max(v, 0)); return [r, g, b, Math.sqrt(r * g), Math.sqrt(g * b), Math.sqrt(b * r)]; };
// A phone bends tones after it has mixed its colours, so the undoing straightens each channel first and then mixes.
// Curve and mix are found together, as 15 numbers (the mix's 9, then 2 per channel for the curve), starting from the
// plain mix and no curve: each turn solves for the small change that would be right if the misses were straight lines
// in the numbers, and takes it whole, or by halves until the misses do shrink. Finding them in turn, one with the other
// held, creeps and needs hundreds of turns.
function curveFit(read, truth, ws) {
  const parts = (k) => ({ K: [k.slice(0, 3), k.slice(3, 6), k.slice(6, 9)], f: bend([k.slice(9, 11), k.slice(11, 13), k.slice(13, 15)]) });
  const miss = (k) => { const { K, f } = parts(k); return read.reduce((s, x, i) => { const b = f(x); return s + K.reduce((t, row, c) => t + (ws[i] * (dot(row, b) - truth[i][c])) ** 2, 0); }, 0); };
  let k = [...mapFit(read, truth, ws).flat(), 0, 0, 0, 0, 0, 0], now = miss(k);
  for (let turn = 0; turn < 8; turn++) {
    const { K, f } = parts(k), rows = [], ys = [], wts = [];
    read.forEach((x, i) => {
      const b = f(x), ts = x.map((v) => curveTerms(Math.max(v, 1e-6)));
      for (let c = 0; c < 3; c++) {
        const row = new Array(15).fill(0);
        for (let j = 0; j < 3; j++) { row[c * 3 + j] = b[j]; row[9 + j * 2] = K[c][j] * b[j] * ts[j][0]; row[10 + j * 2] = K[c][j] * b[j] * ts[j][1]; }
        rows.push(row); ys.push(truth[i][c] - dot(K[c], b)); wts.push(ws[i]);
      }
    });
    const step = leastSquares(rows, ys, wts);
    let share = 1, next = k.map((v, j) => v + step[j]);
    while (!(miss(next) < now) && share > 0.01) { share /= 2; next = k.map((v, j) => v + share * step[j]); }
    const then = miss(next);
    if (!(then < now)) break;
    k = next;
    if (then > 0.9999 * now) break;
    now = then;
  }
  return parts(k);
}
// From coarse to fine. `needs` is the fewest squares a model can be tried on: its numbers per channel and two more.
const MODELS = [
  { name: 'gain', needs: 3, fit: (read, truth, ws) => { const g = [0, 1, 2].map((c) => leastSquares(read.map((x) => [x[c]]), truth.map((t) => t[c]), ws)[0]); return (x) => x.map((v, c) => g[c] * v); } },
  { name: 'matrix', needs: 5, fit: (read, truth, ws) => { const K = mapFit(read, truth, ws); return (x) => K.map((k) => dot(k, x)); } },
  { name: 'matrix+curve', needs: 7, fit: (read, truth, ws) => { const { K, f } = curveFit(read, truth, ws); return (x) => K.map((k) => dot(k, f(x))); } },
  { name: 'curve+root-polynomial', needs: 10, fit: (read, truth, ws) => { const { f } = curveFit(read, truth, ws), K = mapFit(read.map((x) => rooted(f(x))), truth, ws); return (x) => K.map((k) => dot(k, rooted(f(x)))); } },
];

// The correction from colours as read to their true colours (two lists of [r, g, b] for the same squares, three or
// more). looError is the mean relative error on squares left out of the fitting, fitError on squares fitted. A finer
// model replaces a coarser only if its looError is at least a tenth lower: a small gain is as likely luck as truth.
export function fitColour(read, truth) {
  const n = read.length, all = [...read.keys()], ws = truth.map((t) => 1 / (size(t) + FLOOR));
  const mean = (f) => all.reduce((s, i) => s + f(i), 0) / n;
  let pick = null;
  for (const m of MODELS) {
    if (pick && n < m.needs) break;
    const looError = mean((i) => { const rest = (a) => a.filter((_, j) => j !== i); return relErr(m.fit(rest(read), rest(truth), rest(ws))(read[i]), truth[i]); });
    if (!pick || looError < 0.9 * pick.looError) pick = { m, looError };
  }
  const apply = pick.m.fit(read, truth, ws);
  return { model: pick.m.name, apply, looError: pick.looError, fitError: mean((i) => relErr(apply(read[i]), truth[i])) };
}

// ---- Which way round the chart lies. ----
// truthGrid[row][column] is the maker's table. The chart may lie turned by a quarter, a half or three quarters
// (clockwise, as the picture shows it), and the table may be listed as in a mirror (left and right exchanged) before
// the turn. Each way that fits the chart's rows and columns is tried with a plain matrix, and the best is fitted in
// full. `truth` is in the order of chart.squares.
export function orientations(chart, truthGrid) {
  const { rows: R, cols: C, squares } = chart, T = truthGrid.length, U = truthGrid[0].length, read = squares.map((s) => s.rgb);
  const ws = read.map(() => 1);
  let best = null;
  for (const mirrored of [false, true]) for (const turn of [0, 90, 180, 270]) {
    if (turn % 180 ? R !== U || C !== T : R !== T || C !== U) continue;
    const truth = squares.map(({ r, c }) => {
      const [tr, tc] = turn === 0 ? [r, c] : turn === 90 ? [T - 1 - c, r] : turn === 180 ? [T - 1 - r, U - 1 - c] : [c, U - 1 - r];
      return truthGrid[tr][mirrored ? U - 1 - tc : tc];
    });
    const apply = MODELS[1].fit(read, truth, ws), error = read.reduce((s, x, i) => s + relErr(apply(x), truth[i]), 0);
    if (!best || error < best.error) best = { turn, mirrored, truth, error };
  }
  return best && { turn: best.turn, mirrored: best.mirrored, truth: best.truth, fit: fitColour(read, best.truth) };
}

// ---- Is the phone changing parts of the picture on its own? ----
// readings[placing][square] is the same squares read with the chart at several places. A brighter bulb or another
// white balance changes every square of a placing alike, so each placing's usual change per channel (the median, which
// a changed corner cannot pull) is taken out first. What is left, for each square, is how far apart its readings still
// lie, as a share: about 0 from an honest camera, and well above the grain when the phone lightens shadows or tones
// down bright parts by region.
export function localChange(readings) {
  const S = readings[0].length, per = new Array(S).fill(0);
  for (let c = 0; c < 3; c++) {
    const ln = readings.map((pl) => pl.map((x) => Math.log(Math.max(x[c], 1e-6))));
    const usual = ln[0].map((_, s) => ln.reduce((t, pl) => t + pl[s], 0) / ln.length);
    const left = ln.map((pl) => { const d = pl.map((v, s) => v - usual[s]), g = median(d); return d.map((v) => v - g); });
    for (let s = 0; s < S; s++) { const v = left.map((pl) => pl[s]); per[s] = Math.max(per[s], Math.exp(Math.max(...v) - Math.min(...v)) - 1); }
  }
  return { worst: Math.max(...per), median: median(per) };
}
