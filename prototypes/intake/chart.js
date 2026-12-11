// A colour chart on the board at set-up: found, read, and turned into a colour correction.
//
// At set-up, and only then, a colour chart is laid on the grey board. Which chart is not yet known (owner: "a very
// basic one or a very advanced one. I don't know the patch numbers or what they cover yet"), so nothing here knows any
// chart: a chart is any regular grid of flat coloured squares with a darker or lighter gap between them, alone or with
// more grids or a row of other squares beside it. Its true colours come from the maker's table, handed in by the caller.
//
// Finding goes by shape first. Every stretch of the picture with no step in it is a piece; the board is one huge piece,
// a ruler a long thin one, and a chart's squares are many solid pieces of one size standing in rows and columns. The
// rows and columns are followed from square to neighbouring square, so a square that was not seen as a piece (one the
// colour of the gap round it) is still read at its place in the grid. The picture is searched at several sizes, so that
// squares of a few pixels and squares of hundreds are both found, and a large photo is searched quickly.
// A grid of pieces is not yet a chart: a keyboard and a tiled book cover are grids too. A chart's squares are flat
// inside, differ from one another, and show several hues or several greys; a grid that fails this is given back with
// its doubts by findGrids and not at all by findChart. Once the true colours are known the fit is the last proof.
// A bulb's shine on a glossy chart spoils some squares; those are marked and left out, and filled from a second
// placing of the chart if there is one (merge).
// The correction is as fine as the squares can bear: each model is tried on every square with that square left out of
// the fitting, and a finer model is taken only if it foretells the left-out squares clearly better.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1.

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
const dot = (k, x) => k.reduce((s, v, i) => s + v * x[i], 0);
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
// A value this near the top of the scale may have been cut off there by the camera.
const CLIP = 0.98;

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

// ---- The picture at other sizes. ----
function halved(p) {
  const w = p.w >> 1, h = p.h >> 1, q = { w, h, d: new Float32Array(w * h * 3) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (2 * y * p.w + 2 * x) * 3, j = i + p.w * 3;
    for (let k = 0; k < 3; k++) q.d[(y * w + x) * 3 + k] = (p.d[i + k] + p.d[i + 3 + k] + p.d[j + k] + p.d[j + 3 + k]) / 4;
  }
  return q;
}
function doubled(p) {
  const w = p.w * 2, h = p.h * 2, q = { w, h, d: new Float32Array(w * h * 3) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = clamp((x + 0.5) / 2 - 0.5, 0, p.w - 1), sy = clamp((y + 0.5) / 2 - 0.5, 0, p.h - 1);
    const x0 = Math.min(Math.floor(sx), p.w - 2), y0 = Math.min(Math.floor(sy), p.h - 2), fx = sx - x0, fy = sy - y0, i = (y0 * p.w + x0) * 3, j = i + p.w * 3;
    for (let k = 0; k < 3; k++) q.d[(y * w + x) * 3 + k] = (p.d[i + k] * (1 - fx) + p.d[i + 3 + k] * fx) * (1 - fy) + (p.d[j + k] * (1 - fx) + p.d[j + 3 + k] * fx) * fy;
  }
  return q;
}
// The sizes to search, smallest first; f is how many pixels of the picture one pixel of that size stands for. Squares
// are found from about 12 pixels apart, so the smallest size finds the largest squares and each next size squares half
// as large. A size above two million pixels is not searched (too slow, and squares that small in a photo that large
// make a chart too tiny to trust); a small picture is also searched at double size, for squares down to about 6 pixels.
function* sizes(p) {
  const all = [{ q: p, f: 1 }];
  while (Math.max(all[0].q.w, all[0].q.h) > 300) all.unshift({ q: halved(all[0].q), f: all[0].f * 2 });
  for (const s of all) if (s.q.w * s.q.h <= 2e6) yield s;
  if (p.w * p.h <= 5e5) yield { q: doubled(p), f: 0.5 };
}

