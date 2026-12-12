// A book's number from the barcode on its back cover: the 13-digit EAN code, which for a book begins 978 or 979.
//
// The book lies at any turn, so the code may too, and it may be small: a module (the narrowest bar) down to a pixel
// and a half, where single bars are no longer black and single gaps no longer white.
// Where to look: bars are the one thing in a picture whose brightness changes strongly along one direction and not at
// all along the other. The picture is cut into small squares; squares that are like that, and agree with their
// neighbours on the direction, are gathered into patches. Print and ruled ornaments make patches too; they are told
// from a code only by reading them.
// How it is read: several scan lines are laid across each patch, at right angles to its bars. On a line a code is a
// busy stretch between two quiet white margins, 95 modules long, with the guard bars (bar-gap-bar) at both ends and
// gap-bar-gap-bar-gap in the middle. The three guards are looked for near where the stretch says they should be, and
// pin the modules down. Each digit is then not measured bar by bar (at this size no bar has a clean edge) but
// compared, as a whole stretch of brightness, with what each of its possible patterns would look like through a blur,
// its known neighbours included: a left digit always follows a bar and precedes a gap, a right digit the reverse.
// The comparison takes no notice of how bright or contrasty the place is, so uneven light does not matter, and it is
// made for several strengths of blur, of which the best fitting is kept. A line read backwards gives a set of
// patterns no code can have, so the turn sorts itself out.
// A price add-on (five digits beside the code) has no end or middle guards and is 47 modules long: it does not read.
// A reading is believed when its check digit is right and at least three lines give it, most of those that read
// anything, and no line gives another number with a right check digit. Otherwise it is handed back as unsure.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1, as in colour.js.

const CELL = 8;      // side of the squares the patches are made of
const STRIPED = 0.5; // share of a square's change in brightness that must lie along one direction
const BUSY = 1;      // and the least change, summed over the square and its neighbours, for it to count at all
const ALIKE = 0.9;   // neighbouring squares belong together if their directions differ by less than about 13°
const PATCHES = 12;  // patches tried, largest first
const LINES = 11;    // scan lines across a patch
const STEP = 0.5;    // pixels between the points of a scan line
const HALF = 2;      // a scan line gathers the picture this many pixels to either side, along the bars
const S = 4;         // points per module when a stretch is compared with a pattern
const QUIET = 4.5;   // modules of white a code needs on each side (the standard asks 7 and more)
const GAP = 5.5;     // modules of white never found inside a code (the widest gap is 4)
const GUARD = 0.5;   // how well the worst of the three guards must fit, 1 being perfectly
const FIT = 0.9;     // how well the twelve digits must fit on average
const AGREE = 3;     // lines that must give the same number
const SOFT = [0.12, 0.3, 0.5, 0.7, 0.9];   // strengths of blur tried, in modules

// The seven modules of each digit, 1 for a bar: as printed left of the middle (L), right of it (R, the same with bars
// and gaps exchanged) and the second left set (G, R backwards). Which left digits use G tells the first digit.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'].map((c) => [...c].map(Number));
const R = L.map((c) => c.map((b) => 1 - b)), G = R.map((c) => [...c].reverse());
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

// How bright a row of modules looks through a blur of sigma modules, at n points from the point `from` on, S points
// to the module; brought to mean nothing and length one, so that multiplying it point by point with a stretch of the
// picture treated the same says how alike the two are, from -1 to 1.
function look(modules, sigma, from, n) {
  const reach = Math.ceil(3 * sigma * S), out = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    let s = 0, ws = 0;
    for (let t = -reach; t <= reach; t++) {
      const k = Math.max(0, Math.min(modules.length * S - 1, from + j + t)), wt = Math.exp(-t * t / (2 * sigma * sigma * S * S));
      s += wt * (1 - modules[Math.floor(k / S)]); ws += wt;
    }
    out[j] = s / ws;
  }
  return level(out);
}
function level(a) {
  let mean = 0, len = 0;
  for (const v of a) mean += v / a.length;
  for (let j = 0; j < a.length; j++) { a[j] -= mean; len += a[j] * a[j]; }
  len = Math.sqrt(len);
  for (let j = 0; j < a.length; j++) a[j] = len > 1e-9 ? a[j] / len : 0;
  return a;
}
const alike = (a, b) => { let s = 0; for (let j = 0; j < a.length; j++) s += a[j] * b[j]; return s; };

