// A publisher's mark that has no words: kept once a person has named it, and known again on later books.
//
// Some books show their publisher only as a small mark on the spine, the back cover or the title page. The owner
// decided that the app keeps each mark once a person has named it and compares later marks with the kept ones, on the
// phone. Nothing here is trained: a mark is turned into a short description of its shape, and two descriptions are
// laid over each other.
// A mark is printed in one colour on a plain ground, so what counts is how far each pixel's colour is from the
// ground's, whichever is the lighter: that is the same for a dark mark on light and a light one on dark, for any pair
// of colours and any brightness. The ground is read from the rim of the crop, with its slope, so uneven light across
// the crop is taken off with it.
// The shape is then read on rings round the mark's own middle, out to a set multiple of its own spread: that takes out
// where it is and how large. A turned mark gives the same rings slid round, so two descriptions are compared at every
// turn and the best one counts. A mirrored mark is another mark.
// A wrong name is worse than none: match() says it is sure only when the best kept mark agrees very well, the best
// mark of any other name is clearly behind, and the mark seen is not too small to read. Otherwise a person is asked.
// findMarks() looks through a whole photo for things that could be a mark: a small clump of outlines standing alone
// on plain ground, roughly as wide as tall, made of few parts. Letters stand close in rows, so a line of print comes
// out as one long thing, or as a thing of many parts, and is passed over. What is offered is only a place to look:
// match() decides.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1, as in colour.js. A place is { x, y, w, h } in
// pixels. A kept mark is { name, desc }, desc as describe() gave it; one name may be kept several times, and should
// be when a mark is not known again at once.

const RINGS = 10;     // rings the shape is read on
const SPOKES = 48;    // places round each ring
const FINE = 4;       // turns are tried in steps of a quarter of a place, 1.9°
const REACH = 2.4;    // the outermost ring, in units of the mark's spread (a disc's rim is at 1.41, a thin stick's ends at 1.73)
const CRISP = 2;      // a soft edge is made this many times steeper about its half-way line, which blur does not move
const LIMIT = 0.97;   // two descriptions must agree this well to be the same mark
const MARGIN = 0.03;  // and the best mark of another name must be this far behind
const TINY = 13;      // a mark narrower than this many pixels is never sure: its rings are finer than the pixels
const FAINT = 0.05;   // a mark must stand this far from its ground, where 1 is white
const SPECK = 0.02;   // parts smaller than this share of the largest part are dirt
const LONG = 1000;    // a photo is searched at no more than this many pixels on its longer side
const EDGE = 0.03;    // an outline is a change of at least this much from one pixel to the next but one, in square-root light
const SMALL = 12;     // a clump narrower than this (in the searched picture) is too small to read
const LARGE = 0.25;   // and one wider than this share of the picture's shorter side is not a mark
const HOLLOW = 0.3;   // a clump with less than this share of its rod filled is hollow
const BAND = 2.5;     // how far to each side of an edge its outline is found (smoothing over three pixels, then a step over two)
const NEAR = 2;       // things belong together when the space between them is less than this many times the smaller one's measure
const PARTS = 5;      // a mark has at most this many separate parts; print has more
const SLIM = 3;       // a mark is at most this many times as long as wide, and at most one of its parts is longer than that
const WHOLE = 0.6;    // the mark read in a found place must be this much of the thing found there, or it is several things
const ROOM = 0.3;     // room left round a found mark, as a share of its width, where there is that much

// The mean over a (2r+1)-square window, shrunk at the border.
function box(a, w, h, r) {
  const out = new Float32Array(a.length), acc = new Float64Array(Math.max(w, h) + 1);
  const run = (src, n, start, step) => {
    for (let i = 0; i < n; i++) acc[i + 1] = acc[i] + src[start + i * step];
    for (let i = 0; i < n; i++) { const lo = Math.max(0, i - r), hi = Math.min(n, i + r + 1); out[start + i * step] = (acc[hi] - acc[lo]) / (hi - lo); }
  };
  for (let y = 0; y < h; y++) run(a, w, y * w, 1);
  const rows = out.slice();
  for (let x = 0; x < w; x++) run(rows, h, x, w);
  return out;
}
const median = (xs) => (xs.length ? Float32Array.from(xs).sort()[xs.length >> 1] : 0);

