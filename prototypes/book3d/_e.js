// ---------- Photo-studio scenes ----------
// Scenes set up as in the owner's reference photos (9 Dec 2026), each with a wall or backdrop close behind, its own props
// and its own light. soft: how soft shadows are (1 the large soft window of the other scenes, less is harder, as low
// sun); deep: how dark they are (0 filled by the room, 1 deep); ratio: key to fill; cookie: a cut-out in front of the
// key whose shadow shapes the light, as in a photo studio (owner's idea, 9 Dec 2026), and sun: the point the middle of
// its shadow falls on.
// Each scene keeps to one or two small, plain props standing back from the book, every one at its real size as the
// books are (owner's choice, 10 Dec 2026).
// White desk: a white desk against a white wall in low sun through a window, the window's bars sharp across desk and
// wall; a small carved wooden elephant.
const SCENES = {
  white: { id: 4, wallZ: -245, table: [0.86, 0.86, 0.85], wall: [0.88, 0.88, 0.86], soft: 0.45, deep: 0.8, ratio: 3,
    cookie: 'window', sun: [0, 0, 20], light: norm([-0.9, 0.36, 0.12]),
    scan: [{ m: 'carved_wooden_elephant', at: [-190, 0, -150], ry: 25 }] },
  // Curtain: a deep wine-red pleated curtain (owner's choice, 9 Dec 2026) hung close behind a pale grey desk, lit as
  // the cream photo is. The curtain keeps its own depth of colour rather than being brought to the cream wall's
  // brightness. One small brass vase stands back near it, out beyond the book's own small prop.
  curtain: { id: 5, wallZ: -235, table: [0.64, 0.63, 0.61], wall: [0.227, 0.03, 0.035], ownWall: true, soft: 1, deep: 0.6,
    scan: [{ m: 'brass_vase_04', at: [-160, 0, -175], ry: 30 }] },
  // Grey desk: a matt grey desk against a pale wall, morning sun from the left through palm fronds, as in the owner's
  // sunlit photos: a small brass vase.
  grey: { id: 6, wallZ: -300, table: [0.52, 0.53, 0.54], wall: [0.85, 0.83, 0.79], soft: 0.55, deep: 0.75, ratio: 3,
    cookie: 'palm', sun: [-60, 0, -120], light: norm([-0.75, 0.4, 0.5]),
    scan: [{ m: 'brass_vase_04', at: [-200, 0, -200], ry: 30 }] },
};
const sceneOf = (k) => SCENES[k] || null;
const scenePlace = (at) => [dot(at, WT), dot(at, WB)];
// The cookies, painted white where light passes; each with how wide its shadow falls (mm) and how blurred it is. As a
// ray tracer finds it, a shadow's edge widens with the distance from what casts it: about 1 mm for every 10 cm under the
// bare sun, more through glass and haze. Window bars a metre or two off: edges about 2 cm wide; blinds, nearer: 1 cm;
// leaves and fronds outside, further: 5 to 8 cm (blur is in steps of doubling, from 1.5 mm). All shown 1024 square, the light's middle in the middle.
const COOKIES = {
  // Four-pane sash window: two panes across, three up, sharp bars.
  window: { size: 1500, blur: 5.25, paint(x, n) {
    const k = n / 900, pane = 170 * k, bar = 16 * k, x0 = n / 2 - pane, y0 = n / 2 - 1.5 * pane;
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.fillStyle = '#fff';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) x.fillRect(x0 + i * pane + bar / 2, y0 + j * pane + bar / 2, pane - bar, pane - bar);
  } },
  // A tall arched window with a round top and slim glazing bars.
  arch: { size: 1000, blur: 5.25, paint(x, n) {
    const w = n * 0.34, h = n * 0.62, x0 = n / 2 - w / 2, y0 = n / 2 - h / 2 + w / 4, bar = n * 0.012;
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.fillStyle = '#fff';
    x.beginPath(); x.moveTo(x0, y0 + h); x.lineTo(x0, y0); x.arc(n / 2, y0, w / 2, Math.PI, 0); x.lineTo(x0 + w, y0 + h); x.closePath(); x.fill();
    x.fillStyle = '#000'; x.fillRect(n / 2 - bar / 2, y0 - w / 2, bar, h + w / 2);
    for (let j = 1; j < 4; j++) x.fillRect(x0, y0 + (h * j) / 4, w, bar);
    x.lineWidth = bar; x.strokeStyle = '#000'; x.beginPath(); x.arc(n / 2, y0, w * 0.25, Math.PI, 0); x.stroke();
  } },
  // Venetian blinds half open: thin bright stripes between the slats.
  blinds: { size: 900, blur: 4.25, paint(x, n) {
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.fillStyle = '#fff';
    const x0 = n * 0.22, w = n * 0.56, y0 = n * 0.16, h = n * 0.68, slat = n * 0.034;
    for (let y = y0; y < y0 + h; y += slat) x.fillRect(x0, y, w, slat * 0.42);
  } },
  // Foliage out of focus, as from a tree outside the window: broad soft bands of shade with leaf-shaped edges and
  // bright gaps, falling on the slant (the owner's photos).
  leaves: { size: 1200, blur: 6.75, paint(x, n) {
    const rnd = seeded(31);
    x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.fillStyle = '#000';
    for (let i = 0; i < 260; i++) {
      const t = rnd(), band = Math.floor(rnd() * 3), cx = t * n * 1.3 - n * 0.15, cy = n * (0.15 + band * 0.33) - t * n * 0.35 + (rnd() - 0.5) * n * 0.16;
      const L = n * (0.03 + rnd() * 0.05), a = rnd() * 6.28;
      x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -L * 0.45, L, 0); x.quadraticCurveTo(0, L * 0.45, -L, 0); x.fill(); x.restore();
    }
  } },
  // Palm fronds: long ribs with narrow leaflets, from a palm standing near the window.
  palm: { size: 1100, blur: 5.85, paint(x, n) {
    const rnd = seeded(12);
    x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.fillStyle = x.strokeStyle = '#000'; x.lineCap = 'round';
    for (let f = 0; f < 5; f++) {
      const a = -2.4 + f * 0.32 + rnd() * 0.1, sx = n * 0.98, sy = n * 0.96, L = n * (0.5 + rnd() * 0.25), bend = 0.35;
      const pt = (t) => [sx + Math.cos(a + bend * t) * L * t, sy + Math.sin(a + bend * t) * L * t];
      x.lineWidth = n * 0.006; x.beginPath(); for (let t = 0; t <= 1; t += 0.05) { const [px, py] = pt(t); x[t ? 'lineTo' : 'moveTo'](px, py); } x.stroke();
      for (let t = 0.12; t < 1; t += 0.035) for (const s of [-1, 1]) {
        const [px, py] = pt(t), d = a + bend * t + s * (0.9 + 0.2 * rnd()), l = n * 0.11 * (1 - t * 0.55);
        x.save(); x.translate(px, py); x.rotate(d); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -l * 0.06, l, 0); x.quadraticCurveTo(l * 0.5, l * 0.06, 0, 0); x.fill(); x.restore();
      }
    }
  } },
  // A branchaloris: a leafy branch held in the light.
  branch: { size: 1000, blur: 5.45, paint(x, n) {
    const rnd = seeded(77);
    x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.fillStyle = x.strokeStyle = '#000'; x.lineCap = 'round';
    const twig = (px, py, a, len, w, depth) => {
      const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len, mx = (px + ex) / 2 + Math.sin(a) * len * 0.12, my = (py + ey) / 2 - Math.cos(a) * len * 0.12;
      x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(mx, my, ex, ey); x.stroke();
      for (let t = 0.2; t < 1; t += 0.11 + rnd() * 0.08) {
        const lx = px + (ex - px) * t, ly = py + (ey - py) * t, side = rnd() < 0.5 ? -1 : 1, la = a + side * (0.6 + rnd() * 0.6), L = n * (0.035 + rnd() * 0.03);
        x.save(); x.translate(lx, ly); x.rotate(la); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0); x.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0); x.fill(); x.restore();
      }
      if (depth > 0) for (let b = 0; b < 2; b++) twig(px + (ex - px) * (0.35 + 0.3 * b), py + (ey - py) * (0.35 + 0.3 * b), a + (b ? 0.5 : -0.55) + (rnd() - 0.5) * 0.3, len * 0.55, w * 0.6, depth - 1);
    };
    twig(n * 1.02, n * 0.05, 2.45, n * 0.75, n * 0.012, 2);
    twig(n * 1.02, n * 0.4, 2.9, n * 0.55, n * 0.009, 2);
  } },
  // A cucoloris: a board cut with soft-edged holes, for dappled light.
  dapple: { size: 1000, blur: 6.05, paint(x, n) {
    const rnd = seeded(5);
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) {
      const cx = rnd() * n, cy = rnd() * n, r = n * (0.02 + rnd() * 0.05);
      x.beginPath();
      for (let a = 0; a <= 6.3; a += 0.5) { const rr = r * (0.6 + 0.5 * rnd()); x[a ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7); }
      x.fill();
    }
  } },
  // A lace curtain over the window: a net of small flowers and open mesh.
  lace: { size: 900, blur: 3.85, paint(x, n) {
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
    const x0 = n * 0.2, w = n * 0.6, y0 = n * 0.12, h = n * 0.76, c = n * 0.06;
    x.fillStyle = '#9a9a9a'; x.fillRect(x0, y0, w, h);
    x.fillStyle = '#fff';
    for (let y = y0 + c / 2; y < y0 + h; y += c) for (let xx = x0 + c / 2; xx < x0 + w; xx += c) {
      const big = ((xx - x0) / c + (y - y0) / c) % 4 < 1;
      for (let p = 0; p < 6; p++) { const a = (p / 6) * 6.28; x.beginPath(); x.arc(xx + Math.cos(a) * c * 0.22, y + Math.sin(a) * c * 0.22, c * (big ? 0.12 : 0.07), 0, 7); x.fill(); }
    }
  } },
};
const cookieTex = {};
function cookie(kind) {
  if (cookieTex[kind]) return cookieTex[kind];
  const c = document.createElement('canvas'), n = (c.width = c.height = 1024), x = c.getContext('2d');
  COOKIES[kind].paint(x, n);
  return (cookieTex[kind] = texture(c, false));
}

