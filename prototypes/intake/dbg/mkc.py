s=open('colour.js').read()
a="  const ps = pieces(shrink(grow(obj, w, h, 2), w, h, 2), w, h).filter((p) => p.px.length >= 300).sort((a, b) => b.px.length - a.px.length);\n"
assert s.count(a)==1
s=s.replace(a, a+"  globalThis.DBG && (globalThis.DBG.look = { obj, Lq, Ls, qb, qs, q, k, mode, lk, tl, tc, nsq: sq.length, near: near.length, zone, ps: ps.map((p) => p.px.length), pcs: ps, dark, E, F, ek });\n")
b="  const pale = new Uint8Array(n);"
assert s.count(b)==1
s=s.replace(b,"  globalThis.DBG && (globalThis.DBG.last = { A, B, ka, kb, A0, B0, pick });\n"+b)
c="    obj[i] = l > tl || l < -1.05 || [0, 1, 2].some((c) => Math.abs(dev(i, c)) > tc[c] + slack) || (!z && g > 0.15) ? 1 : 0;"
assert s.count(c)==1
s=s.replace(c, c+"\n    (globalThis.__why ||= new Uint8Array(n))[i] = (l > tl ? 1 : 0) | (l < -1.05 ? 2 : 0) | ([0, 1, 2].some((c) => Math.abs(dev(i, c)) > tc[c] + slack) ? 4 : 0) | (!z && g > 0.15 ? 8 : 0); globalThis.__t = { tl, tc };")
d="    const rip = [...tiles.values()].filter((v) => v.length >= 40).map((v) => v.sort((a, b) => a - b)[Math.floor(0.9 * v.length)]);\n"
assert s.count(d)==1
s=s.replace(d,d+"    globalThis.__rip = rip;\n")
s+="export { lineUp, rulersIn, cameraOf, smoothLight, look, solveBook, sizesFrom, lightAt, floorAt, imageAt, nadirOf, patchesIn, meanOf, medianIn, unhaze, findBook, rectOf, topRect, topSides, sidesFor, sizeOf, hullOf };\n"
open('dbg/c.mjs','w').write(s)
