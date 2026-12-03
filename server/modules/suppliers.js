// Vendors and publishers: their terms, what the shop owes each, statements,
// and the "Covers sales up to" suggestion for a publisher payment.
//
// What a publisher is owed:
//   paid on delivery:  the cost of copies delivered, less copies returned
//   paid as they sell: the cost of copies sold
// plus the opening due, plus refunds and advances written off, less payments.
// A copy's cost is the average cost of its deliveries and opening stock;
// before any, its printed price less the publisher's commission. Opening
// stock adds nothing to what a publisher is owed: that is the opening due.

import { page } from '../kernel/paging.js';
import { AppError } from '../../shared/contract/errors.js';
import { openingFigure } from './opening.js';
import { dueDate, scheduleOf } from '../../shared/money/terms.js';
import { allocate } from '../../shared/money/bills.js';
import { saved } from '../../shared/contract/reply.js';
import { payableEffect } from '../../shared/money/kinds.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays } from '../../shared/hr/plan.js';
import { setting } from '../kernel/settings.js';
import { ledger, stockTotals } from '../kernel/ledger.js';
import { keyed } from '../../shared/books/stock.js';

// Money, in whole Taka (owner's choice).
const round = (n) => Math.round(n);
// Quantities, rates for one unit and percentages keep two decimals.
const dec2 = (n) => Math.round(n * 100) / 100;
const fieldError = (field, code) => new AppError('VALIDATION', {}, { [field]: { code, params: {} } });

export function supplierCostRule(publisher) {
  return (printed) => dec2(printed * (1 - (publisher ? publisher.commission || 0 : 0) / 100));
}

// The cost of books in a list of stock movements (rulebook 6.11): copies
// sold, damaged, lost or counted fewer, less copies customers brought back
// and copies found or counted more. Copies received, opening stock and
// returns to the publisher are not a cost.
const NOT_COST = ['receive', 'opening', 'returned'];
export const bookCostOf = (moves, costs) => moves.filter((m) => !NOT_COST.includes(m.kind)).reduce((t, m) => t + -m.qty * (costs.get(m.book_id) || 0), 0);

// Average cost per book, from active deliveries and opening stock.
export function bookCosts(db) {
  const sums = stockTotals(db);
  const suppliers = new Map(db.all('Suppliers').map((s) => [s.id, s]));
  const costs = new Map();
  for (const b of db.all('Books')) {
    const qty = sums[`cq|${b.id}`];
    costs.set(b.id, qty ? dec2((sums[`cc|${b.id}`] || 0) / 100 / qty) : supplierCostRule(suppliers.get(b.publisher_id))(b.printed_price));
  }
  return costs;
}

// What each book movement adds to its publisher's due, with its date.
function bookDueLines(db) {
  const costs = bookCosts(db);
  const books = new Map(db.all('Books').map((b) => [b.id, b]));
  const suppliers = new Map(db.all('Suppliers').map((s) => [s.id, s]));
  const lines = [];
  for (const m of db.all('Stock_Movements')) {
    if (m.status !== 'active') continue;
    const book = books.get(m.book_id);
    const publisher = book && suppliers.get(book.publisher_id);
    if (!publisher) continue;
    const onDelivery = publisher.pays_on === 'delivery';
    let amount = 0;
    if (onDelivery && m.kind === 'receive') amount = m.qty * m.unit_cost;
    else if (onDelivery && m.kind === 'returned') amount = m.qty * (m.unit_cost || costs.get(m.book_id));
    // A copy a customer brought back is no longer sold: its due comes off.
    else if (!onDelivery && (m.kind === 'sale' || m.kind === 'customer_return')) amount = -m.qty * costs.get(m.book_id);
    if (amount) lines.push({ supplier_id: publisher.id, date: m.date, amount: round(amount), kind: m.kind, book: book.title, book_id: book.id, qty: Math.abs(m.qty), id: m.id });
  }
  return lines;
}

