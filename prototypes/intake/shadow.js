// Where a book's shadow falls on the board, worked out from where the lamps are.
//
// Beside a dark cover a book's own shadow on the grey board is as dark as the cover, so the far rim of the shadow
// looks like the book's edge. The box does not change between books, so the lamps are found once, at set-up, from the
// shadows of a few blocks of known size, and after that every shadow's rim can be told by where it lies.
//
// Everything here is in board millimetres: x and y on the board, z up from it. Pictures are not touched; whoever calls
// brings points already turned into millimetres.
//
// What is assumed:
// - the board is flat and is the plane z = 0;
// - a block or a book is a box with a flat, level top and upright sides, lying on the board: { x, y, turn, w, h, z }
//   is its middle, its turn in radians (anticlockwise seen with y up), its width along its own x, its height along its
//   own y, and its thickness. A curled cover or a rounded spine casts a slightly different shadow;
// - a lamp is a point [x, y, z], or, where a radius is given, a ball of that radius about that point shining evenly
//   (a ball looks like a disc of the same size from every place on the board, which is how a diffuser facing the board
//   looks from the board). Light bounced off the walls is left out: it softens shadows but does not move their rims.
//
// A box's corners go anticlockwise from the one at (-w/2, -h/2) of its own frame, and side k runs from corner k to
// corner k + 1: side 0 faces the box's own -y, side 1 its +x, side 2 its +y, side 3 its -x.

const SPREAD = 0.05; // the rays must differ in direction by at least this (sine of the widest angle between two)
const MISS = 2;      // a lamp is believed only if the shadows it predicts lie this near the ones seen (mm, RMS)
const STEPS = 8;     // rounds of refining a lamp's place; it settles in three or four
const MOST = 12;     // blocks shared out between two lamps at most (every way of sharing is tried)

const sub = (a, b) => a.map((v, k) => v - b[k]);
const dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The answer to three equations in three unknowns (m x = v), or null where they do not pin one down.
function solve3(m, v) {
  const det = dot(m[0], cross(m[1], m[2]));
  if (!(Math.abs(det) > 1e-12)) return null;
  const col = (k) => m.map((row, i) => row.map((a, j) => (j === k ? v[i] : a)));
  return [0, 1, 2].map((k) => { const c = col(k); return dot(c[0], cross(c[1], c[2])) / det; });
}

// Where a lamp throws the shadow of a point above the board.
const cast = (lamp, p) => { const k = p[2] / (lamp[2] - p[2]); return [p[0] + (p[0] - lamp[0]) * k, p[1] + (p[1] - lamp[1]) * k]; };

// The four corners of a box's foot on the board.
export function cornersOf(box) {
  const c = Math.cos(box.turn), s = Math.sin(box.turn);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const u = (i * box.w) / 2, v = (j * box.h) / 2; return [box.x + u * c - v * s, box.y + u * s + v * c]; });
}

// One side of a box: where it starts, its length, the direction along it and the direction straight out of the box.
function sideOf(box, side) {
  const c = cornersOf(box), a = c[side], b = c[(side + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return { a, len, t, n: [t[1], -t[0]] };
}

// Where one lamp is, from the shadows it throws.
// Each observation is { top: [x, y, z], shadow: [x, y] }: a point on a block's top edge and the place on the board
// where that point's shadow falls. The ray from each shadow through its top point passes through the lamp, so the lamp
// is where the rays meet. A first answer is the point nearest all the rays; it is then moved until the shadows it
// would throw lie as near as they can to the ones seen, which is the fair measure since the error is in the seeing.
// Gives { at: [x, y, z], miss, spread }: miss is how far, RMS in mm on the board, the predicted shadows lie from the
// seen ones; spread is the sine of the widest angle between two rays. Gives null where the lamp cannot be trusted:
// fewer than three pairs, a top point not above the board, rays too nearly parallel to say where they meet, a lamp
// that comes out no higher than the blocks, or a miss above maxMiss.
export function lampFrom(observations, { maxMiss = MISS } = {}) {
  if (observations.length < 3 || observations.some((o) => !(o.top[2] > 0))) return null;
  const rays = observations.map((o) => { const d = sub(o.top, [o.shadow[0], o.shadow[1], 0]), l = Math.hypot(...d); return d.map((v) => v / l); });
  let spread = 0;
  for (let i = 0; i < rays.length; i++) for (let j = 0; j < i; j++) spread = Math.max(spread, Math.hypot(...cross(rays[i], rays[j])));
  if (spread < SPREAD) return null;

  // The point nearest all the rays: each ray pulls only across its own direction.
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
  observations.forEach((o, i) => {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const w = (a === b ? 1 : 0) - rays[i][a] * rays[i][b]; m[a][b] += w; v[a] += w * o.top[b]; }
  });
  let at = solve3(m, v);

  // Moved until the predicted shadows fit the seen ones best (Gauss-Newton on the three coordinates).
  const tallest = Math.max(...observations.map((o) => o.top[2]));
  for (let step = 0; step < STEPS && at && at[2] > tallest; step++) {
    const jj = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], jr = [0, 0, 0];
    for (const o of observations) {
      const k = o.top[2] / (at[2] - o.top[2]), s = cast(at, o.top);
      for (let c = 0; c < 2; c++) {
        const row = [c === 0 ? -k : 0, c === 1 ? -k : 0, (-(o.top[c] - at[c]) * k) / (at[2] - o.top[2])], r = s[c] - o.shadow[c];
        for (let a = 0; a < 3; a++) { jr[a] -= row[a] * r; for (let b = 0; b < 3; b++) jj[a][b] += row[a] * row[b]; }
      }
    }
    const move = solve3(jj, jr);
    at = move && at.map((x, k) => x + move[k]);
  }
  if (!at || !(at[2] > tallest)) return null;
  const miss = Math.sqrt(observations.reduce((s, o) => { const p = cast(at, o.top); return s + (p[0] - o.shadow[0]) ** 2 + (p[1] - o.shadow[1]) ** 2; }, 0) / observations.length);
  return miss <= maxMiss ? { at, miss, spread } : null;
}

