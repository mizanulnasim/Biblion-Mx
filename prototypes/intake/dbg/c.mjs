// A book's true colours and sizes from a phone in the shop's light box, with no colour chart and no hands on the phone.
//
// The box (owner's choices, 10 Dec 2026: "I will make a light box with two tungsten light bulbs"; "A third spine picture
// is sufficient"; "I will just place two plastic scales 90 degree from each other. You should be able to figure out
// the dimensions of the book"; "not always the books will be in the corner of the scales"; "Make the intake as simple as
// possible. but the results should be extremely accurate"): a bulb on each side shining in at about 45° through a
// diffuser; the inside black but for a plain grey board on the floor with two rulers taped to it at 90°; the phone lying
// on the top, looking straight down through a hole. Each book is put down anywhere in view, roughly upright: back cover
// up, then front cover up, then stood on its fore-edge with the spine up.
//
// The board is the reference. It is in every picture, never changes and is lit by the same bulbs, so each picture is
// divided by a picture of the empty box: that cancels at once the bulbs' colour and unevenness, the lens's darker
// corners and the camera's own colour settings, and leaves the book's colour in units of the board's. The bare board
// round the book says how much brighter or redder the bulbs are just then than at set-up (tungsten follows the mains
// voltage). A cover lies higher than the board by the book's thickness, and a standing spine by the book's width, where
// the light is stronger: set-up pictures of the board raised to a few heights give the light at any height.
// The rulers are for set-up only: their millimetre marks give the board's plane in the picture, and how much larger the
// raised board looks, how high each set-up height is. Something higher is nearer the lens and looks larger; a book,
// whose height is seen once lying (near the board) and once standing (its spine as high as the book is wide), says how
// far the lens is. From these the book's width, height and thickness follow, wherever it lies.
// For each picture the phone takes three frames at exposures 1/4, 1/2 and 1 of t, with exposure and white balance
// locked. t is set from a first look: the brightest 3% of the picture at 0.8 of full, but never so long that the
// brightest 0.1% passes 0.8 in the darkest frame. The frames give the phone's tone curve, so every frame can be turned
// back into true amounts of light.
// Learnt once, from the set-up and the first books: the tone curve (from all their frames together), the lens's
// distance, and the board's colour against the white patch. Every picture has its haze taken off first, as the light
// trap shows it. Colours come out against the white patch (1 is the patch's white).
// Glare (a bulb shining back from the book) is taken away by computation (owner, 10 Dec 2026: "If some glares are
// present, you should be able to remove that through your computation"): a small glint from the one photo; a larger
// one by asking for the book to be slid along, saying which way and how far (owner's choice, 10 Dec 2026: "If glare is
// detected, the camera should ask to reposition"), and putting the two photos together.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, values 0..1. A capture is { on: [frame t/4, frame t/2, frame t],
// t }.


export const picture = (w, h) => ({ w, h, d: new Float32Array(w * h * 3) });
const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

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
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

// ---- Sampling. ----
function sample(p, x, y, out) {
  // Bilinear, with pixel centres at half-integers.
  x -= 0.5; y -= 0.5;
  const x0 = Math.max(0, Math.min(p.w - 2, Math.floor(x))), y0 = Math.max(0, Math.min(p.h - 2, Math.floor(y)));
  const fx = Math.min(Math.max(x - x0, 0), 1), fy = Math.min(Math.max(y - y0, 0), 1), d = p.d;
  const i00 = (y0 * p.w + x0) * 3, i10 = i00 + 3, i01 = i00 + p.w * 3, i11 = i01 + 3;
  for (let k = 0; k < 3; k++) out[k] = (d[i00 + k] * (1 - fx) + d[i10 + k] * fx) * (1 - fy) + (d[i01 + k] * (1 - fx) + d[i11 + k] * fx) * fy;
  return out;
}
export function shifted(p, dx, dy) {
  const q = picture(p.w, p.h), c = [0, 0, 0];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { sample(p, x + 0.5 + dx, y + 0.5 + dy, c); q.d.set(c, (y * p.w + x) * 3); }
  return q;
}

// ---- Frames taken a moment apart: how far the hand moved. ----
function edges(p) {
  const g = new Float32Array(p.w * p.h); let s = 0;
  for (let y = 1; y < p.h - 1; y++) for (let x = 1; x < p.w - 1; x++) {
    const i = (y * p.w + x) * 3, gx = lum(p.d, i + 3) - lum(p.d, i - 3), gy = lum(p.d, i + p.w * 3) - lum(p.d, i - p.w * 3);
    s += g[y * p.w + x] = Math.hypot(gx, gy);
  }
  const m = s / (p.w * p.h) || 1;
  for (let i = 0; i < g.length; i++) g[i] /= m;
  return g;
}
export function shiftOf(a, b, R = 3) {
  // Find the move that lines b's edges up with a's.
  const ea = edges(a), eb = edges(b), w = a.w, M = R + 3, cost = (dx, dy) => {
    let s = 0;
    for (let y = M; y < a.h - M; y += 2) for (let x = M; x < w - M; x += 2) { const d = ea[y * w + x] - eb[(y + dy) * w + x + dx]; s += d * d; }
    return s;
  };
  let best = [0, 0], bc = Infinity;
  const C = {};
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const c = (C[`${dx},${dy}`] = cost(dx, dy)); if (c < bc) { bc = c; best = [dx, dy]; } }
  const at = (dx, dy) => C[`${dx},${dy}`] ?? cost(dx, dy);
  const par = (m, c, p) => { const den = m - 2 * c + p; return den > 0 ? (0.5 * (m - p)) / den : 0; };
  const [bx, by] = best;
  return [bx + par(at(bx - 1, by), bc, at(bx + 1, by)), by + par(at(bx, by - 1), bc, at(bx, by + 1))];
}

// ---- The phone's tone curve, undone. ----
// g(y) = y + Σ c_k (y^k − y), k = 2..5 (so g(0) = 0, g(1) = 1), fitted so that a frame that had exactly k times the light
// of another reads k times as much. One cover may hold only a few colours, too few to fix a curve, so a phone's curve is
// learnt from all the frames of its first books together, in small flat patches of 4 × 4 pixels. The sensor's noise
// would bend a plain fit badly, so: the curve is applied to every pixel before a patch is averaged (a curve of a noisy
// mean is not the mean of the curve); and each half of a patch is fitted with the other half steering, and chosen by
// the other half (bright enough, not clipped), so no pixel's own noise decides how it counts. Returned as a table of
// 4097 steps. pairs: [darker frame, brighter frame, k].
const DEG = 5;
function patchPairs(pairs) {
  const out = [];
  for (const [a, b, k] of pairs) {
    const w = a.w;
    for (let y = 0; y + 4 <= a.h; y += 4) for (let x = 0; x + 4 <= w; x += 4) {
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const l = lum(b.d, ((y + j) * w + x + i) * 3); lo = Math.min(lo, l); hi = Math.max(hi, l); }
      if (hi - lo > 0.04) continue;
      for (let c = 0; c < 3; c++) {
        // Per colour and half (left two columns, right two): the mean of y, y², … y⁵ over its 8 pixels, in both frames.
        const half = [0, 1].map((h) => {
          const ma = new Array(DEG).fill(0), mb = new Array(DEG).fill(0);
          let ok = true;
          for (let j = 0; j < 4; j++) for (let i = 2 * h; i < 2 * h + 2; i++) {
            const q = ((y + j) * w + x + i) * 3 + c, va = a.d[q], vb = b.d[q];
            if (va <= 0 || vb > 0.97) ok = false;
            for (let n = 0, pa = 1, pb = 1; n < DEG; n++) { pa *= va; pb *= vb; ma[n] += pa / 8; mb[n] += pb / 8; }
          }
          return { ma, mb, ok: ok && ma[0] > 0.04 };
        });
        for (let h = 0; h < 2; h++) if (half[1 - h].ok) out.push({ ...half[h], other: half[1 - h], k });
      }
    }
  }
  return out;
}
// How each term of the curve moves the miss g(brighter) − k g(darker), from a half's moments.
const terms = (ma, mb, k) => Array.from({ length: DEG - 1 }, (_, j) => mb[j + 1] - mb[0] - k * (ma[j + 1] - ma[0]));
const curveAt = (c, y) => { let v = y; for (let j = 0; j < c.length; j++) v += c[j] * (y ** (j + 2) - y); return v; };
const slopeAt = (c, y) => { let v = 1; for (let j = 0; j < c.length; j++) v += c[j] * ((j + 2) * y ** (j + 1) - 1); return Math.max(v, 0.05); };
export function fitResponse(pairs) {
  const P = patchPairs(pairs), N = DEG - 1;
  let c = new Array(N).fill(0);
  for (let it = 0; it < 6; it++) {
    const A = Array.from({ length: N }, () => new Array(N).fill(0)), b = new Array(N).fill(0);
    for (const { ma, mb, other, k } of P) {
      const o = other, w = 1 / (slopeAt(c, o.mb[0]) ** 2 + k * k * slopeAt(c, o.ma[0]) ** 2), r = terms(ma, mb, k), z = terms(o.ma, o.mb, k), e = mb[0] - k * ma[0];
      for (let j = 0; j < N; j++) { b[j] -= w * z[j] * e; for (let m = 0; m < N; m++) A[j][m] += w * z[j] * r[m]; }
    }
    c = solve(A, b);
  }
  const T = new Float32Array(4097);
  for (let i = 0; i <= 4096; i++) T[i] = Math.max(curveAt(c, i / 4096), i ? T[i - 1] : 0);
  return T;
}
const ungamma = (T, y) => { const f = Math.min(Math.max(y, 0), 1) * 4096, i = Math.min(Math.floor(f), 4095); return T[i] + (T[i + 1] - T[i]) * (f - i); };
// How far a capture's frames are from the phone's learnt curve (the median miss, as a part of the light): large when
// the phone has changed its own picture settings for this scene.
function curveMiss(T, pairs) {
  const m = patchPairs(pairs).filter(({ mb }) => mb[0] > 0.2).map(({ ma, mb, k }) => Math.abs(ungamma(T, mb[0]) - k * ungamma(T, ma[0])) / ungamma(T, mb[0]));
  return median(m);
}

// ---- Frames taken a moment apart, lined up on the last one (kept, as it is asked for again). ----
const lined = new WeakMap();
function lineUp(cap) {
  if (!lined.has(cap)) {
    const [o1, o2, o3] = cap.on, moves = [o1, o2].map((f) => shiftOf(o3, f)), [a1, a2] = [o1, o2].map((f, i) => shifted(f, ...moves[i]));
    lined.set(cap, { a1, a2, o3, moved: Math.max(...moves.map((m) => Math.hypot(...m))), pairs: [[a1, a2, 2], [a2, o3, 2], [a1, o3, 4]] });
  }
  return lined.get(cap);
}

// ---- A capture as amounts of light, per unit of exposure. ----
// Per pixel from the brightest frame whose brightest colour is below 0.85 (all three colours from the same frame, and
// clear of the very top of the curve, which is the least sure).
export function linear(cap, T) {
  const { a1, a2, o3, moved, pairs } = lineUp(cap), F = picture(o3.w, o3.h), top = (p, i) => Math.max(p.d[i], p.d[i + 1], p.d[i + 2]);
  let clipped = 0;
  for (let i = 0; i < F.d.length; i += 3) {
    const [p, k] = top(o3, i) < 0.85 ? [o3, 1] : top(a2, i) < 0.85 ? [a2, 2] : [a1, 4];
    if (top(a1, i) >= 0.96) clipped++;
    for (let c = 0; c < 3; c++) F.d[i + c] = (k * ungamma(T, p.d[i + c])) / cap.t;
  }
  return { F, clipped: (3 * clipped) / F.d.length, moved, curve: curveMiss(T, pairs) };
}