// The guards with what is known to stand beside them: white before the first, a digit's opening gap after it; a
// digit's closing bar before the middle one and an opening bar after it; the mirror image at the end.
const START = look([0, 0, 1, 0, 1, 0], 0.4, 0, 6 * S), MIDDLE = look([1, 0, 1, 0, 1, 0, 1], 0.4, 0, 7 * S), END = look([0, 1, 0, 1, 0, 0], 0.4, 0, 6 * S);
// Each digit pattern between its neighbours, from half a module before it to half a module after.
const LOOKS = SOFT.map((sigma) => {
  const all = (set, before, after) => set.map((c) => look([before, ...c, after], sigma, S / 2, 8 * S));
  return { L: all(L, 1, 0), G: all(G, 1, 0), R: all(R, 0, 1) };
});

const sound = (digits) => [...digits].reduce((s, c, i) => s + c * (i % 2 ? 3 : 1), 0) % 10 === 0;

function lumMap(p) {
  const a = new Float32Array(p.w * p.h), d = p.d;
  for (let i = 0, k = 0; i < a.length; i++, k += 3) a[i] = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
  return a;
}
// Between four pixels, with pixel centres at half-integers; the caller keeps away from the border.
function between(a, w, x, y) {
  x -= 0.5; y -= 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + w] * (1 - fx) + a[i + w + 1] * fx) * fy;
}

// ---- Where to look. ----
// Patches of the picture striped in one direction, largest first: { u: the direction across the stripes, along and
// across: how far the patch reaches along u and at right angles to it, measured from the picture's corner }.
// For each square the changes in brightness from pixel to pixel are gathered as how strong they are along x, along y
// and both together, relative to the square's own brightness so that a dim corner counts like a bright one; from
// these follow the direction of strongest change and how much of all change lies along it. Each square is taken
// together with its eight neighbours, since one square of a large code may lie within a single bar.
function stripedPatches(a, w, h) {
  const cw = Math.floor(w / CELL), ch = Math.floor(h / CELL), n = cw * ch;
  if (cw < 3 || ch < 3) return [];
  const raw = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    let xx = 0, xy = 0, yy = 0, sum = 0;
    for (let y = Math.max(1, cy * CELL); y < Math.min(h - 1, (cy + 1) * CELL); y++) for (let x = Math.max(1, cx * CELL); x < Math.min(w - 1, (cx + 1) * CELL); x++) {
      const i = y * w + x, gx = a[i + 1] - a[i - 1], gy = a[i + w] - a[i - w];
      xx += gx * gx; xy += gx * gy; yy += gy * gy; sum += a[i];
    }
    const k = cy * cw + cx, bright = (sum / (CELL * CELL) + 0.02) ** 2;
    raw[0][k] = xx / bright; raw[1][k] = xy / bright; raw[2][k] = yy / bright;
  }
  const [xx, xy, yy] = raw.map((r) => {
    const out = new Float32Array(n);
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
      let s = 0;
      for (let j = Math.max(0, cy - 1); j <= Math.min(ch - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(cw - 1, cx + 1); i++) s += r[j * cw + i];
      out[cy * cw + cx] = s;
    }
    return out;
  });
  // A square counts if it is striped and not all but blank.
  const c2 = new Float32Array(n), s2 = new Float32Array(n), ok = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    const all = xx[k] + yy[k], one = Math.hypot(xx[k] - yy[k], 2 * xy[k]);
    if (all > BUSY && one > STRIPED * all) { ok[k] = 1; c2[k] = (xx[k] - yy[k]) / one; s2[k] = 2 * xy[k] / one; }
  }
  const patches = [];
  for (let seed = 0; seed < n; seed++) if (ok[seed]) {
    const cells = [seed]; ok[seed] = 0;
    for (let q = 0; q < cells.length; q++) {
      const k = cells[q], cx = k % cw, cy = (k - cx) / cw;
      for (let j = Math.max(0, cy - 1); j <= Math.min(ch - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(cw - 1, cx + 1); i++) {
        const o = j * cw + i;
        if (ok[o] && c2[o] * c2[k] + s2[o] * s2[k] > ALIKE) { ok[o] = 0; cells.push(o); }
      }
    }
    let sx = 0, sxy = 0, sy = 0;
    for (const k of cells) { sx += xx[k]; sxy += xy[k]; sy += yy[k]; }
    const turn = 0.5 * Math.atan2(2 * sxy, sx - sy), u = [Math.cos(turn), Math.sin(turn)], along = [Infinity, -Infinity], across = [Infinity, -Infinity];
    for (const k of cells) {
      const x = (k % cw + 0.5) * CELL, y = (Math.floor(k / cw) + 0.5) * CELL, p = x * u[0] + y * u[1], q = y * u[0] - x * u[1];
      along[0] = Math.min(along[0], p - CELL / 2); along[1] = Math.max(along[1], p + CELL / 2);
      across[0] = Math.min(across[0], q - CELL / 2); across[1] = Math.max(across[1], q + CELL / 2);
    }
    if (cells.length >= 6 && along[1] - along[0] >= 60) patches.push({ u, along, across, size: cells.length });
  }
  return patches.sort((p, q) => q.size - p.size).slice(0, PATCHES);
}

