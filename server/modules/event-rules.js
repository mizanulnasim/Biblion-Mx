// What the shop's events, their registrations and the gate all go by: which
// registrations hold their places, how long an unchecked payment is held,
// how many places are taken, the ways to pay, and the event emails' one way
// out (the mail outbox, kernel/mail.js).

import { AppError } from '../../shared/contract/errors.js';
import { setting } from '../kernel/settings.js';
import { mailWriters, queueMail } from '../kernel/mail.js';
import { eventMail } from './event-mails.js';

export const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
export const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const ACTIVE = new Set(['pending', 'pay_at_shop', 'paid', 'free']);
// With a ticket: paid or free.
export const CONFIRMED = new Set(['paid', 'free']);
const HOUR_MS = 3600000;

// When an event starts (ms).
const startsAt = (e) => Date.parse(`${e.date}T${e.start || '00:00'}:00+06:00`);

// A bKash or bank registration whose payment isn't checked yet holds its
// places only for a while (Setup → events.hold_hours, and never past the
// event's start), so a made-up transaction ID can't keep places (owner's rule).
export function holdEnds(db, r) {
  const e = db.get('Shop_Events', r.event_id);
  return Math.min(Date.parse(r.created_at) + setting(db, 'events.hold_hours') * HOUR_MS, e ? startsAt(e) : Infinity);
}
// The whole hours staff really have to check it (what the customer is
// told): the hold, or fewer when the event starts sooner; 0 when the event
// starts first, within the hour or not ("before the event starts").
export function holdHours(db, r) {
  const e = db.get('Shop_Events', r.event_id);
  const hold = setting(db, 'events.hold_hours');
  const untilStart = (startsAt(e) - Date.parse(r.created_at)) / HOUR_MS;
  return untilStart < hold ? 0 : hold;
}
export const lapsed = (db, r) => r.status === 'pending' && db.now.getTime() >= holdEnds(db, r);
// Whether a registration keeps its places now.
export const holds = (db, r) => ACTIVE.has(r.status) && !lapsed(db, r);

export function seatsTaken(db, eventId) {
  return db.all('Event_Registrations').filter((r) => r.event_id === eventId && holds(db, r)).reduce((s, r) => s + r.seats, 0);
}

// Places: registered (holding a place now), confirmed (paid or free), came.
export function placesOf(db, regs) {
  const seats = (rows) => rows.reduce((s, r) => s + r.seats, 0);
  const confirmed = regs.filter((r) => CONFIRMED.has(r.status));
  return { registered: seats(regs.filter((r) => holds(db, r))), confirmed: seats(confirmed), came: seats(confirmed.filter((r) => r.came)) };
}

// Who came is ticked from the event's day on (not for a cancelled event).
export const cameOpen = (db, e) => e.status !== 'cancelled' && e.date <= today(db);

// An event's own account at the bank, or Setup's: each of these, as the
// event and Setup both name them.
export const BANK_FIELDS = ['bank_name', 'bank_account_name', 'bank_account_no', 'bank_branch', 'bank_routing', 'bank_name_bn', 'bank_account_name_bn', 'bank_branch_bn'];

// An event's payment details (owner's choice, 7 Dec 2026): its own bKash
// number and bank account as chosen when it was made, or Setup's where it
// has none of its own (an event from before, and a new event's form: `e`
// empty); its one line above the payment steps; the steps written in Setup
// (a line each), if any; and `ways`, how its customers can pay: of bKash,
// bank and cash at the entrance (shop) those it has ticked and has the
// details for (nothing ticked: every online way set up). None when it is free.
export function paymentOf(db, e) {
  const bank = e.bank_account_no ? (key) => e[key] || '' : (key) => setting(db, `events.${key}`);
  const pay = {
    bkash_number: e.bkash_number || setting(db, 'events.bkash_number'), ...Object.fromEntries(BANK_FIELDS.map((key) => [key, bank(key)])),
    pay_note: e.pay_note || '', pay_note_bn: e.pay_note_bn || '',
    max_seats: setting(db, 'events.max_seats'),
    steps: {
      bkash: { en: setting(db, 'events.bkash_steps'), bn: setting(db, 'events.bkash_steps_bn') },
      bank: { en: setting(db, 'events.bank_steps'), bn: setting(db, 'events.bank_steps_bn') },
    },
  };
  const ticked = e.pay_methods || [];
  const ready = { bkash: pay.bkash_number, bank: pay.bank_account_no, shop: ticked.length };
  return { ...pay, ways: e.price ? ['bkash', 'bank', 'shop'].filter((m) => ready[m] && (!ticked.length || ticked.includes(m))) : [] };
}

// ---- The event emails ---------------------------------------------------------

// Each is kept in the outbox by its registration and kind (data.what), and
// written when it is sent. The registration shows how its ticket email stands.
mailWriters.event = {
  write: (db, row) => eventMail(db, row.data.what, row.ref, row.data),
  told(db, row, state, error) {
    const r = db.get('Event_Registrations', row.ref);
    if (!r || row.data.what !== 'ticket') return;
    db.update('Event_Registrations', r, state === 'sent' ? { emailed_at: db.nowIso, mail_state: '', mail_error: '' } : { mail_state: state, mail_error: error });
  },
};

// Sends (or keeps to send) one of the event emails to a registration's
// customer; nothing without an address. A ticket is tried until its event
// starts (and a day at least); the others for a day.
export function eventEmail(db, r, what, data = {}) {
  if (!r.email) return;
  const e = db.get('Shop_Events', r.event_id);
  // The same email still waiting is replaced, not sent twice.
  for (const m of db.all('Mail_Outbox').filter((x) => x.status === 'waiting' && x.ref === r.id && x.data.what === what)) db.update('Mail_Outbox', m, { status: 'dropped' });
  queueMail(db, 'event', { to: r.email, ref: r.id, data: { ...data, what } }, what === 'ticket' && e ? new Date(startsAt(e)).toISOString() : '');
}
