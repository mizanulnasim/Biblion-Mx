// The worked examples of the pre-deployment audit (docs/AUDIT_PHASE1.md,
// section 2), each on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { shop, setSettings } from './shop.mjs';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { earnedLeave } from '../../shared/hr/leave.js';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const lastMonth = () => { const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// A shop from 200 days ago, calendar months, only Karim on a salary.
function base() {
  const s = shop();
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) if (h.id !== s.ids.karim) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  return s;
}
const statement = (s, name = 'Karim') => s.call(s.owner, 'shareholders.view').data.statements.find((y) => y.name === name);

test('H1: a shareholder\'s salary deduction lowers the advance and what he is owed', () => {
  const s = base();
  s.call(s.owner, 'setup.shareholder.save', { ...s.call(s.owner, 'setup.money').data.shareholders.find((h) => h.id === s.ids.karim), opening_owed: 10000 });
  const save = (f) => s.call(s.owner, 'money.save', { date: today(), party_id: s.ids.karim, ...f }).data.status;
  assert.equal(save({ kind: 'shareholder_advance', amount: 5000, account_id: s.ids.cash }), 'saved');
  assert.deepEqual([statement(s).owed_to_them, statement(s).owes_business, statement(s).settle], [10000, 5000, 5000]);
  assert.equal(save({ kind: 'shareholder_deduction', amount: 5000 }), 'saved');
  assert.deepEqual([statement(s).owed_to_them, statement(s).owes_business, statement(s).settle], [5000, 0, 5000]);
});

test('M5: what a shareholder took on due is in what he owes the business', () => {
  const s = base();
  const contact = s.call(s.owner, 'setup.contact.save', { name: 'Karim (due)', status: 'active', shareholder_id: s.ids.karim }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'due_taken', date: today(), amount: 2500, party_id: contact });
  assert.deepEqual([statement(s).owes_business, statement(s).settle], [2500, -2500]);
});

test('H2: a leaver\'s statement counts the buyout once', () => {
  const s = base();
  const post = (token, action, payload, reauth) => s.server.post({ action, payload, token, op_id: crypto.randomUUID(), contract: 1, reauth });
  s.call(s.owner, 'users.save', { display_name: 'Owner2', username: 'owner2', role_id: 'ROL-OWNER', status: 'active', password: 'temp-owner2-1' });
  const first = post(null, 'auth.login', { username: 'owner2', password: 'temp-owner2-1' }).data.data.token;
  post(first, 'auth.first_password', { next: 'owner2-pass' }, 'temp-owner2-1');
  const second = post(null, 'auth.login', { username: 'owner2', password: 'owner2-pass' }).data.data.token;
  const nadia = s.call(s.owner, 'setup.shareholder.save', { name: 'Nadia', status: 'active', salary: 0 }).data.record_id;
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: nadia, percent: 50 }] });
  const proposal = s.call(s.owner, 'shares.change.propose', { kind: 'leave', shareholder_id: s.ids.karim, date: today(), shares: [{ shareholder_id: nadia, percent: 100 }], buyout_how: 'now', buyout_amount: 100000 }).data.record_id;
  assert.equal(post(second, 'shares.change.confirm', { id: proposal }, 'owner2-pass').data.status, 'saved');
  const { settlement } = s.call(s.owner, 'shares.changes').data.items[0];
  // The statement's total is settle + buyout.
  assert.equal(settlement.settle + settlement.buyout, 100000);
  assert.equal(statement(s).owed_to_them, 100000);
});

