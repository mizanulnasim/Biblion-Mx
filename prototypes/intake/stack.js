// One picture sharp from the board to the top of the book, out of several taken at different focus settings.
//
// The phone's lens cannot hold the board (and its rulers) and a book's top, up to 30 cm nearer, in focus at once, and
// the owner decided that the intake must not rely on one locked focus: the phone takes the same view at several focus
// settings and the frames are put together, each place taken from the frame that is sharp there.
// Refocusing moves the lens, which makes the whole picture slightly larger or smaller about its middle and may nudge it
// by a pixel or two, so every frame is first fitted to the first one: one scale about the centre and one shift.
// Sharpness is what a blur takes away: the strength of the finest detail (how much each pixel differs from its four
// neighbours), gathered over a small window. Sensor noise is fine detail too, so what the quietest parts of the picture
// show is taken off first; noise alone then counts as nothing.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, linear light 0..1, as in colour.js.

import { picture } from './colour.js';

const TILE = 8;     // side of the squares whose quietest ones show the noise
const QUIET = 0.1;  // the share of squares taken to be bare noise
const OVER = 2.5;   // detail must be this many times the quiet squares' to count: bare noise wanders up to about twice
const POWER = 6;    // how firmly the sharper frame wins: twice as sharp gets 64 times the say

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

// ---- How sharp, where. ----
function focus(p) {
  const { w, h } = p, L = lumMap(p), e = new Float32Array(w * h), tiles = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w];
    e[i] = v * v;
  }
  // A board, a margin or a plain cover always leaves some squares with nothing in them but noise.
  for (let ty = 1; ty + TILE < h; ty += TILE) for (let tx = 1; tx + TILE < w; tx += TILE) {
    let s = 0;
    for (let y = ty; y < ty + TILE; y++) for (let x = tx; x < tx + TILE; x++) s += e[y * w + x];
    tiles.push(s / (TILE * TILE));
  }
  tiles.sort((a, b) => a - b);
  const noise = tiles[Math.floor(tiles.length * QUIET)] ?? 0, map = soft(e, w, h, 2);
  for (let i = 0; i < map.length; i++) map[i] = Math.max(0, map[i] - OVER * noise);
  return { map, noise };
}
export const sharpness = (p) => focus(p).map;

// One number for a picture, or for the part where mask is not zero: of two frames of one scene the sharper has more.
export function scoreOf(p, mask) {
  const s = sharpness(p); let sum = 0, n = 0;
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
// The picture as seen through the fit: new(x) = old(centre + scale · (x − centre) + shift).
function warped(p, scale, dx, dy) {
  const { w, h, d } = p, q = picture(w, h), X = taps(w, scale, dx), Y = taps(h, scale, dy);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const k = (Y.from[y * 4 + j] * w + X.from[x * 4 + i]) * 3, m = Y.share[y * 4 + j] * X.share[x * 4 + i];
      r += m * d[k]; g += m * d[k + 1]; b += m * d[k + 2];
    }
    q.d.set([r, g, b], (y * w + x) * 3);
  }
  return q;
}
// What is at x in ref is at centre + scale · (x − centre) + (dx, dy) in frame. Both are blurred alike first, more than
// any defocus, so a part sharp in one and soft in the other looks the same in both; then the blur is halved step by
// step, each step starting from the last one's answer, so a large move is caught first and the fine one last.
export function align(frame, ref) {
  const { w, h } = ref, cx = w / 2, cy = h / 2, F0 = lumMap(frame), R0 = lumMap(ref);
  let scale = 1, dx = 0, dy = 0;
  for (let r = Math.max(2, Math.round(Math.min(w, h) / 48)); r >= 1; r >>= 1) {
    const F = soft(F0, w, h, r), R = soft(R0, w, h, r), step = Math.max(1, r >> 1);
    for (let it = 0; it < 12; it++) {
      const m = new Float64Array(9), b = [0, 0, 0];
      for (let y = step >> 1; y < h; y += step) for (let x = step >> 1; x < w; x += step) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy, u = cx + scale * px + dx - 0.5, v = cy + scale * py + dy - 0.5;
        if (u < 1 || v < 1 || u > w - 3 || v > h - 3) continue;
        const gx = (at(F, w, u + 1, v) - at(F, w, u - 1, v)) / 2, gy = (at(F, w, u, v + 1) - at(F, w, u, v - 1)) / 2;
        const j = gx * px + gy * py, e = R[y * w + x] - at(F, w, u, v);
        m[0] += j * j; m[1] += j * gx; m[2] += j * gy; m[4] += gx * gx; m[5] += gx * gy; m[8] += gy * gy;
        b[0] += j * e; b[1] += gx * e; b[2] += gy * e;
      }
      m[3] = m[1]; m[6] = m[2]; m[7] = m[5];
      const t = solve3(m, b);
      if (!t) break;
      scale += t[0]; dx += t[1]; dy += t[2];
      if (Math.abs(t[0]) * Math.max(w, h) + Math.abs(t[1]) + Math.abs(t[2]) < 0.005) break;
    }
  }
  return { scale, dx, dy, frame: warped(frame, scale, dx, dy) };
}

// ---- Putting the frames together. ----
// Each place is taken from the frame sharpest there. Sharpness is first spread over a neighbourhood of r pixels (about
// the width of a defocused edge), because a blurred edge smears faint detail onto the plain ground beside it where the
// sharp frame rightly shows none: spread out, the sharp edge's far greater strength wins there too, so no halo is left.
// Where no frame shows detail (a plain cover, the bare board) all have the same say and the frames are averaged, so
// nothing flickers from one to another. The say changes smoothly from place to place, so no seam is cut.
export function stack(frames, r = Math.max(2, Math.round(Math.min(frames[0].w, frames[0].h) / 50))) {
  const ref = frames[0], { w, h } = ref, cx = w / 2, cy = h / 2;
  const fits = frames.map((f, i) => (i ? align(f, ref) : { scale: 1, dx: 0, dy: 0, frame: f }));
  const seen = fits.map((a) => focus(a.frame)), say = seen.map((s) => soft(s.map, w, h, r));
  // Detail no stronger than the noise decides nothing.
  const doubt = seen.reduce((s, f) => s + f.noise, 0) / seen.length + 1e-12;
  // A frame made larger by refocusing does not reach the first frame's border: it has no say beyond its own edge.
  const reach = fits.map((a) => [cx + (0.5 - cx - a.dx) / a.scale, cx + (w - 0.5 - cx - a.dx) / a.scale, cy + (0.5 - cy - a.dy) / a.scale, cy + (h - 0.5 - cy - a.dy) / a.scale]);
  const out = picture(w, h), from = new Uint8Array(w * h), g = new Float64Array(frames.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let sum = 0, best = 0;
    for (let k = 0; k < g.length; k++) {
      const [x0, x1, y0, y1] = reach[k], inside = x + 0.5 >= x0 && x + 0.5 <= x1 && y + 0.5 >= y0 && y + 0.5 <= y1;
      sum += g[k] = inside ? ((say[k][i] + doubt) / doubt) ** POWER : 0;
      if (g[k] > g[best]) best = k;
    }
    from[i] = best;
    for (let k = 0; k < g.length; k++) { const f = g[k] / sum, d = fits[k].frame.d; for (let c = 0; c < 3; c++) out.d[i * 3 + c] += f * d[i * 3 + c]; }
  }
  return { picture: out, from, scales: fits.map((a) => a.scale), shifts: fits.map((a) => [a.dx, a.dy]) };
}
