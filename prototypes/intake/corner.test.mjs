// node --test corner.test.mjs : made-up stops and books on a board, all in millimetres.
import test from 'node:test'; import assert from 'node:assert/strict';
import { stopFrom, against, sizeAgainst } from './corner.js';

function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
const rad = (deg) => (deg * Math.PI) / 180;
const dir = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];

// The points measured along a stop's two faces: the stop's corner, the way its first face runs, the angle to its
// second, and where along each face the points were taken; each point is off its face by noise (mm).
function measured(corner, turn, angle, { from = 10, to = 210, count = 9, noise = 0, r = null } = {}) {
  return [turn, turn + angle].map((deg) => {
    const t = dir(deg), n = [-t[1], t[0]];
    return Array.from({ length: count }, (_, i) => {
      const s = from + ((to - from) * i) / (count - 1), e = noise ? noise * gauss(r) : 0;
      return [corner[0] + s * t[0] + e * n[0], corner[1] + s * t[1] + e * n[1]];
    });
  });
}

// A point given in the stop's own frame (u along the first face, v along the second), on the board.
const CORNER = [-180, -240], TURN = 7;
const onBoard = ([u, v], angle = 90) => { const a = dir(TURN), b = dir(TURN + angle); return [CORNER[0] + u * a[0] + v * b[0], CORNER[1] + u * a[1] + v * b[1]]; };
const STOP = stopFrom(measured(CORNER, TURN, 90));

// A book of 150 by 220 pushed into the stop: its first side along the first face, its last along the second.
const W = 150, H = 220;
const book = (du = 0, dv = 0, w = W, h = H) => [[du, dv], [du + w, dv], [du + w, dv + h], [du, dv + h]];
const placed = (corners) => corners.map((c) => onBoard(c));
const turnedAbout = (corners, [cu, cv], deg) => corners.map(([u, v]) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [cu + (u - cu) * c - (v - cv) * s, cv + (u - cu) * s + (v - cv) * c]; });

test('an exact stop: its corner, its angle, the way each face runs and the side a book lies on', () => {
  assert.equal(STOP.ok, true);
  near(STOP.corner[0], CORNER[0], 1e-9, 'corner x'); near(STOP.corner[1], CORNER[1], 1e-9, 'corner y');
  near(STOP.angle, 90, 1e-9, 'angle');
  STOP.faces.forEach((f, k) => {
    const t = dir(TURN + 90 * k), other = dir(TURN + 90 * (1 - k));
    near(f.along[0], t[0], 1e-9, 'along x'); near(f.along[1], t[1], 1e-9, 'along y');
    near(f.into[0], other[0], 1e-9, 'into x'); near(f.into[1], other[1], 1e-9, 'into y');
    near(f.reach, 210, 1e-9, 'reach'); near(f.miss, 0, 1e-9, 'miss');
    assert.equal(f.used, 9); assert.equal(f.dropped, 0);
  });
});

test('a stop is the same whichever way round its faces are given and whichever end the points start from', () => {
  const [a, b] = measured(CORNER, TURN, 90), swapped = stopFrom([[...b].reverse(), [...a].reverse()]);
  near(swapped.corner[0], CORNER[0], 1e-9, 'corner x'); near(swapped.angle, 90, 1e-9, 'angle');
  near(swapped.faces[0].along[0], STOP.faces[1].along[0], 1e-9, 'first face is the other one');
  near(swapped.faces[0].into[0], STOP.faces[1].into[0], 1e-9, 'and a book still lies inside');
});