// Two lamps, from top points that each show two shadows without saying which lamp threw which.
// Each observation is { top: [x, y, z], shadows: [[x, y], [x, y]] }, the two in any order. Every way of sharing the
// shadows out between two lamps is tried, and the answer is given only when exactly one way lets both lamps fit
// within maxMiss; where none does, or where a second way fits as well, nothing can be said and null is returned.
// Gives the two lamps as lampFrom gives them, the first being the one that threw the first observation's first shadow.
export function twoLampsFrom(observations, { maxMiss = MISS } = {}) {
  const n = observations.length;
  if (n < 3 || n > MOST) return null;
  let found = null;
  for (let way = 0; way < 1 << (n - 1); way++) {
    const share = (which) => observations.map((o, i) => ({ top: o.top, shadow: o.shadows[i > 0 && (way >> (i - 1)) & 1 ? 1 - which : which] }));
    const lamps = [lampFrom(share(0), { maxMiss }), lampFrom(share(1), { maxMiss })];
    if (!lamps[0] || !lamps[1]) continue;
    if (found) return null;
    found = lamps;
  }
  return found;
}

// The outline of the shadow one point lamp throws on the board, the box's own foot included: the box's top as the
// lamp throws it onto the board, joined with the foot. A convex polygon [[x, y], ...], anticlockwise. Null where the
// lamp is not above the box's top.
export function shadowOf(box, lamp) {
  if (!(lamp[2] > box.z)) return null;
  const foot = cornersOf(box), pts = [...foot, ...foot.map((c) => cast(lamp, [c[0], c[1], box.z]))].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // The convex hull: along the bottom from left to right, then back along the top.
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (p[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (p[0] - out.at(-2)[0]) <= 1e-9) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(pts), ...half(pts.reverse())];
}

// How far outside one side of a box each lamp's shadow reaches.
// For each lamp, { rim, inner, outer, span } in mm, or null where the lamp (less its radius) is not above the box's
// top. rim is the distance, straight out from the foot of the side, to the shadow's rim as a point lamp throws it; 0
// where the lamp lights that side. With a radius the rim is soft: the board is fully dark out to inner, clears between
// inner and outer, and is fully lit beyond outer (with no radius both equal rim). span is the stretch along the side,
// in mm from its first corner, where the rim runs parallel to the side at these distances: it is the side's top edge
// thrown onto the board, so it is slid along and a little longer than the side; outside it the shadow's outline cuts
// back slantwise to the foot's corners, and inner and outer hold only well inside it.
// A brightness edge found at about rim outside a side (anywhere from inner to outer) is the shadow's, not the book's.
export function rimBeside(box, lamps, side, radius = 0) {
  const { a, len, t, n } = sideOf(box, side);
  return lamps.map((lamp) => {
    const up = lamp[2] - box.z;
    if (!(up > radius)) return null;
    // How far the lamp stands behind the side's line (on the box's side of it), and the shadow's stretch for that.
    const back = (a[0] - lamp[0]) * n[0] + (a[1] - lamp[1]) * n[1], grow = box.z / up, along = (a[0] - lamp[0]) * t[0] + (a[1] - lamp[1]) * t[1];
    // Seen along the side, the ball is a disc and the top edge a point: the rim's limits are the two lines from the
    // edge that just touch the disc.
    const lean = Math.atan2(back, up), half = Math.asin(radius / Math.hypot(back, up));
    return {
      rim: Math.max(back * grow, 0),
      inner: Math.max(box.z * Math.tan(lean - half), 0),
      outer: Math.max(box.z * Math.tan(lean + half), 0),
      span: [along * grow, len + (along + len) * grow],
    };
  });
}

// The thickness of a box whose shadow from a point lamp reaches rim mm outside one of its sides: rimBeside turned
// round. Only the box's foot is used. Null where the lamp does not stand behind that side (it lights it, so there is
// no shadow to measure) or the rim is not a distance. A thin book far from the lamp has a short shadow, so a small
// error in the rim is a larger one in the thickness: by the lamp's height over how far it stands behind the side.
export function thicknessFromShadow(box, lamp, side, rim) {
  const { a, n } = sideOf(box, side), back = (a[0] - lamp[0]) * n[0] + (a[1] - lamp[1]) * n[1];
  if (!(back > 0) || !(rim >= 0)) return null;
  return (rim * lamp[2]) / (back + rim);
}
