// Which side of a lying book is found wrong? Each found side of the top against where it truly is (pixels, + outward),
// and against the foot; with whether the side faces the spot under the lens. CACHE=<file made by dbg/B.mjs> BOOKS=a,b.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/' + (process.env.CACHE || 'B-cache.bin'), import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0, cam = C.cameraOf(box.H[0], 655.4, w, h);
const N = C.imageAt(cam, 0, C.nadirOf(cam)), all = { facing: [], away: [] };
const want = (process.env.BOOKS || '').split(',').filter(Boolean);
for (const b of firsts) {
  if (want.length && !want.includes(b.id)) continue;
  const L = { back: C.look(b.back, box, T), front: C.look(b.front, box, T), spine: C.look(b.spine, box, T) }, q = C.solveBook(L, cam);
  for (const s of ['back', 'front', 'spine']) {
    if (!b.poses[s].top) continue;
    const tr = b.poses[s].top, ft = b.poses[s].foot, c = [0, 1].map((k) => (tr[0][k] + tr[1][k] + tr[2][k] + tr[3][k]) / 4), out = [];
    for (let i = 0; i < 4; i++) {
      const m = [0, 1].map((k) => (q[s][i][k] + q[s][(i + 1) % 4][k]) / 2);
      // The true side nearest to this found side's middle.
      let best = null;
      for (let j = 0; j < 4; j++) {
        const A = tr[j], B = tr[(j + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = [(B[1] - A[1]) / l, -(B[0] - A[0]) / l], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], sg = (mid[0] - c[0]) * n[0] + (mid[1] - c[1]) * n[1] > 0 ? 1 : -1;
        const d = sg * ((m[0] - A[0]) * n[0] + (m[1] - A[1]) * n[1]), along = Math.hypot(m[0] - mid[0], m[1] - mid[1]);
        const F = ft[j], G = ft[(j + 1) % 4], df = sg * ((m[0] - F[0]) * n[0] + (m[1] - F[1]) * n[1]), facing = (N[0] - mid[0]) * (mid[0] - c[0]) + (N[1] - mid[1]) * (mid[1] - c[1]) > 0;
        if (!best || along < best.along) best = { j, d, df, along, facing, short: j % 2 === 0 };
      }
      out.push(`${best.short ? 'head/tail' : 'long'} ${best.facing ? 'facing' : 'away'} top ${best.d.toFixed(1)} foot ${best.df.toFixed(1)}`);
      all[best.facing ? 'facing' : 'away'].push(best.d);
    }
    console.log(b.id.padEnd(15), s.padEnd(5), out.join(' | '));
    if (process.env.TRUTH) console.log('  true top', tr.map((p) => p.map((v) => +v.toFixed(1))), 'foot', ft.map((p) => p.map((v) => +v.toFixed(1))));
  }
}
for (const k of ['facing', 'away']) { const v = all[k].sort((a, b) => a - b); console.log(k, 'sides: median', v[v.length >> 1].toFixed(2), 'px; all', v.map((x) => x.toFixed(1)).join(' ')); }
