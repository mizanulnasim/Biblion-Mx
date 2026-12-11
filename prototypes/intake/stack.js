// One picture sharp from the board to the top of the book, out of several taken at different focus settings.
//
// The phone's lens cannot hold the board (and its rulers) and a book's top, up to 30 cm nearer, in focus at once, and
// the owner decided that the intake must not rely on one locked focus: the phone takes the same view at several focus
// settings and the frames are put together, each place taken from the frame that is sharp there.
// Refocusing moves the lens, which makes the whole picture slightly larger or smaller about its middle and may nudge it
// by a pixel or two, so every frame is first fitted to the first one: one scale about the centre and one shift.
// Sharpness is what a blur takes away: the strength of the finest detail (how much each pixel differs from its four
// neighbours), gathered over a small window. Sensor noise is fine detail too, so its strength is measured and taken
// off first; noise alone then counts as nothing.
// A frame may also come out brighter or darker than the first (the phone may expose anew when it refocuses): the fit
// finds by how much, and the frame is brought to the first one's brightness.
// A fit is not always to be had: plain frames, or stripes that look the same slid along, do not say where a frame
// belongs. Such a frame is not moved and is left out of the stack, and the caller is told.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1, as in colour.js.

import { picture } from './colour.js';

const TILE = 8;      // side of the squares the noise is measured in
const OVER = 2;      // detail must be this many times the noise to count: bare noise wanders up to nearly twice its mean
const POWER = 6;     // how firmly the sharper frame wins: twice as sharp gets 64 times the say
const BREATH = 0.05; // refocusing changes the picture's size by no more than this
const NUDGE = 0.03;  // and moves it by no more than this share of its longer side
const SHARED = 0.5;  // a fitted frame and the first must share at least this much of their coarse shapes
const ONEWAY = 0.02; // the direction the shapes hold a frame least in must hold it this well against the best

function lumMap(p) {
  const L = new Float32Array(p.w * p.h), d = p.d;
  for (let i = 0, k = 0; i < L.length; i++, k += 3) L[i] = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
  return L;
}

// The mean over a (2r+1)-square window, shrunk at the picture's border so the border is not darkened.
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
// Twice over, a box becomes a soft-edged window, which leaves no square pattern behind.
const soft = (a, w, h, r) => box(box(a, w, h, r), w, h, r);

// ---- How strong the noise is. ----
// Noise differs from one pixel to the next in every direction at once; anything the lens has drawn changes smoothly
// along at least one. So the measure is each pixel against its eight neighbours in a pattern that a smooth slope, edge
// or curve leaves at nothing, and the middle value of all the squares is taken, which a few busy ones do not move.
// Given several frames of one view, each square is taken from the frame where it is quietest: where one frame is sharp
// another is out of focus and shows the bare noise. The frames should be as the camera gave them: one that has been
// moved by part of a pixel has had its noise smoothed and would pass for quieter than the rest. gains says how much
// each is brightened afterwards, which brightens its noise as much. The answer is in the units of focus() below (a
// pixel against its four neighbours gathers 20 times the noise, this pattern 36 times).
export function noiseOf(frames, gains = []) {
  const { w, h } = frames[0], quietest = [];
  for (const [k, p] of frames.entries()) {
    const L = lumMap(p), g2 = (gains[k] ?? 1) ** 2; let t = 0;
    for (let ty = 1; ty + TILE < h; ty += TILE) for (let tx = 1; tx + TILE < w; tx += TILE, t++) {
      let s = 0;
      for (let y = ty; y < ty + TILE; y++) for (let x = tx; x < tx + TILE; x++) {
        const i = y * w + x, v = 4 * L[i] - 2 * (L[i - 1] + L[i + 1] + L[i - w] + L[i + w]) + L[i - w - 1] + L[i - w + 1] + L[i + w - 1] + L[i + w + 1];
        s += v * v;
      }
      quietest[t] = Math.min(quietest[t] ?? Infinity, g2 * s / (TILE * TILE));
    }
  }
  quietest.sort((a, b) => a - b);
  return (quietest[quietest.length >> 1] ?? 0) * 20 / 36;
}

