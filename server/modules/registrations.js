// Registrations for the shop's events (shop-events.js has the events):
//   bKash or bank: the customer types the transaction ID; it waits until a
//     manager checks the statement and verifies it, which records the money
//     in and sends the ticket. Until then it holds its places only for the
//     hold time; the customer is told at once (not a ticket), the managers
//     have a task from the first minute and a reminder at half time; when
//     the hold ends unchecked the customer and the managers are told, and
//     it can still be verified later if places remain;
//   at the shop: registered by staff with the money taken there and then;
//   at the entrance (owner's choice, 7 Dec 2026): where the event offers
//     it, the customer registers to pay in cash when they come. No payment
//     waits to be checked: the ticket goes at once, saying what to pay at
//     the entrance, and a manager takes the money there;
//   free events need no payment: the ticket goes at once.
// Cancelling keeps the payment (owner's rule). In an exceptional case a
// manager asks for a refund (full or part) and a shareholder approves, or a
// shareholder does both in one step; approved, it is in To pay, and paying
// it writes the expense and tells the customer (event-refunds.js). The
// customer is told a reason from a short list; staff's own note stays here.
// An event Biblion cancels: paid registrations are owed back in full;
// payments sent and never checked are checked first.
// Every email goes through the mail outbox (event-rules.js: eventEmail), so
// none is lost when the day's allowance is spent.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { effectivePermissions } from '../../shared/schema/permissions.js';
import { mobileOf } from '../../shared/lib/digits.js';
import { nextNumber } from '../store/db.js';
import { uuid } from '../platform.js';
import { setting } from '../kernel/settings.js';
import { notify } from '../kernel/notify.js';
import { text } from '../kernel/i18n.js';
import { checkAccounts, record } from './money.js';
import { customerFor } from './customers.js';
import { closeSystemTask, systemTask } from './tasks.js';
import { refundCategory, refundPaid } from './event-refunds.js';
import { ticketLinkOf } from './event-ticket.js';
import { ACTIVE, CONFIRMED, eventEmail, fieldError, holdEnds, holdHours, holds, lapsed, paymentOf, seatsTaken, today } from './event-rules.js';

const METHOD_WORD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank' };
const WAY_WORD = { ...METHOD_WORD, shop: 'sev.method.shop' };
const plain = { to_account_id: '', category_id: '', party_id: '', direction: '', covers_up_to: '' };
// A transaction ID has at least this many letters and digits.
const TXN_MIN = 6;
// The app's own address, as a page gives it (for the ticket's link).
const SITE = /^https?:\/\/[^\s#?"'<>]+\/$/;

const patch = (db, id, values) => db.update('Event_Registrations', db.get('Event_Registrations', id), values);
const link = (r) => `/shop-event?id=${r.event_id}&reg=${r.id}`;

// Tells everyone who runs events (not the one doing it).
function tellManagers(db, r, key, id, params, but = '') {
  for (const u of db.all('Users').filter((x) => x.status === 'active' && x.id !== but && effectivePermissions(x).includes('events.manage'))) {
    notify(db, u.id, { area: 'events', key: `${key}:${r.id}`, priority: 'high', text: { t: id, p: params }, link: link(r) });
  }
}

// A short random reference for the customer (no 0/O or 1/I to mix up).
function refCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const hex = uuid().replace(/-/g, '');
  return Array.from({ length: 8 }, (_, i) => letters[parseInt(hex.slice(i * 4, i * 4 + 2), 16) % letters.length]).join('');
}

// A task for the managers: check this payment on the statement before its
// hold runs out (it closes itself when checked, cancelled or expired).
function paymentTask(db, e, r) {
  const ends = new Date(holdEnds(db, r) + 6 * 3600000).toISOString();
  return systemTask(db, {
    title: text('en', 'tkt.task_title', { name: r.name, amount: r.amount, method: text('en', METHOD_WORD[r.method]), title: e.title }),
    details: text('en', 'tkt.task_details', { txn: r.txn_id, phone: r.phone, number: e.number, code: r.code }),
    role: 'manager', due_date: ends.slice(0, 10), due_time: ends.slice(11, 16), priority: 'high',
  });
}

