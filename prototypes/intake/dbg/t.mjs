import fs from 'node:fs';
const C = await import('./' + (process.env.CM || 'c.mjs'));
const tr = JSON.parse(fs.readFileSync('truth.json')), i = +process.argv[2];
const b = fs.readFileSync('F' + i + '.bin'), F = { w: tr.w, h: tr.h, d: new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4) };
globalThis.DBG = { dump: [] };
const R = C.rulersIn(F);
console.log(R && { miss: R.miss, marks: R.marks });
fs.writeFileSync('dump.json', JSON.stringify(globalThis.DBG.dump.map((x) => ({ ...x, pr: x.pr.map((v) => (isNaN(v) ? null : +v.toFixed(5))) }))));
