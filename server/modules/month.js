// Month closing and shareholders (owner decisions; the same figures as v1).
//
// An accounting month's profit:
//     net sales + other income + interest on loans shareholders took
//   − expenses − vendor costs − the cost of books sold or written off
//   − staff salaries − food allowance − bonuses − owner salaries
//   − interest owed on loans shareholders gave
//   + the drawer's over/short
// A loss is made up from later months' profit before anything is shared;
// what is left is split by the shares in force at the month's start.
// Interest is worked out day by day on each loan's balance, at its yearly
// rate. Closing a month keeps its figures as they were and locks its
// entries; only the latest closed month can be reopened, with a reason.
//
// A shareholder's statement: what the business owes them (owner salary,
// profit shares and interest of closed months, less what was paid or
// withdrawn) against what they owe it (advances and loans taken, with
// interest), and where that leaves them.

import { AppError } from '../../shared/contract/errors.js';
import { openingFigure } from './opening.js';
import { saved } from '../../shared/contract/reply.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { addDays, datesBetween } from '../../shared/hr/plan.js';
import { KINDS, loanEffect } from '../../shared/money/kinds.js';
import { ledger } from '../kernel/ledger.js';
import { owedStatus } from '../../shared/money/owed.js';
import { roleById } from '../../shared/schema/permissions.js';
import { setting, monthStarts } from '../kernel/settings.js';
import { checkReady, checklist, defineChecklist } from '../kernel/steps.js';
import { bookCostOf, bookCosts } from './suppliers.js';
import { monthPay, payrollMonth, recordsStart } from './payroll.js';
import { dataCheck } from './checks.js';
import { planner } from './rota.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
// Money, in whole Taka (owner's choice).
const r2 = (n) => Math.round(n);
// Quantities, rates for one unit and percentages keep two decimals.
const dec2 = (n) => Math.round(n * 100) / 100;
const today = (db) => dhakaDate(db.now.getTime());
const counts = (e) => e.status === 'active';
const startDay = (db) => monthStarts(db);
const period = (db, key) => periodOf(key, startDay(db));
const previous = (db, key) => periodKey(addDays(period(db, key).from, -1), startDay(db));

// ---- Loans and interest --------------------------------------------------------

// A loan's balance (what is owed on it) after each entry, in date order. A
// loan open when records start has what was owed on it then, on the start
// date; no money moves for it (the accounts' opening balances already
// stand after it).
// The entries that may hold loan entries naming no loan: the live ones,
// unless a closed year has some too.
const unlinkedPair = (e) => (e.status === 'active' && KINDS[e.kind].loan && !(e.details && e.details.loan_id) ? [['n', 1]] : []);
function unlinkedIn(db) {
  const old = db.carried('Transactions', 'loan_unlinked', unlinkedPair);
  return old && !old.n ? db.live('Transactions') : db.all('Transactions');
}

const loanOpening = (db, loan) => (loan.opening ? [{ date: setting(db, 'accounting.start_date') || loan.opened, amount: loan.opening }] : []);
const loanSign = (loan, amount) => (loan.direction === 'taken' ? amount : -amount);

// A loan's entries from a date on (its opening figure among them).
function loanEntries(db, loan, from) {
  return [...loanOpening(db, loan), ...db.since('Transactions', from).filter((e) => counts(e) && e.details && e.details.loan_id === loan.id)
    .map((e) => ({ date: e.date, amount: loanSign(loan, loanEffect(e)) }))]
    .filter((e) => e.date >= from).sort((a, b) => (a.date < b.date ? -1 : 1));
}

// What was owed on a loan at the end of a date, from the running totals.
const loanOwed = (db, loan, asOf) => loanOpening(db, loan).filter((e) => e.date <= asOf).reduce((t, e) => t + e.amount, 0) + loanSign(loan, ledger(db, asOf)[`ln|${loan.id}`] || 0);