// ---- 3 × 3 matrices. ----
const mul3 = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
function inv3(M) {
  const [[a, b, c], [d, e, f], [g, h, i]] = M, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, (c * h - b * i) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, (c * d - a * f) / det], [C / det, (b * g - a * h) / det, (a * e - b * d) / det]];
}
const apply3 = (H, x, y) => { const z = H[2][0] * x + H[2][1] * y + H[2][2]; return [(H[0][0] * x + H[0][1] * y + H[0][2]) / z, (H[1][0] * x + H[1][1] * y + H[1][2]) / z]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

// ---- Masks: grown, shrunk, in pieces, with holes filled. ----
function grow(m, w, h, r) {
  const t = new Uint8Array(m.length), o = new Uint8Array(m.length), S = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) S[x + 1] = S[x] + m[y * w + x]; for (let x = 0; x < w; x++) t[y * w + x] = S[Math.min(w, x + r + 1)] - S[Math.max(0, x - r)] > 0 ? 1 : 0; }
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) S[y + 1] = S[y] + t[y * w + x]; for (let y = 0; y < h; y++) o[y * w + x] = S[Math.min(h, y + r + 1)] - S[Math.max(0, y - r)] > 0 ? 1 : 0; }
  return o;
}
const shrink = (m, w, h, r) => grow(m.map((v) => 1 - v), w, h, r).map((v) => 1 - v);
function pieces(m, w, h) {
  const seen = new Uint8Array(m.length), out = [];
  for (let s = 0; s < m.length; s++) if (m[s] && !seen[s]) {
    const px = [s]; seen[s] = 1;
    for (let k = 0; k < px.length; k++) {
      const i = px[k], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < m.length && m[j] && !seen[j]) { seen[j] = 1; px.push(j); }
    }
    out.push({ px, edge: px.some((i) => { const x = i % w, y = (i / w) | 0; return x === 0 || y === 0 || x === w - 1 || y === h - 1; }) });
  }
  return out;
}
function filled(px, w, h) {
  // The piece with its holes filled: everything the outside cannot reach.
  const m = new Uint8Array(w * h), out = new Uint8Array(w * h), q = [];
  for (const i of px) m[i] = 1;
  for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; if (!m[i] && (x === 0 || y === 0 || x === w - 1 || y === h - 1)) { out[i] = 1; q.push(i); } }
  for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !m[j] && !out[j]) { out[j] = 1; q.push(j); } }
  return out.map((v) => 1 - v);
}
function boxMean(p, r) {
  const { w, h } = p, t = new Float32Array(p.d.length), q = picture(w, h);
  for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += p.d[(y * w + x + r) * 3 + c]; n++; } if (x - r - 1 >= 0) { s -= p.d[(y * w + x - r - 1) * 3 + c]; n--; } if (x >= 0) t[(y * w + x) * 3 + c] = s / n; } }
  for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += t[((y + r) * w + x) * 3 + c]; n++; } if (y - r - 1 >= 0) { s -= t[((y - r - 1) * w + x) * 3 + c]; n--; } if (y >= 0) q.d[(y * w + x) * 3 + c] = s / n; } }
  return q;
}
const bil = (A, w, h, x, y) => { x -= 0.5; y -= 0.5; if (x < 0 || y < 0 || x > w - 1.001 || y > h - 1.001) return NaN; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * w + x0; return (A[i] * (1 - fx) + A[i + 1] * fx) * (1 - fy) + (A[i + w] * (1 - fx) + A[i + w + 1] * fx) * fy; };

// ---- The light over the floor, made smooth. ----
// Per colour, the log of the light as a polynomial of degree 6 across the picture, fitted to the middles of 10 × 10
// blocks of bare board; blocks far off the fit (a ruler, the box's walls) are dropped and the fit made again. The
// board's own grain and the sensor's noise drop out; the light and the lens's darker corners, which change smoothly,
// stay.
const POLY = 6, NTERM = ((POLY + 1) * (POLY + 2)) / 2;
const powers = (v) => { const o = [1]; for (let i = 1; i <= POLY; i++) o.push(o[i - 1] * v); return o; };
function smoothLight(F, skip) {
  const { w, h } = F, B = 10, blocks = [];
  const terms = (x, y) => { const X = powers((2 * x) / w - 1), Y = powers((2 * y) / h - 1), t = []; for (let i = 0; i <= POLY; i++) for (let j = 0; i + j <= POLY; j++) t.push(X[i] * Y[j]); return t; };
  for (let by = 0; by + B <= h; by += B) for (let bx = 0; bx + B <= w; bx += B) {
    const v = [[], [], []];
    for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const i = y * w + x; if (!(skip && skip[i])) for (let c = 0; c < 3; c++) v[c].push(F.d[i * 3 + c]); }
    if (v[0].length < 0.6 * B * B) continue;
    const m = v.map(median);
    if (m.every((x) => x > 0)) blocks.push({ t: terms(bx + B / 2, by + B / 2), v: m.map(Math.log), on: true });
  }
  const fit = () => [0, 1, 2].map((c) => {
    const A = Array.from({ length: NTERM }, () => new Array(NTERM).fill(0)), b = new Array(NTERM).fill(0);
    for (const k of blocks) if (k.on) for (let i = 0; i < NTERM; i++) { b[i] += k.t[i] * k.v[c]; for (let j = 0; j < NTERM; j++) A[i][j] += k.t[i] * k.t[j]; }
    return solve(A, b);
  });
  let coef = fit();
  for (const cut of [0.25, 0.03, 0.012]) {
    for (const k of blocks) k.on = [0, 1, 2].every((c) => Math.abs(k.t.reduce((a, t, i) => a + t * coef[c][i], 0) - k.v[c]) < cut);
    coef = fit();
  }
  const L = picture(w, h);
  for (let y = 0; y < h; y++) {
    const Y = powers((2 * (y + 0.5)) / h - 1), row = coef.map((cc) => { const a = new Array(POLY + 1).fill(0); let k = 0; for (let i = 0; i <= POLY; i++) for (let j = 0; i + j <= POLY; j++) a[i] += cc[k++] * Y[j]; return a; });
    for (let x = 0; x < w; x++) { const X = (2 * (x + 0.5)) / w - 1; for (let c = 0; c < 3; c++) { let v = 0; for (let i = POLY; i >= 0; i--) v = v * X + row[c][i]; L.d[(y * w + x) * 3 + c] = Math.exp(v); } }
  }
  return L;
}