// ---- How sharp, where. ----
function focus(p, noise) {
  const { w, h } = p, L = lumMap(p), e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w];
    e[i] = v * v;
  }
  const map = soft(e, w, h, 2);
  for (let i = 0; i < map.length; i++) map[i] = Math.max(0, map[i] - OVER * noise);
  return map;
}
// One picture alone cannot tell noise from print as fine as a pixel, which then counts as noise: to compare frames of
// one view, give all of them the noise measured from them together, noiseOf([...]).
export const sharpness = (p, noise = noiseOf([p])) => focus(p, noise);

// One number for a picture, or for the part where mask is not zero: of two frames of one scene the sharper has more.
export function scoreOf(p, mask, noise) {
  const s = sharpness(p, noise); let sum = 0, n = 0;
  for (let i = 0; i < s.length; i++) if (!mask || mask[i]) { sum += s[i]; n++; }
  return n ? sum / n : 0;
}

// ---- Lining a frame up with the first. ----
// Bilinear, on a one-channel map, at pixel indices.
function at(a, w, x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + w] * (1 - fx) + a[i + w + 1] * fx) * fy;
}
// Three unknowns, by cofactors; null where the picture has nothing to hold on to.
function solve3(m, b) {
  const [a, bb, c, d, e, f, g, hh, i] = m, A = e * i - f * hh, B = f * g - d * i, C = d * hh - e * g, det = a * A + bb * B + c * C;
  if (!(Math.abs(det) > 0)) return null;
  return [
    (A * b[0] + (c * hh - bb * i) * b[1] + (bb * f - c * e) * b[2]) / det,
    (B * b[0] + (a * i - c * g) * b[1] + (c * d - a * f) * b[2]) / det,
    (C * b[0] + (bb * g - a * hh) * b[1] + (a * e - bb * d) * b[2]) / det,
  ];
}
// For one axis, the four neighbours each new pixel is made from and their shares (Catmull-Rom): unlike a two-neighbour
// blend this keeps fine print crisp when a frame is moved by part of a pixel.
function taps(n, s, d) {
  const from = new Int32Array(n * 4), share = new Float32Array(n * 4), c = n / 2;
  for (let i = 0; i < n; i++) {
    const u = c + s * (i + 0.5 - c) + d - 0.5, u0 = Math.floor(u), t = u - u0;
    share.set([((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2], i * 4);
    for (let k = 0; k < 4; k++) from[i * 4 + k] = Math.max(0, Math.min(n - 1, u0 + k - 1));
  }
  return { from, share };
}
// The picture as seen through the fit, new(x) = gain · old(centre + scale · (x − centre) + shift). The four-neighbour
// blend overshoots beside a hard edge, so each value is held between black and white before the gain.
function warped(p, scale, dx, dy, gain) {
  const { w, h, d } = p, q = picture(w, h), X = taps(w, scale, dx), Y = taps(h, scale, dy), held = (v) => gain * Math.min(1, Math.max(0, v));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const k = (Y.from[y * 4 + j] * w + X.from[x * 4 + i]) * 3, m = Y.share[y * 4 + j] * X.share[x * 4 + i];
      r += m * d[k]; g += m * d[k + 1]; b += m * d[k + 2];
    }
    q.d.set([held(r), held(g), held(b)], (y * w + x) * 3);
  }
  return q;
}
// Whether the coarse shapes of the two frames, as fitted, can be trusted to say where the frame belongs; null if so,
// else why not. Slopes of the one are multiplied with slopes of the other, never with their own: the two frames' noise
// is unrelated and so cancels, where each frame's own noise would pass for shape.
function doubtOf(F, R, w, h, step, scale, dx, dy) {
  const cx = w / 2, cy = h / 2, far = Math.hypot(cx, cy);
  let xx = 0, xy = 0, yy = 0, ss = 0, ef = 0, er = 0;
  for (let y = 1; y < h - 1; y += step) for (let x = 1; x < w - 1; x += step) {
    const px = x + 0.5 - cx, py = y + 0.5 - cy, u = cx + scale * px + dx - 0.5, v = cy + scale * py + dy - 0.5;
    if (u < 1 || v < 1 || u > w - 3 || v > h - 3) continue;
    const fx = at(F, w, u + 1, v) - at(F, w, u - 1, v), fy = at(F, w, u, v + 1) - at(F, w, u, v - 1), i = y * w + x, rx = R[i + 1] - R[i - 1], ry = R[i + w] - R[i - w];
    xx += fx * rx; xy += (fx * ry + fy * rx) / 2; yy += fy * ry; ss += (fx * px + fy * py) * (rx * px + ry * py) / (far * far);
    ef += fx * fx + fy * fy; er += rx * rx + ry * ry;
  }
  if (!(xx + yy >= SHARED * Math.sqrt(ef * er)) || !(ef * er > 0)) return 'the frames share no shapes to fit by';
  const mid = (xx + yy) / 2, off = Math.hypot((xx - yy) / 2, xy);
  if (mid - off < ONEWAY * (mid + off)) return 'the shapes run one way only: the frame could slide along them';
  if (ss < ONEWAY * (mid + off)) return 'the shapes lie too near the middle to show the size';
  return null;
}
// What is at x in ref is at centre + scale · (x − centre) + (dx, dy) in frame, and gain times as bright there. Both are
// blurred alike first, more than any defocus, so a part sharp in one and soft in the other looks the same in both;
// then the blur is halved step by step, each step starting from the last one's answer, so a large move is caught
// first and the fine one last. The gain is one number for the whole frame (light is linear here, so a different
// exposure is a plain factor): the two frames' totals over the part they share, one over the other, found afresh at
// every step. Totals are used because a blur moves light about but leaves the total as it was.
// residual is the RMS difference left between the two at the finest blur, in ref's units. Where the fit cannot be
// trusted (see doubtOf) or is beyond what refocusing does, ok is false, why says which, and the frame is returned
// unmoved: a wrong move would smear the stack, and nothing here says what the right one is.
export function align(frame, ref) {
  if (frame.w !== ref.w || frame.h !== ref.h) throw new Error(`Frames must be the same size: ${frame.w}×${frame.h} against ${ref.w}×${ref.h}`);
  const { w, h } = ref, cx = w / 2, cy = h / 2, F0 = lumMap(frame), R0 = lumMap(ref), r0 = Math.max(2, Math.round(Math.min(w, h) / 48));
  const total = (a) => a.reduce((s, v) => s + v, 0), coarse = { F: soft(F0, w, h, r0), R: soft(R0, w, h, r0), step: Math.max(1, r0 >> 1) };
  let scale = 1, dx = 0, dy = 0, gain = total(R0) / total(F0) || 1, residual = 0;
  for (let r = r0; r >= 1; r >>= 1) {
    const { F, R, step } = r === r0 ? coarse : { F: soft(F0, w, h, r), R: soft(R0, w, h, r), step: Math.max(1, r >> 1) };
    for (let it = 0; it < 12; it++) {
      const m = new Float64Array(9), b = [0, 0, 0]; let sf = 0, sr = 0, ee = 0, n = 0;
      for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy, u = cx + scale * px + dx - 0.5, v = cy + scale * py + dy - 0.5;
        if (u < 1 || v < 1 || u > w - 3 || v > h - 3) continue;
        const gx = (at(F, w, u + 1, v) - at(F, w, u - 1, v)) / 2, gy = (at(F, w, u, v + 1) - at(F, w, u, v - 1)) / 2;
        const f = at(F, w, u, v), j = gx * px + gy * py, e = R[y * w + x] / gain - f;
        m[0] += j * j; m[1] += j * gx; m[2] += j * gy; m[4] += gx * gx; m[5] += gx * gy; m[8] += gy * gy;
        b[0] += j * e; b[1] += gx * e; b[2] += gy * e;
        sf += f; sr += R[y * w + x]; ee += e * e; n++;
      }
      m[3] = m[1]; m[6] = m[2]; m[7] = m[5];
      const t = solve3(m, b);
      if (!t || !(sf > 0 && sr > 0)) break;
      residual = gain * Math.sqrt(ee / n); gain = sr / sf;
      scale += t[0]; dx += t[1]; dy += t[2];
      if (Math.abs(t[0]) * Math.max(w, h) + Math.abs(t[1]) + Math.abs(t[2]) < 0.005) break;
    }
  }
  const sane = Math.abs(scale - 1) <= BREATH && Math.max(Math.abs(dx), Math.abs(dy)) <= NUDGE * Math.max(w, h);
  const why = sane ? doubtOf(coarse.F, coarse.R, w, h, coarse.step, scale, dx, dy) : 'the fit is beyond what refocusing does';
  if (why) return { ok: false, why, scale: 1, dx: 0, dy: 0, gain: 1, residual, frame };
  return { ok: true, scale, dx, dy, gain, residual, frame: warped(frame, scale, dx, dy, gain) };
}