// Part of a picture, each `step` pixels made one, as three planes.
function planes(p, x0, y0, w, h, step = 1) {
  const c = [0, 1, 2].map(() => new Float32Array(w * h));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    let s = 0;
    for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) s += p.d[((y0 + y * step + j) * p.w + x0 + x * step + i) * 3 + k];
    c[k][y * w + x] = s / (step * step);
  }
  return c;
}

// The touching groups of set pixels (corners count): label[i] is 0 or the group's number from 1, and for each group
// its number, its size, the sums that give its middle and spread, and the box it fills.
function blobs(on, w, h) {
  const label = new Int32Array(w * h), list = [], stack = new Int32Array(w * h);
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || label[start]) continue;
    const id = list.length + 1, b = { id, n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0, x0: w, y0: h, x1: 0, y1: 0 };
    list.push(b);
    let top = 0; stack[top++] = start; label[start] = id;
    while (top) {
      const i = stack[--top], x = i % w, y = (i - x) / w;
      b.n++; b.sx += x; b.sy += y; b.sxx += x * x; b.syy += y * y; b.sxy += x * y;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
        const j = v * w + u;
        if (on[j] && !label[j]) { label[j] = id; stack[top++] = j; }
      }
    }
  }
  return { label, list };
}
// Half the length and half the thickness of a group of pixels, as a filled bar of the same spread would have them.
function rod(b) {
  const cx = b.sx / b.n, cy = b.sy / b.n, a = b.sxx / b.n - cx * cx, c = b.syy / b.n - cy * cy, o = b.sxy / b.n - cx * cy;
  const mid = (a + c) / 2, off = Math.hypot((a - c) / 2, o);
  return { long: Math.sqrt(3 * (mid + off)), thick: Math.sqrt(3 * Math.max(mid - off, 0.25)) };
}
// For the groups numbered in label (0 where there is none): the group each pixel is nearest to, and the clear space
// between every two groups whose surroundings meet, as [one, other, space]. Two sweeps hand each pixel its nearest
// group and how far that is; where two pixels side by side are nearest to different groups, their two distances add
// up to the space between those groups.
function spaces(label, w, h) {
  const far = new Float32Array(w * h), near = Int32Array.from(label), least = new Map(), R2 = Math.SQRT2, WIDE = 2 ** 24;
  for (let i = 0; i < far.length; i++) far[i] = label[i] ? 0 : Infinity;
  const take = (i, j, d) => { if (far[j] + d < far[i]) { far[i] = far[j] + d; near[i] = near[j]; } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (x) take(i, i - 1, 1);
    if (y) { take(i, i - w, 1); if (x) take(i, i - w - 1, R2); if (x < w - 1) take(i, i - w + 1, R2); }
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (x < w - 1) take(i, i + 1, 1);
    if (y < h - 1) { take(i, i + w, 1); if (x < w - 1) take(i, i + w + 1, R2); if (x) take(i, i + w - 1, R2); }
  }
  const meet = (i, j) => {
    const a = near[i], b = near[j], key = a < b ? a * WIDE + b : b * WIDE + a;
    if (a && b && a !== b && !(least.get(key) <= far[i] + far[j])) least.set(key, far[i] + far[j]);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x < w - 1) meet(y * w + x, y * w + x + 1); if (y < h - 1) meet(y * w + x, y * w + x + w); }
  return { near, between: [...least].map(([key, space]) => [Math.floor(key / WIDE), key % WIDE, space]) };
}
// Whether two groups, as rods, with that much clear space between them belong together: the parts of a mark, or the
// letters and words of a line. The space must be small beside the thinner of the two, and a group no longer than the
// other is thick counts by its length: a thin letter belongs to the line beside it, but a mark does not belong to the
// thin edge of a spine.
function together(a, b, space) {
  const reach = (p, q) => (p.long <= 1.5 * q.thick ? p.long : p.thick);
  return space < NEAR * Math.min(reach(a, b), reach(b, a));
}