// ---- One scan line. ----
// The code on a line of brightness values, if there is one: { digits, sound: the check digit is right, fit, a, b:
// where its first bar begins and its last ends, counted in points of the line }; else null.
// A point is ink if it is clearly darker than the brightest thing near it. Every stretch of ink and short gaps that
// has white enough on both sides, measured in its own modules, is tried, both ways round.
function readLine(P, near) {
  const n = P.length, starts = [], ends = [];
  for (let i = 0, was = 0; i <= n; i++) {
    let ink = 0;
    if (i < n) {
      let hi = 0, lo = Infinity;
      for (let k = Math.max(0, i - near); k <= Math.min(n - 1, i + near); k++) { if (P[k] > hi) hi = P[k]; if (P[k] < lo) lo = P[k]; }
      ink = hi - lo > 0.15 * hi && P[i] < hi - 0.3 * (hi - lo) ? 1 : 0;
    }
    if (ink && !was) starts.push(i);
    if (was && !ink) ends.push(i);
    was = ink;
  }
  let best = null;
  for (let i = 0; i < starts.length; i++) for (let j = i, widest = 0; j < starts.length; j++) {
    if (j > i) widest = Math.max(widest, starts[j] - ends[j - 1]);
    const m = (ends[j] - starts[i]) / 95, before = i ? starts[i] - ends[i - 1] : Infinity, after = j + 1 < starts.length ? starts[j + 1] - ends[j] : Infinity;
    if (m * STEP > 12) break;
    if (m * STEP < 1.2 || widest > GAP * m || before < QUIET * m || after < QUIET * m) continue;
    for (const [from, to] of [[starts[i], ends[j]], [ends[j], starts[i]]]) {
      const r = decode(P, from, to);
      if (r && (!best || r.fit > best.fit)) best = r;
    }
  }
  return best;
}

