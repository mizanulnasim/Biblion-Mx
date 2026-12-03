// Printed tickets for an event's registrations, in Biblion's own look: one
// upright ticket per registration, 62 × 131 mm at 300 dpi, three across and
// two down on an A4 page with cutting marks, saved as a PDF by the app's
// own writer. The event's picture on top, then the event, then everything
// about the purchase: who, places and price, how and when it was paid, the
// reference for the door, and whether it is confirmed. Printed in Bangla,
// the event's and the shop's Bangla words are used where written.

import { t, localDigits, ownWords } from '../core/i18n.js';
import { dateDoc, dateShort, money } from '../core/format.js';
import { read } from '../core/api.js';
import { getState } from '../core/state.js';
import { A4, pdfPages } from '../ui/files.js';
import { brandReady, cutMarks, imageOf, sheet } from '../ui/brand-print.js';

const MM = 72 / 25.4;
const TICKET = { w: 62 * MM, h: 131 * MM };
const PX = { w: 732, h: 1547 };
// The ticket is laid out on a grid 300 units wide.
const W = 300;
const PAD = 20;
const PIC = 210;
const ACROSS = 3;
const DOWN = 2;
const GAP = { x: 4 * MM, y: 5 * MM };
const MARK = 3 * MM;
const METHOD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop' };

// The state the ticket shows, and whether it is confirmed.
function state(r) {
  if (r.status === 'paid') return [t('tkt.confirmed'), true];
  if (r.status === 'free') return [t('tkt.free'), true];
  if (r.status === 'pay_at_shop') return [t('tkt.pay_door', { amount: money(r.amount) }), false];
  return [t('tkt.checking'), false];
}

