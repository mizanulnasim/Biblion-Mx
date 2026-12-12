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
    const grads = [];
    for (let k = 0; k < NS; k++) {
      const prof = [0, 1, 2].map((c) => Array.from({ length: NT }, (_, i) => at(c, ...place(k, o.lo + i * step))));
      grads.push(Array.from({ length: NT }, (_, i) => (i && i < NT - 1 ? Math.max(...prof.map((q) => Math.abs(q[i + 1] - q[i - 1]))) : 0)));
    }
    // Every line from offset i0 at the first place to i1 at the last, and how sharp it is along three quarters of it.
    const aim = o.at && o.at.map((t) => (t - o.lo) / step), lim = o.at ? o.slack / step : Infinity, scored = [];
    for (let i0 = 1; i0 < NT - 1; i0++) for (let i1 = 1; i1 < NT - 1; i1++) {
      if (aim && (Math.abs(i0 - aim[0]) > lim || Math.abs(i1 - aim[1]) > lim)) continue;
      const v = [];
      for (let k = 0; k < NS; k++) { const f = i0 + ((i1 - i0) * k) / (NS - 1), i = Math.floor(f), q = f - i; v.push(grads[k][i] * (1 - q) + grads[k][Math.min(i + 1, NT - 1)] * q); }
      v.sort((x, y) => x - y);
      scored.push({ i0, i1, m: v[Math.floor(NS / 4)] });
    }
    const best = Math.max(0, ...scored.map((x) => x.m));
    if (!(best > 0.003)) {
      weak++;
      const t = o.at || [0, 0], P0 = place(0, t[0]), P1 = place(NS - 1, t[1]), dl = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
      lines.push({ p: P0, d: [(P1[0] - P0[0]) / dl, (P1[1] - P0[1]) / dl] });
      continue;
    }
    // The chosen line, taken uphill to the crest of its own edge (never across the dip to the next); then moved, a tenth
    // of a pixel at a time, to where it is sharpest on average (all along the side, so the sensor's noise counts little).
    const strong = scored.filter((x) => x.m >= best / 3), M = new Map(scored.map((x) => [x.i0 * NT + x.i1, x])), miss = (x) => Math.abs(x.i0 - aim[0]) + Math.abs(x.i1 - aim[1]);
    let pick;
    if (aim) pick = strong.reduce((a, x) => (miss(x) < miss(a) ? x : a));
    else { const out = Math.max(...strong.map((x) => x.i0 + x.i1)); pick = strong.filter((x) => x.i0 + x.i1 === out).reduce((a, x) => (x.m > a.m ? x : a)); }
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

