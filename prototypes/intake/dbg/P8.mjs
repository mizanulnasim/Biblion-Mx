// A standing book's top: its height from the guess (outline read as floor and as top) and after the edges are found,
// against the truth and where the book stood.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
const IN = new URL('../../stills/in/', import.meta.url).pathname;
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0;
const cam = C.cameraOf(box.H[0], 655.4, w, h), N = C.nadirOf(cam);
for (const b of firsts) {
  const B = JSON.parse(fs.readFileSync(`${IN}${b.id}/book.json`, 'utf8')), lk = C.look(b.spine, box, T), top = C.topRect(lk, cam, B.w), sides = C.topSides(top, cam, B.w), q = C.findCorners(lk.Q, top, sides);
  const c = C.floorAt(cam, 0, [(lk.rect[0][0] + lk.rect[2][0]) / 2, (lk.rect[0][1] + lk.rect[2][1]) / 2]);
  console.log(b.id.padEnd(15), 'D', B.d, 'guess', C.sizeOf(top, cam, B.w).map((v, i) => (v - [B.d, B.h][i]).toFixed(1)).join(' '), 'found', C.sizeOf(q, cam, B.w).map((v, i) => (v - [B.d, B.h][i]).toFixed(1)).join(' '), 'from nadir', (c[0] - N[0]).toFixed(0), (c[1] - N[1]).toFixed(0), 'sides', sides.map((o) => (o.at ? 'aim' : 'out')).join(','), 'pose', JSON.stringify(b.poses?.spine ?? null).slice(0, 90));
}
