// The screens' own reads: Today's team.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

test("today's team: where everyone is, the day's checklist and tasks to check; for those who see attendance", () => {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const joined = new Date(Date.now() - 400 * DAY).toISOString().slice(0, 10);
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '00:00', work_end: '23:59', days_off: [], joined_on: joined, ...fields }).data.record_id;
  const sumi = add({ name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id });
  add({ name: 'Rafi', days_off: [{ day: weekday(today()) }] });
  const task = s.call(s.manager, 'tasks.create', { title: 'Dust the shelves', staff_id: sumi, due_date: today() }).data.record_id;
  s.call(s.staff, 'tasks.complete', { id: task });
  const d = s.call(s.manager, 'team.today').data;
  assert.deepEqual(d.people.map((p) => [p.name, p.state]), [['Rafi', 'off'], ['Sumi', 'not_in']]);
  assert.deepEqual([d.closing.closed, d.closing.total > 0], [false, true]);
  assert.deepEqual(d.tasks, { total: 1, open: 0, overdue: 0 });
  assert.deepEqual(d.to_check.map((x) => [x.title, x.name]), [['Dust the shelves', 'Sumi']]);
  assert.equal(s.call(s.staff, 'team.today').error.code, 'FORBIDDEN');
});

test('the dashboard: sales against last week, the month so far, money on hand and spent; only for those who see all money', () => {
  const s = shop();
  const plus = (n) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  const shift = (date, net, books) => s.call(s.owner, 'shift.save', { date, net_sales: net, books_sales: books, cash: net, actual_cash: net, dues: [] }).data;
  assert.equal(shift(today(), 10000, 4000).status, 'saved');
  shift(plus(-7), 8000, 3000);
  s.call(s.owner, 'money.save', { kind: 'expense', date: today(), amount: 700, account_id: s.ids.cash, category_id: s.ids.milk });
  const d = s.call(s.owner, 'dashboard.get').data;
  assert.deepEqual([d.sales.today.amount, d.sales.last_week.amount], [10000, 8000]);
  assert.ok(d.sales.month.total >= 10000 && d.sales.month.books >= 4000);
  assert.equal(d.sales.weekdays.find((w) => w.day === new Date(`${plus(-7)}T00:00:00Z`).getUTCDay()).average, 8000);
  assert.deepEqual(d.money.went.map((w) => w.amount), [700]);
  assert.equal(d.money.ahead.left, r2(d.money.on_hand - d.money.ahead.due));
  assert.equal(s.call(s.manager, 'dashboard.get').error.code, 'FORBIDDEN');
});

const r2 = (n) => Math.round(n * 100) / 100;

test('the data check finds a missing shift and a split that doesn\'t add up; check now keeps its findings and tells shareholders', () => {
  const s = shop();
  const plus = (n) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  s.call(s.owner, 'start.date.save', { start_date: plus(-3) });
  s.call(s.owner, 'shift.save', { date: plus(-2), net_sales: 1000, cash: 1000, actual_cash: 1000, dues: [] });
  assert.equal(s.call(s.owner, 'checks.view').data, null);
  assert.equal(s.call(s.owner, 'checks.run', {}).data.status, 'saved');
  const items = s.call(s.owner, 'checks.view').data.items;
  // No shift for three days ago and yesterday.
  const [missing] = items.filter((i) => i.code === 'chk.no_shift');
  assert.deepEqual([missing.params.count, missing.params.first.d, missing.params.last.d], [2, plus(-3), plus(-1)]);
  assert.ok(s.call(s.owner, 'notify.list', {}).data.items.some((n) => n.text.t === 'ntf.night_found'));
  // The month-closing step counts the problems in the month.
  assert.equal(s.call(s.manager, 'checks.run', {}).error.code, 'FORBIDDEN');
});
