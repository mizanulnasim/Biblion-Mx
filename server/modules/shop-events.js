// The shop's own events (a movie screening, a workshop), beside the space
// bookings (bookings.js). An event type keeps the preparation tasks its
// events need (title, how many days before, for whom); a new event starts
// with them, and they can be changed for that event. An event can repeat
// (each week or month), each time with its own details and its own fresh
// tasks. Customers register on the public page or at the shop:
//   bKash or bank: they type the transaction ID; it waits until a manager
//     checks the statement and verifies it, which records the money in;
//   at the shop: waits until paid at the counter;
//   free events need no payment.
// Each registration is tied to a customer by mobile (made if new), so the
// participants list shows members and loyalty customers, each once.
// Once Biblion confirms a registration (payment verified, paid at the shop,
// or a free event) the customer gets a short confirmation email.
// The public pages show only events and how to pay: no customer, money or
// staff details. A registration's reference is a random code (not a count
// that would show how many registered), and a mobile already registered
// gets the same answer as any other refusal, so numbers can't be checked.

import { addMonths } from '../../shared/money/terms.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { nextNumber } from '../store/db.js';
import { page } from '../kernel/paging.js';
import { setting } from '../kernel/settings.js';
import { record } from './money.js';
import { customerFor, mobileOf } from './customers.js';
import { closeSystemTask, createTask, systemTask } from './tasks.js';
import { storeFile } from './files.js';
import { bytesToBase64, fileBytes, sendMail, uuid } from '../platform.js';
import { dayYearText, moneyText, text } from '../kernel/i18n.js';
import { ticketMail } from './event-ticket-mail.js';

const METHOD_WORD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank' };
const WAY_WORD = { ...METHOD_WORD, shop: 'sev.method.shop' };

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const plain = { to_account_id: '', category_id: '', party_id: '', direction: '', covers_up_to: '' };
const ACTIVE = new Set(['pending', 'pay_at_shop', 'paid', 'free']);
// Customers see how many places are left only from this many (staff always).
const SHOW_LEFT_FROM = 10;
// A transaction ID has at least this many letters and digits.
const TXN_MIN = 6;
// Public registrations allowed in an hour, all events together (spam guard).
const PUBLIC_PER_HOUR = 60;

// ---- Event types --------------------------------------------------------------

function types(ctx) {
  return { items: ctx.db.all('Event_Types').sort((a, b) => a.name.localeCompare(b.name)) };
}

