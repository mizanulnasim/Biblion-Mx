// To pay (pay.list) on the real server bundle: each kind shows to those
// who may pay it, every figure is its own page's, a salary waits for its
// payslip, and what is paid in part leaves the rest owed.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings, homeOf } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const lastMonth = () => {
  const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

// Two salaried staff, a vendor with two bills (one overdue), a publisher
// owed from before, and an approved expense claim.
function owing() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff'), joined_on: plus(today(), -200), salary: 12000 });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager'), joined_on: plus(today(), -200), salary: 20000 });
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -20) });
  s.ids.dairy = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active', schedule: 'within', pay_days: 7 }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: plus(today(), -10), amount: 900, party_id: s.ids.dairy, ref: 'B-1' });
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: today(), amount: 400, party_id: s.ids.dairy, ref: 'B-2' });
  s.ids.press = s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Kashful Press', status: 'active', opening_due: 2500 }).data.record_id;
  s.ids.claim = s.call(s.staff, 'claims.send', { date: today(), category_id: s.ids.milk, amount: 340, note: 'Milk' }).data.record_id;
  s.call(s.manager, 'claims.decide', { id: s.ids.claim, decision: 'accept' });
  return s;
}

const list = (s, token = s.owner) => s.call(token, 'pay.list').data;
const of = (data, who) => data.rows.filter((r) => r.who === who);
const sum = (rows) => rows.reduce((t, r) => t + r.amount, 0);

test('one list, overdue first, with a total that is the sum of its lines', () => {
  const s = owing();
  const data = list(s);
  assert.deepEqual([...new Set(data.rows.map((r) => r.who))].sort(), ['claim', 'publisher', 'salary', 'vendor']);
  assert.equal(data.total, sum(data.rows));
  assert.equal(data.overdue, sum(data.rows.filter((r) => r.overdue)));
  // What is overdue leads. The bill of ten days ago, due in seven, is the one overdue amount; when the test runs
  // early in a month, last month's salaries are overdue too, but wait for their payslips and carry no amount.
  const late = data.rows.filter((r) => r.overdue);
  assert.deepEqual(data.rows.slice(0, late.length), late);
  assert.deepEqual(late.filter((r) => r.who !== 'salary').map((r) => [r.who, r.bill, r.amount]), [['vendor', 'B-1', 900]]);
  assert.ok(late.filter((r) => r.who === 'salary').every((r) => r.unissued && r.amount === 0));
  assert.equal(data.overdue, 900);
  const days = data.rows.filter((r) => !r.overdue).map((r) => r.due_by || '9');
  assert.deepEqual(days, [...days].sort());
});

test('each figure is its own page\'s: vendors, publishers, claims and salaries', () => {
  const s = owing();
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month: today().slice(0, 7), unpaid_absent_days: 0 });
  const data = list(s);
  // Vendors & publishers: what each is owed.
  const suppliers = s.call(s.owner, 'suppliers.list', {}).data.items;
  const owed = (id) => suppliers.find((x) => x.id === id).owed;
  assert.deepEqual([sum(of(data, 'vendor')), sum(of(data, 'publisher'))], [owed(s.ids.dairy), owed(s.ids.press)]);
  // A vendor's lines are its statement's open bills.
  const bills = s.call(s.owner, 'supplier.statement', { id: s.ids.dairy }).data.bills.filter((b) => b.left > 0);
  assert.deepEqual(of(data, 'vendor').map((r) => [r.bill, r.amount, r.due_by]).sort(), bills.map((b) => [b.ref, b.left, b.due_by]).sort());
  // Claims: the approved ones on Expense claims.
  const claims = s.call(s.owner, 'claims.list').data.items.filter((c) => c.status === 'approved');
  assert.deepEqual(of(data, 'claim').map((r) => [r.name, r.category, r.amount]), claims.map((c) => [c.name, c.category, c.amount]));
  // Salaries: what Payroll leaves to pay on issued payslips, and Home counts.
  const staff = s.call(s.owner, 'payroll.month', {}).data.rows;
  const payable = of(data, 'salary').filter((r) => !r.unissued);
  assert.equal(sum(payable), staff.reduce((t, r) => t + (r.issued ? r.to_pay : 0), 0));
  assert.deepEqual(homeOf(s, s.owner).pay.salaries, { count: payable.length, total: sum(payable) });
  assert.equal(homeOf(s, s.owner).shop.owe.total, data.total);
});

