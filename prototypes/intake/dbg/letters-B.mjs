// letters-B.mjs: sim.mjs as it is, stopped after the book 'letters', with that book's photos of every try kept in
// dbg/out/letters-run.bin (and what was learnt in dbg/out/letters-learned.bin). node letters-B.mjs 1 1 quick
// node sim.mjs [phones = 3] [seed = 1] [quick] [books: the lens distance learnt from the books, not from measured set-up heights]: the intake (colour.js) tried on made-up phone photos, in made-up light
// boxes, of the shop's made-up books, against the books' true colours (their flat scans in ../stills/in/<id>/) and true
// sizes.
//
// Each photo is made the way light and a phone make it. The box: a grey board with a faint grain and two white plastic
// rulers taped to it at 90° (marked every millimetre, longer marks at 5 and 10, numbers by the centimetres), placed
// near the top left of the view; on each side a white patch (PTFE, matte, very nearly neutral) and a light trap (a hole
// over a cup lined with black felt, which sends back almost nothing), one pair beyond the rulers' corner and one in
// the opposite corner of the view; two tungsten bulbs behind diffusers, one each side, 30° to 50° from straight up and
// not quite matched; mains voltage that wanders (a bulb's light follows the voltage to the power 3.4, its colour
// temperature to the power 0.42); a little light off the black inside; a little of the room's light leaking in; the
// phone on the top, not quite level and not quite square to the box. Set-up: the empty box, then the board raised on
// blocks to about 40, 100, 160 and 220 mm, shifted and turned a little each time. The book: put down anywhere it fits
// in view, turned up to 25° from upright, its cover a little curled, its shadows on the board; then stood on its
// fore-edge, spine up, leaning up to 1°; its coat shining in the bulbs' light (glossy, matte, soft-touch, cloth or
// uncoated). The phone: its lens's darker corners, its haze (a share of the picture's light spread over the whole
// picture, a little uneven), its locked white balance, its own colours, its tone curve, its noise, 8-bit pictures. Each phone first learns from the set-up and 8 books; then every book is taken (back, front, spine)
// and its colours compared with the truth in CIEDE2000 on a grid of patches, and its sizes with the true ones.
import fs from 'node:fs';
import { readPNG, writePNG } from '../png.mjs';
import v8 from 'node:v8';
import * as C from '../colour.js';

const IN = new URL('../../stills/in/', import.meta.url).pathname, OUT = new URL('./out/', import.meta.url).pathname;
const PHONES = +(process.argv[2] || 3), SEED = +(process.argv[3] || 1), QUICK = process.argv.includes('quick');

// ---- Random numbers that come out the same every run. ----
function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.n = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  r.in = (a, b) => a + (b - a) * r();
  return r;
}

// ---- The books as they truly are (linear light, 0..1). ----
const LIN = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function load(file, W = 300) {
  const { w, h, px } = readPNG(file), k = Math.max(1, Math.floor(w / W)), ow = Math.floor(w / k), oh = Math.floor(h / k), p = C.picture(ow, oh);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += LIN[px[((y * k + j) * w + x * k + i) * 3 + c]];
    p.d[(y * ow + x) * 3 + c] = s / (k * k);
  }
  return p;
}
const mean = (p) => { const s = [0, 0, 0]; for (let i = 0; i < p.d.length; i += 3) for (let c = 0; c < 3; c++) s[c] += p.d[i + c]; return s.map((v) => v / (p.d.length / 3)); };
let books = fs.readdirSync(IN).filter((id) => id !== 'chart' && fs.existsSync(`${IN}${id}/back.png`)).sort().map((id) => {
  const B = JSON.parse(fs.readFileSync(`${IN}${id}/book.json`, 'utf8')), spine = load(`${IN}${id}/spine.png`, 60);
  return { id, W: B.w, H: B.h, D: B.d, finish: B.finish, front: load(`${IN}${id}/front.png`), back: load(`${IN}${id}/back.png`), spine, spineMean: mean(spine) };
});
if (QUICK) books = books.filter((b) => ['delta', 'letters', 'cat-stars', 'tea-stall', 'night-train', 'collected', 'paper-boat', 'lighthouse', 'monsoon-ledger', 'rooftop'].includes(b.id));
// How each finish shines: the roughness of its surface (GGX alpha) and how much it reflects head on.
const FINISH = { gloss: [0.07, 0.04], matte: [0.32, 0.04], soft: [0.5, 0.035], cloth: [0.6, 0.03], uncoated: [0.7, 0.025] };

