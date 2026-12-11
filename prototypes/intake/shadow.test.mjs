// node --test shadow.test.mjs : made-up lamps, blocks and books on a board, all in millimetres.
import test from 'node:test'; import assert from 'node:assert/strict';
import { cornersOf, lampFrom, twoLampsFrom, shadowOf, rimBeside, thicknessFromShadow } from './shadow.js';

function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
const dist = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
const rounded = (poly) => poly.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6 + 0));
const area = (poly) => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
const turned = ([x, y, ...z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), ...z];
const cast = (lamp, p) => { const k = p[2] / (lamp[2] - p[2]); return [p[0] + (p[0] - lamp[0]) * k, p[1] + (p[1] - lamp[1]) * k]; };

// A plain box in the middle of the board, and the two lamps of a box like the simulator's: one each side, about 420 mm
// away and 40° from straight up.
const BOX = { x: 0, y: 0, turn: 0, w: 100, h: 60, z: 20 };
const LEFT = [-275, 20, 320], RIGHT = [265, -15, 330];

// The set-up blocks: four of 20 to 60 mm, towards the board's corners. Each shows the lamp the corners of its top
// whose shadows fall clear of the block itself.
const BLOCKS = [
  { x: -140, y: 190, turn: 0.1, w: 40, h: 40, z: 20 },
  { x: 130, y: 200, turn: -0.2, w: 50, h: 30, z: 40 },
  { x: -120, y: -180, turn: 0.3, w: 30, h: 60, z: 60 },
  { x: 150, y: -170, turn: 0, w: 40, h: 40, z: 30 },
];
function seen(blocks, lamp, noise = 0, r = null) {
  const out = [];
  for (const b of blocks) {
    const foot = cornersOf(b), outline = shadowOf(b, lamp);
    for (const c of foot) {
      const top = [c[0], c[1], b.z], s = cast(lamp, top);
      if (outline.some((p) => dist(p, s) < 1e-6)) out.push({ top, shadow: noise ? [s[0] + noise * gauss(r), s[1] + noise * gauss(r)] : s });
    }
  }
  return out;
}

test('corners go anticlockwise from the box\'s own lower left, turned and moved with the box', () => {
  assert.deepEqual(cornersOf(BOX), [[-50, -30], [50, -30], [50, 30], [-50, 30]]);
  assert.deepEqual(rounded(cornersOf({ ...BOX, x: 10, y: 5, turn: Math.PI / 2 })), [[40, -45], [40, 55], [-20, 55], [-20, -45]]);
});

test('a lamp straight above an edge throws no shadow beside it, and a known one beside the others', () => {
  // Above side 1 (x = 50) at 300 mm, 280 mm over the top: the far side is 100 mm behind, so 100 × 20 / 280.
  const lamp = [50, 0, 300], at = (side) => rimBeside(BOX, [lamp], side)[0];
  assert.equal(at(1).rim, 0);
  near(at(3).rim, 100 / 14, 1e-9, 'beyond the far side');
  near(at(0).rim, 30 / 14, 1e-9, 'beyond side 0');
  near(at(2).rim, 30 / 14, 1e-9, 'beyond side 2');
  near(at(3).inner, at(3).rim, 1e-12, 'a point lamp has a sharp rim'); near(at(3).outer, at(3).rim, 1e-12, 'a point lamp has a sharp rim');
});

test('a lamp at 45° from a top edge throws a shadow as wide as the box is thick', () => {
  // 200 mm behind side 1 and 200 mm above the top.
  const [r] = rimBeside(BOX, [[-150, 0, 220]], 1);
  near(r.rim, 20, 1e-9, 'rim');
  assert.equal(rimBeside(BOX, [[-150, 0, 220]], 3)[0].rim, 0, 'the side facing the lamp is lit');
});

test('the rim runs parallel to the side over the top edge\'s own shadow', () => {
  // A lamp 100 mm above the top of a 20 mm box stretches everything by a fifth of its distance from under the lamp.
  const [r] = rimBeside(BOX, [[-150, -80, 120]], 1);
  near(r.rim, 40, 1e-9, 'rim');
  near(r.span[0], 10, 1e-9, 'start: the first corner is 50 mm along from under the lamp');
  near(r.span[1], 60 + 22, 1e-9, 'end: the second corner is 110 mm along');
});

