// The lens distance from the set-up photos alone: the board raised by a known height looks larger by a known share.
// node dbg/P4.mjs <true heights of the raised boards, mm>
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0;
const a = box.H.map((H) => C.cameraOf(H, 1, w, h).dist), zs = process.argv.slice(2).map(Number);
console.log('distance per unit f at each set-up height', a.map((v) => v.toFixed(5)).join(' '));
zs.forEach((z, k) => console.log('height', z, 'gives f', (z / (a[0] - a[k + 1])).toFixed(1)));
for (const f of [655.4, 543.7]) console.log('f', f, 'would put the raised boards at', a.slice(1).map((v) => (f * (a[0] - v)).toFixed(1)).join(' '));