// A task for the managers until a refund owed after an event was cancelled is sent.
function refundTask(db, e, r) {
  return systemTask(db, {
    title: text('en', 'tkt.refund_task', { name: r.name, amount: r.amount, method: text('en', WAY_WORD[r.method]), title: e.title }),
    details: text('en', 'tkt.refund_details', { phone: r.phone, payer: r.payer || r.phone, txn: r.txn_id || '—', code: r.code }),
    role: 'manager', due_date: today(db), priority: 'high',
  });
}

// Checks and saves a registration (public or at the shop).
export function register(ctx, e, input, source) {
  const { db } = ctx;
  const fields = {};
  const mobile = mobileOf(input.phone);
  if (!mobile) fields.phone = { code: 'val.mobile', params: {} };
  if (e.status !== 'published' || e.date < today(db)) fields.event_id = { code: 'val.event_closed', params: {} };
  const seats = input.seats || 1;
  if (seats > setting(db, 'events.max_seats')) fields.seats = { code: 'val.max', params: { max: setting(db, 'events.max_seats') } };
  if (e.capacity && seatsTaken(db, e.id) + seats > e.capacity) fields.seats = { code: 'val.seats_left', params: { left: Math.max(0, e.capacity - seatsTaken(db, e.id)) } };
  const free = !e.price;
  const method = free ? 'free' : input.method;
  // Online only the ways the event offers (cash at the entrance where it
  // does); at the counter cash too, with the money taken there and then.
  if (!free && !(source === 'public' ? paymentOf(db, e).ways : ['bkash', 'bank', 'shop']).includes(method)) fields.method = { code: 'val.required', params: {} };
  if (!free && method === 'shop' && source !== 'public' && !input.account_id) fields.account_id = { code: 'val.required', params: {} };
  if (!free && method !== 'shop' && !input.txn_id) fields.txn_id = { code: 'val.required', params: {} };
  // A transaction ID pays for one registration only.
  const txn = String(input.txn_id || '').trim().toUpperCase();
  if (txn && txn.replace(/[^\p{L}\p{N}]/gu, '').length < TXN_MIN) fields.txn_id = { code: 'val.txn_short', params: { min: TXN_MIN } };
  else if (txn && db.all('Event_Registrations').some((r) => r.txn_id && r.txn_id.toUpperCase() === txn && r.status !== 'cancelled' && r.status !== 'expired')) {
    fields.txn_id = { code: 'val.txn_used', params: {} };
  }
  if (source === 'public' && !input.email) fields.email = { code: 'val.required', params: {} };
  if (mobile && db.all('Event_Registrations').some((r) => r.event_id === e.id && r.phone === mobile && holds(db, r))) {
    fields.phone = { code: source === 'public' ? 'val.cant_register' : 'val.already_registered', params: {} };
  }
  if (Object.keys(fields).length) throw fieldError(fields);
  const row = db.insert('Event_Registrations', {
    number: nextNumber(db.all('Event_Registrations'), 'REG'), code: refCode(), lang: input.lang || '', emailed_at: '', event_id: e.id, customer_id: customerFor(db, input.name.trim(), mobile, input.email), name: input.name.trim(),
    phone: mobile, email: input.email || '', seats, method, txn_id: txn, payer: input.payer || '', amount: free ? 0 : e.price * seats,
    status: free ? 'free' : method === 'shop' ? 'pay_at_shop' : 'pending', entry_id: '', verified_by: '', verified_at: '', source, note: input.note || '', cancel_reason: '',
    site: SITE.test(input.site || '') ? input.site : '',
  });
  if (free || (row.status === 'pay_at_shop' && source === 'public')) eventEmail(db, row, 'ticket');
  if (row.status === 'pending') {
    patch(db, row.id, { task_id: paymentTask(db, e, row) });
    eventEmail(db, row, 'received', { hours: holdHours(db, row) });
  }
  return db.get('Event_Registrations', row.id);
}