test('the outline of a shadow: the stretched top joined with the foot', () => {
  // From straight above the middle the top's shadow covers the foot: the top grown by 220 / 200.
  assert.deepEqual(rounded(shadowOf(BOX, [0, 0, 220])), [[-55, -33], [55, -33], [55, 33], [-55, 33]]);
  // From the left the shadow leans right and the foot's two left corners stay on the outline.
  const poly = shadowOf(BOX, [-150, 0, 220]);
  assert.deepEqual(rounded(poly), [[-50, -30], [-40, -33], [70, -33], [70, 33], [-40, 33], [-50, 30]]);
  near(area(poly), 110 * 66 + 10 * 63, 1e-6, 'area, anticlockwise');
  assert.deepEqual(rounded(shadowOf({ ...BOX, z: 0 }, [-150, 0, 220])), [[-50, -30], [50, -30], [50, 30], [-50, 30]], 'a box of no thickness shades only its foot');
  assert.equal(shadowOf(BOX, [-150, 0, 20]), null, 'a lamp no higher than the top');
});

test('a turned box: the whole scene turned gives the same rims and the turned outline', () => {
  const a = 0.6, at = [35, -50], lamp = [-150, -80, 220], box = { ...BOX, x: at[0], y: at[1], turn: a };
  const lampT = [...turned(lamp, a).slice(0, 2).map((v, k) => v + at[k]), lamp[2]];
  for (let side = 0; side < 4; side++) {
    const [p] = rimBeside(BOX, [lamp], side), [q] = rimBeside(box, [lampT], side);
    near(q.rim, p.rim, 1e-9, `side ${side} rim`);
    near(q.span[0], p.span[0], 1e-9, `side ${side} span`); near(q.span[1], p.span[1], 1e-9, `side ${side} span`);
  }
  const want = shadowOf(BOX, lamp).map((p) => turned(p, a).map((v, k) => v + at[k])), got = shadowOf(box, lampT);
  assert.equal(got.length, want.length);
  for (const p of want) assert.ok(got.some((q) => dist(p, q) < 1e-9), `the outline has ${p}`);
  near(area(got), area(want), 1e-6, 'area');
});

test('the rim beside a side is where the outline reaches furthest out of that side', () => {
  const r = rng(3);
  for (let i = 0; i < 200; i++) {
    const box = { x: 200 * r() - 100, y: 300 * r() - 150, turn: 6.28 * r(), w: 100 + 100 * r(), h: 150 + 100 * r(), z: 5 + 55 * r() };
    const lamp = [700 * r() - 350, 100 * r() - 50, 240 + 160 * r()], foot = cornersOf(box), outline = shadowOf(box, lamp);
    for (let side = 0; side < 4; side++) {
      const a = foot[side], b = foot[(side + 1) % 4], len = dist(a, b), n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
      const reach = Math.max(...outline.map((p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]));
      near(rimBeside(box, [lamp], side)[0].rim, Math.max(reach, 0), 1e-9, `box ${i} side ${side}`);
    }
  }
});

test('a wide lamp: the soft rim\'s limits, by hand', () => {
  // A ball of 120 mm, 200 mm straight above the edge: it reaches 3/4 either side of upright (a 3-4-5 triangle), so
  // the board clears over 20 × 0.75 mm from the foot of the side, and the side opposite is the same.
  const [r] = rimBeside(BOX, [[50, 0, 220]], 1, 120);
  assert.equal(r.rim, 0); assert.equal(r.inner, 0);
  near(r.outer, 15, 1e-9, 'outer');
  // 200 mm behind the side and 200 mm up, radius 40: the limits lean 45° less and more the half-angle asin(40 / 283).
  const [s] = rimBeside(BOX, [[-150, 0, 220]], 1, 40), half = Math.asin(40 / Math.hypot(200, 200));
  near(s.inner, 20 * Math.tan(Math.PI / 4 - half), 1e-9, 'inner'); near(s.outer, 20 * Math.tan(Math.PI / 4 + half), 1e-9, 'outer');
  assert.ok(s.inner < s.rim && s.rim < s.outer);
  assert.equal(rimBeside(BOX, [[-150, 0, 50]], 1, 40)[0], null, 'a lamp whose ball dips to the top of the box');
});

