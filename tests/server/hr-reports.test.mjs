// The HR reports (M106): each builds for those allowed, narrowed by current
// or former staff, department and designation, which the title names.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const REPORTS = ['hr_attendance', 'hr_hours', 'hr_leave', 'hr_weekly', 'hr_schedule', 'hr_tasks', 'hr_performance', 'hr_staff', 'hr_employment'];
const tables = (model) => model.blocks.filter((b) => b.kind === 'table');

test('every HR report builds, and a staff member may not open them', () => {
  const s = shop();
  for (const report of REPORTS) {
    const r = s.call(s.owner, 'reports.get', { report });
    assert.equal(r.ok, true, report);
    assert.ok(r.data.model.blocks.length, report);
    assert.ok(r.data.hr && Array.isArray(r.data.hr.departments), report);
  }
  assert.equal(s.call(s.staff, 'reports.get', { report: 'hr_staff' }).error.code, 'FORBIDDEN');
});

// A shop with two made-up people in different departments, one of them gone.
function people() {
  const s = shop();
  const list = (key) => s.call(s.owner, `list.${key}`).data.rows;
  const cafe = list('departments').find((x) => x.name === 'Café');
  const books = list('departments').find((x) => x.name !== 'Café');
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], ...fields }).data.record_id;
  add({ name: 'Sumi', department_id: cafe.id, joined_on: '2026-01-10' });
  const rafi = add({ name: 'Rafi', department_id: books.id, joined_on: '2026-02-01' });
  return { s, cafe, rafi };
}

test('the staff list narrows to current or former staff and to a department, and says so', () => {
  const { s, cafe } = people();
  const names = (q) => tables(s.call(s.owner, 'reports.get', { report: 'hr_staff', ...q }).data.model)[0].rows.map((r) => r[1].s);
  assert.deepEqual(names({}), ['Rafi', 'Sumi']);
  assert.deepEqual(names({ department_id: cafe.id }), ['Sumi']);
  assert.deepEqual(names({ who: 'former' }), []);
  const model = s.call(s.owner, 'reports.get', { report: 'hr_staff', department_id: cafe.id }).data.model;
  assert.deepEqual(model.sub.slice(1), [{ t: 'rep.hr.current', p: {} }, { t: 'rep.hr.department', p: { name: 'Café' } }]);
});

test('days off are listed by name; employment counts the start, joiners and the end', () => {
  const { s } = people();
  const weekly = s.call(s.owner, 'reports.get', { report: 'hr_weekly' }).data.model;
  assert.deepEqual(tables(weekly)[0].rows[0][1], { t: 'rep.hr.day_one', p: { a: { t: 'date.wd.fri', p: {} } } });
  const model = s.call(s.owner, 'reports.get', { report: 'hr_employment', from: '2026-01-15', to: '2026-03-01' }).data.model;
  const figures = Object.fromEntries(model.blocks[0].rows.map((r) => [r.label.t, r.value.n]));
  assert.deepEqual([figures['rep.hr.headcount_start'], figures['rep.hr.joined_count'], figures['rep.hr.left_count'], figures['rep.hr.headcount_end']], [1, 1, 0, 2]);
});
