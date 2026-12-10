
// ---------- Sets of books ----------
// Several books arranged as in a product photograph (owner's references, 9 Dec 2026): standing with their fronts or
// their spines out, leaning on a neighbour, lying flat or stacked. Every one is a whole book: tap it and it comes out
// of the set to the front, where it can be turned, opened and read; put back, it returns to its place.
// A place: x, z (mm, the middle of the book's foot), y (what it stands on), ry (degrees round), and how it stands.
// pose: 'face' (front out), 'spine' (spine out), 'flat' (lying on its back cover); lean: degrees towards its left
// neighbour (spine out) as it rests on its bottom edge.
function row(ids, x0, front, o = {}) {
  let x = x0;
  return ids.map((id) => {
    const b = BOOKS.find((q) => q.id === id), lean = o.lean && id === ids[ids.length - 1] ? o.lean : 0;
    // A leaning book's foot stands off its neighbour by as much as its top leans over.
    if (lean) x += b.h * Math.sin(rad(lean)) + 1;
    const p = { id, pose: 'spine', x: x + b.d / 2, z: front - b.w / 2, ry: 0, lean };
    x += b.d + 0.8;
    return p;
  });
}
function pile(ids, x, z, ry) {
  let y = 0;
  return ids.map((id, i) => { const b = BOOKS.find((q) => q.id === id), p = { id, pose: 'flat', x: x + i * 3, z: z + i * 4, y, ry: ry + (i % 2 ? 4 : -3) }; y += b.d; return p; });
}
// Thin books laid flat: fanned out like cards round a point at their feet, each on the one before (step: degrees between);
// laid out apart on a grid; or scattered, overlapping, at angles.
function fan(ids, x, z, a0, step) {
  let y = 0;
  return ids.map((id, i) => {
    const b = BOOKS.find((q) => q.id === id), a = rad(a0 + i * step), r = b.h * 0.42;
    const p = { id, pose: 'flat', x: x - r * Math.sin(a), z: z - r * Math.cos(a), y, ry: a0 + i * step };
    y += b.d + 0.3;
    return p;
  });
}
function grid(ids, cols, x0, z0, gap, ry = 0) {
  const bs = ids.map((id) => BOOKS.find((q) => q.id === id)), cw = Math.max(...bs.map((b) => b.w)) + gap, ch = Math.max(...bs.map((b) => b.h)) + gap;
  return ids.map((id, i) => ({ id, pose: 'flat', x: x0 + (i % cols) * cw, z: z0 + Math.floor(i / cols) * ch, y: 0, ry }));
}
// Laid one on another where they overlap: each lies on the highest it covers.
function scatter(list) {
  const out = [];
  for (const [id, x, z, ry] of list) {
    const b = BOOKS.find((q) => q.id === id), r = Math.hypot(b.w, b.h) / 2;
    const y = out.reduce((m, o) => { const c = BOOKS.find((q) => q.id === o.id); return Math.hypot(o.x - x, o.z - z) < r + Math.hypot(c.w, c.h) / 2 - 40 ? Math.max(m, o.y + c.d + 0.3) : m; }, 0);
    out.push({ id, pose: 'flat', x, z, y, ry });
  }
  return out;
}
const SETS = [
  { id: 'mono', name: 'Black and white', note: 'A curated set', bg: 'white', view: [-22, 0], books: [
    ...row(['quiet', 'monsoon', 'dhaka', 'bloom', 'letters'], -70, -20, { lean: 14 }),
    { id: 'linen', pose: 'flat', x: 30, z: 130, y: 0, ry: -6 },
  ] },
  { id: 'cloth', name: 'Old cloth', note: 'A collection', bg: 'table', books: [
    ...row(['letters', 'atlas', 'monsoon', 'river'], -150, -30, { lean: 12 }),
    { id: 'maps', pose: 'flat', x: 90, z: 70, y: 0, ry: 8 },
  ] },
  { id: 'gift', name: 'Gift pack', note: 'Three to give', bg: 'cream', books: [
    ...pile(['atlas', 'monsoon', 'letters'], -60, -10, 4),
    { id: 'hours', pose: 'flat', x: 110, z: -20, y: 0, ry: -14 },
  ] },
  // Thin books, seen from above: fanned out, laid out apart, and scattered as if just put down.
  { id: 'fan', name: 'Fanned out', note: 'Thin books', bg: 'white', view: [-78, 0], books: fan(['walks', 'hours', 'khaam', 'chai'], 0, 120, -30, 20) },
  { id: 'flatlay', name: 'Flat lay', note: 'Laid out from above', bg: 'table', view: [-80, 0], books: grid(['chai', 'khaam', 'walks', 'hours'], 2, -80, -110, 30) },
  { id: 'scatter', name: 'Scattered', note: 'Put down at an angle', bg: 'white', view: [-52, 24], books: scatter([['river', -40, 0, 12], ['chai', 40, 40, -18], ['khaam', -70, 80, 26], ['walks', 60, 120, -8]]) },
];
// The chosen set, its books built closed, which one is out (-1: none) and the box round them all.
const SH = { set: null, recs: [], out: -1, box: null, key: '', from: null };
// Books too thin to stand lie flat, alone or in a set (owner's choice, 9 Dec 2026).
const thin = (b) => b.d < 12;
const liveShown = () => !SH.set || (SH.out >= 0 && cur.lift > 0.995);