test('H3: the month\'s start day, changed after a month is closed, counts no day twice', () => {
  const s = shop();
  setSettings(s, 'payroll', { 'food.rates': [{ from: '2000-01-01', amount: 0 }] });
  s.call(s.owner, 'start.date.save', { start_date: '2026-10-11' });
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) if (h.id !== s.ids.karim) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  s.state.now = Date.parse('2026-12-20T12:00:00+06:00');
  s.call(s.owner, 'money.save', { kind: 'income', date: '2026-11-05', amount: 10000, account_id: s.ids.cash });
  assert.equal(s.call(s.owner, 'month.close', { month: '2026-10', skip_reason: 'Test' }).data.status, 'saved');
  // Asked first, with the month that runs short; then saved.
  const all = Object.fromEntries(s.call(s.owner, 'settings.view').data.areas.payroll.map((x) => [x.key, x.value]));
  const ask = s.call(s.owner, 'settings.payroll.save', { ...all, 'accounting.month_start_day': 1 }).data;
  assert.deepEqual([ask.status, ask.prompt], ['needs_input', { month: '2026-11', from: '2026-11-11', to: '2026-11-30' }]);
  assert.equal(s.call(s.owner, 'settings.payroll.save', { ...all, 'accounting.month_start_day': 1, month_start_ok: true }).data.status, 'saved');
  const view = s.call(s.owner, 'month.view', { month: '2026-11' }).data.figures;
  assert.deepEqual([view.period_from, view.period_to, view.other_income], ['2026-11-11', '2026-11-30', 0]);
  assert.equal(s.call(s.owner, 'month.close', { month: '2026-11', skip_reason: 'Test' }).data.status, 'saved');
  assert.equal(statement(s).profit, 10000 + view.profit);
  const december = s.call(s.owner, 'month.view', { month: '2026-12' }).data.figures;
  assert.deepEqual([december.period_from, december.period_to], ['2026-12-01', '2026-12-31']);
});

test('H3: months with a changed start day join end to end, either way', () => {
  for (const [from, to] of [[11, 1], [1, 11], [28, 5], [5, 28]]) {
    const starts = [{ after: '', day: from }, { after: '2026-11', day: to }];
    let day = periodOf('2026-09', starts).from;
    for (const key of ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02']) {
      const p = periodOf(key, starts);
      assert.equal(p.from, day, `${from}→${to} ${key}`);
      assert.equal(periodKey(p.from, starts), key);
      assert.equal(periodKey(p.to, starts), key);
      day = plus(p.to, 1);
    }
  }
});

test('H4: a punch-out after midnight closes the day it started', () => {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const sumi = s.call(s.owner, 'staff.save', { reason: 'Test', status: 'active', work_start: '15:00', work_end: '23:00', days_off: [], name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id, joined_on: '2026-01-01', salary: 12000 }).data.record_id;
  const punch = (type, local) => {
    s.state.now = Date.parse(`${local}+06:00`);
    return s.call(s.staff, 'attendance.punch', { type, device_ts: new Date(s.state.now).toISOString(), lat: null, lng: null, accuracy: null }).data;
  };
  assert.equal(punch('in', '2026-12-02T15:00:00').status, 'saved');
  assert.equal(punch('out', '2026-12-03T00:20:00').status, 'saved');
  s.state.now = Date.parse('2026-12-03T10:00:00+06:00');
  const days = s.call(s.owner, 'attendance.staff', { staff_id: sumi, month: '2026-12' }).data.days;
  const second = days.find((d) => d.date === '2026-12-02');
  assert.equal(second.worked_min, 560);
  assert.notEqual(second.state, 'incomplete');
  // The next day starts afresh.
  assert.equal(punch('in', '2026-12-03T15:00:00').status, 'saved');
});

