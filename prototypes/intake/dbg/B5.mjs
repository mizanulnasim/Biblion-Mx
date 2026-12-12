import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
globalThis.DBG = {};
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), bx = C.setUp(set.empty, set.raised, T), { w } = bx.E0;
const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
C.look(firsts[0].back, bx, T); const d = DBG.look;
for (const y of [103, 124]) {
  console.log('row', y, 'x 66..124');
  for (const [nm, P, s] of [['ref', bx.ref, 1], ['E0', bx.E0, 1], ['F', d.F, d.ek]]) console.log(nm.padEnd(4), Array.from({ length: 30 }, (_, j) => { const i = y * w + 66 + 2 * j; return (lum(P.d, i * 3) / (s * bx.floorLum)).toFixed(2); }).join(' '));
}