// At the shop: registered by staff; paid in cash there and then (into the
// account given), or by bKash or bank with its transaction ID.
function addRegistration(ctx, input) {
  const { db } = ctx;
  const e = db.get('Shop_Events', input.event_id);
  if (!e) throw fieldError({ event_id: { code: 'val.not_found', params: {} } });
  const row = register(ctx, e, input, 'shop');
  if (row.status === 'pay_at_shop') return markPaid(ctx, { id: row.id, account_id: input.account_id });
  return saved(row.id, { status: row.status });
}

// The payment of a registration comes in: other income into the account.
function income(ctx, r, e, accountId) {
  return record(ctx, {
    ...plain, kind: 'income', date: today(ctx.db), amount: r.amount, account_id: accountId, note: `Event ${e.number}: ${e.title} · ${r.name}`, ref: r.txn_id || r.number, event_id: e.id,
  }, {}, { checkDuplicates: false }).record_id;
}

// Money in for a registration: verified (bKash, bank) or taken at the
// counter; the ticket goes out. A payment checked after Biblion cancelled
// the event is recorded and owed straight back.
function markPaid(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r) throw new AppError('NOT_FOUND');
  if (!['pending', 'pay_at_shop', 'expired', 'unchecked'].includes(r.status)) throw new AppError('CONFLICT', { by: '' });
  const e = db.get('Shop_Events', r.event_id);
  // No income for an event that is off, but a payment that did arrive.
  if (e.status === 'cancelled' && r.status !== 'unchecked') throw new AppError('CONFLICT', { by: '' });
  // Its hold ran out: paid now only if its places are still free.
  if (r.status !== 'unchecked' && !holds(db, r) && e.capacity && seatsTaken(db, e.id) + r.seats > e.capacity) {
    throw fieldError({ seats: { code: 'val.seats_left', params: { left: Math.max(0, e.capacity - seatsTaken(db, e.id)) } } });
  }
  const entry = income(ctx, r, e, accountId);
  closeSystemTask(db, r.task_id, { done: true, by: ctx.user.id });
  if (r.status === 'unchecked') {
    patch(db, r.id, { status: 'refund_due', entry_id: entry, verified_by: ctx.user.id, verified_at: db.nowIso, task_id: refundTask(db, e, r) });
    return saved(r.id, { entry_id: entry });
  }
  const paid = patch(db, r.id, { status: 'paid', entry_id: entry, verified_by: ctx.user.id, verified_at: db.nowIso });
  eventEmail(db, paid, 'ticket');
  return saved(r.id, { entry_id: entry });
}

// Cancelled. The payment is kept (owner's rule) unless a refund is asked
// for: `money` keep (a paid one, the rule), refund (pay back `amount`, the
// whole by default, from `account_id`: a shareholder's is approved at once,
// anyone else's waits for one), none (a payment never checked: nothing was
// received). A payment never checked that did arrive (`money` refund) is
// first recorded into `paid_into`, then refunded the same way.
function cancelRegistration(ctx, input) {
  const { db } = ctx;
  let r = db.get('Event_Registrations', input.id);
  if (!r || !(ACTIVE.has(r.status) || r.status === 'unchecked')) throw new AppError('NOT_FOUND');
  const e = db.get('Shop_Events', r.event_id);
  const unchecked = r.status === 'pending' || r.status === 'unchecked';
  const refund = input.money === 'refund' && (r.status === 'paid' || unchecked);
  const ticket = CONFIRMED.has(r.status);
  if (refund) {
    if (!refundCategory(db)) throw fieldError({ money: { code: 'val.no_refund_category', params: {} } });
    if (!input.account_id) throw fieldError({ account_id: { code: 'val.required', params: {} } });
    if (unchecked && !input.paid_into) throw fieldError({ paid_into: { code: 'val.required', params: {} } });
    if ((input.amount || r.amount) > r.amount) throw fieldError({ amount: { code: 'val.refund_max', params: { max: r.amount } } });
    checkAccounts(ctx, input, ['account_id', 'paid_into']);
    // They did pay: the payment is recorded first.
    if (unchecked) r = patch(db, r.id, { entry_id: income(ctx, r, e, input.paid_into), verified_by: ctx.user.id, verified_at: db.nowIso });
  }
  const amount = refund ? input.amount || r.amount : 0;
  const approved = refund && ctx.can('acc.approve');
  if (input.note) db.setReason(input.note);
  closeSystemTask(db, r.task_id, { done: false, reason: input.note || input.cancel_kind });
  const kept = r.status === 'paid' && !refund ? r.amount : 0;
  r = patch(db, r.id, {
    status: 'cancelled', cancel_kind: input.cancel_kind, cancel_reason: input.note || '',
    ...(refund ? { refund_state: approved ? 'approved' : 'requested', refund_amount: amount, refund_account: input.account_id, refund_by: ctx.user.id, refund_decided_by: approved ? ctx.user.id : '', refund_decided_at: approved ? db.nowIso : '' } : {}),
  });
  // An event already cancelled told them so; here only what is new is said.
  if (refund) eventEmail(db, r, 'cancelled_refund', { amount, approved, ticket });
  else eventEmail(db, r, 'cancelled', { kept, ticket, not_found: unchecked && Boolean(r.txn_id) });
  return saved(r.id, { refund: refund ? r.refund_state : '' });
}

