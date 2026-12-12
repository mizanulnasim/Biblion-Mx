// node sim.mjs [phones = 3] [seed = 1]: the intake's colour pipeline (colour.js) tried on made-up phone photos of the
// shop's made-up books, against the books' true colours (their flat scans in ../stills/in/<id>/).
//
// Each photo is made the way light and a phone make it: the book (its cover, its sides) lying on a table; the phone's
// torch beside the lens, with its own beam shape and colour; a room light of any colour and level, uneven, flickering a little, partly shaded by the phone itself, and shining in the cover's laminate; the
// cover's own shine (glossy, matte, soft-touch or uncoated); the lens; the white balance; the tone curve; the sensor's
// noise; 8-bit pictures; and the hand moving a little between frames. A phone's torch at 20 cm gives some 1000–3000
// lux, a room 100–500 and a bright window more, so the room's light is 0.03 to 2 times the torch's; the app times its
// frames in whole tens of milliseconds, so mains flicker leaves only about 0.5% between frames. Each phone first learns from 3 blank pages and
// 8 back covers; then every book is taken (front and back, two tilts each) and its colours compared with the truth in
// CIEDE2000 on a 12 × 16 grid of patches.
import fs from 'node:fs';
import { readPNG, writePNG } from './png.mjs';
import * as C from './colour.js';

const IN = new URL('../stills/in/', import.meta.url).pathname, OUT = new URL('./out/', import.meta.url).pathname;
const PHONES = +(process.argv[2] || 3), SEED = +(process.argv[3] || 1);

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
const books = fs.readdirSync(IN).filter((id) => id !== 'chart' && fs.existsSync(`${IN}${id}/back.png`)).sort().map((id) => {
  const B = JSON.parse(fs.readFileSync(`${IN}${id}/book.json`, 'utf8'));
  return { id, W: B.w, H: B.h, D: B.d, finish: B.finish, front: load(`${IN}${id}/front.png`), back: load(`${IN}${id}/back.png`), spine: mean(load(`${IN}${id}/spine.png`, 20)) };
});
// How each finish shines: the roughness of its surface (GGX alpha) and how much it reflects head on.
const FINISH = { gloss: [0.07, 0.04], matte: [0.32, 0.04], soft: [0.5, 0.035], cloth: [0.6, 0.03], uncoated: [0.7, 0.025] };

// ---- A phone. ----
function makePhone(r) {
  const n = (v) => { const m = (v[0] + v[1] + v[2]) / 3; return v.map((x) => x / m); };
  return {
    w: 600, h: 800, f: 600 * r.in(0.78, 0.92),
    torch: [r.in(7, 14), -r.in(4, 12)], col: n([1, r.in(0.92, 1), r.in(0.72, 0.88)]), m: r.in(2, 6), asym: [r.in(-0.04, 0.04), r.in(-0.04, 0.04)],
    wb: n([r.in(1.5, 2.2), 1, r.in(1.3, 1.9)]), gamma: r.in(1.8, 2.4), s: r.in(0, 1), k: 0.0005, read: 0.002,
  };
}
// The phone's tone curve: a power curve, mixed with an S-curve for some phones.
const curve = (ph, x) => { const t = Math.max(Math.min(x, 1), 0) ** (1 / ph.gamma); return (1 - ph.s) * t + ph.s * (t - (0.15 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI)); };
function uncurve(ph, y) { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (curve(ph, m) < y) lo = m; else hi = m; } return (lo + hi) / 2; }

// ---- A room: its light's colour (from warm lamp to daylight, some with a green cast), level, unevenness, the phone's
// shadow on the book, and the light shining in the cover's laminate. ----
function kelvin(K) {
  // Tanner Helland's fit of a black body's colour, then made linear.
  const t = K / 100, cl = (v) => Math.min(Math.max(v, 0), 255) / 255;
  const R = t <= 66 ? 1 : cl(329.698727446 * (t - 60) ** -0.1332047592), G = cl(t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492);
  const B = t >= 66 ? 1 : t <= 19 ? 0 : cl(138.5177312231 * Math.log(t - 10) - 305.0447927307);
  return [R, G, B].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}
