s=open('colour.js').read()
a="  const ps = pieces(shrink(grow(obj, w, h, 2), w, h, 2), w, h).filter((p) => p.px.length >= 300).sort((a, b) => b.px.length - a.px.length);\n"
assert s.count(a)==1
s=s.replace(a, a+"  globalThis.DBG && (globalThis.DBG.look = { obj, Lq, Ls, qb, qs, q, k, mode, lk, tl, tc, nsq: sq.length, near: near.length, zone, ps: ps.map((p) => p.px.length), pcs: ps, dark, E, F, ek });\n")
b="  const pale = new Uint8Array(n);"
assert s.count(b)==1
s=s.replace(b,"  globalThis.DBG && (globalThis.DBG.last = { A, B, ka, kb, A0, B0, pick });\n"+b)
s+="export { lineUp, rulersIn, cameraOf, smoothLight, look, solveBook, sizesFrom, lightAt, floorAt, imageAt, nadirOf, patchesIn, meanOf, medianIn, unhaze, findBook };\n"
open('dbg/c.mjs','w').write(s)
