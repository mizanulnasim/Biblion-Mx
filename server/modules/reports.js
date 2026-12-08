// The printable reports (shared/reports/reports.js), each built as one model
// the screen, print and Excel all show:
//   {title, sub: [text], blocks: [block]}
// A block is a section heading {kind: 'section', title}, a list of figures
// {kind: 'kv', rows: [{label, value, total}]}, a table {kind: 'table',
// columns: [{label, type}], rows: [[cell]], total: [cell]}, a note
// {kind: 'note', text}, or signature lines {kind: 'sign', labels}.
// A text is a plain string, {s: plain string}, {t: message id, p: params}
// {d: date}, {mo: month}, {ti: time of day} or {h: [start, end]} (hours); a cell is a text or a number (money unless its column says
// 'percent'), and {n: a count} is a number that isn't money. Titles, headings and labels are given here as message ids,
// or as {s: a name}. Figures follow the same rules as the screens they
// come from.

import { AppError } from '../../shared/contract/errors.js';
import { accountOrder } from '../../shared/money/accounts.js';
import { REPORTS } from '../../shared/reports/reports.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { addDays } from '../../shared/hr/plan.js';
import { KINDS, cashEffect, dueEffect, payEffect } from '../../shared/money/kinds.js';
import { UTILITIES } from '../../shared/money/utility.js';
import { scheduleOf } from '../../shared/money/terms.js';
import { forecast } from '../../shared/books/forecast.js';
import { stockByPrice } from './books.js';
import { personalSettings, setting, monthStarts } from '../kernel/settings.js';
import { lookups } from './money.js';
import { ledger } from '../kernel/ledger.js';
import { loanRegister, salaried, statements, withShares } from './month.js';
import { payrollMonth, salaryReport, staffPayFigures } from './payroll.js';
import { bookCostOf, bookCosts, publisherDue, supplierLines, vendorBills } from './suppliers.js';
import { planner } from './rota.js';
import { HR_BUILD, hrChoices } from './hr-reports.js';
import { eventsInDates } from './shop-events.js';

// Money, in whole Taka (owner's choice).
const r2 = (n) => Math.round(n);
// Quantities, rates for one unit and percentages keep two decimals.
const dec2 = (n) => Math.round(n * 100) / 100;
const counts = (e) => e.status === 'active';
const t = (id, p = {}) => ({ t: id, p });
const n = (count) => ({ n: count });
const d = (date) => ({ d: date });
const s = (text) => ({ s: text });
// A label: a message id, or already a text.
const label = (x) => (typeof x === 'string' ? t(x) : x);
const section = (title) => ({ kind: 'section', title: t(title) });
const kv = (rows) => ({ kind: 'kv', rows: rows.filter(Boolean).map(([l, value, total]) => ({ label: label(l), value, total: Boolean(total) })) });
const table = (columns, rows, total = null) => ({ kind: 'table', columns: columns.map(([l, type]) => ({ label: label(l), type: type || 'text' })), rows, total });
const note = (text) => ({ kind: 'note', text });
const sign = (...labels) => ({ kind: 'sign', labels: labels.map(t) });
const sum = (rows, f) => r2(rows.reduce((acc, x) => acc + f(x), 0));
const AREAS = { books: 'setup.area.books', cafe: 'setup.area.cafe', shared: 'setup.area.shared', sales: 'rep.area.sales', other: 'rep.area.other' };
const DIRECTIONS = { taken: 'sh.taken', given: 'sh.given' };
const period = (db, month) => periodOf(month, monthStarts(db));
const rangeText = (from, to) => t('rep.range', { from: d(from), to: d(to) });

// Each account's balance at the end of a date.
export function balancesOn(db, date) {
  const sums = ledger(db, date);
  return db.all('Money_Accounts').filter((a) => a.status === 'active').sort(accountOrder).map((a) => ({ name: a.name, balance: r2((a.opening || 0) + (sums[`c|${a.id}`] || 0)) }));
}

function balanceBlocks(db, date) {
  const rows = balancesOn(db, date);
  return [section('rep.balances'), kv([...rows.map((b) => [s(b.name), b.balance]), ['rep.balances_total', sum(rows, (b) => b.balance), true]])];
}

// What an entry is about: its category or party, else its note.
function detailOf(e, names) {
  const row = names.get(e.category_id) || names.get(e.party_id);
  return row ? row.name || row.display_name : e.note || '';
}

// ---- The day -------------------------------------------------------------------------

function daily(db, { date }) {
  const names = lookups(db);
  const name = (id) => (names.get(id) ? names.get(id).name : '');
  const entries = db.since('Transactions', date).filter((e) => counts(e) && e.date === date);
  const shift = entries.find((e) => e.kind === 'daily_shift');
  const others = entries.filter((e) => e !== shift);
  const blocks = [];
  if (!shift) {
    blocks.push(note(t('rep.no_shift')));
  } else {
    const x = shift.details;
    const drawerEnd = balancesOn(db, date).find((b) => b.name === name(shift.account_id));
    const closing = drawerEnd ? drawerEnd.balance : 0;
    blocks.push(
      section('rep.sales'),
      kv([['month.net_sales', shift.amount, true], ['month.books', x.books_sales || 0], ['month.cafe', r2(shift.amount - (x.books_sales || 0))],
        ['rep.cash', x.cash], ['rep.bkash', x.bkash], ['rep.card', x.card], ['rep.dues', sum(x.dues, (u) => u.amount)]]),
      section('rep.drawer'),
      kv([['rep.drawer_opening', r2(closing - cashEffect(shift, shift.account_id))], ['rep.expected_cash', x.expected_cash], ['rep.actual_cash', x.actual_cash],
        ['month.drawer', x.short_over], ['rep.handed_to', name(x.handed_to) || '—'], ['rep.handed', x.handed], ['rep.drawer_closing', closing, true]]),
    );
  }
  // The drawer is the shop's cash drawer whether or not the day's shift is entered yet.
  const drawers = new Set(db.all('Money_Accounts').filter((a) => a.kind === 'drawer').map((a) => a.id));
  const out = (kinds, f = () => true) => sum(others.filter((e) => kinds.includes(e.kind) && f(e)), (e) => e.amount);
  blocks.push(
    section('rep.day_entries'),
    table([['rep.col.kind'], ['rep.col.detail'], ['rep.col.account'], ['rep.col.amount', 'money'], ['rep.col.note']],
      others.map((e) => [t(KINDS[e.kind].label), e.approval === 'waiting' ? t('rep.starred', { text: detailOf(e, names) }) : detailOf(e, names), name(e.account_id), e.amount, e.note || ''])),
    ...(others.some((e) => e.approval === 'waiting') ? [note(t('rep.star_note'))] : []),
    kv([['rep.expenses_today', out(['expense']), true], ['rep.expenses_drawer', out(['expense'], (e) => drawers.has(e.account_id))],
      ['rep.publishers_paid', r2(out(['publisher_payment']) - out(['publisher_refund']))], ['rep.vendors_paid', out(['vendor_payment'])]]),
    ...balanceBlocks(db, date),
    sign('rep.sign_prepared', 'rep.sign_cash_received'),
  );
  return { title: 'rep.title.daily', sub: [t('rep.on_day', { date: d(date) })], blocks };
}

// ---- The month -------------------------------------------------------------------------

