// Staff photo ID cards (rulebook 16.1), print-ready, in Biblion's own look
// (its membership cards and posters): upright cards of the standard size
// (54 × 85.6 mm) drawn at 300 dpi, front and back side by side, three
// people to an A4 page, with cutting marks, saved as a PDF by the app's
// own writer.
// Front: title, photo, name, designation, ID, blood group, mobile, valid till.
// Back: the logo, the private details, a signature, and the shop's address,
// phone and email (Settings → Shop).
// The paper's colours are fixed (brand tokens), whatever the theme.

import { read } from '../core/api.js';
import { t } from '../core/i18n.js';
import { dateDoc } from '../core/format.js';
import { getState } from '../core/state.js';
import { A4, pdfPages } from '../ui/files.js';

const MM = 72 / 25.4;
const CARD = { w: 54 * MM, h: 85.6 * MM };
const PX = { w: 638, h: 1011 };
// The design is laid out on a 405-wide grid; K turns it into print pixels.
const K = PX.w / 405;
const PAD = 32;
const PER_PAGE = 3;
const GAP = 6 * MM;
const MARK = 4 * MM;

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

async function photoOf(id) {
  if (!id) return null;
  const { data } = await read('files.get', { id });
  return loadImage(`data:${data.mime};base64,${data.data}`);
}

function brand() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return {
    ink: v('--brand-ink'), sage: v('--brand-sage'), muted: v('--brand-muted'), paper: v('--brand-paper'),
    label: v('--font-label'), brush: v('--font-brush'), body: v('--font-card'),
  };
}

// A pen on one card side: sizes and places in design units.
function pen(c) {
  const ctx = c.getContext('2d');
  const B = brand();
  const font = (family, size, weight = 400) => `${weight} ${size * K}px ${family}`;
  return {
    ctx, B,
    // Text centred (or from x with align 'left') at baseline y, made
    // smaller until it fits the width.
    text(str, y, { family = B.body, size, weight, colour = B.ink, x = 405 / 2, align = 'center', width = 405 - 2 * PAD, min = 9 } = {}) {
      let s = size;
      ctx.font = font(family, s, weight);
      while (ctx.measureText(str).width > width * K && s > min) {
        s -= 0.5;
        ctx.font = font(family, s, weight);
      }
      ctx.fillStyle = colour;
      ctx.textAlign = align;
      ctx.fillText(str, x * K, y * K);
    },
    // Text on one line, or broken into two even lines when it doesn't fit;
    // returns how many lines.
    wrap(str, y, lineHeight, opts) {
      ctx.font = font(opts.family || B.body, opts.size, opts.weight);
      const width = (opts.width || 405 - 2 * PAD) * K;
      const words = str.split(/\s+/).filter(Boolean);
      const w = (list) => ctx.measureText(list.join(' ')).width;
      if (words.length < 2 || w(words) <= width) {
        this.text(words.join(' '), y, opts);
        return 1;
      }
      let cut = 1;
      for (let i = 2; i < words.length; i += 1) {
        if (Math.max(w(words.slice(0, i)), w(words.slice(i))) < Math.max(w(words.slice(0, cut)), w(words.slice(cut)))) cut = i;
      }
      this.text(words.slice(0, cut).join(' '), y, opts);
      this.text(words.slice(cut).join(' '), y + lineHeight, opts);
      return 2;
    },
    dots(x1, x2, y) {
      ctx.save();
      ctx.strokeStyle = B.ink;
      ctx.lineWidth = 2 * K;
      ctx.lineCap = 'round';
      ctx.setLineDash([0.01, 4 * K]);
      ctx.beginPath();
      ctx.moveTo(x1 * K, y * K);
      ctx.lineTo(x2 * K, y * K);
      ctx.stroke();
      ctx.restore();
    },
    // The title between two short dotted rules.
    title(str, y) {
      ctx.font = font(B.label, 20);
      const half = ctx.measureText(str).width / K / 2;
      this.text(str, y, { family: B.label, size: 20 });
      this.dots(405 / 2 - half - 48, 405 / 2 - half - 8, y - 7);
      this.dots(405 / 2 + half + 8, 405 / 2 + half + 48, y - 7);
    },
  };
}

