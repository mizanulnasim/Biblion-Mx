import fs from 'node:fs';
import { writePNG } from './png.mjs';
const tr = JSON.parse(fs.readFileSync('truth.json')), i = +process.argv[2];
const b = fs.readFileSync('F' + i + '.bin'), d = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
let mx = 0; for (const v of d) mx = Math.max(mx, v);
writePNG('F' + i + '.png', { w: tr.w, h: tr.h, px: Uint8Array.from(d, (v) => Math.round(255 * Math.min(1, v / mx) ** (1 / 2.2))) });
