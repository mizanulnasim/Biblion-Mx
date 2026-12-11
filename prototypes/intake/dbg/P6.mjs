// "The phone has moved": the ripple measure of every test photo, and of each tile of ruler it is the median of.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T);
for (const b of firsts) for (const k of ['back', 'front', 'spine']) { globalThis.__rip = null; const l = C.look(b[k], box, T); console.log(`${b.id}-${k}`.padEnd(22), 'shifted', l.shifted.toFixed(3), 'tiles', (globalThis.__rip || []).map((v) => v.toFixed(2)).sort().join(' ')); }
