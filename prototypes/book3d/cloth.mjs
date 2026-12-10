// Settles the cream shelf's cloth ahead of time (owner's choice, 10 Dec 2026), so the page only draws it: runs the
// fall in _cloth.js with the page's own measures and helpers, taken whole from its source, and writes _k.js.
// Usage: node cloth.mjs (then ./build.sh).
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const dir = new URL('.', import.meta.url).pathname, read = (f) => readFileSync(dir + f, 'utf8');
// A top-level definition (`const NAME` or `function NAME`) from the page's source, to where its brackets close.
function take(src, name) {
  const lines = src.split('\n'), i = lines.findIndex((l) => new RegExp(`^(const|function) ${name}\\b`).test(l));
  if (i < 0) throw new Error(`${name} is not in the page's source`);
  let depth = 0;
  for (let j = i; j < lines.length; j++) {
    for (const ch of lines[j]) depth += '{(['.includes(ch) ? 1 : '})]'.includes(ch) ? -1 : 0;
    if (depth === 0) return lines.slice(i, j + 1).join('\n');
  }
  throw new Error(`${name} never closes`);
}
const b = read('_b.js'), c = read('_c.js');
const code = [...['clamp', 'sub', 'dot', 'cross', 'norm'].map((n) => take(b, n)), ...['EDGE', 'smoothstep', 'WALL_Z', 'VC', 'RUNNER', 'seeded'].map((n) => take(c, n)), read('_cloth.js'), 'cloth();'].join('\n');
const k = vm.runInNewContext(code), mm = (a) => a.map((v) => Math.round(v * 10) / 10).join(',');
writeFileSync(dir + '_k.js', `// The cream shelf's cloth as it settled, worked out ahead of time by cloth.mjs (do not edit): each cloth's points in
// millimetres, x y z in turn, row by row, and the throw's tassels one after another.
const CLOTH = { run: [${mm(k.run)}], thr: [${mm(k.thr)}], tas: [${mm(k.tas)}] };
`);
console.log('cloth settled:', k.run.length / 3, k.thr.length / 3, k.tas.length / 3, 'points');