// ---- The mark in a crop. ----
// Three unknowns, by cofactors; null where there is nothing to fit.
function solve3(m, b) {
  const [a, bb, c, d, e, f, g, hh, i] = m, A = e * i - f * hh, B = f * g - d * i, C = d * hh - e * g, det = a * A + bb * B + c * C;
  if (!(Math.abs(det) > 1e-9)) return null;
  return [
    (A * b[0] + (c * hh - bb * i) * b[1] + (bb * f - c * e) * b[2]) / det,
    (B * b[0] + (a * i - c * g) * b[1] + (c * d - a * f) * b[2]) / det,
    (C * b[0] + (bb * g - a * hh) * b[1] + (a * e - bb * d) * b[2]) / det,
  ];
}
// How far each pixel's colour is from the ground's, and how far the ground's own pixels wander (its noise). The
// ground is what most of the crop's rim shows: its middle colour first, then a sloping plane through the rim pixels
// that agree with it, so a neighbouring colour that reaches into the rim (the edge of a spine) does not pull it.
function apart(c, w, h) {
  const rim = [], t = Math.max(1, Math.round(0.05 * Math.min(w, h)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < t || y < t || x >= w - t || y >= h - t) rim.push(y * w + x);
  const mid = c.map((ch) => median(rim.map((i) => ch[i]))), off = (i, at) => Math.hypot(c[0][i] - at(0, i), c[1][i] - at(1, i), c[2][i] - at(2, i));
  const flat = (k) => mid[k], rimOff = rim.map((i) => off(i, flat)), tol = 3 * median(rimOff) + FAINT, own = rim.filter((_, n) => rimOff[n] < tol);
  const m = new Float64Array(9), rhs = c.map(() => [0, 0, 0]);
  for (const i of own) {
    const x = i % w - w / 2, y = Math.floor(i / w) - h / 2, row = [1, x, y];
    for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) m[a * 3 + b] += row[a] * row[b]; for (let k = 0; k < 3; k++) rhs[k][a] += row[a] * c[k][i]; }
  }
  const fit = rhs.map((r, k) => solve3(m, r) ?? [mid[k], 0, 0]), plane = (k, i) => fit[k][0] + fit[k][1] * (i % w - w / 2) + fit[k][2] * (Math.floor(i / w) - h / 2);
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = off(i, plane);
  return { d, noise: median(own.map((i) => d[i])) };
}
// The level that best parts the values into a low and a high group (Otsu), leaving out the pixels marked in skip.
function parting(d, skip) {
  const BINS = 64, hist = new Float64Array(BINS); let top = 0, n = 0, sum = 0;
  for (let i = 0; i < d.length; i++) if (!skip[i] && d[i] > top) top = d[i];
  if (!(top > 0)) return Infinity;
  for (let i = 0; i < d.length; i++) if (!skip[i]) { const b = Math.min(BINS - 1, Math.floor(d[i] / top * BINS)); hist[b]++; n++; sum += b; }
  let best = -1, at = 0, n0 = 0, s0 = 0;
  for (let b = 0; b < BINS - 1; b++) {
    n0 += hist[b]; s0 += hist[b] * b;
    if (!n0 || n0 === n) continue;
    const gap = s0 / n0 - (sum - s0) / (n - n0), score = n0 * (n - n0) * gap * gap;
    if (score > best) { best = score; at = b; }
  }
  return (at + 1) / BINS * top;
}
// Bilinear, on a one-channel map with pixel centres at half-integers; nothing outside it.
function at(a, w, h, x, y) {
  x -= 0.5; y -= 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const v = (u, t) => (u < 0 || t < 0 || u >= w || t >= h ? 0 : a[t * w + u]);
  return (v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx) * (1 - fy) + (v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx) * fy;
}

