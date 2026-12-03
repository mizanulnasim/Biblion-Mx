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
export const startsAt = (e) => Date.parse(`${e.date}T${e.start || '00:00'}:00+06:00`);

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

// How to pay, as set in Setup (only what is filled in is offered), with
// the steps written there (a line each), if any. The bank's name, the
// account's name and the branch also in Bangla, where written.
export function payment(db) {
  const bkash = setting(db, 'events.bkash_number');
  const bank = setting(db, 'events.bank_account_no');
  return {
    bkash: bkash ? { number: bkash } : null,
    bank: bank ? {
      bank: setting(db, 'events.bank_name'), name: setting(db, 'events.bank_account_name'), number: bank, branch: setting(db, 'events.bank_branch'), routing: setting(db, 'events.bank_routing'),
      bank_bn: setting(db, 'events.bank_name_bn'), name_bn: setting(db, 'events.bank_account_name_bn'), branch_bn: setting(db, 'events.bank_branch_bn'),
    } : null,
    max_seats: setting(db, 'events.max_seats'),
    steps: {
      bkash: { en: setting(db, 'events.bkash_steps'), bn: setting(db, 'events.bkash_steps_bn') },
      bank: { en: setting(db, 'events.bank_steps'), bn: setting(db, 'events.bank_steps_bn') },
    },
  };
}

// The ways to pay an event online: those set up, narrowed to the event's own
// choice when it has one.
export function waysFor(db, e) {
  const pay = payment(db);
  const set = [pay.bkash && 'bkash', pay.bank && 'bank'].filter(Boolean);
  const own = e.pay_methods || [];
  return e.price ? set.filter((m) => !own.length || own.includes(m)) : [];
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