// ---- A phone. ----
function makePhone(r) {
  const n = (v) => { const m = (v[0] + v[1] + v[2]) / 3; return v.map((x) => x / m); };
  return {
    w: 600, h: 800, f: r.in(560, 680), sens: n([1, r.in(0.9, 1.1), r.in(0.75, 0.95)]), wb: n([r.in(0.8, 1.1), 1, r.in(1.8, 2.6)]), vig: r.in(0.15, 0.35),
    gamma: r.in(1.8, 2.4), s: r.in(0, 1), k: 0.0005, read: 0.002, haze: r.in(0.004, 0.02), hazeTilt: [r.in(-0.3, 0.3), r.in(-0.3, 0.3)],
  };
}
// The phone's tone curve: a power curve, mixed with an S-curve for some phones.
const curve = (ph, x) => { const t = Math.max(Math.min(x, 1), 0) ** (1 / ph.gamma); return (1 - ph.s) * t + ph.s * (t - (0.15 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI)); };
function uncurve(ph, y) { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (curve(ph, m) < y) lo = m; else hi = m; } return (lo + hi) / 2; }

function kelvin(K) {
  // Tanner Helland's fit of a black body's colour, then made linear.
  const t = K / 100, cl = (v) => Math.min(Math.max(v, 0), 255) / 255;
  const R = t <= 66 ? 1 : cl(329.698727446 * (t - 60) ** -0.1332047592), G = cl(t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492);
  const B = t >= 66 ? 1 : t <= 19 ? 0 : cl(138.5177312231 * Math.log(t - 10) - 305.0447927307);
  return [R, G, B].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}

// ---- Vectors. ----
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const turn = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
const unit = (v) => { const m = (v[0] + v[1] + v[2]) / 3; return v.map((x) => x / m); };

// ---- A light box (mm; the board's middle under the lens is 0, 0, 0; y towards the books' heads). ----
// The rulers: A along the top, B down the left, their marked edges facing the middle; B's end a little short of A.
// Beyond their corner, 15 mm clear of both: a white patch (50 × 30 mm, 1.5 mm thick) and, beyond it, a light trap
// (30 mm across); the same again in the opposite corner of the view. They ride up with the rulers.
const WHITE = 0.96;
function makeRulers(r) {
  const white = [WHITE * (1 + r.in(-0.005, 0.005)), WHITE, WHITE * (1 + r.in(-0.005, 0.005))], phi = (r.in(-8, 8) * Math.PI) / 180, ux = turn([1, 0, 0], phi), uy = turn([0, 1, 0], phi), c = [r.in(-75, -65), r.in(85, 100), 0], t = r.in(1.5, 2.5);
  return [
    { o: add(c, mul(ux, -30)), u: ux, m: uy, len: 310, wid: 30, t },
    { o: add(c, mul(uy, -r.in(0, 15))), u: mul(uy, -1), m: mul(ux, -1), len: 310, wid: 30, t },
    { o: add(c, add(mul(ux, -95), mul(uy, 45))), u: ux, m: uy, len: 50, wid: 30, t: 1.5, white },
    { o: add(c, add(mul(ux, -70), mul(uy, 100))), u: ux, m: uy, trap: 15 },
    { o: [r.in(115, 120), r.in(-215, -205), 0], u: [1, 0, 0], m: [0, 1, 0], len: 50, wid: 30, t: 1.5, white },
    { o: [r.in(78, 85), r.in(-200, -190), 0], u: [1, 0, 0], m: [0, 1, 0], trap: 15 },
  ];
}
function makeBox(r) {
  const bulb = (side) => { const a = (r.in(30, 50) * Math.PI) / 180, d = r.in(380, 460); return { pos: [side * d * Math.sin(a) + r.in(-15, 15), r.in(-30, 30), d * Math.cos(a)], power: 1.6e5 * r.in(0.95, 1.05), K: r.in(2800, 2900) }; };
  const g = r.in(0.22, 0.38), rulers = makeRulers(r);
  // The board raised on blocks: moved a little sideways and turned a little each time.
  const ups = [[40, 3], [100, 8], [160, 8], [220, 8]].map(([h, e]) => {
    const a = (r.in(-1, 1) * Math.PI) / 180, s = [r.in(-5, 5), r.in(-5, 5), 0];
    return { h: h + r.in(-e, e), rulers: rulers.map((R) => ({ ...R, o: add(turn(R.o, a), s), u: turn(R.u, a), m: turn(R.m, a) })) };
  });
  return { Hc: r.in(440, 520), tilt: [r.in(-0.017, 0.017), r.in(-0.017, 0.017)], yaw: r.in(-0.05, 0.05), bulbs: [bulb(-1), bulb(1)], radius: 40, floor: [g * r.in(0.98, 1.04), g, g * r.in(0.94, 1)],
    amb: r.in(0.03, 0.08), leak: { level: r.in(0, 0.01), col: unit(kelvin(r.in(2700, 6500))) }, rulers, ups };
}
function camera(box) {
  const fw = norm([box.tilt[0], box.tilt[1], -1]), r0 = norm(cross(fw, [0, 1, 0])), d0 = cross(fw, r0), c = Math.cos(box.yaw), s = Math.sin(box.yaw);
  return { o: [0, 0, box.Hc], fw, rt: r0.map((v, k) => c * v + s * d0[k]), dn: d0.map((v, k) => -s * r0[k] + c * v) };
}
const project = (ph, cam, P) => { const d = sub(P, cam.o), z = dot(d, cam.fw); return [ph.w / 2 + (ph.f * dot(d, cam.rt)) / z, ph.h / 2 + (ph.f * dot(d, cam.dn)) / z]; };
// Where a ray (o, d; d need not be of unit length) first meets a book's block, in the block's own axes A (extents ext).
function hitBox(bk, o, d, tmax = Infinity) {
  const q = sub(o, bk.at), O = bk.A.map((a) => dot(q, a)), Dd = bk.A.map((a) => dot(d, a));
  let t0 = 1e-6, t1 = tmax, ax = -1;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(Dd[k]) < 1e-12) { if (O[k] < 0 || O[k] > bk.ext[k]) return null; continue; }
    let ta = -O[k] / Dd[k], tb = (bk.ext[k] - O[k]) / Dd[k]; if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) { t0 = ta; ax = k; } if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  return { t: t0, ax, O, Dd };
}
// A ruler's top at s mm along it and w mm in from its marked edge, as a pixel p mm across sees it: white plastic,
// black marks 0.3 mm wide, numbers by the centimetres.
function rulerAt(s, w, p) {
  const ov = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)) / p;
  let ink = 0;
  for (let j = Math.floor(s - 5 - p - 2); j <= Math.ceil(s - 5 + p + 2); j++) {
    if (j < 0 || j > 300) continue;
    const at = 5 + j, len = j % 10 === 0 ? 7 : j % 5 === 0 ? 5 : 3.5;
    ink += ov(s - p / 2, s + p / 2, at - 0.15, at + 0.15) * ov(w - p / 2, w + p / 2, 0, len);
    if (j % 10 === 0 && j) ink += 0.4 * ov(s - p / 2, s + p / 2, at - 1.5, at + 1.5) * ov(w - p / 2, w + p / 2, 8.5, 11.5);
  }
  return 0.86 - 0.82 * Math.min(ink, 1);
}