// What the shop owes each supplier (positive: the shop owes).
export function supplierBalances(db) {
  const money = ledger(db);
  const owed = new Map(db.all('Suppliers').map((s) => [s.id, (s.opening_due || 0) + (money[`s|${s.id}`] || 0)]));
  // Books, as bookDueLines adds them up line by line, from the running
  // totals: each line is whole Taka, so lines of the same copies are
  // counted and valued together.
  const stock = stockTotals(db);
  const costs = bookCosts(db);
  const byCopies = (kind, bookId, cost, sign) => keyed(stock, `${kind}|${bookId}`).reduce((t, [qty, lines]) => t + lines * round(sign * Number(qty) * cost), 0);
  for (const book of db.all('Books')) {
    if (!owed.has(book.publisher_id)) continue;
    const cost = costs.get(book.id);
    const due = db.get('Suppliers', book.publisher_id).pays_on === 'delivery'
      ? (stock[`dr|${book.id}`] || 0) + (stock[`dt|${book.id}`] || 0) + byCopies('dq', book.id, cost, 1)
      : byCopies('ds', book.id, cost, -1);
    owed.set(book.publisher_id, owed.get(book.publisher_id) + due);
  }
  for (const [id, v] of owed) owed.set(id, round(v));
  return owed;
}

const TERMS = ['schedule', 'pay_every', 'pay_days', 'pay_months', 'pay_day_from', 'pay_day_to', 'credit_limit'];

function pick(s, owed) {
  return {
    id: s.id, version: s.version, kind: s.kind, name: s.name, phone: s.phone, commission: s.commission || 0,
    sell_discount: s.sell_discount || 0, pays_on: s.pays_on || 'sale', area: s.area || 'shared', opening_due: s.opening_due || 0, status: s.status, owed: owed.get(s.id) || 0,
    contact: s.contact || '', email: s.email || '', address: s.address || '', supplies: s.supplies || '', category_id: s.category_id || '', discount: s.discount || 0,
    terms: s.terms || '', credit_limit: s.credit_limit || 0, opening_since: s.opening_since || '', delivery_service: Boolean(s.delivery_service),
    schedule: scheduleOf(s), pay_every: s.pay_every || 0, pay_days: s.pay_days || 0, pay_months: s.pay_months || [], pay_day_from: s.pay_day_from || 0, pay_day_to: s.pay_day_to || 0,
  };
}

// What the list's search looks through (Search everything uses it too).
export const supplierText = (s) => `${s.name} ${s.contact || ''} ${s.phone || ''} ${s.email || ''} ${s.supplies || ''}`;
// The vendors and publishers the list shows.
export const supplierListed = (s) => s.status !== 'deleted';

// Every vendor and publisher A–Z with what is owed; with a kind, that kind
// a page at a time, searched (rulebook 20.4).
function list(ctx, query = {}) {
  const owed = supplierBalances(ctx.db);
  const rows = ctx.db.all('Suppliers').filter((s) => supplierListed(s) && (!query.kind || s.kind === query.kind));
  const paged = query.kind ? page(rows, query, supplierText, (s) => s.name.toLowerCase(), true) : null;
  return {
    ...(paged || {}),
    items: (paged ? paged.items : rows.sort((a, b) => a.name.localeCompare(b.name))).map((s) => pick(s, owed)), can_delete: ctx.level === 3,
    categories: ctx.db.all('Expense_Categories').filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name })),
  };
}

