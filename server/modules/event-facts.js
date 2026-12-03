// What a ticket says, in one language, each fact once: the event (type,
// title, day, hours, place), who it is for and how many seats, ONE status
// line (Paid · Tk N, Free, Pay Tk N at the entrance, Payment being checked,
// Cancelled), the reference code, and the link its QR code holds while it
// lets someone in. The ticket on the customer's own page, in the email, as
// a downloaded picture and on paper are all drawn from this. A ticket that
// was paid for says at its foot that it is not refunded, with the shop's phone.

import { setting } from '../kernel/settings.js';
import { text } from '../kernel/i18n.js';
import { digitsFor } from '../../shared/lib/messages.js';
import { hoursOf } from '../../shared/lib/event-time.js';
import { codeShown } from '../../shared/lib/ticket.js';
import { eventWords, shopWords } from './event-words.js';
import { ticketLinkOf, ticketPageOf } from './event-ticket.js';

const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
// The month as a ticket says it: short in English, in full in Bangla.
export const EVENT_MONTHS = ['tkt.mon.jan', 'tkt.mon.feb', 'tkt.mon.mar', 'tkt.mon.apr', 'tkt.mon.may', 'tkt.mon.jun', 'tkt.mon.jul', 'tkt.mon.aug', 'tkt.mon.sep', 'tkt.mon.oct', 'tkt.mon.nov', 'tkt.mon.dec'];
const PART = { late: 'time.late', dawn: 'time.dawn', morning: 'time.morning', noon: 'time.noon', midday: 'time.midday', afternoon: 'time.afternoon', evening: 'time.evening', night: 'time.night' };
// What a registration is, as its one status line says it.
const STATE = { paid: 'paid', free: 'free', pay_at_shop: 'door', pending: 'checking', expired: 'ended' };
const LINE = { paid: 'tkt.state.paid', free: 'tkt.state.free', door: 'tkt.state.door', checking: 'tkt.state.checking', ended: 'tkt.state.ended', cancelled: 'tkt.state.cancelled' };

// "Sat 12 Dec 2026"; in Bangla the weekday in full ("শনিবার, ১২ ডিসেম্বর ২০২৬").
function eventDay(lang, date) {
  const d = new Date(`${date}T00:00:00Z`);
  return text(lang, 'tkt.day', { wd: text(lang, WEEKDAYS[d.getUTCDay()]), day: d.getUTCDate(), mon: text(lang, EVENT_MONTHS[d.getUTCMonth()]), year: digitsFor(lang, d.getUTCFullYear()) });
}

// "6:30 – 9:00 pm"; "সন্ধ্যা ৬:৩০ – রাত ৯:০০".
export function eventHours(lang, start, end) {
  const h = hoursOf(start, end);
  const a = text(lang, PART[h.a]);
  const b = text(lang, PART[h.b]);
  return digitsFor(lang, text(lang, a === b && h.a !== 'noon' ? 'time.range_same' : 'time.range', { from: h.from, to: h.to, a, b }));
}

// The event's own part of a ticket, an email or a poster.
export function eventFacts(db, e, lang) {
  const words = eventWords(db, e, lang);
  const t = (id) => text(lang, id);
  return {
    lang, colour: e.colour || setting(db, 'shop.colour'), type: words.type, title: words.title, day: eventDay(lang, e.date), hours: eventHours(lang, e.start, e.end),
    place: words.venue, address: shopWords(db, lang).address,
    labels: { date: t('tkt.l.date'), time: t('tkt.l.time'), place: t('tkt.l.place'), name: t('tkt.name'), seats: t('tkt.l.seats'), entry: t('tkt.l.entry'), show: t('tkt.show') },
  };
}

// Everything a ticket shows. Its state: paid, free, door (to pay at the
// entrance), checking, ended (not checked in time; `ended` says a hold has
// just run out) or cancelled. `link` (what the QR code holds) is there only
// while the ticket lets someone in: paid, free, or to pay at the entrance.
// `scan` is what the gate can read: the same, and while the payment is
// being checked too (owner's choice, 3 Dec 2026), so the gate can tell.
export function ticketFacts(db, r, e, lang, ended = false) {
  const state = ended ? 'ended' : STATE[r.status] || 'cancelled';
  const live = state === 'paid' || state === 'free' || state === 'door';
  return {
    ...eventFacts(db, e, lang), state, name: r.name, seats: text(lang, 'gate.seats', { count: r.seats }), status: text(lang, LINE[state], { amount: r.amount }),
    code: codeShown(r.code), link: live ? ticketLinkOf(r) : '', scan: live || state === 'checking' ? ticketLinkOf(r) : '', page: ticketPageOf(r),
    foot: r.amount ? [text(lang, 'tkt.no_refund'), digitsFor(lang, setting(db, 'shop.phone'))].filter(Boolean).join(' ') : '',
  };
}