// The code whose 95 modules run from point a to point b of the line (b before a for a code lying the other way).
function decode(P, a, b) {
  const m = (b - a) / 95, last = P.length - 1;
  // The line's brightness at n points from module x0 on, S to the module, levelled as the patterns are.
  const stretch = (where, x0, n) => {
    const out = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      const i = Math.max(0, Math.min(last - 1e-6, where(x0 + (j + 0.5) / S))), i0 = Math.floor(i);
      out[j] = P[i0] + (P[i0 + 1] - P[i0]) * (i - i0);
    }
    return level(out);
  };
  // Each guard is slid up to a module either way to where it fits best; further and it could land a bar pair off.
  const rough = (x) => a + m * x;
  const place = (guard, x0) => {
    let top = -1, shift = 0;
    for (let s = -1; s <= 1; s += 0.125) { const c = alike(stretch(rough, x0 + s, guard.length), guard); if (c > top) { top = c; shift = s; } }
    return [top, shift];
  };
  const [g0, s0] = place(START, -2), [g1, s1] = place(MIDDLE, 44), [g2, s2] = place(END, 91);
  if (Math.min(g0, g1, g2) < GUARD) return null;
  // The modules then run evenly from the first guard to the middle one and from there to the last.
  const xs = rough(s0), xc = rough(47.5 + s1), xe = rough(95 + s2);
  const fine = (x) => (x < 47.5 ? xs + (xc - xs) * x / 47.5 : xc + (xe - xc) * (x - 47.5) / 47.5);
  // Each digit's stretch, also a quarter module to either side; the pattern of a set that fits any of them best.
  const cuts = Array.from({ length: 12 }, (_, k) => [-1, 0, 1].map((s) => stretch(fine, (k < 6 ? 3 + 7 * k : 50 + 7 * (k - 6)) - 0.5 + s / S, 8 * S)));
  const pick = (k, set) => {
    let top = [-1, 0];
    for (const cut of cuts[k]) for (let d = 0; d < 10; d++) { const c = alike(cut, set[d]); if (c > top[0]) top = [c, d]; }
    return top;
  };
  let best = null;
  for (const looks of LOOKS) {
    const left = cuts.slice(0, 6).map((_, k) => ({ L: pick(k, looks.L), G: pick(k, looks.G) })), right = cuts.slice(6).map((_, k) => pick(k + 6, looks.R));
    // The first digit: the one whose mix of L and G patterns fits the six left digits best.
    const sums = FIRST.map((sets) => left.reduce((s, at, k) => s + at[sets[k]][0], 0)), first = sums.indexOf(Math.max(...sums));
    const fit = (sums[first] + right.reduce((s, r) => s + r[0], 0)) / 12;
    if (!best || fit > best.fit) best = { fit, digits: first + left.map((at, k) => at[FIRST[first][k]][1]).join('') + right.map((r) => r[1]).join('') };
  }
  return best.fit < FIT ? null : { ...best, sound: sound(best.digits), a: xs, b: xe };
}