test('noisy stops of 89° and 92°, each with two bad points, come out within 0.4° and 0.8 mm', () => {
  for (const angle of [89, 92]) for (let seed = 1; seed <= 20; seed++) {
    const r = rng(seed * 31 + angle), pts = measured(CORNER, TURN, angle, { count: 12, noise: 0.3, r });
    pts[0][3] = [pts[0][3][0] + 6 * dir(TURN + 90)[0], pts[0][3][1] + 6 * dir(TURN + 90)[1]];
    pts[1][8] = [pts[1][8][0] - 9 * dir(TURN)[0], pts[1][8][1] - 9 * dir(TURN)[1]];
    const stop = stopFrom(pts);
    assert.equal(stop.ok, true, stop.why);
    near(stop.angle, angle, 0.4, `angle, seed ${seed}`);
    near(Math.hypot(stop.corner[0] - CORNER[0], stop.corner[1] - CORNER[1]), 0, 0.8, `corner, seed ${seed}`);
    stop.faces.forEach((f) => { assert.equal(f.dropped, 1); assert.equal(f.used, 11); assert.ok(f.miss < 0.6, `miss ${f.miss}`); });
  }
});

test('a stop is refused, with the reason, where a face cannot fix a line or the angle is out', () => {
  const good = measured(CORNER, TURN, 90);
  const refused = (pts, reason) => { const stop = stopFrom(pts); assert.equal(stop.ok, false); assert.match(stop.why, reason); };
  refused([good[0].slice(0, 2), good[1]], /^first face: 2 points, at least 3/);
  refused([good[0], measured(CORNER, TURN, 90, { to: 50 })[1]], /^second face: its points run 40 mm, at least 100 mm/);
  refused(measured(CORNER, TURN, 78), /meet at 78\.0°/);
  refused(measured(CORNER, TURN, 103), /meet at 103\.0°/);
  refused([good[0], good[0]], /run the same way/);
  refused([good[0]], /two lists/);
  refused([good[0].map((p, i) => [p[0], p[1] + [0, 9, -7, 12, -10, 5, -12, 8, -4][i]]), good[1]], /^first face: its points do not lie on a line/);
  refused(measured(CORNER, TURN, 90, { from: -100 }), /cross instead of meeting/);
  assert.equal(stopFrom(measured(CORNER, TURN, 80.5)).ok, true);
  assert.equal(stopFrom(measured(CORNER, TURN, 99.5)).ok, true);
  assert.equal(stopFrom([good[0], measured(CORNER, TURN, 90, { to: 50 })[1]], { minRun: 30 }).ok, true);
});

test('a book pushed into the corner lies against both faces, by its first side and its last', () => {
  const lie = against(STOP, placed(book()));
  assert.equal(lie.which, 'both');
  assert.deepEqual(lie.sides, [0, 3]);
  lie.faces.forEach((f) => { assert.equal(f.lies, true); near(f.turn, 0, 1e-6, 'turn'); near(f.miss, 0, 1e-9, 'miss'); });
});

test('corners found a millimetre or two out still lie against both, and the size is within 2 mm', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed), quad = placed(book()).map((p) => [p[0] + 3 * r() - 1.5, p[1] + 3 * r() - 1.5]);
    assert.equal(against(STOP, quad).which, 'both', `seed ${seed}`);
    const size = sizeAgainst(STOP, quad);
    near(size.W.mean, W, 2, `width, seed ${seed}`); near(size.H.mean, H, 2, `height, seed ${seed}`);
    size.check.forEach((c) => assert.ok(c.worst <= 2.13, `check ${c.worst}`));
  }
});

test('a book against one face and 30 mm off the other is "one", and the miss says by how much', () => {
  const lie = against(STOP, placed(book(30, 0)));
  assert.equal(lie.which, 'one');
  assert.deepEqual(lie.sides, [0, null]);
  assert.equal(lie.faces[1].side, 3);
  near(lie.faces[1].miss, 30, 1e-9, 'miss'); near(lie.faces[1].turn, 0, 1e-6, 'turn');
  assert.deepEqual(against(STOP, placed(book(0, 12))).sides, [null, 3]);
});

test('a book lying free is "none", with the nearest side and its turn reported for each face', () => {
  const lie = against(STOP, placed(turnedAbout(book(90, 60), [90, 60], 20)));
  assert.equal(lie.which, 'none');
  assert.deepEqual(lie.sides, [null, null]);
  assert.equal(lie.faces[0].side, 0); near(lie.faces[0].turn, 20, 1e-6, 'turn');
  near(lie.faces[0].miss, 60 + W * Math.sin(rad(20)), 1e-9, 'miss');
  assert.equal(lie.faces[1].side, 3); near(lie.faces[1].turn, 20, 1e-6, 'turn');
});