// ---- Where the picture is flat. ----
// A pixel is flat if it differs from its neighbours by no more than the picture's own grain. The grain is measured
// from the picture (most of it is plain board), so a noisy phone does not break the board into crumbs. Slow light
// fall-off is far below it. The picture is smoothed over 3x3 first, which thins the grain threefold.
function flatMask(p) {
  const { w, h, d } = p, n = w * h, t = new Float32Array(n * 3), s = new Float32Array(n * 3), step = new Float32Array(n * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, l = x ? i - 3 : i, r = x < w - 1 ? i + 3 : i; t[i] = d[l] + d[i] + d[r]; t[i + 1] = d[l + 1] + d[i + 1] + d[r + 1]; t[i + 2] = d[l + 2] + d[i + 2] + d[r + 2]; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, u = y ? i - w * 3 : i, b = y < h - 1 ? i + w * 3 : i; s[i] = (t[u] + t[i] + t[b]) / 9; s[i + 1] = (t[u + 1] + t[i + 1] + t[b + 1]) / 9; s[i + 2] = (t[u + 2] + t[i + 2] + t[b + 2]) / 9; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = i * 3, r = a + 3, b = a + w * 3;
    if (x < w - 1) step[i * 2] = Math.max(Math.abs(s[a] - s[r]), Math.abs(s[a + 1] - s[r + 1]), Math.abs(s[a + 2] - s[r + 2]));
    if (y < h - 1) step[i * 2 + 1] = Math.max(Math.abs(s[a] - s[b]), Math.abs(s[a + 1] - s[b + 1]), Math.abs(s[a + 2] - s[b + 2]));
  }
  // The grain: the usual step, from some ten thousand steps spread over the picture.
  const every = 2 * Math.max(1, Math.floor(n / 10000)) + 1, some = new Float32Array(Math.floor((2 * n) / every));
  for (let i = 0; i < some.length; i++) some[i] = step[i * every];
  const grain = 0.004 + 6 * some.sort()[some.length >> 1], flat = new Uint8Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    const limit = grain + 0.02 * Math.max(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]);
    if (step[i * 2] > limit) flat[i] = flat[i + 1] = 0;
    if (step[i * 2 + 1] > limit) flat[i] = flat[i + w] = 0;
  }
  return flat;
}

// ---- The pieces. ----
// Each joined stretch of flat pixels. `solid` are those wholly in view that are solid and not long: a filled rectangle
// or disc covers 12 times the root of the product of its two spreads, while a frame, a comb or the web of gaps round
// the squares covers far less. `cut` are those the picture's edge cuts through, with the sides that cut them: not
// squares to read, but the sign that a chart runs out of view.
function piecesOf(flat, w, h) {
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), solid = [], cut = [];
  for (let start = 0; start < w * h; start++) {
    if (!flat[start] || seen[start]) continue;
    let top = 0, n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, left = false, right = false, up = false, down = false;
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const i = stack[--top], x = i % w, y = (i - x) / w;
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x === 0) left = true; else if (flat[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[top++] = i - 1; }
      if (x === w - 1) right = true; else if (flat[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[top++] = i + 1; }
      if (y === 0) up = true; else if (flat[i - w] && !seen[i - w]) { seen[i - w] = 1; stack[top++] = i - w; }
      if (y === h - 1) down = true; else if (flat[i + w] && !seen[i + w]) { seen[i + w] = 1; stack[top++] = i + w; }
    }
    const cx = sx / n, cy = sy / n, vxx = sxx / n - cx * cx, vyy = syy / n - cy * cy, vxy = sxy / n - cx * cy;
    const mid = (vxx + vyy) / 2, off = Math.hypot((vxx - vyy) / 2, vxy), long = mid + off, short = mid - off;
    const sides = [left && 'left', right && 'right', up && 'top', down && 'bottom'].filter(Boolean);
    if (sides.length) { if (n >= 6) cut.push({ x: cx + 0.5, y: cy + 0.5, n, sides }); }
    else if (n >= 12 && short > 0 && long <= 6.25 * short && n > 0.85 * 12 * Math.sqrt(long * short)) solid.push({ x: cx + 0.5, y: cy + 0.5, n });
  }
  return { solid, cut };
}

