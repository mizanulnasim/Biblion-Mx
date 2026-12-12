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
  return out.sort((a, b) => b.px.length - a.px.length).slice(0, 2).map((p) => {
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
    const F = linear(cap, T).F, m = meanOf(F), traps = patchesIn(F, smoothLight(F, null), (r) => r < 0.25);
    for (const t of traps) { t.z = medianIn(F, t.core); t.share = t.z.map((v, c) => v / m[c]); }
    return { F, m, traps };
  });
  if (pics[0].traps.length < 2) throw new Error('a light trap is not in view');
  const shares = pics[0].traps.map((t) => t.share);
  if (!shares.every((v) => lumOf(v) <= 0.05)) throw new Error('a light trap is not dark: line it with black felt');
  const one = (p) => {
    unhaze(p.F, p.traps.length ? p.traps : [{ at: [0, 0], z: p.m.map((v, c) => ((shares[0][c] + shares[1][c]) / 2) * v) }]);
    const r = rulersIn(p.F);
    if (!r) throw new Error('the rulers are not clear in a set-up picture');
    const skip = Uint8Array.from(r.zone);
    for (const t of p.traps) { const g = grow(t.core, p.F.w, p.F.h, 9); for (let i = 0; i < skip.length; i++) skip[i] |= g[i]; }
    const L = smoothLight(p.F, skip);
    return { F: p.F, H: r.H, zone: r.zone, miss: r.miss, L, whites: patchesIn(p.F, L, (q) => q > 1.4).map((t) => medianIn(p.F, t.core, L)) };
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
  return { E0: base.F, ref, zone: base.zone, traps: pics[0].traps, shares, white, floorLum: median(lums), H: [base, ...ups].map((u) => u.H), lg: [base, ...ups].map((u) => Float32Array.from(u.L.d, Math.log)), rulerMiss: Math.max(...[base, ...ups].map((u) => u.miss)) };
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
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (dark[i]) { obj[i] = Math.abs(lum(F.d, i * 3) - ek * lum(E.d, i * 3)) > 0.25 * floorLum * ek ? 1 : 0; continue; }
    const l = Ls[i], z = zone[i], slack = 0.1 * Math.max(0, -l) + (z ? 0.04 : 0);
    const g = Math.max(Math.abs(Lq[i + 1] - Lq[i - 1]), Math.abs(Lq[i + w] - Lq[i - w]));
    obj[i] = l > tl || l < -1.05 || [0, 1, 2].some((c) => Math.abs(dev(i, c)) > tc[c] + slack) || (!z && g > 0.15) ? 1 : 0;
  }
  bridge(obj, zone, w, h, Math.round(0.08 * Math.max(w, h)));
  const ps = pieces(shrink(grow(obj, w, h, 2), w, h, 2), w, h).filter((p) => p.px.length >= 300).sort((a, b) => b.px.length - a.px.length);
  const Q = picture(w, h);
  for (let i = 0; i < 3 * n; i++) Q.d[i] = q.d[i] / k[i % 3];
  const out = { F, Q, k, none: !ps.length };
  if (ps.length) {
    const mask = filled(ps[0].px, w, h), q5 = boxMean(q, 2), away = grow(mask, w, h, 6), S = 24, tiles = new Map();
    for (let i = 0; i < n; i++) if (zone[i] && !away[i]) {
      const t = Math.floor(i / w / S) * 65536 + Math.floor((i % w) / S);
      if (!tiles.has(t)) tiles.set(t, []);
      tiles.get(t).push(Math.abs(Math.log(Math.max(lum(q.d, i * 3), 1e-6) / Math.max(lum(q5.d, i * 3), 1e-6))));
    }
    const rip = [...tiles.values()].filter((v) => v.length >= 40).map((v) => v.sort((a, b) => a - b)[Math.floor(0.9 * v.length)]);
    Object.assign(out, { mask, rect: rectOf(mask, w, h), others: ps.length - 1, edge: ps[0].edge, shifted: rip.length ? median(rip) : 0 });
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
function rectOf(mask, w, h) {
  const pts = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (mask[i] && (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w])) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pts.push([x + a, y + b]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.reverse()) { while (hi.length >= 2 && cr(hi.at(-2), hi.at(-1), p) <= 0) hi.pop(); hi.push(p); }
  const hull = [...lo.slice(0, -1), ...hi.slice(0, -1)];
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
    q.spine = findCorners(L.spine.Q, L.spine.rect, sidesFor(L.spine.rect, cam, W, 14));
    D = sizeOf(q.spine, cam, W)[0];
  }
  return q;
}
function sizesFrom(q, cam) {
  let D = 15, W = 0, H = 0, Hs = 0, b, f;
  for (let i = 0; i < 6; i++) { b = sizeOf(q.back, cam, D); f = sizeOf(q.front, cam, D); W = (b[0] + f[0]) / 2; H = (b[1] + f[1]) / 2; [D, Hs] = sizeOf(q.spine, cam, W); }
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
// set: { empty, raised: [captures, lowest first] }; firsts: the first books, [{ back, front, spine }]. The tone curve
// from all their frames; the box; the lens's focal length, so that each book's height measured lying (near the floor)
// and standing (its spine as high as the book is wide) agree; from that, the set-up heights. The floor's colour against
// white is the white patch's, read at set-up.
export function learn(set, firsts) {
  const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
  const T = fitResponse(caps.flatMap((c) => lineUp(c).pairs)), box = setUp(set.empty, set.raised, T), { w, h } = box.E0, big = Math.max(w, h);
  const looks = firsts.map((b) => ({ back: look(b.back, box, T), front: look(b.front, box, T), spine: look(b.spine, box, T) })).filter((L) => !L.back.none && !L.front.none && !L.spine.none);
  let f = 0.8 * big, quads = [];
  for (let it = 0; it < 3; it++) {
    const cam = cameraOf(box.H[0], f, w, h);
    quads = looks.map((L) => solveBook(L, cam));
    f = leastAt((g) => { const c = cameraOf(box.H[0], g, w, h); return quads.reduce((a, q) => { const s = sizesFrom(q, c); return a + ((s.H - s.Hs) / s.H) ** 2; }, 0); }, 0.3 * big, 3 * big);
  }
  const cam = cameraOf(box.H[0], f, w, h);
  box.zs = box.H.map((H) => cam.dist - cameraOf(H, f, w, h).dist);
  const floor = box.white.map((v) => 1 / v);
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
    const quads = L[s].map((lk, i) => (i ? findCorners(lk.Q, lk.rect, sidesFor(lk.rect, cam, z, s === 'spine' ? 14 : 6)) : q[s]));
    const rhos = L[s].map((lk, i) => colours(lk, quads[i], box, z, phone.floor, s === 'spine' ? Do : Wo, Ho));
    let rho = rhos.length > 1 ? together(rhos[0], rhos[1]) : rhos[0], removed = 0;
    const g = glint(rho, s === 'spine' ? size.D : size.W);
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
      if (!(lk.shifted <= 0.1)) why.push(`${s}: the phone has moved since set-up: set up again`);
      if (!(lumOf(lk.k) >= 0.6 && lumOf(lk.k) <= 1.6)) why.push(`${s}: the bulbs are not as they were at set-up: set up again`);
      if (quads[i].weak) why.push(`${s}: an edge of the book is not clear`);
    });
  }
  // The covers and the spine measure the same book.
  if (!(Math.abs(size.back[0] - size.front[0]) <= 1 && Math.abs(size.back[1] - size.front[1]) <= 1)) why.push('the back and the front measure differently');
  if (!(Math.abs(size.H - size.Hs) <= 0.01 * size.H)) why.push('the spine and the covers measure differently');
  return { sides: why.length ? {} : got, size: { W: size.W, H: size.H, D: size.D, Hs: size.Hs }, quads: q, checks, ok: !why.length, why, slide };
}