// ---- One patch. ----
// Scan lines across the patch, a good way past its ends (a patch may be a part of a code only), and what they agree
// on: { digits, isbn, at, unsure }, or null if the patch does not read as a code.
function readPatch(a, w, h, { u: [ux, uy], along, across }) {
  const span = along[1] - along[0], reach = span / 2 + 30, near = Math.round(6 * Math.min(8, Math.max(1.5, span / 95)) / STEP);
  // The line at `off` across the patch, gathering `half` pixels to either side: its reading, and where in the picture
  // the code begins and ends on it.
  const lineAt = (off, half) => {
    let t0 = along[0] - reach, t1 = along[1] + reach;
    for (const [d, o, size] of [[ux, -uy * off, w], [uy, ux * off, h]]) {
      const lo = half + 1, hi = size - half - 1;
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return null; continue; }
      t0 = Math.max(t0, Math.min((lo - o) / d, (hi - o) / d)); t1 = Math.min(t1, Math.max((lo - o) / d, (hi - o) / d));
    }
    const n = Math.floor((t1 - t0) / STEP);
    if (!(n > 95 / STEP)) return null;
    const P = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const t = t0 + k * STEP, x = ux * t - uy * off, y = uy * t + ux * off;
      for (let j = -half; j <= half; j++) P[k] += between(a, w, x - uy * j, y + ux * j) / (2 * half + 1);
    }
    const r = readLine(P, near), point = (i) => [ux * (t0 + i * STEP) - uy * off, uy * (t0 + i * STEP) + ux * off];
    return r && { ...r, off, from: point(r.a), to: point(r.b) };
  };
  // LINES lines, evenly spread from `lo` on: those that read, and the number most of them give, one with a right check
  // digit before any other.
  const lay = (lo, gap) => {
    const got = [];
    for (let i = 0; i < LINES; i++) { const r = lineAt(lo + (i + 0.5) * gap, HALF); if (r) got.push(r); }
    const votes = (r) => got.filter((q) => q.digits === r.digits).length, top = got.length ? got.reduce((p, q) => ((q.sound - p.sound || votes(q) - votes(p)) > 0 ? q : p)) : null;
    return { got, gap, top, mine: got.filter((q) => q.digits === top.digits) };
  };
  // First across the whole patch, which may be far taller than the code in it; if a line reads with a right check
  // digit, again across just the lines that gave that number and a step beyond, so that the code has all the lines.
  // Another number with a right check digit anywhere in the patch counts against the reading either time.
  const rival = ({ got, top }) => got.some((q) => q.sound && q.digits !== top.digits);
  let laid = lay(across[0], (across[1] - across[0]) / LINES);
  const split = laid.top ? rival(laid) : false;
  if (laid.top?.sound) {
    const lo = laid.mine[0].off - laid.gap, again = lay(lo, (laid.mine[laid.mine.length - 1].off + laid.gap - lo) / LINES);
    if (again.top) laid = again;
  }
  const { got, gap, top, mine } = laid;
  if (!top || (!top.sound && got.length < AGREE)) return null;
  const unsure = !top.sound || mine.length < AGREE || mine.length * 2 < got.length || split || rival(laid);
  // The bars' ends: from the outermost agreeing line outwards, halving the step, on single rows of the picture.
  const edge = (r, way) => {
    for (let far = r.off + way * gap; Math.abs(far - r.off) > 1;) {
      const mid = (far + r.off) / 2, q = lineAt(mid, 0);
      if (q && q.digits === top.digits) r = q; else far = mid;
    }
    return r;
  };
  // In the code's own reading order: top left, top right, bottom right, bottom left. Read along u its top is the
  // side of the smaller `off`; read the other way, the larger.
  const forward = (top.to[0] - top.from[0]) * ux + (top.to[1] - top.from[1]) * uy > 0;
  const upper = edge(forward ? mine[0] : mine[mine.length - 1], forward ? -1 : 1), lower = edge(forward ? mine[mine.length - 1] : mine[0], forward ? 1 : -1);
  // The lines may lie a degree or two askew to the code, and then touch the bars' ends at one side only. Where the
  // lines met the first and the last bar gives the bars' true direction; the corners are put on those two bars, as
  // far up as the upper line got at either end and as far down as the lower one.
  const dx = lower.from[0] - upper.from[0] + lower.to[0] - upper.to[0], dy = lower.from[1] - upper.from[1] + lower.to[1] - upper.to[1], len = Math.hypot(dx, dy);
  const down = len > 1e-6 ? [dx / len, dy / len] : forward ? [-uy, ux] : [uy, -ux], depth = (q) => q[0] * down[0] + q[1] * down[1];
  const high = Math.min(depth(upper.from), depth(upper.to)), low = Math.max(depth(lower.from), depth(lower.to));
  const slid = (q, to) => [q[0] + down[0] * (to - depth(q)), q[1] + down[1] * (to - depth(q))];
  return { digits: top.digits, isbn: top.sound && /^97[89]/.test(top.digits), at: [slid(upper.from, high), slid(upper.to, high), slid(lower.to, low), slid(lower.from, low)], unsure };
}

// The barcode in a picture: { digits: 13 of them, isbn: begins 978 or 979 and the check digit is right, at: the bars'
// four corners [x, y] in the code's own reading order (top left, top right, bottom right, bottom left), unsure: the
// scan lines did not agree well enough to trust the digits }; null if none is found.
// The first patch that reads surely is the answer; failing that, an unsure reading, one with a right check digit
// before one without.
export function findBarcode(p) {
  const a = lumMap(p);
  let doubt = null;
  for (const patch of stripedPatches(a, p.w, p.h)) {
    const f = readPatch(a, p.w, p.h, patch);
    if (f && !f.unsure) return f;
    if (f && (!doubt || (sound(f.digits) && !sound(doubt.digits)))) doubt = f;
  }
  return doubt;
}