// ---- From grid places (column, row) to the picture: the best fit through all the squares found. ----
// A grid gets a full perspective fit. A single row or column cannot say how it leans, so it gets a straight line, and
// its sideways step is its step along turned a quarter (its squares taken to be as wide as they are far apart).
function gridToPicture(got, scale, rows, cols) {
  const ones = got.map(() => 1);
  if (Math.min(rows, cols) === 1) {
    const along = got.map((g) => (cols === 1 ? g.j : g.i)).map((v) => [1, v]);
    const [ax, bx] = leastSquares(along, got.map((g) => g.s.x), ones), [ay, by] = leastSquares(along, got.map((g) => g.s.y), ones);
    return cols === 1 ? (c, r) => [ax + bx * r + by * c, ay + by * r - bx * c] : (c, r) => [ax + bx * c - by * r, ay + by * c + bx * r];
  }
  const eqs = [], ys = [];
  for (const { s, i, j } of got) {
    const x = s.x / scale, y = s.y / scale;
    eqs.push([i, j, 1, 0, 0, 0, -i * x, -j * x], [0, 0, 0, i, j, 1, -i * y, -j * y]); ys.push(x, y);
  }
  const k = leastSquares(eqs, ys, ys.map(() => 1));
  return (c, r) => { const z = k[6] * c + k[7] * r + 1; return [(scale * (k[0] * c + k[1] * r + k[2])) / z, (scale * (k[3] * c + k[4] * r + k[5])) / z]; };
}

// ---- A grid among pieces of one size. ----
// The usual step to the nearest neighbour sideways and to the nearest one up or down gives the two directions of the
// grid (a chart turned past 45° is simply read with rows and columns exchanged; orientations() puts that right). Where
// only one direction has neighbours, or the two do not agree, the pieces may be a single row: the other direction is
// then the first turned a quarter. From a first square the grid is walked a step at a time, each step taking the length
// and direction of the one before it, so that a slight perspective is followed. The largest grid so walked is given.
function latticeOf(sq, scale) {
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
  const usual = (sts) => [median(sts.map((s) => s[0])), median(sts.map((s) => s[1]))];
  let u0 = usual(us), v0 = usual(vs);
  const lu = Math.hypot(...u0), lv = Math.hypot(...v0);
  if (!us.length || !vs.length || Math.max(lu, lv) > 3 * Math.min(lu, lv) || Math.abs(u0[0] * v0[0] + u0[1] * v0[1]) > 0.5 * lu * lv) {
    if (us.length >= vs.length) v0 = [-u0[1], u0[0]]; else u0 = [v0[1], -v0[0]];
  }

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
  // At least three squares in a line, and most of the grid's places seen as pieces of their own.
  if (Math.max(rows, cols) < 3 || best.length < 0.6 * rows * cols) return null;
  const at = gridToPicture(best, scale, rows, cols), pitch = Math.min(...[cols > 1 && [1, 0], rows > 1 && [0, 1]].filter(Boolean).map(([c, r]) => { const a = at(0, 0), b = at(c, r); return Math.hypot(b[0] - a[0], b[1] - a[1]); }));
  if (median(best.map((g) => { const q = at(g.i, g.j); return Math.hypot(q[0] - g.s.x, q[1] - g.s.y); })) > 0.2 * pitch) return null;
  return { rows, cols, at, pitch, area: median(best.map((g) => g.s.n)), used: best.map((g) => g.s) };
}