// Where a book of the set stands, as one matrix: on its foot, turned, tipped back towards lying flat (tilt 0 to 90) and
// leaning sideways on its bottom edge. Built the same way as the book taken out, so one moves into the other unseen.
function placeM(b, p) {
  const W = b.w, H = b.h, D = b.d, k = p.tilt / 90, pz = -Math.sign(p.lean) * D / 2;
  let m = M4.mul(M4.move(p.x, p.y, p.z), M4.ry(rad(p.ry)));
  m = M4.mul(m, M4.mul(M4.move(0, (D / 2) * k, 0), M4.rx(-rad(p.tilt))));
  m = M4.mul(m, M4.mul(M4.move(0, 0, pz), M4.mul(M4.rx(-rad(p.lean)), M4.move(0, 0, -pz))));
  return M4.mul(m, M4.move(-W / 2, (-H / 2) * k, 0));
}
const placeOf = (s) => ({ x: s.x, y: s.y || 0, z: s.z, ry: s.ry + (s.pose === 'face' ? 0 : s.pose === 'flat' ? 0 : 90), tilt: s.pose === 'flat' ? 90 : 0, lean: s.lean || 0 });
// The spot in front of the set where a book taken out stands; a thin one lies there, its foot further forward.
const spot = (b = book) => [SH.box.x, SH.box.z + SH.box.d / 2 + 120 + (thin(b) ? b.h - 80 : 0)];