function saveType(ctx, input) {
  const { db } = ctx;
  if (db.all('Event_Types').some((x) => x.id !== input.id && x.name.toLowerCase() === input.name.trim().toLowerCase())) throw fieldError({ name: { code: 'val.taken', params: {} } });
  const values = {
    name: input.name.trim(), name_bn: input.name_bn || '', description: input.description || '', price: input.price || 0, capacity: input.capacity || 0,
    tasks: (input.tasks || []).map((x) => ({ title: x.title, days_before: x.days_before || 0, role: x.role || 'staff', details: x.details || '' })), status: input.status || 'active',
  };
  if (!input.id) return saved(db.insert('Event_Types', values).id);
  const row = db.get('Event_Types', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  return saved(db.update('Event_Types', row, values, input.version).id);
}

// ---- Events -------------------------------------------------------------------

// A bKash or bank registration whose payment isn't checked yet holds its
// places only for a while (Setup → events.hold_hours, and never past the
// event's start), so a made-up transaction ID can't keep places (owner's rule).
function holdEnds(db, r) {
  const e = db.get('Shop_Events', r.event_id);
  const start = e ? Date.parse(`${e.date}T${e.start || '00:00'}:00+06:00`) : Infinity;
  return Math.min(Date.parse(r.created_at) + setting(db, 'events.hold_hours') * 3600000, start);
}
const lapsed = (db, r) => r.status === 'pending' && db.now.getTime() >= holdEnds(db, r);
// Whether a registration keeps its places now.
const holds = (db, r) => ACTIVE.has(r.status) && !lapsed(db, r);

function seatsTaken(db, eventId) {
  return db.all('Event_Registrations').filter((r) => r.event_id === eventId && holds(db, r)).reduce((s, r) => s + r.seats, 0);
}

// Hourly: unchecked holds that have run out are marked expired.
export function expireHolds(db) {
  const gone = db.all('Event_Registrations').filter((r) => lapsed(db, r));
  for (const r of gone) {
    db.update('Event_Registrations', r, { status: 'expired' });
    closeSystemTask(db, r.task_id, { done: false, reason: text('en', 'sev.reg.expired') });
  }
  return gone.length;
}

// An event's type by name; what the list's search looks through (`type`
// is that name); and which of its two lists an event is on (Search
// everything uses them too).
export const eventType = (db, e) => (db.get('Event_Types', e.type_id) || { name: '' }).name;
export const eventText = (e) => `${e.number} ${e.title} ${e.type} ${e.date} ${e.venue}`;
export const eventUpcoming = (e, on) => e.date >= on && e.status !== 'cancelled' && e.status !== 'done';
// What a registration is found by, for those who run events.
export const registrationText = (r) => `${r.number} ${r.code} ${r.name} ${r.phone} ${r.email}`;

function eventView(ctx, e) {
  const { db } = ctx;
  const taken = seatsTaken(db, e.id);
  return {
    id: e.id, version: e.version, number: e.number, type_id: e.type_id, type: eventType(db, e), title: e.title, description: e.description, date: e.date, start: e.start,
    end: e.end, venue: e.venue, capacity: e.capacity, price: e.price, status: e.status, listed: Boolean(e.listed), photo: Boolean(e.photo_id), series_id: e.series_id,
    taken, left: e.capacity ? Math.max(0, e.capacity - taken) : null, colour: e.colour || setting(db, 'shop.colour'),
  };
}

function list(ctx, query) {
  const { db } = ctx;
  const on = today(db);
  const upcoming = query.when !== 'earlier';
  const rows = db.all('Shop_Events').filter((e) => eventUpcoming(e, on) === upcoming)
    .map((e) => ({ ...eventView(ctx, e), _row: e._row }));
  const result = page(rows, query, eventText, (e) => `${e.date}|${e.start}`, upcoming);
  return { ...result, items: result.items.map(({ _row, ...e }) => e) };
}

// One event: its details, its tasks and how they stand, and (for those who
// run events) its registrations with totals by how they pay.
function get(ctx, { id }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const staff = new Map(db.all('Staff').map((s) => [s.id, s.name]));
  const tasks = (e.task_ids || []).map((tid) => db.get('Tasks', tid)).filter(Boolean)
    .map((x) => ({ id: x.id, title: x.title, due_date: x.due_date, status: x.status, who: x.staff_id ? staff.get(x.staff_id) || '' : x.role }));
  const out = { ...eventView(ctx, e), tasks };
  if (!ctx.can('events.manage')) return out;
  // How customers can pay on the public page now (bank only once set up).
  const pay = payment(db);
  out.pay_methods = waysFor(db, e);
  out.pay_choice = e.pay_methods || [];
  out.pay_set_up = [pay.bkash && 'bkash', pay.bank && 'bank'].filter(Boolean);
  out.public_open = Boolean(setting(db, 'events.public'));
  // The photo, for the printed tickets.
  out.photo_id = e.photo_id || '';
  const regs = db.all('Event_Registrations').filter((r) => r.event_id === id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const totals = {};
  for (const r of regs.filter((x) => x.status === 'paid')) totals[r.method] = (totals[r.method] || 0) + r.amount;
  return { ...out, registrations: regs.map((r) => ({ ...r, _row: undefined, status: lapsed(db, r) ? 'expired' : r.status, hold_until: r.status === 'pending' ? new Date(holdEnds(db, r)).toISOString() : '' })), totals };
}

// The event's own tasks, from its type's (or as given), due the given days
// before its date; returns their ids.
function makeTasks(ctx, e, list) {
  return list.map((x) => {
    const due = addDays(e.date, -(x.days_before || 0));
    return createTask(ctx, {
      title: x.title, details: [x.details, `${e.number} · ${e.title}`].filter(Boolean).join('\n'), due_date: due < today(ctx.db) ? today(ctx.db) : due,
      ...(x.staff_id ? { staff_id: x.staff_id } : { role: x.role || 'staff' }),
    }).record_id;
  });
}

// Saves an event (new: with its tasks; repeating: one for each date).
function save(ctx, input) {
  const { db } = ctx;
  const type = db.get('Event_Types', input.type_id);
  if (!type) throw fieldError({ type_id: { code: 'val.not_found', params: {} } });
  if (input.end <= input.start) throw fieldError({ end: { code: 'val.end_after_start', params: {} } });
  const values = {
    type_id: type.id, title: input.title.trim(), description: input.description || '', date: input.date, start: input.start, end: input.end, venue: input.venue || '',
    capacity: input.capacity || 0, price: input.price || 0, listed: input.listed !== false,
    pay_methods: (input.pay_methods || []).map((m) => m.method),
    colour: input.colour && input.colour !== setting(db, 'shop.colour') ? input.colour : '',
  };
  if (input.id) {
    const e = db.get('Shop_Events', input.id);
    if (!e) throw new AppError('NOT_FOUND');
    if (e.status === 'cancelled' || e.status === 'done') throw new AppError('CONFLICT', { by: '' });
    return saved(db.update('Shop_Events', e, values, input.version).id);
  }
  // Its own tasks as given, else its type's (or none, if so chosen).
  const tasks = input.no_tasks ? [] : input.tasks && input.tasks.length ? input.tasks : type.tasks;
  // A repeat: the same event on each later week or month, `count` in all.
  const count = input.repeat_every ? input.repeat_count || 2 : 1;
  const dates = Array.from({ length: count }, (_, i) => (input.repeat_every === 'month' ? addMonths(input.date, i) : addDays(input.date, 7 * i)));
  const series = count > 1 ? `SER-${db.nowIso.replace(/\D/g, '').slice(0, 14)}` : '';
  const ids = dates.map((date) => {
    const e = db.insert('Shop_Events', {
      ...values, date, number: nextNumber(db.all('Shop_Events'), 'SE'), status: input.publish ? 'published' : 'draft', photo_id: '', task_ids: [], series_id: series,
      cancel_reason: '', entered_by: ctx.user.id,
    });
    db.update('Shop_Events', e, { task_ids: makeTasks(ctx, e, tasks) });
    return e.id;
  });
  return saved(ids[0], { ids });
}

function setStatus(ctx, { id, status, reason }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const allowed = { published: ['draft'], draft: ['published'], done: ['published'], cancelled: ['draft', 'published'] }[status];
  if (!allowed.includes(e.status)) throw new AppError('CONFLICT', { by: '' });
  if (status === 'cancelled' && !reason) throw fieldError({ reason: { code: 'val.required', params: {} } });
  if (reason) db.setReason(reason);
  db.update('Shop_Events', e, { status, cancel_reason: reason || '' });
  if (status === 'cancelled') cancelBookings(ctx, e, reason);
  return saved(e.id);
}

function setPhoto(ctx, input) {
  const { db } = ctx;
  const e = db.get('Shop_Events', input.id);
  if (!e) throw new AppError('NOT_FOUND');
  const file = storeFile(ctx, input, 'events', [e.id]);
  db.update('Shop_Events', e, { photo_id: file.id });
  return saved(e.id, { file_id: file.id });
}

// ---- Registrations ------------------------------------------------------------------

// A short random reference for the customer (no 0/O or 1/I to mix up).
function refCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const hex = uuid().replace(/-/g, '');
  return Array.from({ length: 8 }, (_, i) => letters[parseInt(hex.slice(i * 4, i * 4 + 2), 16) % letters.length]).join('');
}

// The confirmation email is the ticket itself (event-ticket-mail.js). Not
// sent without an address; a refused email doesn't undo anything.
function confirmationEmail(db, r) {
  if (!r.email) return;
  const mail = ticketMail(db, r);
  try {
    sendMail(r.email, mail.subject, mail.body, [], { html: mail.html, images: mail.images });
    db.update('Event_Registrations', db.get('Event_Registrations', r.id), { emailed_at: db.nowIso });
  } catch {
    // Not sent (no quota left, a bad address): the registration stands.
  }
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

// Telling the customer their booking is cancelled: by them or by Biblion,
// and what comes back. Not sent without an address.
function cancelEmail(db, r, { refund, eventCancelled = false }) {
  if (!r.email) return;
  const e = db.get('Shop_Events', r.event_id);
  const lang = r.lang || 'en';
  const lines = [
    text(lang, eventCancelled ? 'mail.event_cancelled' : 'mail.booking_cancelled', { title: e.title, date: dayYearText(lang, e.date), code: r.code }),
    refund ? text(lang, 'mail.refund_coming', { amount: moneyText(lang, refund), way: text(lang, WAY_WORD[r.method] || 'sev.method.shop') }) : text(lang, 'tkt.no_refund'),
    '',
    [setting(db, 'shop.name'), setting(db, 'shop.address'), setting(db, 'shop.phone')].filter(Boolean).join(' · '),
  ];
  try {
    sendMail(r.email, text(lang, 'mail.cancel_subject', { title: e.title }), `${lines.join('\n')}\n`);
  } catch {
    // Not sent: the cancellation stands.
  }
}

// Checks and saves a registration (public or at the shop).
function register(ctx, e, input, source) {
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
  // Online only bKash or bank; at the counter cash too, but only with the
  // money taken there and then (no place is held unpaid; owner's rule).
  if (!free && !(source === 'public' ? waysFor(db, e) : ['bkash', 'bank', 'shop']).includes(method)) fields.method = { code: 'val.required', params: {} };
  if (!free && method === 'shop' && !input.account_id) fields.account_id = { code: 'val.required', params: {} };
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
  });
  if (free) confirmationEmail(db, row);
  if (row.status === 'pending') db.update('Event_Registrations', row, { task_id: paymentTask(db, e, row) });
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

// Money in for a registration: other income into the account.
function markPaid(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r) throw new AppError('NOT_FOUND');
  if (!['pending', 'pay_at_shop', 'expired'].includes(r.status)) throw new AppError('CONFLICT', { by: '' });
  const e = db.get('Shop_Events', r.event_id);
  // No income for an event that is off.
  if (e.status === 'cancelled') throw new AppError('CONFLICT', { by: '' });
  // Its hold ran out: paid now only if its places are still free.
  if (!holds(db, r) && e.capacity && seatsTaken(db, e.id) + r.seats > e.capacity) {
    throw fieldError({ seats: { code: 'val.seats_left', params: { left: Math.max(0, e.capacity - seatsTaken(db, e.id)) } } });
  }
  const entry = record(ctx, {
    ...plain, kind: 'income', date: today(db), amount: r.amount, account_id: accountId, note: `Event ${e.number}: ${e.title} · ${r.name}`, ref: r.txn_id || r.number,
  }, {}, { checkDuplicates: false }).record_id;
  db.update('Event_Registrations', r, { status: 'paid', entry_id: entry, verified_by: ctx.user.id, verified_at: db.nowIso });
  closeSystemTask(db, r.task_id, { done: true, by: ctx.user.id });
  confirmationEmail(db, db.get('Event_Registrations', r.id));
  return saved(r.id, { entry_id: entry });
}

