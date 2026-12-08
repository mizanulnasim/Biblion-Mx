// An event's printed and downloaded pieces, drawn on a canvas in one look
// (owner's choice, 4 Dec 2026): the designed cover that stands in where an
// event has no photo (a block of the event's colour, a halftone, its type
// and title), the phone ticket (the downloaded picture), the paper ticket
// (a strip with a tear-off stub), the picture for sharing (square and
// tall), the QR poster and the emails' title band. Each takes the words
// already made for it (the server's ticket facts, or the event's words), so
// the same ticket reads the same on the screen, in the email, as a picture
// and on paper. An event's co-hosts (owner's choice, 7 Dec 2026) are one
// line of words under its title, and their logos in a row by the shop's:
// as many as fit, each on its own white tile.

import { sheet } from './brand-print.js';
import { qrMatrix } from '../../../shared/lib/qr.js';
import { shades } from '../../../shared/lib/colour.js';

// A printer's point in millimetres: the tickets are laid out in millimetres.
const PT = 0.3528;
const bangla = (s) => /[ঀ-৿]/.test(s);
// The event's colour in the shade that reads on white.
const accentOf = (f) => shades(f.colour).onLight;

// Titles and labels: the lettering of the logo (Roboto Mono; Anek Bangla
// for Bangla), as written.
function display(p, str, x, y, o) {
  p.text(str, x, y, { family: p.B.label, align: 'left', min: o.size / 2, ...o });
}

// The words on at most `max` lines no wider than `width`: the type gets
// smaller until they fit. Returns the lines and the size.
function fit(p, str, family, size, width, max, weight) {
  const words = String(str).split(/[ \n\t]+/).filter(Boolean);
  for (let s = size; ; s *= 0.94) {
    const out = [];
    for (const w of words) {
      const last = out[out.length - 1];
      if (last !== undefined && p.measure(`${last} ${w}`, family, s, weight) <= width) out[out.length - 1] = `${last} ${w}`;
      else out.push(w);
    }
    if ((out.length <= max && out.every((l) => p.measure(l, family, s, weight) <= width)) || s < size / 2) return { out: out.slice(0, max), size: s };
  }
}

// A title on up to `max` lines from baseline y; returns the baseline after the last.
function title(p, str, x, y, { size, width, max = 2, colour }) {
  const bn = bangla(str);
  const f = fit(p, str, p.B.label, size, width * 0.93, max);
  const lead = f.size * (bn ? 1.25 : 1);
  f.out.forEach((l, i) => display(p, l, x, y + i * lead, { size: f.size, colour }));
  return y + f.out.length * lead;
}

// Plain reading text on up to `max` lines; returns the baseline after the last.
function para(p, str, x, y, { size, width, max = 2, colour, weight, align = 'left' }) {
  const lead = size * (bangla(str) ? 1.45 : 1.3);
  const f = fit(p, str, p.B.body, size, width, max, weight);
  f.out.forEach((l, i) => p.text(l, x, y + i * lead, { size: f.size, colour: colour || p.B.muted, weight, align }));
  return y + f.out.length * lead;
}

function dotted(p, x1, y1, x2, y2, size, colour) {
  const { ctx, k } = p;
  ctx.save();
  ctx.strokeStyle = colour || p.B.dots;
  ctx.lineWidth = size * k;
  ctx.lineCap = 'round';
  ctx.setLineDash([0.01, size * 2.4 * k]);
  ctx.beginPath();
  ctx.moveTo(x1 * k, y1 * k);
  ctx.lineTo(x2 * k, y2 * k);
  ctx.stroke();
  ctx.restore();
}

// The line that introduces the co-hosts, under a written title from
// baseline y; returns the baseline after it (y itself with no co-hosts).
const hosted = (p, f, x, y, o) => (f.with_short ? para(p, f.with_short, x, y, o) : y);

