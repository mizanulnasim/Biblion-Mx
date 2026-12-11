// Hand signs shown to the camera over the bare board, read by shape alone.
//
// The worker's hands are busy with books, so commands are spoken or shown (owner's decision). A sign is an open hand
// with one to five fingers raised and spread, or a fist, brought in over the bare board from any edge, laid flat or
// held a little above it, and kept still for about half a second. Then the hand goes away again; only after the
// board has been seen without a hand can the next sign be given.
//
// How a picture is read. Whatever differs from the picture of the empty board is a thing on the board. A shadow
// differs too, but only by being darker, all three colours alike; skin of any tone, cloth and gloves change the colour
// or are much darker or lighter. (A glove or sleeve of the board's own grey is not seen, and then no hand is found.)
// A hand is one thing that reaches the picture's border at one place, the arm, with nothing else on the board.
// Going from its far end back towards the border, the widest round place met before the thing narrows again is the
// palm (the wrist is the narrowing); R is the radius of the largest circle that fits there. Circles of a few sizes
// round the palm's centre are then walked: each crosses the arm once, and besides that only fingers, which are
// narrow. A count is sure when two circles further out agree on it. A book in the hand makes the round place too
// large, or the circles cross something far wider than a finger, or corners that end before the outer circle: no hand.
// Nothing here knows what skin looks like, and nothing is learnt.
//
// Wrong commands are worse than none, so every doubt ends in null or in sure: false, and the worker shows the sign
// again or says it.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1, as in colour.js. The whole board is taken to
// fill the picture: 420 mm across its width.

// What each count of raised fingers means (fist first). Counts next to each other are the likeliest to be mistaken
// for one another on a real hand, so the two that undo the least ("next", "retake") and the two that both step back
// ("again", "back") sit side by side, and the fist, which a small round thing in the hand can pass for, only pauses.
export const SIGNS = ['pause', 'next', 'retake', 'again', 'back', 'done'];

const BOARD = 420;      // mm across the picture's width
const STEP = 2;         // the picture is read in squares of this many pixels
const TINT = 0.14;      // colours changed unevenly by this share: not a shadow
const DARK = 0.45;      // darker than this share of the board, or
const LIGHT = 1.3;      // lighter than this: not a shadow, and not the bulbs drifting
const BLACK = 0.02;     // where the empty board is darker than this (a light trap) nothing can be told
const OTHER = 300;      // mm²: a second thing of this size on the board means no sign
const LEAST = 2500;     // mm²: a hand with its arm is larger than this
const PALM = [26, 62];  // mm: the palm's R, small hand on the board to large hand held above it
const FIST = 55;        // mm: a fist's R at most; a larger round thing is something carried
const WRIST = 0.88;     // the thing has narrowed to this share of its widest: the palm is behind us
const ARM = [0.6, 3];   // the arm's width where it leaves the palm, in R
const FINGER = [0.22, 0.8]; // a finger's width, in R
const NEAR = 1.4, COUNT = 1.6, AGREE = 1.85, FAR = 3.6; // the circles, in R: palm's rim, two counts, beyond any fingertip
const LUMP = 1.3;       // on the nearest circle fingers may still be joined at the root, but nothing is wider than this
const HOLD = 5;         // frames a sign must be held (half a second at 10 a second)
const GONE = 3;         // frames without a hand before a new sign can be given
const STILL = 20;       // pixels the palm may wander while held (14 mm in a 600-wide picture)

// Which squares hold a thing: 1 where the picture differs from the empty board by more than a shadow could, with
// lone squares of noise voted away by their eight neighbours.
function things(p, empty, gw, gh) {
  const raw = new Uint8Array(gw * gh), out = new Uint8Array(gw * gh), a = p.d, b = empty.d, row = p.w * 3, r = [0, 0, 0];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = (y * STEP * p.w + x * STEP) * 3;
    let dark = 0;
    for (let c = 0; c < 3; c++) {
      const e = b[i + c] + b[i + 3 + c] + b[i + row + c] + b[i + row + 3 + c];
      dark += e;
      r[c] = (a[i + c] + a[i + 3 + c] + a[i + row + c] + a[i + row + 3 + c]) / (e + 1e-6);
    }
    if (dark < BLACK * 12) continue;
    const m = (r[0] + r[1] + r[2]) / 3, lo = Math.min(r[0], r[1], r[2]), hi = Math.max(r[0], r[1], r[2]);
    if (m < DARK || m > LIGHT || hi - lo > TINT * m) raw[y * gw + x] = 1;
  }
  for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
    const i = y * gw + x;
    if (raw[i - gw - 1] + raw[i - gw] + raw[i - gw + 1] + raw[i - 1] + raw[i] + raw[i + 1] + raw[i + gw - 1] + raw[i + gw] + raw[i + gw + 1] >= 5) out[i] = 1;
  }
  return out;
}

