// Why each place in a standing book's photo was taken for book: brighter (red), much darker (green), another colour
// (blue), sharply edged (white). node dbg/P3.mjs <book> <back, front or spine>
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
import { writePNG } from '../png.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0;
const b = firsts.find((x) => x.id === (process.argv[2] || 'tea-stall'));
globalThis.__why = null; const L = C.look(b[process.argv[3] || 'spine'], box, T), why = globalThis.__why, px = new Uint8Array(w * h * 3), n = [0, 0, 0, 0];
for (let i = 0; i < w * h; i++) { const v = why[i]; if (v & 1) n[0]++; if (v & 2) n[1]++; if (v & 4) n[2]++; if (v & 8) n[3]++; px.set(v & 8 ? [255, 255, 255] : [v & 1 ? 255 : 0, v & 2 ? 255 : 0, v & 4 ? 255 : 0], i * 3); if (L.mask[i] && !v) px.set([60, 60, 60], i * 3); }
console.log('brighter, much darker, other colour, sharp edge:', n, globalThis.__t, 'mask', L.mask.reduce((a, v) => a + v, 0));
writePNG(new URL(`./out/P3-why-${b.id}-${process.argv[3] || 'spine'}.png`, import.meta.url).pathname, { w, h, px });