const addStaff = (s, f) => s.call(s.owner, 'staff.save', { reason: 'Test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], ...f }).data.record_id;

test('M1, M8: an advance taken back from pay settles the month; the payables report adds up', () => {
  const s = base();
  const sumi = addStaff(s, { name: 'Sumi', joined_on: plus(today(), -200), salary: 12000 });
  const month = lastMonth();
  const pay = (f) => s.call(s.owner, 'money.save', { date: today(), account_id: s.ids.cash, party_id: sumi, ...f }).data;
  pay({ kind: 'staff_advance', amount: 3000, date: `${month}-05` });
  const { net } = s.call(s.owner, 'payroll.issue', { staff_id: sumi, month, unpaid_absent_days: 0 }).data.data;
  pay({ kind: 'staff_deduction', amount: 3000 });
  pay({ kind: 'salary_paid', amount: net - 3000, period: month });
  const row = s.call(s.owner, 'payroll.month', { month }).data.rows.find((x) => x.staff.name === 'Sumi');
  assert.deepEqual([row.paid, row.to_pay, row.overdue, row.account.owed, row.account.advance], [net, 0, false, 0, 0]);
  assert.equal(s.call(s.owner, 'month.view', { month }).data.steps.find((x) => x.id === 'salaries').state, 'done');
  pay({ kind: 'salary_adjustment', amount: 500, direction: 'in', period: month, date: `${month}-20` });
  const blocks = s.call(s.owner, 'reports.get', { report: 'payables', from: `${month}-01`, to: today() }).data.model.blocks;
  assert.ok(!blocks.some((b) => b.kind === 'note' && /payables_off|Sumi/.test(JSON.stringify(b))));
});

test('M3, M4, M5: a leaver has no absences after the last day, leave earned to it, and dues taken off', () => {
  const s = base();
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -400) });
  const sumi = addStaff(s, { name: 'Sumi', joined_on: plus(today(), -400), salary: 12000 });
  const confirmed = plus(today(), -300);
  s.call(s.owner, 'staff.probation', { id: sumi, decision: 'confirm', on: confirmed });
  const month = lastMonth();
  const last = `${month}-10`;
  const contact = s.call(s.owner, 'setup.contact.save', { name: 'Sumi (due)', status: 'active', staff_id: sumi }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'due_taken', date: `${month}-03`, amount: 800, party_id: contact });
  const sep = s.call(s.owner, 'separation.submit', { staff_id: sumi, kind: 'termination', notice_date: plus(last, -30), last_day: last, reason: 'Test' }).data.record_id;
  const fig = s.call(s.owner, 'separation.settlement', { id: sep }).data.figures;
  assert.equal(fig.unused_leave, earnedLeave({ start: confirmed, as_of: last, rate: 1.5, timing: 'calendar_month', partial: 'prorate_days' }));
  assert.equal(fig.dues, 800);
  assert.equal(fig.final, fig.owed + fig.leave_pay - fig.notice_cut + fig.adjust_total - fig.advance - 800);
  const slip = s.call(s.owner, 'payroll.month', { month }).data.rows.find((x) => x.staff.name === 'Sumi').slip;
  assert.equal(slip.employed_days, 10);
  assert.ok(slip.absent_days <= 10);
});

test('M2: a copy a customer brings back is no longer a cost or owed to its publisher', () => {
  const s = base();
  const id = (r) => r.data.record_id;
  const pub = id(s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'publisher', name: 'Kathgolap', commission: 25, sell_discount: 10, pays_on: 'sale' }));
  const book = id(s.call(s.owner, 'books.save', { title: 'Padma', author: 'M', publisher_id: pub, printed_price: 400, status: 'active' }));
  const month = lastMonth();
  s.call(s.owner, 'books.delivery.save', { date: `${month}-02`, publisher_id: pub, challan: 'C1', lines: [{ book_id: book, printed_price: 400, qty: 10 }] });
  const sell = (date) => s.call(s.owner, 'books.sales.save', { date, lines: [{ book_id: book, qty: 1, amount: 360 }] });
  const now = () => [s.call(s.owner, 'month.view', { month }).data.figures.book_cost, s.call(s.owner, 'suppliers.list', {}).data.items.find((x) => x.id === pub).owed];
  sell(`${month}-05`);
  assert.deepEqual(now(), [300, 300]);
  assert.equal(s.call(s.owner, 'books.return', { date: `${month}-06`, book_id: book, qty: 1, amount: 360, refund: 'cash', account_id: s.ids.cash, reason: 'Changed mind' }).data.status, 'saved');
  assert.deepEqual(now(), [0, 0]);
  sell(`${month}-07`);
  assert.deepEqual(now(), [300, 300]);
});

