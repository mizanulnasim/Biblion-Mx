import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
globalThis.DBG = {};
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), bx = C.setUp(set.empty, set.raised, T), { w, h } = bx.E0;
const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
for (const [bi, s] of [[0, 'back'], [2, 'back']]) {
  C.look(firsts[bi][s], bx, T); const d = DBG.look, p = d.pcs[1];
  const rows = {};
  for (const i of p.px) { const x = i % w, y = (i / w) | 0, t = p.px.length; const key = d.dark[i] ? 'dark' : d.obj[i] ? 'obj-out' : 'closed'; rows[key] = rows[key] || []; rows[key].push([x, y, +(lum(d.E.d, i * 3) / bx.floorLum).toFixed(3), +(lum(d.F.d, i * 3) / (d.ek * bx.floorLum)).toFixed(3), +d.Ls[i].toFixed(3)]); }
  for (const [k, v] of Object.entries(rows)) { console.log(bi, s, k, v.length); console.log(' ', v.filter((_, j) => j % Math.ceil(v.length / 12) === 0).map((r) => r.join(',')).join(' | ')); }
}
