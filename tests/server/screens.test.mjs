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
  const add = (fields) => s.call(s.owner, 'staff.save', { status: 'active', work_start: '00:00', work_end: '23:59', days_off: [], joined_on: joined, ...fields }).data.record_id;
  const sumi = add({ name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id });
  add({ name: 'Rafi', days_off: [{ day: weekday(today()) }] });
  const task = s.call(s.manager, 'tasks.create', { title: 'Dust the shelves', staff_id: sumi, due_date: today() }).data.record_id;
  s.call(s.staff, 'tasks.complete', { id: task });
  const d = s.call(s.manager, 'team.today').data;
  assert.deepEqual(d.people.map((p) => [p.name, p.state]), [['Rafi', 'off'], ['Sumi', 'not_in']]);
  assert.deepEqual([d.closing.closed, d.closing.total > 0], [false, true]);
  assert.deepEqual(d.tasks, { total: 1, open: 0 });
  assert.deepEqual(d.to_check.map((x) => [x.title, x.name]), [['Dust the shelves', 'Sumi']]);
  assert.equal(s.call(s.staff, 'team.today').error.code, 'FORBIDDEN');
});