// All squares joined to the one at start (sideways and up and down, not cornerwise) are given the mark; how many.
function flood(map, w, h, start, mark, stack) {
  let n = 0, top = 0;
  const from = map[start];
  stack[top++] = start; map[start] = mark;
  while (top) {
    const i = stack[--top], x = i % w;
    n++;
    if (x > 0 && map[i - 1] === from) { map[i - 1] = mark; stack[top++] = i - 1; }
    if (x < w - 1 && map[i + 1] === from) { map[i + 1] = mark; stack[top++] = i + 1; }
    if (i >= w && map[i - w] === from) { map[i - w] = mark; stack[top++] = i - w; }
    if (i < w * (h - 1) && map[i + w] === from) { map[i + w] = mark; stack[top++] = i + w; }
  }
  return n;
}

// How far each square of a shape (1) is from the nearest square outside it, exactly: first up and down each column,
// then along each row the nearest of the columns' answers (the lowest of a row of parabolas).
function depth(shape, w, h) {
  const g = new Float32Array(w * h), out = new Float32Array(w * h), v = new Int32Array(w), z = new Float32Array(w + 1), f = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    for (let y = 0, d = 0; y < h; y++) g[y * w + x] = d = shape[y * w + x] ? d + 1 : 0;
    for (let y = h - 1, d = 0; y >= 0; y--) { d = shape[y * w + x] ? d + 1 : 0; if (d < g[y * w + x]) g[y * w + x] = d; }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x] ** 2;
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < w; q++) {
      let s;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0);
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < w; q++) { while (z[k + 1] < q) k++; out[y * w + q] = Math.sqrt((q - v[k]) ** 2 + f[v[k]]); }
  }
  return out;
}

// What a circle of radius r round (cx, cy) crosses: the stretch that holds the direction to the arm's entry, and the
// widths of all the other stretches, measured along the circle. null when the circle never leaves the shape.
function crossings(shape, w, h, cx, cy, r, toArm) {
  const n = Math.max(24, Math.ceil(2 * Math.PI * r)), unit = 2 * Math.PI * r / n, on = new Uint8Array(n), others = [];
  let gap = -1, arm = 0;
  for (let k = 0; k < n; k++) {
    const x = Math.round(cx + r * Math.cos(2 * Math.PI * k / n)), y = Math.round(cy + r * Math.sin(2 * Math.PI * k / n));
    if (x >= 0 && x < w && y >= 0 && y < h && shape[y * w + x]) on[k] = 1; else gap = k;
  }
  if (gap < 0) return null;
  const at = ((Math.round(toArm / (2 * Math.PI) * n) % n) + n) % n;
  for (let k = 1, len = 0, held = false; k <= n; k++) {
    const j = (gap + k) % n;
    if (on[j]) { len++; held ||= j === at; } else if (len) { if (held) arm = len * unit; else others.push(len * unit); len = 0; held = false; }
  }
  return { arm, others };
}

