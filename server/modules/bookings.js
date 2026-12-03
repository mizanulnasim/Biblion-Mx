// Events and bookings (rulebook 13). One events space: two bookings at the
// same time are flagged. Managers and owners add and run bookings
// (events.manage); everyone sees upcoming ones (title, date and time only,
// unless they may see customers).
//   booked → confirmed: the deposit comes in as Other income;
//   → done: the rest of the fee comes in as Other income;
//   or cancelled, with any refund out as an expense under Customer refunds.
// These money entries follow the usual approvals and month lock.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { nextNumber } from '../store/db.js';
import { page } from '../kernel/paging.js';
import { record } from './money.js';
import { mobileOf } from '../../shared/lib/digits.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
const plain = { to_account_id: '', category_id: '', party_id: '', direction: '', covers_up_to: '' };
const UPCOMING_DAYS = 7;

const overlaps = (a, b) => a.date === b.date && a.start < b.end && b.start < a.end;

// Other bookings at the same time (not cancelled).
function clashes(db, b) {
  return db.all('Bookings').filter((x) => x.id !== b.id && x.status !== 'cancelled' && b.status !== 'cancelled' && overlaps(x, b)).map((x) => x.number);
}

// What has come in for a booking (its deposit, then the rest of its fee,
// each once its entry is made), and what is still due while it stands.
function feeOf(b) {
  const deposit = b.deposit_entry ? b.deposit : 0;
  const received = deposit + (b.fee_entry ? b.fee - deposit : 0);
  return { received, due: b.status === 'booked' || b.status === 'confirmed' ? b.fee - received : 0 };
}

// A booking as the person may see it (who booked only for those who run
// events or see customers), without its clashes.
export function bookingSeen(ctx, b) {
  const { db } = ctx;
  const out = { id: b.id, version: b.version, number: b.number, date: b.date, start: b.start, end: b.end, title: b.title, kind: b.kind, people: b.people, status: b.status };
  if (!ctx.can('events.manage') && !ctx.can('customers.view')) return out;
  const customer = b.customer_id ? db.get('Customers', b.customer_id) : null;
  return {
    ...out, customer_id: b.customer_id, customer: customer ? customer.name : '', organiser: b.organiser, phone: b.phone, email: b.email,
    fee: b.fee, deposit: b.deposit, ...feeOf(b), note: b.note, refund: b.refund, cancel_reason: b.cancel_reason,
    entries: [b.deposit_entry, b.fee_entry, b.refund_entry].filter(Boolean),
  };
}

const view = (ctx, b) => ({ ...bookingSeen(ctx, b), clashes: clashes(ctx.db, b) });

// What the list's search looks through, of a booking as the person may see
// it; and which of its two lists a booking is on (Search everything uses both).
export const bookingText = (b) => [b.number, b.title, b.kind, b.date, b.organiser, b.customer, b.phone, b.note].filter(Boolean).join(' ');
export const bookingUpcoming = (b, on) => b.date >= on && b.status !== 'cancelled' && b.status !== 'done';

// Upcoming (from today, soonest first) or earlier (newest first, paged).
// Search uses only what the person may see.
function list(ctx, query) {
  const { db } = ctx;
  const on = today(db);
  const upcoming = query.when !== 'earlier';
  const rows = db.all('Bookings').filter((b) => bookingUpcoming(b, on) === upcoming)
    .map((b) => ({ ...view(ctx, b), _row: b._row }));
  const result = page(rows, query, bookingText, (b) => `${b.date}|${b.start}`, upcoming);
  return { ...result, items: result.items.map(({ _row, ...b }) => b) };
}

// Bookings in the next week, for everyone's Home.
export function upcomingBookings(ctx) {
  const on = today(ctx.db);
  const until = new Date(Date.parse(`${on}T00:00:00Z`) + UPCOMING_DAYS * 86400000).toISOString().slice(0, 10);
  return ctx.db.all('Bookings').filter((b) => (b.status === 'booked' || b.status === 'confirmed') && b.date >= on && b.date <= until)
    .sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1)).map((b) => ({ id: b.id, date: b.date, start: b.start, end: b.end, title: b.title }));
}