// ---- The rulers. ----
// Two rulers on the board at 90°, each marked every millimetre along one long edge. A ruler is far paler than the
// board, so in the picture over its smooth light (held between 1 and 1.8, so that its marks count for little) its long
// edges are the strongest straight steps, in two directions at 90°. Along each edge the step is found to a fraction of
// a pixel and a straight line put through it. In from the marked edge the marks make rows of dips: their spacing, and
// then, a few marks at a time, where they fall (the phase of that spacing) give, all along the ruler, which millimetre
// is where. From both rulers together: the board's plane in the picture (a homography from millimetres to pixels).
// Fast Fourier transform, in place (the length a power of 2).
function fft(re, im) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) {
    let b = N >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a), hl = len >> 1;
    for (let i = 0; i < N; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < hl; k++) {
        const p = i + k, q = p + hl, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
const RULER = 2; // a ruler's thickness (mm): its marks lie this much above the board
function rulersIn(F) {
  const { w, h } = F, n = w * h, L0 = smoothLight(F, null), Yr = new Float32Array(n), Yc = new Float32Array(n);
  for (let i = 0; i < n; i++) { Yr[i] = lum(F.d, i * 3) / Math.max(lum(L0.d, i * 3), 1e-6); Yc[i] = Math.min(Math.max(Yr[i], 1), 1.8); }
  const E = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, gx = (Yc[i - w + 1] + 2 * Yc[i + 1] + Yc[i + w + 1] - Yc[i - w - 1] - 2 * Yc[i - 1] - Yc[i + w - 1]) / 8;
    const gy = (Yc[i + w - 1] + 2 * Yc[i + w] + Yc[i + w + 1] - Yc[i - w - 1] - 2 * Yc[i - w] - Yc[i - w + 1]) / 8, m = Math.hypot(gx, gy);
    if (m < 0.05) continue;
    E.push([x + 0.5, y + 0.5, gx, gy, m, ((Math.atan2(gy, gx) * 180) / Math.PI + 360) % 180]);
  }
  // The rulers' two directions (each as the angle of the way across it): of all angles a quarter degree apart, those
  // across which the edge pixels pile up onto the fewest, fullest lines; the second within 8° of 90° from the first.
  // (By where the pixels lie, not by which way each one's step faces: a straight edge drawn in pixel steps still lines up.)
  const off = w + h, piles = new Float64Array(2 * off + 2);
  const pile = (deg) => {
    const c = Math.cos((deg * Math.PI) / 180), sn = Math.sin((deg * Math.PI) / 180);
    piles.fill(0);
    for (const e of E) piles[Math.round(e[0] * c + e[1] * sn) + off] += e[4];
    let v = 0; for (const q of piles) v += q * q;
    return v;
  };
  let a1 = 0, b1 = -1;
  for (let k = 0; k < 720; k++) { const v = pile(k / 4); if (v > b1) [a1, b1] = [k / 4, v]; }
  let a2 = (a1 + 90) % 180, b2 = -1;
  for (let k = -32; k <= 32; k++) { const d = (a1 + 90 + k / 4 + 180) % 180, v = pile(d); if (v > b2) [a2, b2] = [d, v]; }
  const corners = [[0, 0], [w, 0], [0, h], [w, h]];
  const one = (ad) => {
    const a = (ad * Math.PI) / 180, nv = [Math.cos(a), Math.sin(a)], uv = [-nv[1], nv[0]], cs = corners.map((c) => c[0] * uv[0] + c[1] * uv[1]), tmin = Math.min(...cs), tmax = Math.max(...cs);
    const sel = E.filter((e) => { const d = (((e[5] - ad) % 180) + 180) % 180; return Math.min(d, 180 - d) <= 15; });
    if (sel.length < 50) return null;
    const rs = sel.map((e) => e[0] * nv[0] + e[1] * nv[1]), r0 = Math.floor(Math.min(...rs)), N = Math.ceil(Math.max(...rs)) - r0 + 2, Hp = new Float64Array(N), Hm = new Float64Array(N);
    sel.forEach((e, k) => { const b = Math.round(rs[k] - r0); if (e[2] * nv[0] + e[3] * nv[1] > 0) Hp[b] += e[4]; else Hm[b] += e[4]; });
    const s3 = (H, i) => (H[i - 1] || 0) + 2 * (H[i] || 0) + (H[i + 1] || 0);
    let best = { v: 0 };
    for (let i = 0; i < N; i++) for (let g = 20; g <= 250 && i + g < N; g++) { const v = s3(Hp, i) + s3(Hm, i + g); if (v > best.v) best = { v, lo: r0 + i, hi: r0 + i + g }; }
    if (!best.lo) return null;
    // Each long edge to a fraction of a pixel (half-way between the board and the ruler either side of it, where the
    // ruler is at least 1.6 times as bright as the board beside it, however the light falls), then a straight line
    // through it: offset = al + be · t. (Looked for near
    // the line found so far, three times over, as the found direction is only to the nearest degree.)
    const edge = (r, into) => {
      let line = { al: r, be: 0 }, use = [];
      for (let round = 0; round < 3; round++) {
        const pts = [];
        for (let t = tmin; t <= tmax; t += 3) {
          const prof = [], r0 = line.al + line.be * t;
          for (let q = r0 - 6; q <= r0 + 6; q += 0.25) prof.push(bil(Yr, w, h, t * uv[0] + q * nv[0], t * uv[1] + q * nv[1]));
          if (prof.some(isNaN)) continue;
          const outer = into > 0 ? prof[0] : prof.at(-1), inner = into > 0 ? prof.at(-1) : prof[0];
          if (!(outer > 0 && inner > 1.6 * outer)) continue;
          const lv = (outer + inner) / 2;
          for (let k = 0; k + 1 < prof.length; k++) if ((prof[k] - lv) * (prof[k + 1] - lv) <= 0 && (prof[k + 1] - prof[k]) * into > 0) { pts.push([t, r0 - 6 + 0.25 * (k + (lv - prof[k]) / (prof[k + 1] - prof[k]))]); break; }
        }
        use = pts;
        for (let pass = 0; pass < 3 && use.length >= 10; pass++) {
          const n2 = use.length, st = use.reduce((s, p) => s + p[0], 0), sr = use.reduce((s, p) => s + p[1], 0), stt = use.reduce((s, p) => s + p[0] * p[0], 0), str = use.reduce((s, p) => s + p[0] * p[1], 0);
          const be = (n2 * str - st * sr) / (n2 * stt - st * st);
          line = { al: (sr - be * st) / n2, be };
          use = pts.filter((p) => Math.abs(p[1] - line.al - line.be * p[0]) < 0.5);
        }
        if (use.length < 10) return null;
        use = pts.filter((p) => Math.abs(p[1] - line.al - line.be * p[0]) < 1.5);
      }
      return { ...line, into, ts: use.map((p) => p[0]) };
    };
    const sides = [edge(best.lo, 1), edge(best.hi, -1)].filter(Boolean);
    if (!sides.length) return null;
    // How far along the ruler runs unbroken: the longest stretch along which one edge or the other is seen (within a
    // pixel and a half of its line).
    const ts = sides.flatMap((e) => e.ts).sort((a, b) => a - b);
    let t0 = ts[0], t1 = ts[0];
    for (let k = 1, from = ts[0]; k <= ts.length; k++) if (k === ts.length || ts[k] - ts[k - 1] > 12) { if (ts[k - 1] - from > t1 - t0) [t0, t1] = [from, ts[k - 1]]; from = ts[k]; }
    // Depth by depth in from each long edge (to half the ruler's width): the marks' spacing. A row of thin marks
    // repeats at its spacing and at every whole fraction of it, and not half-way between: of all spacings from 3 pixels
    // to an eighth of the ruler in view, the one whose first few repeats stand highest above its half-way ones.
    // (Each row of samples is cut to its longest stretch inside the picture; t of sample j is ta + j / 2.)
    const profile = (e, d) => {
      let s = [], ta = t0 + 3, best = { s, ta };
      for (let t = t0 + 3; t <= t1 - 3; t += 0.5) {
        let v = 0;
        for (let k = -1; k <= 1; k++) { const q = e.al + e.be * t + e.into * (d + 0.25 * k); v += bil(Yr, w, h, t * uv[0] + q * nv[0], t * uv[1] + q * nv[1]) / 3; }
        if (isNaN(v)) { s = []; ta = t + 0.5; } else { s.push(v); if (s.length > best.s.length) best = { s, ta }; }
      }
      return best;
    };
    const repeat = ({ s, ta }) => {
      // Less its slow change (a cubic through it), and tapered at the ends for the spectrum.
      const M = s.length;
      if (M < 64) return null;
      const Q = Array.from({ length: 4 }, () => [0, 0, 0, 0]), b = [0, 0, 0, 0], pw = (j) => { const x = (2 * j) / (M - 1) - 1; return [1, x, x * x, x * x * x]; };
      s.forEach((v, j) => { const r = pw(j); for (let a = 0; a < 4; a++) { b[a] += r[a] * v; for (let c = 0; c < 4; c++) Q[a][c] += r[a] * r[c]; } });
      const cf = solve(Q, b), z = s.map((v, j) => v - pw(j).reduce((a, r, k) => a + r * cf[k], 0));
      let N = 1; while (N < 4 * M) N *= 2;
      const re = new Float64Array(N), im = new Float64Array(N);
      z.forEach((v, j) => { re[j] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (M - 1))); });
      fft(re, im);
      // Bin i is i · 2 / N repeats per pixel (the samples are half a pixel apart): a spacing of N / 2i pixels. A spacing
      // counts only if its own first repeat is strong (not just every other one of the true spacing's).
      const S = new Float64Array(N >> 1); for (let k = 0; k < S.length; k++) S[k] = re[k] * re[k] + im[k] * im[k];
      const pk = (at, hh) => { let v = 0; const r = Math.ceil(hh / 2), k0 = Math.round(at); for (let k = Math.max(1, k0 - r); k <= Math.min(S.length - 1, k0 + r); k++) v = Math.max(v, S[k]); return v; };
      const i0 = Math.ceil((N * 8) / M), i1 = Math.floor(N / 6), all = [];
      for (let i = i0; i <= i1; i++) all.push(S[i]);
      const most = Math.max(...all);
      let top = null;
      for (let i = i0; i <= i1; i++) {
        if (pk(i, 1) < 0.25 * most) continue;
        const nh = Math.max(1, Math.min(4, Math.floor((0.45 * N) / (2 * i))));
        let on = 0, off = 0; for (let hh = 1; hh <= nh; hh++) { on += pk(hh * i, hh); off += pk((hh - 0.5) * i, hh); }
        if (!top || (on - off) / nh > top.v) top = { v: (on - off) / nh, i, nh };
      }
      if (!top || top.v < 10 * median(all)) return null;
      // The spacing to a fraction of a bin, from the highest of the repeats used.
      let k = top.nh * top.i; for (let q = k - Math.ceil(top.nh / 2); q <= k + Math.ceil(top.nh / 2); q++) if (q > 0 && q < S.length - 1 && S[q] > S[k]) k = q;
      const dk = (0.5 * (S[k - 1] - S[k + 1])) / (S[k - 1] - 2 * S[k] + S[k + 1]);
      // How clean: the share of all the row's change (finer than the longest spacing looked for) that lies in the
      // spacing's repeats (each with its spread, 2N/M bins either side).
      const lobe = Math.ceil((2 * N) / M);
      let on = 0, tot = 0;
      for (let q = i0 - lobe; q < N >> 2; q++) tot += S[q];
      for (let hh = 1; hh * top.i < N >> 2; hh++) for (let q = hh * top.i - lobe; q <= hh * top.i + lobe; q++) on += S[q];
      return { s: z, ta, P: (top.nh * N) / (2 * (k + (Math.abs(dk) < 1 ? dk : 0))), clean: on / tot };
    };
    // All across the ruler from its cleaner edge (the one seen along more of its length; the marked edge is broken by
    // the marks), the spacings come in bands, runs of three or more depths alike. On the marked half: farthest from that
    // edge the centimetres (and their numbers), nearer it every 5 mm (at exactly half their spacing), nearest every millimetre (often too fine for the
    // picture, and then seen as some other spacing). The marked half is the one with a band at half the spacing of its
    // farthest (the 5 mm under the centimetres); if both halves have one (inches on the other edge), the one whose
    // farthest band is the finer.
    const e = sides.reduce((a, x) => (x.ts.length > a.ts.length ? x : a)), W = best.hi - best.lo, out = [];
    let cur = [];
    for (let d = 1; d <= W - 1; d += 0.5) {
      const r = repeat(profile(e, d));
      if (r && cur.length && Math.abs(r.P / cur.at(-1).r.P - 1) < 0.015) cur.push({ d, r });
      else { if (cur.length >= 3) out.push(cur); cur = r ? [{ d, r }] : []; }
    }
    if (cur.length >= 3) out.push(cur);
    // Each band by its cleanest depth (away from the band's ends, where the next marks begin).
    const reps = out.map((b) => b.reduce((a, x) => (x.r.clean > a.r.clean ? x : a)));
    const halves = [reps.filter((z) => z.d < W / 2), reps.filter((z) => z.d >= W / 2).reverse()].filter((b) => b.length).map((b) => {
      const deep = b.at(-1);
      return { deep, half: b.findLast((z) => z !== deep && Math.abs((2 * z.r.P) / deep.r.P - 1) < 0.015) };
    });
    if (!halves.length) return null;
    const mk = halves.reduce((a, x) => (!!x.half !== !!a.half ? (x.half ? x : a) : x.deep.r.P < a.deep.r.P ? x : a));
    return { e, uv, nv, ...mk };
  };
  const [A0, B0] = [one(a1), one(a2)];
  if (!A0 || !B0) return null;
  // Which marks each ruler's deepest band is: the centimetres where a band at half their spacing lies nearer the edge;
  // otherwise 10 or 5 mm, whichever gives it the other ruler's pixels per millimetre (10 if neither ruler settles it).
  let pick = null;
  for (const ma of A0.half ? [10] : [10, 5]) for (const mb of B0.half ? [10] : [10, 5]) {
    const v = Math.abs(Math.log((A0.deep.r.P / ma) * (mb / B0.deep.r.P)));
    if (!pick || v < pick.v - 1e-9) pick = { v, ma, mb };
  }
  if (pick.v > Math.log(1.15)) return null;
  // Where the marks fall, a few at a time, along the band at 5 mm where there is one.
  const track = (R, mm) => {
    const use = R.half || R.deep, step = R.half ? mm / 2 : mm, D = use.d, P = use.r.P, sig = use.r.s, M = sig.length, { e, uv, nv } = R, tmin = use.r.ta;
    const half = Math.round(8 * P), win = [];
    for (let c = half; c + half < M; c += Math.max(1, Math.round(2 * P))) {
      let re = 0, im = 0;
      for (let j = c - half; j <= c + half; j++) { const t = tmin + 0.5 * j, ph = (2 * Math.PI * t) / P, wt = 0.5 + 0.5 * Math.cos((Math.PI * (j - c)) / (half + 1)); re += wt * sig[j] * Math.cos(ph); im -= wt * sig[j] * Math.sin(ph); }
      win.push({ t: tmin + 0.5 * c, amp: Math.hypot(re, im), ph: Math.atan2(im, re) });
    }
    const amp = median(win.map((x) => x.amp));
    let run = [], cur = [];
    for (const x of [...win, null]) { if (x && x.amp >= 0.4 * amp) cur.push(x); else { if (cur.length > run.length) run = cur; cur = []; } }
    if (run.length < 8) return null;
    let Ph = run[0].ph;
    const all = run.map((x, i) => { if (i) { let d = x.ph - run[i - 1].ph; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); Ph += d; } const q = e.al + e.be * x.t + e.into * D; return { p: [x.t * uv[0] + q * nv[0], x.t * uv[1] + q * nv[1]], t: x.t, k: step * (x.t / P + (Ph - Math.PI) / (2 * Math.PI)) }; });
    // Millimetre at t along the ruler: (α t + β) / (γ t + 1), fitted again without any place more than three times the
    // typical miss (and a twentieth of a millimetre) off it.
    let pts = all, kOf = null;
    for (let pass = 0; pass < 3; pass++) {
      const Q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
      for (const q of pts) { const T = q.t / 1000, row = [T, 1, -T * q.k]; for (let i = 0; i < 3; i++) { b[i] += row[i] * q.k; for (let j = 0; j < 3; j++) Q[i][j] += row[i] * row[j]; } }
      const [al, be, ga] = solve(Q, b), f = (t) => (al * (t / 1000) + be) / (ga * (t / 1000) + 1), lim = Math.max(0.05, 3 * 1.48 * median(all.map((q) => Math.abs(q.k - f(q.t)))));
      kOf = f;
      pts = all.filter((q) => Math.abs(q.k - f(q.t)) < lim);
      if (pts.length < 8) return null;
    }
    return { pts, kOf, uv, nv, e, D };
  };
  const [A, B] = [track(A0, pick.ma), track(B0, pick.mb)];
  if (!A || !B) return null;
  // The two lines of marks cross at the board's (0, 0); along them the millimetres count from there.
  const lineOf = (R) => ({ p: [(R.e.al + R.e.into * R.D) * R.nv[0], (R.e.al + R.e.into * R.D) * R.nv[1]], d: [R.uv[0] + R.e.be * R.nv[0], R.uv[1] + R.e.be * R.nv[1]] });
  const la = lineOf(A), lb = lineOf(B), det = la.d[0] * -lb.d[1] + lb.d[0] * la.d[1], rx = lb.p[0] - la.p[0], ry = lb.p[1] - la.p[1], s = (rx * -lb.d[1] + lb.d[0] * ry) / det;
  const c = [la.p[0] + la.d[0] * s, la.p[1] + la.d[1] * s], ka = A.kOf(c[0] * A.uv[0] + c[1] * A.uv[1]), kb = B.kOf(c[0] * B.uv[0] + c[1] * B.uv[1]);
  const src = [...A.pts.map((q) => [q.k - ka, 0]), ...B.pts.map((q) => [0, q.k - kb])], dst = [...A.pts, ...B.pts].map((q) => q.p), H = fitH(src, dst);
  const miss = Math.sqrt(src.reduce((a, q, i) => { const p = apply3(H, ...q); return a + (p[0] - dst[i][0]) ** 2 + (p[1] - dst[i][1]) ** 2; }, 0) / src.length);
  globalThis.DBG && (globalThis.DBG.last = { A, B, ka, kb, A0, B0, pick });
  const pale = new Uint8Array(n); for (let i = 0; i < n; i++) pale[i] = Yr[i] > 1.4 ? 1 : 0;
  return { H, zone: grow(pale, w, h, 3), miss, marks: src.length };
}
// A homography from millimetres to pixels, by least squares, in coordinates centred and scaled so the sums stay sound.
function fitH(src, dst) {
  const nrm = (P) => { const c = [0, 1].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length), s = Math.SQRT2 / (P.reduce((a, p) => a + Math.hypot(p[0] - c[0], p[1] - c[1]), 0) / P.length); return { c, s, P: P.map((p) => [(p[0] - c[0]) * s, (p[1] - c[1]) * s]) }; };
  const a = nrm(src), b = nrm(dst), A = Array.from({ length: 8 }, () => new Array(8).fill(0)), r = new Array(8).fill(0);
  a.P.forEach(([x, y], i) => {
    const [u, v] = b.P[i];
    for (const [row, rhs] of [[[x, y, 1, 0, 0, 0, -u * x, -u * y], u], [[0, 0, 0, x, y, 1, -v * x, -v * y], v]]) for (let j = 0; j < 8; j++) { r[j] += row[j] * rhs; for (let k = 0; k < 8; k++) A[j][k] += row[j] * row[k]; }
  });
  const g = solve(A, r);
  return mul3(mul3([[1 / b.s, 0, b.c[0]], [0, 1 / b.s, b.c[1]], [0, 0, 1]], [[g[0], g[1], g[2]], [g[3], g[4], g[5]], [g[6], g[7], 1]]), [[a.s, 0, -a.s * a.c[0]], [0, a.s, -a.s * a.c[1]], [0, 0, 1]]);
}

