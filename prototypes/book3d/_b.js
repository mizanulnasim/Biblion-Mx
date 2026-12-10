// The camera keeps one distance for every book, so all are drawn to one scale: set by the first three samples.
const TALLEST = Math.max(...BOOKS.slice(0, 3).map((b) => b.h));
const WIDEST = Math.max(...BOOKS.slice(0, 3).map((b) => b.w));
const VIEWS = { front: [-2, -38], spine: [-8, 82], back: [-9, 160], edge: [-58, -24] };
// The closest the camera comes, as a share of its usual distance: five times nearer.
const ZMIN = 0.2;
// Pixels per millimetre in the pictures on the book: sharp on a phone held close, light on memory.
const TEXK = 4.4;
const stage = document.getElementById('stage');
const cv = document.getElementById('gl');
let book = BOOKS[0], open = false, turned = 0, bg = 'table', raf = 0, g = null, reading = false, lay = null, faces = [];
// zk is how near the camera has come (1 = its usual distance); zx, zy, zz move the point it looks at, in mm.
// In a set: ox, oz is where a book taken out stands; sf how much the camera frames the whole set; vy how far round it
// the camera has gone; lift how far the chosen book has come out of its place.
const cur = { rx: -9, ry: -26, pose: 0, cover: 0, l0: 0, l1: 0, l2: 0, zk: 1, zx: 0, zy: 0, zz: 0, ox: 0, oz: 0, sf: 0, vy: 0, lift: 0, flip: 0 };
const tgt = { ...cur };
const rad = (a) => (a * Math.PI) / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const lin = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

