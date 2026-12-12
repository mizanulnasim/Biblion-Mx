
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

