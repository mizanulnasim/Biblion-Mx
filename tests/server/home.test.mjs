// Home by role (home.view): what a shareholder, a manager and a staff
// member each receive, that only those who see the money get money
// figures, and that each figure is the one its own page shows.

import test from 'node:test';
import assert from 'node:assert/strict';
import { homeOf, shop } from './shop.mjs';
import { FAMILIES } from '../../shared/lists/order.js';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (n) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// Sumi (staff) and Rafi (manager) have staff records and work every day;
// the owner has none.
function team() {
  const s = shop();
  s.state.now = Date.parse(`${today()}T12:00:00+06:00`);
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [], joined_on: plus(-400), ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id, salary: 12000 });
  s.ids.rafi = add({ name: 'Rafi', user_id: users.find((u) => u.username === 'manager').id });
  return s;
}

const shift = (s, date, net) => s.call(s.owner, 'shift.save', { date, net_sales: net, books_sales: 0, cash: net, actual_cash: 1000 + net, dues: [] }).data;

test('a shareholder gets the shop now, how today runs, what waits and what is to pay; no punch card without a staff record', () => {
  const s = team();
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.rent });
  const h = homeOf(s, s.owner);
  assert.deepEqual([h.today, h.punch, h.me, h.work], [today(), null, null, []]);
  assert.deepEqual(Object.keys(h.shop).sort(), ['month', 'on_hand', 'owe', 'profit', 'sales']);
  assert.deepEqual([h.running.people.in, h.running.people.of, h.running.people.not_in], [0, 2, ['Rafi', 'Sumi']]);
  assert.deepEqual(Object.keys(h.running.today).sort(), ['cafe', 'closed', 'shift']);
  assert.deepEqual(h.waiting.entries.map((e) => [e.kind, e.amount]), [['expense', 5000]]);
  assert.deepEqual([h.tasks.open, h.tasks.overdue, h.tasks.to_check], [0, 0, 0]);
  assert.deepEqual(Object.keys(h.pay).sort(), ['bills', 'month', 'salaries']);
  assert.ok(h.start > 0);
});

test('a manager gets her punch card, the day\'s jobs in order and what waits for her; a staff member his shift, his star and his leave; neither any money figure', () => {
  const s = team();
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.rent });
  shift(s, plus(-1), 4000);
  const from = plus(20);
  s.call(s.staff, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Exam' });
  const m = homeOf(s, s.manager);
  assert.deepEqual([m.shop, m.pay, m.me], [null, null, null]);
  assert.deepEqual(m.punch.with, ['Sumi']);
  assert.equal(m.punch.tomorrow.kind, 'work');
  assert.deepEqual(m.work.map((w) => w.id), ['papers', 'shift', 'close']);
  assert.deepEqual(m.running.people.not_in, ['Rafi', 'Sumi']);
  // Last night: whether it was closed and the drawer short or over, never by how much.
  assert.deepEqual(m.running.last_night, { date: plus(-1), shift: true, closed: false, drawer: 0 });
  assert.deepEqual(m.waiting.groups.map((g) => [g.kind, g.count, g.items[0].text.t]), [['leave', 1, 'ntf.leave_waiting']]);
  assert.deepEqual([m.waiting.entries, m.waiting.entries_count, m.waiting.mine], [[], 0, 1]);
  assert.deepEqual(Object.keys(m.tasks).sort(), ['open', 'overdue', 'to_check', 'total']);
  const st = homeOf(s, s.staff);
  assert.deepEqual([st.shop, st.pay, st.tasks, st.work, st.running.people, st.running.last_night, st.running.today], [null, null, null, [], null, null, null]);
  assert.deepEqual([st.punch.with, st.punch.no_out], [['Rafi'], null]);
  assert.deepEqual(Object.keys(st.me).sort(), ['leave', 'star']);
  assert.deepEqual([st.waiting.entries, st.waiting.groups, st.waiting.mine, st.start], [[], [], 0, 0]);
  // No cash, sales, profit or owed figure anywhere in either reply.
  for (const reply of [m, st]) assert.doesNotMatch(JSON.stringify(reply), /on_hand|profit|"owe"|"sales"|short_over|salaries"/);
});

test('a day in the last week with a punch in and no punch out is offered for a correction, until one is asked', () => {
  const s = team();
  const at = new Date(Date.parse(`${plus(-1)}T10:00:00+06:00`)).toISOString();
  s.call(s.owner, 'attendance.fix', { staff_id: s.ids.sumi, date: plus(-1), type: 'in', time: '10:00', reason: 'Forgot the phone' });
  const open = homeOf(s, s.staff).punch.no_out;
  assert.deepEqual([open.date, open.punches.map((p) => [p.type, p.at])], [plus(-1), [['in', at]]]);
  s.call(s.staff, 'attendance.fix', { date: plus(-1), type: 'out', time: '18:00', reason: 'Forgot to punch out' });
  assert.equal(homeOf(s, s.staff).punch.no_out, null);
});