test('a book in the corner but turned 3° is not "both", and neither is one turned 2°', () => {
  const about = [0, 0], three = against(STOP, placed(turnedAbout(book(), about, 3)));
  assert.equal(three.which, 'none');
  near(three.faces[0].turn, 3, 1e-6, 'turn'); near(three.faces[0].miss, W * Math.sin(rad(3)), 1e-9, 'miss');
  // Turned 3° and slid until its first side's far end touches the first face: still turned, so still not against it.
  assert.notEqual(against(STOP, placed(turnedAbout(book(), [W, 0], -3))).which, 'both');
  // At 2° the turn alone would pass, but the far end of each side stands 5 mm and more off its face.
  const two = against(STOP, placed(turnedAbout(book(), about, 2)));
  assert.equal(two.which, 'none');
  assert.ok(two.faces[0].turn < 2.5 && two.faces[0].miss > 5, `${two.faces[0].turn}° and ${two.faces[0].miss} mm`);
  assert.equal(sizeAgainst(STOP, placed(turnedAbout(book(), about, 3))).ok, false);
  assert.match(sizeAgainst(STOP, placed(turnedAbout(book(), about, 3))).why, /neither face/);
  assert.match(sizeAgainst(STOP, placed(book(30, 0))).why, /one face only/);
});

test('a wider slack lets a book standing a little off count, a narrower one does not', () => {
  const quad = placed(book(4, 0));
  assert.equal(against(STOP, quad).which, 'one');
  assert.equal(against(STOP, quad, 5).which, 'both');
  assert.equal(against(STOP, placed(book(1, 1)), 0.5).which, 'none');
});

test('the corners may start anywhere and go either way round: the same faces, the same measures', () => {
  const quad = placed(book());
  for (const way of [1, -1]) for (let start = 0; start < 4; start++) {
    const given = [0, 1, 2, 3].map((k) => quad[(((start + way * k) % 4) + 4) % 4]), lie = against(STOP, given), size = sizeAgainst(STOP, given);
    assert.equal(lie.which, 'both', `start ${start}, way ${way}`);
    // The side on the first face joins the book's corners 0 and 1, the one on the second its corners 3 and 0.
    const joins = (k) => [given[k], given[(k + 1) % 4]].map((p) => quad.indexOf(p)).sort();
    assert.deepEqual(joins(lie.sides[0]), [0, 1]); assert.deepEqual(joins(lie.sides[1]), [0, 3]);
    // From the first face the book measures 220, from the second 150, whatever the corners are called.
    const from = [size.W, size.H].sort((a, b) => a.face - b.face);
    near(from[0].mean, H, 1e-9, 'from the first face'); near(from[1].mean, W, 1e-9, 'from the second face');
    // W is the measure along the first side given.
    near(size.W.mean, Math.hypot(given[1][0] - given[0][0], given[1][1] - given[0][1]), 1e-9, 'W is along the first side');
    near(size.square.off, 0, 1e-6, 'square');
  }
});

test('a hand-bound book 6 mm wider at the top: the two ends are told apart, with their mean and the larger', () => {
  const size = sizeAgainst(STOP, placed([[0, 0], [150, 0], [156, 220], [0, 220]]));
  assert.equal(size.ok, true);
  near(size.W.ends[0], 150, 1e-9, 'width at the foot'); near(size.W.ends[1], 156, 1e-9, 'width at the top');
  near(size.W.mean, 153, 1e-9, 'mean'); near(size.W.most, 156, 1e-9, 'most'); near(size.W.differ, 6, 1e-9, 'differ');
  assert.deepEqual(size.W.at, [1, 2]); assert.equal(size.W.side, 1); assert.equal(size.W.face, 1);
  near(size.H.ends[0], 220, 1e-9, 'height'); near(size.H.ends[1], 220, 1e-9, 'height'); near(size.H.differ, 0, 1e-9, 'differ');
  assert.deepEqual(size.H.at, [2, 3]); assert.equal(size.H.face, 0);
  near(size.square.angle, 90 - (Math.atan(6 / 220) * 180) / Math.PI, 1e-6, 'far corner'); near(size.square.off, -1.5622, 1e-3, 'off square');
});