test('M9: count corrections net at cost, and the month and the books report agree', () => {
  const s = base();
  const id = (r) => r.data.record_id;
  const pub = id(s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'publisher', name: 'Kathgolap', commission: 25, pays_on: 'delivery' }));
  const a = id(s.call(s.owner, 'books.save', { title: 'A', author: 'M', publisher_id: pub, printed_price: 400, status: 'active' }));
  const b = id(s.call(s.owner, 'books.save', { title: 'B', author: 'M', publisher_id: pub, printed_price: 400, status: 'active' }));
  const month = lastMonth();
  s.call(s.owner, 'books.delivery.save', { date: `${month}-02`, publisher_id: pub, challan: 'C1', lines: [{ book_id: a, printed_price: 400, qty: 10 }, { book_id: b, printed_price: 400, qty: 10 }] });
  s.call(s.owner, 'books.adjust', { book_id: a, date: `${month}-09`, kind: 'fewer', qty: 2, reason: 'Stock-take' });
  s.call(s.owner, 'books.adjust', { book_id: b, date: `${month}-09`, kind: 'found', qty: 2, reason: 'Stock-take' });
  assert.equal(s.call(s.owner, 'month.view', { month }).data.figures.book_cost, 0);
  const rows = s.call(s.owner, 'reports.get', { report: 'books_monthly', month }).data.model.blocks[1].rows;
  assert.equal(rows.find((r) => r.label.t === 'rep.cost_lost').value, 0);
  // Two fewer on their own are a cost in both.
  s.call(s.owner, 'books.adjust', { book_id: a, date: `${month}-10`, kind: 'fewer', qty: 2, reason: 'Stock-take' });
  assert.equal(s.call(s.owner, 'month.view', { month }).data.figures.book_cost, 600);
  assert.equal(s.call(s.owner, 'reports.get', { report: 'books_monthly', month }).data.model.blocks[1].rows.find((r) => r.label.t === 'rep.cost_lost').value, 600);
});

test('M6: a cancelled purchase\'s café stock no longer counts as received or used', () => {
  const s = base();
  const vendor = s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'vendor', name: 'Bakery' }).data.record_id;
  const item = s.call(s.owner, 'cafe.item.save', { name: 'Brownie', kind: 'stock', unit: 'pc', status: 'active' }).data.record_id;
  s.call(s.owner, 'cafe.count.save', { date: plus(today(), -3), lines: [{ item_id: item, counted: 0 }] });
  const buy = s.call(s.owner, 'money.save', { kind: 'vendor_purchase_paid', date: plus(today(), -2), amount: 1000, account_id: s.ids.cash, party_id: vendor, items: [{ item_id: item, qty: 10, rate: 100 }] }).data.record_id;
  s.call(s.owner, 'cafe.count.save', { date: plus(today(), -1), lines: [{ item_id: item, counted: 0 }] });
  const line = () => s.call(s.owner, 'cafe.count.get', { date: plus(today(), -1) }).data.lines[0];
  assert.deepEqual([line().received, line().used], [10, 10]);
  assert.equal(s.call(s.owner, 'money.cancel', { id: buy, reason: 'Entered by mistake' }).data.status, 'saved');
  assert.deepEqual([line().received, line().used], [0, 0]);
});

test('M7: a drawer entry dated on a day after its shift shows in the day\'s cash step and the data check', () => {
  const s = base();
  const day = plus(today(), -1);
  assert.equal(s.call(s.owner, 'shift.save', { date: day, net_sales: 5000, cash: 5000, actual_cash: 6000 }).data.status, 'saved');
  const cash = () => s.call(s.owner, 'closing.day', { date: day }).data.steps.find((x) => x.id === 'cash');
  assert.equal(cash().state, 'done');
  s.call(s.owner, 'money.save', { kind: 'expense', date: day, amount: 500, account_id: s.ids.cash, category_id: s.ids.milk });
  assert.deepEqual([cash().state, cash().params], ['warn', { amount: 500, short: false }]);
});