test('a wide lamp: the limits agree with counting how much of a diffuser each spot of the board sees', () => {
  // As the simulator does it, but finely: points over a disc facing the spot, each seen or hidden by the box.
  const book = { x: 20, y: -10, turn: 0.35, w: 150, h: 230, z: 30 }, R = 40, foot = cornersOf(book), side = 1;
  const a = foot[side], b = foot[(side + 1) % 4], len = dist(a, b), t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [t[1], -t[0]];
  const c = Math.cos(book.turn), s = Math.sin(book.turn);
  const hidden = (P, T) => {
    // The ray from P on the board to T on the diffuser enters the book's box if it is inside the foot at the top's height or lower.
    for (let k = 0; k <= 40; k++) {
      const f = (k / 40) * (book.z / T[2]), q = [P[0] + (T[0] - P[0]) * f - book.x, P[1] + (T[1] - P[1]) * f - book.y];
      if (Math.abs(q[0] * c + q[1] * s) <= book.w / 2 && Math.abs(-q[0] * s + q[1] * c) <= book.h / 2) return true;
    }
    return false;
  };
  const lit = (P) => {
    const l = [LEFT[0] - P[0], LEFT[1] - P[1], LEFT[2]], ll = Math.hypot(...l), e1 = [l[1] / Math.hypot(l[0], l[1]), -l[0] / Math.hypot(l[0], l[1]), 0];
    const e2 = [(l[1] * e1[2] - l[2] * e1[1]) / ll, (l[2] * e1[0] - l[0] * e1[2]) / ll, (l[0] * e1[1] - l[1] * e1[0]) / ll];
    let n0 = 0, n1 = 0;
    for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
      if (i * i + j * j > 400) continue;
      n0++; if (!hidden(P, [0, 1, 2].map((k) => LEFT[k] + (R * (i * e1[k] + j * e2[k])) / 20))) n1++;
    }
    return n1 / n0;
  };
  const [r] = rimBeside(book, [LEFT], side, R), mid = (r.span[0] + r.span[1]) / 2;
  const spot = (d) => [a[0] + t[0] * mid + n[0] * d, a[1] + t[1] * mid + n[1] * d];
  assert.ok(r.outer - r.inner > 4, `the soft rim is ${(r.outer - r.inner).toFixed(1)} mm wide`);
  assert.equal(lit(spot(r.inner - 0.3)), 0, 'dark just inside the inner limit');
  assert.ok(lit(spot(r.inner + 0.5)) > 0, 'clearing just outside it');
  assert.ok(lit(spot(r.outer - 0.5)) < 1, 'not yet clear just inside the outer limit');
  assert.equal(lit(spot(r.outer + 0.3)), 1, 'clear just outside it');
  near(lit(spot(r.rim)), 0.5, 0.05, 'half lit at the point lamp\'s rim');
});

test('a lamp is found exactly from exact shadows', () => {
  const got = lampFrom(seen(BLOCKS, LEFT));
  assert.ok(dist(got.at, LEFT) < 1e-6, `found ${got.at}`);
  assert.ok(got.miss < 1e-9 && got.spread > 0.3, `miss ${got.miss}, spread ${got.spread}`);
  const three = [[0, 0, 30], [100, 0, 30], [0, 120, 50]].map((top) => ({ top, shadow: cast(RIGHT, top) }));
  assert.ok(dist(lampFrom(three).at, RIGHT) < 1e-6, 'three pairs are enough');
});

test('round trip under half a millimetre of noise: the lamp to a few millimetres, a book\'s rim to a fraction of one', () => {
  const r = rng(11), book = { x: 10, y: -20, turn: 0.3, w: 150, h: 230, z: 25 };
  let worstLamp = 0, worstRim = 0, sumLamp = 0, sumRim = 0;
  const N = 300;
  for (let i = 0; i < N; i++) {
    let rimErr = 0;
    for (const lamp of [LEFT, RIGHT]) {
      const got = lampFrom(seen(BLOCKS, lamp, 0.5, r));
      assert.ok(got, 'a noisy lamp is still accepted');
      assert.ok(got.miss < 1, `miss ${got.miss}`);
      const e = dist(got.at, lamp); sumLamp += e / (2 * N); worstLamp = Math.max(worstLamp, e);
      for (let side = 0; side < 4; side++) rimErr = Math.max(rimErr, Math.abs(rimBeside(book, [got.at], side)[0].rim - rimBeside(book, [lamp], side)[0].rim));
    }
    sumRim += rimErr / N; worstRim = Math.max(worstRim, rimErr);
  }
  assert.ok(sumLamp < 4 && worstLamp < 15, `lamp off by ${sumLamp.toFixed(2)} mm on average, ${worstLamp.toFixed(2)} at worst`);
  assert.ok(sumRim < 0.25 && worstRim < 0.8, `rim off by ${sumRim.toFixed(3)} mm on average, ${worstRim.toFixed(3)} at worst`);
});

