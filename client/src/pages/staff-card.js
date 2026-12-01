// Staff photo ID cards (rulebook 16.1), print-ready, in Biblion's own look
// (its membership cards): upright cards of the standard size
// (54 × 85.6 mm) drawn at 300 dpi, front and back side by side, three
// people to an A4 page, with cutting marks, saved as a PDF by the app's
// own writer.
// Front: title, photo, name, designation, ID, blood group, mobile, valid till.
// Back: the logo, the private details, a signature, and the shop's address,
// phone and email (Settings → Shop).

import { read } from '../core/api.js';
import { t } from '../core/i18n.js';
import { dateDoc } from '../core/format.js';
import { getState } from '../core/state.js';
import { A4, pdfPages } from '../ui/files.js';
import { brandReady, cutMarks, imageOf, sheet } from '../ui/brand-print.js';

const MM = 72 / 25.4;
const CARD = { w: 54 * MM, h: 85.6 * MM };
const PX = { w: 638, h: 1011 };
// The card is laid out on a grid 405 units wide.
const W = 405;
const MID = W / 2;
const PAD = 32;
const PER_PAGE = 3;
const GAP = 6 * MM;
const MARK = 4 * MM;

async function photoOf(id) {
  if (!id) return null;
  const { data } = await read('files.get', { id });
  return imageOf(data.mime, data.data);
}

// The title between two short dotted rules.
function title(p, str, y) {
  const half = p.measure(str, p.B.label, 20) / 2;
  p.text(str, MID, y, { family: p.B.label, size: 20 });
  p.dots(MID - half - 48, y - 7, MID - half - 8);
  p.dots(MID + half + 8, y - 7, MID + half + 48);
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

function front(s, art, photo) {
  const p = sheet(PX.w, PX.h, W);
  const { ctx, B, k } = p;
  p.leaves(art.leaf, 165, 170, 410);
  title(p, t('card.title'), 59);
  // The photo in its arch: an ink ring, a white edge, then the picture.
  const box = { x: (W - 196) / 2, y: 86, w: 196, h: 240 };
  ctx.fillStyle = B.ink;
  arch(ctx, box.x * k, box.y * k, box.w * k, box.h * k, 16 * k);
  ctx.fill();
  ctx.fillStyle = B.paper;
  arch(ctx, (box.x + 2) * k, (box.y + 2) * k, (box.w - 4) * k, (box.h - 4) * k, 14 * k);
  ctx.fill();
  if (photo) {
    const inner = { x: (box.x + 6) * k, y: (box.y + 6) * k, w: (box.w - 12) * k, h: (box.h - 12) * k };
    const scale = Math.max(inner.w / photo.width, inner.h / photo.height);
    ctx.save();
    arch(ctx, inner.x, inner.y, inner.w, inner.h, 10 * k);
    ctx.clip();
    ctx.drawImage(photo, inner.x + (inner.w - photo.width * scale) / 2, inner.y + (inner.h - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
    ctx.restore();
  }
  const full = W - 2 * PAD;
  p.text(s.name.toUpperCase(), MID, 394, { family: B.label, size: 36, min: 18, width: full });
  if (s.name_bn) p.text(s.name_bn, MID, 424, { size: 15, colour: B.muted, width: full });
  const role = [s.designation || s.position, s.department].filter(Boolean).join(', ');
  if (role) p.text(role.toUpperCase(), MID, 452, { family: B.label, size: 18, colour: B.sage, width: full });
  // ID, blood group and mobile between two dotted rules.
  p.dots(PAD, 497, W - PAD);
  const third = full / 3;
  [[t('card.id'), s.number || '—'], [t('card.blood'), s.blood_group || '—'], [t('card.mobile'), s.phone || '—']].forEach(([label, value], i) => {
    const x = PAD + third * i + third / 2;
    const blood = i === 1;
    p.text(label, x, 518, { family: B.label, size: 15, width: third - 6 });
    p.text(value, x, 544, { size: blood ? 20 : 16, weight: 600, colour: blood ? B.sage : B.ink, width: third - 6 });
  });
  p.dots(PAD, 561, W - PAD);
  const label = t('card.valid');
  const date = dateDoc(s.valid_until);
  const lw = p.measure(label, B.label, 15);
  const start = (W - lw - 6 - p.measure(date, B.body, 14, 500)) / 2;
  p.text(label, start, 606, { family: B.label, size: 15, align: 'left' });
  p.text(date, start + lw + 6, 606, { size: 14, weight: 500, align: 'left' });
  return p.jpeg();
}

function back(s, art, shop) {
  const p = sheet(PX.w, PX.h, W);
  const { B } = p;
  p.leaves(art.leaf, -190, 250, 400, { mirror: true });
  p.image(art.logo, (W - 52) / 2, 24, 52);
  title(p, t('card.details'), 135);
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
    p.text(label, PAD, y, { family: B.label, size: 15, align: 'left' });
    p.text(value || '—', PAD + 2, y + 22, { size: 14, weight: 500, align: 'left', width: W - 2 * PAD });
    p.dots(PAD, y + 31, W - PAD);
  });
  // Room to sign, then the line.
  p.ctx.fillStyle = B.ink;
  p.ctx.fillRect(((W - 190) / 2) * p.k, 489 * p.k, 190 * p.k, 2 * p.k);
  p.text(t('card.signature'), MID, 507, { family: B.label, size: 14 });
  // Where to return it: the shop's address, phone and email together.
  p.text(t('card.return'), MID, 552, { size: 11.5, colour: B.muted });
  const lines = p.wrap((shop.address || shop.name || '').toUpperCase(), MID, 572, 16, { family: B.label, size: 13.5, width: W - 2 * PAD });
  const contact = [shop.phone, shop.email && shop.email.toUpperCase()].filter(Boolean).join(' · ');
  if (contact) p.text(contact, MID, 572 + lines * 16, { family: B.label, size: 13.5, width: W - 2 * PAD });
  return p.jpeg();
}

// ids: the staff members; returns the PDF's bytes.
export async function idCardsPdf(ids) {
  const art = await brandReady();
  const shop = getState().meta.shop;
  const cards = [];
  for (const id of ids) {
    const { data: s } = await read('staff.get', { id });
    const until = new Date();
    until.setFullYear(until.getFullYear() + s.card_years);
    const person = { ...s, valid_until: until.toISOString().slice(0, 10) };
    cards.push([await front(person, art, await photoOf(s.photo_id).catch(() => null)), await back(person, art, shop)]);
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
        page.lines.push(...cutMarks(x, y, CARD.w, CARD.h, MARK));
      }
    });
    pages.push(page);
  }
  return pdfPages(pages);
}