// ---- One frame: what the phone records. ----
// scene: { book (a block: lying, or standing on its fore-edge) or none, floorZ (the board's height), rulers };
// shot: { gain, volt, leak, flick, dx, dy, raw }.
function frame(ph, box, scene, shot, r) {
  const { w, h } = ph, out = C.picture(w, h), cam = camera(box), bk = scene.book, cx = w / 2 + shot.dx, cy = h / 2 + shot.dy;
  const bulbs = box.bulbs.map((b) => ({ pos: b.pos, P: b.power * shot.volt ** 3.4 * shot.flick, col: unit(kelvin(b.K * shot.volt ** 0.42)) }));
  const ambCol = [0, 1, 2].map((c) => (bulbs[0].col[c] + bulbs[1].col[c]) / 2), al = [0, 0, 0], PAGES = [0.74, 0.7, 0.58];
  const [alpha, F0] = bk ? FINISH[bk.finish] || FINISH.matte : [1, 0], a2 = alpha * alpha, schlick = (c) => F0 + (1 - F0) * (1 - c) ** 5;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const sx = px + 0.5 - cx, sy = py + 0.5 - cy, d = norm([0, 1, 2].map((k) => cam.fw[k] * ph.f + cam.rt[k] * sx + cam.dn[k] * sy)), along = (t) => add(cam.o, mul(d, t));
    let P, N, cover = false, side = 1, near = Infinity;
    let hb = bk && hitBox(bk, cam.o, d), top = hb && bk.kind === 'lying' && hb.ax === 2;
    if (hb && bk.kind === 'lying' && !top) {
      // The book's sides rise only as far as the curled cover does there: a ray meeting a side above that goes on to
      // the cover, or past the book.
      const sAt = (t) => { const a = hb.O[0] + hb.Dd[0] * t; return Math.min(Math.max(bk.flip ? 1 - a / bk.W : a / bk.W, 0), 1); };
      if (hb.O[2] + hb.Dd[2] * hb.t > bk.D + bk.curl * sAt(hb.t) ** 2) {
        let t = hb.t;
        for (let it = 0; it < 4; it++) t = (bk.D + bk.curl * sAt(t) ** 2 - hb.O[2]) / hb.Dd[2];
        const a = hb.O[0] + hb.Dd[0] * t, b = hb.O[1] + hb.Dd[1] * t;
        if (a >= 0 && a <= bk.W && b >= 0 && b <= bk.H) top = true; else hb = null;
      }
    }
    if (hb && top) {
      // The cover, curled up towards its fore-edge: found by a few steps onto the curved top.
      let t = hb.t, s = 0;
      for (let it = 0; it < 4; it++) { const a = hb.O[0] + hb.Dd[0] * t; s = Math.min(Math.max(bk.flip ? 1 - a / bk.W : a / bk.W, 0), 1); t = (bk.D + bk.curl * s * s - hb.O[2]) / hb.Dd[2]; }
      P = along(t);
      const a = hb.O[0] + hb.Dd[0] * t, b = hb.O[1] + hb.Dd[1] * t, slope = ((2 * bk.curl * s) / bk.W) * (bk.flip ? -1 : 1);
      N = norm([0, 1, 2].map((k) => -slope * bk.A[0][k] + (k === 2 ? 1 : 0)));
      sampleTo(bk.img, (a / bk.W) * bk.img.w, (b / bk.H) * bk.img.h, al); cover = true;
    } else if (hb && bk.kind === 'lying') {
      P = along(hb.t);
      const a = hb.O[0] + hb.Dd[0] * hb.t, spineSide = hb.ax === 0 && (bk.flip ? a > bk.W / 2 : a < bk.W / 2), sg = hb.ax === 0 ? (a < bk.W / 2 ? -1 : 1) : hb.O[1] + hb.Dd[1] * hb.t < bk.H / 2 ? -1 : 1;
      N = bk.A[hb.ax].map((v) => v * sg);
      al.splice(0, 3, ...(spineSide ? bk.spineMean : PAGES)); side = 0.6;
    } else if (hb) {
      // Standing on its fore-edge: the spine on top, the covers to the sides (the front to the right), the page edges
      // at head and tail.
      P = along(hb.t);
      const [a, b, c] = [0, 1, 2].map((k) => hb.O[k] + hb.Dd[k] * hb.t);
      if (hb.ax === 2) { N = bk.A[2]; sampleTo(bk.img, (a / bk.ext[0]) * bk.img.w, (b / bk.ext[1]) * bk.img.h, al); cover = true; }
      else if (hb.ax === 0) { const fr = a > bk.ext[0] / 2, im = fr ? bk.front : bk.back; N = bk.A[0].map((v) => (fr ? v : -v)); sampleTo(im, (fr ? (bk.ext[2] - c) / bk.ext[2] : c / bk.ext[2]) * im.w, (b / bk.ext[1]) * im.h, al); side = 0.6; }
      else { N = bk.A[1].map((v) => (b < bk.ext[1] / 2 ? -v : v)); al.splice(0, 3, ...PAGES); side = 0.6; }
    } else {
      let onRuler = null;
      for (const R of scene.rulers || []) {
        if (R.trap) continue;
        const zt = scene.floorZ + R.t, Pt = along((zt - cam.o[2]) / d[2]), q = sub(Pt, R.o), s = dot(q, R.u), wv = dot(q, R.m);
        if (s >= 0 && s <= R.len && wv >= 0 && wv <= R.wid) { onRuler = { P: Pt, al: R.white || ((a) => [a, a, 0.985 * a])(rulerAt(s, wv, (cam.o[2] - zt) / ph.f)) }; break; }
      }
      if (onRuler) { P = onRuler.P; al.splice(0, 3, ...onRuler.al); }
      else {
        P = along((scene.floorZ - cam.o[2]) / d[2]);
        const g = 1 + 0.012 * Math.sin(P[0] * 1.7 + 2 * Math.sin(P[1] * 0.9));
        const trap = (scene.rulers || []).find((R) => R.trap && Math.hypot(P[0] - R.o[0], P[1] - R.o[1]) <= R.trap);
        al.splice(0, 3, ...(trap ? [0.002, 0.002, 0.002] : box.floor.map((v) => v * g)));
      }
      N = [0, 0, 1];
      if (bk) { const q = sub(P, bk.at), a = dot(q, bk.A[0]), b = dot(q, bk.A[1]); near = Math.hypot(Math.max(0, -a, a - bk.ext[0]), Math.max(0, -b, b - bk.ext[1])); }
    }
    const V = norm(sub(cam.o, P)), cv = Math.max(dot(N, V), 1e-4), E = [0, 0, 0], S = [0, 0, 0];
    for (const b of bulbs) {
      const L = sub(b.pos, P), r2 = dot(L, L), rl = Math.sqrt(r2), l = L.map((v) => v / rl), ci = dot(N, l);
      if (ci <= 0) continue;
      // How much of the bulb's diffuser the spot sees past the book (five points across it).
      let vis = 1;
      if (bk && near < Infinity) {
        const e1 = norm(cross(l, [0, 0, 1])), e2 = cross(l, e1); vis = 0;
        for (const [p, q] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const T = [0, 1, 2].map((k) => b.pos[k] + 0.7 * box.radius * (p * e1[k] + q * e2[k])); if (!hitBox(bk, P, sub(T, P), 1)) vis += 0.2; }
      }
      const Ek = (b.P * ci * vis) / r2;
      for (let c = 0; c < 3; c++) E[c] += Ek * b.col[c];
      if (cover) {
        // The coat's shine: a sharp core and a wider haze (not the pipeline's model), widened by the diffuser's size.
        const H = norm([0, 1, 2].map((k) => l[k] + V[k])), nh = Math.max(dot(N, H), 0), vh = Math.max(dot(V, H), 0), ae = Math.min(alpha + box.radius / (2 * rl), 1), ae2 = ae * ae, ph2 = Math.max(2 / (4.84 * ae2) - 2, 8);
        const Dg = ((0.7 * ae2) / (Math.PI * (nh * nh * (ae2 - 1) + 1) ** 2) + (0.3 * (ph2 + 2) * nh ** ph2) / (2 * Math.PI)) * (a2 / ae2);
        const G = ((2 * ci) / (ci + Math.sqrt(a2 + (1 - a2) * ci * ci))) * ((2 * cv) / (cv + Math.sqrt(a2 + (1 - a2) * cv * cv)));
        const spec = ((Dg * schlick(vh) * G) / (4 * ci * cv)) * Ek;
        for (let c = 0; c < 3; c++) S[c] += spec * b.col[c];
      }
    }
    const shade = near < Infinity ? 1 - 0.3 * Math.exp(-near / (bk.ext[2] + 5)) : 1, ci0 = cover ? Math.max(dot(N, norm(sub(bulbs[0].pos, P))), 0.2) : 1;
    const tr = cover ? ((1 - schlick(ci0)) * (1 - schlick(cv))) / (1 - F0) ** 2 : 1, rr = Math.hypot(sx, sy) / Math.hypot(w / 2, h / 2), vig = 1 - ph.vig * rr * rr;
    for (let c = 0; c < 3; c++) {
      const amb = box.amb * ambCol[c] * shade * side + box.leak.level * shot.leak * box.leak.col[c];
      const L = (al[c] / Math.PI) * tr * (E[c] + amb) + S[c];
      // The sensor: its colours, the locked white balance, exposure, the lens's darker corners.
      out.d[(py * w + px) * 3 + c] = L * shot.gain * ph.sens[c] * ph.wb[c] * vig;
    }
  }
  // Then (but for the exposure meter, which takes the light itself) the lens's haze: a share of the picture's mean light
  // over the whole picture, a little uneven; noise; the tone curve; 8 bits.
  if (!shot.raw) {
    const m = [0, 0, 0];
    for (let i = 0; i < out.d.length; i++) m[i % 3] += out.d[i] / (w * h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) for (let c = 0; c < 3; c++) {
      const i = (py * w + px) * 3 + c, x = out.d[i] + ph.haze * m[c] * (1 + ph.hazeTilt[0] * (px / w - 0.5) + ph.hazeTilt[1] * (py / h - 0.5));
      out.d[i] = Math.round(curve(ph, x + Math.sqrt(ph.k * Math.max(x, 0) + ph.read * ph.read) * r.n()) * 255) / 255;
    }
  }
  return out;
}
function sampleTo(p, x, y, out) {
  x = Math.min(Math.max(x - 0.5, 0), p.w - 1.001); y = Math.min(Math.max(y - 0.5, 0), p.h - 1.001);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  for (let k = 0; k < 3; k++) out[k] = (p.d[(y0 * p.w + x0) * 3 + k] * (1 - fx) + p.d[(y0 * p.w + x0 + 1) * 3 + k] * fx) * (1 - fy) + (p.d[((y0 + 1) * p.w + x0) * 3 + k] * (1 - fx) + p.d[((y0 + 1) * p.w + x0 + 1) * 3 + k] * fx) * fy;
}