// ---------- The book's pictures: covers, spine, flap and pages, drawn in millimetres ----------
const FAM = { bn: '"Anek Bangla","Noto Sans Bengali",sans-serif', mono: '"Roboto Mono",ui-monospace,monospace', sans: 'Barlow,system-ui,sans-serif', book: '"Libre Caslon Text",Georgia,serif' };
function wrap(x, text, maxW, indent) {
  const out = [];
  let line = '', lim = maxW - indent;
  for (const w of text.split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (line && x.measureText(t).width > lim) { out.push(line); line = w; lim = maxW; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
// Lines of text from a top edge; a fact the camera read is remembered as a box round its lines.
function text(x, face, s, o) {
  const { left, top, width, size, lh = 1.4, indent = 0, align = 'left', f, weight = 400, fam, color = '#2f2a22', alpha = 1, maxY = Infinity, dry = false } = o;
  x.font = `${weight} ${size}px ${fam}`;
  x.fillStyle = color; x.globalAlpha = alpha; x.textBaseline = 'middle';
  const step = size * lh;
  let y = top, x0 = Infinity, x1 = -Infinity;
  wrap(x, s, width, indent).forEach((l, i) => {
    if (y + step > maxY + 0.01) return;
    const w = x.measureText(l).width, lx = align === 'center' ? left + (width - w) / 2 : align === 'right' ? left + width - w : left + (i ? 0 : indent);
    if (!dry) x.fillText(l, lx, y + step / 2);
    x0 = Math.min(x0, lx); x1 = Math.max(x1, lx + w);
    y += step;
  });
  x.globalAlpha = 1;
  if (f && !dry && x1 > x0) face.marks.push({ f, x: x0 - 0.8, y: top + step * 0.1 - 0.4, w: x1 - x0 + 1.6, h: y - top - step * 0.2 + 0.8 });
  return y;
}
function cover(x, b, W, H) {
  const a = rad(155), dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(W * dx) + Math.abs(H * dy);
  const gr = x.createLinearGradient(W / 2 - (dx * len) / 2, H / 2 - (dy * len) / 2, W / 2 + (dx * len) / 2, H / 2 + (dy * len) / 2);
  gr.addColorStop(0, b.c2); gr.addColorStop(1, b.c1);
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
}
function art(x, b, W, H) {
  x.save();
  if (b.art === 'waves') {
    x.scale(W / 100, H / 150); x.fillStyle = b.c2;
    for (let i = 0; i < 6; i++) {
      const y = 82 + i * 11;
      x.beginPath(); x.moveTo(0, y); x.quadraticCurveTo(25, y - 9, 50, y); x.quadraticCurveTo(75, y + 9, 100, y); x.lineTo(100, 150); x.lineTo(0, 150); x.closePath();
      x.globalAlpha = 0.2 + i * 0.1; x.fill();
    }
  } else if (b.art === 'moon') {
    const s = Math.max(W / 100, H / 150);
    x.translate((W - 100 * s) / 2, (H - 150 * s) / 2); x.scale(s, s);
    const disc = (cx, cy, r, c) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = c; x.fill(); };
    disc(64, 58, 30, '#fff4d2'); disc(52, 50, 27, b.c1);
    x.globalAlpha = 0.88; x.fillStyle = '#2b2418'; x.fillRect(0, 118, 100, 32);
  } else {
    x.scale(W / 100, H / 150); x.fillStyle = b.c2;
    for (let i = 0; i < 24; i++) { const hh = 18 + ((i * 37) % 40); x.globalAlpha = 0.3 + (i % 4) * 0.15; x.fillRect((i % 6) * 17 + 2, 150 - hh - Math.floor(i / 6) * 6, 13, hh); }
    x.globalAlpha = 0.8; x.strokeStyle = '#e8c77a'; x.lineWidth = 0.6; x.strokeRect(6, 6, 88, 138);
  }
  x.restore();
}
// The newer covers each lay out their own type round their picture. Sizes are in millimetres; a title is shrunk to fit.
const fit = (x, s, size, weight, fam, width) => { x.font = `${weight} ${size}px ${fam}`; return Math.min(size, (size * width) / x.measureText(s).width); };
function weave(x, b, W, H) {
  x.fillStyle = b.c1; x.fillRect(0, 0, W, H);
  const r = seededJS(b.id.length * 97 + W);
  // Mottling where the cloth has faded unevenly, then the weave itself, one thread every 0.45 mm each way.
  for (let i = 0; i < 40; i++) { x.globalAlpha = 0.02 + r() * 0.025; x.fillStyle = r() > 0.5 ? b.c2 : '#000'; x.beginPath(); x.ellipse(r() * W, r() * H, 8 + r() * 30, 6 + r() * 22, r() * 3, 0, 7); x.fill(); }
  x.lineWidth = 0.16;
  for (let i = 0; i < W; i += 0.45) { x.globalAlpha = 0.1 + r() * 0.08; x.strokeStyle = r() > 0.5 ? b.c2 : '#000'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let j = 0; j < H; j += 0.45) { x.globalAlpha = 0.08 + r() * 0.06; x.strokeStyle = r() > 0.5 ? b.c2 : '#000'; x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
  x.globalAlpha = 1;
}
function seededJS(n) { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const FRONTS = {
  // Huge type running off the edge, the title again up the left side.
  type(x, f, b, W, H, fam) {
    x.fillStyle = b.c1; x.fillRect(0, 0, W, H);
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
    x.font = `600 ${H * 0.34}px ${fam}`; x.fillStyle = b.ink; x.textBaseline = 'alphabetic'; x.fillText(b.title, W * 0.3, H * 0.4);
    x.restore();
    x.save(); x.translate(W * 0.13, H * 0.93); x.rotate(-Math.PI / 2);
    text(x, f, b.title, { left: 0, top: -W * 0.07, width: H * 0.8, size: fit(x, b.title, W * 0.12, 600, fam, H * 0.6), lh: 1.1, weight: 600, fam, color: b.ink, f: 'title' });
    x.restore();
    let y = text(x, f, b.sub, { left: W * 0.3, top: H * 0.46, width: W * 0.62, size: 5, lh: 1.3, fam, color: b.ink, alpha: 0.85 });
    text(x, f, b.author, { left: W * 0.3, top: y + 2, width: W * 0.62, size: 4.4, lh: 1.3, fam, color: b.ink, alpha: 0.85, f: 'author' });
    text(x, f, b.publisher.split(',')[0], { left: W * 0.3, top: H - 12, width: W * 0.62, size: 3.4, lh: 1.2, fam, color: b.ink, alpha: 0.7, f: 'publisher' });
  },
  // A serif title over a framed picture: a quiet room in winter sun, a window's light on the wall and a vase on a table.
  frame(x, f, b, W, H, fam) {
    cover(x, b, W, H);
    const t = fit(x, b.title, 26, 700, FAM.book, W * 0.84);
    let y = text(x, f, b.title, { left: W * 0.08, top: H * 0.06, width: W * 0.9, size: t, lh: 1.05, weight: 700, fam: FAM.book, color: b.ink, f: 'title' });
    text(x, f, b.sub, { left: W * 0.08, top: y + 1, width: W * 0.84, size: 4, lh: 1.3, fam: FAM.sans, color: b.ink, alpha: 0.75 });
    const px = W * 0.16, py = H * 0.3, pw = W * 0.68, ph = H * 0.5;
    x.save(); x.beginPath(); x.rect(px, py, pw, ph); x.clip();
    const wall = x.createLinearGradient(px, py, px + pw, py + ph); wall.addColorStop(0, '#b9a58c'); wall.addColorStop(1, '#8f7a63'); x.fillStyle = wall; x.fillRect(px, py, pw, ph);
    // The window's light on the wall, slanting, with the shadow of its bars.
    const win = (a, b2, c, d2) => { x.beginPath(); x.moveTo(px + pw * a[0], py + ph * a[1]); x.lineTo(px + pw * b2[0], py + ph * b2[1]); x.lineTo(px + pw * c[0], py + ph * c[1]); x.lineTo(px + pw * d2[0], py + ph * d2[1]); x.fill(); };
    x.fillStyle = '#efe2cc'; win([0.38, 0.08], [0.86, 0.0], [0.92, 0.6], [0.44, 0.66]);
    x.fillStyle = '#b9a58c'; win([0.6, 0.05], [0.64, 0.045], [0.7, 0.63], [0.66, 0.635]); win([0.41, 0.36], [0.89, 0.29], [0.895, 0.32], [0.415, 0.39]);
    // The table, its top catching the light, and its shadow under.
    x.fillStyle = '#5d4a39'; x.fillRect(px, py + ph * 0.72, pw, ph * 0.28);
    x.fillStyle = '#7b6450'; x.fillRect(px, py + ph * 0.7, pw, ph * 0.035);
    // A pale vase with one bare branch, lit from the left.
    const vx = px + pw * 0.3, vy = py + ph * 0.7, vg = x.createLinearGradient(vx - 9, 0, vx + 9, 0); vg.addColorStop(0, '#f3ece0'); vg.addColorStop(1, '#b7ab98');
    x.fillStyle = vg; x.beginPath(); x.moveTo(vx - 3, vy - ph * 0.3); x.quadraticCurveTo(vx - 12, vy - ph * 0.12, vx - 8, vy); x.lineTo(vx + 8, vy); x.quadraticCurveTo(vx + 12, vy - ph * 0.12, vx + 3, vy - ph * 0.3); x.fill();
    x.strokeStyle = '#3e3128'; x.lineWidth = 0.7; x.lineCap = 'round'; x.beginPath(); x.moveTo(vx, vy - ph * 0.3); x.quadraticCurveTo(vx + 4, vy - ph * 0.5, vx + 14, vy - ph * 0.62); x.moveTo(vx + 2, vy - ph * 0.42); x.lineTo(vx - 6, vy - ph * 0.52); x.stroke();
    x.fillStyle = 'rgba(40,28,20,.25)'; x.beginPath(); x.ellipse(vx + 14, vy - 1, 16, 2.2, 0, 0, 7); x.fill();
    x.restore();
    x.strokeStyle = b.ink; x.lineWidth = 0.9; x.strokeRect(px - 2.5, py - 2.5, pw + 5, ph + 5);
    text(x, f, b.author, { left: W * 0.08, top: H - 15, width: W * 0.84, size: 4.2, lh: 1.3, fam: FAM.sans, weight: 500, color: b.ink, f: 'author' });
    text(x, f, b.publisher.split(',')[0], { left: W * 0.08, top: H - 9, width: W * 0.84, size: 3.2, lh: 1.2, fam: FAM.sans, color: b.ink, alpha: 0.7, f: 'publisher' });
  },
  // Capitals at the head; under them a tall figure in a long coat, washed in with ink.
  ink(x, f, b, W, H) {
    cover(x, b, W, H);
    const t = b.title.toUpperCase(), size = fit(x, t, 30, 700, FAM.sans, W * 0.84);
    let y = text(x, f, t, { left: W * 0.08, top: H * 0.05, width: W * 0.9, size, lh: 1, weight: 700, fam: FAM.sans, color: b.ink, f: 'title' });
    if (b.sub) text(x, f, b.sub.toUpperCase(), { left: W * 0.08, top: y + 1, width: W * 0.84, size: 3.4, lh: 1.3, weight: 500, fam: FAM.sans, color: b.ink, alpha: 0.8 });
    const r = seededJS(7), cx = W * 0.56, top = H * 0.34;
    x.save();
    for (let k = 0; k < 26; k++) {
      x.globalAlpha = 0.12 + r() * 0.2; x.fillStyle = r() > 0.3 ? '#1a1a1a' : '#555';
      const w0 = 5 + r() * 4, w1 = 15 + r() * 9, s0 = (r() - 0.5) * 5, len = H * (0.5 + r() * 0.08);
      x.beginPath(); x.moveTo(cx - w0 + s0, top + 14); x.quadraticCurveTo(cx - w1 * 0.8, top + len * 0.5, cx - w1 + s0, top + len); x.lineTo(cx + w1 * 0.7 + s0, top + len - 2); x.quadraticCurveTo(cx + w1 * 0.4, top + len * 0.45, cx + w0 + s0, top + 14); x.closePath(); x.fill();
    }
    x.globalAlpha = 0.85; x.fillStyle = '#151515';
    x.beginPath(); x.ellipse(cx + 1, top + 7, 4.2, 5, 0.15, 0, 7); x.fill();
    x.beginPath(); x.ellipse(cx + 1.5, top + 2.6, 9, 1.6, -0.1, 0, 7); x.fill();
    x.fillRect(cx - 2 + 0.5, top + H * 0.56, 1.3, 7); x.fillRect(cx + 4, top + H * 0.56, 1.3, 7);
    x.restore();
    text(x, f, b.author, { left: W * 0.08, top: H - 13, width: W * 0.84, size: 4, lh: 1.3, weight: 600, fam: FAM.sans, color: b.ink, f: 'author' });
    text(x, f, b.publisher.split(',')[0], { left: W * 0.08, top: H - 7.5, width: W * 0.84, size: 3, lh: 1.2, fam: FAM.sans, color: b.ink, alpha: 0.7, f: 'publisher' });
  },
  // A white bloom on black: layered petals, each a soft cup catching the light.
  bloom(x, f, b, W, H) {
    cover(x, b, W, H);
    const t = b.title.toUpperCase(), size = fit(x, t, 22, 700, FAM.sans, W * 0.84);
    let y = text(x, f, t, { left: W * 0.08, top: H * 0.06, width: W * 0.9, size, lh: 1.05, weight: 700, fam: FAM.sans, color: b.ink, f: 'title' });
    if (b.sub) text(x, f, b.sub.toUpperCase(), { left: W * 0.08, top: y + 1, width: W * 0.84, size: 3.4, lh: 1.3, weight: 500, fam: FAM.sans, color: b.ink, alpha: 0.8 });
    const cx = W * 0.5, cy = H * 0.6, r = seededJS(3);
    for (let ring = 0; ring < 5; ring++) {
      const R = (34 - ring * 6.5) * W / 120, n = 7 - (ring > 2 ? 2 : 0);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + ring * 0.6 + r() * 0.3, px = cx + Math.cos(a) * R * 0.45, py = cy + Math.sin(a) * R * 0.45;
        const g = x.createRadialGradient(px - Math.cos(a) * R * 0.2, py - Math.sin(a) * R * 0.2, 1, px, py, R * 0.62);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e9e7e2'); g.addColorStop(1, '#a9a7a3');
        x.fillStyle = g; x.beginPath(); x.ellipse(px, py, R * 0.55, R * 0.42, a, 0, 7); x.fill();
      }
    }
    x.fillStyle = '#d8c58a'; x.beginPath(); x.arc(cx, cy, W / 40, 0, 7); x.fill();
    text(x, f, b.author, { left: W * 0.08, top: H - 14, width: W * 0.84, size: 4.2, lh: 1.3, weight: 600, fam: FAM.sans, color: b.ink, f: 'author' });
    text(x, f, b.publisher.split(',')[0], { left: W * 0.08, top: H - 8, width: W * 0.84, size: 3, lh: 1.2, fam: FAM.sans, color: b.ink, alpha: 0.7, f: 'publisher' });
  },
  // Cloth with the title stamped in gold inside a ruled frame.
  cloth(x, f, b, W, H, fam) {
    weave(x, b, W, H);
    x.strokeStyle = b.ink; x.globalAlpha = 0.85; x.lineWidth = 0.6; x.strokeRect(8, 8, W - 16, H - 16); x.lineWidth = 0.3; x.strokeRect(10, 10, W - 20, H - 20); x.globalAlpha = 1;
    const tf = b.bn ? fam : FAM.book, size = fit(x, b.title, b.bn ? 12 : 10, b.bn ? 600 : 700, tf, W * 0.7);
    const y = text(x, f, b.title, { left: W * 0.15, top: H * 0.3, width: W * 0.7, size, lh: 1.2, weight: b.bn ? 600 : 700, fam: tf, color: b.ink, align: 'center', f: 'title' });
    text(x, f, b.author, { left: W * 0.15, top: y + 4, width: W * 0.7, size: 4.4, lh: 1.3, fam: tf, color: b.ink, align: 'center', alpha: 0.9, f: 'author' });
    text(x, f, b.publisher.split(',')[0], { left: W * 0.15, top: H - 22, width: W * 0.7, size: 3.2, lh: 1.2, fam: tf, color: b.ink, align: 'center', alpha: 0.8, f: 'publisher' });
  },
};
// EAN-13 bars from the ISBN.
const EL = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EG = EL.map((c) => [...c].map((v) => (v === '0' ? '1' : '0')).reverse().join(''));
const ER = EL.map((c) => [...c].map((v) => (v === '0' ? '1' : '0')).join(''));
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function bars(isbn) {
  const d = [...isbn.replace(/\D/g, '')].map(Number);
  return '101' + d.slice(1, 7).map((n, i) => (PAR[d[0]][i] === 'L' ? EL : EG)[n]).join('') + '01010' + d.slice(7).map((n) => ER[n]).join('') + '101';
}
const PAPER = '#f2ecdf', INK = '#2f2a22';
// One page: the title page, the imprint page after it, or a text page.
function page(x, face, kind, n) {
  const b = book, W = face.W, H = face.H, pad = W * 0.1, size = b.bn ? 4.8 : 4.3, fam = b.bn ? FAM.bn : FAM.book, width = W - 2 * pad, bottom = H - W * 0.09;
  x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
  if (kind === 'title') {
    const big = size * 8.4 / 4.3;
    const block = (y, dry) => { y = text(x, face, b.title, { left: pad, top: y, width, size: big, lh: 1.2, weight: 600, fam, align: 'center', f: 'title', dry }); return text(x, face, b.author, { left: pad, top: y + size * 1.2, width, size, lh: 1.5, fam, align: 'center', f: 'author', dry }); };
    block((H - block(0, true)) / 2 - H * 0.04, false);
    text(x, face, b.publisher, { left: pad, top: bottom - size * 0.85 * 1.5, width, size: size * 0.85, lh: 1.5, fam, align: 'center', f: 'publisher' });
  } else if (kind === 'imprint') {
    const s = size * 4.6 / 4.3, rows = [[b.title, 'title'], [b.author, 'author'], null, [b.edition, 'edition'], [b.publisher, 'publisher'], [b.cover], [b.printer, 'printer'], null, [`ISBN ${b.isbn}`, 'isbn'], [b.price, 'price']];
    let y = bottom - rows.reduce((h, r) => h + (r ? s * 1.7 : s), 0);
    for (const r of rows) { if (!r) { y += s; continue; } y = text(x, face, r[0], { left: pad, top: y, width, size: s, lh: 1.7, fam, f: r[1] }); }
  } else {
    let y = pad;
    if (kind === 0) y = text(x, face, b.chapter, { left: pad, top: y, width, size: size * 5.6 / 4.3, lh: 1.25, weight: 600, fam }) + size * 5.6 / 4.3 * 0.8;
    for (let j = 0; j < 4; j++) y = text(x, face, b.text[(kind + j) % 4], { left: pad, top: y, width, size, lh: 1.5, indent: size * 1.4, fam, maxY: bottom - size * 1.5 }) + size * 0.55;
    text(x, face, String(n), { left: 0, top: H * 0.95 - 3.4 * 1.4, width: W, size: 3.4, fam, align: 'center', color: '#8a8273' });
  }
}
// The pictures of this book, each with where it is on the book and the facts read from it.
function makeFaces() {
  const b = book, W = b.w, H = b.h, D = b.d, ink = b.ink || '#fff', title = b.bn ? FAM.bn : FAM.mono;
  const list = [
    { key: 'front', place: 'front', W, H, draw(x, f) {
      if (FRONTS[b.art]) return FRONTS[b.art](x, f, b, W, H, title);
      cover(x, b, W, H); art(x, b, W, H);
      let y = text(x, f, b.title, { left: W * 0.09, top: W * 0.09, width: W * 0.82, size: b.bn ? 10 : 8, lh: 1.15, weight: 600, fam: title, color: ink, f: 'title' });
      text(x, f, b.author, { left: W * 0.09, top: y + 2.2, width: W * 0.82, size: 4.4, lh: 1.4, fam: title, color: ink, alpha: 0.92, f: 'author' });
      text(x, f, b.publisher.split(',')[0], { left: W * 0.09, top: H - W * 0.08 - 3.6, width: W * 0.82, size: 3, lh: 1.2, weight: 500, fam: title, color: ink, alpha: 0.8, f: 'publisher' });
    } },
    { key: 'back', place: 'back', W, H, draw(x, f) {
      if (b.art === 'cloth') weave(x, b, W, H); else cover(x, b, W, H);
      text(x, f, b.flap || b.bn ? b.text[0] : b.blurbEn, { left: W * 0.1, top: W * 0.1, width: W * 0.8, size: 4.4, lh: 1.45, fam: b.bn ? FAM.bn : FAM.sans, color: ink, f: b.flap ? '' : 'desc' });
      const code = bars(b.isbn), bw = code.length * 0.36, bx = W * 0.92 - bw - 5, by = H * 0.93 - 17;
      x.fillStyle = '#fff'; x.fillRect(bx, by, bw + 5, 17);
      text(x, f, b.printed, { left: bx, top: by + 1, width: bw + 5, size: 2.4, lh: 1.1, weight: 500, fam: FAM.mono, color: '#111', align: 'center', f: 'price' });
      x.fillStyle = '#111';
      [...code].forEach((c, i) => { if (c === '1') x.fillRect(bx + 2.5 + i * 0.36, by + 3.8, 0.37, 9); });
      text(x, f, b.isbn, { left: bx, top: by + 13.2, width: bw + 5, size: 2.4, lh: 1.1, weight: 500, fam: FAM.mono, color: '#111', align: 'center', f: 'isbn' });
    } },
    { key: 'spine', W: D, H, draw(x) {
      if (b.art === 'cloth') {
        weave(x, b, D, H);
        x.fillStyle = b.ink; x.globalAlpha = 0.85; for (const y of [10, 12, H - 12, H - 10]) x.fillRect(1, y, D - 2, 0.6); x.globalAlpha = 1;
      } else cover(x, b, D, H);
      const s = b.title + (b.d > 16 ? ` · ${b.author}` : '');
      let size = Math.min(4.6, D * 0.5);
      x.font = `600 ${size}px ${title}`;
      size *= Math.min(1, (H * 0.86) / x.measureText(s).width);
      x.save(); x.translate(D / 2, H / 2); x.rotate(Math.PI / 2);
      x.font = `600 ${size}px ${title}`; x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 0, 0);
      x.restore(); x.textAlign = 'left';
    } },
    // Inside the front cover; the flap folds in from the fore-edge, which is on the left when the cover lies open.
    { key: 'inside', place: b.flap ? 'flap' : '', W, H, draw(x, f) {
      x.fillStyle = '#efe6d4'; x.fillRect(0, 0, W, H);
      if (!b.flap) return;
      const fw = W * 0.72, gr = x.createLinearGradient(fw, 0, fw + 3, 0);
      gr.addColorStop(0, 'rgba(60,40,20,.28)'); gr.addColorStop(1, 'rgba(60,40,20,0)');
      x.fillStyle = gr; x.fillRect(fw, 0, 3, H);
      x.fillStyle = '#f6f1e6'; x.fillRect(0, 0, fw, H);
      const fam = b.bn ? FAM.bn : FAM.sans, pad = fw * 0.11, size = 4.3;
      let y = text(x, f, b.flap.price, { left: pad, top: fw * 0.14, width: fw - 2 * pad, size, lh: 1.55, weight: 600, fam, align: 'right', f: 'price' }) + size * 1.4;
      for (const t of b.flap.text) y = text(x, f, t, { left: pad, top: y, width: fw - 2 * pad, size, lh: 1.55, fam, f: 'desc' }) + size * 0.8;
    } },
  ];
  const lp = lay.lp, ph = lay.ph;
  [['title', 'title', 1], ['imprint', 'imprint', 2], ['p3', 0, 3], ['p4', 1, 4], ['p5', 2, 5], ['p6', 3, 6], ['p7', 3, 7]].forEach(([key, kind, n]) => list.push({ key, place: { title: 'title', imprint: 'imprint' }[key] || '', W: lp, H: ph, draw(x, f) { page(x, f, kind, n); } }));
  return list.map((f, i) => ({ ...f, id: i + 1, marks: [] }));
}
// Draws a picture at k pixels per millimetre; the facts on it are measured as it is drawn.
function paint(face, canvas, k) {
  canvas.width = Math.round(face.W * k); canvas.height = Math.round(face.H * k);
  const x = canvas.getContext('2d');
  x.setTransform(canvas.width / face.W, 0, 0, canvas.height / face.H, 0, 0);
  face.marks = [];
  face.draw(x, face);
  return x;
}
const faceBy = (k) => faces.find((f) => f.key === k);

// ---------- The book's shape, in millimetres ----------
// x runs from the spine to the fore-edge, y from the tail to the head, z from the back cover to the front.
const NB = 12, NR = 14, NS = NB + NR + 1, NY = 9;
function layout() {
  const b = book, W = b.w, H = b.h, D = b.d, inset = b.hard ? 3 : 0.6, board = b.hard ? 2.4 : 0.5;
  const lp = W - inset - 0.4, ph = H - 2 * inset, top = D / 2 - board, floor = -D / 2 + board;
  const gutter = floor + Math.max(2, (D - 2 * board) * 0.3), c = lp * 0.3;
  const sheet = (o) => {
    const S = [];
    for (let i = 0; i <= NB; i++) S.push((c * i) / NB);
    for (let i = 1; i <= NR; i++) S.push(c + ((o.L - c) * i) / NR);
    return { c, S, dir: 0, yg: 0.3, ...o };
  };
  // Each sheet rests at zR on the right and zL on the left; open, its spine end sinks to hOpen in the gutter.
  const sheets = [
    sheet({ key: 'cover', L: W, y0: 0, h: H, t: board, zR: D / 2 - board / 2, zL: -D / 2 + board / 2, hOpen: gutter - board - 0.6, turn: 'cover', arch: 0, curl: 0, f0: 'front', f1: 'inside' }),
    ...[0, 1, 2].map((i) => sheet({ key: `l${i}`, L: lp, y0: inset, h: ph, t: 0, zR: top - 0.25 - 0.3 * i, zL: floor + 0.35 + 0.3 * i, hOpen: gutter, turn: `l${i}`, arch: 2.5, curl: 38, f0: ['title', 'p3', 'p5'][i], f1: ['imprint', 'p4', 'p6'][i] })),
    sheet({ key: 'rest', L: lp, y0: inset, h: ph, t: 0, zR: top - 1.4, zL: 0, hOpen: gutter, turn: '', arch: 2.5, curl: 0, f0: 'p7', f1: '' }),
  ];
  return { W, H, D, inset, board, lp, ph, floor, gutter, sheets };
}