// The description of the one mark in a picture, or in the place `region` of it: { rings, across, parts, slim, bars }.
// rings holds, for each of RINGS rings round the mark's middle and SPOKES places round each, how much of that spot
// the mark covers (0..255): match() compares these. across is the mark's width in pixels (that of a disc of the same
// spread); parts is how many separate pieces it has, slim how many times longer than wide it is, and bars how many of
// its pieces are long and thin: findMarks() tells print by these. null where no mark stands clear of the ground.
// The crop should show the mark whole with some ground all round; whatever touches the crop's edge is left out.
export function describe(p, region = { x: 0, y: 0, w: p.w, h: p.h }) {
  const x0 = Math.max(0, Math.round(region.x)), y0 = Math.max(0, Math.round(region.y));
  const w = Math.min(p.w, Math.round(region.x + region.w)) - x0, h = Math.min(p.h, Math.round(region.y + region.h)) - y0;
  if (w < 8 || h < 8) return null;
  const { d, noise } = apart(planes(p, x0, y0, w, h), w, h), skip = new Uint8Array(w * h), on = new Uint8Array(w * h);
  // Whatever touches the edge is not the mark. If something did, the level is set again without it: a strong
  // neighbour would otherwise leave a fainter mark on the ground's side of the parting.
  let groups, outside;
  for (let pass = 0; pass < 2; pass++) {
    const level = parting(d, skip); let more = false;
    for (let i = 0; i < d.length; i++) on[i] = d[i] > level ? 1 : 0;
    groups = blobs(on, w, h);
    outside = groups.list.map((b) => b.x0 === 0 || b.y0 === 0 || b.x1 === w - 1 || b.y1 === h - 1);
    for (let i = 0; i < d.length; i++) if (groups.label[i] && outside[groups.label[i] - 1] && !skip[i]) { skip[i] = 1; more = true; }
    if (!more) break;
  }
  const largest = groups.list.reduce((m, b, k) => (outside[k] ? m : Math.max(m, b.n)), 0);
  const piece = groups.list.map((b, k) => !outside[k] && b.n >= Math.max(2, SPECK * largest));
  if (!piece.includes(true)) return null;
  // The mark is the piece nearest the middle of the crop and whatever stands close to it, by the measure findMarks()
  // uses: a letter of the publisher's name that the crop happens to hold is not part of it.
  const { near: nearest, between } = spaces(groups.label.map((v) => (v && piece[v - 1] ? v : 0)), w, h), rods = groups.list.map(rod);
  const own = new Set([nearest[Math.floor(h / 2) * w + Math.floor(w / 2)]]);
  for (let grown = true; grown;) {
    grown = false;
    for (const [a, b, space] of between) if (own.has(a) !== own.has(b) && together(rods[a - 1], rods[b - 1], space)) { own.add(a); own.add(b); grown = true; }
  }
  const parts = groups.list.filter((b) => own.has(b.id));
  const whole = { n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0 }, ink = [];
  for (const b of parts) for (const k in whole) whole[k] += b[k];
  for (let i = 0; i < d.length; i++) { on[i] = own.has(groups.label[i]) ? 1 : 0; if (on[i]) ink.push(d[i]); }
  const full = Float32Array.from(ink).sort()[Math.floor(0.9 * ink.length)], low = 2.5 * noise;
  if (ink.length < 6 || full < Math.max(FAINT, 2 * low)) return null;
  // How much of each pixel the mark covers: all of it at the mark's own distance from the ground, none at the
  // ground's noise, and only on the mark and the one pixel round it, where its edge fades out. Light adds up, so a
  // pixel half on the mark is half-way between the two colours, and blur leaves that half-way line where it was:
  // the soft edge is made steeper about it, and a mark seen soft reads as the same mark seen sharp.
  const near = box(Float32Array.from(on), w, h, 1); let cover = new Float32Array(w * h), m = 0, mx = 0, my = 0, mr = 0;
  for (let i = 0; i < d.length; i++) if (near[i] > 0) cover[i] = Math.min(1, Math.max(0, 0.5 + CRISP * ((d[i] - low) / (full - low) - 0.5)));
  for (let i = 0; i < d.length; i++) { m += cover[i]; mx += cover[i] * (i % w + 0.5); my += cover[i] * (Math.floor(i / w) + 0.5); }
  mx /= m; my /= m;
  for (let i = 0; i < d.length; i++) mr += cover[i] * ((i % w + 0.5 - mx) ** 2 + (Math.floor(i / w) + 0.5 - my) ** 2);
  const spread = Math.sqrt(mr / m), ringWide = REACH * spread / RINGS, slim = (r) => r.long / r.thick;
  // A large mark is softened to the fineness of the rings, so that it reads as the same mark seen small.
  if (ringWide >= 3) cover = box(cover, w, h, Math.floor((ringWide - 1) / 2));
  const rings = new Uint8Array(RINGS * SPOKES);
  for (let r = 0; r < RINGS; r++) for (let s = 0; s < SPOKES; s++) {
    let sum = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const rho = (r + 0.25 + 0.5 * i) * ringWide, th = (s + 0.25 + 0.5 * j) * 2 * Math.PI / SPOKES;
      sum += at(cover, w, h, mx + rho * Math.cos(th), my + rho * Math.sin(th));
    }
    rings[r * SPOKES + s] = Math.round(255 * sum / 4);
  }
  return { rings, across: 2 * Math.SQRT2 * spread, parts: parts.length, slim: slim(rod(whole)), bars: parts.filter((b) => slim(rods[b.id - 1]) > SLIM).length };
}