// ---- One capture, as the app takes it: exposure set from a first look, then the 3 frames. ----
// The bulbs' voltage and the room's leak are those of the moment; each frame flickers a little (the frames are timed
// in whole tens of milliseconds, so the bulbs' 100 Hz ripple leaves about 0.5%), and the phone, lying on the box, moves
// a fraction of a pixel when the shutter is taken.
function capture(ph, box, scene, r) {
  const volt = Math.min(Math.max(1 + 0.03 * r.n(), 0.92), 1.08), leak = r.in(0.5, 1.5), still = { volt, leak, flick: 1, dx: 0, dy: 0 };
  const L = frame({ ...ph, w: 150, h: 200, f: ph.f / 4 }, box, scene, { ...still, gain: 1, raw: true }, r);
  const ys = []; for (let i = 0; i < L.d.length; i += 3) ys.push(Math.max(L.d[i], L.d[i + 1], L.d[i + 2]));
  ys.sort((a, b) => a - b);
  // The brightest 3% at 0.8 of full, unless that would leave the brightest 0.1% above 0.8 even at a quarter of it.
  const t = uncurve(ph, 0.8) / Math.max(ys[Math.floor(ys.length * 0.97)], ys[Math.floor(ys.length * 0.999)] / 4);
  const nudge = () => Math.max(-0.5, Math.min(0.5, 0.15 * r.n()));
  return { on: [t / 4, t / 2, t].map((g, i) => frame(ph, box, scene, { ...still, gain: g, flick: 1 + 0.005 * r.n(), dx: i === 2 ? 0 : nudge(), dy: i === 2 ? 0 : nudge() }, r)), t };
}

