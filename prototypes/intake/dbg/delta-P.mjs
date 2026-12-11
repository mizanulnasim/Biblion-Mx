// delta-P: for each try of a book kept by delta-B.mjs (BOOK=delta|collected): where the book truly is in each photo
// (is it inside the frame?), what findBook's piece is (does it touch the frame's edge, and where), the found top
// against the true top side by side, and the glint asked about. Read-only: writes PNGs under dbg/out/delta-*.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './delta-c.mjs';
import { writePNG } from '../png.mjs';
const OUT = new URL('./out/', import.meta.url).pathname, id = process.env.BOOK || 'delta';
const { learned, box: simBox, ph } = v8.deserialize(fs.readFileSync(OUT + 'delta-learned.bin'));
const { b, hist } = v8.deserialize(fs.readFileSync(OUT + `delta-hist-${id}.bin`));
const unpack = (cap) => ({ t: cap.t, on: cap.on.map((p) => ({ w: p.w, h: p.h, d: Float32Array.from(p.d, (v) => v / 255) })) });
const { phone, box, cam } = learned, w = 600, h = 800;
const f1 = (v) => +v.toFixed(1), pts = (q) => q.map((p) => p.map(f1));
const N = C.imageAt(cam, 0, C.nadirOf(cam));
console.log('book', b, 'spot under the lens (px)', pts([N])[0]);
// Found quad against the true top: for each found side, the true side nearest its middle; + is outward.
function against(q, tr, ft) {
  const c = [0, 1].map((k) => (tr[0][k] + tr[1][k] + tr[2][k] + tr[3][k]) / 4), out = [];
  for (let i = 0; i < 4; i++) {
    const m = [0, 1].map((k) => (q[i][k] + q[(i + 1) % 4][k]) / 2);
    let best = null;
    for (let j = 0; j < 4; j++) {
      const A = tr[j], B = tr[(j + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = [(B[1] - A[1]) / l, -(B[0] - A[0]) / l], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], sg = (mid[0] - c[0]) * n[0] + (mid[1] - c[1]) * n[1] > 0 ? 1 : -1;
      const d = sg * ((m[0] - A[0]) * n[0] + (m[1] - A[1]) * n[1]), along = Math.hypot(m[0] - mid[0], m[1] - mid[1]), F = ft[j], df = sg * ((m[0] - F[0]) * n[0] + (m[1] - F[1]) * n[1]);
      const where = Math.abs(n[0]) > Math.abs(n[1]) ? (mid[0] < c[0] ? 'left' : 'right') : mid[1] < c[1] ? 'top(head)' : 'bottom(tail)';
      const facing = (N[0] - mid[0]) * (mid[0] - c[0]) + (N[1] - mid[1]) * (mid[1] - c[1]) > 0;
      if (!best || along < best.along) best = { where, d, df, along, facing };
    }
    out.push(`${best.where} ${best.facing ? 'facing' : 'away'}: top ${best.d.toFixed(1)} foot ${best.df.toFixed(1)}`);
  }
  return out.join(' | ');
}
const frameEdge = (px) => {
  const e = { left: [], right: [], top: [], bottom: [] };
  for (const i of px) { const x = i % w, y = (i / w) | 0; if (x === 0) e.left.push(y); if (x === w - 1) e.right.push(y); if (y === 0) e.top.push(x); if (y === h - 1) e.bottom.push(x); }
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v.length).map(([k, v]) => [k, `${v.length} px, ${Math.min(...v)}..${Math.max(...v)}`]));
};
for (const t of hist) {
  console.log(`\n===== try ${t.try}: ok ${t.ok}; glareOnly ${t.glareOnly}; slide ${JSON.stringify(t.slide)}\n  why: ${t.why.join(' | ')}`);
  if (t.size) console.log('  size miss', { W: f1(t.size.W - b.W), H: f1(t.size.H - b.H), D: f1(t.size.D - b.D), Hs: f1(t.size.Hs - b.H) }, 'back', t.size.back.map(f1), 'front', t.size.front.map(f1), 'true', b.W, b.H);
  const L = {}, caps = {};
  for (const s of ['back', 'front', 'spine']) {
    L[s] = []; caps[s] = [];
    t.photos[s].forEach((p, i) => {
      const cap = unpack(p.cap); caps[s].push(cap);
      globalThis.DBG = {};
      const lk = C.look(cap, box, phone.T), D = globalThis.DBG.look; L[s].push(lk);
      const all = [...p.top, ...p.foot], margin = Math.min(...all.map(([x, y]) => Math.min(x, y, w - x, h - y)));
      console.log(`  ${s}[${i}] pose c ${p.pose.c.map(f1)} rot ${f1((p.pose.rot * 180) / Math.PI)}° curl ${f1(p.pose.curl)} | true top ${JSON.stringify(pts(p.top))} foot ${JSON.stringify(pts(p.foot))} | nearest true corner to the frame: ${f1(margin)} px (${margin < 0 ? 'OUT OF VIEW' : 'in view'})`);
      if (lk.none) { console.log('     no book found'); return; }
      let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0;
      for (let k = 0; k < lk.mask.length; k++) if (lk.mask[k]) { const x = k % w, y = (k / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++; }
      console.log(`     found: edge ${lk.edge} others ${lk.others} pieces ${JSON.stringify(D.pcs.map((q) => ({ n: q.px.length, edge: q.edge, at: frameEdge(q.px) })))} | mask ${n} px, x ${x0}..${x1}, y ${y0}..${y1} | rect ${JSON.stringify(pts(lk.rect))} | k ${lk.k.map((v) => +v.toFixed(3))} tl ${D.tl.toFixed(3)} tc ${D.tc.map((v) => v.toFixed(3))}`);
      // A picture: the photo (Q, the picture over the empty box), the first piece's pixels red-tinted, the mask's rim green, the true top yellow, foot cyan.
      const px = new Uint8Array(w * h * 3), first = new Uint8Array(w * h);
      for (const k of D.pcs[0].px) first[k] = 1;
      for (let k = 0; k < w * h; k++) { for (let c = 0; c < 3; c++) px[k * 3 + c] = Math.max(0, Math.min(255, 140 * lk.Q.d[k * 3 + c])); if (D.obj[k]) px[k * 3 + 2] = Math.min(255, px[k * 3 + 2] + 60); if (first[k]) px[k * 3] = Math.min(255, px[k * 3] + 90); const x = k % w; if (lk.mask[k] && (!lk.mask[k - 1] || !lk.mask[k + 1] || !lk.mask[k - w] || !lk.mask[k + w] || x === 0 || x === w - 1)) { px[k * 3] = 0; px[k * 3 + 1] = 255; px[k * 3 + 2] = 0; } }
      const line = (A, B, col) => { const l = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1])); for (let q = 0; q <= l; q++) { const x = Math.floor(A[0] + ((B[0] - A[0]) * q) / l), y = Math.floor(A[1] + ((B[1] - A[1]) * q) / l); if (x >= 0 && y >= 0 && x < w && y < h) px.set(col, (y * w + x) * 3); } };
      for (let j = 0; j < 4; j++) { line(p.top[j], p.top[(j + 1) % 4], [255, 255, 0]); line(p.foot[j], p.foot[(j + 1) % 4], [0, 255, 255]); }
      writePNG(`${OUT}delta-${id}-try${t.try}-${s}${i}.png`, { w, h, px });
    });
  }
  if (Object.values(L).some((v) => v.some((x) => x.none))) continue;
  const q = C.solveBook({ back: L.back[0], front: L.front[0], spine: L.spine[0] }, cam), size = C.sizesFrom(q, cam);
  console.log('  recomputed size miss', { W: f1(size.W - b.W), H: f1(size.H - b.H), D: f1(size.D - b.D), Hs: f1(size.Hs - b.H) }, 'back', size.back.map(f1), 'front', size.front.map(f1));
  for (const s of ['back', 'front', 'spine']) {
    const z = s === 'spine' ? size.W : size.D, p = t.photos[s];
    const quads = L[s].map((lk, i) => (i ? (s === 'spine' ? C.spineQuad(lk, cam, z) : C.findCorners(lk.Q, lk.rect, C.sidesFor(lk.rect, cam, z, 6))) : q[s]));
    quads.forEach((Q, i) => { console.log(`  ${s}[${i}] quad ${JSON.stringify(pts(Q))} size ${C.sizeOf(Q, cam, z).map(f1)} weak ${Q.weak}\n     vs truth: ${against(Q, p[i].top, p[i].foot)}`);
      if (s !== 'spine') console.log(`     sidesFor: ${JSON.stringify(C.sidesFor(L[s][i].rect, cam, z, 6).map((o) => ({ lo: f1(o.lo), hi: f1(o.hi), at: o.at && o.at.map(f1) })))}`); });
    const Wo = 240, Ho = Math.round((Wo * size.H) / size.W), Do = Math.max(3, Math.round((Wo * size.D) / size.W));
    const rhos = L[s].map((lk, i) => C.colours(lk, quads[i], box, z, phone.floor, s === 'spine' ? Do : Wo, Ho));
    const lumAt = (r, k) => 0.2126 * r.d[k * 3] + 0.7152 * r.d[k * 3 + 1] + 0.0722 * r.d[k * 3 + 2];
    const report = (name, rho) => {
      const g = C.glint(rho, s === 'spine' ? size.D : size.W);
      let n = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, mx = 0;
      for (let k = 0; k < rho.w * rho.h; k++) { const l = lumAt(rho, k); mx = Math.max(mx, l); if (l > 1.06) { n++; const x = k % rho.w, y = (k / rho.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      // Where over 1.06 lies, by column tenths of the face.
      const cols = new Array(10).fill(0); for (let k = 0; k < rho.w * rho.h; k++) if (lumAt(rho, k) > 1.06) cols[Math.min(9, Math.floor((10 * (k % rho.w)) / rho.w))]++;
      console.log(`     ${name}: ${rho.w}x${rho.h}; max lum ${mx.toFixed(2)}; pixels over 1.06: ${n}${n ? ` in x ${x0}..${x1} y ${y0}..${y1}; by tenth of the width ${cols.join(',')}` : ''}; glint ${g ? `area ${(100 * g.area).toFixed(2)}% small ${g.small} move ${g.move}` : 'none'}`);
      const px = new Uint8Array(rho.w * rho.h * 3); for (let k = 0; k < rho.w * rho.h; k++) { const over = lumAt(rho, k) > 1.06; for (let c = 0; c < 3; c++) px[k * 3 + c] = over && c === 0 ? 255 : Math.max(0, Math.min(255, 255 * Math.sqrt(Math.max(rho.d[k * 3 + c], 0) / 1.6))); }
      writePNG(`${OUT}delta-${id}-try${t.try}-${s}-rho-${name}.png`, { w: rho.w, h: rho.h, px });
    };
    rhos.forEach((r, i) => report(`photo${i}`, r));
    if (rhos.length > 1) report('together', C.together(rhos[0], rhos[1]));
  }
}
