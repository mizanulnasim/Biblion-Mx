// One staff member's page and a shareholder's account on the real server
// bundle: what each tab of the page reads and who may read it; the account
// line by line, adding up to what the business owes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const lastMonth = () => {
  const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

function books() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  s.user = (name) => users.find((u) => u.username === name);
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], joined_on: plus(today(), -200), ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: s.user('staff').id, salary: 12000 });
  s.ids.rafi = add({ name: 'Rafi', user_id: s.user('manager').id, salary: 20000 });
  s.ids.kamal = add({ name: 'Kamal', salary: 9000 });
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  return s;
}

test('the Pay tab: a person\'s pay account and payslips, for payroll.view and for the person', () => {
  const s = books();
  const month = lastMonth();
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 });
  s.call(s.owner, 'money.save', { kind: 'salary_paid', date: today(), account_id: s.ids.cash, party_id: s.ids.sumi, amount: 5000, period: month });
  const own = s.call(s.staff, 'payroll.mine').data;
  const seen = s.call(s.owner, 'payroll.mine', { staff_id: s.ids.sumi }).data;
  // The same figures as the person's own My pay, and as Salaries & payslips.
  assert.deepEqual(seen, own);
  assert.equal(seen.staff.name, 'Sumi');
  assert.equal(seen.payslips.length, 1);
  assert.equal(seen.account.owed, 12000 - 5000);
  assert.equal(seen.account.owed, s.call(s.owner, 'payroll.month', { month }).data.rows.find((r) => r.staff.id === s.ids.sumi).account.owed);
  // Their own by its id too; nobody else's without payroll.view.
  assert.deepEqual(s.call(s.staff, 'payroll.mine', { staff_id: s.ids.sumi }).data, own);
  assert.equal(s.call(s.staff, 'payroll.mine', { staff_id: s.ids.kamal }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.manager, 'payroll.mine', { staff_id: s.ids.sumi }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'payroll.mine', { staff_id: 'STF-NONE' }).error.code, 'NOT_FOUND');
  assert.equal(s.call(s.owner, 'payroll.mine').error.code, 'NO_STAFF');
});

test('the other tabs: attendance, leave and reviews of one person, each by its own permission', () => {
  const s = books();
  // A working day soon: Friday is their day off.
  const soon = [3, 4].map((n) => plus(today(), n)).find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 5);
  s.call(s.manager, 'leave.apply', { staff_id: s.ids.sumi, kind: 'unpaid', from: soon, to: soon, reason: 'Personal' });
  // Attendance: a manager and a shareholder; a manager is never sent overtime.
  const month = s.call(s.manager, 'attendance.staff', { staff_id: s.ids.sumi }).data;
  assert.equal(month.staff.name, 'Sumi');
  assert.equal('overtime_min' in month.totals, false);
  assert.equal('overtime_min' in s.call(s.owner, 'attendance.staff', { staff_id: s.ids.sumi }).data.totals, true);
  assert.equal(s.call(s.staff, 'attendance.staff', { staff_id: s.ids.kamal }).error.code, 'FORBIDDEN');
  // Leave: the person's balance and applications.
  const leave = s.call(s.manager, 'leave.record', { staff_id: s.ids.sumi }).data;
  assert.equal(leave.staff.id, s.ids.sumi);
  assert.ok(leave.types.some((x) => x.id === 'unpaid'), 'the kinds of leave come with it');
  assert.deepEqual(leave.leaves.map((l) => [l.staff_id, l.kind]), [[s.ids.sumi, 'unpaid']]);
  assert.equal(s.call(s.manager, 'leave.record', { staff_id: s.ids.kamal }).data.leaves.length, 0);
  assert.equal(s.call(s.staff, 'leave.record', { staff_id: s.ids.kamal }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'leave.record', { staff_id: s.ids.sumi }).data.leaves.length, 1);
  // Reviews: those the viewer may write, each naming its person.
  s.call(s.owner, 'reviews.start', { staff_id: s.ids.sumi, from: plus(today(), -30), to: today() });
  assert.deepEqual(s.call(s.owner, 'reviews.list').data.theirs.map((r) => r.staff.id), [s.ids.sumi]);
  assert.deepEqual(s.call(s.staff, 'reviews.list').data.theirs, []);
  // The page itself.
  assert.equal(s.call(s.staff, 'staff.get', { id: s.ids.kamal }).error.code, 'FORBIDDEN');
  assert.equal('salary' in s.call(s.manager, 'staff.get', { id: s.ids.sumi }).data, false);
});