test('a salary can be paid once its payslip is issued, and what is paid in part leaves the rest', () => {
  const s = owing();
  const month = today().slice(0, 7);
  const sumi = () => of(list(s), 'salary').find((r) => r.name === 'Sumi' && r.month === month);
  // No payslip yet: the line says so, with nothing to pay.
  assert.deepEqual([sumi().unissued, sumi().amount, sumi().month], [true, 0, month]);
  const net = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.data.net;
  assert.deepEqual([sumi().unissued, sumi().amount], [false, net]);
  // The line's own entry pays it, as the money screen would.
  const entry = (row, fields) => s.call(s.owner, 'money.save', { ...row.pay, date: today(), account_id: s.ids.cash, ...fields }).data;
  assert.equal(entry(sumi(), { amount: net - 500 }).status, 'saved');
  assert.equal(sumi().amount, 500);
  assert.equal(entry(sumi(), { amount: 500 }).status, 'saved');
  assert.equal(sumi(), undefined);
  // A bill paid in part: the rest stays on its own line, the other bill untouched.
  const bill = (ref) => of(list(s), 'vendor').find((r) => r.bill === ref);
  assert.equal(entry(bill('B-2'), { amount: 150 }).status, 'saved');
  assert.deepEqual([bill('B-1').amount, bill('B-2').amount], [900, 250]);
  // A claim is paid whole by its expense, and leaves the list.
  const claim = of(list(s), 'claim')[0];
  assert.equal(claim.whole, true);
  assert.equal(entry(claim, { amount: 300 }).error.fields.amount.code, 'val.claim_amount');
  assert.equal(entry(claim, { amount: claim.amount }).status, 'saved');
  assert.deepEqual(of(list(s), 'claim'), []);
});

test('an earlier month\'s unpaid salary is overdue and waits for its payslip like any other; this month\'s food allowance is its own line', () => {
  const s = owing();
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  setSettings(s, 'payroll', { 'payroll.overdue_days': 0, 'food.rates': [{ from: '2000-01-01', amount: 50 }] });
  const late = () => of(list(s), 'salary').filter((r) => r.month === lastMonth());
  // Overdue, with no payslip: shown, with no amount, and out of the totals.
  assert.deepEqual(late().map((r) => [r.name, r.overdue, r.unissued, r.amount]).sort(), [['Rafi', true, true, 0], ['Sumi', true, true, 0]]);
  assert.equal(sum(of(list(s), 'salary')), 0);
  assert.equal(homeOf(s, s.owner).pay.salaries, null);
  // The server refuses the payment until the payslip is issued.
  const sumi = () => late().find((r) => r.name === 'Sumi');
  const entry = (fields) => s.call(s.owner, 'money.save', { ...sumi().pay, date: today(), account_id: s.ids.cash, ...fields }).data;
  assert.deepEqual(entry({ amount: 1000 }).error.fields, { period: { code: 'val.payslip_first', params: { name: 'Sumi', month: lastMonth() } } });
  const net = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month: lastMonth(), unpaid_absent_days: 0 }).data.data.net;
  assert.deepEqual([sumi().overdue, sumi().unissued, sumi().amount], [true, false, net]);
  assert.deepEqual([list(s).overdue, homeOf(s, s.owner).pay.salaries], [900 + net, { count: 1, total: net }]);
  assert.equal(entry({ amount: net }).status, 'saved');
  assert.equal(sumi(), undefined);
  const food = s.call(s.owner, 'payroll.month', {}).data.rows.map((r) => [r.staff.name, r.account.food_earned - r.account.food_paid]);
  assert.deepEqual(of(list(s), 'food').map((r) => [r.name, r.amount]).sort(), food.filter(([, owed]) => owed > 0).sort());
  assert.ok(of(list(s), 'food').length);
});

