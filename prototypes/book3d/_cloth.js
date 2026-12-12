// The cream shelf's cloth let fall and settle, worked out ahead of time: build-time only, run by cloth.mjs with the
// page's own measures (EDGE, NOSE, WALL_Z, VC, RUNNER, THROW) and helpers; not part of the page.
// What falling cloth must go round: the pot (middle x, z, radius, height), and the patch under it that holds the runner.
const VR = 84, COLLIDERS = [[VC[0], VC[2], VR + 2, 155]];
// Uneven soft waves for laying cloth: smooth noise from seeded random heights on a grid, sx mm apart across and sl
// along, with a finer layer on top, so no two folds are alike or evenly spaced as real cloth falls. About -1 to 1.
function waves(seed, sx, sl) {
  const r = seeded(seed), G = Array.from({ length: 4096 }, () => r() * 2 - 1), at = (i, j) => G[(i & 63) * 64 + (j & 63)], e = (t) => t * t * (3 - 2 * t);
  const n = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = e(x - i), fy = e(y - j), a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
  return (x, l) => 0.7 * n(x / sx + 7.3, l / sl + 3.1) + 0.3 * n(x / (sx * 0.45) + 19.7, l / (sl * 0.5) + 5.9);
}
// Cloth, settled once by letting it fall: points joined by springs that keep their spacing and resist bending a little,
// pulled down by gravity, stopped by the shelf, its rounded front edge and face, the wall and the vase. It comes to rest
// in the folds real cloth makes. Each cloth: a grid of nx × ny points h apart (rest), where they start, which are held
// still (under the vase), and fringe tassels hanging from its last row.
function collide(X, XP, o, t) {
  let x = X[o], y = X[o + 1], z = X[o + 2], touch = false;
  if (z < WALL_Z + t) z = WALL_Z + t;
  if (z <= EDGE - NOSE) { if (y < t) { y = t; touch = true; } }
  else if (y >= -NOSE) {
    const dy = y + NOSE, dz = z - (EDGE - NOSE), d = Math.hypot(dy, dz);
    if (d < NOSE + t) { const k = (NOSE + t) / Math.max(d, 1e-6); y = -NOSE + dy * k; z = EDGE - NOSE + dz * k; touch = true; }
  } else if (z < EDGE + t && z > EDGE - 60) { z = EDGE + t; touch = true; }
  for (const [cx, cz, r, top] of COLLIDERS) {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), rr = r + t;
    if (y < top && d < rr) { const k = rr / Math.max(d, 1e-6); x = cx + dx * k; z = cz + dz * k; touch = true; }
  }
  if (y < -560) y = -560;
  // Friction: wool and linen touching something stay where they touched; they settle, they do not skate.
  if (touch) { x = XP[o]; if (y >= -NOSE) z = XP[o + 2]; }
  X[o] = x; X[o + 1] = y; X[o + 2] = z;
}
// Where a cloth starts: laid from z0 along the shelf, over its rounded nose and down its front, its width gathered to
// the given share, and moved by shape(x, l, hang) = [across, off the surface] so it falls into folds rather than shrinking:
// bunched more in some places than others, as real cloth is, never evenly.
function laid(c, x0, z0, gather, shape) {
  const top = EDGE - NOSE - z0, R = NOSE + c.t;
  return (i, j) => {
    const l = j * c.h, x = (i - (c.nx - 1) / 2) * c.h * gather, hang = l - top - (R * Math.PI) / 2;
    let p, n;
    if (l < top) { p = [0, c.t, z0 + l]; n = [0, 1, 0]; }
    else if (hang < 0) { const a = (l - top) / R; n = [0, Math.cos(a), Math.sin(a)]; p = [0, -NOSE + R * n[1], EDGE - NOSE + R * n[2]]; }
    else { p = [0, -NOSE - hang, EDGE - NOSE + R]; n = [0, 0, 1]; }
    const [dx, k] = shape(x, l, hang);
    return [x0 + x + dx, p[1] + n[1] * k, p[2] + n[2] * k];
  };
}
function drape(c) {
  const { nx, ny, h, t } = c, n0 = nx * ny, tas = c.tassels || 0, seg = 6, tl = c.tassel || 8, n = n0 + tas * seg;
  const X = new Float32Array(n * 3), pin = new Uint8Array(n), A = [], B = [], L = [], K = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k = i * ny + j, p = c.start(i, j); X.set(p, k * 3); if (c.pin && c.pin(p)) pin[k] = 1; }
  const link = (a, b, k, l) => { A.push(a); B.push(b); K.push(k); L.push(l ?? Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2])); };
  const id = (i, j) => i * ny + j;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if (i + 1 < nx) link(id(i, j), id(i + 1, j), 1, h);
    if (j + 1 < ny) link(id(i, j), id(i, j + 1), 1, h);
    if (i + 1 < nx && j + 1 < ny) { link(id(i, j), id(i + 1, j + 1), 0.7, h * Math.SQRT2); link(id(i + 1, j), id(i, j + 1), 0.7, h * Math.SQRT2); }
    // Bending springs keep the spans they were laid with, so laid-in folds stay soft folds.
    if (i + 2 < nx) link(id(i, j), id(i + 2, j), c.bend);
    if (j + 2 < ny) link(id(i, j), id(i, j + 2), c.bend);
  }
  // Tassels: short chains from points spread along the last row, starting straight on from the cloth.
  for (let q = 0; q < tas; q++) {
    const i = Math.round((q + 0.5) * (nx / tas) - 0.5), a = id(i, ny - 1), b = id(i, ny - 2), d = norm([X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]]);
    for (let s = 0; s < seg; s++) { const k = n0 + q * seg + s; X.set([0, 1, 2].map((e) => X[a * 3 + e] + d[e] * tl * (s + 1)), k * 3); link(s ? k - 1 : a, k, 1, tl); }
  }
  const XP = Float32Array.from(X), g = 9810 / 3600, m = A.length;
  for (let step = 0; step < 220; step++) {
    for (let k = 0; k < n; k++) {
      if (pin[k]) continue;
      for (let e = 0; e < 3; e++) { const o = k * 3 + e, v = (X[o] - XP[o]) * 0.985; XP[o] = X[o]; X[o] += v; }
      X[k * 3 + 1] -= g;
    }
    for (let it = 0; it < 8; it++) {
      for (let q = 0; q < m; q++) {
        const a = A[q] * 3, b = B[q] * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
        const pa = pin[A[q]], pb = pin[B[q]];
        if (pa && pb) continue;
        // Cloth hardly shrinks when squeezed, so where it is gathered it buckles out into folds.
        const f = ((d - L[q]) / d) * K[q] * (d < L[q] ? 0.85 : 1) * (pa || pb ? 1 : 0.5), wa = pa ? 0 : 1, wb = pb ? 0 : 1;
        X[a] += dx * f * wa; X[a + 1] += dy * f * wa; X[a + 2] += dz * f * wa;
        X[b] -= dx * f * wb; X[b + 1] -= dy * f * wb; X[b + 2] -= dz * f * wb;
      }
      for (let k = 0; k < n; k++) if (!pin[k]) collide(X, XP, k * 3, k < n0 ? t : 2);
    }
  }
  const P = [];
  for (let k = 0; k < n0; k++) P.push([X[k * 3], X[k * 3 + 1], X[k * 3 + 2]]);
  const T = [];
  for (let q = 0; q < tas; q++) { const i = Math.round((q + 0.5) * (nx / tas) - 0.5), pts = [P[id(i, ny - 1)]]; for (let s = 0; s < seg; s++) { const k = (n0 + q * seg + s) * 3; pts.push([X[k], X[k + 1], X[k + 2]]); } T.push(pts); }
  return { P, T };
}
// Each cloth as it settles: its points, x y z in turn, and the throw's tassels, one after another.
function cloth() {
  const run = { ...RUNNER, bend: 0.5 };
  // On the shelf it lies nearly flat with a faint ripple; where it hangs, one deep fold and a shallower one, of
  // different widths, with flat cloth between, and it hangs a little askew.
  const rw = waves(3, 46, 260), rb = waves(4, 70, 400);
  run.start = laid(run, VC[0], -165, 0.9, (x, l, hang) => {
    const f = smoothstep(-60, 60, hang);
    return [f * (14 * rb(x, l) + 0.05 * Math.max(hang, 0)), 0.5 + 16 * f * Math.max(0, rw(x, l) + 0.15) ** 1.5];
  });
  run.pin = (p) => Math.hypot(p[0] - VC[0], p[2] - VC[2]) < VR - 10;
  // Tossed: lying in low uneven ridges on top, bunched more on one side than the other, and where it hangs two
  // or three deep folds of no set spacing with flatter knit between, swinging a little askew; thick knit bends too
  // stiffly to crumple into small ones.
  const thr = { ...THROW, bend: 0.6, tassel: 8 }, tw = waves(8, 80, 170), tb = waves(11, 110, 300);
  thr.start = laid(thr, 230, -150, 0.88, (x, l, hang) => {
    const f = smoothstep(-150, -30, hang);
    return [(5 + 21 * f) * tb(x, l) + 0.08 * Math.max(hang, 0), (1 + 24 * f) * Math.max(0, tw(x, l) + 0.25) ** 1.5];
  });
  const th = drape(thr);
  return { run: drape(run).P.flat(), thr: th.P.flat(), tas: th.T.flat(2) };
}
