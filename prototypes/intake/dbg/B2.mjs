import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
import { writePNG } from '../png.mjs';
globalThis.DBG = {};
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), bx = C.setUp(set.empty, set.raised, T), { w, h } = bx.E0, n = w * h;
console.log('traps', bx.traps.map((t) => t.at.map(Math.round)), 'white', bx.white.map((v) => v.toFixed(3)));
const only = process.argv[2];
for (let bi = 0; bi < firsts.length; bi++) for (const s of ['back', 'front', 'spine']) {
  const L = C.look(firsts[bi][s], bx, T), d = DBG.look;
  const info = d.pcs.slice(0, 5).map((p) => { let sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; for (const i of p.px) { const x = i % w, y = (i / w) | 0; sx += x; sy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return `${p.px.length}@${Math.round(sx / p.px.length)},${Math.round(sy / p.px.length)}[${x0}-${x1},${y0}-${y1}]${p.edge ? 'E' : ''}`; });
  console.log(bi, firsts[bi].id, s, 'tl', d.tl.toFixed(3), 'tc', d.tc.map((v) => v.toFixed(3)).join('/'), 'others', L.others, info.join(' '));
  if (only && `${bi}${s}` === only) {
    const px = new Uint8Array(n * 3), lab = new Int32Array(n).fill(-1); d.pcs.forEach((p, k) => { for (const i of p.px) lab[i] = k; });
    for (let i = 0; i < n; i++) { const g = Math.min(255, Math.round(255 * Math.sqrt(Math.max(0, C.lumOf ? 0 : 0)))); px[i * 3] = d.obj[i] * 120 + (lab[i] === 0 ? 120 : 0); px[i * 3 + 1] = d.zone[i] * 80 + (lab[i] > 0 ? 255 : 0); px[i * 3 + 2] = Math.min(255, Math.max(0, 128 + 300 * d.Ls[i])); }
    writePNG(new URL('./out/B-' + only + '.png', import.meta.url).pathname, { w, h, px });
  }
}