// ---- Glare seen in the gaps. ----
// The gap between squares is one colour all over a chart, so it shows added light where the squares, each a colour of
// its own, cannot: a bulb's shine lifts the gap near it above what the gaps elsewhere say it should be. The gaps'
// brightness is fitted with a plain slope over the grid (for uneven light), without the gaps that stand out; a gap
// well above the fit marks the squares on both sides of it.
// Only a gap wide enough to be read pure is used: one that reads the same a pixel to either side of its middle. In a
// thinner gap every pixel is part square, and a bright square beside it would pass for shine. `px` is one pixel in
// steps of the grid; `light` gives the picture's brightness at a place of the grid.
function glareIn(rows, cols, px, light) {
  const gaps = [], hit = new Set();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const [dc, dr] of [[1, 0], [0, 1]]) {
    if (c + dc >= cols || r + dr >= rows) continue;
    const [lo, v, hi] = [-px, 0, px].map((o) => median([-0.25, -0.125, 0, 0.125, 0.25].map((t) => light(c + dc * (0.5 + o) + dr * t, r + dr * (0.5 + o) + dc * t))));
    if (Math.max(Math.abs(lo - v), Math.abs(hi - v)) > 0.01 + 0.25 * v) continue;
    gaps.push({ eq: [1, c + dc / 2, r + dr / 2], ln: Math.log(Math.max(v, 1e-4)), v, a: r * cols + c, b: (r + dr) * cols + c + dc, out: v >= CLIP });
  }
  if (gaps.length < 4) return hit;
  // The first fit is the gaps' median with no slope, which up to half the gaps under a shine cannot move.
  let k = [median(gaps.map((g) => g.ln)), 0, 0];
  for (let turn = 0; turn < 3; turn++) {
    // Shine only adds, so how much the gaps scatter anyway is taken from those below the fit.
    const over = gaps.map((g) => g.ln - dot(k, g.eq)), scatter = median(over.filter((v) => v <= 0).map((v) => -v));
    // Once out, a gap stays out: else the slope, fitted anew, leans towards the shine and lets it back in.
    gaps.forEach((g, i) => { g.out ||= over[i] > Math.max(0.1, 5 * scatter) + 0.006 / Math.exp(dot(k, g.eq)); });
    if (gaps.filter((g) => !g.out).length < 4) break;
    k = leastSquares(gaps.map((g) => g.eq), gaps.map((g) => g.ln), gaps.map((g) => (g.out ? 0 : 1)));
  }
  for (const g of gaps) if (g.out) { hit.add(g.a); hit.add(g.b); }
  return hit;
}

// ---- Is it a colour chart? ----
// What tells a chart from other grids of flat pieces, without knowing the chart. Its squares are flat inside (keys
// carry letters, tiles pictures). They differ from one another (keys are all alike; a tiled cover repeats a few
// colours). And, set against their own average, they show at least three hues or three steps of grey.
function doubtsOf(squares, single) {
  const doubts = [], lit = squares.filter((s) => !s.bad || s.bad === 'uneven' || s.bad === 'marked'), good = squares.filter((s) => !s.bad);
  if (lit.length - good.length > 0.2 * lit.length) doubts.push('marks inside the squares');
  // A single row beside a chart is often its greys: it need not show hues, only be flat.
  if (single) return doubts;
  const kinds = [];
  for (const s of good) if (!kinds.some((k) => Math.hypot(k[0] - s.rgb[0], k[1] - s.rgb[1], k[2] - s.rgb[2]) < 0.01 + 0.08 * Math.max(Math.hypot(...k), Math.hypot(...s.rgb)))) kinds.push(s.rgb);
  if (kinds.length < Math.max(4, good.length / 3)) doubts.push('squares too alike');
  const mean = [0, 1, 2].map((k) => good.reduce((t, s) => t + s.rgb[k], 0) / good.length || 1), hues = new Set(), greys = [];
  for (const s of good) {
    const [r, g, b] = s.rgb.map((v, k) => v / mean[k]), hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (hi - lo < 0.15 * hi) greys.push((r + g + b) / 3);
    else hues.add(Math.floor(hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4));
  }
  greys.sort((a, b) => a - b);
  if (hues.size < 3 && greys.filter((v, i) => i === 0 || v > 1.4 * greys[i - 1]).length < 3) doubts.push('too few hues and greys');
  return doubts;
}