// Cancelled; money already in is paid back as an expense (Customer refunds).
function cancelRegistration(ctx, { id, reason, refund, account_id: accountId }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r || !ACTIVE.has(r.status)) throw new AppError('NOT_FOUND');
  // Tickets aren't refundable (owner's rule), but a manager may pay back,
  // with the reason: never more than was paid.
  const paid = r.status === 'paid' ? r.amount : 0;
  if (refund > paid) throw fieldError({ refund: { code: 'val.refund_max', params: { max: paid } } });
  if (refund > 0) {
    const category = db.all('Expense_Categories').find((c) => c.status === 'active' && c.name === 'Customer refunds');
    if (!category) throw fieldError({ refund: { code: 'val.no_refund_category', params: {} } });
    if (!accountId) throw fieldError({ account_id: { code: 'val.required', params: {} } });
    record(ctx, {
      ...plain, kind: 'expense', date: today(db), amount: refund, account_id: accountId, category_id: category.id, note: `Refund: ${r.name}`, ref: r.number,
      category_needs_shareholder: Boolean(category.needs_shareholder),
    }, {}, { checkDuplicates: false });
  }
  db.setReason(reason);
  db.update('Event_Registrations', r, { status: 'cancelled', cancel_reason: reason });
  closeSystemTask(db, r.task_id, { done: false, reason });
  cancelEmail(db, db.get('Event_Registrations', r.id), { refund: refund || 0 });
  return saved(r.id);
}