function monthly(db, { month }) {
  const closed = db.all('Month_Closings').find((c) => c.month === month && c.status === 'closed');
  const f = closed ? closed.figures : withShares(db, month);
  return {
    title: 'month.report',
    sub: [rangeText(f.period_from, f.period_to), closed ? t('month.closed') : t('rep.not_closed')],
    blocks: [
      section('month.income'),
      kv([['month.net_sales', f.net], ['month.books', f.books], ['month.cafe', f.cafe], ['month.other_income', f.other_income],
        ['month.interest_from', f.interest_from], ['month.total_income', f.income, true]]),
      section('month.costs'),
      kv([...f.categories.map((c) => [s(c.name), c.amount]), ['month.vendor_costs', f.vendor_costs], ['month.book_cost', f.book_cost], ['month.opex', f.opex, true]]),
      section('month.pay'),
      kv([['month.staff_salaries', f.staff_salaries], ['month.food', f.food], ['month.bonuses', f.bonuses], ['month.owner_salaries', f.owner_salaries],
        ['month.interest_owed', f.interest_owed], ['month.drawer', f.drawer]]),
      kv([['month.profit', f.profit, true], ['month.loss_before', f.loss_before], ['month.shareable', f.shareable, true], ['month.loss_after', f.loss_after]]),
      // Months closed before areas were worked out don't have them.
      ...(f.areas ? [section('rep.by_area_profit'), kv([
        ['rep.area.books_sales', f.areas.books.sales], ['rep.area.books_costs', -f.areas.books.costs], ['rep.area.books_profit', f.areas.books.profit, true],
        ['rep.area.cafe_sales', f.areas.cafe.sales], ['rep.area.cafe_costs', -f.areas.cafe.costs], ['rep.area.cafe_profit', f.areas.cafe.profit, true],
        ['rep.area.shared_income', f.areas.shared.income], ['rep.area.shared_costs', -f.areas.shared.costs], ['month.profit', f.profit, true],
      ])] : []),
      // Months closed before break-even was worked out don't have it.
      ...(f.areas && f.areas.books.break_even !== undefined ? [section('rep.break_even'), note(t('rep.break_even_note')), kv([
        ['rep.area.books_break_even', f.areas.books.break_even], ['rep.area.cafe_break_even', f.areas.cafe.break_even],
      ])] : []),
      section(closed ? 'month.shares' : 'month.shares_provisional'),
      f.shares.length ? table([['rep.col.shareholder'], ['rep.col.percent', 'percent'], ['rep.col.amount', 'money']], f.shares.map((x) => [x.name, x.percent, x.amount]))
        : note(t('month.no_shares')),
      ...balanceBlocks(db, f.period_to),
      sign('month.sign_prepared', 'month.sign_checked', 'month.sign_approved'),
    ],
  };
}

// Each shareholder's account over the month: owed at its start, what was
// added and paid in it, owed at its end, and settling up.
function shareholders(db, { month }) {
  const per = period(db, month);
  const start = statements(db, addDays(per.from, -1));
  const end = statements(db, per.to);
  const cols = [[s(''), 'text'], ...end.map((x) => [s(x.name), 'money']), ['rep.col.total', 'money']];
  const row = (rowLabel, f) => {
    const values = end.map((x, i) => r2(f(x, start[i])));
    return [rowLabel, ...values, sum(values, (v) => v)];
  };
  const moved = (field) => (x, b) => x[field] - b[field];
  return {
    title: 'rep.title.shareholders',
    sub: [rangeText(per.from, per.to)],
    blocks: [
      section('rep.owed_to_them'),
      table(cols, [
        row(t('rep.sh.start'), (x, b) => b.owed_to_them),
        row(t('rep.sh.salary'), moved('salary')), row(t('rep.sh.profit'), moved('profit')), row(t('rep.sh.interest'), moved('interest_earned')),
        row(t('rep.sh.salary_paid'), (x, b) => -(x.salary_paid - b.salary_paid)), row(t('rep.sh.profit_paid'), (x, b) => -(x.profit_paid - b.profit_paid)),
        row(t('rep.sh.withdrawn'), (x, b) => -(x.withdrawn - b.withdrawn)),
        row(t('rep.sh.buyout'), moved('buyout')),
        row(t('rep.sh.dues_taken'), (x, b) => -(x.dues_taken - b.dues_taken)), row(t('rep.sh.deducted'), (x, b) => -(x.deducted - b.deducted)),
      ], row(t('rep.sh.end'), (x) => x.owed_to_them)),
      section('rep.owes_business'),
      table(cols, [
        row(t('rep.sh.advance'), (x) => x.advance), row(t('rep.sh.loans_taken'), (x) => x.loans_taken), row(t('rep.sh.interest_charged'), (x) => x.interest_charged),
        row(t('rep.sh.held'), (x) => x.held), row(t('rep.sh.dues'), (x) => x.dues), row(t('rep.sh.opening_owes'), (x) => x.opening_owes),
      ], row(t('rep.sh.owes_end'), (x) => x.owes_business)),
      section('rep.settle'),
      table(cols, [row(t('rep.sh.loans_given'), (x) => x.loans_given), row(t('rep.sh.profit_overdue'), (x) => x.profit_overdue)], row(t('rep.sh.settle'), (x) => x.settle)),
      sign(...end.map(() => 'rep.sign_shareholder')),
    ],
  };
}

// ---- Staff, loans and dues -------------------------------------------------------------

function salary(db, { month }) {
  const r = salaryReport(db, month);
  const total = (f) => sum(r.rows, f);
  return {
    title: 'rep.title.salary',
    sub: [rangeText(r.period_from, r.period_to)],
    blocks: [
      section('rep.salaries'),
      table([['rep.col.name'], ['rep.col.position'], ['rep.col.salary', 'money'], ['rep.col.net', 'money'], ['rep.col.paid', 'money'], ['rep.col.to_pay', 'money'], ['rep.col.signature']],
        r.rows.map((x) => [x.name, x.position, x.salary, x.net, x.paid, x.to_pay, '']),
        [t('rep.col.total'), '', total((x) => x.salary), total((x) => x.net), total((x) => x.paid), total((x) => x.to_pay), '']),
      section('rep.food'),
      table([['rep.col.name'], ['rep.col.earned', 'money'], ['rep.col.paid', 'money']], r.rows.map((x) => [x.name, x.food_earned, x.food_paid]),
        [t('rep.col.total'), total((x) => x.food_earned), total((x) => x.food_paid)]),
      section('rep.advances'),
      table([['rep.col.name'], ['rep.col.before', 'money'], ['rep.col.given', 'money'], ['rep.col.deducted', 'money'], ['rep.col.after', 'money']],
        r.rows.map((x) => [x.name, x.advance_before, x.advance_given, x.deducted, x.advance_after]),
        [t('rep.col.total'), total((x) => x.advance_before), total((x) => x.advance_given), total((x) => x.deducted), total((x) => x.advance_after)]),
      note(t('rep.salary_due', { date: d(r.due_by) })),
    ],
  };
}

// The month's payroll: each person's payslip (issued, else the draft):
// days employed, base, unpaid days cut, overtime, adjustments, net, paid
// for the month and its status.
const OWED_STATE = { paid: 'rep.state.paid', pending: 'rep.state.pending', partial: 'rep.state.partial', overdue: 'rep.state.overdue', none: 'rep.state.none' };