// ---- A grid read from the picture. ----
// g is a grid found at one size of the picture; f brings its places to the picture itself, where every square is read.
// Each square is read over as much of its place as its piece covered (well clear of the gap and of the blur at its
// rim): its colour is the median there. A square is bad, and says why, if it is at the top of the scale ('clipped'),
// if its gaps show added light ('glare'), if it shades from one side to the other more than the chart's squares
// usually do ('uneven': the rim of a shine, a shadow), if some small part of it is another colour ('marked'), or if
// the picture's edge runs through it ('cut').
function readBlock(p, g, f, cuts) {
  const { rows, cols, pitch, area } = g, at = (c, r) => g.at(c, r).map((v) => v * f);
  const pixel = (x, y) => (clamp(Math.floor(y), 0, p.h - 1) * p.w + clamp(Math.floor(x), 0, p.w - 1)) * 3;
  const win = clamp(Math.sqrt(area) / pitch, 0.3, 0.8), m = clamp(Math.round(win * pitch * f), 3, 15), squares = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const vals = [[], [], []];
    let out = false;
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
      const [x, y] = at(c + ((a + 0.5) / m - 0.5) * win, r + ((b + 0.5) / m - 0.5) * win), i = pixel(x, y);
      if (x < 0 || y < 0 || x >= p.w || y >= p.h) out = true;
      for (let k = 0; k < 3; k++) vals[k].push(p.d[i + k]);
    }
    const rgb = vals.map(median), off = vals[0].map((_, i) => Math.max(...rgb.map((v, k) => Math.abs(vals[k][i] - v))));
    squares.push({ r, c, at: at(c, r), rgb, spread: Math.max(...vals.map((v, k) => v.reduce((s, x) => s + Math.abs(x - rgb[k]), 0) / v.length)), bad: out ? 'cut' : null, off });
  }
  const glare = glareIn(rows, cols, 1 / (pitch * f), (c, r) => { const i = pixel(...at(c, r)); return (p.d[i] + p.d[i + 1] + p.d[i + 2]) / 3; });
  const usual = median(squares.map((s) => median(s.off)));
  squares.forEach((s, i) => {
    if (s.bad) return;
    if (Math.max(...s.rgb) >= CLIP) s.bad = 'clipped';
    else if (glare.has(i)) s.bad = 'glare';
    else if (median(s.off) > 0.004 + 2.5 * usual + 0.02 * Math.max(...s.rgb)) s.bad = 'uneven';
    else if (s.off.filter((v) => v > 0.03 + 6 * usual).length > 0.015 * s.off.length) s.bad = 'marked';
  });
  // A piece cut by the picture's edge, of no more than about a square's size, lying at a place of the grid or where its
  // next row or column would be, is a square partly out of view.
  const cut = new Set();
  for (let r = -1; r <= rows; r++) for (let c = -1; c <= cols; c++) {
    const q = g.at(c, r), here = squares[r * cols + c], within = r >= 0 && r < rows && c >= 0 && c < cols;
    for (const s of cuts) if (s.n < 1.7 * area && Math.hypot(s.x - q[0], s.y - q[1]) < (within ? 0.5 : 0.75) * pitch) { for (const side of s.sides) cut.add(side); if (within) here.bad = 'cut'; }
  }
  for (const s of squares) delete s.off;
  const corners = [at(-0.5, -0.5), at(cols - 0.5, -0.5), at(cols - 0.5, rows - 0.5), at(-0.5, rows - 0.5)];
  return { rows, cols, corners, squares, pitch: pitch * f, cut: [...cut], doubts: doubtsOf(squares, Math.min(rows, cols) === 1) };
}