// A hand over the bare board: { fingers: 0..5, edge: the border the arm crosses, palm: [x, y] in pixels, sure }, or
// null when what is there is not a hand alone (nothing, a book, a book in a hand, a hand beside a book). sure: false
// means a hand whose fingers could not be counted beyond doubt.
export function handIn(p, empty) {
  const gw = Math.floor(p.w / STEP), gh = Math.floor(p.h / STEP), mm = BOARD / p.w * STEP, map = things(p, empty, gw, gh), stack = new Int32Array(gw * gh);
  // The largest thing is marked 2, and must be the only one of any size.
  let big = 0, at = -1, rest = 0;
  for (let i = 0; i < map.length; i++) if (map[i] === 1) {
    const n = flood(map, gw, gh, i, 3, stack);
    if (n > big) { rest = Math.max(rest, big); big = n; at = i; } else rest = Math.max(rest, n);
  }
  if (big * mm * mm < LEAST || rest * mm * mm >= OTHER) return null;
  flood(map, gw, gh, at, 2, stack);

  // Where it reaches the border: one place only, and the side that holds most of it is the edge.
  const round = 2 * (gw + gh), met = new Uint8Array(round), sides = [0, 0, 0, 0];
  let x0 = gw, y0 = gh, x1 = 0, y1 = 0, ex = 0, ey = 0, touching = 0;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (map[y * gw + x] === 2) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    const near = Math.min(y, gw - 1 - x, gh - 1 - y, x);
    if (near > 1) continue;
    const side = near === y ? 0 : near === gw - 1 - x ? 1 : near === gh - 1 - y ? 2 : 3;
    met[[x, gw + y, gw + gh + gw - 1 - x, 2 * gw + gh + gh - 1 - y][side]] = 1;
    sides[side]++; ex += x; ey += y; touching++;
  }
  if (!touching) return null;
  let places = 0;
  for (let t = 0, clear = 6; t < 2 * round; t++) if (met[t % round]) { if (clear >= 6 && t >= round) places++; clear = 0; } else clear++;
  if (places !== 1) return null;
  ex /= touching; ey /= touching;

  // The thing alone, cut out with a margin of one square, its holes filled (a watch face, a pale nail, a title band).
  const w = x1 - x0 + 3, h = y1 - y0 + 3, shape = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (map[y * gw + x] === 2) shape[(y - y0 + 1) * w + x - x0 + 1] = 1;
  flood(shape, w, h, 0, 2, stack);
  for (let i = 0; i < shape.length; i++) shape[i] = shape[i] === 2 ? 0 : 1;
  ex += 1 - x0; ey += 1 - y0;

  // The palm: from the far end towards the border, in bands of two squares, the deepest place before the wrist.
  const deep = depth(shape, w, h), bands = new Int32Array(Math.ceil(Math.hypot(w, h) / 2) + 1).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, k = Math.floor(Math.hypot(x - ex, y - ey) / 2);
    if (shape[i] && (bands[k] < 0 || deep[i] > deep[bands[k]])) bands[k] = i;
  }
  let centre = -1;
  for (let k = bands.length - 1; k >= 0; k--) {
    if (bands[k] < 0) continue;
    if (centre < 0 || deep[bands[k]] > deep[centre]) centre = bands[k];
    else if (deep[centre] * mm >= PALM[0] && deep[bands[k]] < WRIST * deep[centre]) break;
  }
  const R = deep[centre], cx = centre % w, cy = Math.floor(centre / w);
  if (R * mm < PALM[0] || R * mm > PALM[1]) return null;

  // The circles round the palm.
  const toArm = Math.atan2(ey - cy, ex - cx), ring = (k) => crossings(shape, w, h, cx, cy, k * R, toArm);
  const near = ring(NEAR), count = ring(COUNT), agree = ring(AGREE), far = ring(FAR);
  if (!near || !count || !agree || !far) return null;
  if (near.arm < ARM[0] * R || near.arm > ARM[1] * R || near.others.some((v) => v > LUMP * R) || far.others.length) return null;
  const finger = (v) => v >= FINGER[0] * R && v <= FINGER[1] * R;
  if (!count.others.every(finger) || !agree.others.every(finger)) return null;
  const fingers = count.others.length;
  if (fingers > 5) return null;
  // Sure: both circles count the same, nothing at the palm's rim ends short of the fingers' circle, and a fist is
  // bare all round and no larger than a fist.
  const sure = agree.others.length === fingers && near.others.length <= fingers && (fingers > 0 || R * mm <= FIST);
  return { fingers, edge: ['top', 'right', 'bottom', 'left'][sides.indexOf(Math.max(...sides))], palm: [(cx + x0 - 0.5) * STEP, (cy + y0 - 0.5) * STEP], sure };
}

// The sign shown, from the readings of the latest frames (what handIn gave for each, oldest first): given at the
// frame where the same sure reading (same count, same edge, the palm in one place) has just been held for `hold`
// frames, and at no other frame, so the caller may ask after every frame. One sign per visit of the hand: after a
// sign, or at the start of the list, `gone` frames in a row without a hand must pass before another can be given, so
// a frame lost in the middle of a long hold does not give the command twice. Keep the list longer than a hold.
// { sign: one of SIGNS, fingers, edge } or null.
export function signOver(frames, { hold = HOLD, gone = GONE, still = STILL } = {}) {
  let ready = false, away = 0, held = 0, first = null, given = -1;
  for (const [i, r] of frames.entries()) {
    if (!r) { held = 0; if (++away >= gone) ready = true; continue; }
    away = 0;
    if (!r.sure) { held = 0; continue; }
    if (held && r.fingers === first.fingers && r.edge === first.edge && Math.hypot(r.palm[0] - first.palm[0], r.palm[1] - first.palm[1]) <= still) held++;
    else { held = 1; first = r; }
    if (held === hold && ready) { ready = false; given = i; }
  }
  return frames.length && given === frames.length - 1 ? { sign: SIGNS[first.fingers], fingers: first.fingers, edge: first.edge } : null;
}