// ---- The camera. ----
// From the board's homography and the lens's focal length f (pixels), with the middle of the picture straight ahead of
// the lens: the board's axes and the lens's place over it. Then any plane parallel to the board, z mm above it, has its
// own homography, so a point seen at height z can be put back to millimetres on the board.
function cameraOf(H, f, w, h) {
  const col = (j) => [(H[0][j] - (w / 2) * H[2][j]) / f, (H[1][j] - (h / 2) * H[2][j]) / f, H[2][j]], a = col(0), b = col(1), c = col(2);
  let lam = 2 / (Math.hypot(...a) + Math.hypot(...b));
  if (c[2] * lam < 0) lam = -lam;
  const r1 = unit3(a.map((v) => v * lam)), r3 = unit3(cross3(r1, b.map((v) => v * lam))), r2 = cross3(r3, r1), t = c.map((v) => v * lam), up = dot3(r3, t) < 0 ? r3 : r3.map((v) => -v);
  return { f, w, h, r1, r2, t, up, dist: -dot3(up, t) };
}
const planeOf = (cam, z) => {
  const T = cam.t.map((v, k) => v + (z - RULER) * cam.up[k]), K = (v) => [cam.f * v[0] + (cam.w / 2) * v[2], cam.f * v[1] + (cam.h / 2) * v[2], v[2]], c = [K(cam.r1), K(cam.r2), K(T)];
  return [0, 1, 2].map((i) => [c[0][i], c[1][i], c[2][i]]);
};
const imageAt = (cam, z, X) => apply3(planeOf(cam, z), X[0], X[1]);
const floorAt = (cam, z, p) => apply3(inv3(planeOf(cam, z)), p[0], p[1]);
const nadirOf = (cam) => [-dot3(cam.t, cam.r1), -dot3(cam.t, cam.r2)];

// ---- Where an edge is. ----
// Near each side of a guessed outline, the change across the side in any of the three colours is measured (on a
// square-root scale, so that a dark book's edge counts too). A book's edge is a straight line that runs the whole side,
// sharp all along it, where print near the edge or the sensor's noise is sharp only here and there: so every straight
// line near the side is scored by how sharp it is along at least three quarters of its length. Of the lines nearly as
// sharp as the sharpest, the one taken is the outermost (the book against the floor) or, where a side of the book shows
// below the top's edge, the one nearest where that edge should be. The corners are where the four lines meet.
// sides[s]: { lo, hi } the offsets to look at across side s (outward positive, pixels), and, for a side whose top edge
// is expected inside the outline, at: [offset near its start, offset near its end] and slack: how far from there.
const prepped = new WeakMap();
function prep(p) {
  if (!prepped.has(p)) {
    const w = p.w, Y = [0, 1, 2].map(() => new Float32Array(w * p.h));
    for (let y = 1; y < p.h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += Math.sqrt(Math.max(p.d[((y + dy) * w + x + dx) * 3 + c], 0));
      Y[c][y * w + x] = s / 9;
    }
    prepped.set(p, Y);
  }
  return prepped.get(p);
}
export function findCorners(p, guess, sides = []) {
  const w = p.w, Y = prep(p), NS = 48, step = 0.5, lines = [];
  let weak = 0;
  const at = (c, x, y) => { x -= 0.5; y -= 0.5; const x0 = Math.max(0, Math.min(w - 2, Math.floor(x))), y0 = Math.max(0, Math.min(p.h - 2, Math.floor(y))), fx = x - x0, fy = y - y0, Q = Y[c];
    return (Q[y0 * w + x0] * (1 - fx) + Q[y0 * w + x0 + 1] * fx) * (1 - fy) + (Q[(y0 + 1) * w + x0] * (1 - fx) + Q[(y0 + 1) * w + x0 + 1] * fx) * fy; };
  for (let s = 0; s < 4; s++) {
    const o = { lo: -10, hi: 10, ...sides[s] }, NT = Math.round((o.hi - o.lo) / step) + 1;
    const A = guess[s], B = guess[(s + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], n = [u[1], -u[0]];
    const place = (k, t) => { const f = 0.1 + (0.8 * k) / (NS - 1); return [A[0] + (B[0] - A[0]) * f + n[0] * t, A[1] + (B[1] - A[1]) * f + n[1] * t]; };
    // Across the side at each place: how fast the brightness changes, how fast the colour does (each colour's share of
    // the three, which a shadow leaves as it was), the brightness itself, and how far the colour is from the board's.
    let grads = [];
    const hues = [], lum = [], tint = [];
    for (let k = 0; k < NS; k++) {
      const prof = [0, 1, 2].map((c) => Array.from({ length: NT }, (_, i) => at(c, ...place(k, o.lo + i * step))));
      const share = [0, 2].map((c) => prof[c].map((q, i) => (q * q) / (prof[0][i] ** 2 + prof[1][i] ** 2 + prof[2][i] ** 2 + 0.01)));
      grads.push(Array.from({ length: NT }, (_, i) => (i && i < NT - 1 ? Math.max(...prof.map((q) => Math.abs(q[i + 1] - q[i - 1]))) : 0)));
      hues.push(Array.from({ length: NT }, (_, i) => (i && i < NT - 1 ? Math.max(...share.map((q) => Math.abs(q[i + 1] - q[i - 1]))) : 0)));
      lum.push(prof[0].map((q, i) => (q + prof[1][i] + prof[2][i]) / 3));
      tint.push(share[0].map((q, i) => Math.max(Math.abs(q - 1 / 3), Math.abs(share[1][i] - 1 / 3))));
    }
    // Every line from offset i0 at the first place to i1 at the last, and how sharp it is along three quarters of it.
    const aim = o.at && o.at.map((t) => (t - o.lo) / step), lim = o.at ? o.slack / step : Infinity;
    const score = (G, part) => {
      const out = [];
      for (let i0 = 1; i0 < NT - 1; i0++) for (let i1 = 1; i1 < NT - 1; i1++) {
        if (aim && (Math.abs(i0 - aim[0]) > lim || Math.abs(i1 - aim[1]) > lim)) continue;
        const v = [];
        for (let k = 0; k < NS; k++) { const f = i0 + ((i1 - i0) * k) / (NS - 1), i = Math.floor(f), q = f - i; v.push(G[k][i] * (1 - q) + G[k][Math.min(i + 1, NT - 1)] * q); }
        v.sort((x, y) => x - y);
        out.push({ i0, i1, m: v[Math.floor(NS * part)] });
      }
      return out;
    };
    let scored = score(grads, 0.25);
    const best = Math.max(0, ...scored.map((x) => x.m));
    if (!(best > 0.003)) {
      weak++;
      const t = o.at || [0, 0], P0 = place(0, t[0]), P1 = place(NS - 1, t[1]), dl = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
      lines.push({ p: P0, d: [(P1[0] - P0[0]) / dl, (P1[1] - P0[1]) / dl] });
      continue;
    }
    // The chosen line, taken uphill to the crest of its own edge (never across the dip to the next); then moved, a tenth
    // of a pixel at a time, to where it is sharpest on average (all along the side, so the sensor's noise counts little).
    // The outermost strong line, or on a side with an aim the strong line nearest to it.
    const miss = (x) => Math.abs(x.i0 - aim[0]) + Math.abs(x.i1 - aim[1]);
    const choose = (S, top) => { const strong = S.filter((x) => x.m >= top / 3); if (aim) return strong.reduce((a, x) => (miss(x) < miss(a) ? x : a)); const out = Math.max(...strong.map((x) => x.i0 + x.i1)); return strong.filter((x) => x.i0 + x.i1 === out).reduce((a, x) => (x.m > a.m ? x : a)); };
    let pick = choose(scored, best);
    // A dark cover's own shadow beside it is as dark as the cover, and so may be the book's side below it: the sharpest
    // change in brightness is then the shadow's far rim or the book's foot. Where the colour (which a shadow leaves as
    // it was) changes clearly further in (the outermost of its sharpest changes), and the strip between is darker than
    // the bare board (1 here) and of the board's colour (a shadow or the pages' edge, not a margin of the cover), the
    // side is where the colour changes.
    // (Not on a side marked plain: a standing book's cover, in its own shade, is dark all over.)
    const tinted = score(hues, 0.5), most = Math.max(0, ...tinted.map((x) => x.m));
    if (most > 0.04 && !o.plain) {
      const sharpest = tinted.filter((x) => x.m >= 0.7 * most), out = Math.max(...sharpest.map((x) => x.i0 + x.i1)), c = sharpest.filter((x) => x.i0 + x.i1 === out).reduce((a, x) => (x.m > a.m ? x : a));
      let strip = 0, off = 0, ns = 0;
      for (let k = 0; k < NS; k++) {
        const g = k / (NS - 1), from = c.i0 + (c.i1 - c.i0) * g, to = pick.i0 + (pick.i1 - pick.i0) * g;
        for (let i = Math.ceil(from + 1); i <= to - 1; i++) { strip += lum[k][i]; off += tint[k][i]; ns++; }
      }
      if (pick.i0 + pick.i1 - c.i0 - c.i1 > 3 && ns && strip / ns < 0.92 && off / ns < 0.05) { pick = c; grads = hues; scored = tinted; }
    }
    const M = new Map(scored.map((x) => [x.i0 * NT + x.i1, x]));
    for (let up = true; up; ) {
      up = false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const x = M.get((pick.i0 + a) * NT + pick.i1 + b); if (x && x.m > pick.m) { pick = x; up = true; } }
    }
    const sharp = (f0, f1) => { let v = 0; for (let k = 0; k < NS; k++) { const f = Math.min(Math.max(f0 + ((f1 - f0) * k) / (NS - 1), 0), NT - 1.001), i = Math.floor(f), q = f - i; v += grads[k][i] * (1 - q) + grads[k][i + 1] * q; } return v; };
    let fine = { f0: pick.i0, f1: pick.i1, v: -1 };
    for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) { const f0 = pick.i0 + a * 0.2, f1 = pick.i1 + b * 0.2, v = sharp(f0, f1); if (v > fine.v) fine = { f0, f1, v }; }
    const P0 = place(0, o.lo + fine.f0 * step), P1 = place(NS - 1, o.lo + fine.f1 * step), dl = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
    lines.push({ p: P0, d: [(P1[0] - P0[0]) / dl, (P1[1] - P0[1]) / dl] });
  }
  const meet = (a, b) => { const det = a.d[0] * -b.d[1] + b.d[0] * a.d[1], rx = b.p[0] - a.p[0], ry = b.p[1] - a.p[1], t = (rx * -b.d[1] + b.d[0] * ry) / det; return [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t]; };
  const corners = [0, 1, 2, 3].map((s) => meet(lines[(s + 3) % 4], lines[s]));
  corners.weak = weak;
  return corners;
}