// The co-hosts' logos in a row from x, up to `high`: all of them, made
// smaller together where the row would be wider than `width` (owner's
// choice, 8 Dec 2026). On paper they stand bare, like the shop's own; with
// `right` (the share picture: up to x, on the event's colour) each is on a
// white tile. Returns the row's width.
function drawLogos(p, logos, x, y, high, width, right) {
  const { ctx, B, k } = p;
  const shown = logos.filter(Boolean);
  const wide = (h) => shown.reduce((sum, img) => sum + Math.min(h * 3, (h * 0.72 * img.width) / img.height) + h * 0.42, 0);
  const h = high * Math.min(1, width / (wide(high) || 1));
  y += (high - h) / 2;
  const pad = h * 0.14;
  const tiles = [];
  let total = 0;
  for (const img of shown) {
    const w = Math.min(h * 3, ((h - 2 * pad) * img.width) / img.height) + 2 * pad;
    tiles.push([img, w]);
    total += w + pad;
  }
  let at = right ? x - total : x;
  for (const [img, w] of tiles) {
    if (right) {
      ctx.fillStyle = B.paper;
      ctx.beginPath();
      ctx.roundRect(at * k, y * k, w * k, h * k, pad * k);
      ctx.fill();
    }
    const tall = Math.min(h - 2 * pad, ((w - 2 * pad) * img.height) / img.width);
    ctx.drawImage(img, (at + pad) * k, (y + (h - tall) / 2) * k, (w - 2 * pad) * k, tall * k);
    at += w + pad;
  }
  return total;
}