function makeRoom(r) {
  const c = kelvin(r.in(2700, 6500)); c[1] *= r.in(1, 1.12);
  const m = (c[0] + c[1] + c[2]) / 3, a = Math.exp(r.in(Math.log(0.03), Math.log(2))), g = r.in(0, 0.25), ga = r.in(0, 2 * Math.PI);
  return { col: c.map((v) => v / m), level: a, grad: [(g * Math.cos(ga)) / 100, (g * Math.sin(ga)) / 100], shadow: r.in(0, 0.4), veil: r.in(0, 0.25),
    table: [[0.25, 0.14, 0.07], [0.62, 0.6, 0.56], [0.2, 0.2, 0.21], [0.04, 0.035, 0.03]][Math.floor(r() * 4)], grain: r() < 0.5 };
}

// ---- One frame: what the phone records. ----
// side: { W, H, D (mm), img, spine, finish }; pose: { pos, R: [right, down, fwd] }; light: torch and room levels.
function frame(ph, side, room, pose, shot, r) {
  const { w, h } = ph, out = C.picture(w, h), [rt, dn, fw] = pose.R, o = pose.pos, cx = w / 2 + shot.dx, cy = h / 2 + shot.dy;
  const T = [0, 1, 2].map((k) => o[k] + rt[k] * ph.torch[0] + dn[k] * ph.torch[1]);
  const [alpha, F0] = FINISH[side.finish] || FINISH.matte, a2 = alpha * alpha, img = side.img, W = side.W, Hb = side.H, D = side.D;
  const E0 = 1 / pose.dist ** 2, amb = room.level * E0 * shot.amb, sh = [o[0], o[1]], ap = [0, 0, 0];
  const schlick = (c) => F0 + (1 - F0) * (1 - c) ** 5;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const sx = px + 0.5 - cx, sy = py + 0.5 - cy;
    let dx = fw[0] * ph.f + rt[0] * sx + dn[0] * sy, dy = fw[1] * ph.f + rt[1] * sx + dn[1] * sy, dz = fw[2] * ph.f + rt[2] * sx + dn[2] * sy;
    const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    // The book is the box x 0..W, y -H..0, z -D..0; the table is z = -D.
    let t0 = -Infinity, t1 = Infinity, ax = -1;
    for (let k = 0; k < 3; k++) {
      const oo = o[k], dd = k === 0 ? dx : k === 1 ? dy : dz, lo = k === 0 ? 0 : k === 1 ? -Hb : -D, hi = k === 0 ? W : 0;
      if (Math.abs(dd) < 1e-12) { if (oo < lo || oo > hi) { t0 = Infinity; } continue; }
      let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) [ta, tb] = [tb, ta];
      if (ta > t0) { t0 = ta; ax = k; } if (tb < t1) t1 = tb;
    }
    let P, N, cover = false;
    if (t0 <= t1 && t0 > 0) {
      P = [o[0] + dx * t0, o[1] + dy * t0, o[2] + dz * t0];
      N = ax === 2 ? [0, 0, 1] : ax === 0 ? [dx > 0 ? -1 : 1, 0, 0] : [0, dy > 0 ? -1 : 1, 0];
      if (ax === 2) { cover = true; const u = P[0] / W, v = -P[1] / Hb; sampleTo(img, u * img.w, v * img.h, ap); }
      else if (ax === 0 && N[0] < 0) ap.splice(0, 3, ...side.spine);
      else ap.splice(0, 3, 0.74, 0.7, 0.58);
    } else {
      const t = (-D - o[2]) / dz; P = [o[0] + dx * t, o[1] + dy * t, -D]; N = [0, 0, 1];
      const g = room.grain ? 1 + 0.15 * Math.sin(P[0] * 0.3 + 3 * Math.sin(P[1] * 0.05)) : 1;
      ap.splice(0, 3, ...room.table.map((v) => v * g));
    }
    // The torch.
    let Lx = T[0] - P[0], Ly = T[1] - P[1], Lz = T[2] - P[2]; const r2 = Lx * Lx + Ly * Ly + Lz * Lz, rl = Math.sqrt(r2); Lx /= rl; Ly /= rl; Lz /= rl;
    const ci = Math.max(N[0] * Lx + N[1] * Ly + N[2] * Lz, 0), ct = Math.max(-(fw[0] * Lx + fw[1] * Ly + fw[2] * Lz), 0);
    const st = Math.sqrt(Math.max(1 - ct * ct, 0)), qx = -(rt[0] * Lx + rt[1] * Ly + rt[2] * Lz), qy = -(dn[0] * Lx + dn[1] * Ly + dn[2] * Lz), ql = Math.hypot(qx, qy) || 1;
    const beam = ct ** ph.m * (1 + st * (ph.asym[0] * qx + ph.asym[1] * qy) / ql), Et = shot.torch * beam * ci / r2;
    // The room: uneven, and darker under the phone.
    const sd = Math.hypot(P[0] - sh[0], P[1] - sh[1]), Ea = amb * (1 + room.grad[0] * (P[0] - W / 2) + room.grad[1] * (P[1] + Hb / 2)) * (1 - room.shadow * Math.exp(-((sd / 70) ** 2))) * (N[2] > 0.5 ? 1 : 0.45);
    // The view: light leaving through the cover's coat loses a little more at a slant.
    const cv = Math.max(-(N[0] * dx + N[1] * dy + N[2] * dz), 1e-4), tr = cover ? ((1 - schlick(ci)) * (1 - schlick(cv))) / (1 - F0) ** 2 : 1;
    let spec = 0, veil = 0;
    if (cover && ci > 0) {
      // GGX shine of the torch, and the room shining in the laminate (the same in every frame of a capture).
      let hx = Lx - dx, hy = Ly - dy, hz = Lz - dz; const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
      const nh = Math.max(hz, 0), vh = Math.max(-(hx * dx + hy * dy + hz * dz), 0), ph2 = Math.max(2 / (4.84 * a2) - 2, 8);
      // Not the pipeline's own model: a sharp core and a wider haze of another shape, as a real laminate has.
      const Dg = (0.7 * a2) / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2) + (0.3 * (ph2 + 2) * nh ** ph2) / (2 * Math.PI);
      const G = ((2 * ci) / (ci + Math.sqrt(a2 + (1 - a2) * ci * ci))) * ((2 * cv) / (cv + Math.sqrt(a2 + (1 - a2) * cv * cv)));
      spec = (Dg * schlick(vh) * G) / (4 * cv) * shot.torch * beam / r2;
      veil = room.veil * amb * schlick(cv) * (0.3 / alpha) * (0.6 + 0.4 * Math.sin(P[0] * 0.02 + P[1] * 0.013));
    }
    const k3 = (py * w + px) * 3;
    for (let c = 0; c < 3; c++) {
      const L = (ap[c] / Math.PI) * tr * (Et * ph.col[c] + Ea * room.col[c]) + spec * ph.col[c] + veil * room.col[c];
      // The sensor: white balance, exposure, noise, the tone curve, 8 bits (or, for the exposure meter, the light itself).
      let x = L * shot.gain * ph.wb[c];
      if (!shot.raw) x = Math.round(curve(ph, x + Math.sqrt(ph.k * Math.max(x, 0) + ph.read * ph.read) * r.n()) * 255) / 255;
      out.d[k3 + c] = x;
    }
  }
  return out;
}
function sampleTo(p, x, y, out) {
  x = Math.min(Math.max(x - 0.5, 0), p.w - 1.001); y = Math.min(Math.max(y - 0.5, 0), p.h - 1.001);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = (y0 * p.w + x0) * 3, j = i + p.w * 3;
  for (let c = 0; c < 3; c++) out[c] = (p.d[i + c] * (1 - fx) + p.d[i + 3 + c] * fx) * (1 - fy) + (p.d[j + c] * (1 - fx) + p.d[j + 3 + c] * fx) * fy;
}

