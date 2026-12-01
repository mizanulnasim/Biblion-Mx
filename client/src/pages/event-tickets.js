// Printed tickets for an event's registrations, in Biblion's own look: one
// ticket per registration (its name, places and reference), 95 × 54 mm at
// 300 dpi, two across and five down on an A4 page (cut along the gaps),
// saved as a PDF by the app's own writer. A ticket not yet paid says so.

import { t, localDigits } from '../core/i18n.js';
import { dateStub, money } from '../core/format.js';
import { A4, pdfPages } from '../ui/files.js';
import { brandReady, sheet } from '../ui/brand-print.js';

const MM = 72 / 25.4;
const TICKET = { w: 95 * MM, h: 54 * MM };
const PX = { w: 1122, h: 638 };
// The ticket is laid out on a grid 396 units wide (about 4 a millimetre).
const W = 396;
const H = 225;
const STUB = 96;
const X0 = STUB + 14;
const RIGHT = W - 12;
const ACROSS = 2;
const DOWN = 5;
const GAP = { x: 5 * MM, y: 2 * MM };

// What the ticket says about paying.
function paidNote(r) {
  if (r.status === 'paid') return [t('tkt.paid'), true];
  if (r.status === 'free') return [t('tkt.free'), true];
  if (r.status === 'pay_at_shop') return [t('tkt.pay_door', { amount: money(r.amount) }), false];
  return [t('tkt.checking'), false];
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

function ticket(e, r, art) {
  const p = sheet(PX.w, PX.h, W);
  const { ctx, B, k } = p;
  // The ticket's edge, and the leaves inside it.
  const edge = 1;
  ctx.save();
  roundRect(ctx, edge * k, edge * k, (W - 2 * edge) * k, (H - 2 * edge) * k, 12 * k);
  ctx.clip();
  p.leaves(art.leaf, 290, 110, 230, { alpha: 0.75 });
  ctx.restore();
  ctx.strokeStyle = B.ink;
  ctx.lineWidth = 2 * k;
  roundRect(ctx, edge * k, edge * k, (W - 2 * edge) * k, (H - 2 * edge) * k, 12 * k);
  ctx.stroke();
  // The stub: the date and the time, then the tear line.
  const d = dateStub(e.date);
  p.text(d.mon.toUpperCase(), STUB / 2, 80, { family: B.label, size: 14.5, colour: B.sage, width: STUB - 12 });
  p.text(d.day, STUB / 2, 124, { family: B.brush, size: 42 });
  p.text(d.wd.toUpperCase(), STUB / 2, 144, { family: B.label, size: 12, width: STUB - 12 });
  p.text(localDigits(e.start), STUB / 2, 164, { size: 12, weight: 600 });
  p.dots(STUB, 6, STUB, H - 6);
  // The event, the logo, and who the ticket is for.
  p.image(art.logo, RIGHT - 26, 10, 26);
  p.text(e.type, X0, 30, { family: B.brush, size: 15, colour: B.sage, align: 'left', width: RIGHT - X0 - 34 });
  p.text(e.title.toUpperCase(), X0, 58, { family: B.brush, size: 24, align: 'left', width: RIGHT - X0 - 34, min: 12 });
  const rows = [[t('tkt.name'), r.name], [t('tkt.places'), localDigits(String(r.seats))], ...(e.venue ? [[t('tkt.place'), e.venue]] : [])];
  rows.forEach(([label, value], i) => {
    const y = 88 + i * 21;
    p.text(label, X0, y, { family: B.label, size: 12, align: 'left' });
    p.text(value, X0 + 54, y, { size: 12, weight: 500, align: 'left', width: RIGHT - X0 - 56 });
    p.dots(X0 + 52, y + 5, RIGHT);
  });
  // The reference to check at the door, and whether it is paid.
  p.text(t('tkt.reference'), X0, 184, { family: B.label, size: 10.5, align: 'left' });
  p.text(r.code, X0, 207, { size: 19, weight: 600, align: 'left' });
  const [text, paid] = paidNote(r);
  const note = text.toUpperCase();
  const size = 11;
  const width = p.measure(note, B.label, size) + 18;
  const pill = { x: RIGHT - width, y: 192, h: 19 };
  roundRect(ctx, pill.x * k, pill.y * k, width * k, pill.h * k, (pill.h / 2) * k);
  if (paid) {
    ctx.fillStyle = B.sage;
    ctx.fill();
  } else {
    ctx.lineWidth = 1.6 * k;
    ctx.stroke();
  }
  p.text(note, pill.x + width / 2, pill.y + 13.5, { family: B.label, size, colour: paid ? B.paper : B.ink });
  return p.jpeg();
}

// e: the event (as shop_events.get gives it); regs: its registrations to
// print. Returns the PDF's bytes.
export async function ticketsPdf(e, regs) {
  const art = await brandReady();
  const images = [];
  for (const r of regs) images.push(await ticket(e, r, art));
  const left = (A4.w - ACROSS * TICKET.w - (ACROSS - 1) * GAP.x) / 2;
  const top = (A4.h - DOWN * TICKET.h - (DOWN - 1) * GAP.y) / 2;
  const pages = [];
  for (let i = 0; i < images.length; i += ACROSS * DOWN) {
    const page = { images: [], lines: [] };
    images.slice(i, i + ACROSS * DOWN).forEach((im, n) => {
      const x = left + (n % ACROSS) * (TICKET.w + GAP.x);
      const y = A4.h - top - (Math.floor(n / ACROSS) + 1) * TICKET.h - Math.floor(n / ACROSS) * GAP.y;
      page.images.push({ ...im, x, y, w: TICKET.w, h: TICKET.h });
    });
    pages.push(page);
  }
  return pdfPages(pages);
}