// Each book of the set, built closed as the book itself would be, with its covers painted a little less finely.
function closedBook(b) {
  const keep = [book, lay, faces, mesh, tex], c = { ...cur };
  book = b; lay = layout(); faces = makeFaces(); mesh = {}; tex = {};
  Object.assign(cur, { pose: 0, cover: 0, l0: 0, l1: 0, l2: 0 });
  buildMeshes(); geometry();
  for (const k of ['front', 'back', 'spine']) { paint(faceBy(k), scratch, 3); tex[k] = texture(scratch); }
  const r = { b, lay, faces, mesh, tex };
  [book, lay, faces, mesh, tex] = keep; Object.assign(cur, c);
  shapeKey = ''; BOUNCE.key = '';
  return r;
}
function withRec(r, fn) {
  const keep = [book, lay, faces, mesh, tex];
  [book, lay, faces, mesh, tex] = [r.b, r.lay, r.faces, r.mesh, r.tex];
  try { return fn(); } finally { [book, lay, faces, mesh, tex] = keep; }
}
// The light from round about on a still book, as the book's own first guess gives it before the pages are traced.
function guessLight(r) {
  const { S, G } = rig(), m = r.model;
  for (const ms of Object.values(r.mesh)) {
    const d = ms.data;
    for (let i = 0; i < d.length / VF; i++) {
      const o = i * VF, a = d[o + 3], bb = d[o + 4], c = d[o + 5], ny = m[1] * a + m[5] * bb + m[9] * c, nl = (m[0] * a + m[4] * bb + m[8] * c) * LIGHT[0] + ny * LIGHT[1] + (m[2] * a + m[6] * bb + m[10] * c) * LIGHT[2];
      for (const [s, at] of [[1, 8], [-1, 12]]) {
        const up = 0.5 + 0.5 * ny * s, face = 0.3 * clamp(0.5 + 0.5 * nl * s, 0, 1);
        for (let q = 0; q < 3; q++) d[o + at + q] = G[q] + (S[q] - G[q]) * up + S[q] * face;
        d[o + at + 3] = 1;
      }
    }
    send(ms);
  }
}
function shelfFree() {
  for (const r of SH.recs) { for (const m of Object.values(r.mesh)) freeMesh(m); for (const t of Object.values(r.tex)) gl.deleteTexture(t); }
  SH.recs = [];
}
function useSet(id) {
  if (gl) shelfFree();
  SH.set = SETS.find((s) => s.id === id) || null; SH.out = -1; SH.from = null;
  if (!SH.set) { Object.assign(tgt, { ox: 0, oz: 0, sf: 0, vy: 0, lift: 0 }); Object.assign(cur, tgt); SH.key = ''; if (gl) propShadows(); return; }
  SH.key = id;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, h = 0;
  for (const s of SH.set.books) {
    // A flat book turned on the table covers the turned rectangle's full width and depth.
    const b = BOOKS.find((q) => q.id === s.id), c = Math.abs(Math.cos(rad(s.ry || 0))), n = Math.abs(Math.sin(rad(s.ry || 0)));
    const sp = s.pose === 'face' ? [b.w, b.d] : s.pose === 'spine' ? [b.d, b.w] : [b.w * c + b.h * n, b.w * n + b.h * c];
    x0 = Math.min(x0, s.x - sp[0] / 2); x1 = Math.max(x1, s.x + sp[0] / 2); z0 = Math.min(z0, s.z - sp[1] / 2); z1 = Math.max(z1, s.z + sp[1] / 2);
    h = Math.max(h, s.pose === 'flat' ? (s.y || 0) + b.d : b.h);
  }
  SH.box = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h };
  aimKey(sceneOf(SH.set.bg)?.light || KEY0);
  if (gl) SH.recs = SH.set.books.map((s) => { const r = closedBook(BOOKS.find((q) => q.id === s.id)); r.slot = s; r.model = placeM(r.b, placeOf(s)); guessLight(r); return r; });
  const [rx, vy] = SH.set.view || [-8, 0];
  Object.assign(tgt, { ox: spot()[0], oz: spot()[1], sf: 1, vy, lift: 0, rx }); Object.assign(cur, tgt);
  setBg(SH.set.bg);
  if (gl) propShadows();
}
// A book on its way out (lift from 0 to 1) or back: from its place to the spot, turned and stood up as it goes.
function flying(r) {
  const a = placeOf(r.slot), [sx, sz] = spot(r.b), t = cur.lift, e = t * t * (3 - 2 * t), to = SH.from ?? VIEWS.front[1];
  let dry = ((((to - a.ry) % 360) + 540) % 360) - 180;
  const tilt = thin(r.b) ? 90 : 0;
  return placeM(r.b, { x: a.x + (sx - a.x) * e, y: a.y * (1 - e) + 40 * Math.sin(Math.PI * e), z: a.z + (sz - a.z) * e, ry: a.ry + dry * e, tilt: a.tilt + (tilt - a.tilt) * e, lean: a.lean * (1 - e) });
}
function shelfDraw(p) {
  SH.recs.forEach((r, i) => {
    if (i === SH.out && cur.lift > 0.995) return;
    gl.uniformMatrix4fv(U(p, 'uModel'), false, i === SH.out ? flying(r) : r.model);
    withRec(r, () => { for (const x of parts()) { material(p, x.f0, x.f1, x.o); drawMesh(x.m); } });
  });
}
function shelfPick(p) {
  SH.recs.forEach((r, i) => {
    if (i === SH.out) return;
    gl.uniformMatrix4fv(U(p, 'uModel'), false, r.model);
    withRec(r, () => { for (const x of parts()) { gl.uniform1i(U(p, 'uSide'), x.o.side ?? -1); gl.uniform1f(U(p, 'uId0'), 100 + i); gl.uniform1f(U(p, 'uId1'), 100 + i); drawMesh(x.m); } });
  });
}
// Where each book of the set meets what it stands on, for the shade round its foot.
function setFeet() {
  if (!SH.set) return [];
  return SH.recs.filter((r, i) => i !== SH.out && !(r.slot.y > 0)).map((r) => {
    const s = r.slot, b = r.b, a = rad(placeOf(s).ry), half = s.pose === 'flat' ? [b.w / 2, b.h / 2] : [b.w / 2, b.d / 2];
    return [[s.x, s.z, ...half], [Math.cos(a), -Math.sin(a)]];
  });
}
// The shadow picture of the props and the set's books, seen from the key light; made again when either changes.
function propShadows() {
  const sc = sceneOf(bg), kit = kitProps(), k = [bg, SH.key, SH.out, kit?.k].join();
  room.psh.on = bg === 'cream' || !!sc || !!SH.set || !!kit;
  if (k === room.psh.key) return;
  room.psh.key = k;
  gl.bindFramebuffer(gl.FRAMEBUFFER, room.psh.fb);
  gl.viewport(0, 0, SM, SM); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
  gl.useProgram(P.depth); gl.uniformMatrix4fv(U(P.depth, 'uVP'), false, room.psh.vp); gl.uniformMatrix4fv(U(P.depth, 'uModel'), false, M4.id);
  gl.uniform1i(U(P.depth, 'uCut'), 1);
  if (bg === 'cream' || sc) for (const m of sc ? sceneProps(bg).props : room.props) drawProp(m);
  for (const p of kit ? kit.parts : []) { gl.uniformMatrix4fv(U(P.depth, 'uModel'), false, M4.move(p.x, 0, 0)); drawProp(p.m); }
  gl.uniformMatrix4fv(U(P.depth, 'uModel'), false, M4.id); gl.uniform1i(U(P.depth, 'uCut'), 0);
  SH.recs.forEach((r, i) => {
    if (i === SH.out) return;
    gl.uniformMatrix4fv(U(P.depth, 'uModel'), false, r.model);
    withRec(r, () => { for (const x of parts()) drawMesh(x.m); });
  });
  gl.disable(gl.POLYGON_OFFSET_FILL);
  // The glass's coloured light: white where there is none, each wall multiplying it, its nearest distance kept.
  gl.bindFramebuffer(gl.FRAMEBUFFER, room.psh.cfb); gl.viewport(0, 0, SM / 4, SM / 4); gl.disable(gl.DEPTH_TEST);
  gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, gl.MIN); gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ONE, gl.ONE);
  gl.useProgram(P.tint); gl.uniformMatrix4fv(U(P.tint, 'uVP'), false, room.psh.vp); gl.uniform3fv(U(P.tint, 'uL'), LIGHT);
  gl.uniformMatrix4fv(U(P.tint, 'uModel'), false, M4.id);
  if (bg === 'cream' || sc) for (const m of sc ? sceneProps(bg).props : room.props) if (m.glass) drawMesh(m);
  for (const p of kit ? kit.parts : []) if (p.m.glass) { gl.uniformMatrix4fv(U(P.tint, 'uModel'), false, M4.move(p.x, 0, 0)); drawMesh(p.m); }
  gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
}