// How well two descriptions agree at their best turn, and that turn in degrees: 1 when the two cover the same spots,
// 0 when knowing one says nothing of the other (their correlation, each spot counted by its ring's size). Whole
// places are tried first, then quarter places round the best.
function agreement(a, b) {
  const n = RINGS * SPOKES, da = new Float32Array(n), db = new Float32Array(n); let ma = 0, mb = 0, all = 0, vb = 0;
  for (let i = 0; i < n; i++) { const wt = Math.floor(i / SPOKES) + 0.5; ma += wt * a[i]; mb += wt * b[i]; all += wt; }
  for (let i = 0; i < n; i++) { const wt = Math.floor(i / SPOKES) + 0.5; da[i] = a[i] - ma / all; db[i] = wt * (b[i] - mb / all); vb += db[i] ** 2 / wt; }
  // A turn by part of a place blends neighbouring places, which flattens the rings a little: each turn is judged by
  // its own flattened rings, or whole places would always win.
  const slid = (k) => {
    const whole = Math.floor(k / FINE), f = k / FINE - whole; let sum = 0, va = 0;
    for (let r = 0; r < RINGS; r++) for (let s = 0, o = r * SPOKES; s < SPOKES; s++) {
      const u = da[o + (s + whole) % SPOKES] * (1 - f) + da[o + (s + whole + 1) % SPOKES] * f;
      sum += u * db[o + s]; va += (r + 0.5) * u * u;
    }
    return va && vb ? sum / Math.sqrt(va * vb) : 0;
  };
  const round = SPOKES * FINE; let score = -Infinity, turn = 0;
  for (let k = 0; k < round; k += FINE) { const v = slid(k); if (v > score) { score = v; turn = k; } }
  for (let k = turn - FINE + 1, coarse = turn; k < coarse + FINE; k++) { const v = slid((k + round) % round); if (v > score) { score = v; turn = (k + round) % round; } }
  return { score, turn: turn * 360 / round };
}

// The kept mark a description fits best: { name, score, turn, sure }, or null when there is nothing to compare.
// score is the agreement, 1 at most; turn is how far the mark seen is turned from the kept one, in degrees, the way
// the picture's x axis turns towards its y axis. sure only when the agreement passes LIMIT, the best mark of any
// other name is MARGIN behind and the mark seen is at least TINY wide: when not sure, ask a person and do not use the
// name.
export function match(desc, library) {
  if (!desc) return null;
  let best = null, other = 0;
  for (const kept of library) {
    if (!kept.desc) continue;
    const o = agreement(desc.rings, kept.desc.rings);
    if (best && kept.name === best.name) { if (o.score > best.score) best = { name: kept.name, ...o }; continue; }
    if (!best || o.score > best.score) { other = best ? best.score : 0; best = { name: kept.name, ...o }; } else if (o.score > other) other = o.score;
  }
  return best && { ...best, sure: best.score >= LIMIT && best.score - other >= MARGIN && desc.across >= TINY };
}