// ---------- Poly Haven models ----------
// Every prop is a model from Poly Haven (polyhaven.com, CC0, free for any use; owner's choice, 10 Dec 2026), one file each
// in props/ (made by mkprops.py from its 1k glTF, as base64 text, which the page's host serves), fetched the first time a scene shows it, and drawn with its own
// pictures as its file intends (kind 8): its colour, normal map, roughness and metal, how much it mirrors, its leaves
// cut out. A model's parts are in millimetres; each prop takes the parts named (all if none), turned rx degrees about x
// and then ry about y round their middle, at the model's own real size, and stood with its lowest point at `at`
// (on a wall, back: its back against the wall at at's depth). art: where its picture goes in the cream print.
const MODELS = {};
function readModel(name) {
  return MODELS[name] || (MODELS[name] = fetch(`props/${name}.txt`).then((r) => {
    if (!r.ok) throw new Error(`props/${name}.txt: ${r.status}`);
    return r.text();
  }).then((t) => {
    const bin = atob(t), buf = new ArrayBuffer(bin.length), u = new Uint8Array(buf);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), b0 = 4 + hl;
    const parts = head.parts.map((p) => {
      const q = new Uint16Array(buf, b0 + p.p, p.nv * 3), n = new Int8Array(buf, b0 + p.n, p.nv * 4), t = new Uint16Array(buf, b0 + p.t, p.nv * 2);
      const P = new Float32Array(p.nv * 3), N = new Float32Array(p.nv * 3), T = new Float32Array(p.nv * 2);
      for (let k = 0; k < p.nv; k++) {
        for (let a = 0; a < 3; a++) { P[k * 3 + a] = p.lo[a] + ((p.hi[a] - p.lo[a]) * q[k * 3 + a]) / 65535; N[k * 3 + a] = n[k * 4 + a] / 127; }
        for (let a = 0; a < 2; a++) T[k * 2 + a] = p.uvlo[a] + ((p.uvhi[a] - p.uvlo[a]) * t[k * 2 + a]) / 65535;
      }
      return { name: p.name, mat: p.mat, P, N, T, I: Array.from(p.i32 ? new Uint32Array(buf, b0 + p.i, p.ni) : new Uint16Array(buf, b0 + p.i, p.ni)) };
    });
    return { parts, mats: head.mats.map((m) => ({ ...m, jpg: (r) => new Blob([new Uint8Array(buf, b0 + r[0], r[1])], { type: 'image/jpeg' }) })) };
  }));
}
// A material's two layers, 512 square: its colour with the leaf cut-out as alpha, then its normal map across and along,
// its roughness and its metal. Read as stored, with no change of colour space.
const TEXS = 512;
function matLayers(m) {
  const px = (r) => createImageBitmap(m.jpg(r), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then((im) => {
    const c = document.createElement('canvas'); c.width = c.height = TEXS;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, TEXS, TEXS); im.close();
    return x.getImageData(0, 0, TEXS, TEXS).data;
  });
  return Promise.all([px(m.c), px(m.n), m.x ? px(m.x) : null]).then(([c, n, x]) => {
    for (let k = 3; k < c.length; k += 4) { c[k] = m.mask ? x[k - 3] : 255; n[k] = m.mask ? 0 : x ? x[k - 3] : Math.round(m.metal * 255); }
    return [c, n];
  });
}
function propTex(layers) {
  const d = new Uint8Array(TEXS * TEXS * 4 * layers.length), t = gl.createTexture();
  layers.forEach((l, i) => d.set(l, i * TEXS * TEXS * 4));
  gl.activeTexture(gl.TEXTURE18); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); arrayLook();
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, TEXS, TEXS, layers.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.activeTexture(gl.TEXTURE0);
  return t;
}
// Clear glass (a frame's glass), a faint green through its thickness, as ordinary soda glass is.
const CLEAR = finish([0.94, 0.97, 0.95], { sp: 1, ro: 0.02, k: 6 });
// One prop's meshes (one per part) and the patch it stands on [x, z, half width, half depth], when it stands on the table.
function placeModel(md, it, layerOf) {
  const parts = md.parts.filter((p) => md.mats[p.mat].kind !== 'skip' && (!it.parts || it.parts.some((n) => p.name.endsWith(n))));
  const rx = rad(it.rx || 0), ry = rad(it.ry || 0), cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
  const turn = (x, y, z) => { const y1 = y * cx - z * sx, z1 = y * sx + z * cx; return [x * cy + z1 * sy, y1, -x * sy + z1 * cy]; };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) for (let k = 0; k < p.P.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.P[k + a]); hi[a] = Math.max(hi[a], p.P[k + a]); }
  const mid = lo.map((v, a) => (v + hi[a]) / 2), ends = [Infinity, -Infinity], back = [Infinity];
  const at = (p, k) => turn(p.P[k] - mid[0], p.P[k + 1] - mid[1], p.P[k + 2] - mid[2]);
  for (const p of parts) for (let k = 0; k < p.P.length; k += 3) { const q = at(p, k); ends[0] = Math.min(ends[0], q[1]); back[0] = Math.min(back[0], q[2]); }
  const off = [it.at[0], it.at[1] - ends[0], it.back ? it.at[2] - back[0] : it.at[2]], fl = [Infinity, Infinity, -Infinity, -Infinity];
  const gs = parts.map((p) => {
    const m = md.mats[p.mat], g = { v: [], i: p.I }, ul = [Infinity, Infinity], uh = [-Infinity, -Infinity];
    if (m.kind === 'art') for (let k = 0; k < p.T.length; k += 2) for (let a = 0; a < 2; a++) { ul[a] = Math.min(ul[a], p.T[k + a]); uh[a] = Math.max(uh[a], p.T[k + a]); }
    const fm = m.kind === 'tex' ? { c: [layerOf(m), m.f0, m.mask || 0], ao: 1, sp: 1, ro: m.two, k: 8, tr: 0 } : m.kind === 'glass' ? CLEAR : finish([1, 1, 1], { ro: 0.75, k: 2 });
    for (let k = 0, j = 0; k < p.P.length; k += 3, j += 2) {
      const q = at(p, k), pos = [q[0] + off[0], q[1] + off[1], q[2] + off[2]], nn = norm(turn(p.N[k], p.N[k + 1], p.N[k + 2]));
      let u = p.T[j], v = p.T[j + 1];
      if (m.kind === 'art') { const r = it.art; u = r[0] + ((u - ul[0]) / (uh[0] - ul[0])) * (r[2] - r[0]); v = r[1] + ((v - ul[1]) / (uh[1] - ul[1])) * (r[3] - r[1]); }
      vtx(g, pos, nn, u, v, fm);
      if (pos[1] < it.at[1] + 3) { fl[0] = Math.min(fl[0], pos[0]); fl[1] = Math.min(fl[1], pos[2]); fl[2] = Math.max(fl[2], pos[0]); fl[3] = Math.max(fl[3], pos[2]); }
    }
    return g;
  });
  return { gs, foot: it.at[1] === 0 && fl[0] < Infinity ? [(fl[0] + fl[2]) / 2, (fl[1] + fl[3]) / 2, (fl[2] - fl[0]) / 2, (fl[3] - fl[1]) / 2] : null };
}
// A set of props: the hand-made cloth that falls and settles (made), and the models in list, shaded in their tight places
// together, all the models' pictures in one texture array. Resolves to { props, feet }.
function scanSet(list, made = []) {
  return Promise.all(list.map((it) => readModel(it.m))).then((mds) => {
    const used = [], layerOf = (m) => { if (!used.includes(m)) used.push(m); return used.indexOf(m); };
    const placed = list.map((it, k) => placeModel(mds[k], it, layerOf)), gs = [...made, ...placed.flatMap((r) => r.gs)];
    shadeCorners(gs);
    return Promise.all(used.map(matLayers)).then((ls) => {
      if (gl.isContextLost()) return null;
      const tex = ls.length ? propTex(ls.flat()) : null;
      return { props: gs.map((g) => Object.assign(propMesh(g), { tex })), feet: placed.map((r) => r.foot).filter(Boolean) };
    });
  });
}
// A prop's mesh, marked when any of it is glass, which is drawn over everything else.
const propMesh = (g) => { const m = makeMesh(g.v.length / VF, g.i); m.data.set(g.v); send(m); m.glass = g.v.some((x, i) => i % VF === 14 && x === 6); return m; };
// When a set's models have come: the props' shadows and the picture are made again.
function propsCame() { room.psh.key = null; lens.n = 0; redraw(); }
// The scenes' props, made when the scene is first shown; until its models have come, none.
const sceneRoom = {};
function sceneProps(k) {
  if (sceneRoom[k]) return sceneRoom[k];
  const rec = (sceneRoom[k] = { props: [], feet: [] });
  scanSet(SCENES[k].scan).then((r) => { if (r) { Object.assign(rec, r); propsCame(); } });
  return rec;
}
// Each subject's one small prop, standing beside the book on its right, close while it is shut; as it opens it slides
// out of the way of the pages, as a photographer moves it for the next shot (owner's choice, 9 Dec 2026; one small
// plain prop, 10 Dec 2026). Each is set round x = 0; w: how far it reaches either side of that.
const KITS = {
  novel: { w: 56, scan: [{ m: 'office_notepads', parts: ['note_stack'], at: [0, 0, 50], ry: 94 }] },
  poetry: { w: 16, scan: [{ m: 'stationery_supplies', parts: ['pen_fancy'], at: [0, 0, 40], ry: 78 }] },
  travel: { w: 66, scan: [{ m: 'magnifying_glass_01', rx: -90, at: [0, 0, 30] }] },
  botany: { w: 92, scan: [{ m: 'potted_plant_04', at: [0, 0, 0] }] },
  history: { w: 41, scan: [{ m: 'brass_vase_04', at: [0, 0, -10] }] },
  home: { w: 75, scan: [{ m: 'croissant', at: [0, 0, 40], ry: 80 }] },
};
// The scenes that show a book's kit: plain tables and backdrops. The cream shelf and the photo-studio desks keep their own props.
const KIT_SCENES = ['table', 'studio', 'mat', 'curtain'];
const kitRoom = {};
function kitProps() {
  if (!KIT_SCENES.includes(bg) || SH.set) return null;
  const sub = book.subject || 'novel', kit = KITS[sub];
  if (!kitRoom[sub]) {
    kitRoom[sub] = 'coming';
    scanSet(kit.scan).then((r) => { if (r) { kitRoom[sub] = r; propsCame(); } });
  }
  if (kitRoom[sub] === 'coming') return null;
  // Shut, it stands 12 mm from the book's side; open, 12 mm past its open pages.
  const x = Math.round((book.w / 2) * (1 + cur.cover / 180) + 12 + kit.w), r = kitRoom[sub];
  return { parts: r.props.map((m) => ({ m, x })), feet: r.feet.map((f) => [f[0] + x, f[1], f[2], f[3]]), k: sub + x };
}