// Interest on a loan for the days from `from` to `to`: each day's closing
// balance × the yearly rate ÷ 365.
function loanInterest(db, loan, from, to) {
  if (!loan.rate) return 0;
  const entries = loanEntries(db, loan, from);
  let balance = loanOwed(db, loan, addDays(from, -1));
  let interest = 0;
  for (const d of datesBetween(from, to)) {
    for (const e of entries) if (e.date === d) balance += e.amount;
    if (balance > 0) interest += (balance * loan.rate) / 100 / 365;
  }
  return r2(interest);
}

const loanBalance = (db, loan, asOf) => r2(loanOwed(db, loan, asOf));

// Each loan over a period: what was owed before it, lent and repaid in it,
// owed at its end, and its interest.
export function loanRegister(db, from, to) {
  const names = new Map(db.all('Shareholders').map((s) => [s.id, s.name]));
  return db.all('Loans').sort((a, b) => (a.number < b.number ? -1 : 1)).map((l) => {
    const inP = loanEntries(db, l, from).filter((e) => e.date <= to);
    return {
      number: l.number, name: names.get(l.shareholder_id) || '', direction: l.direction, rate: l.rate || 0, opened: l.opened,
      before: loanBalance(db, l, addDays(from, -1)), lent: r2(inP.filter((e) => e.amount > 0).reduce((t, e) => t + e.amount, 0)),
      repaid: r2(-inP.filter((e) => e.amount < 0).reduce((t, e) => t + e.amount, 0)), closing: loanBalance(db, l, to), interest: loanInterest(db, l, from, to),
    };
  });
}

// ---- Shares ---------------------------------------------------------------------

// A shareholder's owner salary for an accounting month: the days from their
// "salary from" date (else the whole month) to the day they left (else the
// month's end), by days.
function ownerSalaryIn(s, per) {
  if (!s.salary || (s.status !== 'active' && !s.left_on)) return 0;
  const from = s.salary_from && s.salary_from > per.from ? s.salary_from : per.from;
  const to = s.left_on && s.left_on < per.to ? s.left_on : per.to;
  if (from > to) return 0;
  return r2((s.salary * datesBetween(from, to).length) / per.days);
}

// The shares over a period, by days: a split in force for 10 of 30 days
// counts for a third (rulebook 8.2). {shareholder_id: percent}.
function sharesOver(db, from, to) {
  const days = datesBetween(from, to);
  const out = {};
  for (const date of days) {
    for (const [id, percent] of Object.entries(sharesOn(db, date))) out[id] = (out[id] || 0) + percent / days.length;
  }
  for (const id of Object.keys(out)) out[id] = Math.round(out[id] * 10000) / 10000;
  return out;
}

// The shares in force on a date: {shareholder_id: percent}.
function sharesOn(db, date) {
  const rows = db.all('Share_History').filter((h) => h.from <= date).sort((a, b) => (a.from < b.from ? -1 : 1));
  const row = rows[rows.length - 1];
  return row ? Object.fromEntries(row.shares.map((s) => [s.shareholder_id, s.percent])) : {};
}

// ---- The month's figures ------------------------------------------------------------

// Staff whose pay is a salary (not shareholders, who have an owner salary).
export function salaried(db) {
  return db.all('Staff').filter((s) => {
    const user = s.user_id ? db.get('Users', s.user_id) : null;
    const role = user ? roleById(user.role_id) : null;
    return !(role && role.key === 'owner');
  });
}