// An event Biblion cancels: every standing booking is cancelled and its
// customer told; money paid (or sent and not yet checked) is owed back in
// full, a task for the managers until it is sent.
function cancelBookings(ctx, e, reason) {
  const { db } = ctx;
  // Standing bookings, and ones whose hold ran out with a payment sent
  // and never checked: that money is owed back too (rulebook 13.2).
  const sent = (x) => (x.status === 'pending' || x.status === 'expired') && x.txn_id;
  for (const r of db.all('Event_Registrations').filter((x) => x.event_id === e.id && (holds(db, x) || sent(x)))) {
    closeSystemTask(db, r.task_id, { done: false, reason });
    const owed = (r.status === 'paid' || r.status === 'pending' || r.status === 'expired') && r.amount > 0;
    const task = owed ? systemTask(db, {
      title: text('en', 'tkt.refund_task', { name: r.name, amount: r.amount, method: text('en', WAY_WORD[r.method]), title: e.title }),
      details: text('en', 'tkt.refund_details', { phone: r.phone, payer: r.payer || r.phone, txn: r.txn_id || '—', code: r.code }),
      role: 'manager', due_date: today(db), priority: 'high',
    }) : '';
    db.update('Event_Registrations', r, { status: owed ? 'refund_due' : 'cancelled', cancel_reason: reason, task_id: task || r.task_id });
    cancelEmail(db, db.get('Event_Registrations', r.id), { refund: owed ? r.amount : 0, eventCancelled: true });
  }
}