function save(ctx, input) {
  const { db } = ctx;
  const rows = db.all('Suppliers');
  if (rows.some((r) => r.id !== input.id && r.kind === input.kind && r.name.toLowerCase() === input.name.toLowerCase())) throw fieldError('name', 'val.taken');
  // Payment terms: "every N months" alone (as before schedules) still means
  // that; within N days of a bill is for vendors.
  const asked = input.schedule || (input.pay_every ? 'every_months' : '');
  const schedule = asked === 'within' && input.kind !== 'vendor' ? '' : asked;
  const fields = {
    kind: input.kind, name: input.name, phone: input.phone || '', status: input.status,
    commission: input.kind === 'publisher' ? input.commission || 0 : 0,
    sell_discount: input.kind === 'publisher' ? input.sell_discount || 0 : 0,
    pays_on: input.kind === 'publisher' ? input.pays_on || 'sale' : '',
    area: input.kind === 'vendor' ? input.area || 'shared' : '',
    opening_due: input.opening_due || 0,
    contact: input.contact || '', email: input.email || '', address: input.address || '', terms: input.terms || '',
    opening_since: input.opening_since || '',
    supplies: input.kind === 'vendor' ? input.supplies || '' : '', delivery_service: input.kind === 'vendor' && Boolean(input.delivery_service), category_id: input.kind === 'vendor' ? input.category_id || '' : '', discount: input.kind === 'vendor' ? input.discount || 0 : 0,
    schedule,
    pay_every: schedule === 'every_months' ? input.pay_every || 0 : 0,
    pay_days: schedule === 'every_days' || schedule === 'within' ? input.pay_days || 0 : 0,
    pay_months: schedule === 'fixed' ? (input.pay_months || []).map((x) => x.month) : [],
    pay_day_from: schedule === 'fixed' ? input.pay_day_from || 1 : 0,
    pay_day_to: schedule === 'fixed' ? input.pay_day_to || input.pay_day_from || 1 : 0,
    credit_limit: input.credit_limit || 0,
  };
  if (fields.category_id && !db.get('Expense_Categories', fields.category_id)) throw fieldError('category_id', 'val.not_found');
  const needs = { every_months: 'pay_every', every_days: 'pay_days', within: 'pay_days', fixed: 'pay_months' }[fields.schedule];
  if (needs && !(Array.isArray(fields[needs]) ? fields[needs].length : fields[needs])) throw fieldError(needs, 'val.required');
  const current = input.id ? db.get('Suppliers', input.id) : null;
  // Payment terms and the credit limit are for someone who may set up accounts.
  const termsOf = (x) => JSON.stringify(TERMS.map((k) => x[k] || (k === 'pay_months' ? [] : 0)));
  if (termsOf(fields) !== termsOf(current ? pick(current, new Map()) : {}) && !ctx.can('acc.setup')) throw fieldError('schedule', 'val.terms_need_setup');
  if (fields.opening_due !== ((current && current.opening_due) || 0) || (current && (fields.opening_since || '') !== (current.opening_since || ''))) openingFigure(ctx, 'opening_due', !current);
  let row;
  if (!input.id) {
    row = db.insert('Suppliers', fields);
  } else {
    const current = db.get('Suppliers', input.id);
    if (!current) throw new AppError('NOT_FOUND');
    if (!input.version) throw fieldError('version', 'val.required');
    if (current.kind !== input.kind) throw fieldError('kind', 'val.not_self');
    row = db.update('Suppliers', current, fields, input.version);
  }
  return saved(row.id, pick(row, supplierBalances(db)));
}

// Every line that changed what is owed a supplier, oldest first: money
// entries (kind, amount owed added or taken off) and, for a publisher, book
// movements (kind book_receive, book_returned, book_sale or
// book_customer_return).
export function supplierLines(db, id) {
  const lines = [];
  for (const e of db.all('Transactions')) {
    if (e.status === 'active' && e.party_id === id && payableEffect(e)) {
      lines.push({
        date: e.date, kind: e.kind, amount: payableEffect(e), ref: e.ref, note: e.note || '', account_id: e.account_id,
        covers_up_to: e.covers_up_to, id: e.id, created_at: e.created_at,
      });
    }
  }
  for (const l of bookDueLines(db)) {
    if (l.supplier_id === id) lines.push({ date: l.date, kind: `book_${l.kind}`, amount: l.amount, book: l.book, book_id: l.book_id, qty: l.qty, id: l.id, created_at: '' });
  }
  return lines.sort((a, b) => (a.date === b.date ? (a.created_at < b.created_at ? -1 : 1) : a.date < b.date ? -1 : 1));
}