// How it was paid: the way and the day, and the transaction ID.
function payment(r) {
  if (r.status === 'free') return [t('tkt.free_entry')];
  if (r.status !== 'paid') return [t('tkt.not_paid')];
  return [t('tkt.paid_on', { method: t(METHOD[r.method]), date: dateDoc(r.verified_at) }), r.txn_id ? t('tkt.trx', { id: r.txn_id }) : ''].filter(Boolean);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The picture fills the top, cropped to fit; without one, Biblion's logo on
// the pale green.
function picture(p, photo, logo) {
  const { ctx, B, k } = p;
  if (photo) {
    const scale = Math.max((W * k) / photo.width, (PIC * k) / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W * k, PIC * k);
    ctx.clip();
    ctx.drawImage(photo, (W * k - w) / 2, (PIC * k - h) / 2, w, h);
    ctx.restore();
    return;
  }
  ctx.fillStyle = B.tint;
  ctx.fillRect(0, 0, W * k, PIC * k);
  p.image(logo, (W - 70) / 2, 30, 70);
}

function ticket(e, r, art, photo, shop) {
  const p = sheet(PX.w, PX.h, W, e.colour);
  const { ctx, B, k } = p;
  const full = W - 2 * PAD;
  picture(p, photo, art.logo);
  // The event.
  let y = PIC + 28;
  p.text(ownWords(e, 'type').toUpperCase(), PAD, y, { family: B.label, size: 13, colour: B.sage, align: 'left', width: full });
  y += 30;
  y += (p.wrap(ownWords(e, 'title').toUpperCase(), PAD, y, 28, { family: B.label, size: 28, align: 'left', width: full, min: 16 }) - 1) * 28;
  y += 24;
  p.text(dateShort(e.date, true), PAD, y, { size: 13.5, weight: 600, align: 'left', width: full });
  y += 18;
  p.text([`${localDigits(e.start)}–${localDigits(e.end)}`, ownWords(e, 'venue')].filter(Boolean).join(' · '), PAD, y, { size: 13, align: 'left', width: full });
  y += 22;
  p.dots(PAD, y, W - PAD, y, B.dots);
  // The purchase.
  p.leaves(art.leaf, 150, y + 40, 220, { alpha: 0.5 });
  y += 28;
  const rows = [
    [t('tkt.name'), [r.name]],
    [t('tkt.mobile'), [r.phone]],
    [t('tkt.places'), [r.amount ? t('tkt.places_line', { seats: localDigits(String(r.seats)), price: money(r.amount / r.seats), total: money(r.amount) }) : localDigits(String(r.seats))]],
    [t('tkt.payment'), payment(r)],
  ];
  for (const [label, lines] of rows) {
    p.text(label, PAD, y, { family: B.label, size: 12, colour: B.muted, align: 'left' });
    lines.forEach((line, i) => p.text(line, PAD + 74, y + i * 16, { size: 13, weight: i ? 400 : 500, colour: i ? B.muted : B.ink, align: 'left', width: full - 74 }));
    y += 24 + (lines.length - 1) * 16;
  }
  // The reference for the door, and the state.
  y += 6;
  const box = { x: PAD, y, w: full, h: 86 };
  ctx.fillStyle = B.tint;
  roundRect(ctx, box.x * k, box.y * k, box.w * k, box.h * k, 12 * k);
  ctx.fill();
  p.text(t('tkt.reference'), W / 2, y + 20, { family: B.label, size: 12, colour: B.sage });
  p.text(r.code.split('').join(' '), W / 2, y + 48, { size: 24, weight: 600 });
  const [note, confirmed] = state(r);
  const pill = { w: p.measure(note, B.label, 12) + 22, h: 18 };
  pill.x = (W - pill.w) / 2;
  pill.y = y + 58;
  roundRect(ctx, pill.x * k, pill.y * k, pill.w * k, pill.h * k, (pill.h / 2) * k);
  if (confirmed) {
    ctx.fillStyle = B.sage;
    ctx.fill();
  } else {
    ctx.strokeStyle = B.sage;
    ctx.lineWidth = 1.4 * k;
    ctx.stroke();
  }
  p.text(note, W / 2, pill.y + 13, { family: B.label, size: 12, colour: confirmed ? B.paper : B.sage });
  // Not refundable (owner's rule), then Biblion at the foot.
  const foot = 600;
  if (r.amount) p.text(t('tkt.no_refund'), W / 2, foot - 14, { size: 10, colour: B.muted, width: full });
  p.image(art.logo, PAD, foot, 28);
  p.wrap([ownWords(shop, 'name'), ownWords(shop, 'address'), shop.phone].filter(Boolean).join(' · '), PAD + 38, foot + 14, 14, { size: 10.5, colour: B.muted, align: 'left', width: full - 38 });
  return p.jpeg();
}

// e: the event (as shop_events.get gives it to those who run events); regs:
// its registrations to print. Returns the PDF's bytes.
export async function ticketsPdf(e, regs) {
  const art = await brandReady();
  const photo = e.photo_id ? await read('files.get', { id: e.photo_id }).then(({ data }) => imageOf(data.mime, data.data)).catch(() => null) : null;
  const shop = getState().meta.shop;
  const images = [];
  for (const r of regs) images.push(await ticket(e, r, art, photo, shop));
  const left = (A4.w - ACROSS * TICKET.w - (ACROSS - 1) * GAP.x) / 2;
  const top = (A4.h - DOWN * TICKET.h - (DOWN - 1) * GAP.y) / 2;
  const pages = [];
  for (let i = 0; i < images.length; i += ACROSS * DOWN) {
    const page = { images: [], lines: [] };
    images.slice(i, i + ACROSS * DOWN).forEach((im, n) => {
      const x = left + (n % ACROSS) * (TICKET.w + GAP.x);
      const y = A4.h - top - (Math.floor(n / ACROSS) + 1) * TICKET.h - Math.floor(n / ACROSS) * GAP.y;
      page.images.push({ ...im, x, y, w: TICKET.w, h: TICKET.h });
      page.lines.push(...cutMarks(x, y, TICKET.w, TICKET.h, MARK));
    });
    pages.push(page);
  }
  return pdfPages(pages);
}