// ---- Where the phone is: tilted towards a corner, the cover filling the outline. ----
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function makePose(ph, side, phi, r, lean = [8, 14]) {
  // The person steps back until the whole cover sits inside the outline, 25 px clear of the frame's edges.
  const th = (r.in(...lean) * Math.PI) / 180, Pc = [side.W / 2, -side.H / 2, 0], aim = [Pc[0] + r.n() * 3, Pc[1] + r.n() * 3, 0], roll = r.n() * 0.02;
  let dist = Math.max((ph.f * side.H) / (0.8 * ph.h), (ph.f * side.W) / (0.8 * ph.w)) * r.in(0.98, 1.03), pose;
  for (let k = 0; k < 40; k++) {
    const pos = [Pc[0] + dist * Math.sin(th) * Math.cos(phi), Pc[1] + dist * Math.sin(th) * Math.sin(phi), dist * Math.cos(th)], fw = norm(aim.map((v, i) => v - pos[i]));
    const x0 = [Math.cos(roll), Math.sin(roll), 0], rt = norm(cross(cross(fw, x0), fw)), dn = cross(fw, rt);
    pose = { pos, R: [rt, dn, fw], dist };
    const pts = [[0, 0, 0], [side.W, 0, 0], [side.W, -side.H, 0], [0, -side.H, 0]].map((P) => project(ph, pose, P));
    if (pts.every(([x, y]) => x > 25 && y > 25 && x < ph.w - 25 && y < ph.h - 25)) break;
    dist *= 1.04;
  }
  return pose;
}
function project(ph, pose, P, shot = { dx: 0, dy: 0 }) {
  const [rt, dn, fw] = pose.R, v = P.map((x, k) => x - pose.pos[k]), z = v[0] * fw[0] + v[1] * fw[1] + v[2] * fw[2];
  return [ph.w / 2 + shot.dx + (ph.f * (v[0] * rt[0] + v[1] * rt[1] + v[2] * rt[2])) / z, ph.h / 2 + shot.dy + (ph.f * (v[0] * dn[0] + v[1] * dn[1] + v[2] * dn[2])) / z];
}