// The refund owed after an event was cancelled, paid back from an account
// (an expense under Customer refunds): the whole amount.
function sendRefund(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const r = db.get('Event_Registrations', id);
  if (!r || r.status !== 'refund_due') throw new AppError('NOT_FOUND');
  const category = db.all('Expense_Categories').find((c) => c.status === 'active' && c.name === 'Customer refunds');
  if (!category) throw fieldError({ account_id: { code: 'val.no_refund_category', params: {} } });
  record(ctx, {
    ...plain, kind: 'expense', date: today(db), amount: r.amount, account_id: accountId, category_id: category.id, note: `Refund: ${r.name}`, ref: r.number,
    category_needs_shareholder: Boolean(category.needs_shareholder),
  }, {}, { checkDuplicates: false });
  db.update('Event_Registrations', r, { status: 'cancelled' });
  closeSystemTask(db, r.task_id, { done: true, by: ctx.user.id });
  return saved(r.id);
}

// Registrations waiting for a manager: online payments to verify.
export function registrationsToVerify(ctx) {
  return ctx.can('events.manage') ? ctx.db.all('Event_Registrations').filter((r) => r.status === 'pending') : [];
}

// One event's registrations for print and Excel.
export function eventListDoc(db, e) {
  const col = (id, type = 'text') => ({ label: { t: id, p: {} }, type });
  const STATUS = { pending: 'sev.reg.pending', pay_at_shop: 'sev.reg.pay_at_shop', paid: 'sev.reg.paid', free: 'sev.reg.free', cancelled: 'sev.reg.cancelled', expired: 'sev.reg.expired', refund_due: 'sev.reg.refund_due' };
  const WAY = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop', free: 'sev.free' };
  const regs = db.all('Event_Registrations').filter((r) => r.event_id === e.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  // As the event's page counts them: places that hold (not lapsed ones).
  const live = regs.filter((r) => holds(db, r));
  return {
    title: { t: 'sev.list_title', p: { title: e.title } },
    sub: [{ d: e.date }, { s: `${e.start}–${e.end}${e.venue ? ` · ${e.venue}` : ''}` }],
    blocks: [{
      kind: 'table',
      columns: [col('req.col.sl', 'count'), col('users.name'), col('cust.mobile'), col('cust.email'), col('sev.seats', 'count'), col('sev.how_pay'), col('sev.txn'), col('money.field.amount', 'money'), col('money.field.state')],
      rows: regs.map((r, i) => [{ n: i + 1 }, { s: r.name }, { s: r.phone }, { s: r.email }, { n: r.seats }, { t: WAY[r.method], p: {} }, { s: r.txn_id }, r.amount, { t: STATUS[r.status], p: {} }]),
      total: [{ t: 'rep.col.total', p: {} }, '', '', '', { n: live.reduce((s, r) => s + r.seats, 0) }, '', '', live.filter((r) => r.status === 'paid').reduce((s, r) => s + r.amount, 0), ''],
    }],
  };
}

// ---- Participants ---------------------------------------------------------------------

// Everyone who registered, once each: events, last one, and whether a
// member or a loyalty customer.
function participants(ctx, query) {
  const { db } = ctx;
  const on = today(db);
  const events = new Map(db.all('Shop_Events').map((e) => [e.id, e]));
  const members = new Set(db.all('Member_Cards').filter((c) => c.status === 'active' && c.expires_on >= on).map((c) => c.customer_id));
  const loyal = new Set(db.all('Free_Drinks').filter((f) => f.status === 'active').map((f) => f.customer_id));
  const by = new Map();
  for (const r of db.all('Event_Registrations').filter((x) => x.status !== 'cancelled')) {
    const p = by.get(r.customer_id) || { customer_id: r.customer_id, name: r.name, phone: r.phone, email: r.email, events: 0, last: '', last_title: '' };
    p.events++;
    const e = events.get(r.event_id);
    if (e && e.date > p.last) Object.assign(p, { last: e.date, last_title: e.title });
    by.set(r.customer_id, p);
  }
  let rows = [...by.values()].map((p) => ({ ...p, member: members.has(p.customer_id), loyalty: loyal.has(p.customer_id) }));
  if (query.group === 'members') rows = rows.filter((p) => p.member);
  if (query.group === 'loyalty') rows = rows.filter((p) => p.loyalty);
  return page(rows, query, (p) => `${p.name} ${p.phone} ${p.email}`, (p) => p.last, false);
}

// ---- The public pages (no sign-in) ----------------------------------------------------

const listed = (db) => db.all('Shop_Events').filter((e) => e.status === 'published' && e.listed && e.date >= today(db));

// What a customer sees of the places: "sold out", or how many are left
// once only a few are (more than that stays private).
const publicPlaces = (left) => ({ sold_out: left === 0, left: left !== null && left <= SHOW_LEFT_FROM ? left : null });

function publicView(db, e) {
  const type = db.get('Event_Types', e.type_id);
  const taken = seatsTaken(db, e.id);
  return {
    id: e.id, title: e.title, type: type ? type.name : '', description: e.description, date: e.date, start: e.start, end: e.end, venue: e.venue,
    price: e.price, ...publicPlaces(e.capacity ? Math.max(0, e.capacity - taken) : null), photo: Boolean(e.photo_id), colour: e.colour || '',
  };
}

// The ways to pay an event online: those set up, narrowed to the event's own
// choice when it has one.
function waysFor(db, e) {
  const pay = payment(db);
  const set = [pay.bkash && 'bkash', pay.bank && 'bank'].filter(Boolean);
  const own = e.pay_methods || [];
  return e.price ? set.filter((m) => !own.length || own.includes(m)) : [];
}

// How to pay, as set in Setup (only what is filled in is offered), with
// the steps written there (a line each), if any.
function payment(db) {
  const bkash = setting(db, 'events.bkash_number');
  const bank = setting(db, 'events.bank_account_no');
  return {
    bkash: bkash ? { number: bkash } : null,
    bank: bank ? {
      bank: setting(db, 'events.bank_name'), name: setting(db, 'events.bank_account_name'), number: bank, branch: setting(db, 'events.bank_branch'), routing: setting(db, 'events.bank_routing'),
    } : null,
    max_seats: setting(db, 'events.max_seats'),
    steps: {
      bkash: { en: setting(db, 'events.bkash_steps'), bn: setting(db, 'events.bkash_steps_bn') },
      bank: { en: setting(db, 'events.bank_steps'), bn: setting(db, 'events.bank_steps_bn') },
    },
  };
}

// The shop's public contact details, for the pages' foot.
const shopContact = (db) => ({ name: setting(db, 'shop.name'), address: setting(db, 'shop.address'), phone: setting(db, 'shop.phone'), email: setting(db, 'shop.email'), colour: setting(db, 'shop.colour'), tagline: setting(db, 'shop.tagline'),
  about: { en: setting(db, 'shop.about'), bn: setting(db, 'shop.about_bn') }, hours: { en: setting(db, 'shop.hours'), bn: setting(db, 'shop.hours_bn') } });

function publicEvents(ctx) {
  const { db } = ctx;
  if (!setting(db, 'events.public')) return { open: false, items: [] };
  return { open: true, shop: shopContact(db), intro: { en: setting(db, 'events.intro'), bn: setting(db, 'events.intro_bn') }, items: listed(db).sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1)).map((e) => publicView(db, e)) };
}