// ---- Putting the frames together. ----
// Each place is taken from the frame sharpest there. Sharpness is first spread over a neighbourhood of r pixels (about
// the width of a defocused edge), because a blurred edge smears faint detail onto the plain ground beside it where the
// sharp frame rightly shows none: spread out, the sharp edge's far greater strength wins there too, so no halo is left.
// Where no frame shows detail (a plain cover, the bare board) all have the same say and the frames are averaged, so
// nothing flickers from one to another. The say changes smoothly from place to place, so no seam is cut.
// A frame whose fit cannot be trusted is left out altogether (leftOut lists such frames; their scale, shift and gain
// read 1, 0 and 1): unmoved it would be right only if the phone had not refocused, which nothing here can tell.
export function stack(frames, r) {
  if (!frames.length) throw new Error('Stacking needs at least one frame');
  const ref = frames[0], { w, h } = ref, cx = w / 2, cy = h / 2, fits = frames.map((f, i) => (i ? align(f, ref) : { ok: true, scale: 1, dx: 0, dy: 0, gain: 1, frame: f }));
  const used = fits.filter((a) => a.ok), fitted = { scales: fits.map((a) => a.scale), shifts: fits.map((a) => [a.dx, a.dy]), gains: fits.map((a) => a.gain), leftOut: fits.flatMap((a, i) => (a.ok ? [] : [i])) };
  // With one frame to go by there is nothing to choose: it is the answer as it stands.
  if (used.length === 1) return { picture: ref, from: new Uint8Array(w * h), ...fitted };
  // One noise level for all, or the same faint detail would count in one frame and not in another. Detail no stronger
  // than the noise decides nothing.
  const index = fits.flatMap((a, i) => (a.ok ? [i] : [])), noise = noiseOf(index.map((i) => frames[i]), used.map((a) => a.gain)), doubt = noise + 1e-12;
  const spreadBy = r ?? Math.max(2, Math.round(Math.min(w, h) / 50)), say = used.map((a) => soft(focus(a.frame, noise), w, h, spreadBy));
  // A frame made larger by refocusing does not reach the first frame's border: it has no say beyond its own edge.
  const reach = used.map((a) => [cx + (0.5 - cx - a.dx) / a.scale, cx + (w - 0.5 - cx - a.dx) / a.scale, cy + (0.5 - cy - a.dy) / a.scale, cy + (h - 0.5 - cy - a.dy) / a.scale]);
  const out = picture(w, h), from = new Uint8Array(w * h), g = new Float64Array(used.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let sum = 0, best = 0;
    for (let k = 0; k < g.length; k++) {
      const [x0, x1, y0, y1] = reach[k], inside = x + 0.5 >= x0 && x + 0.5 <= x1 && y + 0.5 >= y0 && y + 0.5 <= y1;
      sum += g[k] = inside ? ((say[k][i] + doubt) / doubt) ** POWER : 0;
      if (g[k] > g[best]) best = k;
    }
    from[i] = index[best];
    for (let k = 0; k < g.length; k++) { const f = g[k] / sum, d = used[k].frame.d; for (let c = 0; c < 3; c++) out.d[i * 3 + c] += f * d[i * 3 + c]; }
  }
  return { picture: out, from, ...fitted };
}