function save(ctx, input) {
  const { db } = ctx;
  const fields = {};
  if (input.end <= input.start) fields.end = { code: 'val.end_after_start', params: {} };
  if ((input.deposit || 0) > (input.fee || 0)) fields.deposit = { code: 'val.deposit_over_fee', params: {} };
  if (Object.keys(fields).length) throw fieldError(fields);
  // A customer by their mobile, when there is one.
  const mobile = mobileOf(input.phone);
  const customer = mobile ? db.all('Customers').find((c) => c.mobile === mobile && c.status === 'active') : null;
  const values = {
    date: input.date, start: input.start, end: input.end, title: input.title.trim(), kind: input.kind || '', customer_id: customer ? customer.id : '',
    organiser: input.organiser || '', phone: mobile || input.phone || '', email: input.email || '', people: input.people || 0, fee: input.fee || 0,
    deposit: input.deposit || 0, note: input.note || '',
  };
  let row;
  if (!input.id) {
    row = db.insert('Bookings', {
      ...values, number: nextNumber(db.all('Bookings'), 'EV'), status: 'booked', deposit_entry: '', fee_entry: '', refund: 0, refund_entry: '', cancel_reason: '', entered_by: ctx.user.id,
    });
  } else {
    const b = db.get('Bookings', input.id);
    if (!b) throw new AppError('NOT_FOUND');
    if (b.status !== 'booked' && b.status !== 'confirmed') throw new AppError('CONFLICT', { by: '' });
    // Its income is already recorded: the deposit stays as it was taken.
    if (b.status === 'confirmed' && values.deposit !== b.deposit) throw fieldError({ deposit: { code: 'val.deposit_taken', params: {} } });
    row = db.update('Bookings', b, values, input.version);
  }
  return saved(row.id, { clashes: clashes(db, row) });
}

function open(db, id, states) {
  const b = db.get('Bookings', id);
  if (!b) throw new AppError('NOT_FOUND');
  if (!states.includes(b.status)) throw new AppError('CONFLICT', { by: '' });
  return b;
}

function income(ctx, b, amount, accountId, what) {
  if (!(amount > 0)) return '';
  return record(ctx, { ...plain, kind: 'income', date: today(ctx.db), amount, account_id: accountId, note: `${what}: ${b.title}`, ref: b.number }, {}, { checkDuplicates: false }).record_id;
}

function confirm(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const b = open(db, id, ['booked']);
  if (b.deposit > 0 && !accountId) throw fieldError({ account_id: { code: 'val.required', params: {} } });
  const entry = income(ctx, b, b.deposit, accountId, 'Deposit');
  db.update('Bookings', b, { status: 'confirmed', deposit_entry: entry });
  return saved(b.id, { entry_id: entry });
}

function done(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const b = open(db, id, ['booked', 'confirmed']);
  const rest = Math.round(b.fee - (b.status === 'confirmed' ? b.deposit : 0));
  if (rest > 0 && !accountId) throw fieldError({ account_id: { code: 'val.required', params: {} } });
  const entry = income(ctx, b, rest, accountId, 'Event fee');
  db.update('Bookings', b, { status: 'done', fee_entry: entry });
  return saved(b.id, { entry_id: entry, amount: rest });
}

function cancel(ctx, { id, reason, refund, account_id: accountId }) {
  const { db } = ctx;
  const b = open(db, id, ['booked', 'confirmed']);
  let entry = '';
  if (refund > 0) {
    const category = db.all('Expense_Categories').find((c) => c.status === 'active' && c.name === 'Customer refunds');
    if (!category) throw fieldError({ refund: { code: 'val.no_refund_category', params: {} } });
    if (!accountId) throw fieldError({ account_id: { code: 'val.required', params: {} } });
    entry = record(ctx, {
      ...plain, kind: 'expense', date: today(db), amount: refund, account_id: accountId, category_id: category.id, note: `Refund: ${b.title}`, ref: b.number,
      category_needs_shareholder: Boolean(category.needs_shareholder),
    }, {}, { checkDuplicates: false }).record_id;
  }
  db.setReason(reason);
  db.update('Bookings', b, { status: 'cancelled', cancel_reason: reason, refund: refund || 0, refund_entry: entry });
  return saved(b.id);
}

export const BOOKING_HANDLERS = {
  'bookings.list': list,
  'bookings.save': save,
  'bookings.confirm': confirm,
  'bookings.done': done,
  'bookings.cancel': cancel,
};