// ---- One capture, as the app takes it: exposure set from a first look with the torch on, then the 5 frames. ----
function capture(ph, side, room, phi, r, lean) {
  const pose = makePose(ph, side, phi, r, lean), still = { dx: 0, dy: 0, amb: 1, torch: 1, gain: 1 };
  // A small preview to set the exposure: the brightest 3% at 0.8 of full, unless that would leave the brightest 0.1%
  // (a white barcode box on a dark cover, say) above 0.8 even in the darkest frame, at a quarter of it.
  const L = frame({ ...ph, w: 150, h: 200, f: ph.f / 4 }, side, room, pose, { ...still, raw: true }, r);
  const ys = []; for (let i = 0; i < L.d.length; i += 3) ys.push(Math.max(L.d[i], L.d[i + 1], L.d[i + 2]));
  ys.sort((a, b) => a - b);
  const t = uncurve(ph, 0.8) / Math.max(ys[Math.floor(ys.length * 0.97)], ys[Math.floor(ys.length * 0.999)] / 4);
  const shake = () => ({ dx: Math.max(-1.5, Math.min(1.5, r.n() * 0.6)), dy: Math.max(-1.5, Math.min(1.5, r.n() * 0.6)) });
  const flick = () => 1 + 0.005 * r.n(), steady = () => 1 + 0.005 * r.n();
  const on = [t / 4, t / 2, t].map((g, i) => frame(ph, side, room, pose, { ...(i === 2 ? { dx: 0, dy: 0 } : shake()), amb: flick(), torch: steady(), gain: g }, r));
  const off = [t / 4, t].map((g) => frame(ph, side, room, pose, { ...shake(), amb: flick(), torch: 0, gain: g }, r));
  const truth = [[0, 0, 0], [side.W, 0, 0], [side.W, -side.H, 0], [0, -side.H, 0]].map((P) => project(ph, pose, P));
  return { on, off, t, guess: truth.map((c) => c.map((v) => v + r.in(-8, 8))), truth };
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
// The patches: a 12 × 16 grid over the cover, leaving a margin of 4% round it.
function patches(p) {
  const out = [];
  for (let j = 0; j < 16; j++) for (let i = 0; i < 12; i++) {
    const x0 = Math.floor(p.w * (0.04 + (0.92 * i) / 12)), x1 = Math.floor(p.w * (0.04 + (0.92 * (i + 1)) / 12)), y0 = Math.floor(p.h * (0.04 + (0.92 * j) / 16)), y1 = Math.floor(p.h * (0.04 + (0.92 * (j + 1)) / 16));
    const s = [0, 0, 0]; let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { for (let c = 0; c < 3; c++) s[c] += p.d[(y * p.w + x) * 3 + c]; n++; }
    out.push(s.map((v) => v / n));
  }
  return out;
}
const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const toPNG = (p) => ({ w: p.w, h: p.h, px: Uint8Array.from(p.d, (v) => { const c = Math.min(Math.max(v, 0), 1); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); }) });

export { rng, makePhone, makeRoom, capture, books, patches, lab, de2000, FINISH, uncurve };