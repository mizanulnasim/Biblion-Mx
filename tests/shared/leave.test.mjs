// Leave earned and counted.

import test from 'node:test';
import assert from 'node:assert/strict';
import { earnedLeave, leaveDays } from '../../shared/hr/leave.js';

const RULES = { rate: 1.5 };

test('by month of service: nothing until probation is confirmed, then 1.5 days for each full month', () => {
  // Confirmed on 15 April.
  const earned = (asOf) => earnedLeave({ ...RULES, start: '2026-04-15', as_of: asOf, timing: 'service_month', partial: 'prorate_days' });
  assert.equal(earned('2026-04-14'), 0);
  assert.equal(earned('2026-05-14'), 0);
  assert.equal(earned('2026-05-15'), 1.5);
  assert.equal(earned('2026-11-27'), 10.5);
  // Not confirmed yet: nothing.
  assert.equal(earnedLeave({ ...RULES, start: '', as_of: '2026-11-27', timing: 'service_month', partial: 'none' }), 0);
  // A month ends on the same day next month, or the month's last day.
  assert.equal(earnedLeave({ ...RULES, start: '2026-01-31', as_of: '2026-02-28', timing: 'service_month', partial: 'none' }), 1.5);
});

test('by calendar month: the first part month prorated, or not counted', () => {
  const base = { ...RULES, start: '2026-11-16', timing: 'calendar_month' };
  assert.equal(earnedLeave({ ...base, as_of: '2026-11-30', partial: 'prorate_days' }), 0);
  assert.equal(earnedLeave({ ...base, as_of: '2026-12-01', partial: 'prorate_days' }), 0.75);
  assert.equal(earnedLeave({ ...base, as_of: '2026-12-01', partial: 'none' }), 0);
  assert.equal(earnedLeave({ ...base, as_of: '2027-01-01', partial: 'none' }), 1.5);
  assert.equal(earnedLeave({ ...base, as_of: '2027-01-01', partial: 'prorate_days' }), 2.25);
  assert.equal(earnedLeave({ ...base, start: '2026-11-01', as_of: '2026-12-01', partial: 'none' }), 1.5);
  // Or counted as a full month.
  assert.equal(earnedLeave({ ...base, as_of: '2026-12-01', partial: 'full' }), 1.5);
  assert.equal(earnedLeave({ ...base, as_of: '2027-01-01', partial: 'full' }), 3);
});

test('leave is counted in working days or calendar days', () => {
  const plans = [{ kind: 'work' }, { kind: 'off' }, { kind: 'holiday' }, { kind: 'work' }];
  assert.equal(leaveDays(plans, 'working'), 2);
  assert.equal(leaveDays(plans, 'calendar'), 4);
  // A half day counts 0.5, if the day counts at all.
  assert.equal(leaveDays([{ kind: 'work', half: 'first' }], 'working'), 0.5);
  assert.equal(leaveDays([{ kind: 'off', half: 'first' }], 'working'), 0);
});