// A shareholder decides a refund a manager asked for (nobody their own).
// Approved: it is in To pay. Refused: the registration stays cancelled with
// the payment kept; whoever asked and the customer are told.
function decideRefund(ctx, { id, decision }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r || r.refund_state !== 'requested') throw new AppError('ALREADY_DECIDED');
  if (r.refund_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  const approved = decision === 'approve';
  const now = patch(db, r.id, { refund_state: approved ? 'approved' : 'refused', refund_decided_by: ctx.user.id, refund_decided_at: db.nowIso });
  notify(db, r.refund_by, { area: 'events', key: `refund_decided:${r.id}`, text: { t: approved ? 'ntf.refund_approved' : 'ntf.refund_refused', p: { name: r.name, amount: { m: r.refund_amount } } }, link: link(r) });
  if (approved) eventEmail(db, now, 'cancelled_refund', { amount: r.refund_amount, approved: true, ticket: Boolean(r.emailed_at) });
  else eventEmail(db, now, 'cancelled', { kept: r.amount, ticket: true });
  return saved(r.id);
}

// Refunds a manager asked for, waiting for this shareholder (approvals list).
export function refundsWaiting(ctx) {
  return ctx.can('acc.approve') ? ctx.db.all('Event_Registrations').filter((r) => r.refund_state === 'requested' && r.refund_by !== ctx.user.id) : [];
}

// An event Biblion cancels: every standing registration is cancelled and
// its customer told. Money paid is owed back in full, a task for the
// managers until it is sent. A payment sent and never checked (also one
// whose hold ran out) is not owed yet: it goes to the managers to check
// first (rulebook 13.2; owner's choice, 4 Dec 2026).
export function cancelBookings(ctx, e, reason) {
  const { db } = ctx;
  const sent = (x) => (x.status === 'pending' || x.status === 'expired') && x.txn_id;
  for (const r of db.all('Event_Registrations').filter((x) => x.event_id === e.id && (holds(db, x) || sent(x)))) {
    closeSystemTask(db, r.task_id, { done: false, reason });
    const owed = r.status === 'paid' && r.amount > 0;
    const check = Boolean(sent(r)) && r.amount > 0;
    const task = owed ? refundTask(db, e, r) : check ? systemTask(db, {
      title: text('en', 'tkt.check_task', { name: r.name, amount: r.amount, method: text('en', WAY_WORD[r.method]), title: e.title }),
      details: text('en', 'tkt.task_details', { txn: r.txn_id, phone: r.phone, number: e.number, code: r.code }),
      role: 'manager', due_date: today(db), priority: 'high',
    }) : '';
    const now = patch(db, r.id, { status: owed ? 'refund_due' : check ? 'unchecked' : 'cancelled', cancel_kind: 'event_changed', cancel_reason: reason, task_id: task || r.task_id });
    eventEmail(db, now, 'event_cancelled', { owed: owed ? r.amount : 0, check });
  }
}

