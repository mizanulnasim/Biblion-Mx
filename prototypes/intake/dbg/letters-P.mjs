// The standing photo of 'letters' as the run took it (dbg/out/letters-run.bin, made by letters-B.mjs): what look()
// finds, piece by piece, and raw dumps for letters-img.py. TRY=0..2 (which of the run's tries; default all), SIDE=spine.
import fs from 'node:fs';
import v8 from 'node:v8';
import * as C from './letters-c.mjs';
const OUT = new URL('./out/', import.meta.url).pathname;
const run = v8.deserialize(fs.readFileSync(OUT + (process.env.RUN || 'letters-run.bin')));
let learned;
try { learned = v8.deserialize(fs.readFileSync(OUT + 'letters-learned.bin')); } catch { learned = C.learn(run.set, run.firsts); }
const { box, phone, cam } = learned, { w, h } = box.E0, side = process.env.SIDE || 'spine';
console.log('truth', JSON.stringify(run.truth), 'tries', run.tries.length);
globalThis.DBG = {};
run.tries.forEach((t, ti) => {
  if (process.env.TRY && +process.env.TRY !== ti) return;
  console.log(`try ${ti}: why`, JSON.stringify(t.why), 'size', t.size && ['W', 'H', 'D', 'Hs'].map((k) => (t.size[k] - (k === 'Hs' ? run.truth.H : run.truth[k])).toFixed(2)).join(' '), 'pose', JSON.stringify(t.poses[side][0], (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
  console.log('   checks', JSON.stringify(t.checks.map((c) => [c.side, c.others, c.edge, c.weak])));
  const lk = C.look(t.caps[side][0], box, phone.T), D = globalThis.DBG.look;
  console.log('   k', lk.k.map((v) => v.toFixed(4)), 'tl', D.tl.toFixed(4), 'tc', D.tc.map((v) => v.toFixed(4)), 'others', lk.others, 'rect', JSON.stringify(lk.rect, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));
  const lab = new Uint8Array(w * h);
  D.pcs.forEach((p, pi) => {
    let x0 = w, x1 = 0, y0 = h, y1 = 0, sl = 0; const by = [0, 0, 0, 0], ls = [], dv = [[], [], []];
    for (const i of p.px) { lab[i] = pi + 1; const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let b = 0; b < 4; b++) if (D.why[i] & (1 << b)) by[b]++; ls.push(D.Ls[i]); for (let c = 0; c < 3; c++) dv[c].push(Math.log(Math.max(D.qs.d[i * 3 + c], 1e-6) / D.k[c]) - D.Ls[i]); }
    const med = (v) => v.sort((a, b) => a - b)[v.length >> 1];
    console.log(`   piece ${pi}: ${p.px.length} px, x ${x0}..${x1} y ${y0}..${y1}, edge ${p.edge}; px brighter ${by[0]} much darker ${by[1]} coloured ${by[2]} sharp ${by[3]}; median L ${med(ls).toFixed(3)} colour dev ${dv.map((v) => med(v).toFixed(3))}`);
  });
  const f = new Float32Array(w * h * 3); for (let i = 0; i < f.length; i++) f[i] = lk.Q.d[i];
  const tag = `${OUT}letters-${side}-${ti}`;
  fs.writeFileSync(tag + '-Q.f32', Buffer.from(f.buffer));
  fs.writeFileSync(tag + '-Ls.f32', Buffer.from(D.Ls.buffer));
  fs.writeFileSync(tag + '-F.f32', Buffer.from(Float32Array.from(lk.F.d).buffer));
  for (const [nm, a] of [['lab', lab], ['obj', D.obj], ['obj0', D.obj0], ['only', D.only], ['why', D.why], ['mask', lk.mask], ['zone', D.zone]]) fs.writeFileSync(`${tag}-${nm}.u8`, Buffer.from(a));
  fs.writeFileSync(tag + '.json', JSON.stringify({ w, h, rect: lk.rect, hull: lk.hull, pose: t.poses[side][0], k: lk.k, tl: D.tl, tc: D.tc }));
});
