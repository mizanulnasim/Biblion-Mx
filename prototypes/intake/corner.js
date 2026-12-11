// The corner stop: a low L-shaped stop fixed on the board, which a book may be pushed into for the lying photos.
//
// A book lying free has all four of its sides found by the camera. A book pushed into the stop has two of its sides
// where the stop's faces are, and those were measured once, at set-up; only the two far sides are left to the camera,
// and the size is measured from the stop to them. A book may be placed either way, so the first thing asked of every
// lying photo is whether the book lies against both faces, one, or none.
//
// Everything here is in board millimetres, on the board itself (the plane z = 0); a point is [x, y]. Pictures and
// cameras are not touched.
//
// What the caller must do first: the stop's faces are measured at board level, while a book's top is at the book's
// thickness above it. The top corners as the camera finds them must be brought straight down to the board (through
// the camera, at the book's height) before they are given here. Corners left at the height they were seen at lie
// further from the middle of the picture than the book does, and a book in the stop would seem to stand off it.
//
// What is assumed:
// - the stop does not move after set-up, and its two inner faces are straight and upright;
// - the faces need not meet at exactly 90°, but a book with square corners touches both faces of a stop that is
//   off square along one face only: over a side of 200 mm, one degree opens a gap of 3.5 mm at the other;
// - a book's four top corners go round the book, either way, from any corner. Side k runs from corner k to
//   corner k + 1, and the width is taken along the first side, as the measuring does for a book lying free.
//
// What touches the stop is the outermost part of the book. On a hardcover the boards overhang the page block, so
// it is the edge of the cover that meets the face; a book thicker than the stop is high meets it with its lower
// cover, and a rounded spine with the roundest part of its back. The size measured from the stop is therefore the
// size of the cover, the largest the book is across, which is the size a parcel needs. It is not the size of the
// page block. Where the upper cover does not lie straight above the lower one (a book that leans, a cocked spine),
// the near sides as found stand off the faces by that much, and this cannot be told here from an error of the
// finding.

const FEW = 3;     // a face needs at least this many points that agree
const RUN = 100;   // and they must run at least this far along it (mm): a short run does not fix a direction
const MISS = 1;    // the points of a face must lie this near their line (mm, RMS), or the face is not straight
const BAD = 4;     // a point is left out when it lies further from the line than this many times the usual miss,
const FINE = 0.2;  // the usual miss being taken as no smaller than this (mm)
const ENDS = 30;   // lines through pairs of points are tried from about this many points of a face at most
const LEAST = 80;  // the faces must meet at an angle between these (degrees)
const MOST = 100;
const OVER = 5;    // a face's points may pass the corner by this much (mm) and no more: an L, not a cross
const TURN = 2.5;  // a side lies against a face only if it is parallel to it within this (degrees)
const SLACK = 3;   // and no further from it than this at either end (mm), unless the caller says otherwise

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const degrees = (rad) => (rad * 180) / Math.PI;
const isPoint = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const median = (list) => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// The least-squares line through points (the misses counted square to the line): a point on it and its direction.
function lineThrough(pts) {
  const n = pts.length, at = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  let xx = 0, xy = 0, yy = 0;
  for (const p of pts) { const d = sub(p, at); xx += d[0] * d[0]; xy += d[0] * d[1]; yy += d[1] * d[1]; }
  const a = Math.atan2(2 * xy, xx - yy) / 2;
  return { at, t: [Math.cos(a), Math.sin(a)] };
}

// How far a point lies from a line, to one side (+) or the other (-).
const off = (line, p) => cross(line.t, sub(p, line.at));

// One face's line from the points measured along it. A first line is the one through two of the points that the
// rest lie nearest (by the middle miss, so that a few bad points do not pull it); the points that agree with it are
// then fitted by least squares, twice, the usual miss being judged afresh from the fitted line.
// Gives { at, t, kept, miss, dropped } or { why }.
function faceFrom(pts, name, minRun) {
  if (!Array.isArray(pts) || !pts.every(isPoint)) return { why: `${name}: its points are not points` };
  if (pts.length < FEW) return { why: `${name}: ${pts.length} points, at least ${FEW} are needed` };
  const step = Math.ceil(pts.length / ENDS);
  let line = null, usual = Infinity;
  for (let i = 0; i < pts.length; i += step) for (let j = i + step; j < pts.length; j += step) {
    const d = sub(pts[j], pts[i]), len = Math.hypot(d[0], d[1]);
    if (!(len > 0)) continue;
    const tried = { at: pts[i], t: [d[0] / len, d[1] / len] }, m = median(pts.map((p) => Math.abs(off(tried, p))));
    if (m < usual) { usual = m; line = tried; }
  }
  if (!line) return { why: `${name}: its points are all in one place` };
  let kept = pts;
  for (let round = 0; round < 2; round++) {
    const near = BAD * Math.max(1.4826 * median(pts.map((p) => Math.abs(off(line, p)))), FINE);
    kept = pts.filter((p) => Math.abs(off(line, p)) <= near);
    if (kept.length < FEW) return { why: `${name}: only ${kept.length} of its points agree, at least ${FEW} are needed` };
    line = lineThrough(kept);
  }
  const miss = Math.sqrt(kept.reduce((s, p) => s + off(line, p) ** 2, 0) / kept.length);
  if (miss > MISS) return { why: `${name}: its points do not lie on a line (${miss.toFixed(1)} mm off)` };
  const along = kept.map((p) => dot(sub(p, line.at), line.t)), run = Math.max(...along) - Math.min(...along);
  if (run < minRun) return { why: `${name}: its points run ${run.toFixed(0)} mm, at least ${minRun} mm are needed to fix a line` };
  return { ...line, kept, miss, dropped: pts.length - kept.length };
}