// ---- Putting a book down. ----
// Anywhere it fits in view (all its corners at least 12 pixels in), turned up to 25° from upright; or as given.
function corners3(bk) { const out = []; for (const a of [0, bk.ext[0]]) for (const b of [0, bk.ext[1]]) for (const c of [0, bk.ext[2]]) out.push([0, 1, 2].map((k) => bk.at[k] + a * bk.A[0][k] + b * bk.A[1][k] + c * bk.A[2][k])); return out; }
const inView = (ph, cam, bk) => corners3(bk).every((P) => { const [x, y] = project(ph, cam, P); return x > 12 && y > 12 && x < ph.w - 12 && y < ph.h - 12; });
function putDown(ph, box, faces, b, kind, r, pose) {
  const cam = camera(box);
  for (let tries = 0; ; tries++) {
    const p = pose || { c: [r.in(-200, 200), r.in(-270, 270)], rot: ((r.in(-25, 25) * Math.PI) / 180) * (tries > 300 ? 0.2 : 1), curl: r.in(0, 3), lean: (r.in(-1, 1) * Math.PI) / 180 };
    const U0 = [Math.cos(p.rot), Math.sin(p.rot), 0], V = [Math.sin(p.rot), -Math.cos(p.rot), 0];
    let bk;
    if (kind === 'spine') {
      const U = U0.map((v, k) => Math.cos(p.lean) * v - Math.sin(p.lean) * (k === 2 ? 1 : 0)), Z = U0.map((v, k) => Math.sin(p.lean) * v + Math.cos(p.lean) * (k === 2 ? 1 : 0));
      const at = [p.c[0] - (b.D / 2) * U0[0] - (b.H / 2) * V[0], p.c[1] - (b.D / 2) * U0[1] - (b.H / 2) * V[1], Math.max(0, b.D * Math.sin(p.lean))];
      bk = { kind: 'standing', finish: b.finish, img: faces.spine, front: faces.front, back: faces.back, at, A: [U, V, Z], ext: [b.D, b.H, b.W] };
    } else {
      const at = [p.c[0] - (b.W / 2) * U0[0] - (b.H / 2) * V[0], p.c[1] - (b.W / 2) * U0[1] - (b.H / 2) * V[1], 0];
      bk = { kind: 'lying', W: b.W, H: b.H, D: b.D, curl: p.curl, img: faces[kind], spineMean: b.spineMean.map((v, k) => v * faces.k[k]), finish: b.finish, flip: kind === 'back', at, A: [U0, V, [0, 0, 1]], ext: [b.W, b.H, b.D + p.curl] };
    }
    if (pose || inView(ph, cam, bk)) return { cap: capture(ph, box, { book: bk, floorZ: 0, rulers: box.rulers }, r), pose: p };
  }
}

