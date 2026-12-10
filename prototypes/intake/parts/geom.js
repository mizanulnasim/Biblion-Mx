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