test('the shop now: sales and cash as on the Dashboard, profit as on the monthly report, and what we owe is To pay\'s total, in its parts', () => {
  const s = team();
  shift(s, today(), 9000);
  shift(s, plus(-7), 7000);
  s.call(s.owner, 'money.save', { kind: 'expense', date: today(), amount: 700, account_id: s.ids.cash, category_id: s.ids.milk });
  // Owed: a vendor's bill, an issued payslip not yet paid, food allowance, an
  // approved claim, and a shareholder's salary for a closed month.
  const dairy = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Milk Vita Ltd', status: 'active' }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: today(), amount: 1500, party_id: dairy, ref: 'MV-1', category_id: s.ids.milk });
  const claim = s.call(s.staff, 'claims.send', { date: today(), category_id: s.ids.milk, amount: 340, note: 'Milk', name: 'r.jpg', mime: 'image/jpeg', data: Buffer.from('jpeg').toString('base64') }).data.record_id;
  s.call(s.manager, 'claims.decide', { id: claim, decision: 'accept' });
  const dash = s.call(s.owner, 'dashboard.get').data;
  const net = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month: dash.sales.month.key, unpaid_absent_days: 0 }).data.data.net;
  const nadia = s.call(s.owner, 'setup.shareholder.save', { name: 'Nadia', status: 'active', salary: 5000 }).data.record_id;
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: nadia, percent: 100 }] });
  s.call(s.owner, 'start.date.save', { start_date: plus(1) });
  const closed = s.call(s.owner, 'month.view', {}).data.month;
  assert.equal(s.call(s.owner, 'month.close', { month: closed, skip_reason: 'Reviews not needed here' }).data.status, 'saved');
  const { shop: now, pay } = homeOf(s, s.owner);
  assert.deepEqual(now.sales, { today: dash.sales.today, last_week: dash.sales.last_week });
  assert.deepEqual([now.sales.today.amount, now.sales.last_week.amount], [9000, 7000]);
  assert.deepEqual([now.on_hand, now.month], [dash.money.on_hand, { key: dash.sales.month.key, from: dash.sales.month.from, to: dash.sales.month.to, total: dash.sales.month.total }]);
  // The monthly report's own line for the open month.
  const report = s.call(s.owner, 'reports.get', { report: 'monthly', month: now.month.key }).data.model;
  const profit = report.blocks.filter((b) => b.kind === 'kv').flatMap((b) => b.rows).find((r) => r.label.t === 'month.profit');
  assert.equal(now.profit, profit.value);
  assert.notEqual(now.profit, 0);
  assert.equal(now.profit, s.call(s.owner, 'month.view', { month: now.month.key }).data.figures.profit);
  // What we owe is To pay's own list for the same person: its total, and its lines by kind.
  const list = s.call(s.owner, 'pay.list').data;
  const of = (...kinds) => list.rows.filter((r) => kinds.includes(r.who)).reduce((t, r) => t + r.amount, 0);
  assert.equal(now.owe.total, list.total);
  assert.deepEqual(now.owe, { total: list.total, suppliers: of('vendor', 'publisher'), salaries: of('salary'), food: of('food'), claims: of('claim'), shareholders: of('shareholder') });
  assert.equal(now.owe.total, now.owe.suppliers + now.owe.salaries + now.owe.food + now.owe.claims + now.owe.shareholders);
  // Each part is its own page's figure.
  const staff = s.call(s.owner, 'payroll.month', {}).data.rows;
  const accounts = s.call(s.owner, 'shareholders.view').data.statements;
  assert.ok(net > 0 && now.owe.food > 0 && now.owe.shareholders > 0);
  assert.deepEqual([now.owe.suppliers, now.owe.salaries, now.owe.claims], [dash.money.owed, net, 340]);
  assert.deepEqual([now.owe.salaries, now.owe.food], [staff.reduce((t, r) => t + (r.issued ? r.to_pay : 0), 0), staff.reduce((t, r) => t + r.account.food_earned - r.account.food_paid, 0)]);
  assert.equal(now.owe.shareholders, accounts.reduce((t, x) => t + x.owed_to_them, 0));
  assert.deepEqual(pay.salaries, { count: 1, total: net });
});

test('bills falling due in a week and a month still to close are on a shareholder\'s Home', () => {
  const s = team();
  s.call(s.owner, 'start.date.save', { start_date: plus(-70) });
  const dairy = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Milk Vita Ltd', status: 'active', schedule: 'within', pay_days: 7 }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: plus(-3), amount: 800, party_id: dairy, ref: 'MV-9', category_id: s.ids.milk });
  const { pay } = homeOf(s, s.owner);
  assert.deepEqual(pay.bills, { count: 1, total: 800 });
  assert.equal(pay.month, s.call(s.owner, 'month.view', {}).data.month);
  assert.equal(homeOf(s, s.manager).pay, null);
});

test('Home shows the three newest unread notifications and how many there are', () => {
  const s = team();
  for (let i = 0; i < 5; i++) s.call(s.staff, 'leave.apply', { kind: 'unpaid', from: plus(20 + i), to: plus(20 + i), reason: 'Exam' });
  const n = homeOf(s, s.manager).notifications;
  assert.deepEqual([n.items.length, n.count], [3, 5]);
});

test('what waits is grouped by part of the app, in the order of the type buttons', () => {
  const s = team();
  const from = plus(20);
  s.call(s.staff, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Exam' });
  s.call(s.staff, 'claims.send', { date: today(), category_id: s.ids.milk, amount: 340, note: 'Milk' });
  const { groups } = homeOf(s, s.manager).waiting;
  // The claim (money) comes before the leave (staff), though leave is looked for first.
  assert.deepEqual(groups.map((g) => [g.kind, g.type]), [['claims', 'money'], ['leave', 'staff']]);
  const places = groups.map((g) => FAMILIES.indexOf(g.type));
  assert.deepEqual(places, [...places].sort((a, b) => a - b));
});