// ---- From the cover (u, v in 0..1) to the picture. ----
export function homography(c) {
  const U = [[0, 0], [1, 0], [1, 1], [0, 1]], A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = U[i], [x, y] = c[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
  }
  const h = solve(A, b);
  return [[h[0], h[1], h[2]], [h[3], h[4], h[5]], [h[6], h[7], 1]];
}
const toImage = (H, u, v) => { const z = H[2][0] * u + H[2][1] * v + H[2][2]; return [(H[0][0] * u + H[0][1] * v + H[0][2]) / z, (H[1][0] * u + H[1][1] * v + H[1][2]) / z]; };
// ---- The white patches and the light traps. ----
// On each side of the view (owner, 10 Dec 2026: "These should be in both sides") the board carries a small matte white
// patch (PTFE: plumber's thread-seal tape wound many times round a card, or a PTFE offcut; owner's choice, 10 Dec 2026,
// as barcodes' white boxes are often off-white) and a light trap (a hole about 3 cm across over a cup lined with black
// felt, which sends back almost nothing; owner's choice, 10 Dec 2026). The whites say what colour the board is and,
// being the same stuff, should agree. The traps show the haze every lens spreads over the whole picture (a share of the
// picture's light, a little more on one side than the other), which makes dark colours lighter and greyer, so that it
// can be taken off. Each is a piece much paler or much darker than the board round it, about as long as it is wide.
function patchesIn(F, L, test) {
  const { w, h } = F, n = w * h, m = new Uint8Array(n), out = [];
  for (let i = 0; i < n; i++) m[i] = test(lum(F.d, i * 3) / Math.max(lum(L.d, i * 3), 1e-9)) ? 1 : 0;
  for (const p of pieces(m, w, h)) {
    if (p.px.length < 300 || p.edge) continue;
    const r = rectOf(filled(p.px, w, h), w, h), a = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), b = Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]);
    if (Math.max(a, b) <= 3 * Math.min(a, b) && p.px.length >= 0.6 * a * b) out.push(p);
  }
  return out.sort((a, b) => b.px.length - a.px.length).map((p) => {
    let x = 0, y = 0;
    for (const i of p.px) { x += (i % w) + 0.5; y += ((i / w) | 0) + 0.5; }
    return { core: shrink(filled(p.px, w, h), w, h, 3), at: [x / p.px.length, y / p.px.length] };
  });
}
const meanOf = (F) => { const m = [0, 0, 0]; for (let i = 0; i < F.d.length; i++) m[i % 3] += (3 * F.d[i]) / F.d.length; return m; };
const medianIn = (F, core, D) => [0, 1, 2].map((c) => { const v = []; for (let i = 0; i < core.length; i++) if (core[i]) v.push(F.d[i * 3 + c] / (D ? D.d[i * 3 + c] : 1)); return median(v); });
// The haze at each trap: what it shows, unless something lies over it; then the lens's usual share of the mean there.
function hazeOf(F, traps, shares) {
  const m = meanOf(F);
  return traps.map((t, j) => { const usual = shares[j].map((v, c) => v * m[c]), seen = medianIn(F, t.core); return { at: t.at, z: lumOf(seen) <= 2 * lumOf(usual) ? seen : usual }; });
}
// Taken off: even with one trap; with two, changing in a straight line from one to the other.
function unhaze(F, hz) {
  const { w } = F, [a, b] = hz, d = b && [b.at[0] - a.at[0], b.at[1] - a.at[1]], dd = d ? d[0] * d[0] + d[1] * d[1] : 1;
  for (let i = 0; i < F.d.length; i += 3) {
    const p = i / 3, s = d ? Math.min(Math.max(((p % w) + 0.5 - a.at[0]) * d[0] + (((p / w) | 0) + 0.5 - a.at[1]) * d[1], -0.25 * dd), 1.25 * dd) / dd : 0;
    for (let c = 0; c < 3; c++) F.d[i + c] -= a.z[c] + (b ? s * (b.z[c] - a.z[c]) : 0);
  }
}

// ---- Set-up. ----
// The empty box, then the board raised on blocks to a few heights (its rulers, patches and traps going up with it).
// Each picture, its haze taken off, gives the smooth light over its board, and its rulers the board's plane; the
// heights themselves follow once the lens's height is known (learn).
export function setUp(empty, raised, T) {
  const pics = [empty, ...raised].map((cap) => {
    const F = linear(cap, T).F, m = meanOf(F), L = smoothLight(F, null), traps = patchesIn(F, L, (r) => r < 0.25).slice(0, 2);
    for (const t of traps) { t.z = medianIn(F, t.core); t.share = t.z.map((v, c) => v / m[c]); }
    return { F, m, traps, L };
  });
  // A white fastened to the box itself, not to the board, stays where it is in the picture when the board is raised
  // (whatever on the board passes behind it), and only the bulbs change its light: by it each set-up picture is brought
  // to the bulbs' level of the first. It is the white whose place keeps its brightness (within what bulbs may waver) in
  // every picture: a white on the board has moved on by the first raising and left darker board behind.
  const stays = (b, p) => { const z = lumOf(medianIn(pics[0].F, b.core)); let on = 0, all = 0; b.core.forEach((v, i) => { if (v) { all++; const l = lum(p.F.d, i * 3) / z; if (l > 0.6 && l < 1.6) on++; } }); return on > 0.9 * all; };
  const tab = patchesIn(pics[0].F, pics[0].L, (q) => q > 1.4).find((b) => pics.slice(1).every((p) => stays(b, p))), tabby = tab && grow(tab.core, pics[0].F.w, pics[0].F.h, 9);
  let lit = null;
  if (pics[0].traps.length < 2) throw new Error('a light trap is not in view');
  const shares = pics[0].traps.map((t) => t.share);
  if (!shares.every((v) => lumOf(v) <= 0.05)) throw new Error('a light trap is not dark: line it with black felt');
  const one = (p) => {
    unhaze(p.F, p.traps.length ? p.traps : [{ at: [0, 0], z: p.m.map((v, c) => ((shares[0][c] + shares[1][c]) / 2) * v) }]);
    if (tab) { const v = medianIn(p.F, tab.core); lit = lit || v; for (let i = 0; i < p.F.d.length; i++) p.F.d[i] *= lit[i % 3] / v[i % 3]; }
    const r = rulersIn(p.F);
    if (!r) throw new Error('the rulers are not clear in a set-up picture');
    const skip = Uint8Array.from(r.zone);
    if (tab) for (let i = 0; i < skip.length; i++) skip[i] |= tabby[i];
    for (const t of p.traps) { const g = grow(t.core, p.F.w, p.F.h, 9); for (let i = 0; i < skip.length; i++) skip[i] |= g[i]; }
    const L = smoothLight(p.F, skip);
    return { F: p.F, H: r.H, zone: r.zone, miss: r.miss, L, whites: patchesIn(p.F, L, (q) => q > 1.4).filter((t) => !tab || !t.core.some((v, i) => v && tabby[i])).slice(0, 2).map((t) => medianIn(p.F, t.core, L)) };
  };
  const base = one(pics[0]), ups = pics.slice(1).map(one), bw = base.whites;
  if (bw.length < 2) throw new Error('a white patch is not in view');
  // The two whites are the same stuff: if they differ, one is dirty.
  if (!(Math.max(...[0, 1, 2].map((c) => Math.abs(Math.log(bw[0][c] / bw[1][c])))) <= 0.02)) throw new Error('the two white patches differ: wipe them clean');
  const all = [base, ...ups].flatMap((u) => u.whites), white = [0, 1, 2].map((c) => median(all.map((x) => x[c]))), lums = [], sm = boxMean(base.F, 2), ref = picture(base.F.w, base.F.h);
  for (let i = 0; i < base.F.d.length; i += 3 * 97) lums.push(lum(base.F.d, i));
  // What each later picture is held against: the empty box, smoothed (half its noise gone) except where it is sharp
  // (the rulers' marks, the rims of the traps and patches): there, a 5-wide and a 3-wide mean of it differ by more than
  // four times their usual spread.
  const { w, h } = base.F, n = w * h, b1 = boxMean(base.F, 1), dif = new Float32Array(n), cut = [];
  for (let i = 0; i < n; i++) dif[i] = Math.abs(Math.log(Math.max(lum(sm.d, i * 3), 1e-6) / Math.max(lum(b1.d, i * 3), 1e-6)));
  for (let i = 0; i < n; i += 7) cut.push(dif[i]);
  const t = 4 * 1.48 * median(cut), edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) edge[i] = dif[i] > t || base.zone[i] ? 1 : 0;
  const sharp = grow(edge, w, h, 2);
  for (let i = 0; i < ref.d.length; i++) ref.d[i] = sharp[(i / 3) | 0] ? base.F.d[i] : sm.d[i];
  return { E0: base.F, ref, zone: base.zone, fixed: tab ? tab.at : null, traps: pics[0].traps, shares, white, floorLum: median(lums), H: [base, ...ups].map((u) => u.H), lg: [base, ...ups].map((u) => Float32Array.from(u.L.d, Math.log)), rulerMiss: Math.max(...[base, ...ups].map((u) => u.miss)) };
}
// The light at height z over each pixel's spot: along each pixel's line of sight, a smooth curve (in log) through the
// light at the set-up heights.
function lightAt(box, z) {
  const zs = box.zs, lg = box.lg, n = zs.length, E = picture(box.E0.w, box.E0.h), hk = (k) => zs[k + 1] - zs[k];
  let j = 0; while (j < n - 2 && z > zs[j + 1]) j++;
  for (let i = 0; i < E.d.length; i++) {
    const m = (k) => (lg[k + 1][i] - lg[k][i]) / hk(k);
    const tan = (k) => { if (k === 0) return m(0); if (k === n - 1) return m(n - 2); const a = m(k - 1), b = m(k); if (a * b <= 0) return 0; const w1 = 2 * hk(k) + hk(k - 1), w2 = hk(k) + 2 * hk(k - 1); return (w1 + w2) / (w1 / a + w2 / b); };
    let v;
    if (z <= zs[0]) v = lg[0][i] + tan(0) * (z - zs[0]);
    else if (z >= zs[n - 1]) v = lg[n - 1][i] + tan(n - 1) * (z - zs[n - 1]);
    else { const H = hk(j), s = (z - zs[j]) / H, s2 = s * s, s3 = s2 * s; v = (2 * s3 - 3 * s2 + 1) * lg[j][i] + (s3 - 2 * s2 + s) * H * tan(j) + (3 * s2 - 2 * s3) * lg[j + 1][i] + (s3 - s2) * H * tan(j + 1); }
    E.d[i] = Math.exp(v);
  }
  return E;
}

