// "The phone has moved": the ripple measure when a photo really is moved by a known part of a pixel, to set its limit.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T);
for (const [id, k] of [['tea-stall', 'front'], ['collected', 'spine']]) for (const d of [0, 0.25, 0.5, 1, 2]) {
  const cap = firsts.find((b) => b.id === id)[k], moved = { ...cap, on: cap.on.map((f) => C.shifted(f, d, d * 0.6)) };
  console.log(id, k, 'moved by', d, 'px: measure', C.look(moved, box, T).shifted.toFixed(3));
}