function side() {
  const c = document.createElement('canvas');
  c.width = PX.w;
  c.height = PX.h;
  const p = pen(c);
  p.ctx.fillStyle = p.B.paper;
  p.ctx.fillRect(0, 0, PX.w, PX.h);
  return { c, p };
}

// Biblion's own eucalyptus branch, as on its membership cards.
function leaves(p, leaf, x, y, w, mirror) {
  if (!leaf) return;
  const h = (w * leaf.height) / leaf.width;
  p.ctx.save();
  if (mirror) {
    p.ctx.translate((x + w) * K, 0);
    p.ctx.scale(-1, 1);
    p.ctx.drawImage(leaf, 0, y * K, w * K, h * K);
  } else p.ctx.drawImage(leaf, x * K, y * K, w * K, h * K);
  p.ctx.restore();
}

// A rounded arch: the photo's frame.
function arch(ctx, x, y, w, h, bottom) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h - bottom);
  ctx.quadraticCurveTo(x + w, y + h, x + w - bottom, y + h);
  ctx.lineTo(x + bottom, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bottom);
  ctx.closePath();
}

async function jpeg(c) {
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: PX.w, height: PX.h };
}

async function front(s, leaf, photo) {
  const { c, p } = side();
  const { ctx, B } = p;
  leaves(p, leaf, 165, 170, 410);
  p.title(t('card.title'), 59);
  // The photo in its arch: an ink ring, a white edge, then the picture.
  const box = { x: (405 - 196) / 2, y: 86, w: 196, h: 240 };
  ctx.fillStyle = B.ink;
  arch(ctx, box.x * K, box.y * K, box.w * K, box.h * K, 16 * K);
  ctx.fill();
  ctx.fillStyle = B.paper;
  arch(ctx, (box.x + 2) * K, (box.y + 2) * K, (box.w - 4) * K, (box.h - 4) * K, 14 * K);
  ctx.fill();
  if (photo) {
    const inner = { x: (box.x + 6) * K, y: (box.y + 6) * K, w: (box.w - 12) * K, h: (box.h - 12) * K };
    const scale = Math.max(inner.w / photo.width, inner.h / photo.height);
    ctx.save();
    arch(ctx, inner.x, inner.y, inner.w, inner.h, 10 * K);
    ctx.clip();
    ctx.drawImage(photo, inner.x + (inner.w - photo.width * scale) / 2, inner.y + (inner.h - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
    ctx.restore();
  }
  p.text(s.name, 396, { family: B.brush, size: 42, min: 22 });
  if (s.name_bn) p.text(s.name_bn, 424, { size: 15, colour: B.muted });
  const role = [s.designation || s.position, s.department].filter(Boolean).join(', ');
  if (role) p.text(role.toUpperCase(), 452, { family: B.label, size: 18, colour: B.sage });
  // ID, blood group and mobile between two dotted rules.
  p.dots(PAD, 405 - PAD, 497);
  const third = (405 - 2 * PAD) / 3;
  [[t('card.id'), s.number || '—'], [t('card.blood'), s.blood_group || '—'], [t('card.mobile'), s.phone || '—']].forEach(([label, value], i) => {
    const x = PAD + third * i + third / 2;
    p.text(label, 518, { family: B.label, size: 15, x, width: third - 6 });
    const blood = i === 1;
    p.text(value, 544, { size: blood ? 20 : 16, weight: 600, colour: blood ? B.sage : B.ink, x, width: third - 6 });
  });
  p.dots(PAD, 405 - PAD, 561);
  ctx.font = `400 ${15 * K}px ${B.label}`;
  const label = t('card.valid');
  const date = dateDoc(s.valid_until);
  const lw = ctx.measureText(label).width / K;
  ctx.font = `500 ${14 * K}px ${B.body}`;
  const dw = ctx.measureText(date).width / K;
  const start = (405 - lw - 6 - dw) / 2;
  p.text(label, 606, { family: B.label, size: 15, x: start, align: 'left' });
  p.text(date, 606, { size: 14, weight: 500, x: start + lw + 6, align: 'left' });
  return jpeg(c);
}

async function back(s, leaf, logo, shop) {
  const { c, p } = side();
  const { ctx, B } = p;
  leaves(p, leaf, -190, 250, 400, true);
  if (logo) {
    const w = 52;
    const h = (w * logo.height) / logo.width;
    ctx.drawImage(logo, ((405 - w) / 2) * K, 24 * K, w * K, h * K);
  }
  p.title(t('card.details'), 135);
  const em = (s.emergency || []).find((e) => e.phone);
  const rows = [
    [t('card.nid'), s.nid],
    [t('card.present'), s.address],
    [t('card.permanent'), s.permanent_address],
    [t('card.emergency'), em ? `${em.phone}${em.relation ? ` (${em.relation})` : ''}` : ''],
    [t('card.joined'), dateDoc(s.joined_on)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 162 + i * 52;
    p.text(label, y, { family: B.label, size: 15, x: PAD, align: 'left' });
    p.text(value || '—', y + 22, { size: 14, weight: 500, x: PAD + 2, align: 'left', min: 8 });
    p.dots(PAD, 405 - PAD, y + 31);
  });
  // Room to sign, then the line.
  ctx.fillStyle = B.ink;
  ctx.fillRect(((405 - 190) / 2) * K, 489 * K, 190 * K, 2 * K);
  p.text(t('card.signature'), 507, { family: B.label, size: 14 });
  // Where to return it: the shop's address, phone and email together.
  p.text(t('card.return'), 552, { size: 11.5, colour: B.muted });
  const lines = p.wrap((shop.address || shop.name || '').toUpperCase(), 572, 16, { family: B.label, size: 13.5 });
  const contact = [shop.phone, shop.email && shop.email.toUpperCase()].filter(Boolean).join(' · ');
  if (contact) p.text(contact, 572 + lines * 16, { family: B.label, size: 13.5 });
  return jpeg(c);
}

// Cutting marks at a card's four corners, just outside it.
function marks(x, y) {
  const out = [];
  for (const [cx, dx] of [[x, -1], [x + CARD.w, 1]]) {
    for (const [cy, dy] of [[y, -1], [y + CARD.h, 1]]) {
      out.push([cx + dx * 1, cy, cx + dx * MARK, cy], [cx, cy + dy * 1, cx, cy + dy * MARK]);
    }
  }
  return out;
}

// ids: the staff members; returns the PDF's bytes.
export async function idCardsPdf(ids) {
  const B = brand();
  // The card's own type must be ready before anything is drawn.
  await Promise.all([`20px ${B.label}`, `20px ${B.brush}`, `500 20px ${B.body}`, `600 20px ${B.body}`].map((f) => document.fonts.load(f)));
  const [logo, leaf] = await Promise.all([
    loadImage('assets/biblion-logo.png').catch(() => null),
    loadImage('assets/leaves.webp').catch(() => null),
  ]);
  const shop = getState().meta.shop;
  const cards = [];
  for (const id of ids) {
    const { data: s } = await read('staff.get', { id });
    const until = new Date();
    until.setFullYear(until.getFullYear() + s.card_years);
    const person = { ...s, valid_until: until.toISOString().slice(0, 10) };
    cards.push([await front(person, leaf, await photoOf(s.photo_id).catch(() => null)), await back(person, leaf, logo, shop)]);
  }
  const left = (A4.w - 2 * CARD.w - GAP) / 2;
  const top = (A4.h - PER_PAGE * CARD.h - (PER_PAGE - 1) * GAP) / 2;
  const pages = [];
  for (let i = 0; i < cards.length; i += PER_PAGE) {
    const page = { images: [], lines: [] };
    cards.slice(i, i + PER_PAGE).forEach(([f, b], row) => {
      const y = A4.h - top - (row + 1) * CARD.h - row * GAP;
      for (const [im, x] of [[f, left], [b, left + CARD.w + GAP]]) {
        page.images.push({ ...im, x, y, w: CARD.w, h: CARD.h });
        page.lines.push(...marks(x, y));
      }
    });
    pages.push(page);
  }
  return pdfPages(pages);
}