// ---- Where the book is, wherever it lies. ----
// Each picture, its haze taken off, over the empty box.
const looked = new WeakMap();
function look(cap, box, T) {
  if (looked.has(cap)) return looked.get(cap);
  const lin = linear(cap, T), F = lin.F;
  unhaze(F, hazeOf(F, box.traps, box.shares));
  const out = { lin, ...findBook(F, box.ref, box.zone, box.floorLum) };
  looked.set(cap, out);
  return out;
}
// The book in picture F, held against E (the same view without it; zone: the rulers and patches; floorLum: the bare
// floor's usual brightness). The bare floor reads the same everywhere (the bulbs' change since E, k, found as the
// commonest level among small squares of floor), a shadow only darker, and evenly so in every colour. The book is what
// is brighter, much darker, of another colour (each test, and each colour, kept clear of the noise the bare floor shows
// in that picture: under tungsten light the blue is the noisiest), or sharply edged; its outline is the smallest
// rectangle round it, turned the nearest way to upright (head at the top). Where the empty box is dark (a light trap)
// the ratio says nothing, so there it is what is brighter or darker than before by a quarter of the floor. A ruler's
// white is much like a book's paper, so a book lying over a ruler can look like bare floor there: a strip of ruler with
// the book on both sides of it is book. Something apart from it is something else on the floor; touching the
// picture's edge, a hand or a book not all in view. Sharp ripples along most of the rulers' marks, not only where the
// book or a hand lies over them, mean the phone has moved since set-up.
function findBook(F, E, zone, floorLum) {
  const { w, h } = F, n = w * h, q = picture(w, h);
  for (let i = 0; i < 3 * n; i++) q.d[i] = F.d[i] / Math.max(E.d[i], 1e-6);
  const qb = boxMean(q, 1), qs = boxMean(q, 2), dim = 0.25 * floorLum, B = 16, sq = [];
  for (let by = 0; by + B <= h; by += B) for (let bx = 0; bx + B <= w; bx += B) {
    const v = [[], [], []];
    for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const i = y * w + x; if (lum(E.d, i * 3) > dim) for (let c = 0; c < 3; c++) v[c].push(q.d[i * 3 + c]); }
    if (v[0].length > (B * B) / 2) { const m = v.map(median); sq.push({ m, l: Math.log(Math.max(lumOf(m), 1e-6)), bx, by }); }
  }
  const bins = new Map();
  for (const s of sq) { const b = Math.round(s.l / 0.004); bins.set(b, (bins.get(b) || 0) + 1); }
  let mode = 0, top = -1;
  for (const b of bins.keys()) { const c = (bins.get(b - 1) || 0) + 2 * bins.get(b) + (bins.get(b + 1) || 0); if (c > top) { top = c; mode = b * 0.004; } }
  const near = sq.filter((s) => Math.abs(s.l - mode) < 0.012), k = [0, 1, 2].map((c) => median(near.map((s) => s.m[c]))), lk = Math.log(lumOf(k));
  const Lq = new Float32Array(n), Ls = new Float32Array(n), obj = new Uint8Array(n);
  for (let i = 0; i < n; i++) { Lq[i] = Math.log(Math.max(lum(qb.d, i * 3), 1e-6)) - lk; Ls[i] = Math.log(Math.max(lum(qs.d, i * 3), 1e-6)) - lk; }
  const dev = (i, c) => Math.log(Math.max(qs.d[i * 3 + c], 1e-6) / k[c]) - Ls[i], nl = [], nc = [[], [], []];
  for (const s of near) for (let y = s.by; y < s.by + B; y += 2) for (let x = s.bx; x < s.bx + B; x += 2) { const i = y * w + x; if (!zone[i]) { nl.push(Math.abs(Ls[i])); for (let c = 0; c < 3; c++) nc[c].push(Math.abs(dev(i, c))); } }
  // Four times each spread (1.48 times the median distance) above the floor's.
  const tl = Math.max(0.06, 4 * 1.48 * median(nl)), tc = nc.map((v) => Math.max(0.04, 4 * 1.48 * median(v)));
  const ek = lumOf(k), dk = new Uint8Array(n);
  for (let i = 0; i < n; i++) dk[i] = lum(E.d, i * 3) < 0.5 * floorLum ? 1 : 0;
  const dark = grow(dk, w, h, 2);
  const only = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (dark[i]) { obj[i] = Math.abs(lum(F.d, i * 3) - ek * lum(E.d, i * 3)) > 0.25 * floorLum * ek ? 1 : 0; continue; }
    const l = Ls[i], z = zone[i], slack = 0.1 * Math.max(0, -l) + (z ? 0.04 : 0);
    const g = Math.max(Math.abs(Lq[i + 1] - Lq[i - 1]), Math.abs(Lq[i + w] - Lq[i - w]));
    obj[i] = l > tl || l < -1.05 || [0, 1, 2].some((c) => Math.abs(dev(i, c)) > tc[c] + slack) || (!z && g > 0.15) ? 1 : 0;
    (globalThis.__why ||= new Uint8Array(n))[i] = (l > tl ? 1 : 0) | (l < -1.05 ? 2 : 0) | ([0, 1, 2].some((c) => Math.abs(dev(i, c)) > tc[c] + slack) ? 4 : 0) | (!z && g > 0.15 ? 8 : 0); globalThis.__t = { tl, tc };
    only[i] = l < -1.05 && !(!z && g > 0.15) && ![0, 1, 2].some((c) => Math.abs(dev(i, c)) > tc[c] + slack) ? 1 : 0;
  }
  // Much darker and nothing else is a black cover or a deep shadow. A cover ends sharply all round; a patch of such
  // places that meets bare floor along a quarter of its rim or more has a soft rim: it is shadow, and is left out.
  for (const p of pieces(only, w, h)) {
    let soft = 0, hard = 0;
    for (const i of p.px) for (const j of [i - 1, i + 1, i - w, i + w]) if (!only[j]) { if (obj[j]) hard++; else soft++; }
    if (soft > 0.25 * (soft + hard)) for (const i of p.px) obj[i] = 0;
  }
  bridge(obj, zone, w, h, Math.round(0.08 * Math.max(w, h)));
  const ps = pieces(shrink(grow(obj, w, h, 2), w, h, 2), w, h).filter((p) => p.px.length >= 300).sort((a, b) => b.px.length - a.px.length);
  globalThis.DBG && (globalThis.DBG.look = { obj, Lq, Ls, qb, qs, q, k, mode, lk, tl, tc, nsq: sq.length, near: near.length, zone, ps: ps.map((p) => p.px.length), pcs: ps, dark, E, F, ek });
  const Q = picture(w, h);
  for (let i = 0; i < 3 * n; i++) Q.d[i] = q.d[i] / k[i % 3];
  const out = { F, Q, k, none: !ps.length };
  if (ps.length) {
    // A hard shadow's edge is sharply edged too. Where the shadow lies against the book that edge shuts it in, between
    // the book and itself: a hole in the piece that is only darker floor is shadow and is opened to the outside again.
    // Then anything thinner than about 3 mm (the edge itself; a book's thinnest side is wider) is taken off, and what
    // holes are left inside the book are filled.
    const thin = Math.max(2, Math.round(0.005 * Math.max(w, h))), whole = filled(ps[0].px, w, h), piece = new Uint8Array(n);
    for (const i of ps[0].px) piece[i] = 1;
    for (const hole of pieces(whole.map((v, i) => (v && !piece[i] ? 1 : 0)), w, h)) if (median(hole.px.map((i) => Ls[i])) < -0.01) for (const i of hole.px) whole[i] = 0;
    const kept = pieces(grow(shrink(whole, w, h, thin), w, h, thin), w, h).sort((a, b) => b.px.length - a.px.length)[0];
    // Something else on the floor is counted only if it too is more than such a thin line: a stretch of a shadow's
    // edge, cut off from the book, is not a thing.
    const others = ps.slice(1).filter((p) => { const m = new Uint8Array(n); for (const i of p.px) m[i] = 1; return shrink(m, w, h, thin).some((v) => v); }).length;
    const mask = filled(kept ? kept.px : ps[0].px, w, h), q5 = boxMean(q, 2), away = grow(mask, w, h, 6), S = 24, tiles = new Map();
    for (let i = 0; i < n; i++) if (zone[i] && !away[i]) {
      const t = Math.floor(i / w / S) * 65536 + Math.floor((i % w) / S);
      if (!tiles.has(t)) tiles.set(t, []);
      tiles.get(t).push(Math.abs(Math.log(Math.max(lum(q.d, i * 3), 1e-6) / Math.max(lum(q5.d, i * 3), 1e-6))));
    }
    const rip = [...tiles.values()].filter((v) => v.length >= 40).map((v) => v.sort((a, b) => a - b)[Math.floor(0.9 * v.length)]);
    globalThis.__rip = rip;
    Object.assign(out, { mask, hull: hullOf(mask, w, h), rect: rectOf(mask, w, h), others, edge: (kept || ps[0]).edge, shifted: rip.length ? median(rip) : 0 });
  }
  return out;
}
// Each run of ruler (along a row or a column, at most M long) with something on both sides of it is filled in.
function bridge(obj, zone, w, h, M) {
  const fill = [];
  for (const [n1, n2, s1, s2] of [[h, w, w, 1], [w, h, 1, w]]) for (let a = 0; a < n1; a++) for (let b = 1; b < n2 - 1; b++) {
    const i = a * s1 + b * s2;
    if (!zone[i] || zone[i - s2]) continue;
    let e = b;
    while (e < n2 && zone[a * s1 + e * s2]) e++;
    if (e < n2 && e - b <= M && obj[i - s2] && obj[a * s1 + e * s2]) for (let j = b; j < e; j++) fill.push(a * s1 + j * s2);
    b = e - 1;
  }
  for (const i of fill) obj[i] = 1;
}
// The book's rectangle as made: each side lies where most of that side's outline lies, so a stray bit joined to the
// outline, a bent corner or a tear does not move it. It starts from the tightest rectangle round the whole outline,
// is first turned to the way most of the long sides run, then each side is moved to the middle of its own outline.
function rectOf(mask, w, h) {
  let R = hullRect(mask, w, h);
  for (const turn of [true, false]) {
    const c = [(R[0][0] + R[2][0]) / 2, (R[0][1] + R[2][1]) / 2], sides = [0, 1, 2, 3].map((s) => {
      const A = R[s], B = R[(s + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
      const out = (A[0] - c[0]) * d[1] - (A[1] - c[1]) * d[0] >= 0 ? [d[1], -d[0]] : [-d[1], d[0]], across = Math.hypot(R[(s + 2) % 4][0] - B[0], R[(s + 2) % 4][1] - B[1]), pts = [];
      for (let t = 0.1 * L; t <= 0.9 * L; t++) for (let o = 2; o >= -across / 2; o -= 0.5) {
        const x = Math.floor(A[0] + d[0] * t + out[0] * o), y = Math.floor(A[1] + d[1] * t + out[1] * o);
        if (x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x]) { pts.push([t, o + 0.25]); break; }
      }
      const half = pts.length >> 1, slopes = []; for (let i = 0; i + half < pts.length; i++) slopes.push((pts[i + half][1] - pts[i][1]) / (pts[i + half][0] - pts[i][0]));
      const b = half > 8 ? median(slopes) : 0, e = [d[0] + b * out[0], d[1] + b * out[1]];
      return { L, out, off: pts.length ? median(pts.map((q) => q[1])) : 0, tilt: Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]), known: half > 8 };
    });
    if (turn) {
      const long = Math.max(...sides.map((q) => q.L)), ts = sides.filter((q) => q.known && q.L > 0.5 * long).map((q) => q.tilt), a = ts.length ? median(ts) : 0, co = Math.cos(a), si = Math.sin(a);
      R = R.map((q) => [c[0] + (q[0] - c[0]) * co - (q[1] - c[1]) * si, c[1] + (q[0] - c[0]) * si + (q[1] - c[1]) * co]);
    } else R = R.map((q, s) => { const m = sides[s], n = sides[(s + 3) % 4]; return [q[0] + m.out[0] * m.off + n.out[0] * n.off, q[1] + m.out[1] * m.off + n.out[1] * n.off]; });
  }
  return R;
}
function hullOf(mask, w, h) {
  const pts = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (mask[i] && (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w])) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pts.push([x + a, y + b]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.reverse()) { while (hi.length >= 2 && cr(hi.at(-2), hi.at(-1), p) <= 0) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}