test('Whole Taka: an amount is rounded when entered; shares add up to the profit; a challan with "Less" totals its bill', () => {
  const s = base();
  const add = (name) => s.call(s.owner, 'setup.shareholder.save', { name, status: 'active', salary: 0 }).data.record_id;
  const [a, b] = [add('A'), add('B')];
  const month = lastMonth();
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 33.33 }, { shareholder_id: a, percent: 33.33 }, { shareholder_id: b, percent: 33.34 }] });
  const income = s.call(s.owner, 'money.save', { kind: 'income', date: `${month}-05`, amount: 100000.5, account_id: s.ids.cash }).data.record_id;
  assert.equal(s.call(s.owner, 'money.get', { id: income }).data.entry.amount, 100001);
  const total = (f) => f.shares.reduce((t, x) => t + x.amount, 0);
  let f = s.call(s.owner, 'month.view', { month }).data.figures;
  assert.ok(f.shares.every((x) => Number.isInteger(x.amount)));
  assert.equal(total(f), f.shareable);
  // A change of shares mid-month: split by days, still adding up.
  s.call(s.owner, 'shareholders.shares.save', { from: `${month}-08`, shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: a, percent: 25 }, { shareholder_id: b, percent: 25 }] });
  f = s.call(s.owner, 'month.view', { month }).data.figures;
  assert.equal(total(f), f.shareable);
  // 30 copies at Tk 100 with Less 1,000: the bill is Tk 2,000.
  const id = (r) => r.data.record_id;
  const pub = id(s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'publisher', name: 'Kathgolap', commission: 25, pays_on: 'delivery' }));
  const book = id(s.call(s.owner, 'books.save', { title: 'Padma', author: 'M', publisher_id: pub, printed_price: 100, status: 'active' }));
  const delivery = s.call(s.owner, 'books.delivery.save', { date: `${month}-02`, publisher_id: pub, challan: 'C1', less: 1000, accept_prices: true, lines: [{ book_id: book, printed_price: 100, qty: 30 }] }).data;
  assert.equal(delivery.status, 'saved');
  assert.equal(s.call(s.owner, 'suppliers.list', {}).data.items.find((x) => x.id === pub).owed, 2000);
});

