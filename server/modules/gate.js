// The gate on an event's day (owner's choice, 4 Dec 2026): anyone signed in
// may check people in, for an event happening today (those who run events:
// any day). Scanning a ticket's QR code marks its registration as came at
// once (came, when, by whom) and says so; a ticket that can't come in is
// refused with why, and nothing is marked: already came, cancelled, payment
// not checked in time, another event's ticket, an unknown code. A payment
// still being checked isn't refused: the gate is told to send the person to
// the manager (owner's choice, 3 Dec 2026). The list for
// searching by name, the end of the mobile number or the reference code is
// fetched once. Gate staff see no money: nothing here gives an amount, a
// payment detail, an email or a whole mobile number. The one exception is a
// registration to be paid at the entrance: the amount due is told, since
// the gate can't let it in without it.
// "Came" is counted in places, not registrations.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { eventBangla } from './event-words.js';
import { cohostLine } from './event-cohosts.js';
import { ticketCode } from './event-ticket.js';
import { CONFIRMED, addDays, cameOpen, fieldError, today } from './event-rules.js';

// Someone who ticked by mistake may undo it for this long; after that only
// those who run events.
const UNDO_MINUTES = 5;
// Those who run events may open the gate of events this many days either side.
const OTHER_DAYS = 30;

// What a registration is at the gate.
function stateOf(r) {
  if (CONFIRMED.has(r.status)) return 'valid';
  if (r.status === 'pay_at_shop') return 'door';
  if (r.status === 'pending') return 'checking';
  return r.status === 'expired' ? 'unpaid' : 'cancelled';
}

const regsOf = (db, e) => db.all('Event_Registrations').filter((r) => r.event_id === e.id);
// Places that came, of the places with a ticket.
function count(db, e) {
  const valid = regsOf(db, e).filter((r) => CONFIRMED.has(r.status));
  const seats = (rows) => rows.reduce((s, r) => s + r.seats, 0);
  return { came: seats(valid.filter((r) => r.came)), of: seats(valid) };
}

const eventLine = (db, e) => ({ id: e.id, title: e.title, title_bn: eventBangla(db, e).title_bn, date: e.date, start: e.start });
// Whether this person may work this event's gate now.
const mayGate = (ctx, e) => e.status !== 'cancelled' && e.status !== 'draft' && (ctx.can('events.manage') ? cameOpen(ctx.db, e) : e.date === today(ctx.db));

// Today's events (those who run events: also other days', to choose), and
// one event's registrations: the one asked for, or today's when it is the
// only one.
function list(ctx, { event_id: eventId }) {
  const { db } = ctx;
  const on = today(db);
  const all = db.all('Shop_Events').filter((e) => e.status !== 'cancelled' && e.status !== 'draft');
  const todays = all.filter((e) => e.date === on).sort((a, b) => (a.start < b.start ? -1 : 1));
  const others = ctx.can('events.manage') ? all.filter((e) => e.date < on && e.date >= addDays(on, -OTHER_DAYS)).sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
  const e = eventId ? db.get('Shop_Events', eventId) : todays.length === 1 ? todays[0] : null;
  if (eventId && (!e || !mayGate(ctx, e))) throw new AppError(e ? 'FORBIDDEN' : 'NOT_FOUND');
  return {
    today: todays.map((x) => eventLine(db, x)), others: others.map((x) => eventLine(db, x)),
    event: e ? { ...eventLine(db, e), ...count(db, e), with: cohostLine(db, e, 'en'), with_bn: cohostLine(db, e, 'bn') } : null,
    rows: e ? regsOf(db, e).sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({
      id: r.id, name: r.name, seats: r.seats, code: r.code, phone4: r.phone.slice(-4), state: stateOf(r), came: Boolean(r.came), came_at: r.came_at || '',
      ...(r.status === 'pay_at_shop' ? { due: r.amount } : {}),
    })) : [],
  };
}

// Marks a registration as came (when, by whom) or not.
const mark = (ctx, r, came) => ctx.db.update('Event_Registrations', r, { came, came_at: came ? ctx.db.nowIso : '', came_by: came ? ctx.user.id : '' });

// What the gate is told about one registration: never money, beyond what is
// due at the entrance.
function answer(ctx, e, r, result) {
  return saved(r.id, {
    result, id: r.id, name: r.name, seats: r.seats, came_at: r.came_at || '', ...(result === 'door' ? { due: r.amount } : {}), event: { ...eventLine(ctx.db, e), ...count(ctx.db, e) },
  });
}

// Lets one registration in, or says why not (nothing is marked then).
function letIn(ctx, e, r) {
  const state = stateOf(r);
  if (state !== 'valid') return answer(ctx, e, r, state);
  if (r.came) return answer(ctx, e, r, 'already');
  return answer(ctx, e, mark(ctx, r, true), 'came');
}

// A scanned ticket (its link, or the code and check after "t="), at the
// gate of an event (or, opened from the ticket's own link, of its own).
function check(ctx, { event_id: eventId, t }) {
  const { db } = ctx;
  const at = eventId ? db.get('Shop_Events', eventId) : null;
  if (eventId && !at) throw new AppError('NOT_FOUND');
  if (at && !mayGate(ctx, at)) throw new AppError('FORBIDDEN');
  const code = ticketCode(t);
  const r = code ? db.all('Event_Registrations').find((x) => x.code === code) : null;
  if (!r) return saved('', { result: 'unknown' });
  const own = db.get('Shop_Events', r.event_id);
  // Another event's ticket, or one whose gate isn't open to this person
  // today: its event and day are told, nothing else.
  if ((at && at.id !== own.id) || !mayGate(ctx, own)) return saved('', { result: 'other', event: eventLine(db, own) });
  return letIn(ctx, own, r);
}

// The tick beside a name: came, or (again) not. Undoing is for those who
// run events, or whoever ticked it, within a few minutes.
function tick(ctx, { id, came }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  const e = r && db.get('Shop_Events', r.event_id);
  if (!e) throw new AppError('NOT_FOUND');
  if (!mayGate(ctx, e)) throw new AppError('FORBIDDEN');
  if (came) return letIn(ctx, e, r);
  if (!r.came) return answer(ctx, e, r, 'undone');
  const mine = r.came_by === ctx.user.id && db.now.getTime() - Date.parse(r.came_at) <= UNDO_MINUTES * 60000;
  if (!ctx.can('events.manage') && !mine) throw new AppError('FORBIDDEN');
  return answer(ctx, e, mark(ctx, r, false), 'undone');
}

// For those who run events, on the event's page: one registration came or
// didn't (id), or every one with a ticket of an event.
function setCame(ctx, { id, event_id: eventId, came }) {
  const { db } = ctx;
  const one = id ? db.get('Event_Registrations', id) : null;
  const e = db.get('Shop_Events', one ? one.event_id : eventId);
  if (!e || (id && !one)) throw new AppError('NOT_FOUND');
  if (!cameOpen(db, e)) throw fieldError({ came: { code: 'val.event_not_yet', params: {} } });
  if (one && !CONFIRMED.has(one.status)) throw new AppError('CONFLICT', { by: '' });
  const rows = one ? [one] : regsOf(db, e).filter((r) => CONFIRMED.has(r.status));
  for (const r of rows.filter((x) => Boolean(x.came) !== came)) mark(ctx, r, came);
  return saved(e.id, count(db, e));
}

export const GATE_HANDLERS = {
  'gate.list': list,
  'gate.check': check,
  'gate.came': tick,
  'registrations.came': setCame,
};
