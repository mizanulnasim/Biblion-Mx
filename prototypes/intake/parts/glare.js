// ---- Glare: a bulb shining back from the cover. ----
// Print cannot be brighter than white paper, so a place brighter than that (by more than the noise) is a glint, and
// round it, as far again, its fainter edge. A glint is a bulb's mirror image: it stays where it is in the box while the
// book moves, so sliding the book along the bulbs' line, until the glint falls beyond the cover's nearer edge, moves
// it to another part of the cover.
function glint(rho, W) {
  // Brighter than white paper by more than the noise, over a few pixels together (each read as the mean of the 5 × 5
  // round it).
  const { w, h } = rho, S = new Float64Array((w + 1) * (h + 1)), core = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) S[(y + 1) * (w + 1) + x + 1] = lum(rho.d, (y * w + x) * 3) + S[y * (w + 1) + x + 1] + S[(y + 1) * (w + 1) + x] - S[y * (w + 1) + x];
  let n = 0, su = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const m = (S[(y + 3) * (w + 1) + x + 3] - S[(y - 2) * (w + 1) + x + 3] - S[(y + 3) * (w + 1) + x - 2] + S[(y - 2) * (w + 1) + x - 2]) / 25;
    if (m > 1.06) { core[y * w + x] = 1; n++; su += (x + 0.5) / w; }
  }
  if (n < 6) return null;
  const R = Math.max(3, Math.round(Math.sqrt(n / Math.PI))), mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (core[i]) {
    const x = i % w, y = (i / w) | 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && dx * dx + dy * dy <= R * R) mask[Y * w + X] = 1; }
  }
  const u = su / n, area = mask.reduce((a, v) => a + v, 0) / (w * h);
  return { mask, area, small: area <= 0.004, move: u < 0.5 ? Math.round((u + 0.1) * W) : -Math.round((1.1 - u) * W) };
}
// A small glint, taken away by computation: its few pixels are filled in smoothly from the cover round them (each
// becomes the mean of its neighbours, over and over, until nothing changes).
function fillIn(rho, mask) {
  const { w, h } = rho, q = picture(w, h), at = [];
  q.d.set(rho.d);
  for (let i = 0; i < w * h; i++) if (mask[i]) at.push(i);
  for (let it = 0; it < 400; it++) for (const i of at) {
    const x = i % w, y = (i / w) | 0, nb = [x > 0 && i - 1, x < w - 1 && i + 1, y > 0 && i - w, y < h - 1 && i + w].filter((j) => j !== false);
    for (let c = 0; c < 3; c++) q.d[i * 3 + c] = nb.reduce((a, j) => a + q.d[j * 3 + c], 0) / nb.length;
  }
  return q;
}
// Two photos of a side, the book slid between them: where they differ by more than the noise, the darker is the one
// without glare (glare only ever adds light); elsewhere the two are averaged.
function together(a, b) {
  const q = picture(a.w, a.h);
  for (let i = 0; i < q.d.length; i += 3) {
    const la = lum(a.d, i), lb = lum(b.d, i), p = Math.abs(la - lb) > 0.02 + 0.03 * Math.min(la, lb) ? (la < lb ? [a] : [b]) : [a, b];
    for (let c = 0; c < 3; c++) q.d[i + c] = p.reduce((s, x) => s + x.d[i + c], 0) / p.length;
  }
  return q;
}