function monthFigures(db, month) {
  const per = period(db, month);
  const inP = (e) => counts(e) && e.date >= per.from && e.date <= per.to;
  const entries = db.since('Transactions', per.from).filter(inP);
  const sum = (kinds, f = (e) => e.amount) => r2(entries.filter((e) => kinds.includes(e.kind)).reduce((t, e) => t + f(e), 0));
  const shifts = entries.filter((e) => e.kind === 'daily_shift');
  const net = r2(shifts.reduce((t, e) => t + e.amount, 0));
  const books = r2(shifts.reduce((t, e) => t + (e.details.books_sales || 0), 0));
  const loans = db.all('Loans');
  const interestFrom = r2(loans.filter((l) => l.direction === 'taken').reduce((t, l) => t + loanInterest(db, l, per.from, per.to), 0));
  const interestOwed = r2(loans.filter((l) => l.direction === 'given').reduce((t, l) => t + loanInterest(db, l, per.from, per.to), 0));
  // Expenses by category, and vendor costs.
  const categories = new Map(db.all('Expense_Categories').map((c) => [c.id, c]));
  const byCategory = new Map();
  for (const e of entries.filter((x) => x.kind === 'expense')) byCategory.set(e.category_id, r2((byCategory.get(e.category_id) || 0) + e.amount));
  const expenses = r2([...byCategory.values()].reduce((t, v) => t + v, 0));
  const vendorCosts = r2(sum(['vendor_purchase_credit', 'vendor_purchase_paid']) - sum(['vendor_credit_note']));
  // Each area's own costs (owner decision): expenses by their category's
  // area, vendor bills by the vendor's area (unmarked: shared).
  const vendorArea = new Map(db.all('Suppliers').map((v) => [v.id, v.area || 'shared']));
  const own = (area) => r2(entries.reduce((t, e) => {
    if (e.kind === 'expense') return t + (((categories.get(e.category_id) || {}).area || 'shared') === area ? e.amount : 0);
    const sign = { vendor_purchase_credit: 1, vendor_purchase_paid: 1, vendor_credit_note: -1 }[e.kind];
    return t + (sign && vendorArea.get(e.party_id) === area ? sign * e.amount : 0);
  }, 0));
  // Books: copies sold and written off, at their cost.
  const costs = bookCosts(db);
  // An advance paid to a publisher and written off is book cost too.
  const bookCost = r2(bookCostOf(db.since('Stock_Movements', per.from).filter((m) => m.status === 'active' && m.date >= per.from && m.date <= per.to), costs) + sum(['publisher_writeoff']));
  const p = planner(db);
  const pay = salaried(db).map((s) => monthPay(db, s, month, p));
  const staffSalaries = r2(pay.reduce((t, x) => t + x.net, 0));
  const food = r2(pay.reduce((t, x) => t + x.food, 0));
  const bonuses = sum(['bonus_paid']);
  const ownerSalaryBy = db.all('Shareholders').map((s) => ({ shareholder_id: s.id, amount: ownerSalaryIn(s, per) })).filter((x) => x.amount);
  const ownerSalaries = r2(ownerSalaryBy.reduce((t, x) => t + x.amount, 0));
  const drawer = r2(shifts.reduce((t, e) => t + (e.details.short_over || 0), 0));
  const otherIncome = sum(['income']);
  const income = r2(net + otherIncome + interestFrom);
  const opex = r2(expenses + vendorCosts + bookCost);
  const profit = r2(income - opex - staffSalaries - food - bonuses - ownerSalaries - interestOwed + drawer);
  // Profit by area: books' and café's own, then what is shared (not split).
  const booksOwn = r2(own('books') + bookCost);
  const cafeOwn = own('cafe');
  const shared = { income: r2(otherIncome + interestFrom + drawer), costs: r2(own('shared') + staffSalaries + food + bonuses + ownerSalaries + interestOwed) };
  // Break-even (for this only, shared costs less shared income are shared
  // by each area's part of the sales; half each with no sales): the sales an
  // area needs to cover its own costs and its share.
  const sharedNet = Math.max(0, shared.costs - shared.income);
  const part = (sales) => (net > 0 ? sales / net : 0.5);
  const areas = {
    books: { sales: books, costs: booksOwn, profit: r2(books - booksOwn), break_even: r2(booksOwn + sharedNet * part(books)) },
    cafe: { sales: r2(net - books), costs: cafeOwn, profit: r2(net - books - cafeOwn), break_even: r2(cafeOwn + sharedNet * part(net - books)) },
    shared,
  };
  return {
    month, period_from: per.from, period_to: per.to,
    net, books, cafe: r2(net - books), other_income: otherIncome, interest_from: interestFrom, income,
    categories: [...byCategory.entries()].map(([id, amount]) => ({ id, name: (categories.get(id) || {}).name || '', area: (categories.get(id) || {}).area || '', amount })),
    expenses, vendor_costs: vendorCosts, book_cost: bookCost, opex,
    staff_salaries: staffSalaries, food, bonuses, owner_salaries: ownerSalaries, owner_salary_by: ownerSalaryBy, interest_owed: interestOwed, drawer, profit, areas,
    loans: loans.map((l) => ({ id: l.id, number: l.number, shareholder_id: l.shareholder_id, direction: l.direction, rate: l.rate, interest: loanInterest(db, l, per.from, per.to) })),
  };
}