function hullRect(mask, w, h) {
  const hull = hullOf(mask, w, h);
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], th = Math.atan2(b[1] - a[1], b[0] - a[0]), t = th - (Math.PI / 2) * Math.round(th / (Math.PI / 2)), u = [Math.cos(t), Math.sin(t)], v = [-u[1], u[0]];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of hull) { const pu = p[0] * u[0] + p[1] * u[1], pv = p[0] * v[0] + p[1] * v[1]; u0 = Math.min(u0, pu); u1 = Math.max(u1, pu); v0 = Math.min(v0, pv); v1 = Math.max(v1, pv); }
    if (!best || (u1 - u0) * (v1 - v0) < best.area) best = { area: (u1 - u0) * (v1 - v0), u, v, u0, u1, v0, v1 };
  }
  const { u, v, u0, u1, v0, v1 } = best, P = (a, b) => [a * u[0] + b * v[0], a * u[1] + b * v[1]];
  return [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
}
// Which of the outline's sides show the book's own side below the top's edge: those facing the spot under the lens.
// There the outline is the foot of that side, and the top's edge (z mm up) is looked for where the foot would be seen
// if lifted straight up, give or take slack pixels; elsewhere the outline is the top's edge itself.
function sidesFor(rect, cam, z, slack) {
  const N = nadirOf(cam), c = floorAt(cam, 0, [(rect[0][0] + rect[2][0]) / 2, (rect[0][1] + rect[2][1]) / 2]);
  return [0, 1, 2, 3].map((s) => {
    const A = rect[s], B = rect[(s + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]), nrm = [(B[1] - A[1]) / L, -(B[0] - A[0]) / L], on = (f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
    const m = floorAt(cam, 0, on(0.5));
    if ((N[0] - m[0]) * (m[0] - c[0]) + (N[1] - m[1]) * (m[1] - c[1]) <= 0) return { lo: -10, hi: 10 };
    const at = [0.1, 0.9].map((f) => { const P = on(f), Q = imageAt(cam, z, floorAt(cam, 0, P)); return (Q[0] - P[0]) * nrm[0] + (Q[1] - P[1]) * nrm[1]; });
    // Never as far in as the opposite side (a thin spine's far edge is close by).
    const across = Math.hypot(rect[(s + 2) % 4][0] - B[0], rect[(s + 2) % 4][1] - B[1]);
    return { lo: Math.max(Math.min(...at) - slack, 4 - across), hi: Math.max(...at) + slack, at, slack };
  });
}
// A standing book's top (z mm up) from its whole outline, which is its foot, its top and the sides between. Along each
// of the book's two directions on the board, the outline's end is the foot where that end faces the spot under the
// lens and the top where it faces away; read as floor, a top point lies too far out, and read as top, a foot point
// does: so each end is the nearer-in of the two readings. The top is that rectangle seen at z.
function topRect(lk, cam, z) {
  const R = lk.rect, a = floorAt(cam, 0, R[0]), b = floorAt(cam, 0, R[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], d = floorAt(cam, 0, R[3]), sg = (d[0] - a[0]) * -u[1] + (d[1] - a[1]) * u[0] < 0 ? -1 : 1, v = [-sg * u[1], sg * u[0]];
  const ends = [0, z].map((zz) => { const e = [Infinity, -Infinity, Infinity, -Infinity]; for (const p of lk.hull) { const X = floorAt(cam, zz, p), pu = X[0] * u[0] + X[1] * u[1], pv = X[0] * v[0] + X[1] * v[1]; e[0] = Math.min(e[0], pu); e[1] = Math.max(e[1], pu); e[2] = Math.min(e[2], pv); e[3] = Math.max(e[3], pv); } return e; });
  const u0 = Math.max(ends[0][0], ends[1][0]), u1 = Math.min(ends[0][1], ends[1][1]), v0 = Math.max(ends[0][2], ends[1][2]), v1 = Math.min(ends[0][3], ends[1][3]);
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([p, q]) => imageAt(cam, z, [p * u[0] + q * v[0], p * u[1] + q * v[1]]));
}
// Its four sides are then all the top's own edges: looked for where they are guessed, nearest first where the book's
// side shows beyond the edge, outermost where the edge is the outline.
const topSides = (guess, cam, z) => sidesFor(guess, cam, z, 14).map((o) => (o.at ? { lo: -8, hi: 8, at: [0, 0], slack: 8 } : o));
// The standing spine's top: its long sides as found from the outline's own rectangle (most of each long side of the
// outline is the top's edge or its foot), its head and tail as found from the top guessed above (the outline's short
// sides are partly the book's upright corners, which are neither), each looked for only between the long sides found.
function spineQuad(lk, cam, z) {
  const meet = (p, q, r, t) => { const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [t[0] - r[0], t[1] - r[1]], k = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / (d1[0] * d2[1] - d1[1] * d2[0]); return [p[0] + d1[0] * k, p[1] + d1[1] * k]; };
  const a = findCorners(lk.Q, lk.rect, sidesFor(lk.rect, cam, z, 14)), ends = (b) => [meet(a[0], a[3], b[0], b[1]), meet(a[1], a[2], b[0], b[1]), meet(a[1], a[2], b[3], b[2]), meet(a[0], a[3], b[3], b[2])];
  const top = ends(topRect(lk, cam, z)), B = findCorners(lk.Q, top, topSides(top, cam, z)), q = ends(B);
  // The long side that faces the spot under the lens is the fold between spine and cover, which shows only by its
  // shading when both are of one colour. So it is not looked for: its two ends are where the top's head and tail
  // edges meet the cover's upright edges, which stand against the board. Each upright edge is guessed from the foot
  // (the outline there) as if the book stood straight, then found, so a leaning book is followed; at an end where it
  // is too short to find, or hidden behind the book's own end, the other end's correction is used.
  const S = sidesFor(lk.rect, cam, z, 14), s = S[1].at ? 1 : S[3].at ? 3 : -1;
  if (s < 0) return q;
  const f = findCorners(lk.Q, lk.rect), lift = (P) => imageAt(cam, z, floorAt(cam, 0, P)), drop = (P) => imageAt(cam, 0, floorAt(cam, z, P));
  const c = [0, 1].map((k) => (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4), fold = [lift(f[s]), lift(f[(s + 1) % 4])];
  const at = [[B[0], B[1], 0], [B[3], B[2], 2]].map(([e0, e1, end]) => {
    const T0 = meet(fold[0], fold[1], e0, e1), F0 = drop(T0), L = Math.hypot(F0[0] - T0[0], F0[1] - T0[1]);
    if (S[end].at || L < 4) return { T0 };
    let P0 = T0, P1 = F0, n = [(P1[1] - P0[1]) / L, -(P1[0] - P0[0]) / L];
    if (n[0] * (T0[0] - c[0]) + n[1] * (T0[1] - c[1]) < 0) { P0 = F0; P1 = T0; n = [-n[0], -n[1]]; }
    const g = findCorners(lk.Q, [P0, P1, [P1[0] - 6 * n[0], P1[1] - 6 * n[1]], [P0[0] - 6 * n[0], P0[1] - 6 * n[1]]], [{ lo: -5, hi: 5, plain: true }]);
    return { T0, T: meet(g[0], g[1], e0, e1) };
  });
  const found = at.find((x) => x.T), ends2 = at.map((x) => x.T || (found ? [x.T0[0] + found.T[0] - found.T0[0], x.T0[1] + found.T[1] - found.T0[1]] : x.T0));
  return s === 1 ? [q[0], ends2[0], ends2[1], q[3]] : [ends2[0], q[1], q[2], ends2[1]];
}
// A quadrangle seen at height z, back in millimetres on the board: its width (first side) and height (second).
function sizeOf(quad, cam, z) {
  const X = quad.map((p) => floorAt(cam, z, p)), d = (a, b) => Math.hypot(X[a][0] - X[b][0], X[a][1] - X[b][1]);
  return [(d(0, 1) + d(3, 2)) / 2, (d(0, 3) + d(1, 2)) / 2];
}
// A book's outlines: the covers' tops lie at its thickness D, the standing spine's top at its width W; each is found
// with the other's latest measure, three times over.
function solveBook(L, cam) {
  let D = 15, W = 0;
  const q = {};
  for (let it = 0; it < 3; it++) {
    for (const s of ['back', 'front']) q[s] = findCorners(L[s].Q, L[s].rect, sidesFor(L[s].rect, cam, D, 6));
    W = (sizeOf(q.back, cam, D)[0] + sizeOf(q.front, cam, D)[0]) / 2;
    q.spine = spineQuad(L.spine, cam, W);
    D = sizeOf(q.spine, cam, W)[0];
  }
  return q;
}
// One measure from the two lying photos: their mean when they agree; when they differ by more than 3 mm the smaller,
// since the book lay in two places and a shadow or a stray bit joined to an outline only ever adds to it.
const both = (a, b) => (Math.abs(a - b) > 3 ? Math.min(a, b) : (a + b) / 2);
function sizesFrom(q, cam) {
  let D = 15, W = 0, H = 0, Hs = 0, b, f;
  for (let i = 0; i < 6; i++) { b = sizeOf(q.back, cam, D); f = sizeOf(q.front, cam, D); W = both(b[0], f[0]); H = both(b[1], f[1]); [D, Hs] = sizeOf(q.spine, cam, W); }
  return { W, H, D, Hs, back: b, front: f };
}
// One face's colours in units of the floor's (times the floor's colour against white paper): the picture over the
// light at the face's height and the bulbs' change, then the face's quadrangle drawn out square.
function colours(lk, quad, box, z, floor, Wo, Ho) {
  const E = lightAt(box, z), F = lk.F, Hm = homography(quad), rho = picture(Wo, Ho), c = [0, 0, 0], R = picture(F.w, F.h);
  for (let i = 0; i < R.d.length; i++) R.d[i] = F.d[i] / (Math.max(E.d[i], 1e-6) * lk.k[i % 3]);
  for (let j = 0; j < Ho; j++) for (let i = 0; i < Wo; i++) {
    const s4 = [0, 0, 0];
    for (let s = 0; s < 4; s++) { const [x, y] = toImage(Hm, (i + 0.25 + 0.5 * (s & 1)) / Wo, (j + 0.25 + 0.5 * (s >> 1)) / Ho); sample(R, x, y, c); for (let m = 0; m < 3; m++) s4[m] += c[m] / 4; }
    for (let m = 0; m < 3; m++) rho.d[(j * Wo + i) * 3 + m] = s4[m] * floor[m];
  }
  return rho;
}
function leastAt(fn, a, b) {
  // The lowest point of fn over a..b: a coarse look, then golden sections round the best.
  const xs = Array.from({ length: 25 }, (_, i) => a + ((b - a) * i) / 24), vs = xs.map(fn), i = vs.indexOf(Math.min(...vs)), g = (Math.sqrt(5) - 1) / 2;
  let lo = xs[Math.max(0, i - 1)], hi = xs[Math.min(24, i + 1)], x1 = hi - g * (hi - lo), x2 = lo + g * (hi - lo), f1 = fn(x1), f2 = fn(x2);
  for (let k = 0; k < 40; k++) { if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = fn(x1); } else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = fn(x2); } }
  return (lo + hi) / 2;
}