// The designed cover in a 3:2 box (or a shallower one: the emails' band).
// inset: the cream paper showing around the block, as a part of the width
// (none on a ticket). Under the title, the line that introduces the
// co-hosts: the short one where the piece has one, else the whole line.
function drawCover(p, x, y, w, h, f, inset) {
  const { ctx, B, k } = p;
  const m = inset * w;
  const [bx, by, bw, bh] = [x + m, y + m, w - 2 * m, h - 2 * m];
  ctx.fillStyle = B.cream;
  ctx.fillRect(x * k, y * k, w * k, h * k);
  ctx.fillStyle = accentOf(f);
  ctx.fillRect(bx * k, by * k, bw * k, bh * k);
  // The halftone: dots that come in towards the lower right corner.
  const step = bw * 0.019;
  ctx.fillStyle = B.coverInk;
  for (let dy = step / 2; dy < bh; dy += step) {
    for (let dx = step / 2; dx < bw; dx += step) {
      const a = (0.85 * (dx / bw) + 0.45 * (dy / bh) - 0.6) / 0.7;
      if (a > 0) {
        ctx.globalAlpha = Math.min(1, a) * 0.55;
        ctx.beginPath();
        ctx.arc((bx + dx) * k, (by + dy) * k, step * 0.22 * k, 0, 7);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  // The writing's measure: the block's width, or what a 3:2 block as high would have.
  const u = Math.min(bw, bh * 1.5);
  const pad = u * 0.055;
  const bn = bangla(f.title);
  display(p, f.type, bx + pad, by + pad + u * 0.036, { size: u * (bangla(f.type) ? 0.05 : 0.046), colour: B.coverInk, width: bw - 2 * pad });
  dotted(p, bx + pad, by + pad + u * 0.066, bx + bw - pad, by + pad + u * 0.066, u * 0.005, B.coverInk);
  let foot = by + bh - pad * (bn ? 1.2 : 0.9);
  const said = f.with_short || f.with;
  if (said) {
    const s = fit(p, said, B.label, u * 0.034, bw - 2 * pad, 2);
    const step = s.size * (bangla(said) ? 1.5 : 1.3);
    s.out.forEach((l, i) => display(p, l, bx + pad, foot - (s.out.length - 1 - i) * step, { size: s.size, colour: B.coverInk }));
    foot -= s.out.length * step + u * 0.014;
  }
  const t = fit(p, f.title, B.label, u * (bn ? 0.095 : 0.11), (bw - 2 * pad) * 0.93, 3);
  const lead = t.size * (bn ? 1.22 : 0.98);
  t.out.forEach((l, i) => display(p, l, bx + pad, foot - (t.out.length - 1 - i) * lead, { size: t.size, colour: B.coverInk }));
}

// The emails' title band (owner's choice, 7 Dec 2026): the designed cover,
// shallower, 1120 × 600 for an email 560 wide. w: its words (colour, type,
// title, with).
export function mailBand(w) {
  const p = sheet(1120, 600, 1120);
  drawCover(p, 0, 0, 1120, 600, w, 0);
  return p;
}

// The event's picture in a 3:2 box: its photo (filled, never stretched) or
// its designed cover.
function drawPicture(p, x, y, w, h, f, photo, inset = 0) {
  const { ctx, k } = p;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x * k, y * k, w * k, h * k);
  ctx.clip();
  if (photo) {
    const scale = Math.max((w * k) / photo.width, (h * k) / photo.height);
    ctx.drawImage(photo, x * k + (w * k - photo.width * scale) / 2, y * k + (h * k - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
  } else drawCover(p, x, y, w, h, f, inset);
  ctx.restore();
}

// A QR code in a square box, its squares on whole pixels so it stays sharp
// (a little smaller than the box, centred), dark on white with a margin.
function drawQr(p, link, x, y, side) {
  const { ctx, B, k } = p;
  const m = qrMatrix(link);
  const n = m.length + 4;
  const px = Math.max(1, Math.floor((side * k) / n));
  const left = Math.round(x * k + (side * k - px * n) / 2);
  const top = Math.round(y * k + (side * k - px * n) / 2);
  ctx.fillStyle = B.paper;
  ctx.fillRect(left, top, px * n, px * n);
  ctx.fillStyle = B.qr;
  m.forEach((row, r) => row.forEach((dark, c) => {
    if (dark) ctx.fillRect(left + (c + 2) * px, top + (r + 2) * px, px, px);
  }));
}

// The logo `h` high with its right edge (or, left: its left edge) at x.
function drawLogo(p, logo, x, y, h, left = false) {
  if (!logo) return 0;
  const w = (h * logo.width) / logo.height;
  p.image(logo, left ? x : x - w, y, w);
  return w;
}

// One fact: its small label over its value. Returns the value's width.
function fact(p, label, value, x, y, { size = 9, width, weight = 500, colour } = {}) {
  const bn = bangla(label);
  display(p, label, x, y, { size: (bn ? 8 : 7) * PT, colour: p.B.muted });
  p.text(value, x, y + (size + 3) * PT, { size: size * PT, weight, colour, align: 'left', width, min: size * PT * 0.6 });
  return Math.min(width || Infinity, p.measure(value, p.B.body, size * PT, weight));
}

// The colour of a ticket's one status line.
const statusColour = (p, f) => (f.link ? p.B.sageDeep : f.state === 'checking' ? p.B.ink : p.B.warn);

// The phone ticket: the picture a customer downloads, 1080 wide. Laid out
// 78 mm wide: the picture, the event, who it is for, the tear line, the QR
// code beside the reference code, the small print. Without a QR link
// (cancelled, or not yet a ticket) it has no code to scan. logos: its
// co-hosts' (those on the customer's page), in a row under the place.
export function phoneTicket(f, photo, logo, logos) {
  const W = 78;
  const p = sheet(1080, 2800, W);
  const { ctx, B, k } = p;
  const x = 6;
  const wide = W - 2 * x;
  drawPicture(p, 3, 3, 72, 48, f, photo);
  let y = 55;
  if (photo) {
    display(p, f.type, x, y + 3, { size: 9 * PT, colour: accentOf(f), width: wide - 15 });
    y = hosted(p, f, x, title(p, f.title, x, y + 9.5, { size: 16 * PT, width: wide - 15 }) - 3, { size: 7.5 * PT, width: wide - 15 }) - 1;
  }
  drawLogo(p, logo, W - x, 54.5, 12);
  y = Math.max(y, photo ? 68 : 55) + 3;
  // Date and time side by side where they fit.
  const dateWide = fact(p, f.labels.date, f.day, x, y);
  const beside = dateWide + 6 + p.measure(f.hours, B.body, 9 * PT, 500) < wide - (photo ? 0 : 15);
  if (!beside) y += 8.8;
  fact(p, f.labels.time, f.hours, beside ? x + dateWide + 6 : x, y);
  y += 8.8;
  fact(p, f.labels.place, f.place || f.address, x, y, { width: wide });
  y = f.place && f.address ? para(p, f.address, x, y + 7.6, { size: 7.5 * PT, width: wide }) + 0.5 : y + 6.5;
  if (drawLogos(p, logos, x, y - 1, 7, wide)) y += 9;
  dotted(p, x, y, W - x, y, 0.45);
  y += 3.5;
  const nameWide = fact(p, f.labels.name, f.name, x, y, { size: 11, weight: 600, width: wide - 22 });
  fact(p, f.labels.seats, f.seats, Math.max(x + 40, x + nameWide + 5), y);
  y += 9.6;
  fact(p, f.labels.entry, f.status, x, y, { weight: 600, colour: statusColour(p, f), width: wide });
  y += 10.5;
  // The tear line, a notch at each end.
  dotted(p, 0, y, W, y, 0.5);
  ctx.fillStyle = B.ground;
  for (const nx of [0, W]) {
    ctx.beginPath();
    ctx.arc(nx * k, y * k, 2.5 * k, 0, 7);
    ctx.fill();
  }
  y += 4;
  if (f.link) {
    drawQr(p, f.link, x, y, 26);
    const after = para(p, f.labels.show, x + 31, y + 10.5, { size: 7.8 * PT, width: wide - 31 });
    ctx.letterSpacing = `${0.12 * 14 * PT * k}px`;
    p.text(f.code, x + 31, after + 3.2, { size: 14 * PT, weight: 600, align: 'left' });
    ctx.letterSpacing = '0px';
    y += 30;
  }
  if (f.foot) y = para(p, f.foot, x, y + 2, { size: 7.5 * PT, width: wide, max: 3 });
  // Cut to its own height.
  const out = document.createElement('canvas');
  out.width = p.c.width;
  out.height = Math.round((y + 2) * k);
  out.getContext('2d').drawImage(p.c, 0, 0);
  return out;
}

// The paper ticket: a strip 190 × 55 mm at x, y of a sheet laid out in
// millimetres, everything 3 mm in from its edges. The picture's own place
// is left empty (the sheet puts the one picture there, the same for every
// strip); the stub to tear off holds the QR code (28 mm) and the code.
// head: the type and title are written (they are on a designed cover
// already), with the co-hosts' line. logos: the co-hosts', in a row by the
// shop's under the picture (the small print then goes under them).
export function ticketStrip(p, f, x, y, head, logo, logos) {
  const { ctx, B, k } = p;
  const bx = x + 56;
  const perf = x + 147;
  const wide = perf - 4 - bx;
  let fy = y + 6.5;
  if (head) {
    display(p, f.type, bx, y + 6, { size: 9 * PT, colour: accentOf(f), width: wide });
    display(p, f.title, bx, y + 12.6, { size: 14.5 * PT, width: wide });
    fy = hosted(p, f, bx, y + 16, { size: 6.6 * PT, width: wide, max: 1 }) + 1.6;
  }
  const dateWide = fact(p, f.labels.date, f.day, bx, fy);
  fact(p, f.labels.time, f.hours, bx + dateWide + 7, fy, { width: wide - dateWide - 7 });
  fy += head ? 9 : 11.5;
  fact(p, f.labels.place, f.place || f.address, bx, fy, { width: wide });
  if (f.place && f.address) p.text(f.address, bx, fy + 7.6, { size: 7 * PT, colour: B.muted, align: 'left', width: wide, min: 1.4 });
  dotted(p, bx, y + 39.6, perf - 4, y + 39.6, 0.4);
  const nameWide = fact(p, f.labels.name, f.name, bx, y + 43.6, { size: 11, weight: 600, width: 44 });
  const seatsWide = fact(p, f.labels.seats, f.seats, bx + nameWide + 6, y + 43.6);
  fact(p, f.labels.entry, f.status, bx + nameWide + seatsWide + 12, y + 43.6, { weight: 600, colour: statusColour(p, f), width: wide - nameWide - seatsWide - 12 });
  // Under the picture: the logo and the small print.
  // More than three co-hosts' logos go on two rows, to stay readable (owner's choice, 8 Dec 2026).
  const shown = logos.filter(Boolean);
  const hosts = shown.length > 0;
  const rows = shown.length > 3 ? 2 : 1;
  const logoWide = drawLogo(p, logo, x + 3, y + (hosts ? 37 : 40), hosts ? 6 + 2 * rows : 11, true);
  const half = Math.ceil(shown.length / rows);
  for (let r = 0; r < (hosts ? rows : 0); r += 1) drawLogos(p, shown.slice(r * half, (r + 1) * half), x + 4.5 + logoWide, y + 37.5 + r * 5.4, rows > 1 ? 4.8 : 7, 46.5 - logoWide);
  if (f.foot) para(p, f.foot, hosts ? x + 3 : x + 5.5 + logoWide, y + (hosts ? 46.5 + 2 * rows : 43.4), { size: 6.6 * PT, width: hosts ? 48 : 45 - logoWide, max: hosts ? 2 : 4 });
  dotted(p, perf, y + 1, perf, y + 54, 0.4);
  const cx = perf + 21.5;
  drawQr(p, f.link, cx - 14, y + 5, 28);
  p.text(f.labels.show, cx, y + 38.6, { size: 7.5 * PT, colour: B.muted, width: 38, min: 1.4 });
  ctx.letterSpacing = `${0.1 * 12 * PT * k}px`;
  p.text(f.code, cx + 0.6, y + 45.8, { size: 12 * PT, weight: 600 });
  ctx.letterSpacing = '0px';
}

// A paper ticket's picture (the photo, or the designed cover), once for
// the whole file: 48 × 32 mm at print resolution.
export function stripPicture(f, photo) {
  const p = sheet(576, 384, 48);
  drawPicture(p, 0, 0, 48, 32, f, photo);
  return p;
}

// The date as a ticket stub: a bar of the event's colour, the month, the
// day large, the weekday; centred on cx, `s` the size of the day's figures.
function stub(p, w, cx, y, s) {
  const { ctx, B, k } = p;
  ctx.fillStyle = accentOf(w);
  ctx.fillRect((cx - s * 0.85) * k, y * k, s * 1.7 * k, s * 0.07 * k);
  const mid = (str, at, size, colour) => {
    display(p, str, cx - p.measure(str, B.label, size) / 2, at, { size, colour });
  };
  mid(w.mon, y + s * 0.5, s * 0.3, B.muted);
  mid(w.date, y + s * 1.42, s, B.ink);
  mid(w.wd, y + s * 1.9, s * 0.3, B.ink);
}

// The picture for sharing an event, 1080 wide: square (1080) or tall
// (1350). The photo or the designed cover, the date as a stub, the event,
// its hours, place and price, a QR code to its page with the short link,
// and the logo, its co-hosts' logos in a row beside it. w: the event's
// words (title, type, mon, date, wd, hours, place, price, hold, register,
// colour, with_short).
export function sharePicture(w, link, tall, photo, logo, logos) {
  const p = sheet(1080, tall ? 1350 : 1080, 1080);
  const { ctx, B } = p;
  const short = link.replace(/^https?:\/\//, '');
  ctx.fillStyle = B.cream;
  ctx.fillRect(0, 0, 1080, 1350);
  drawPicture(p, 0, 0, 1080, 720, w, photo, 0.028);
  // The logo on its own white tile, top right.
  const at = photo ? [900, 0] : [884, 30];
  ctx.fillStyle = B.paper;
  ctx.fillRect(at[0], at[1], 140, 152);
  drawLogo(p, logo, at[0] + 116, at[1] + 18, 116);
  drawLogos(p, logos, at[0] - 4, at[1] + 18, 58, 440, true);
  const place = [w.place, w.address].filter(Boolean)[0] || '';
  if (!tall) {
    stub(p, w, 140, 752, 104);
    dotted(p, 282, 752, 282, 1050, 3);
    let y = 800;
    if (photo) {
      display(p, w.type, 320, y, { size: 28, colour: accentOf(w), width: 480 });
      y = hosted(p, w, 320, title(p, w.title, 320, y + 66, { size: 52, width: 500, max: w.with_short ? 1 : 2 }) - 22, { size: 22, width: 500, max: 1 }) + 8;
      p.text(w.hours, 320, y, { size: 27, weight: 600, align: 'left', width: 500 });
    } else {
      display(p, w.hours, 320, y + 76, { size: 58, width: 500 });
      y += 96;
    }
    p.text(place, 320, y + 42, { size: 27, align: 'left', width: 500 });
    p.text(w.price, 320, y + 84, { size: 27, align: 'left', width: 500 });
    display(p, w.register, 965 - p.measure(w.register, B.label, 22) / 2, 792, { size: 22, colour: B.sageDeep });
    drawQr(p, link, 870, 806, 190);
    p.text(short, 965, 1030, { size: 17, weight: 500, width: 220, min: 9 });
    return p.c;
  }
  stub(p, w, 170, 768, 122);
  dotted(p, 330, 768, 330, 1090, 3);
  let y = 826;
  if (photo) {
    display(p, w.type, 372, y, { size: 32, colour: accentOf(w), width: 650 });
    y = hosted(p, w, 372, title(p, w.title, 372, y + 82, { size: 66, width: 660, max: w.with_short ? 1 : 2 }) - 20, { size: 26, width: 650, max: 1 }) + 16;
    p.text(w.hours, 372, y, { size: 32, weight: 600, align: 'left', width: 650 });
  } else {
    display(p, w.hours, 372, y + 90, { size: 72, width: 650 });
    y += 116;
  }
  p.text(place, 372, y + 52, { size: 32, align: 'left', width: 650 });
  dotted(p, 55, 1125, 1025, 1125, 3);
  display(p, w.price, 55, 1232, { size: 58, width: 470 });
  if (w.free) para(p, w.hold, 55, 1282, { size: 30, width: 470, colour: B.ink });
  drawQr(p, link, 560, 1150, 170);
  display(p, w.register, 750, 1222, { size: 26, colour: B.sageDeep, width: 280 });
  p.text(short, 750, 1264, { size: 26, weight: 500, align: 'left', width: 280, min: 12 });
  return p.c;
}

// The QR poster, an A4 page laid out in points: the event's picture across
// the top, the event and its day, hours, place and price on the left, the
// code to scan on the right, how to pay under them, Biblion at the foot.
// For the page of all events (no event's words), the title and one line.
// logos: the co-hosts', in a row by Biblion's at the foot.
export function qrPoster(w, link, photo, logo, shop, logos = []) {
  const W = 595.28;
  const H = 841.89;
  const p = sheet(1240, 1754, W);
  const { B } = p;
  const pad = 48;
  let y = 96;
  if (w.type !== undefined) {
    drawPicture(p, 0, 0, W, W / 1.5, w, photo, 0.03);
    y = W / 1.5 + 50;
    if (photo) {
      display(p, w.type, pad, y, { size: 17, colour: accentOf(w), width: 290 });
      y = hosted(p, w, pad, title(p, w.title, pad, y + 42, { size: 34, width: 300, max: 3 }) - 22, { size: 12.5, width: 290 }) + 12;
    }
    p.text(w.day, pad, y, { size: 18, weight: 600, align: 'left', width: 290 });
    p.text(w.hours, pad, y + 26, { size: 17, align: 'left', width: 290 });
    para(p, [w.place, w.address].filter(Boolean).join(', '), pad, y + 50, { size: 14, width: 280, max: 3 });
    display(p, w.price, pad, W / 1.5 + 286, { size: 34, width: 290 });
  } else {
    drawLogo(p, logo, (W + 110) / 2, y - 40, 150);
    title(p, w.title, pad, y + 190, { size: 40, width: W - 2 * pad });
    para(p, w.line, pad, y + 290, { size: 18, width: 290, max: 4, colour: B.ink });
  }
  const top = W / 1.5 + 30;
  drawQr(p, link, 362, top, 188);
  const scanWide = p.measure(w.scan, B.label, 21);
  display(p, w.scan, 456 - Math.min(190, scanWide * 1.05) / 2, top + 214, { size: 21, colour: B.sageDeep, width: 190 });
  p.text(link.replace(/^https?:\/\//, ''), 456, top + 234, { size: 10, colour: B.muted, width: 200, min: 5 });
  if (w.pay) para(p, `${w.pay} ${w.no_refund}`, pad, H - 122, { size: 12.5, width: W - 2 * pad, max: 2 });
  dotted(p, pad, H - 76, W - pad, H - 76, 1.4);
  const logoWide = w.type !== undefined ? drawLogo(p, logo, pad, H - 64, 40, true) : 0;
  const hostsWide = drawLogos(p, logos, pad + logoWide + 10, H - 60, 32, 260);
  const left = pad + (logoWide ? logoWide + 12 : 0) + hostsWide;
  // Beside the co-hosts there is less room: the address and the phone each on lines of their own.
  if (hostsWide) shop.split(' · ').reduce((at, part) => para(p, part, left, at, { size: 9.5, width: W - pad - left, max: 2 }), H - 46);
  else p.text(shop, left, H - 38, { size: 10.5, colour: B.muted, align: 'left', width: W - 2 * pad - logoWide - 12 });
  return p;
}