test('L4: an event repeated each month from the 31st keeps to the month\'s end', async () => {
  const { addMonths } = await import('../../shared/money/terms.js');
  assert.deepEqual([1, 2, 3].map((n) => addMonths('2027-01-31', n)), ['2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(addMonths('2026-12-02', -4), '2026-08-02');
});

test('L11: an amount typed by hand in the sheet in Bangla digits is still read as a number', () => {
  const s = base();
  const id = s.call(s.owner, 'money.save', { kind: 'expense', date: today(), amount: 300, account_id: s.ids.cash, category_id: s.ids.milk }).data.record_id;
  const sheet = Object.values(s.state.books).find((b) => b.sheets.Transactions).sheets.Transactions;
  const column = sheet.cells[0].indexOf('amount');
  const row = sheet.cells.findIndex((r) => r && r[0] === id);
  sheet.cells[row][column] = '৫,০০০';
  s.state.props.CACHE_OFF = '1';
  assert.equal(s.call(s.owner, 'money.get', { id }).data.entry.amount, 5000);
});

test('L12: a Loyverse export of days 1–12 only is read in the order that keeps its dates together', async () => {
  const { readReceipts } = await import('../../shared/intake/loyverse.js');
  const csv = (dates) => ['Date,Item,Quantity,Net sales', ...dates.map((d) => `${d},Padma,1,360`)].join('\n');
  // Month first: 3, 4 and 5 December (as day first they would be three months apart).
  assert.deepEqual([readReceipts(csv(['12/3/26', '12/4/26', '12/5/26'])).from, readReceipts(csv(['12/3/26', '12/4/26', '12/5/26'])).to], ['2026-12-03', '2026-12-05']);
  // Day first stays the reading when it keeps them as close.
  assert.equal(readReceipts(csv(['3/12/26', '4/12/26'])).from, '2026-12-03');
});

test('Speed job: every figure is the same before and after a year is archived, with the cache on or off', async () => {
  const s = shop();
  s.call(s.owner, 'start.date.save', { start_date: '2025-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  const vendor = s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'vendor', name: 'Shishir Milk' }).data.record_id;
  const contact = s.call(s.owner, 'setup.contact.save', { name: 'Rana', status: 'active' }).data.record_id;
  const save = (f) => s.call(s.owner, 'money.save', { account_id: s.ids.cash, ...f }).data.status;
  for (let m = 1; m <= 12; m++) {
    const d = `2025-${String(m).padStart(2, '0')}`;
    save({ kind: 'income', date: `${d}-03`, amount: 9000 + m });
    save({ kind: 'expense', date: `${d}-05`, amount: 700 + m, category_id: s.ids.milk });
    s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: `${d}-07`, amount: 300 + m, party_id: vendor, ref: `B-${m}` });
    s.call(s.owner, 'money.save', { kind: 'due_taken', date: `${d}-09`, amount: 50 + m, party_id: contact });
  }
  save({ kind: 'vendor_payment', date: '2025-12-20', amount: 1500, party_id: vendor });
  // Books across the closed year: one publisher paid as copies sell, one on delivery.
  const id = (r) => r.data.record_id;
  const onSale = id(s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'publisher', name: 'Kathgolap', commission: 25, sell_discount: 10, pays_on: 'sale' }));
  const onDelivery = id(s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'publisher', name: 'Kashful Press', commission: 30, pays_on: 'delivery' }));
  const padma = id(s.call(s.owner, 'books.save', { title: 'Padma', author: 'M', publisher_id: onSale, printed_price: 400, status: 'active' }));
  const meghna = id(s.call(s.owner, 'books.save', { title: 'Meghna', author: 'H', publisher_id: onDelivery, printed_price: 250, status: 'active' }));
  s.call(s.owner, 'books.delivery.save', { date: '2025-02-02', publisher_id: onSale, challan: 'C1', lines: [{ book_id: padma, printed_price: 400, qty: 20 }] });
  s.call(s.owner, 'books.delivery.save', { date: '2025-02-03', publisher_id: onDelivery, challan: 'D1', lines: [{ book_id: meghna, printed_price: 250, qty: 15 }] });
  s.call(s.owner, 'books.delivery.save', { date: '2025-09-03', publisher_id: onSale, challan: 'C2', accept_prices: true, lines: [{ book_id: padma, printed_price: 450, qty: 7, unit_cost: 333.33 }] });
  for (const d of ['2025-03-04', '2025-06-11', '2025-11-21']) s.call(s.owner, 'books.sales.save', { date: d, lines: [{ book_id: padma, qty: 3, amount: 1080 }, { book_id: meghna, qty: 1, amount: 250 }] });
  s.call(s.owner, 'books.return', { date: '2025-06-15', book_id: padma, qty: 1, amount: 360, refund: 'cash', account_id: s.ids.cash, reason: 'Changed mind' });
  s.call(s.owner, 'books.adjust', { book_id: meghna, date: '2025-10-09', kind: 'returned', qty: 2, reason: 'Back to the publisher' });
  s.call(s.owner, 'books.sales.save', { date: '2026-01-12', lines: [{ book_id: padma, qty: 2, amount: 720 }] });
  // The café: counts and a purchase in the closed year, a count after it.
  const brownie = id(s.call(s.owner, 'cafe.item.save', { name: 'Brownie', kind: 'stock', unit: 'pc', status: 'active', shelf_life_days: 5 }));
  s.call(s.owner, 'cafe.count.save', { date: '2025-12-20', lines: [{ item_id: brownie, counted: 4 }] });
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_paid', date: '2025-12-22', amount: 1000, account_id: s.ids.cash, party_id: vendor, items: [{ item_id: brownie, qty: 10, rate: 100 }] });
  s.call(s.owner, 'cafe.count.save', { date: '2025-12-28', lines: [{ item_id: brownie, counted: 6, wasted: 1, waste_reason: 'Dropped' }] });
  s.call(s.owner, 'cafe.count.save', { date: '2026-01-05', lines: [{ item_id: brownie, counted: 2 }] });
  save({ kind: 'income', date: '2026-01-10', amount: 4321 });
  // A manager's entry still waiting stays live, and stays on the approval list.
  s.call(s.manager, 'money.save', { kind: 'expense', date: '2025-08-01', amount: 5000, account_id: s.ids.cash, category_id: s.ids.rent });
  for (let m = 1; m <= 12; m++) assert.equal(s.call(s.owner, 'month.close', { month: `2025-${String(m).padStart(2, '0')}`, skip_reason: 'Test' }).data.status, 'saved');
  s.state.now = Date.parse('2026-02-15T12:00:00+06:00');
  // A record's change counter isn't a figure (the hourly job moves it).
  const figures = () => JSON.stringify({
    accounts: s.call(s.owner, 'money.boot').data.accounts.map((a) => [a.name, a.balance]),
    total: s.call(s.owner, 'money.list', { offset: 0, limit: 25 }).data.total,
    statements: s.call(s.owner, 'shareholders.view').data.statements.map((x) => [x.name, x.owed_to_them, x.owes_business, x.settle]),
    month: s.call(s.owner, 'month.view', { month: '2026-01' }).data.figures,
    suppliers: s.call(s.owner, 'suppliers.list', {}).data.items.map((x) => [x.name, x.owed]),
    books: s.call(s.owner, 'books.list', {}).data.items.map((b) => [b.title, b.on_hand, b.cost, b.forecast, b.prices]),
    draft: s.call(s.owner, 'books.boot').data,
    stock: s.call(s.owner, 'reports.get', { report: 'stock_value', date: '2026-02-15' }).data,
    cafe: [s.call(s.owner, 'cafe.count.get', { date: '2026-01-05' }).data, s.call(s.owner, 'cafe.count.get', { date: '2026-02-14' }).data, s.call(s.owner, 'cafe.expiry').data],
    boot: s.call(s.owner, 'money.boot').data,
    dashboard: s.call(s.owner, 'dashboard.get').data,
    home: s.call(s.owner, 'home.view').data,
    day: s.call(s.owner, 'closing.day', { date: '2026-02-14' }).data.steps,
    shift: s.call(s.owner, 'shift.prepare', { date: '2026-02-14' }).data.drawer_before,
    payables: s.call(s.owner, 'reports.get', { report: 'payables', from: '2026-01-01', to: '2026-01-31' }).data.model.blocks,
    waiting: s.call(s.owner, 'notify.count').data.unread,
  }, (key, value) => (key === 'version' || key === 'updated_at' ? undefined : value));
  const before = figures();
  assert.equal(s.server.job().year_archive, 1);
  if (process.env.FIGURES_DUMP) (await import('node:fs')).writeFileSync(process.env.FIGURES_DUMP, JSON.stringify([before, figures()]));
  assert.equal(figures(), before);
  s.state.props.CACHE_OFF = '1';
  assert.equal(figures(), before);
  delete s.state.props.CACHE_OFF;
  // A count saved after the archive follows the closed year's last count.
  assert.equal(s.call(s.owner, 'cafe.count.save', { date: '2026-02-14', lines: [{ item_id: brownie, counted: 1 }] }).data.status, 'saved');
  const line = s.call(s.owner, 'cafe.count.get', { date: '2026-02-14' }).data.lines[0];
  assert.deepEqual([line.before, line.used], [2, 1]);
});

test('Speed job: a long list\'s first page is the same from live rows as from everything', () => {
  const s = shop();
  s.call(s.owner, 'start.date.save', { start_date: '2025-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  s.state.now = Date.parse('2026-02-15T12:00:00+06:00');
  const add = (date, amount) => s.call(s.owner, 'money.save', { kind: 'income', date, amount, account_id: s.ids.cash });
  for (let m = 1; m <= 12; m++) add(`2025-${String(m).padStart(2, '0')}-03`, 100 + m);
  for (let d = 1; d <= 30; d++) add(`2026-01-${String(d).padStart(2, '0')}`, 500 + d);
  for (let m = 1; m <= 12; m++) s.call(s.owner, 'month.close', { month: `2025-${String(m).padStart(2, '0')}`, skip_reason: 'Test' });
  const pages = () => JSON.stringify([0, 25].map((offset) => s.call(s.owner, 'money.list', { offset, limit: 25 }).data).map((p) => [p.total, p.offset, p.items.map((e) => [e.date, e.amount])]));
  const before = pages();
  assert.equal(s.server.job().year_archive, 1);
  // The first page comes from live rows, the second needs the closed year: both as before.
  assert.equal(pages(), before);
  assert.equal(JSON.parse(before)[0][0], 42);
});