test('a shareholder\'s unpaid salary and profit are lines from their account', () => {
  const s = owing();
  const month = lastMonth();
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), 1) });
  s.ids.nadia = s.call(s.owner, 'setup.shareholder.save', { name: 'Nadia', status: 'active', salary: 5000 }).data.record_id;
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) if (h.id !== s.ids.nadia) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.nadia, percent: 100 }] });
  s.call(s.owner, 'money.save', { kind: 'income', date: `${month}-03`, amount: 15000, account_id: s.ids.cash });
  assert.equal(s.call(s.owner, 'month.close', { month, skip_reason: 'Reviews not needed here' }).data.status, 'saved');
  const mine = () => of(list(s), 'shareholder');
  const account = () => s.call(s.owner, 'shareholders.view').data.statements.find((x) => x.name === 'Nadia');
  assert.deepEqual(mine().map((r) => [r.part, r.month, r.amount, r.pay.kind]), account().items.filter((x) => x.state.left > 0).map((x) => [x.kind, x.month, x.state.left, x.kind === 'salary' ? 'owner_salary' : 'profit_share']));
  assert.equal(sum(mine()), account().owed_to_them);
  const salary = mine().find((r) => r.part === 'salary');
  s.call(s.owner, 'money.save', { ...salary.pay, date: today(), amount: 2000, account_id: s.ids.cash });
  assert.equal(mine().find((r) => r.part === 'salary').amount, salary.amount - 2000);
  assert.equal(sum(mine()), account().owed_to_them);
});

test('each person sees the kinds they may pay; nobody without one opens the list', () => {
  const s = owing();
  assert.equal(s.call(s.staff, 'pay.list').error.code, 'FORBIDDEN');
  // A default manager enters expenses: Sumi's approved claim is hers to pay,
  // and nothing else is in her list or its figures, whatever else is owed.
  setSettings(s, 'payroll', { 'food.rates': [{ from: '2000-01-01', amount: 50 }] });
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month: today().slice(0, 7), unpaid_absent_days: 0 });
  const all = list(s);
  assert.deepEqual([...new Set(all.rows.map((r) => r.who))].sort(), ['claim', 'food', 'publisher', 'salary', 'vendor']);
  const hers = list(s, s.manager);
  assert.deepEqual(hers.rows.map((r) => [r.who, r.name, r.amount, r.pay.kind]), [['claim', 'Sumi', 340, 'expense']]);
  assert.deepEqual([hers.total, hers.overdue], [340, 0]);
  assert.doesNotMatch(JSON.stringify(hers), /Shishir Milk|Kashful Press|Rafi|salary|food|vendor|publisher|shareholder/);
  // A line of someone else's kind is refused her on the server too.
  const salary = all.rows.find((r) => r.who === 'salary' && !r.unissued);
  assert.equal(s.call(s.manager, 'money.save', { ...salary.pay, date: today(), amount: salary.amount, account_id: s.ids.cash }).data.error.code, 'FORBIDDEN');
  // Allowed to pay vendors too, she sees their bills, still not salaries.
  const manager = () => s.call(s.owner, 'users.list', {}).data.items.find((u) => u.username === 'manager');
  s.call(s.owner, 'users.save', { ...manager(), grants: [{ perm: 'acc.vendor.pay' }], denies: [] });
  assert.deepEqual([...new Set(list(s, s.manager).rows.map((r) => r.who))].sort(), ['claim', 'vendor']);
  // Someone who can't enter expenses or pay anyone is refused.
  s.call(s.owner, 'users.save', { ...manager(), grants: [], denies: [{ perm: 'acc.expense' }] });
  assert.equal(s.call(s.manager, 'pay.list').error.code, 'FORBIDDEN');
});