// The stop, from points measured along its two inner faces at set-up: points is [first face's, second face's], each
// a list of board points [x, y] lying roughly on a line, the more of the face's length they cover the better.
// Gives { ok: true, corner, angle, faces } where corner is where the two lines meet, angle is the angle between the
// faces in degrees, and each face is { along, into, reach, miss, used, dropped }:
//   along   the direction of the face, away from the corner (a unit vector); the face's line is corner + s * along;
//   into    the direction square to the face, towards where a book lies (a unit vector);
//   reach   how far from the corner the points went (mm): the face is known to be there at least that far;
//   miss    how far the points used lie from the line (mm, RMS); used and dropped count the points.
// Gives { ok: false, why } where the stop cannot be trusted: a face with too few points, points that do not agree on
// a line, a run too short to fix a line, faces that cross instead of meeting in a corner, or an angle under 80° or
// over 100°.
export function stopFrom(points, { minRun = RUN } = {}) {
  if (!Array.isArray(points) || points.length !== 2) return { ok: false, why: 'two lists of points are needed, one for each face' };
  const [a, b] = points.map((pts, k) => faceFrom(pts, k ? 'second face' : 'first face', minRun));
  if (a.why || b.why) return { ok: false, why: a.why || b.why };
  const d = cross(a.t, b.t);
  if (Math.abs(d) < 1e-9) return { ok: false, why: 'the two faces run the same way' };
  const s = cross(sub(b.at, a.at), b.t) / d, corner = [a.at[0] + s * a.t[0], a.at[1] + s * a.t[1]];

  const arms = [a, b].map((line) => {
    const mid = line.kept.reduce((m, p) => m + dot(sub(p, corner), line.t), 0) / line.kept.length;
    const along = mid < 0 ? [-line.t[0], -line.t[1]] : line.t, far = line.kept.map((p) => dot(sub(p, corner), along));
    return { along, reach: Math.max(...far), back: Math.min(...far), miss: line.miss, used: line.kept.length, dropped: line.dropped };
  });
  if (arms.some((arm) => arm.back < -OVER)) return { ok: false, why: 'the faces cross instead of meeting in a corner' };
  const angle = degrees(Math.acos(Math.max(-1, Math.min(1, dot(arms[0].along, arms[1].along)))));
  if (angle < LEAST || angle > MOST) return { ok: false, why: `the faces meet at ${angle.toFixed(1)}°, outside ${LEAST}° to ${MOST}°` };

  const faces = arms.map(({ along, reach, miss, used, dropped }, k) => {
    const other = arms[1 - k].along, side = Math.sign(cross(along, other));
    return { along, into: [-along[1] * side, along[0] * side], reach, miss, used, dropped };
  });
  return { ok: true, corner, angle, faces };
}

// A book's four top corners, checked: four points going round a shape with no dents. Gives a reason, or nothing.
function wrong(quad) {
  if (!Array.isArray(quad) || quad.length !== 4 || !quad.every(isPoint)) return 'a book needs four corners, each a point';
  const turns = quad.map((p, k) => cross(sub(quad[(k + 1) % 4], p), sub(quad[(k + 2) % 4], quad[(k + 1) % 4])));
  return turns.every((v) => v > 0) || turns.every((v) => v < 0) ? '' : 'the four corners do not go round the book';
}

