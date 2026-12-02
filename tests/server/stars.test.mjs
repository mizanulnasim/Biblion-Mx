// Biblion Stars on the server: who takes part, Home's snapshot, and a
// shareholder deciding a month's reward.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, homeOf, setSettings } from './shop.mjs';

const userId = (s, name) => s.call(s.owner, 'users.list', {}).data.items.find((u) => u.username === name).id;

// The first day of last month (Dhaka), and a day in it.
const thisMonth = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 7);
const [y, m] = thisMonth.split('-').map(Number);
const lastMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;

function team(s) {
  const ids = {};
  for (const [name, user] of [['Karim', 'manager'], ['Rahim', 'staff']]) {
    ids[name] = s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name, user_id: userId(s, user), status: 'active', work_start: '10:00', work_end: '18:00', days_off: [], joined_on: `${lastMonth}-01` }).data.record_id;
  }
  return ids;
}

test('managers and staff are ranked together; shareholders are not; Home shows the top and one\'s own place', () => {
  const s = shop();
  team(s);
  const board = s.call(s.staff, 'stars.board', {}).data;
  assert.deepEqual(board.board.map((r) => r.name).sort(), ['Karim', 'Rahim']);
  assert.equal(board.board.find((r) => r.name === 'Karim').manager, true);
  s.server.job();
  // A staff member's Home has their own place; a shareholder's has no star.
  assert.equal(homeOf(s, s.staff).me.star.rank >= 1, true);
  assert.equal(homeOf(s, s.owner).me, null);
});

test('a month ended is kept as it stood; a shareholder decides its winner\'s reward once, a bonus going to the payslip', () => {
  const s = shop();
  const ids = team(s);
  // Absences cost nothing here; Rahim worked one day last month, on time.
  setSettings(s, 'stars', { 'stars.absent': 0 });
  for (const [type, time] of [['in', '09:55'], ['out', '18:05']]) s.call(s.manager, 'attendance.fix', { staff_id: ids.Rahim, date: `${lastMonth}-10`, type, time, reason: 'Forgot to punch' });
  // The hourly job keeps last month as it stood.
  s.server.job();
  const month = s.call(s.owner, 'stars.board', {}).data.months[0];
  assert.deepEqual([month.month, month.winner], [lastMonth, 'Rahim']);
  const kept = s.call(s.owner, 'stars.board', { month: lastMonth }).data;
  assert.deepEqual([kept.live, kept.board[0].total, kept.can_decide], [false, 3, true]);
  assert.equal(s.call(s.manager, 'stars.decide', { month: month.month, decision: 'recognition' }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'stars.decide', { month: month.month, decision: 'bonus' }).data.error.fields.amount.code, 'val.required');
  const r = s.call(s.owner, 'stars.decide', { month: month.month, decision: 'bonus', amount: 1000 }).data;
  assert.equal(s.call(s.owner, 'money.get', { id: r.data.entry_id }).data.entry.kind, 'salary_adjustment');
  assert.equal(s.call(s.owner, 'stars.decide', { month: month.month, decision: 'recognition' }).data.error.code, 'CONFLICT');
});

test('the board still opens once someone has finished a task this month', () => {
  const s = shop();
  const ids = team(s);
  const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  const id = s.call(s.manager, 'tasks.create', { title: 'Dust the shelves', staff_id: ids.Rahim, due_date: today }).data.record_id;
  assert.equal(s.call(s.staff, 'tasks.complete', { id }).data.status, 'saved');
  const board = s.call(s.staff, 'stars.board', {});
  assert.equal(board.ok, true, JSON.stringify(board.error));
  assert.equal(board.data.board.some((r) => r.name === 'Rahim'), true);
});
