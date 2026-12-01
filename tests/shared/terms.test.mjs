// When a supplier is to be paid.

import test from 'node:test';
import assert from 'node:assert/strict';
import { dueDate } from '../../shared/money/terms.js';

test('every N months, every N days, within N days; none without a schedule', () => {
  assert.equal(dueDate({ schedule: 'every_months', pay_every: 3 }, '2026-11-30'), '2027-02-28');
  assert.equal(dueDate({ pay_every: 2 }, '2026-01-15'), '2026-03-15');
  assert.equal(dueDate({ schedule: 'every_days', pay_days: 45 }, '2026-11-01'), '2026-12-16');
  assert.equal(dueDate({ schedule: 'within', pay_days: 7 }, '2026-11-28'), '2026-12-05');
  assert.equal(dueDate({}, '2026-11-01'), '');
});

test('fixed months with a day range: due by the end of the next window', () => {
  const dyu = { schedule: 'fixed', pay_months: [3, 6, 9, 12], pay_day_from: 5, pay_day_to: 10 };
  assert.equal(dueDate(dyu, '2026-04-20'), '2026-06-10');
  // Inside a window: the next one.
  assert.equal(dueDate(dyu, '2026-06-07'), '2026-09-10');
  assert.equal(dueDate(dyu, '2026-12-20'), '2027-03-10');
});