// The scene's light for the shaders.
// The shadow picked in the tools ('' none), or the scene's own; null until one is picked.
let shade = null;
const shadeNow = () => shade ?? (sceneOf(bg)?.cookie || '');
// Sunlight through a cookie is warm, and the shade round it a little cool, as on a sunny morning.
const SUN = [1, 0.9, 0.76], SHADE = [0.94, 0.98, 1.06];
let SUNK = [1.9, 0.3];
function sceneUniforms(p) {
  const s = sceneOf(bg), k = shadeNow(), c = COOKIES[k];
  gl.uniform1f(U(p, 'uSoft'), s ? s.soft : c ? 0.45 : 1); gl.uniform1f(U(p, 'uDeep'), s ? s.deep : c ? 0.5 : 0); gl.uniform1i(U(p, 'uGobo'), c ? 1 : 0);
  gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, c ? cookie(k) : room.art); gl.uniform1i(U(p, 'uCookie'), 10);
  gl.uniform2fv(U(p, 'uSun'), c ? SUNK : [1, 1]);
  gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, room.psh.ctex); gl.uniform1i(U(p, 'uPropCol'), 13);
  if (!c) return;
  gl.uniform4fv(U(p, 'uWin'), [...scenePlace(s?.sun || [0, 0, 20]), c.size, c.blur]);
  const r = rig();
  gl.uniform3fv(U(p, 'uKey'), r.K.map((v, i) => v * SUN[i])); gl.uniform3fv(U(p, 'uAmbS'), r.S.map((v, i) => v * SHADE[i])); gl.uniform3fv(U(p, 'uAmbG'), r.G.map((v, i) => v * SHADE[i]));
}