// ---- What is learnt once. ----
// set: { empty, raised: [captures, lowest first], heights: [mm each was raised by, when measured] }; firsts: the first books, [{ back, front, spine }]. The tone curve
// from all their frames; the box; the lens's focal length, so that each book's height measured lying (near the floor)
// and standing (its spine as high as the book is wide) agree; from that, the set-up heights. The floor's colour against
// white is the white patch's, read at set-up.
export function learn(set, firsts) {
  const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
  const T = fitResponse(caps.flatMap((c) => lineUp(c).pairs)), box = setUp(set.empty, set.raised, T), { w, h } = box.E0, big = Math.max(w, h);
  const looks = firsts.map((b) => ({ back: look(b.back, box, T), front: look(b.front, box, T), spine: look(b.spine, box, T) })).filter((L) => !L.back.none && !L.front.none && !L.spine.none);
  // The lens's distance. When the set-up heights were measured (set.heights, mm, one for each raised picture), it
  // follows from the set-up alone: a board raised by a known height looks larger by a known share. Otherwise it is
  // learnt from the books, whose height is seen once lying and once standing.
  const per = box.H.map((H) => cameraOf(H, 1, w, h).dist), rise = per.slice(1).map((v) => per[0] - v);
  let f = set.heights ? rise.reduce((a, v, k) => a + v * set.heights[k], 0) / rise.reduce((a, v) => a + v * v, 0) : 0.8 * big, quads = [];
  for (let it = 0; it < 3 && !set.heights; it++) {
    const cam = cameraOf(box.H[0], f, w, h);
    quads = looks.map((L) => solveBook(L, cam));
    f = leastAt((g) => { const c = cameraOf(box.H[0], g, w, h); return quads.reduce((a, q) => { const s = sizesFrom(q, c); return a + ((s.H - s.Hs) / s.H) ** 2; }, 0); }, 0.3 * big, 3 * big);
  }
  const cam = cameraOf(box.H[0], f, w, h);
  box.zs = box.H.map((H) => cam.dist - cameraOf(H, f, w, h).dist);
  const floor = box.white.map((v) => 1 / v);
  // How much the rulers' marks ripple in an unmoved phone's photos (frames a part of a pixel apart, and the sensor's
  // noise), from the first books: what a later photo's ripple is held against.
  box.ripple = median(looks.flatMap((L) => [L.back.shifted, L.front.shifted, L.spine.shifted]));
  return { phone: { T, floor }, box, cam, learnedFrom: { frames: 3 * caps.length, books: looks.length } };
}

// ---- A whole book. ----
// sides: { back: [capture], front: [capture], spine: [capture] }, each with a second capture after the book was slid
// along, when that was asked for. Returns the three faces' colours, the book's size in mm, and, when anything is wrong,
// why (each a reason the app gives after its warning tone); slide: { face: mm } when a glint asks for the book to be
// slid along.
export function recoverBook(sides, learned, Wo = 240) {
  const { phone, box, cam } = learned, why = [], checks = [], slide = {}, got = {};
  const L = Object.fromEntries(Object.entries(sides).map(([s, caps]) => [s, caps.map((c) => look(c, box, phone.T))]));
  for (const [s, ls] of Object.entries(L)) if (ls.some((x) => x.none)) why.push(`${s}: no book found`);
  if (why.length) return { sides: {}, checks, ok: false, why, slide };
  const q = solveBook({ back: L.back[0], front: L.front[0], spine: L.spine[0] }, cam), size = sizesFrom(q, cam);
  const Ho = Math.round((Wo * size.H) / size.W), Do = Math.max(3, Math.round((Wo * size.D) / size.W));
  for (const s of ['back', 'front', 'spine']) {
    const z = s === 'spine' ? size.W : size.D;
    const quads = L[s].map((lk, i) => (i ? (s === 'spine' ? spineQuad(lk, cam, z) : findCorners(lk.Q, lk.rect, sidesFor(lk.rect, cam, z, 6))) : q[s]));
    const rhos = L[s].map((lk, i) => colours(lk, quads[i], box, z, phone.floor, s === 'spine' ? Do : Wo, Ho));
    let rho = rhos.length > 1 ? together(rhos[0], rhos[1]) : rhos[0], removed = 0;
    // A bulb's image stays where it is in the box, so on the cover it moves when the book is slid. What is brighter
    // than white paper at the same place on the cover in both photos is the cover's own (print), not a bulb.
    const wide = s === 'spine' ? size.D : size.W, each = rhos.length > 1 ? rhos.map((r) => glint(r, wide)) : [];
    const count = (m) => m.reduce((a, v) => a + (v ? 1 : 0), 0);
    const same = each.length > 1 && each[0] && each[1] && count(each[0].mask.map((v, i) => v && each[1].mask[i])) > 0.5 * Math.min(count(each[0].mask), count(each[1].mask));
    const g = same ? null : glint(rho, wide);
    if (g && g.small) { rho = fillIn(rho, g.mask); removed = g.area; }
    else if (g) { slide[s] = g.move; why.push(`${s}: a bulb shines back from it; slide the book ${Math.abs(g.move)} mm to the ${g.move > 0 ? 'right' : 'left'}`); }
    got[s] = rho;
    L[s].forEach((lk, i) => {
      const lin = lk.lin;
      checks.push({ side: s, k: lk.k, clipped: lin.clipped, moved: lin.moved, curve: lin.curve, others: lk.others, edge: lk.edge, shifted: lk.shifted, weak: quads[i].weak, glareRemoved: removed });
      // Every check must pass, or the app sounds its warning and asks for that photo again. (A check that cannot be
      // worked out fails.)
      if (!(lin.clipped <= 0.002)) why.push(`${s}: too bright`);
      if (!(lin.moved <= 1.5)) why.push(`${s}: something moved while the photo was taken`);
      if (!(lin.curve <= 0.05)) why.push(`${s}: the phone changed its picture settings`);
      if (lk.others) why.push(`${s}: something else is on the floor`);
      if (lk.edge) why.push(`${s}: the book is not all in view, or a hand is in the box`);
      // 0.07 above the unmoved ripple is a move of about a third of a pixel (measured: 0.25 px adds 0.03, 0.5 px 0.11).
      if (!(lk.shifted <= learned.box.ripple + 0.07)) why.push(`${s}: the phone has moved since set-up: set up again`);
      if (!(lumOf(lk.k) >= 0.6 && lumOf(lk.k) <= 1.6)) why.push(`${s}: the bulbs are not as they were at set-up: set up again`);
      if (quads[i].weak) why.push(`${s}: an edge of the book is not clear`);
    });
  }
  // The covers and the spine measure the same book. A book bound by hand is not the same on both covers (several
  // millimetres, owner, 11 Dec 2026): up to 2.5 mm apart the measures agree; up to 8 mm the book is kept and the
  // person is asked to confirm the size; beyond that something was measured wrong.
  const apart = Math.max(Math.abs(size.back[0] - size.front[0]), Math.abs(size.back[1] - size.front[1])), tall = Math.abs(size.H - size.Hs), ask = [];
  if (!(apart <= 8)) why.push('the back and the front measure differently');
  else if (apart > 2.5) ask.push('the back and the front differ: confirm the size');
  if (!(tall <= 8)) why.push('the spine and the covers measure differently');
  else if (tall > Math.max(2.5, 0.01 * size.H)) ask.push('the spine and the covers differ: confirm the size');
  return { sides: why.length ? {} : got, size: { W: size.W, H: size.H, D: size.D, Hs: size.Hs, back: size.back, front: size.front }, quads: q, checks, ok: !why.length, why, ask, slide };
}
// ---- Glare: a bulb shining back from the cover. ----
// Print cannot be brighter than white paper, so a place brighter than that (by more than the noise) is a glint, and
// round it, as far again, its fainter edge. A glint is a bulb's mirror image: it stays where it is in the box while the
// book moves, so sliding the book along the bulbs' line, until the glint falls beyond the cover's nearer edge, moves
// it to another part of the cover.
function glint(rho, W) {
  // Brighter than white paper by more than the noise, over a few pixels together (each read as the mean of the 5 × 5
  // round it).
  const { w, h } = rho, S = new Float64Array((w + 1) * (h + 1)), core = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) S[(y + 1) * (w + 1) + x + 1] = lum(rho.d, (y * w + x) * 3) + S[y * (w + 1) + x + 1] + S[(y + 1) * (w + 1) + x] - S[y * (w + 1) + x];
  let n = 0, su = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const m = (S[(y + 3) * (w + 1) + x + 3] - S[(y - 2) * (w + 1) + x + 3] - S[(y + 3) * (w + 1) + x - 2] + S[(y - 2) * (w + 1) + x - 2]) / 25;
    if (m > 1.06) { core[y * w + x] = 1; n++; su += (x + 0.5) / w; }
  }
  if (n < 6) return null;
  const R = Math.max(3, Math.round(Math.sqrt(n / Math.PI))), mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (core[i]) {
    const x = i % w, y = (i / w) | 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && dx * dx + dy * dy <= R * R) mask[Y * w + X] = 1; }
  }
  const u = su / n, area = mask.reduce((a, v) => a + v, 0) / (w * h);
  return { mask, area, small: area <= 0.004, move: u < 0.5 ? Math.round((u + 0.1) * W) : -Math.round((1.1 - u) * W) };
}
// A small glint, taken away by computation: its few pixels are filled in smoothly from the cover round them (each
// becomes the mean of its neighbours, over and over, until nothing changes).
function fillIn(rho, mask) {
  const { w, h } = rho, q = picture(w, h), at = [];
  q.d.set(rho.d);
  for (let i = 0; i < w * h; i++) if (mask[i]) at.push(i);
  for (let it = 0; it < 400; it++) for (const i of at) {
    const x = i % w, y = (i / w) | 0, nb = [x > 0 && i - 1, x < w - 1 && i + 1, y > 0 && i - w, y < h - 1 && i + w].filter((j) => j !== false);
    for (let c = 0; c < 3; c++) q.d[i * 3 + c] = nb.reduce((a, j) => a + q.d[j * 3 + c], 0) / nb.length;
  }
  return q;
}
// Two photos of a side, the book slid between them: where they differ by more than the noise, the darker is the one
// without glare (glare only ever adds light); elsewhere the two are averaged.
function together(a, b) {
  const q = picture(a.w, a.h);
  for (let i = 0; i < q.d.length; i += 3) {
    const la = lum(a.d, i), lb = lum(b.d, i), p = Math.abs(la - lb) > 0.02 + 0.03 * Math.min(la, lb) ? (la < lb ? [a] : [b]) : [a, b];
    for (let c = 0; c < 3; c++) q.d[i + c] = p.reduce((s, x) => s + x.d[i + c], 0) / p.length;
  }
  return q;
}
export { lineUp, rulersIn, cameraOf, smoothLight, look, solveBook, sizesFrom, lightAt, floorAt, imageAt, nadirOf, patchesIn, meanOf, medianIn, unhaze, findBook, rectOf, topRect, topSides, sidesFor, sizeOf, hullOf };
