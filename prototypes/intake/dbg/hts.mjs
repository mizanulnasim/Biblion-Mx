import fs from 'node:fs';
import * as C from './c.mjs';
const tr = JSON.parse(fs.readFileSync('truth.json'));
const d = [0, 1, 2, 3, 4].map((i) => { const b = fs.readFileSync('F' + i + '.bin'), F = { w: tr.w, h: tr.h, d: new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4) }; return C.cameraOf(C.rulersIn(F).H, tr.f, tr.w, tr.h).dist; });
console.log('dist', d[0].toFixed(2), 'heights', d.slice(1).map((v) => (d[0] - v).toFixed(2)).join(' '), 'true', tr.ups.map((v) => v.toFixed(2)).join(' '));