// The loss carried into a month: from the latest closed month before it.
function lossBefore(db, month) {
  const closed = db.all('Month_Closings').filter((c) => c.status === 'closed' && c.month < month).sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  return closed ? closed.figures.loss_after : 0;
}

// The month's figures with the share-out: a loss is made up first.
export function withShares(db, month) {
  const f = monthFigures(db, month);
  const before = lossBefore(db, month);
  const shareable = r2(Math.max(0, f.profit - before));
  const lossAfter = r2(Math.max(0, before - f.profit));
  const shares = sharesOver(db, f.period_from, f.period_to);
  const names = new Map(db.all('Shareholders').map((s) => [s.id, s.name]));
  // Each share in whole Taka; the last takes the remainder, so they add up
  // to the profit shared.
  let left = shareable;
  const list = Object.entries(shares);
  return {
    ...f, loss_before: before, shareable, loss_after: lossAfter,
    shares: list.map(([id, percent], i) => {
      const amount = i === list.length - 1 ? left : r2((shareable * percent) / 100);
      left -= amount;
      return { shareholder_id: id, name: names.get(id) || '', percent, amount };
    }),
  };
}

// The month's checklist. The month must have ended, always; which other
// steps are required is a setting (closing.month_steps). Every day closed
// (from the day records start) is seen by the app; the reviews are ticked.
// Ticked by a person: what only they can judge.
const REVIEWS = ['vendors', 'publishers', 'cafe_stock', 'reports'];

// Utility bills: done when each utility billed in the three months before
// has a bill for this month; with none ever billed, ticked by a person.
function utilitiesStep(db, month) {
  const bills = Object.entries(ledger(db)).filter(([key, n]) => key.startsWith('u|') && n > 0).map(([key]) => key.split('|')).map(([, kind, of]) => ({ kind, month: of }));
  const before = new Set(bills.filter((u) => u.month < month && u.month >= monthsBack(month, 3)).map((u) => u.kind));
  if (!before.size) return { id: 'utilities', manual: true };
  const missing = [...before].filter((kind) => !bills.some((u) => u.kind === kind && u.month === month));
  return { id: 'utilities', state: missing.length ? 'todo' : 'done', params: { count: missing.length } };
}