// A publisher on a date: what is owed, the day the count runs from (the
// last payment, else the first book received or opening stock; from the day
// something became owed again after nothing was), the day payment is due by
// (by its terms, shared/money/terms.js), and whether it is overdue
// (something owed after that day). No schedule: no due date.
export function publisherDue(db, publisher, date) {
  const lines = supplierLines(db, publisher.id).filter((l) => l.date <= date);
  const bookIds = new Set(db.all('Books').filter((b) => b.publisher_id === publisher.id).map((b) => b.id));
  const firstBook = db.all('Stock_Movements').filter((m) => m.status === 'active' && bookIds.has(m.book_id) && (m.kind === 'receive' || m.kind === 'opening') && m.date <= date)
    .map((m) => m.date).sort()[0] || '';
  let owed = publisher.opening_due || 0;
  let from = firstBook;
  let lastPaid = '';
  for (const l of lines) {
    const before = owed;
    owed = round(owed + l.amount);
    if (l.kind === 'publisher_payment') {
      from = l.date;
      lastPaid = l.date;
    } else if (before <= 0 && owed > 0 && l.date > from) {
      from = l.date;
    }
  }
  const dueBy = dueDate(publisher, from);
  return { owed, last_paid: lastPaid, counted_from: from, due_by: dueBy, overdue: Boolean(dueBy) && owed > 0 && date > dueBy };
}

// Publishers with something owed that falls due by `until` (overdue ones
// too): [{id, name, owed, due_by}].
export function publishersDueBy(db, today, until) {
  return publishersOwed(db, today).filter((d) => d.due_by && d.due_by <= until);
}

// Every publisher with something owed: [{id, name, status, owed, due_by, overdue, …}].
export function publishersOwed(db, today) {
  return db.all('Suppliers').filter((s) => s.kind === 'publisher' && s.status !== 'deleted').map((s) => ({ id: s.id, name: s.name, status: s.status, ...publisherDue(db, s, today) }))
    .filter((d) => d.owed > 0);
}

// Vendors' bills not fully paid that fall due by `until`: [{id, name, owed, due_by}], a line a vendor.
export function vendorsDueBy(db, today, until) {
  return vendorsOwed(db, today).map((v) => {
    const due = v.bills.filter((b) => b.due_by && b.due_by <= until);
    return due.length ? { id: v.id, name: v.name, owed: round(due.reduce((t, b) => t + b.left, 0)), due_by: due.map((b) => b.due_by).sort()[0] } : null;
  }).filter(Boolean);
}

// Every vendor with a bill not fully paid, with those bills: [{id, name, bills}].
export function vendorsOwed(db, today) {
  return db.all('Suppliers').filter((s) => s.kind === 'vendor' && s.status === 'active')
    .map((s) => ({ id: s.id, name: s.name, bills: vendorBills(db, s, today).filter((b) => b.left > 0) })).filter((v) => v.bills.length);
}

// For Home: publishers and vendors whose payment is overdue today, for
// shareholders, whoever can pay publishers, and managers (owner decision).
export function publishersOverdue(ctx) {
  const { db } = ctx;
  if (!ctx.can('acc.publisher.pay') && ctx.level < 2) return [];
  const today = dhakaDate(db.now.getTime());
  return db.all('Suppliers').filter((s) => s.kind === 'publisher' && s.status === 'active' && scheduleOf(s))
    .map((s) => ({ name: s.name, ...publisherDue(db, s, today) })).filter((x) => x.overdue)
    .map((x) => ({ kind: 'publisher', name: x.name, since: addDays(x.due_by, 1), owed: x.owed }))
    .concat(vendorsOverdue(db, today));
}

// A vendor's bills on a date (shared/money/bills.js): the opening amount
// (from the day it was owed since) and each purchase on credit, paid by
// payments and credit notes, by name else oldest first.
export function vendorBills(db, vendor, date) {
  const entries = db.all('Transactions').filter((e) => e.status === 'active' && e.party_id === vendor.id && e.date <= date)
    .sort((a, b) => (a.date === b.date ? (a.created_at < b.created_at ? -1 : 1) : a.date < b.date ? -1 : 1));
  const opening = vendor.opening_due ? [{ id: '', date: vendor.opening_since || setting(db, 'accounting.start_date') || date, amount: vendor.opening_due, ref: '' }] : [];
  const bills = [...opening, ...entries.filter((e) => e.kind === 'vendor_purchase_credit').map((e) => ({ id: e.id, date: e.date, amount: e.amount, ref: e.ref }))];
  const payments = entries.filter((e) => e.kind === 'vendor_payment' || e.kind === 'vendor_credit_note').map((e) => ({ amount: e.amount, ref: e.ref }));
  return allocate(vendor, bills, payments, date);
}