const middle = (b) => [0, 1].map((k) => b.corners.reduce((s, q) => s + q[k], 0) / 4);
const inside = (b, q) => { const turns = b.corners.map((a, i) => { const z = b.corners[(i + 1) % 4]; return (z[0] - a[0]) * (q[1] - a[1]) - (z[1] - a[1]) * (q[0] - a[0]) > 0; }); return turns.every((t) => t === turns[0]); };
const beside = (a, b) => a.squares.some((s) => b.squares.some((t) => Math.hypot(s.at[0] - t.at[0], s.at[1] - t.at[1]) < a.pitch + b.pitch));

// Every grid of flat pieces in the picture, charts first and largest first, each as findChart gives a block, with
// `doubts`: the reasons, in words, why it may not be a colour chart (none for a chart). For the app to say "this looks
// like a keyboard" where findChart would only say null.
// At each size the pieces are tried a size of piece at a time, the most numerous first, so that many small things
// elsewhere (the cells between a ruler's marks) cannot hide a chart of few squares; pieces a grid has used are taken
// out and the rest tried again, which finds a second panel or a row of other squares. The same grid seen at two sizes
// is kept from the finer, unless the coarser saw more of it. Once a size has shown a chart, only the next finer size is
// still searched (for squares up to four times smaller beside it): that is what keeps a large photo quick.
// A single row counts only beside a chart; alone it may be anything.
export function findGrids(p) {
  const kept = [];
  let k = 0, last = Infinity;
  for (const { q, f } of sizes(p)) {
    if (k++ > last) break;
    const { solid, cut } = piecesOf(flatMask(q), q.w, q.h);
    let rest = solid.sort((a, b) => a.n - b.n);
    while (rest.length >= 3) {
      let from = 0, to = 0;
      for (let i = 0, j = 0; i < rest.length; i++) { while (j < rest.length && rest[j].n < 2.5 * rest[i].n) j++; if (j - i > to - from) { from = i; to = j; } }
      const alike = rest.slice(from, to), g = alike.length >= 3 ? latticeOf(alike, Math.max(q.w, q.h)) : null, gone = new Set(g ? g.used : alike);
      rest = rest.filter((s) => !gone.has(s));
      if (!g) continue;
      const b = readBlock(p, g, f, cut), twin = kept.findIndex((o) => inside(o, middle(b)) || inside(b, middle(o)));
      if (twin < 0) kept.push(b); else if (b.squares.length >= kept[twin].squares.length) kept[twin] = b;
    }
    if (last === Infinity && kept.some((b) => Math.min(b.rows, b.cols) > 1 && !b.doubts.length)) last = k;
  }
  const charts = kept.filter((b) => Math.min(b.rows, b.cols) > 1 && !b.doubts.length);
  for (const b of kept) if (Math.min(b.rows, b.cols) === 1 && !charts.some((o) => beside(b, o))) b.doubts.push('a single row with no chart beside it');
  return kept.sort((a, b) => (Math.min(b.rows, b.cols) > 1) - (Math.min(a.rows, a.cols) > 1) || b.squares.length - a.squares.length);
}

