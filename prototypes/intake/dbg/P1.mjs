// Sizes of the first books with the lens's true focal length and with the learned one, and how the learning's
// measure (lying height against standing height) changes with the focal length.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const IN = new URL('../../stills/in/', import.meta.url).pathname;
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0;
const looks = firsts.map((b) => ({ id: b.id, back: C.look(b.back, box, T), front: C.look(b.front, box, T), spine: C.look(b.spine, box, T) }));
const truth = (id) => JSON.parse(fs.readFileSync(`${IN}${id}/book.json`, 'utf8'));
for (const f of [+process.argv[2] || 655.4, 543.7]) {
  const cam = C.cameraOf(box.H[0], f, w, h); console.log('f', f, 'lens height', cam.dist.toFixed(1));
  for (const L of looks) { if (L.back.none || L.front.none || L.spine.none) { console.log(L.id, 'not found'); continue; } const s = C.sizesFrom(C.solveBook(L, cam), cam), B = truth(L.id);
    console.log(' ', L.id.padEnd(15), 'W', (s.W - B.w).toFixed(1), 'H', (s.H - B.h).toFixed(1), 'D', (s.D - B.d).toFixed(1), 'Hs', (s.Hs - B.h).toFixed(1), '| back', s.back.map((v) => v.toFixed(0)).join('x'), 'front', s.front.map((v) => v.toFixed(0)).join('x'), 'true', B.w, B.h, B.d); }
}
