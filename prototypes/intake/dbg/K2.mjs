import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
import { writePNG } from '../png.mjs';
globalThis.DBG = {};
const { set, firsts, ph } = v8.deserialize(fs.readFileSync(new URL('./out/L-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), bx = C.setUp(set.empty, set.raised, T), { w, h } = bx.E0, n = w * h;
for (let bi = 0; bi < firsts.length; bi++) for (const s of ['back', 'front', 'spine']) {
  const L = C.look(firsts[bi][s], bx, T), d = DBG.look; let o = 0; for (let i = 0; i < n; i++) o += d.obj[i];
  console.log(bi, s, 'tl', d.tl.toFixed(3), 'tc', d.tc.map((v) => v.toFixed(3)).join('/'), 'obj', (o / n).toFixed(3), 'pieces', d.ps.slice(0, 4).join(','), 'edge', L.edge, 'rect', L.rect ? JSON.stringify(L.rect.map((p) => p.map(Math.round))) : 'none');
  if (bi === 0) { const px = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { px[i * 3] = d.obj[i] * 255; px[i * 3 + 1] = d.zone[i] * 255; px[i * 3 + 2] = Math.min(255, Math.max(0, 128 + 300 * d.Ls[i])); } writePNG(new URL('./out/K2-' + s + '.png', import.meta.url).pathname, { w, h, px }); }
}