// The chart in the picture, or null. Its largest grid is given as { rows, cols, corners, squares, pitch, cut } and
// every grid of it, that one first, in `blocks` (each of the same make): a chart may be two panels, or a grid with a
// row of other squares beside it. Rows run down the picture and columns across it; square (0, 0) is the one nearest the
// picture's top left; squares are listed row by row. A square is { r, c, at, rgb, spread, bad }: `spread` is how uneven
// it is inside (mean distance from its median, worst channel); `bad` is null, or why its colour is not to be trusted.
// `cut` lists the sides of the picture ('left', 'right', 'top', 'bottom') past which the chart goes on: the part in
// view is still given, so that the app can show what it sees and say which way to move the chart, but its rows and
// columns are then not the whole chart's.
export function findChart(p) {
  const blocks = findGrids(p).filter((b) => !b.doubts.length);
  return blocks.length ? { ...blocks[0], cut: [...new Set(blocks.flatMap((b) => b.cut))], blocks } : null;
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

// The finest model the squares bear: each is tried on every square with that square left out of the fitting, and a
// finer one replaces a coarser only if its error on the left-out squares is at least a tenth lower (a smaller gain is
// as likely luck as truth).
function choose(xs, ts, ws) {
  const n = xs.length, mean = (f) => xs.reduce((s, _, i) => s + f(i), 0) / n;
  let best = null;
  for (const m of MODELS) {
    if (best && n < m.needs) break;
    const looError = mean((i) => { const rest = (a) => a.filter((_, j) => j !== i); return relErr(m.fit(rest(xs), rest(ts), rest(ws))(xs[i]), ts[i]); });
    if (!best || looError < 0.9 * best.looError) best = { model: m.name, looError, apply: m.fit(xs, ts, ws) };
  }
  return { ...best, fitError: mean((i) => relErr(best.apply(xs[i]), ts[i])) };
}
// The correction from colours as read to their true colours: two lists for the same squares. `read` holds [r, g, b]
// or squares as findChart gives them; a square marked bad, or a reading at the top of the scale, is left out. Null with
// fewer than three left. looError is the mean relative error on squares left out of the fitting, fitError on squares
// fitted, `used` how many squares went in.
// A faint veil of shine, or a square with a thumb's shadow on it, shows no sign in the picture but does not fit: after
// a fit, squares that miss by far more than the rest (four times the usual miss, and at least a twentieth) are dropped
// and the fit made again, up to three times, as long as most squares stay. `dropped` are their places in `read`.
// `plausible` is the last proof that the squares are this chart, laid this way: a real chart's left-out squares are
// foretold within a few hundredths even by a coarse model, a wrong grid's or a wrong table's by tenths.
export function fitColour(read, truth) {
  const rgb = read.map((s) => s.rgb ?? s), first = rgb.map((x, i) => i).filter((i) => !read[i].bad && Math.max(...rgb[i]) < CLIP), dropped = [];
  if (first.length < 3) return null;
  let kept = first, fit;
  for (let turn = 0; ; turn++) {
    const xs = kept.map((i) => rgb[i]), ts = kept.map((i) => truth[i]);
    fit = choose(xs, ts, ts.map((t) => 1 / (size(t) + FLOOR)));
    const miss = xs.map((x, i) => relErr(fit.apply(x), ts[i])), limit = Math.max(0.05, 4 * median(miss)), stay = kept.filter((_, i) => miss[i] <= limit);
    if (turn === 3 || stay.length === kept.length || stay.length < Math.max(3, 0.6 * first.length)) break;
    dropped.push(...kept.filter((_, i) => miss[i] > limit));
    kept = stay;
  }
  return { ...fit, used: kept.length, dropped, plausible: fit.looError < 0.12 };
}

// ---- Which way round the chart lies. ----
// A grid of R rows and C columns against a table of T rows and U columns: every way the grid may lie that fits. It may
// be turned by a quarter, a half or three quarters (clockwise, as the picture shows it), and the table may be listed as
// in a mirror (left and right exchanged) before the turn. `to` gives the table's place for a place in the grid.
function* waysRound(R, C, T, U) {
  for (const mirrored of [false, true]) for (const turn of [0, 90, 180, 270]) {
    if (turn % 180 ? R !== U || C !== T : R !== T || C !== U) continue;
    yield { turn, mirrored, to: (r, c) => { const [tr, tc] = turn === 0 ? [r, c] : turn === 90 ? [T - 1 - c, r] : turn === 180 ? [T - 1 - r, U - 1 - c] : [c, U - 1 - r]; return [tr, mirrored ? U - 1 - tc : tc]; } };
  }
}
// truthGrid[row][column] is the maker's table, or a list of such tables for a chart of several grids. Each table takes
// the grid of the chart, and the way round, that a plain matrix fits best; then all the squares so matched are fitted
// together, in full. `squares` and `truth` are the matched squares and their true colours, table after table, each in
// the order of its grid's squares; `turn` and `mirrored` are the first table's, and `ways` has every table's with its
// `block` (the place of its grid in chart.blocks). `plausible` is the last word: false if a table fits no grid's rows
// and columns (a chart partly out of view, or the wrong table), if too few squares are good (`fit` is then null), or
// if even the best way round fits badly; then this is not that chart, and no correction must be used.
export function orientations(chart, truthGrid) {
  const blocks = chart.blocks ?? [chart], tables = Array.isArray(truthGrid[0][0][0]) ? truthGrid : [truthGrid], ways = [];
  for (const table of tables) {
    let best = null;
    blocks.forEach((b, block) => {
      if (ways.some((w) => w.block === block)) return;
      for (const { turn, mirrored, to } of waysRound(b.rows, b.cols, table.length, table[0].length)) {
        const truth = b.squares.map(({ r, c }) => { const [tr, tc] = to(r, c); return table[tr][tc]; }), good = b.squares.map((s, i) => [s.rgb, truth[i], s.bad]).filter((x) => !x[2]);
        if (!good.length) continue;
        const apply = MODELS[1].fit(good.map((x) => x[0]), good.map((x) => x[1]), good.map(() => 1)), error = good.reduce((s, x) => s + relErr(apply(x[0]), x[1]), 0) / good.length;
        if (!best || error < best.error) best = { block, turn, mirrored, truth, error, squares: b.squares };
      }
    });
    if (!best) return { squares: [], truth: [], fit: null, plausible: false, ways: [] };
    ways.push(best);
  }
  const squares = ways.flatMap((w) => w.squares), truth = ways.flatMap((w) => w.truth), fit = fitColour(squares, truth);
  return { turn: ways[0].turn, mirrored: ways[0].mirrored, squares, truth, fit, plausible: !!fit && fit.plausible, ways: ways.map(({ block, turn, mirrored }) => ({ block, turn, mirrored })) };
}

// ---- The chart put down twice. ----
// Shine falls on one part of the board, so a chart put down a second time, somewhere else or turned round, shows well
// the squares that were bad the first time. charts[0] is given back with each bad square filled from the first of the
// other placings in which that square is good (`from` says which). Which way round another placing lies is found from
// the squares good in both, and so is how much brighter or redder the light was then, which is taken out. A placing
// that agrees with the first in no way round (another chart, or a grid cut by the edge) is left aside. Grids are paired
// in the order of `blocks`.
export function merge(charts) {
  const blocksOf = (ch) => ch.blocks ?? [ch];
  const blocks = blocksOf(charts[0]).map((b, k) => {
    const squares = b.squares.map((s) => ({ ...s }));
    charts.slice(1).forEach((other, n) => {
      const o = blocksOf(other)[k];
      let best = null;
      for (const { to } of o ? waysRound(b.rows, b.cols, o.rows, o.cols) : []) {
        const pairs = squares.map((s) => { const [r, c] = to(s.r, s.c); return [s, o.squares[r * o.cols + c]]; }), both = pairs.filter(([a, z]) => !a.bad && !z.bad && !a.from);
        if (both.length < 3) continue;
        const gain = [0, 1, 2].map((ch) => median(both.map(([a, z]) => a.rgb[ch] / Math.max(z.rgb[ch], 1e-6))));
        const error = both.reduce((s, [a, z]) => s + relErr(z.rgb.map((v, ch) => v * gain[ch]), a.rgb), 0) / both.length;
        if (error < 0.1 && (!best || error < best.error)) best = { pairs, gain, error };
      }
      if (best) for (const [a, z] of best.pairs) if (a.bad && !z.bad) Object.assign(a, { rgb: z.rgb.map((v, ch) => v * best.gain[ch]), spread: z.spread, bad: null, from: n + 1 });
    });
    return { ...b, squares };
  });
  return { ...charts[0], ...blocks[0], cut: charts[0].cut, blocks };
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