// ---- Colour difference. ----
const XYZ = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]], WN = [0.95047, 1, 1.08883];
function lab(c) {
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [x, y, z] = XYZ.map((m, i) => f((m[0] * c[0] + m[1] * c[1] + m[2] * c[2]) / WN[i]));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const A1 = (1 + G) * a1, A2 = (1 + G) * a2, Cp1 = Math.hypot(A1, b1), Cp2 = Math.hypot(A2, b2);
  const hue = (b, a) => (a === 0 && b === 0 ? 0 : ((Math.atan2(b, a) / rad) % 360 + 360) % 360), h1 = hue(b1, A1), h2 = hue(b2, A2);
  let dh = 0; if (Cp1 * Cp2 !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dL = L2 - L1, dC = Cp2 - Cp1, dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * rad) / 2), Lm = (L1 + L2) / 2, Cpm = (Cp1 + Cp2) / 2;
  let hm = h1 + h2; if (Cp1 * Cp2 !== 0) { if (Math.abs(h1 - h2) > 180) hm += hm < 360 ? 360 : -360; hm /= 2; }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const RC = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7)), RT = -Math.sin(2 * 30 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad) * RC;
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * Cpm, SH = 1 + 0.015 * Cpm * T;
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
// The patches: an nx × ny grid over the face, leaving a margin of 4% round it.
function patches(p, nx, ny) {
  const out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x0 = Math.floor(p.w * (0.04 + (0.92 * i) / nx)), x1 = Math.max(x0 + 1, Math.floor(p.w * (0.04 + (0.92 * (i + 1)) / nx))), y0 = Math.floor(p.h * (0.04 + (0.92 * j) / ny)), y1 = Math.max(y0 + 1, Math.floor(p.h * (0.04 + (0.92 * (j + 1)) / ny)));
    const s = [0, 0, 0]; let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { for (let c = 0; c < 3; c++) s[c] += p.d[(y * p.w + x) * 3 + c]; n++; }
    out.push(s.map((v) => v / n));
  }
  return out;
}
const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const toPNG = (p) => ({ w: p.w, h: p.h, px: Uint8Array.from(p.d, (v) => { const c = Math.min(Math.max(v, 0), 1); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); }) });