test('a lamp is refused where the shadows cannot place it', () => {
  const good = seen(BLOCKS, LEFT);
  assert.equal(lampFrom(good.slice(0, 2)), null, 'two pairs');
  assert.equal(lampFrom([]), null, 'none');
  // Sunlight: every shadow thrown the same way, so the rays never meet.
  const sun = good.map((o) => ({ top: o.top, shadow: [o.top[0] + 0.8 * o.top[2], o.top[1] + 0.1 * o.top[2]] }));
  assert.equal(lampFrom(sun), null, 'parallel rays');
  // One corner three times over says nothing about how far along its ray the lamp is.
  assert.equal(lampFrom([good[0], good[0], good[0]]), null, 'the same ray thrice');
  // Shadows of two different lamps taken for one lamp's.
  const mixed = [...seen(BLOCKS.slice(0, 2), LEFT), ...seen(BLOCKS.slice(2), RIGHT)];
  assert.equal(lampFrom(mixed), null, 'two lamps\' shadows mixed');
  const off = good.map((o, i) => (i === 1 ? { top: o.top, shadow: [o.shadow[0] + 12, o.shadow[1] - 9] } : o));
  assert.equal(lampFrom(off), null, 'one shadow point far out of place');
  assert.ok(lampFrom(off, { maxMiss: 20 }), 'unless the caller allows that much');
  assert.equal(lampFrom(good.map((o, i) => (i ? o : { top: [o.top[0], o.top[1], 0], shadow: o.shadow }))), null, 'a top point lying on the board');
  // Shadows falling towards the blocks' lamp side would put the lamp under the board.
  const under = good.map((o) => ({ top: o.top, shadow: [2 * o.top[0] - o.shadow[0], 2 * o.top[1] - o.shadow[1]] }));
  assert.equal(lampFrom(under), null, 'a lamp below the blocks');
});

test('two lamps: the shadows are shared out between them, whatever order they come in', () => {
  const r = rng(5);
  let wrong = 0, refused = 0;
  for (let i = 0; i < 200; i++) {
    const noise = i ? 0.5 : 0, order = [];
    const obs = BLOCKS.flatMap((b) => cornersOf(b).slice(0, 1 + (i % 2)).map((c) => {
      const top = [c[0], c[1], b.z], flip = r() < 0.5, both = [LEFT, RIGHT].map((l) => cast(l, top).map((v) => v + noise * gauss(r)));
      order.push(flip); return { top, shadows: flip ? [both[1], both[0]] : both };
    }));
    const got = twoLampsFrom(obs);
    if (!got) { refused++; continue; }
    const [l, rt] = order[0] ? [got[1], got[0]] : got, tol = noise ? 25 : 1e-6;
    if (dist(l.at, LEFT) > tol || dist(rt.at, RIGHT) > tol) wrong++;
  }
  assert.equal(wrong, 0, 'never shared out wrongly');
  assert.equal(refused, 0, 'never refused');
});

test('two lamps are refused where the sharing out is not plain', () => {
  const pair = (top, a, b) => ({ top, shadows: [cast(a, top), cast(b, top)] });
  const tops = BLOCKS.map((b) => [...cornersOf(b)[0], b.z]);
  assert.equal(twoLampsFrom(tops.slice(0, 2).map((t) => pair(t, LEFT, RIGHT))), null, 'two blocks');
  // Both lamps in one place: any sharing fits, so none is singled out.
  assert.equal(twoLampsFrom(tops.map((t) => pair(t, LEFT, LEFT))), null, 'two lamps that cannot be told apart');
  // A third lamp's shadow among them fits no sharing.
  const odd = tops.map((t, i) => (i === 2 ? pair(t, LEFT, [0, 150, 300]) : pair(t, LEFT, RIGHT)));
  assert.equal(twoLampsFrom(odd), null, 'a shadow that belongs to neither');
});

test('thickness from a measured rim: the inverse of the rim', () => {
  const book = { x: 30, y: 40, turn: -0.4, w: 150, h: 230, z: 12 };
  // By hand: 200 mm behind the side, rim 20 mm, lamp at 220 mm: 20 × 220 / 220.
  near(thicknessFromShadow(BOX, [-150, 0, 220], 1, 20), 20, 1e-9, 'the 45° case');
  for (const lamp of [LEFT, RIGHT]) for (let side = 0; side < 4; side++) {
    const { rim } = rimBeside(book, [lamp], side)[0], z = thicknessFromShadow({ ...book, z: undefined }, lamp, side, rim);
    if (rim > 0) near(z, 12, 1e-9, `side ${side}`); else assert.equal(z, null, `side ${side} is lit: no shadow to measure`);
  }
  assert.equal(thicknessFromShadow(BOX, [-150, 0, 220], 1, 0), 0, 'no shadow, no thickness');
  assert.equal(thicknessFromShadow(BOX, [-150, 0, 220], 1, NaN), null, 'a rim that is not a distance');
  // Half a millimetre more rim on side 1: the lamp is 320 mm up and about 350 mm behind, so nearly as much more thickness.
  const side = 1, rim = rimBeside(book, [LEFT], side)[0].rim, dz = thicknessFromShadow(book, LEFT, side, rim + 0.5) - 12;
  assert.ok(dz > 0.3 && dz < 0.6, `0.5 mm of rim is ${dz.toFixed(2)} mm of thickness`);
});
