// Staff photo ID cards (rulebook 16.1), print-ready: each card is drawn at
// 300 dpi at the standard card size (85.6 × 54 mm), front and back side by
// side, five people to an A4 page, with cutting marks, and saved as a PDF
// by the app's own writer. Cards are printed on white, whatever the theme:
// the paper's colours are fixed; the band takes the shop's accent colour.

import { read } from '../core/api.js';
import { t } from '../core/i18n.js';
import { dateShort } from '../core/format.js';
import { A4, pdfPages } from '../ui/files.js';

const MM = 72 / 25.4;
const CARD = { w: 85.6 * MM, h: 54 * MM };
const PX = { w: 1011, h: 638 };
const PER_PAGE = 5;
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

// Text that fits: smaller until it does.
function fit(ctx, text, x, y, maxW, size, weight = '') {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px system-ui, "Noto Sans Bengali", sans-serif`;
    s -= 2;
  } while (ctx.measureText(text).width > maxW && s > 14);
  ctx.fillText(text, x, y);
}

function canvas() {
  const c = document.createElement('canvas');
  c.width = PX.w;
  c.height = PX.h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, PX.w, PX.h);
  return { c, ctx };
}

async function jpeg(c) {
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: PX.w, height: PX.h };
}

async function front(s, logo, photo, accent, onAccent) {
  const { c, ctx } = canvas();
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, PX.w, 150);
  // The logo on a white badge (it is drawn in dark lines).
  if (logo) {
    ctx.fillStyle = 'white';
    ctx.fillRect(26, 18, 114, 114);
    ctx.drawImage(logo, 30, 22, 106, 106);
  }
  ctx.fillStyle = onAccent;
  fit(ctx, s.shop, 160, 95, 800, 58, '700');
  // The photo, or an empty frame to stick one on.
  ctx.strokeStyle = 'silver';
  ctx.lineWidth = 3;
  if (photo) {
    const scale = Math.max(260 / photo.width, 330 / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(40, 180, 260, 330);
    ctx.clip();
    ctx.drawImage(photo, 40 + (260 - w) / 2, 180 + (330 - h) / 2, w, h);
    ctx.restore();
  }
  ctx.strokeRect(40, 180, 260, 330);
  ctx.fillStyle = 'black';
  fit(ctx, s.name, 330, 240, 650, 56, '700');
  ctx.fillStyle = 'dimgray';
  if (s.name_bn) fit(ctx, s.name_bn, 330, 295, 650, 40);
  ctx.fillStyle = 'black';
  fit(ctx, s.designation || s.position || '', 330, 360, 650, 40, '600');
  ctx.fillStyle = 'dimgray';
  if (s.department) fit(ctx, s.department, 330, 408, 650, 34);
  ctx.fillStyle = 'black';
  fit(ctx, `${t('card.id')} ${s.number || ''}`, 330, 480, 650, 40, '700');
  // The blood group, large, for emergencies.
  if (s.blood_group) {
    ctx.fillStyle = accent;
    ctx.fillRect(PX.w - 230, PX.h - 150, 200, 110);
    ctx.fillStyle = onAccent;
    fit(ctx, s.blood_group, PX.w - 210, PX.h - 70, 160, 64, '800');
    ctx.fillStyle = 'dimgray';
    fit(ctx, t('card.blood'), PX.w - 230, PX.h - 165, 200, 26);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, PX.h - 24, PX.w, 24);
  return jpeg(c);
}

async function back(s, accent) {
  const { c, ctx } = canvas();
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, PX.w, 24);
  const em = (s.emergency || []).find((e) => e.phone);
  const rows = [
    [t('card.mobile'), s.phone || '—'],
    [t('card.emergency'), em ? `${em.phone}${em.relation ? ` (${em.relation})` : ''}` : '—'],
    [t('card.joined'), s.joined_on ? dateShort(s.joined_on, true) : '—'],
    [t('card.valid'), dateShort(s.valid_until, true)],
  ];
  rows.forEach(([label, value], i) => {
    ctx.fillStyle = 'dimgray';
    fit(ctx, label, 40, 100 + i * 82, 330, 32);
    ctx.fillStyle = 'black';
    fit(ctx, value, 380, 100 + i * 82, 590, 38, '600');
  });
  ctx.strokeStyle = 'black';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(600, 500);
  ctx.lineTo(960, 500);
  ctx.stroke();
  ctx.fillStyle = 'dimgray';
  fit(ctx, t('card.signature'), 600, 535, 360, 26);
  fit(ctx, t('card.return', { shop: s.shop }), 40, 600, 930, 26);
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
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue('--accent').trim();
  const onAccent = style.getPropertyValue('--on-accent').trim();
  const logo = await loadImage('assets/biblion-logo.png').catch(() => null);
  const cards = [];
  for (const id of ids) {
    const { data: s } = await read('staff.get', { id });
    const until = new Date();
    until.setFullYear(until.getFullYear() + s.card_years);
    const person = { ...s, valid_until: until.toISOString().slice(0, 10) };
    cards.push([await front(person, logo, await photoOf(s.photo_id).catch(() => null), accent, onAccent), await back(person, accent)]);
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