// One event's page. An event that isn't shown still gets the shop's foot,
// and one Biblion cancelled after listing it says so; a draft, an unlisted
// or an unknown event says nothing about itself.
function publicEvent(ctx, { id }) {
  const { db } = ctx;
  if (!setting(db, 'events.public')) throw new AppError('NOT_FOUND');
  const e = listed(db).find((x) => x.id === id);
  if (!e) {
    const gone = db.get('Shop_Events', id);
    return { event: null, cancelled: Boolean(gone && gone.status === 'cancelled' && gone.listed), shop: shopContact(db) };
  }
  return { event: { ...publicView(db, e), ways: waysFor(db, e) }, pay: payment(db), shop: shopContact(db) };
}

function publicPhoto(ctx, { id }) {
  const { db } = ctx;
  const e = setting(db, 'events.public') ? listed(db).find((x) => x.id === id) : null;
  const f = e && e.photo_id ? db.get('Files', e.photo_id) : null;
  if (!f) throw new AppError('NOT_FOUND');
  return { mime: f.mime, data: bytesToBase64(fileBytes(f.drive_id)) };
}

function publicRegister(ctx, input) {
  const { db } = ctx;
  db.setActor({ id: 'PUBLIC', display_name: 'Event page' });
  // A form filled by a robot fills the hidden field too.
  if (input.website) throw new AppError('BAD_REQUEST');
  const hourAgo = new Date(db.now.getTime() - 3600000).toISOString();
  if (db.all('Event_Registrations').filter((r) => r.source === 'public' && r.created_at > hourAgo).length >= PUBLIC_PER_HOUR) throw new AppError('BUSY');
  const e = setting(db, 'events.public') ? listed(db).find((x) => x.id === input.event_id) : null;
  if (!e) throw fieldError({ event_id: { code: 'val.event_closed', params: {} } });
  let row;
  try {
    row = register({ ...ctx, user: { id: 'PUBLIC' } }, e, input, 'public');
  } catch (err) {
    // Too many places asked for: the number left is told only when few are.
    const seats = err.fields && err.fields.seats;
    if (seats && seats.code === 'val.seats_left' && seats.params.left > SHOW_LEFT_FROM) seats.params.left = null;
    throw err;
  }
  return saved(row.id, { code: row.code, status: row.status, amount: row.amount });
}

export const SHOP_EVENT_HANDLERS = {
  'event_types.list': types,
  'event_types.save': saveType,
  'shop_events.list': list,
  'shop_events.get': get,
  'shop_events.save': save,
  'shop_events.status': setStatus,
  'shop_events.photo': setPhoto,
  'registrations.add': addRegistration,
  'registrations.paid': markPaid,
  'registrations.cancel': cancelRegistration,
  'registrations.refund': sendRefund,
  'participants.list': participants,
  'public.events': publicEvents,
  'public.event': publicEvent,
  'public.photo': publicPhoto,
  'public.register': publicRegister,
};