// ---- The trial. ----
fs.mkdirSync(OUT, { recursive: true });
const all = [], perPhone = [], GRID = { back: [12, 16], front: [12, 16], spine: [3, 16] };
for (let pi = 0; pi < PHONES; pi++) {
  const r = rng(SEED * 1000 + pi), ph = makePhone(r), box = makeBox(r), t0 = Date.now();
  // The paper of each book: its white a little warm or cool. The app reports colours against the white patch (taken as
  // its nominal white; its own slight tint is one of the errors).
  const tint = Object.fromEntries(books.map((b) => [b.id, [1 + r.in(-0.015, 0.015), 1, 1 + r.in(-0.03, 0.015)]]));
  const faces = Object.fromEntries(books.map((b) => {
    const k = tint[b.id].map((v) => 0.88 * v), f = { k };
    for (const s of ['front', 'back', 'spine']) { f[s] = C.picture(b[s].w, b[s].h); for (let i = 0; i < f[s].d.length; i++) f[s].d[i] = b[s].d[i] * k[i % 3]; }
    return [b.id, f];
  }));
  const take = (b, s, pose) => putDown(ph, box, faces[b.id], b, s, r, pose);
  const set = { empty: capture(ph, box, { book: null, floorZ: 0, rulers: box.rulers }, r), raised: box.ups.map((u) => capture(ph, box, { book: null, floorZ: u.h, rulers: u.rulers }, r)), heights: process.argv.includes('books') ? null : box.ups.map((u) => Math.round(u.h)) };
  const firsts = [...books].sort(() => r() - 0.5).slice(0, 8).map((b) => ({ back: take(b, 'back').cap, front: take(b, 'front').cap, spine: take(b, 'spine').cap }));
  const learned = C.learn(set, firsts);
  const DUMP = { set, firsts, tries: [] }; // letters-B: what the run saw of 'letters', kept for a second look
  try { fs.writeFileSync(OUT + 'letters-learned.bin', v8.serialize(learned)); } catch (e) { console.log('learned not kept:', e.message); }
  console.log(JSON.stringify({ phone: pi, f: [+ph.f.toFixed(1), +learned.cam.f.toFixed(1)], lens: [+box.Hc.toFixed(1), +(learned.cam.dist + 2).toFixed(1)], heights: [box.ups.map((u) => +u.h.toFixed(1)), learned.box.zs.slice(1).map((v) => +v.toFixed(1))], rulerMiss: +learned.box.rulerMiss.toFixed(3), learnedFrom: learned.learnedFrom }));
  const res = [];
  for (const b of books) {
    // Taken; then, as the app asks: a face with a large glint again after sliding the book (both photos kept), or
    // everything again for any other reason.
    let rec, tries = 0, slid = {};
    const fresh = () => Object.fromEntries(['back', 'front', 'spine'].map((s) => [s, [take(b, s)]]));
    let sides = fresh();
    for (;;) {
      tries++;
      rec = C.recoverBook(Object.fromEntries(Object.entries(sides).map(([s, v]) => [s, v.map((x) => x.cap)])), learned, 240);
      if (b.id === 'letters') DUMP.tries.push({ caps: Object.fromEntries(Object.entries(sides).map(([s, v]) => [s, v.map((x) => x.cap)])), poses: Object.fromEntries(Object.entries(sides).map(([s, v]) => [s, v.map((x) => x.pose)])), why: rec.why, ask: rec.ask, checks: rec.checks, size: rec.size });
      if (rec.ok || tries === 3) break;
      const glareOnly = rec.why.every((w) => w.includes('slide the book')) && Object.keys(rec.slide).every((s) => sides[s].length === 1);
      if (glareOnly) for (const [s, mm] of Object.entries(rec.slide)) { const p = sides[s][0].pose; sides[s].push(take(b, s, { ...p, c: [p.c[0] + mm, p.c[1]] })); slid[s] = mm; }
      else { sides = fresh(); slid = {}; }
    }
    const removed = rec.checks.filter((c) => c.glareRemoved).map((c) => `${c.side} ${(100 * c.glareRemoved).toFixed(2)}%`);
    const row = { phone: pi, id: b.id, finish: b.finish, tries, ok: rec.ok, why: rec.why, slid, removed };
    if (rec.size) row.size = { W: +(rec.size.W - b.W).toFixed(2), H: +(rec.size.H - b.H).toFixed(2), D: +(rec.size.D - b.D).toFixed(2), Hs: +(rec.size.Hs - b.H).toFixed(2) };
    for (const s of ['front', 'back', 'spine']) {
      if (!rec.sides[s]) { row[s] = null; continue; }
      const truth = C.picture(b[s].w, b[s].h); for (let i = 0; i < truth.d.length; i++) truth.d[i] = (b[s].d[i] * tint[b.id][i % 3] * 0.88) / WHITE;
      const A = patches(truth, ...GRID[s]), Bq = patches(rec.sides[s], ...GRID[s]), de = A.map((a, i) => de2000(lab(a), lab(Bq[i]))), dL = A.map((a, i) => lab(Bq[i])[0] - lab(a)[0]);
      row[s] = { mean: de.reduce((a, v) => a + v, 0) / de.length, p95: pct(de, 0.95), max: Math.max(...de), dL: dL.reduce((a, v) => a + v, 0) / dL.length };
      if (0) for (const [name, p] of [['truth', truth], ['recovered', rec.sides[s]]]) writePNG(`${OUT}${b.id}-${s}-${name}.png`, toPNG(p));
    }
    console.log(JSON.stringify({ id: b.id, ok: rec.ok, ask: rec.ask, tries, size: row.size, dE: ['back', 'front', 'spine'].map((s) => (row[s] ? +row[s].mean.toFixed(2) : null)), why: rec.why.slice(0, 3) }));
    res.push(row);
    if (b.id === 'letters') { fs.writeFileSync(OUT + 'letters-run.bin', v8.serialize({ ...DUMP, truth: { W: b.W, H: b.H, D: b.D, finish: b.finish }, ph: { f: ph.f, w: ph.w, h: ph.h } })); process.exit(0); }
  }
  all.push(...res);
  const fm = res.flatMap((x) => [x.front, x.back]).filter(Boolean).map((x) => x.mean), sm = res.map((x) => x.spine).filter(Boolean).map((x) => x.mean), sz = res.filter((x) => x.size);
  perPhone.push({ phone: pi, covers: +(fm.reduce((a, v) => a + v, 0) / fm.length).toFixed(2), spines: +(sm.reduce((a, v) => a + v, 0) / sm.length).toFixed(2), worstSide: +Math.max(...fm, ...sm).toFixed(2), sizeMaxMm: +Math.max(...sz.flatMap((x) => [x.size.W, x.size.H, x.size.D].map(Math.abs))).toFixed(2), retakes: res.reduce((a, x) => a + x.tries - 1, 0), failed: res.filter((x) => !x.ok).length, s: Math.round((Date.now() - t0) / 1000) });
  console.log(JSON.stringify(perPhone.at(-1)));
}
const faceRows = all.flatMap((x) => ['front', 'back', 'spine'].filter((s) => x[s]).map((s) => ({ id: x.id, side: s, phone: x.phone, finish: x.finish, ...x[s] })));
const avg = (xs) => xs.reduce((a, v) => a + v, 0) / xs.length, sized = all.filter((x) => x.size);
const summary = {
  faces: faceRows.length, coversDE: +avg(faceRows.filter((s) => s.side !== 'spine').map((s) => s.mean)).toFixed(2), spinesDE: +avg(faceRows.filter((s) => s.side === 'spine').map((s) => s.mean)).toFixed(2),
  worstFaceMean: +Math.max(...faceRows.map((s) => s.mean)).toFixed(2), p95OfPatches: +avg(faceRows.map((s) => s.p95)).toFixed(2), worstPatch: +Math.max(...faceRows.map((s) => s.max)).toFixed(2), meanDL: +avg(faceRows.map((s) => s.dL)).toFixed(2),
  byFinish: Object.fromEntries([...new Set(faceRows.map((s) => s.finish))].map((f) => [f, +avg(faceRows.filter((s) => s.finish === f).map((s) => s.mean)).toFixed(2)])),
  sizeMm: Object.fromEntries(['W', 'H', 'D'].map((k) => [k, { meanAbs: +avg(sized.map((x) => Math.abs(x.size[k]))).toFixed(2), worst: +Math.max(...sized.map((x) => Math.abs(x.size[k]))).toFixed(2) }])),
  worst: faceRows.sort((a, b) => b.mean - a.mean).slice(0, 6).map((s) => `${s.id} ${s.side} phone ${s.phone}: ${s.mean.toFixed(2)} (dL ${s.dL.toFixed(2)})`),
  retakes: all.reduce((a, x) => a + x.tries - 1, 0), slidAlong: all.filter((x) => Object.keys(x.slid).length).map((x) => `${x.id} phone ${x.phone}: ${JSON.stringify(x.slid)}`),
  glareRemovedByComputation: all.filter((x) => x.removed.length).map((x) => `${x.id} phone ${x.phone}: ${x.removed.join(', ')}`),
  stillFailing: all.filter((x) => !x.ok).map((x) => `${x.id} phone ${x.phone}: ${x.why.join('; ')}`),
};
if (0) fs.writeFileSync(`${OUT}results-v2.json`, JSON.stringify({ perPhone, summary, all }, null, 1));
console.log(JSON.stringify(summary, null, 1));