function payroll(db, { month }) {
  const v = payrollMonth(db, month);
  const rows = v.rows.map((r) => {
    const s = r.slip;
    return [r.staff.name, r.issued ? t('pay.issued_chip') : t('pay.draft'), t('pay.days_of', { days: n(s.employed_days), of: n(s.month_days) }), s.base,
      n(s.unpaid_leave_days + s.unpaid_absent_days), -s.unpaid_cut, s.overtime_pay || 0, s.adjustments || 0, s.net, r.paid,
      t(OWED_STATE[r.state.status], { days: n(r.state.days_late) })];
  });
  const total = (i) => sum(rows, (x) => x[i]);
  return {
    title: 'rep.title.payroll',
    sub: [rangeText(v.period_from, v.period_to)],
    blocks: [table([['rep.col.name'], ['rep.col.payslip'], ['rep.col.days'], ['rep.col.base', 'money'], ['rep.col.unpaid_days', 'count'], ['rep.col.cut', 'money'],
      ['rep.col.overtime', 'money'], ['rep.col.adjustments', 'money'], ['rep.col.net', 'money'], ['rep.col.paid', 'money'], ['rep.col.status']],
    rows, rows.length ? [t('rep.col.total'), '', '', total(3), '', total(5), total(6), total(7), total(8), total(9), ''] : null),
    note(t('rep.salary_due', { date: d(v.due_by) }))],
  };
}

function loans(db, { month }) {
  const per = period(db, month);
  const rows = loanRegister(db, per.from, per.to);
  return {
    title: 'rep.title.loans',
    sub: [rangeText(per.from, per.to)],
    blocks: [table(
      [['rep.col.loan'], ['rep.col.shareholder'], ['rep.col.direction'], ['rep.col.rate', 'percent'], ['rep.col.opened'], ['rep.col.before', 'money'],
        ['rep.col.lent', 'money'], ['rep.col.repaid', 'money'], ['rep.col.closing', 'money'], ['rep.col.interest', 'money']],
      rows.map((l) => [l.number, l.name, t(DIRECTIONS[l.direction]), l.rate, d(l.opened), l.before, l.lent, l.repaid, l.closing, l.interest]),
    )],
  };
}

// Who owes the business on a date: people with dues, staff advances, and
// shareholders (their advances, loans, interest and the cash they hold).
function dues(db, { date }) {
  const entries = db.all('Transactions').filter((e) => counts(e) && e.date <= date);
  const rows = [];
  for (const c of db.all('Due_Contacts')) rows.push([c.name, t('rep.group.due'), r2(entries.reduce((acc, e) => acc + dueEffect(e, c.id), c.opening_due || 0))]);
  for (const p of db.all('Staff')) {
    const opening = (db.all('Pay_Openings').find((o) => o.staff_id === p.id) || { advance: 0 }).advance || 0;
    rows.push([p.name, t('rep.group.staff'), r2(entries.filter((e) => e.party_id === p.id).reduce((acc, e) => acc + payEffect(e).advance, opening))]);
  }
  for (const x of statements(db, date)) rows.push([x.name, t('rep.group.shareholder'), x.owes_business]);
  const owing = rows.filter((x) => Math.abs(x[2]) > 0.005);
  return {
    title: 'rep.title.dues',
    sub: [t('rep.as_of', { date: d(date) })],
    blocks: [
      table([['rep.col.name'], ['rep.col.group'], ['rep.col.owes', 'money']], owing, [t('rep.col.total'), '', sum(owing, (x) => x[2])]),
      note(t('rep.dues_note')),
    ],
  };
}

// ---- All money in and out ---------------------------------------------------------------

