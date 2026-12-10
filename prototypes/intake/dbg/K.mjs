import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
import { writePNG } from '../png.mjs';
globalThis.DBG = {};
const { set, firsts, ph } = v8.deserialize(fs.readFileSync(new URL('./out/L-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), bx = C.setUp(set.empty, set.raised, T), { w, h } = bx.E0;
const which = process.argv[2] || 'back', bi = +(process.argv[3] || 0);
const L = C.look(firsts[bi][which], bx, T), d = DBG.look, n = w * h;
let o = 0, z = 0, hi = 0, lo = 0; for (let i = 0; i < n; i++) { o += d.obj[i]; z += d.zone[i]; if (d.Lq[i] > 0.06) hi++; if (d.Lq[i] < -1.05) lo++; }
console.log({ k: d.k, mode: d.mode, lk: d.lk, nsq: d.nsq, near: d.near, objFrac: o / n, zoneFrac: z / n, hiFrac: hi / n, loFrac: lo / n, ps: d.ps.slice(0, 5), floorLum: bx.floorLum });
const px = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { px[i * 3] = d.obj[i] * 255; px[i * 3 + 1] = d.zone[i] * 255; px[i * 3 + 2] = Math.min(255, Math.max(0, 128 + 300 * d.Lq[i])); }
writePNG(new URL('./out/K-' + which + bi + '.png', import.meta.url).pathname, { w, h, px });
{
  const { Lq, qb, k, zone } = d; let a = 0, b = 0, c = 0, g = 0, m = 0; const chs = [], gs = [], ls = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (x > 290 && x < 580 && y > 160 && y < 570) continue; if (zone[i]) continue; m++;
    const l = Lq[i]; let ch = 0; for (let cc = 0; cc < 3; cc++) ch = Math.max(ch, Math.abs(Math.log(Math.max(qb.d[i * 3 + cc], 1e-6) / k[cc]) - l));
    const gg = Math.max(Math.abs(Lq[i + 1] - Lq[i - 1]), Math.abs(Lq[i + w] - Lq[i - w]));
    if (l > 0.06) a++; if (l < -1.05) b++; if (ch > 0.04 + 0.1 * Math.max(0, -l)) c++; if (gg > 0.15) g++;
    if ((i & 15) === 0) { chs.push(ch); gs.push(gg); ls.push(l); }
  }
  const pc = (v, q) => { const s = [...v].sort((x, y) => x - y); return s[Math.floor(q * s.length)].toFixed(4); };
  console.log('floor px', m, 'bright', a / m, 'dark', b / m, 'chroma', c / m, 'grad', g / m);
  console.log('l p5/50/95', pc(ls, 0.05), pc(ls, 0.5), pc(ls, 0.95), 'ch p50/95', pc(chs, 0.5), pc(chs, 0.95), 'g p50/95', pc(gs, 0.5), pc(gs, 0.95));
}
{
  const { qb, k, Lq, q } = d, px = new Uint8Array(n * 3), B = 25, rows = [];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = Math.min(255, Math.max(0, 128 + 800 * (Math.log(Math.max(qb.d[i * 3 + c], 1e-6) / k[c]) - Lq[i])));
  writePNG(new URL('./out/K-ch.png', import.meta.url).pathname, { w, h, px });
  // block means of chroma (log ratio per channel minus lum) for the floor, coarse grid
  for (let by = 0; by < h; by += 100) { const row = []; for (let bx = 0; bx < w; bx += 100) { const s = [0, 0, 0]; let m = 0; for (let y = by; y < by + 100; y++) for (let x = bx; x < bx + 100; x++) { const i = y * w + x; for (let c = 0; c < 3; c++) s[c] += Math.log(Math.max(q.d[i * 3 + c], 1e-6) / k[c]); m++; } row.push(s.map((v) => (v / m).toFixed(3)).join('/')); } rows.push(row.join(' ')); }
  console.log(rows.join('\n'));
  // noise: per-pixel std of log q around its 5x5 local mean in a floor patch
  let s2 = 0, m2 = 0; for (let y = 650; y < 760; y++) for (let x = 330; x < 560; x++) { const i = y * w + x; const v = Math.log(q.d[i * 3 + 1]); let a = 0; for (let j = -2; j <= 2; j++) for (let ii = -2; ii <= 2; ii++) a += Math.log(q.d[((y + j) * w + x + ii) * 3 + 1]); s2 += (v - a / 25) ** 2; m2++; }
  console.log('per-pixel log-noise of q (green):', Math.sqrt(s2 / m2).toFixed(4));
}
