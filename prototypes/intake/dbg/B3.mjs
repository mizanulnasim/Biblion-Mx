import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
import { writePNG } from '../png.mjs';
globalThis.DBG = {};
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), bx = C.setUp(set.empty, set.raised, T), { w, h } = bx.E0, n = w * h;
for (const key of process.argv.slice(2)) {
  const bi = +key[0], s = key.slice(1), L = C.look(firsts[bi][s], bx, T), d = DBG.look, F = L.F;
  const lab = new Int32Array(n).fill(-1); d.pcs.forEach((p, k) => { for (const i of p.px) lab[i] = k; });
  const W2 = w * 2, px = new Uint8Array(W2 * h * 3), sr = (v) => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = (y * W2 + x) * 3, o2 = o + w * 3;
    for (let c = 0; c < 3; c++) px[o + c] = sr(F.d[i * 3 + c] * 1.5);
    const l = d.Ls[i], why = [l > d.tl, l < -1.05, [0, 1, 2].some((c) => Math.abs(Math.log(Math.max(d.qs.d[i * 3 + c], 1e-6) / d.k[c]) - l) > d.tc[c])];
    px[o2] = why[0] ? 255 : lab[i] >= 0 ? 90 : 0; px[o2 + 1] = why[2] ? 255 : lab[i] > 0 ? 90 : 0; px[o2 + 2] = why[1] ? 255 : Math.min(200, Math.max(0, 100 + 200 * l));
  }
  writePNG(new URL('./out/B-' + key + '.png', import.meta.url).pathname, { w: W2, h, px });
}