// Every movement of money in the range, account by account (a transfer is
// out of one and into the other; dues and deductions move none). Entries
// still waiting for a shareholder are counted and marked.
function allMoney(db, { from, to }) {
  const names = lookups(db);
  const accounts = db.all('Money_Accounts');
  const lines = [];
  for (const e of db.since('Transactions', from).filter((x) => counts(x) && x.date >= from && x.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const area = e.kind === 'daily_shift' ? 'sales' : e.kind === 'expense' ? (names.get(e.category_id) || {}).area || 'shared' : 'other';
    for (const a of accounts) {
      const amount = cashEffect(e, a.id);
      if (amount) lines.push({ date: e.date, kind: e.kind, account: a.name, detail: detailOf(e, names), area, in: amount > 0 ? amount : 0, out: amount < 0 ? -amount : 0, waiting: e.approval === 'waiting' });
    }
  }
  const by = (key, label) => {
    const groups = new Map();
    for (const l of lines) {
      const g = groups.get(l[key]) || { in: 0, out: 0 };
      g.in += l.in;
      g.out += l.out;
      groups.set(l[key], g);
    }
    return table([[label], ['rep.col.in', 'money'], ['rep.col.out', 'money'], ['rep.col.net', 'money']],
      [...groups.entries()].map(([k, g]) => [key === 'kind' ? t(KINDS[k].label) : key === 'area' ? t(AREAS[k]) : k, r2(g.in), r2(g.out), r2(g.in - g.out)]));
  };
  const totalIn = sum(lines, (l) => l.in);
  const totalOut = sum(lines, (l) => l.out);
  const waiting = lines.filter((l) => l.waiting);
  return {
    title: 'rep.title.all_money',
    sub: [rangeText(from, to), ...(waiting.length ? [t('rep.waiting_marked', { count: waiting.length })] : [])],
    blocks: [
      kv([['rep.money_in', totalIn], ['rep.money_out', -totalOut], ['rep.col.net', r2(totalIn - totalOut), true],
        waiting.length && ['rep.waiting_in', sum(waiting, (l) => l.in)], waiting.length && ['rep.waiting_out', -sum(waiting, (l) => l.out)]]),
      section('rep.by_account'), by('account', 'rep.col.account'),
      section('rep.by_kind'), by('kind', 'rep.col.kind'),
      section('rep.by_area'), by('area', 'rep.col.area'),
      section('rep.every_movement'),
      table([['rep.col.date'], ['rep.col.kind'], ['rep.col.account'], ['rep.col.detail'], ['rep.col.in', 'money'], ['rep.col.out', 'money'], ['rep.col.state']],
        lines.map((l) => [d(l.date), t(KINDS[l.kind].label), l.account, l.waiting ? t('rep.starred', { text: l.detail }) : l.detail, l.in, l.out, l.waiting ? t('money.state.waiting') : '']),
        [t('rep.col.total'), '', '', '', totalIn, totalOut, '']),
      ...(waiting.length ? [note(t('rep.star_note'))] : []),
      note(t('rep.all_money_note')),
    ],
  };
}

// ---- Books, publishers and vendors ---------------------------------------------------------

const LINE_KINDS = { book_receive: 'suppliers.line.receive', book_returned: 'suppliers.line.returned', book_sale: 'suppliers.line.sale', book_customer_return: 'suppliers.line.customer_return' };
const kindText = (kind) => t(LINE_KINDS[kind] || KINDS[kind].label);
const suppliersOf = (db, kind) => db.all('Suppliers').filter((x) => x.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
// What was owed a supplier at the end of a date.
const owedOn = (supplier, lines, date) => r2((supplier.opening_due || 0) + sum(lines.filter((l) => l.date <= date), (l) => l.amount));
const between = (lines, from, to) => lines.filter((l) => l.date >= from && l.date <= to);

function booksMonthly(db, { month }) {
  const per = period(db, month);
  const costs = bookCosts(db);
  const books = new Map(db.all('Books').map((b) => [b.id, b]));
  const moves = db.since('Stock_Movements', per.from).filter((m) => m.status === 'active' && m.date >= per.from && m.date <= per.to);
  // As the month's figures count them (bookCostOf): sold is net of copies
  // customers brought back; lost is net of copies found or counted more.
  const sold = moves.filter((m) => m.kind === 'sale' || m.kind === 'customer_return');
  const lost = moves.filter((m) => ['damaged', 'lost', 'fewer', 'found', 'count'].includes(m.kind));
  const cost = (rows) => r2(bookCostOf(rows, costs));
  const sales = sum(sold, (m) => m.sale_amount);
  const writeoffs = sum(db.since('Transactions', per.from).filter((e) => counts(e) && e.kind === 'publisher_writeoff' && e.date >= per.from && e.date <= per.to), (e) => e.amount);
  const rows = suppliersOf(db, 'publisher').map((p) => {
    const lines = supplierLines(db, p.id);
    const inP = between(lines, per.from, per.to);
    const mine = sold.filter((m) => (books.get(m.book_id) || {}).publisher_id === p.id);
    return [p.name, owedOn(p, lines, addDays(per.from, -1)), n(sum(mine, (m) => -m.qty)), sum(inP.filter((l) => l.kind.startsWith('book_')), (l) => l.amount),
      sum(inP.filter((l) => !l.kind.startsWith('book_')), (l) => -l.amount), owedOn(p, lines, per.to), sum(mine, (m) => m.sale_amount), r2(sum(mine, (m) => m.sale_amount) - cost(mine))];
  }).filter((r) => r.slice(1).some((v) => (typeof v === 'number' ? v : v.n)));
  const col = (i) => sum(rows, (r) => (typeof r[i] === 'number' ? r[i] : r[i].n));
  return {
    title: 'rep.title.books_monthly',
    sub: [rangeText(per.from, per.to)],
    blocks: [
      section('rep.books_sales'),
      kv([['rep.copies_sold', n(sum(sold, (m) => -m.qty))], ['rep.book_sales', sales], ['rep.cost_sold', cost(sold)], ['rep.gross_profit', r2(sales - cost(sold)), true],
        ['rep.copies_lost', n(sum(lost, (m) => -m.qty))], ['rep.cost_lost', cost(lost)], ['rep.writeoffs', writeoffs]]),
      section('rep.by_publisher'),
      table([['rep.col.publisher'], ['rep.col.before', 'money'], ['rep.col.copies', 'count'], ['rep.col.due_added', 'money'], ['rep.col.paid', 'money'], ['rep.col.after', 'money'],
        ['rep.col.sales', 'money'], ['rep.col.gross_profit', 'money']], rows,
      rows.length ? [t('rep.col.total'), col(1), n(col(2)), col(3), col(4), col(5), col(6), col(7)] : null),
      note(t('rep.books_note')),
    ],
  };
}

// A publisher's statement for a range: books that added to what is owed,
// title by title, and money paid, refunded or written off.
function publisherStatement(db, { party_id: id, from, to }) {
  const p = db.get('Suppliers', id);
  const lines = supplierLines(db, id);
  const inP = between(lines, from, to);
  const books = new Map();
  for (const l of inP.filter((x) => x.kind.startsWith('book_'))) {
    const key = `${l.book_id}|${l.kind}`;
    const row = books.get(key) || { title: l.book, kind: l.kind, qty: 0, amount: 0 };
    row.qty += l.qty;
    row.amount = r2(row.amount + l.amount);
    books.set(key, row);
  }
  const titles = [...books.values()].sort((a, b) => a.title.localeCompare(b.title));
  const money = inP.filter((x) => !x.kind.startsWith('book_'));
  const names = lookups(db);
  return {
    title: 'rep.title.publisher_statement',
    sub: [t('rep.to_party', { name: p.name }), rangeText(from, to)],
    blocks: [
      section('rep.books_in_period'),
      table([['rep.col.title'], ['rep.col.kind'], ['rep.col.copies', 'count'], ['rep.col.amount', 'money']], titles.map((x) => [x.title, kindText(x.kind), n(x.qty), x.amount]),
        titles.length ? [t('rep.col.total'), '', n(sum(titles, (x) => x.qty)), sum(titles, (x) => x.amount)] : null),
      section('rep.account'),
      kv([['rep.owed_start', owedOn(p, lines, addDays(from, -1))], ['rep.add_books', sum(titles, (x) => x.amount)],
        ['rep.less_paid', sum(money.filter((l) => l.amount < 0), (l) => l.amount)], ['rep.add_back', sum(money.filter((l) => l.amount > 0), (l) => l.amount)],
        ['rep.owed_end', owedOn(p, lines, to), true]]),
      section('rep.money_in_period'),
      table([['rep.col.date'], ['rep.col.kind'], ['rep.col.account'], ['rep.col.note'], ['rep.col.amount', 'money']],
        money.map((l) => [d(l.date), kindText(l.kind), (names.get(l.account_id) || {}).name || '', [l.ref, l.note].filter(Boolean).join(' · '), Math.abs(l.amount)])),
      sign('rep.sign_for_shop', 'rep.sign_publisher'),
    ],
  };
}

// How often a supplier is paid, in words.
function scheduleText(s) {
  const kind = scheduleOf(s);
  if (kind === 'every_months') return t('rep.sch.months', { count: n(s.pay_every) });
  if (kind === 'every_days' || kind === 'within') return t(kind === 'within' ? 'rep.sch.within' : 'rep.sch.days', { count: n(s.pay_days) });
  if (kind === 'fixed') return t('rep.sch.fixed', { from: n(s.pay_day_from), to: n(s.pay_day_to), months: { s: (s.pay_months || []).join(', ') } });
  return '';
}

// Each publisher on a date: how they are paid and how often, what is owed,
// the last payment, the day payment is due by and whether it is overdue,
// and what the sales are paid up to.
function tracker(db, { date }) {
  const rows = suppliersOf(db, 'publisher').filter((p) => p.status === 'active').map((p) => {
    const due = publisherDue(db, p, date);
    const settled = supplierLines(db, p.id).filter((l) => l.date <= date && l.kind === 'publisher_payment').map((l) => l.covers_up_to).filter(Boolean).sort().pop() || '';
    let status = t('rep.status.no_schedule');
    if (due.owed <= 0) status = t('rep.status.nothing_owed');
    else if (due.overdue) status = t('rep.status.overdue');
    else if (due.due_by) status = t('rep.status.due');
    return [p.name, t(p.pays_on === 'delivery' ? 'rep.pays_delivery' : 'rep.pays_sale'), scheduleText(p), due.owed,
      due.last_paid ? d(due.last_paid) : t('rep.never'), due.counted_from ? d(due.counted_from) : '', due.due_by ? d(due.due_by) : '', status, settled ? d(settled) : ''];
  });
  return {
    title: 'rep.title.tracker',
    sub: [t('rep.as_of', { date: d(date) })],
    blocks: [table([['rep.col.publisher'], ['rep.col.pays_on'], ['rep.col.schedule'], ['rep.col.owed', 'money'], ['rep.col.last_payment'], ['rep.col.counted_from'],
      ['rep.col.due_by'], ['rep.col.status'], ['rep.col.settled_to']], rows)],
  };
}

// Each vendor on a date with bills still open: how they are paid, what is
// owed, the oldest open bill, the next due date, and what is overdue.
function vendorTracker(db, { date }) {
  const rows = suppliersOf(db, 'vendor').filter((v) => v.status === 'active').map((v) => {
    const open = vendorBills(db, v, date).filter((b) => b.left > 0);
    if (!open.length) return null;
    const late = open.filter((b) => b.overdue);
    const next = open.map((b) => b.due_by).filter(Boolean).sort()[0] || '';
    return [v.name, scheduleText(v), sum(open, (b) => b.left), d(open[0].date), next ? d(next) : '', sum(late, (b) => b.left),
      t(late.length ? 'rep.status.overdue' : next ? 'rep.status.due' : 'rep.status.no_schedule')];
  }).filter(Boolean);
  return {
    title: 'rep.title.vendor_tracker',
    sub: [t('rep.as_of', { date: d(date) })],
    blocks: rows.length ? [table([['rep.col.vendor'], ['rep.col.schedule'], ['rep.col.owed', 'money'], ['rep.col.oldest_bill'], ['rep.col.due_by'], ['rep.col.overdue', 'money'], ['rep.col.status']], rows,
      [t('rep.col.total'), '', sum(rows, (r) => r[2]), '', '', sum(rows, (r) => r[5]), ''])] : [note(t('rep.no_open_bills'))],
  };
}

// Vendor purchases over a range: by vendor (purchases, delivery charges
// and the full cost), by item (quantity, average rate, first and last rate
// and the change), and the delivery services' charges.
function vendorPurchases(db, { from, to }) {
  const BILLS = ['vendor_purchase_credit', 'vendor_purchase_paid'];
  const names = new Map(db.all('Suppliers').map((x) => [x.id, x.name]));
  const all = db.since('Transactions', from).filter((e) => counts(e) && BILLS.includes(e.kind) && e.date >= from && e.date <= to)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const deliveryBills = all.filter((e) => e.details && e.details.delivery_of);
  const purchases = all.filter((e) => !(e.details && e.details.delivery_of));
  const chargeOf = (e) => {
    const dlv = e.details && e.details.delivery;
    if (!dlv) return 0;
    if (dlv.mode === 'vendor') return dlv.amount;
    const linked = dlv.entry_id ? db.get('Transactions', dlv.entry_id) : null;
    return linked && counts(linked) ? linked.amount : 0;
  };
  const byVendor = new Map();
  for (const e of purchases) {
    const v = byVendor.get(e.party_id) || { count: 0, amount: 0, delivery: 0, extra: 0 };
    const charge = chargeOf(e);
    // A charge on the vendor's bill is in its amount already; a service's is on top.
    const onTop = e.details && e.details.delivery && e.details.delivery.mode === 'service' ? charge : 0;
    byVendor.set(e.party_id, { count: v.count + 1, amount: r2(v.amount + e.amount), delivery: r2(v.delivery + charge), extra: r2(v.extra + onTop) });
  }
  const vendorRows = [...byVendor].map(([id, v]) => [s(names.get(id) || ''), n(v.count), v.amount, v.delivery, r2(v.amount + v.extra)]).sort((a, b) => b[4] - a[4]);
  const items = new Map();
  for (const e of purchases) {
    for (const l of (e.details && e.details.items) || []) {
      const key = `${e.party_id}|${l.item_id || l.name.toLowerCase()}`;
      const x = items.get(key) || { vendor: names.get(e.party_id) || '', name: l.name, unit: l.unit, qty: 0, cost: 0, first: l.rate, last: l.rate };
      items.set(key, { ...x, qty: x.qty + l.qty, cost: r2(x.cost + l.qty * l.rate), last: l.rate });
    }
  }
  const itemRows = [...items.values()].map((x) => [s(x.vendor), s(x.name), n(dec2(x.qty)), s(x.unit), x.qty > 0 ? dec2(x.cost / x.qty) : '', x.first, x.last, x.first ? dec2(((x.last - x.first) / x.first) * 100) : ''])
    .sort((a, b) => (a[0].s + a[1].s < b[0].s + b[1].s ? -1 : 1));
  const services = new Map();
  for (const e of deliveryBills) {
    const x = services.get(e.party_id) || { count: 0, amount: 0 };
    services.set(e.party_id, { count: x.count + 1, amount: r2(x.amount + e.amount) });
  }
  const serviceRows = [...services].map(([id, x]) => [s(names.get(id) || ''), n(x.count), x.amount]);
  return {
    title: 'rep.title.vendor_purchases',
    sub: [rangeText(from, to)],
    blocks: [
      section('rep.by_vendor'),
      vendorRows.length ? table([['rep.col.vendor'], ['rep.col.purchases', 'count'], ['rep.col.amount', 'money'], ['rep.col.delivery', 'money'], ['rep.col.full_cost', 'money']], vendorRows,
        [t('rep.col.total'), '', sum(vendorRows, (r) => r[2]), sum(vendorRows, (r) => r[3]), sum(vendorRows, (r) => r[4])]) : note(t('rep.none')),
      section('rep.by_item'),
      itemRows.length ? table([['rep.col.vendor'], ['rep.col.item'], ['rep.col.qty', 'count'], ['rep.col.unit'], ['rep.col.avg_rate', 'money'], ['rep.col.first_rate', 'money'], ['rep.col.last_rate', 'money'], ['rep.col.change', 'percent']], itemRows)
        : note(t('rep.no_item_lines')),
      section('rep.delivery_services'),
      serviceRows.length ? table([['rep.col.service'], ['rep.col.deliveries', 'count'], ['rep.col.amount', 'money']], serviceRows) : note(t('rep.none')),
    ],
  };
}

// Each vendor over a range: owed before, bought on credit or paid on the
// spot, credit notes, paid, owed after, and the cost in the range.
function vendors(db, { from, to }) {
  const entries = db.since('Transactions', from).filter((e) => counts(e) && e.date >= from && e.date <= to);
  const rows = suppliersOf(db, 'vendor').map((v) => {
    const lines = supplierLines(db, v.id);
    const k = (kind) => sum(entries.filter((e) => e.party_id === v.id && e.kind === kind), (e) => e.amount);
    const credit = k('vendor_purchase_credit');
    const spot = k('vendor_purchase_paid');
    const notes = k('vendor_credit_note');
    return [v.name, owedOn(v, lines, addDays(from, -1)), credit, spot, notes, k('vendor_payment'), owedOn(v, lines, to), r2(credit + spot - notes)];
  }).filter((r) => r.slice(1).some(Boolean));
  const col = (i) => sum(rows, (r) => r[i]);
  return {
    title: 'rep.title.vendors',
    sub: [rangeText(from, to)],
    blocks: [table([['rep.col.vendor'], ['rep.col.before', 'money'], ['rep.col.on_credit', 'money'], ['rep.col.on_spot', 'money'], ['rep.col.credit_notes', 'money'],
      ['rep.col.paid', 'money'], ['rep.col.after', 'money'], ['rep.col.cost', 'money']], rows, rows.length ? [t('rep.col.total'), ...[1, 2, 3, 4, 5, 6, 7].map(col)] : null)],
  };
}

function vendorStatement(db, { party_id: id, from, to }) {
  const v = db.get('Suppliers', id);
  const names = lookups(db);
  const entries = db.since('Transactions', from).filter((e) => counts(e) && e.party_id === id && e.date >= from && e.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
  const lines = supplierLines(db, id);
  const start = owedOn(v, lines, addDays(from, -1));
  let running = start;
  const rows = entries.map((e) => {
    running = r2(running + (lines.find((l) => l.id === e.id) || { amount: 0 }).amount);
    return [d(e.date), t(KINDS[e.kind].label), e.ref || '', e.note || '', (names.get(e.account_id) || {}).name || '', e.amount, running];
  });
  const k = (kind) => sum(entries.filter((e) => e.kind === kind), (e) => e.amount);
  return {
    title: 'rep.title.vendor_statement',
    sub: [t('rep.to_party', { name: v.name }), rangeText(from, to)],
    blocks: [
      table([['rep.col.date'], ['rep.col.kind'], ['rep.col.bill'], ['rep.col.note'], ['rep.col.account'], ['rep.col.amount', 'money'], ['rep.col.owed', 'money']],
        [['', t('rep.owed_start'), '', '', '', '', start], ...rows]),
      section('rep.account'),
      kv([['rep.owed_start', start], ['rep.on_credit', k('vendor_purchase_credit')], ['rep.credit_notes', -k('vendor_credit_note')], ['rep.less_paid', -k('vendor_payment')],
        ['rep.owed_end', owedOn(v, lines, to), true], ['rep.on_spot', k('vendor_purchase_paid')]]),
      sign('rep.sign_for_shop', 'rep.sign_vendor'),
    ],
  };
}

// What the shop owes, group by group: owed at the start + new − paid −
// other = owed at the end, each worked out on its own so a line that
// doesn't add up shows.
function payables(db, { from, to }) {
  const before = addDays(from, -1);
  const groups = [];
  const p = planner(db);
  // Shareholders' own staff records are in their group, as in the month's figures.
  groups.push(['rep.pay.staff', salaried(db).map((x) => {
    const f = staffPayFigures(db, x, from, to, p);
    return [x.name, f.start, f.earned, f.paid, f.other, f.end];
  })]);
  const startS = statements(db, before);
  groups.push(['rep.pay.shareholders', statements(db, to).map((x, i) => {
    const b = startS[i];
    return [x.name, b.owed_to_them, r2(x.salary + x.profit + x.interest_earned + x.buyout - b.salary - b.profit - b.interest_earned - b.buyout),
      r2(x.salary_paid + x.profit_paid + x.withdrawn - b.salary_paid - b.profit_paid - b.withdrawn),
      r2(x.dues_taken + x.deducted - b.dues_taken - b.deducted), x.owed_to_them];
  })]);
  for (const [kind, title, paidKind] of [['vendor', 'rep.pay.vendors', 'vendor_payment'], ['publisher', 'rep.pay.publishers', 'publisher_payment']]) {
    groups.push([title, suppliersOf(db, kind).map((x) => {
      const lines = supplierLines(db, x.id);
      const inP = between(lines, from, to);
      const paid = -sum(inP.filter((l) => l.kind === paidKind), (l) => l.amount);
      return [x.name, owedOn(x, lines, before), sum(inP.filter((l) => l.amount > 0), (l) => l.amount), paid,
        r2(-sum(inP.filter((l) => l.amount < 0), (l) => l.amount) - paid), owedOn(x, lines, to)];
    })]);
  }
  const off = [];
  const blocks = [note(t('rep.payables_note'))];
  for (const [title, all] of groups) {
    const rows = all.filter((r) => r.slice(1).some(Boolean));
    if (!rows.length) continue;
    for (const r of rows) if (Math.abs(r[1] + r[2] - r[3] - r[4] - r[5]) > 0.5) off.push(r[0]);
    const col = (i) => sum(rows, (r) => r[i]);
    blocks.push(section(title), table([['rep.col.name'], ['rep.col.before', 'money'], ['rep.col.new', 'money'], ['rep.col.paid', 'money'], ['rep.col.other', 'money'], ['rep.col.after', 'money']],
      rows, [t('rep.col.total'), ...[1, 2, 3, 4, 5].map(col)]));
  }
  blocks.push(note(off.length ? t('rep.payables_off', { names: off.join(', ') }) : t('rep.payables_ok')));
  return { title: 'rep.title.payables', sub: [rangeText(from, to)], blocks };
}

// ---- Utility bills -------------------------------------------------------------------

// Each utility bill entered in the range (by its date), by utility then
// the month it is for: units, cost, cost per unit and the change in cost
// from that utility's bill before it.
function utilities(db, { from, to }) {
  const bills = db.all('Transactions').filter((e) => counts(e) && e.kind === 'expense' && e.details && e.details.utility)
    .sort((a, b) => (a.details.utility.month < b.details.utility.month ? -1 : 1));
  const before = new Map();
  const rows = [];
  for (const e of bills) {
    const u = e.details.utility;
    const prev = before.get(u.kind);
    before.set(u.kind, e.amount);
    if (e.date < from || e.date > to) continue;
    rows.push({
      kind: u.kind,
      cells: [t(UTILITIES[u.kind].label), { mo: u.month }, u.units === null ? '' : n(u.units), e.amount, u.units ? dec2(e.amount / u.units) : '', prev ? dec2(((e.amount - prev) / prev) * 100) : ''],
    });
  }
  rows.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return {
    title: 'rep.title.utilities',
    sub: [rangeText(from, to)],
    blocks: rows.length ? [table([['rep.col.utility'], ['rep.col.bill_month'], ['rep.col.units', 'count'], ['rep.col.amount', 'money'], ['rep.col.per_unit', 'money'], ['rep.col.change', 'percent']],
      rows.map((r) => r.cells), [t('rep.col.total'), '', '', sum(rows, (r) => r.cells[3]), '', ''])] : [note(t('rep.no_utilities'))],
  };
}

// Events: income, cost and result. One row for each of the shop's events in
// the dates (by the event's day), as its own page counts it: places
// registered, confirmed and came; collected from registrations, other
// money in and costs marked "For event", refunds; and what it made (a loss
// is a minus).
function eventsResult(db, { from, to }) {
  const rows = eventsInDates(db, from, to);
  const cells = (x) => [x.collected, x.other, x.refunded, x.spent, x.result];
  const places = (x) => [n(x.places.registered), n(x.places.confirmed), n(x.places.came)];
  const all = { places: { registered: sum(rows, (x) => x.places.registered), confirmed: sum(rows, (x) => x.places.confirmed), came: sum(rows, (x) => x.places.came) },
    collected: sum(rows, (x) => x.collected), other: sum(rows, (x) => x.other), refunded: sum(rows, (x) => x.refunded), spent: sum(rows, (x) => x.spent), result: sum(rows, (x) => x.result) };
  return {
    title: 'rep.title.events_result',
    sub: [rangeText(from, to)],
    blocks: rows.length ? [table([['rep.col.date'], ['rep.col.event'], ['rep.col.event_type'], ['rep.col.registered', 'count'], ['rep.col.confirmed', 'count'], ['rep.col.came', 'count'],
      ['rep.col.collected', 'money'], ['rep.col.other_in', 'money'], ['rep.col.refunded', 'money'], ['rep.col.spent', 'money'], ['rep.col.result', 'money']],
    rows.map((x) => [d(x.date), s(x.title), s(x.type), ...places(x), ...cells(x)]), [t('rep.col.total'), '', '', ...places(all), ...cells(all)]),
    note(t('rep.events_note'))] : [note(t('rep.no_events'))],
  };
}

// ---- Books (rulebook M71) and requisitions (M65) ----------------------------

const MOVE = {
  receive: 'books.move.receive', sale: 'books.move.sale', damaged: 'books.move.damaged', lost: 'books.move.lost', found: 'books.move.found',
  fewer: 'books.move.fewer', customer_return: 'books.move.customer_return', returned: 'books.move.returned', count: 'books.move.count', opening: 'books.move.opening',
};
// Stock changes that aren't buying or selling: what was found missing or extra.
const DISCREPANCY = ['count', 'lost', 'found', 'fewer', 'damaged'];

const activeMoves = (db, to) => db.all('Stock_Movements').filter((m) => m.status === 'active' && m.date <= to);

// Stock on a day, by title and printed price and by publisher, at cost.
function bookStock(db, { date }) {
  const costs = bookCosts(db);
  const pubs = new Map(db.all('Suppliers').map((x) => [x.id, x.name]));
  const byPrice = stockByPrice(db, date);
  const titles = db.all('Books').flatMap((b) => [...(byPrice.get(b.id) || [])].filter(([, qty]) => qty).sort((x, y) => x[0] - y[0]).map(([price, qty]) => ({
    pub: pubs.get(b.publisher_id) || '', book: b.id,
    cells: [s(b.title), s(pubs.get(b.publisher_id) || ''), price, n(qty), costs.get(b.id) || 0, r2(qty * (costs.get(b.id) || 0))],
  }))).sort((a, b) => a.pub.localeCompare(b.pub) || a.cells[0].s.localeCompare(b.cells[0].s));
  const byPub = new Map();
  for (const x of titles) {
    const row = byPub.get(x.pub) || { titles: new Set(), copies: 0, value: 0 };
    byPub.set(x.pub, { titles: row.titles.add(x.book), copies: row.copies + x.cells[3].n, value: r2(row.value + x.cells[5]) });
  }
  const pubRows = [...byPub].map(([name, v]) => [s(name), n(v.titles.size), n(v.copies), v.value]);
  return {
    title: 'rep.title.book_stock',
    sub: [t('rep.on_day', { date: d(date) })],
    blocks: titles.length ? [
      section('rep.by_publisher'),
      table([['rep.col.publisher'], ['rep.col.titles', 'count'], ['rep.col.copies', 'count'], ['rep.col.value', 'money']], pubRows,
        [t('rep.col.total'), n(sum(pubRows, (r) => r[1].n)), n(sum(pubRows, (r) => r[2].n)), sum(pubRows, (r) => r[3])]),
      section('rep.by_title'),
      table([['rep.col.title'], ['rep.col.publisher'], ['rep.col.printed_price', 'money'], ['rep.col.copies', 'count'], ['rep.col.unit_cost', 'money'], ['rep.col.value', 'money']], titles.map((x) => x.cells),
        [t('rep.col.total'), '', '', n(sum(titles, (x) => x.cells[3].n)), '', sum(titles, (x) => x.cells[5])]),
      note(t('rep.stock_note')),
    ] : [note(t('rep.no_stock'))],
  };
}

// Copies found missing or extra in a range (stock-takes, lost, found,
// fewer, damaged), title by title, at cost.
function bookDiscrepancies(db, { from, to }) {
  const costs = bookCosts(db);
  const books = new Map(db.all('Books').map((b) => [b.id, b]));
  const byTitle = new Map();
  for (const m of db.all('Stock_Movements')) {
    if (m.status !== 'active' || !DISCREPANCY.includes(m.kind) || m.date < from || m.date > to) continue;
    const row = byTitle.get(m.book_id) || { less: 0, more: 0 };
    if (m.qty < 0) row.less -= m.qty;
    else row.more += m.qty;
    byTitle.set(m.book_id, row);
  }
  const rows = [...byTitle].map(([id, v]) => {
    const cost = costs.get(id) || 0;
    return [s((books.get(id) || { title: '' }).title), n(v.less), n(v.more), r2((v.more - v.less) * cost)];
  }).sort((a, b) => a[3] - b[3]);
  return {
    title: 'rep.title.book_discrepancies',
    sub: [rangeText(from, to)],
    blocks: rows.length ? [table([['rep.col.title'], ['rep.col.fewer', 'count'], ['rep.col.more', 'count'], ['rep.col.value', 'money']], rows,
      [t('rep.col.total'), n(sum(rows, (r) => r[1].n)), n(sum(rows, (r) => r[2].n)), sum(rows, (r) => r[3])])] : [note(t('rep.no_discrepancies'))],
  };
}

// Every stock movement in a range, day by day.
function bookMovements(db, { from, to }) {
  const books = new Map(db.all('Books').map((b) => [b.id, b.title]));
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const rows = db.since('Stock_Movements', from).filter((m) => m.status === 'active' && m.date >= from && m.date <= to)
    .sort((a, b) => (a.date === b.date ? a._row - b._row : a.date < b.date ? -1 : 1))
    .map((m) => [d(m.date), s(books.get(m.book_id) || ''), t(MOVE[m.kind] || m.kind), n(m.qty), s(m.reason || ''), s(users.get(m.entered_by) || '')]);
  return {
    title: 'rep.title.book_movements',
    sub: [rangeText(from, to)],
    blocks: rows.length ? [table([['rep.col.date'], ['rep.col.title'], ['rep.col.kind'], ['rep.col.copies', 'count'], ['rep.col.reason'], ['rep.col.by']], rows)] : [note(t('rep.no_movements'))],
  };
}

// Titles out of stock or low (at their own level or the shop's) on a day.
function bookLow(db, { date }) {
  const pubs = new Map(db.all('Suppliers').map((x) => [x.id, x.name]));
  const shopLow = setting(db, 'books.low_stock');
  const onHand = new Map();
  const sold = new Map();
  for (const m of activeMoves(db, date)) {
    onHand.set(m.book_id, (onHand.get(m.book_id) || 0) + m.qty);
    if (m.kind === 'sale' && m.date > (sold.get(m.book_id) || '')) sold.set(m.book_id, m.date);
  }
  const rows = db.all('Books').filter((b) => b.status === 'active' && (onHand.get(b.id) || 0) <= (b.low_stock ?? shopLow))
    .map((b) => [s(b.title), s(pubs.get(b.publisher_id) || ''), n(onHand.get(b.id) || 0), n(b.low_stock ?? shopLow), sold.get(b.id) ? d(sold.get(b.id)) : ''])
    .sort((a, b) => a[2].n - b[2].n || a[0].s.localeCompare(b[0].s));
  return {
    title: 'rep.title.book_low',
    sub: [t('rep.on_day', { date: d(date) })],
    blocks: rows.length ? [table([['rep.col.title'], ['rep.col.publisher'], ['rep.col.on_hand', 'count'], ['rep.col.low_level', 'count'], ['rep.col.last_sold']], rows)] : [note(t('rep.no_low'))],
  };
}

// How well each title sells over a range (30 to 730 days): copies, copies
// per 30 days, and its forecast a week now.
function bookSelling(db, range) {
  const { to } = range;
  const asked = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / 86400000 + 1;
  const days = Math.min(730, Math.max(30, asked));
  const from = addDays(to, 1 - days);
  const pubs = new Map(db.all('Suppliers').map((x) => [x.id, x.name]));
  const sales = new Map();
  const onHand = new Map();
  for (const m of db.all('Stock_Movements')) {
    if (m.status !== 'active') continue;
    onHand.set(m.book_id, (onHand.get(m.book_id) || 0) + m.qty);
    if (m.kind === 'sale' && m.date <= to) {
      if (!sales.has(m.book_id)) sales.set(m.book_id, []);
      sales.get(m.book_id).push({ date: m.date, qty: -m.qty });
    }
  }
  const rows = db.all('Books').map((b) => {
    const all = sales.get(b.id) || [];
    const copies = all.filter((x) => x.date >= from).reduce((acc, x) => acc + x.qty, 0);
    const weekly = forecast(all, to);
    return [s(b.title), s(pubs.get(b.publisher_id) || ''), n(copies), dec2((copies / days) * 30), weekly === null ? '' : dec2(weekly), n(onHand.get(b.id) || 0)];
  }).filter((r) => r[2].n).sort((a, b) => b[2].n - a[2].n);
  return {
    title: 'rep.title.book_selling',
    sub: [rangeText(from, to)],
    blocks: rows.length ? [table([['rep.col.title'], ['rep.col.publisher'], ['rep.col.copies', 'count'], ['rep.col.per_30_days', 'number'], ['rep.col.forecast_week', 'number'], ['rep.col.on_hand', 'count']], rows),
      note(t('rep.selling_note'))] : [note(t('rep.no_sales'))],
  };
}

// Requisitions sent in a range: ordered against received, and what is
// still expected.
function requisitions(db, { from, to }) {
  const pubs = new Map(db.all('Suppliers').map((x) => [x.id, x.name]));
  const sent = db.all('Requisitions').filter((r) => r.status !== 'draft' && r.date >= from && r.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
  const qty = (r, f) => r.lines.reduce((acc, l) => acc + (l[f] || 0), 0);
  const rows = sent.map((r) => {
    const outstanding = r.status === 'closed' ? 0 : qty(r, 'qty') - qty(r, 'received') - qty(r, 'cancelled');
    return [s(r.number), d(r.date), s(pubs.get(r.publisher_id) || ''), n(qty(r, 'qty')), n(qty(r, 'received')), n(qty(r, 'cancelled')), n(Math.max(0, outstanding))];
  });
  const waiting = sent.filter((r) => r.status === 'sent' || r.status === 'part').flatMap((r) => r.lines
    .map((l) => ({ l, left: l.qty - (l.received || 0) - (l.cancelled || 0) })).filter((x) => x.left > 0)
    .map((x) => [s(r.number), s(pubs.get(r.publisher_id) || ''), s(x.l.title), n(x.l.qty), n(x.left)]));
  const col = (i) => n(sum(rows, (r) => r[i].n));
  return {
    title: 'rep.title.requisitions',
    sub: [rangeText(from, to)],
    blocks: rows.length ? [
      section('rep.ordered_received'),
      table([['rep.col.number'], ['rep.col.date'], ['rep.col.publisher'], ['rep.col.ordered', 'count'], ['rep.col.received', 'count'], ['rep.col.not_coming', 'count'], ['rep.col.outstanding', 'count']],
        rows, [t('rep.col.total'), '', '', col(3), col(4), col(5), col(6)]),
      section('rep.outstanding'),
      waiting.length ? table([['rep.col.number'], ['rep.col.publisher'], ['rep.col.title'], ['rep.col.ordered', 'count'], ['rep.col.outstanding', 'count']], waiting) : note(t('rep.none_outstanding')),
    ] : [note(t('rep.no_requisitions'))],
  };
}

const BUILD = {
  daily, monthly, shareholders, salary, payroll, loans, dues, all_money: allMoney, books_monthly: booksMonthly, publisher_statement: publisherStatement,
  tracker, vendor_tracker: vendorTracker, vendor_purchases: vendorPurchases, vendors, vendor_statement: vendorStatement, payables, utilities, events_result: eventsResult,
  book_stock: bookStock, book_selling: bookSelling, book_discrepancies: bookDiscrepancies, book_movements: bookMovements, book_low: bookLow, requisitions,
  ...HR_BUILD,
};

// What each report is asked for; left out, a sensible default.
function inputs(db, report, input) {
  const today = dhakaDate(db.now.getTime());
  const kind = REPORTS[report].input;
  // HR: who it is about, then a date or a range.
  if (kind === 'hr_date' || kind === 'hr_range') {
    const narrow = { who: input.who || 'current', department_id: input.department_id || '', designation_id: input.designation_id || '', staff_id: input.staff_id || '' };
    if (kind === 'hr_date') return { date: input.date || today, ...narrow };
    const to = input.to || today;
    const from = input.from || `${to.slice(0, 7)}-01`;
    if (from > to) throw new AppError('VALIDATION', {}, { to: { code: 'val.date_order', params: {} } });
    return { from, to, ...narrow };
  }
  if (kind === 'date') return { date: input.date || today };
  if (kind === 'month') {
    if (input.month) return { month: input.month };
    // The last accounting month that has ended.
    const startDay = monthStarts(db);
    return { month: periodKey(addDays(periodOf(periodKey(today, startDay), startDay).from, -1), startDay) };
  }
  const to = input.to || today;
  const from = input.from || `${to.slice(0, 7)}-01`;
  if (from > to) throw new AppError('VALIDATION', {}, { to: { code: 'val.date_order', params: {} } });
  if (kind === 'range') return { from, to };
  // A publisher's or vendor's: the one asked for, else the first.
  const party = PARTY[kind];
  const chosen = input.party_id ? db.get('Suppliers', input.party_id) : suppliersOf(db, party).find((x) => x.status === 'active');
  if (chosen && chosen.kind !== party) throw new AppError('NOT_FOUND');
  return { party_id: chosen ? chosen.id : '', from, to };
}

const PARTY = { publisher: 'publisher', vendor: 'vendor' };
const TITLES_EMPTY = { publisher: 'rep.title.publisher_statement', vendor: 'rep.title.vendor_statement' };

// A month's report for the month-end files (monthly, shareholders', salary).
export function monthReport(db, report, month) {
  const model = BUILD[report](db, { month });
  return { ...model, title: label(model.title) };
}

// A report's model for what was asked (and what was asked, filled in), for
// a person who may see it.
export function reportModel(ctx, input) {
  const spec = REPORTS[input.report];
  if (!ctx.can(spec.perm)) throw new AppError('FORBIDDEN');
  const asked = inputs(ctx.db, input.report, input);
  const party = PARTY[spec.input];
  // A statement with no publisher or vendor yet says so.
  const model = party && !asked.party_id ? { title: TITLES_EMPTY[party], sub: [], blocks: [note(t('rep.no_party'))] } : BUILD[input.report](ctx.db, { ...asked, overtime: ctx.level === 3 });
  return { asked, model: { ...model, title: label(model.title) } };
}

// Where a report can be emailed: the vendors', publishers' and app users'
// addresses.
function addresses(db) {
  const suppliers = db.all('Suppliers').filter((s) => s.status === 'active').map((s) => ({ name: s.name, email: s.email }));
  const users = db.all('Users').filter((u) => u.status === 'active').map((u) => ({ name: u.display_name, email: personalSettings(db, u)['notify.email'] }));
  return [...suppliers, ...users].filter((x) => x.email).sort((a, b) => a.name.localeCompare(b.name));
}

function get(ctx, input) {
  const { asked, model } = reportModel(ctx, input);
  const spec = REPORTS[input.report];
  const party = PARTY[spec.input];
  return {
    report: input.report, input: asked, model, addresses: addresses(ctx.db),
    choices: party ? suppliersOf(ctx.db, party).map((x) => ({ id: x.id, name: x.name })) : [],
    ...(spec.input.startsWith('hr_') ? { hr: hrChoices(ctx.db) } : {}),
  };
}

export const REPORT_HANDLERS = {
  'reports.get': get,
};
