// Draws one first book's spine photo with its outline (red) and the corners found for its top (green).
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c.mjs';
import { writePNG } from '../png.mjs';
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/B-cache.bin', import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0;
const b = firsts.find((x) => x.id === (process.argv[2] || 'tea-stall')), f = 655.4, cam = C.cameraOf(box.H[0], f, w, h);
const L = { back: C.look(b.back, box, T), front: C.look(b.front, box, T), spine: C.look(b.spine, box, T) }, q = C.solveBook(L, cam), s = C.sizesFrom(q, cam);
console.log('sizes', s.W.toFixed(1), s.H.toFixed(1), s.D.toFixed(1), s.Hs.toFixed(1));
console.log('nadir', C.nadirOf(cam).map((v) => v.toFixed(0)), 'spine rect', L.spine.rect.map((p) => p.map((v) => v.toFixed(0)).join(',')).join(' | '), 'quad', q.spine.map((p) => p.map((v) => v.toFixed(0)).join(',')).join(' | '));
for (const side of ['spine', 'back']) {
  const F = L[side].F, px = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h * 3; i++) px[i] = Math.min(255, Math.round(255 * Math.sqrt(Math.max(0, F.d[i]) * 1.5)));
  const line = (A, B, col) => { const n = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) * 2); for (let k = 0; k <= n; k++) { const x = Math.round(A[0] + (B[0] - A[0]) * k / n), y = Math.round(A[1] + (B[1] - A[1]) * k / n); if (x >= 0 && y >= 0 && x < w && y < h) px.set(col, (y * w + x) * 3); } };
  for (let k = 0; k < 4; k++) { line(L[side].rect[k], L[side].rect[(k + 1) % 4], [255, 0, 0]); line(q[side][k], q[side][(k + 1) % 4], [0, 255, 0]); }
  writePNG(new URL(`./out/P2-${side}.png`, import.meta.url).pathname, { w, h, px });
}
console.log('point under the lens, in the picture:', C.imageAt(cam, 0, C.nadirOf(cam)).map((v) => v.toFixed(0)), 'picture', w, h, 'ruler corner in picture', C.imageAt(cam, 0, [0, 0]).map((v) => v.toFixed(0)), '100mm along each ruler', C.imageAt(cam, 0, [100, 0]).map((v) => v.toFixed(0)), C.imageAt(cam, 0, [0, 100]).map((v) => v.toFixed(0)));