// ---- Marks in a whole photo. ----
// The places in a photo where a mark may be, largest first, each { x, y, w, h, desc } with the description of what
// stands there, ready for match(). Each is a clump of outlines that stands alone on plain ground, is neither tiny nor
// a large part of the picture nor cut by its edge, is not much longer than wide and has few parts.
// A mark closer to print than about the height of its letters, or closer to an edge than a few pixels, is taken with
// it and missed: crop such a mark by hand.
export function findMarks(p) {
  const step = Math.ceil(Math.max(p.w, p.h) / LONG), w = Math.floor(p.w / step), h = Math.floor(p.h / step);
  // Outlines are looked for in square-root light: there a step from dark to less dark counts about as the eye sees
  // it, and the sensor's noise is nearly the same in shadow and in light.
  const c = planes(p, 0, 0, w, h, step), g = new Float32Array(w * h), some = [];
  for (const ch of c) for (let i = 0; i < ch.length; i++) ch[i] = Math.sqrt(Math.max(0, ch[i]));
  const [red, green, blue] = c.map((ch) => box(ch, w, h, 1));
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    g[i] = Math.sqrt((red[i + 1] - red[i - 1]) ** 2 + (red[i + w] - red[i - w]) ** 2 + (green[i + 1] - green[i - 1]) ** 2 + (green[i + w] - green[i - w]) ** 2 + (blue[i + 1] - blue[i - 1]) ** 2 + (blue[i + w] - blue[i - w]) ** 2);
    if (i % 7 === 0) some.push(g[i]);
  }
  // Most of a photo is plain, so its middle steepness is the noise's; an outline is well above that.
  const steep = Math.max(EDGE, 3 * median(some)), on = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) on[i] = g[i] > steep ? 1 : 0;
  // Each clump as a rod. A large clump that a rod describes badly, being hollow, is set aside: the outline of a spine
  // or a cover, inside which a mark is still alone. A long straight edge or a long line of print stays, as a thin or
  // a thick rod. Specks go too.
  const { label, list } = blobs(on, w, h), most = LARGE * Math.min(w, h), size = (b) => Math.max(b.x1 - b.x0, b.y1 - b.y0) + 1;
  const rods = list.map(rod), kept = list.map((b, k) => b.n >= 4 && !(size(b) > most && b.n < HOLLOW * 4 * rods[k].long * rods[k].thick));
  for (let i = 0; i < label.length; i++) if (label[i] && !kept[label[i] - 1]) label[i] = 0;
  // An outline is found a little way to both sides of the edge itself: each rod is that much fatter than the thing it
  // stands for, and the space between two outlines that much less than between the things.
  for (const r of rods) { r.long = Math.max(0.5, r.long - BAND); r.thick = Math.max(0.5, r.thick - BAND); }
  const head = list.map((_, k) => k), find = (k) => { while (head[k] !== k) k = head[k] = head[head[k]]; return k; };
  for (const [a, b, space] of spaces(label, w, h).between) if (together(rods[a - 1], rods[b - 1], space + 2 * BAND)) head[find(a - 1)] = find(b - 1);
  const things = new Map();
  list.forEach((b, k) => {
    if (!kept[k]) return;
    const t = things.get(find(k));
    if (!t) { things.set(find(k), { ...b, parts: 1 }); return; }
    for (const key of ['n', 'sx', 'sy', 'sxx', 'syy', 'sxy']) t[key] += b[key];
    t.parts++; t.x0 = Math.min(t.x0, b.x0); t.y0 = Math.min(t.y0, b.y0); t.x1 = Math.max(t.x1, b.x1); t.y1 = Math.max(t.y1, b.y1);
  });
  // How far it is from a thing's box to the nearest outline that is not its own, up to `most`: the room there is for
  // the ground to show round it before the crop takes in a neighbour, such as the edge of a narrow spine.
  const clear = (t, key, most) => {
    for (let q = 1; q < most; q++) for (let y = Math.max(0, t.y0 - q); y <= Math.min(h - 1, t.y1 + q); y++) {
      const rim = y === t.y0 - q || y === t.y1 + q;
      for (let x = t.x0 - q; x <= t.x1 + q; x += rim ? 1 : t.x1 - t.x0 + 2 * q) {
        const i = y * w + x;
        if (x >= 0 && x < w && on[i] && !(label[i] && find(label[i] - 1) === key)) return q;
      }
    }
    return most;
  };
  const found = [];
  for (const [key, t] of things) {
    const wide = size(t), all = rod(t);
    if (wide < SMALL || wide > most || t.parts > 2 * PARTS || all.long > 2 * SLIM * all.thick || t.x0 < 2 || t.y0 < 2 || t.x1 > w - 3 || t.y1 > h - 3) continue;
    const room = Math.max(3, clear(t, key, Math.ceil(ROOM * wide))), x = Math.max(0, t.x0 - room), y = Math.max(0, t.y0 - room);
    const place = { x: x * step, y: y * step, w: (Math.min(w, t.x1 + 1 + room) - x) * step, h: (Math.min(h, t.y1 + 1 + room) - y) * step }, desc = describe(p, place);
    if (desc && desc.across >= WHOLE * wide * step && desc.parts <= PARTS && desc.slim <= SLIM && desc.bars < 2) found.push({ ...place, desc });
  }
  return found.sort((a, b) => b.w * b.h - a.w * a.h);
}