test('a shareholder\'s account: every line dated, adding up to what the business owes; their own is named', () => {
  const s = books();
  const month = lastMonth();
  s.ids.nadia = s.call(s.owner, 'setup.shareholder.save', { name: 'Nadia', status: 'active', salary: 5000, opening_owed: 1200 }).data.record_id;
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) {
    if (h.id !== s.ids.karim && h.id !== s.ids.nadia) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  }
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] });
  const save = (fields) => s.call(s.owner, 'money.save', { account_id: s.ids.cash, ...fields }).data;
  save({ kind: 'income', date: `${month}-04`, amount: 60000, note: 'Hall hire' });
  for (const step of s.call(s.owner, 'month.view', { month }).data.steps.filter((x) => x.manual)) s.call(s.owner, 'steps.tick', { list: 'month', ref: month, step: step.id, done: true });
  assert.equal(s.call(s.owner, 'month.close', { month, skip_reason: 'Test' }).data.status, 'saved');
  assert.equal(save({ kind: 'owner_salary', date: today(), amount: 5000, party_id: s.ids.nadia }).status, 'saved');
  assert.equal(save({ kind: 'owner_withdrawal', date: today(), amount: 40000, party_id: s.ids.nadia }).status, 'saved');
  assert.equal(save({ kind: 'owner_withdrawal', date: today(), amount: 700, party_id: s.ids.karim }).status, 'saved');
  // A cancelled entry is no line.
  const wrong = save({ kind: 'profit_share', date: today(), amount: 999, party_id: s.ids.nadia }).record_id;
  s.call(s.owner, 'money.cancel', { id: wrong, reason: 'Entered twice' });
  const view = s.call(s.owner, 'shareholders.view').data;
  for (const st of view.statements) {
    assert.equal(st.lines.reduce((t, x) => t + x.amount, 0), st.owed_to_them, st.name);
    assert.equal(st.lines.length ? st.lines[st.lines.length - 1].balance : 0, st.owed_to_them, st.name);
    assert.equal(st.lines.some((x) => x.kind === 'earlier'), false, 'every line is an item or an entry');
    // What is owed, item by item, is the same items as before.
    assert.deepEqual(st.lines.filter((x) => x.amount > 0).map((x) => [x.kind, x.month, x.amount]).sort(), st.items.map((x) => [x.kind, x.month, x.amount]).sort());
  }
  const nadia = view.statements.find((x) => x.id === s.ids.nadia);
  // Opening 1,200 + salary 5,000 + half the profit (60,000 less the staff's
  // 41,000 and her 5,000) − 5,000 − 40,000: she has taken more than she is owed.
  assert.equal(nadia.owed_to_them, 1200 + 5000 + 7000 - 45000);
  assert.deepEqual(nadia.lines.map((x) => [x.kind, x.amount, x.balance]), [
    ['opening', 1200, 1200], ['salary', 5000, 6200], ['profit', 7000, 13200], ['owner_salary', -5000, 8200], ['owner_withdrawal', -40000, -31800],
  ]);
  assert.ok(nadia.lines.every((x) => /^\d{4}-\d\d-\d\d$/.test(x.date)));
  // Whose account is the signed-in person's: the one their sign-in names.
  assert.equal(view.you, '');
  s.call(s.owner, 'users.save', { ...s.user('owner'), grants: [], denies: [], accounts: [], shareholder_id: s.ids.nadia });
  assert.equal(s.call(s.owner, 'shareholders.view').data.you, s.ids.nadia);
  // Not for a manager or staff.
  assert.equal(s.call(s.manager, 'shareholders.view').error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'shareholders.view').error.code, 'FORBIDDEN');
});