// How one side of a book lies to one face: its turn from the face (degrees, 0 to 90) and how far each of its ends
// stands from the face (mm; + towards where a book lies, - into the stop, which only an error of finding can give).
function sideTo(stop, face, quad, k) {
  const p = quad[k], q = quad[(k + 1) % 4], d = sub(q, p), sine = Math.abs(cross(d, face.along)) / Math.hypot(d[0], d[1]);
  const ends = [p, q].map((c) => dot(sub(c, stop.corner), face.into)), span = [p, q].map((c) => dot(sub(c, stop.corner), face.along));
  return { side: k, turn: degrees(Math.asin(Math.min(1, sine))), ends, miss: Math.max(...ends.map(Math.abs)), span };
}

// Whether a book lies against the stop. quad is the book's four top corners brought down to the board (see the top
// of this file), slack is how far a side may stand from a face and still count as lying against it (mm).
// A side lies against a face when it is parallel to it within 2.5°, both its ends are within slack of it, the book
// is on the face's own side of it, and the side is beside the stretch of the face that was measured.
// Gives { ok: true, which, sides, faces }:
//   which   'both', 'one' or 'none';
//   sides   for each face, the book's side lying against it, or null;
//   faces   for each face, { lies, side, turn, ends, miss }: the book's side that comes nearest to lying against it
//           (of the two sides that run most nearly its way, the nearer), its turn from the face in degrees, how far
//           each of its ends stands from the face, and the larger of those two without its sign: the miss.
// Gives { ok: false, why } for corners that are not a book's.
export function against(stop, quad, slack = SLACK) {
  const why = wrong(quad);
  if (why) return { ok: false, why };
  const middle = [0, 1].map((i) => quad.reduce((s, p) => s + p[i], 0) / 4);
  const faces = stop.faces.map((face) => {
    const all = [0, 1, 2, 3].map((k) => sideTo(stop, face, quad, k));
    const pair = all[0].turn + all[2].turn <= all[1].turn + all[3].turn ? [all[0], all[2]] : [all[1], all[3]];
    const { side, turn, ends, miss, span } = pair[0].miss <= pair[1].miss ? pair[0] : pair[1];
    const inside = dot(sub(middle, stop.corner), face.into) > 0, beside = Math.max(...span) > 0 && Math.min(...span) < face.reach;
    return { lies: turn <= TURN && miss <= slack && inside && beside, side, turn, ends, miss };
  });
  const sides = faces.map((f) => (f.lies ? f.side : null)), count = faces.filter((f) => f.lies).length;
  return { ok: true, which: ['none', 'one', 'both'][count], sides, faces };
}

// The angle of a book at one of its corners, in degrees.
function angleAt(quad, k) {
  const a = sub(quad[(k + 3) % 4], quad[k]), b = sub(quad[(k + 1) % 4], quad[k]);
  return degrees(Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]))))));
}

// The size of a book that lies against both faces, measured from the stop. Each far side is measured from the face
// across the book from it, at the far side's two ends, straight out from the face. The two near sides as the camera
// found them take no part in the size.
// Gives { ok: true, W, H, square, check }:
//   W, H    { ends, mean, most, differ, at, side, face }: how far the far side's two ends stand from the face (mm),
//           their mean, the larger (the one for a parcel), how much they differ (a hand-bound book is not a true
//           rectangle: 5 to 8 mm can be the book's own), the two corners they were taken at, the far side and the
//           face it was measured from. W is the measure along the book's first side and its third, H the other;
//   square  { angle, off }: the book's angle at the corner furthest from the stop, and how far that is from 90°.
//           The stop's own angle is in stop.angle;
//   check   for each face, { face, side, ends, worst }: how far the near side as found stands from the face. The
//           side is at the face, so this is what the finding itself is out by on this photo: a check of the
//           measuring that costs nothing.
// Gives { ok: false, why, which } where the book does not lie against both faces, or the corners are not a book's.
export function sizeAgainst(stop, quad, slack = SLACK) {
  const lie = against(stop, quad, slack);
  if (!lie.ok) return lie;
  if (lie.which !== 'both') return { ok: false, why: `the book lies against ${lie.which === 'one' ? 'one face only' : 'neither face'}`, which: lie.which };
  const size = {};
  stop.faces.forEach((face, f) => {
    const far = (lie.sides[f] + 2) % 4, at = [far, (far + 1) % 4], ends = at.map((k) => dot(sub(quad[k], stop.corner), face.into));
    size[far % 2 ? 'W' : 'H'] = { ends, mean: (ends[0] + ends[1]) / 2, most: Math.max(...ends), differ: Math.abs(ends[0] - ends[1]), at, side: far, face: f };
  });
  const [a, b] = lie.sides, furthest = (((a + 1) % 4 === b ? b : a) + 2) % 4, angle = angleAt(quad, furthest);
  const check = lie.faces.map((f, k) => ({ face: k, side: f.side, ends: f.ends, worst: f.miss }));
  return { ok: true, W: size.W, H: size.H, square: { angle, off: angle - 90 }, check };
}
