// Is there an error common to all books? Each lying photo's width and height against the truth, in mm and in pixels
// of outline per side, with the true lens distance. node dbg/P5.mjs (CACHE=<file in out/> for another set of photos;
// dbg/B.mjs makes one, NOCURL=1 for covers that lie flat)
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './c-slack2.mjs';
const IN = new URL('../../stills/in/', import.meta.url).pathname;
const { set, firsts } = v8.deserialize(fs.readFileSync(new URL('./out/' + (process.env.CACHE || 'B-cache.bin'), import.meta.url)));
const caps = [set.empty, ...set.raised, ...firsts.flatMap((b) => [b.back, b.front, b.spine])];
const T = C.fitResponse(caps.flatMap((c) => C.lineUp(c).pairs)), box = C.setUp(set.empty, set.raised, T), { w, h } = box.E0, cam = C.cameraOf(box.H[0], 655.4, w, h);
const mmPerPx = (() => { const a = C.floorAt(cam, 0, [w / 2, h / 2]), b = C.floorAt(cam, 0, [w / 2 + 1, h / 2]); return Math.hypot(a[0] - b[0], a[1] - b[1]); })();
console.log('one pixel on the board is', mmPerPx.toFixed(3), 'mm');
const all = [];
for (const b of firsts) {
  const L = { back: C.look(b.back, box, T), front: C.look(b.front, box, T), spine: C.look(b.spine, box, T) }, s = C.sizesFrom(C.solveBook(L, cam), cam), B = JSON.parse(fs.readFileSync(`${IN}${b.id}/book.json`, 'utf8'));
  const e = [s.back[0] - B.w, s.front[0] - B.w, s.back[1] - B.h, s.front[1] - B.h, s.D - B.d]; all.push(e);
  console.log(b.id.padEnd(15), 'W back front', e[0].toFixed(1), e[1].toFixed(1), '| H back front', e[2].toFixed(1), e[3].toFixed(1), '| D', e[4].toFixed(1), '| curl back front', b.poses ? [b.poses.back.curl, b.poses.front.curl].map((v) => v.toFixed(1)).join(' ') : '?');
}
const col = (k) => all.map((e) => e[k]).sort((a, b) => a - b), med = (k) => col(k)[all.length >> 1], mean = (k) => col(k).reduce((a, v) => a + v, 0) / all.length;
console.log('median  W back', med(0).toFixed(2), 'front', med(1).toFixed(2), 'H back', med(2).toFixed(2), 'front', med(3).toFixed(2), 'D', med(4).toFixed(2));
console.log('mean    W back', mean(0).toFixed(2), 'front', mean(1).toFixed(2), 'H back', mean(2).toFixed(2), 'front', mean(3).toFixed(2), 'D', mean(4).toFixed(2));