function monthsBack(month, n) {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

defineChecklist('month', {
  perm: 'closing.month',
  required: (db) => new Set(['ended', ...setting(db, 'closing.month_steps')]),
  locked: (db, month) => Boolean(closingOf(db, month)),
  steps(db, month) {
    const per = period(db, month);
    const start = setting(db, 'accounting.start_date') || '';
    const closedDays = new Set(db.since('Day_Closings', per.from).filter((d) => d.status === 'closed').map((d) => d.date));
    const ended = per.to < today(db);
    const open = ended ? datesBetween(per.from, per.to).filter((d) => d >= start && !closedDays.has(d)) : [];
    const unpaid = payrollMonth(db, month).rows.filter((r) => r.to_pay > 0).length;
    const problems = dataCheck(db, per.from, per.to).length;
    return [
      { id: 'ended', state: ended ? 'done' : 'todo', params: { date: per.to } },
      { id: 'days', state: ended && !open.length ? 'done' : 'todo', params: { count: open.length, first: open[0] || '' } },
      // Salaries: nothing left to pay for the month (paid, or noted with a reason to go ahead).
      { id: 'salaries', state: unpaid ? 'todo' : 'done', params: { count: unpaid } },
      utilitiesStep(db, month),
      { id: 'data_check', state: problems ? 'todo' : 'done', params: { count: problems } },
      ...REVIEWS.map((id) => ({ id, manual: true })),
    ];
  },
});

const steps = (db, month) => checklist(db, 'month', month);

function closingOf(db, month) {
  return db.all('Month_Closings').find((c) => c.month === month && c.status === 'closed') || null;
}

// The month that has ended and is not closed yet ('' when none, or it is
// from before the records start).
export function monthToClose(db) {
  const month = previous(db, periodKey(today(db), startDay(db)));
  return closingOf(db, month) || period(db, month).to < recordsStart(db) ? '' : month;
}

function view(ctx, input) {
  const { db } = ctx;
  const month = input.month || previous(db, periodKey(today(db), startDay(db)));
  const closed = closingOf(db, month);
  return {
    month, current: periodKey(today(db), startDay(db)), closed: Boolean(closed),
    closed_at: closed ? closed.closed_at : '', figures: closed ? closed.figures : withShares(db, month), steps: closed ? [] : steps(db, month),
    files: closed ? closed.files || [] : [],
  };
}

// Closing a month; `files` makes the month-end files and sends them
// (server/modules/report-files.js, which registers the action).
// A required step not done needs a reason (kept); the month must have ended.
export function closeMonth(ctx, { month, note, skip_reason: skipReason }, files) {
  const { db } = ctx;
  if (closingOf(db, month)) throw new AppError('CONFLICT', { by: '' });
  const list = steps(db, month);
  if (list[0].state !== 'done') throw new AppError('MONTH_NOT_READY');
  const skipped = checkReady(list, skipReason);
  if (skipped.length) db.setReason(skipReason);
  const shares = sharesOn(db, period(db, month).from);
  if (r2(Object.values(shares).reduce((t, v) => t + v, 0)) !== 100) throw new AppError('SHARES_MISSING');
  // Months close in order.
  const before = previous(db, month);
  const anyClosed = db.all('Month_Closings').some((c) => c.status === 'closed');
  if (anyClosed && !closingOf(db, before)) throw new AppError('MONTH_ORDER', { month: before });
  // The month-end files are made first: if Drive fails, nothing is closed.
  const made = files.make(ctx, month);
  const row = db.insert('Month_Closings', {
    month, status: 'closed', figures: withShares(db, month), note: note || '', checklist: list, skip_reason: skipped.length ? skipReason : '',
    closed_by: ctx.user.id, closed_at: db.nowIso,
    reopened_by: '', reopened_at: '', reopen_reason: '', files: made.map((f) => ({ id: f.id, name: f.name })),
  });
  for (const f of made) db.update('Files', db.get('Files', f.id), { record_ids: [row.id] });
  files.send(db, month, made);
  return saved(row.id, { profit: row.figures.profit });
}

function reopen(ctx, { month, reason }) {
  const { db } = ctx;
  const row = closingOf(db, month);
  if (!row) throw new AppError('NOT_FOUND');
  if (db.all('Month_Closings').some((c) => c.status === 'closed' && c.month > month)) throw new AppError('MONTH_ORDER', { month });
  db.setReason(reason);
  db.update('Month_Closings', row, { status: 'reopened', reopened_by: ctx.user.id, reopened_at: db.nowIso, reopen_reason: reason });
  return saved(row.id);
}

// ---- Shareholders: shares, loans, statements ----------------------------------------

function shareholders(ctx) {
  const { db } = ctx;
  const names = new Map(db.all('Shareholders').map((s) => [s.id, s.name]));
  return {
    shareholders: db.all('Shareholders').map((s) => ({ id: s.id, name: s.name, salary: s.salary || 0, status: s.status })),
    history: db.all('Share_History').sort((a, b) => (a.from < b.from ? 1 : -1))
      .map((h) => ({ id: h.id, from: h.from, note: h.note, shares: h.shares.map((x) => ({ ...x, name: names.get(x.shareholder_id) || '' })) })),
    loans: db.all('Loans').sort((a, b) => (a.number < b.number ? -1 : 1)).map((l) => ({
      id: l.id, version: l.version, number: l.number, shareholder_id: l.shareholder_id, name: names.get(l.shareholder_id) || '', direction: l.direction,
      rate: l.rate, opened: l.opened, note: l.note, status: l.status, opening: l.opening || 0, balance: loanBalance(db, l, today(db)),
    })),
    // Loan entries that name no loan: no interest is worked out on them
    // until someone names their loan.
    unlinked: unlinkedIn(db).filter((e) => counts(e) && KINDS[e.kind].loan && !(e.details && e.details.loan_id))
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((e) => ({ id: e.id, date: e.date, kind: e.kind, amount: e.amount, shareholder_id: e.party_id, name: names.get(e.party_id) || '' })),
    statements: statements(db, today(db), true),
    // The signed-in person's own account, when their sign-in names one.
    you: ctx.user.shareholder_id || '',
  };
}

// Names the loan a loan entry belongs to (the same shareholder's). The
// money is unchanged; only its interest now counts.
function linkLoan(ctx, { id, loan_id: loanId }) {
  const { db } = ctx;
  const entry = db.get('Transactions', id);
  if (!entry || entry.status !== 'active' || !KINDS[entry.kind].loan) throw new AppError('NOT_FOUND');
  const loan = db.get('Loans', loanId);
  if (!loan || loan.shareholder_id !== entry.party_id) throw fieldError('loan_id', 'val.not_found');
  db.update('Transactions', entry, { details: { ...(entry.details || {}), loan_id: loan.id } });
  return saved(entry.id);
}

export function saveShares(ctx, input) {
  const { db } = ctx;
  const ids = input.shares.map((s) => s.shareholder_id);
  if (new Set(ids).size !== ids.length) throw fieldError('shares', 'val.taken');
  for (const id of ids) if (!db.get('Shareholders', id)) throw fieldError('shares', 'val.not_found');
  const total = dec2(input.shares.reduce((t, s) => t + s.percent, 0));
  if (total !== 100) throw fieldError('shares', 'val.shares_total', { total });
  // A change can't reach back into a closed month.
  const closedTo = db.all('Month_Closings').filter((c) => c.status === 'closed').reduce((m, c) => (c.figures.period_to > m ? c.figures.period_to : m), '');
  if (input.from <= closedTo) throw fieldError('from', 'val.month_closed', { date: closedTo });
  const same = db.all('Share_History').find((h) => h.from === input.from);
  const fields = { shares: input.shares.filter((s) => s.percent > 0), note: input.note || '', entered_by: ctx.user.id };
  const row = same ? db.update('Share_History', same, fields) : db.insert('Share_History', { from: input.from, ...fields });
  return saved(row.id);
}

function saveLoan(ctx, input) {
  const { db } = ctx;
  const holder = db.get('Shareholders', input.shareholder_id);
  if (!holder) throw fieldError('shareholder_id', 'val.not_found');
  const fields = { shareholder_id: holder.id, direction: input.direction, rate: input.rate || 0, opened: input.opened, note: input.note || '', status: input.status, opening: input.opening || 0 };
  // An opening figure asks for the password again.
  if (fields.opening !== ((input.id && (db.get('Loans', input.id) || {}).opening) || 0)) openingFigure(ctx, 'opening', !input.id);
  if (!input.id) {
    const number = `L${String(db.all('Loans').length + 1).padStart(3, '0')}`;
    return saved(db.insert('Loans', { number, ...fields }).id);
  }
  const row = db.get('Loans', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  db.update('Loans', row, fields, input.version);
  return saved(row.id);
}

// A shareholder's account line by line, oldest first: each thing owed to
// them (+) and each payment to them (−), with what the business owes them
// after it. The lines add up to `owed`: anything they don't hold (payments
// in closed years) is one line before the rest.
function accountLines(items, taken, owed) {
  const lines = [
    ...items.map((x) => ({ date: x.date, kind: x.kind, month: x.month, amount: x.amount, state: x.state })),
    ...taken.map((e) => ({ date: e.date, kind: e.kind, month: e.period || '', amount: -e.amount })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const rest = r2(owed - lines.reduce((t, x) => t + x.amount, 0));
  if (rest) lines.unshift({ date: '', kind: 'earlier', month: '', amount: rest });
  let balance = 0;
  return lines.map((x) => {
    balance = r2(balance + x.amount);
    return { ...x, balance };
  });
}

// For Home: profit shares overdue, in all.
export function profitOverdue(ctx) {
  if (!ctx.can('acc.shareholders')) return 0;
  return r2(statements(ctx.db).reduce((t, s) => t + s.profit_overdue, 0));
}

// The kinds of money entry that pay a shareholder what they are owed.
const TAKEN = ['owner_salary', 'profit_share', 'owner_withdrawal', 'shareholder_deduction'];

// Each shareholder's account: what the business owes them and what they owe
// it, from their opening figures (Getting started) on, as of a date (today
// unless given): months closed by then and entries up to it. withLines:
// the account line by line too (Shareholders).
export function statements(db, asOf = today(db), withLines = false) {
  // Money entries that lower what a shareholder is owed. Closed years are
  // not read row by row: theirs come as one line.
  const taken = withLines ? db.live('Transactions').filter((e) => counts(e) && e.date <= asOf && (TAKEN.includes(e.kind) || e.kind === 'due_from_pay')) : [];
  const closed = db.all('Month_Closings').filter((c) => c.status === 'closed' && c.figures.period_to <= asOf);
  const sums = ledger(db, asOf);
  const of = (key) => sums[key] || 0;
  const overdueDays = setting(db, 'payroll.overdue_days');
  return db.all('Shareholders').map((s) => {
    const paid = (kind) => r2(of(`k|${s.id}|${kind}`));
    // Months closed before salaries went by days kept no per-person figure.
    const salary = r2(closed.reduce((t, c) => t + (c.figures.owner_salary_by ? (c.figures.owner_salary_by.find((x) => x.shareholder_id === s.id) || { amount: 0 }).amount : s.salary || 0), 0));
    const profit = r2(closed.reduce((t, c) => t + (c.figures.shares.find((x) => x.shareholder_id === s.id) || { amount: 0 }).amount, 0));
    const loanInt = (dir) => r2(closed.reduce((t, c) => t + c.figures.loans.filter((l) => l.shareholder_id === s.id && l.direction === dir).reduce((u, l) => u + l.interest, 0), 0));
    const interestEarned = loanInt('given');
    const interestCharged = loanInt('taken');
    const advance = r2(of(`pa|${s.id}`));
    const loansTaken = r2(db.all('Loans').filter((l) => l.shareholder_id === s.id && l.direction === 'taken').reduce((t, l) => t + loanBalance(db, l, asOf), 0));
    const loansGiven = r2(db.all('Loans').filter((l) => l.shareholder_id === s.id && l.direction === 'given').reduce((t, l) => t + loanBalance(db, l, asOf), 0));
    // Profit shares are due the payroll overdue days after their month
    // ends; what is paid is set against the oldest first.
    const dueShares = closed.filter((c) => addDays(c.figures.period_to, overdueDays) < asOf)
      .reduce((t, c) => t + (c.figures.shares.find((x) => x.shareholder_id === s.id) || { amount: 0 }).amount, 0);
    const profitOverdue = r2(Math.max(0, dueShares - paid('profit_share')));
    // Their own dues taken back from what the shop owes them.
    const ownContacts = db.all('Due_Contacts').filter((c) => c.shareholder_id === s.id);
    // What they still owe on due (rulebook 8.1: "his dues and advances").
    const dues = r2(ownContacts.reduce((t, c) => t + (c.opening_due || 0) + of(`d|${c.id}`), 0));
    // An advance taken back from their pay lowers what they are owed too.
    const deducted = paid('shareholder_deduction');
    const duesTaken = r2(ownContacts.reduce((t, c) => t + of(`k|${c.id}|due_from_pay`), 0));
    // Buyouts the business owes them (a change of shares), paid as withdrawals.
    const buyouts = db.all('Buyouts').filter((b) => b.shareholder_id === s.id && b.status === 'active' && b.date <= asOf);
    const buyout = r2(buyouts.reduce((t, b) => t + b.amount, 0));
    const owedToThem = r2((s.opening_owed || 0) + salary + profit + interestEarned + buyout - paid('owner_salary') - paid('profit_share') - paid('owner_withdrawal') - duesTaken - deducted);
    // Each thing owed to them, oldest first, with what was paid set against
    // the oldest first: paid, pending, partly paid or overdue (rulebook 6.10).
    const owedItems = [
      ...(s.opening_owed ? [{ kind: 'opening', month: '', date: setting(db, 'accounting.start_date') || '', amount: s.opening_owed, due_by: setting(db, 'accounting.start_date') || '' }] : []),
      ...closed.sort((a, b) => (a.month < b.month ? -1 : 1)).flatMap((c) => {
        const due = addDays(c.figures.period_to, overdueDays);
        const own = (list) => (list || []).filter((x) => x.shareholder_id === s.id);
        return [
          { kind: 'salary', amount: c.figures.owner_salary_by ? own(c.figures.owner_salary_by).reduce((t, x) => t + x.amount, 0) : s.salary || 0 },
          { kind: 'interest', amount: own(c.figures.loans).filter((l) => l.direction === 'given').reduce((t, l) => t + l.interest, 0) },
          { kind: 'profit', amount: own(c.figures.shares).reduce((t, x) => t + x.amount, 0) },
        ].map((x) => ({ ...x, month: c.month, date: c.figures.period_to, amount: r2(x.amount), due_by: due }));
      }),
      ...buyouts.map((b) => ({ kind: 'buyout', month: '', date: b.date, amount: b.amount, due_by: b.due_by || b.date })),
    ].filter((x) => x.amount > 0);
    let left = r2(paid('owner_salary') + paid('profit_share') + paid('owner_withdrawal') + duesTaken + deducted);
    const items = owedItems.map((x) => {
      const covered = Math.min(x.amount, Math.max(0, left));
      left = r2(left - covered);
      return { ...x, paid: r2(covered), state: owedStatus({ amount: x.amount, paid: covered, dueBy: x.due_by, today: asOf }) };
    });
    // The shop's money they hold now, in accounts held by them.
    const held = r2(db.all('Money_Accounts').filter((a) => a.kind === 'owner' && a.shareholder_id === s.id)
      .reduce((t, a) => t + (a.opening || 0) + of(`c|${a.id}`), 0));
    const owesBusiness = r2((s.opening_owes || 0) + held + advance + loansTaken + interestCharged + dues);
    return {
      id: s.id, name: s.name, salary, profit, interest_earned: interestEarned, salary_paid: paid('owner_salary'), profit_paid: paid('profit_share'),
      withdrawn: paid('owner_withdrawal'), dues_taken: duesTaken, deducted, dues, owed_to_them: owedToThem, advance, loans_taken: loansTaken, interest_charged: interestCharged,
      owes_business: owesBusiness, loans_given: loansGiven, settle: r2(owedToThem - owesBusiness),
      opening_owed: s.opening_owed || 0, opening_owes: s.opening_owes || 0, held, profit_overdue: profitOverdue, buyout, items,
      ...(withLines ? { lines: accountLines(items, taken.filter((e) => e.party_id === s.id || ownContacts.some((c) => c.id === e.party_id)), owedToThem) } : {}),
    };
  });
}

export const MONTH_HANDLERS = {
  'month.view': view,
  'month.reopen': reopen,
  'shareholders.view': shareholders,
  'shareholders.shares.save': saveShares,
  'shareholders.loan.save': saveLoan,
  'shareholders.loan.link': linkLoan,
};
