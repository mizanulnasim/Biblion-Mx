// What does the picture look like across a lying book's true top edge? Brightness (root of the linear value, mean of
// the three colours; HUE=1: red and blue as shares of the sum instead) at each pixel from 6 inside to 14 outside, averaged along the side. BOOKS=a,b SIDES=back,front,spine CACHE=<file>.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/' + (process.env.CACHE || 'B-cache.bin'), import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T);
const want = (process.env.BOOKS || '').split(',').filter(Boolean);
for (const b of firsts) {
  if (want.length && !want.includes(b.id)) continue;
  for (const s of (process.env.SIDES || 'back,front').split(',')) {
    if (!b.poses[s].top) continue;
    const p = C.look(b[s], box, T).Q, tr = b.poses[s].top, c = [0, 1].map((k) => (tr[0][k] + tr[1][k] + tr[2][k] + tr[3][k]) / 4);
    const at = (x, y) => { const X = Math.round(x - 0.5), Y = Math.round(y - 0.5), i = (Y * p.w + X) * 3; const r = Math.max(p.d[i], 0), g = Math.max(p.d[i + 1], 0), bl = Math.max(p.d[i + 2], 0); return process.env.HUE ? [r / (r + g + bl + 1e-6), bl / (r + g + bl + 1e-6)] : [(Math.sqrt(r) + Math.sqrt(g) + Math.sqrt(bl)) / 3, 0]; };
    for (let j = 0; j < 4; j++) {
      const A = tr[j], B = tr[(j + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]), n0 = [(B[1] - A[1]) / l, -(B[0] - A[0]) / l], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], sg = (mid[0] - c[0]) * n0[0] + (mid[1] - c[1]) * n0[1] > 0 ? 1 : -1, n = [sg * n0[0], sg * n0[1]];
      const row = [];
      for (let t = -6; t <= 14; t++) { let v = 0, u = 0; for (let k = 0; k < 40; k++) { const f = 0.1 + (0.8 * k) / 39, q = at(A[0] + (B[0] - A[0]) * f + n[0] * t, A[1] + (B[1] - A[1]) * f + n[1] * t); v += q[0]; u += q[1]; } row.push((v / 40 * 100).toFixed(0).padStart(3) + (process.env.HUE ? '/' + (u / 40 * 100).toFixed(0) : '')); }
      console.log(b.id.padEnd(14), s.padEnd(5), j, row.slice(0, 6).join(' '), '|', row.slice(6).join(' '));
    }
  }
}