test('the near sides as found do not change the size, and say what the finding is out by', () => {
  // The camera puts the side on the first face 1.2 mm inside it and the side on the second 0.8 mm into the stop.
  const size = sizeAgainst(STOP, placed([[-0.8, 1.2], [150, 1.2], [150, 220], [-0.8, 220]]));
  assert.equal(size.ok, true);
  near(size.W.mean, 150, 1e-9, 'width from the stop, not the 150.8 between the found sides');
  near(size.H.mean, 220, 1e-9, 'height from the stop, not the 218.8 between the found sides');
  assert.equal(size.check[0].face, 0); assert.equal(size.check[0].side, 0);
  near(size.check[0].ends[0], 1.2, 1e-9, 'first face'); near(size.check[0].ends[1], 1.2, 1e-9, 'first face'); near(size.check[0].worst, 1.2, 1e-9, 'worst');
  assert.equal(size.check[1].face, 1); assert.equal(size.check[1].side, 3);
  near(size.check[1].ends[0], -0.8, 1e-9, 'second face'); near(size.check[1].ends[1], -0.8, 1e-9, 'second face'); near(size.check[1].worst, 0.8, 1e-9, 'worst');
  // A near side found slanting: 2.4 mm out at one end, 0.3 at the other.
  const slant = sizeAgainst(STOP, placed([[0, 0.3], [150, 2.4], [150, 220], [0, 220]]));
  near(slant.check[0].ends[0], 0.3, 1e-9, 'one end'); near(slant.check[0].ends[1], 2.4, 1e-9, 'other end'); near(slant.check[0].worst, 2.4, 1e-9, 'worst');
  near(slant.H.mean, 220, 1e-9, 'height');
});

test('a stop of 92° holds a square book by one face only; a book of 92° at that corner lies against both', () => {
  const stop = stopFrom(measured(CORNER, TURN, 92)), a = dir(TURN), n = dir(TURN + 90);
  const square = [[0, 0], [W, 0], [W, H], [0, H]].map(([u, v]) => [CORNER[0] + u * a[0] + v * n[0], CORNER[1] + u * a[1] + v * n[1]]);
  const lie = against(stop, square);
  assert.equal(lie.which, 'one');
  assert.deepEqual(lie.sides, [0, null]);
  near(lie.faces[1].turn, 2, 1e-6, 'turn'); near(lie.faces[1].miss, H * Math.sin(rad(2)), 1e-6, 'the gap at the far end');
  // A book sheared to the stop's own angle: each measure is taken straight out from its face.
  const size = sizeAgainst(stop, book().map((c) => onBoard(c, 92)));
  assert.equal(size.ok, true);
  near(size.W.mean, W * Math.sin(rad(92)), 1e-9, 'width'); near(size.H.mean, H * Math.sin(rad(92)), 1e-9, 'height');
  near(size.square.angle, 92, 1e-6, 'far corner');
});

test('a book outside the stop, or past the end of a face, does not lie against it', () => {
  assert.equal(against(STOP, placed(book(0, -H - 20))).which, 'none');
  assert.deepEqual(against(STOP, placed(book(260, 0))).sides, [null, null]);
  assert.deepEqual(against(STOP, placed(book(100, 0))).sides, [0, null]);
});

test('corners that are not a book\'s are refused', () => {
  const quad = placed(book());
  assert.match(against(STOP, [quad[0], quad[2], quad[1], quad[3]]).why, /do not go round/);
  assert.match(against(STOP, quad.slice(0, 3)).why, /four corners/);
  assert.match(sizeAgainst(STOP, [quad[0], quad[1], [NaN, 0], quad[3]]).why, /four corners/);
  assert.equal(sizeAgainst(STOP, quad.slice(0, 3)).ok, false);
});