// The refund owed after an event was cancelled, paid back from an account
// (an expense under Customer refunds): the whole amount. The customer is
// told it was sent.
function sendRefund(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r || r.status !== 'refund_due') throw new AppError('NOT_FOUND');
  const category = refundCategory(db);
  if (!category) throw fieldError({ account_id: { code: 'val.no_refund_category', params: {} } });
  const entry = record(ctx, {
    ...plain, kind: 'expense', date: today(db), amount: r.amount, account_id: accountId, category_id: category.id, note: `Refund: ${r.name}`, ref: r.number, event_id: r.event_id,
    category_needs_shareholder: Boolean(category.needs_shareholder),
  }, {}, { checkDuplicates: false }).record_id;
  refundPaid(ctx, r, entry);
  return saved(r.id);
}

// The ticket again, at any time (a lost email, a changed phone).
function resend(ctx, { id }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r) throw new AppError('NOT_FOUND');
  if (!CONFIRMED.has(r.status)) throw new AppError('CONFLICT', { by: '' });
  if (!r.email) throw fieldError({ id: { code: 'val.no_email', params: {} } });
  eventEmail(db, r, 'ticket');
  const now = db.get('Event_Registrations', r.id);
  return saved(r.id, { mail: now.mail_state || 'sent' });
}

// Hourly: the managers are reminded at half the hold time of a payment
// still unchecked; a hold that ran out is marked expired, its places are
// free, and the customer and the managers are told.
export function expireHolds(db) {
  let done = 0;
  for (const r of db.all('Event_Registrations').filter((x) => x.status === 'pending')) {
    const made = Date.parse(r.created_at);
    if (lapsed(db, r)) {
      closeSystemTask(db, r.task_id, { done: false, reason: text('en', 'sev.reg.expired') });
      const now = patch(db, r.id, { status: 'expired', released_at: db.nowIso });
      eventEmail(db, now, 'hold_ended');
      tellManagers(db, r, 'hold_ended', 'ntf.hold_ended', { name: r.name, amount: { m: r.amount } });
      done++;
    } else if (!r.hold_reminded && db.now.getTime() >= made + (holdEnds(db, r) - made) / 2) {
      patch(db, r.id, { hold_reminded: true });
      tellManagers(db, r, 'hold_half', 'ntf.hold_half', { name: r.name, amount: { m: r.amount }, hours: Math.max(1, Math.round((holdEnds(db, r) - db.now.getTime()) / 3600000)) });
      done++;
    }
  }
  return done;
}

// Registrations waiting for a manager: online payments to verify (also
// those of an event since cancelled: checked before anything is owed back).
export function registrationsToVerify(ctx) {
  return ctx.can('events.manage') ? ctx.db.all('Event_Registrations').filter((r) => r.status === 'pending' || r.status === 'unchecked') : [];
}

// A registration as those who run events see it: how its hold and its
// ticket email stand, and its ticket's link once it has a ticket.
export function registrationView(db, r) {
  return {
    ...r, _row: undefined, site: undefined, status: lapsed(db, r) ? 'expired' : r.status, hold_until: r.status === 'pending' ? new Date(holdEnds(db, r)).toISOString() : '',
    mail: !r.email ? 'none' : r.mail_state || (r.emailed_at ? 'sent' : ''), ticket: CONFIRMED.has(r.status) ? ticketLinkOf(r) : '',
    came_by_name: r.came_by ? (db.get('Users', r.came_by) || {}).display_name || '' : '',
  };
}

export const REGISTRATION_HANDLERS = {
  'registrations.add': addRegistration,
  'registrations.paid': markPaid,
  'registrations.cancel': cancelRegistration,
  'registrations.refund': sendRefund,
  'registrations.refund_decide': decideRefund,
  'registrations.resend': resend,
};