// For Home: vendors with bills overdue today (since the earliest).
function vendorsOverdue(db, today) {
  return db.all('Suppliers').filter((s) => s.kind === 'vendor' && s.status === 'active' && scheduleOf(s)).map((s) => {
    const late = vendorBills(db, s, today).filter((b) => b.overdue);
    return late.length ? { kind: 'vendor', name: s.name, since: addDays(late.map((b) => b.due_by).sort()[0], 1), owed: round(late.reduce((t, b) => t + b.left, 0)) } : null;
  }).filter(Boolean);
}

// For Home: suppliers owed more than their credit limit, for those who pay
// suppliers and managers.
export function overCreditLimit(ctx) {
  if (!ctx.can('acc.vendor.pay') && !ctx.can('acc.publisher.pay') && ctx.level < 2) return [];
  const owed = supplierBalances(ctx.db);
  return ctx.db.all('Suppliers').filter((s) => s.status === 'active' && s.credit_limit && (owed.get(s.id) || 0) > s.credit_limit)
    .map((s) => ({ name: s.name, owed: owed.get(s.id), limit: s.credit_limit }));
}

// Every line that changed what is owed, oldest first, with a running total.
function statement(ctx, { id }) {
  const { db } = ctx;
  const supplier = db.get('Suppliers', id);
  if (!supplier) throw new AppError('NOT_FOUND');
  const lines = supplierLines(db, id);
  let running = supplier.opening_due || 0;
  for (const l of lines) {
    running = round(running + l.amount);
    l.owed = running;
  }
  const bills = supplier.kind === 'vendor' ? vendorBills(db, supplier, dhakaDate(db.now.getTime())) : [];
  return { supplier: pick(supplier, supplierBalances(db)), opening_due: supplier.opening_due || 0, lines, bills };
}

// For a publisher paid as copies sell: what is owed now, the latest date a
// payment has settled, and the latest date this payment would settle.
function suggest(ctx, { id, amount }) {
  const { db } = ctx;
  const supplier = db.get('Suppliers', id);
  if (!supplier || supplier.kind !== 'publisher') throw new AppError('NOT_FOUND');
  const owed = supplierBalances(db).get(id) || 0;
  const settled = db.all('Transactions').filter((e) => e.status === 'active' && e.party_id === id && e.covers_up_to)
    .map((e) => e.covers_up_to).sort().pop() || '';
  if (supplier.pays_on === 'delivery') return { owed, settled_to: settled, suggest: '' };
  // Money that went to this publisher so far, less refunds and write-offs and
  // the opening due, plus this payment, set against sales day by day.
  let credit = -(supplier.opening_due || 0) + (amount || 0);
  for (const e of db.all('Transactions')) if (e.status === 'active' && e.party_id === id) credit -= payableEffect(e);
  const byDay = new Map();
  for (const l of bookDueLines(db)) if (l.supplier_id === id) byDay.set(l.date, (byDay.get(l.date) || 0) + l.amount);
  let covered = '';
  let total = 0;
  for (const day of [...byDay.keys()].sort()) {
    total = round(total + byDay.get(day));
    if (total > credit) break;
    covered = day;
  }
  return { owed, settled_to: settled, suggest: covered };
}

// Vendor bills to pay: each vendor the shop owes, most owed first.
function vendorsToPay(ctx) {
  const owed = supplierBalances(ctx.db);
  return {
    items: ctx.db.all('Suppliers').filter((s) => s.kind === 'vendor' && s.status === 'active' && (owed.get(s.id) || 0) > 0)
      .map((s) => ({ id: s.id, name: s.name, owed: owed.get(s.id) })).sort((a, b) => b.owed - a.owed),
  };
}

export const SUPPLIER_HANDLERS = {
  'pay.vendors': vendorsToPay,
  'setup.supplier.save': save,
  'suppliers.list': list,
  'supplier.statement': statement,
  'publisher.suggest': suggest,
};
