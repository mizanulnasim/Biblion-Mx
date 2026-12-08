// The staff extras on the real server bundle: the rota filled from a weekly
// pattern, part-day availability, days off owed, the whole month's payroll
// at once, advances asked for from My pay and salary payment receipts.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
// The first date at least `min` days ahead that falls on weekday `wd`.
const nextWeekday = (wd, min) => {
  let d = plus(today(), min);
  while (weekday(d) !== wd) d = plus(d, 1);
  return d;
};
const lastMonth = () => {
  const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

// Sumi (staff, Friday off) and Rafi (manager); two shifts.
function team() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff'), joined_on: plus(today(), -200), salary: 12000 });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager'), joined_on: plus(today(), -200), salary: 20000 });
  s.ids.morning = s.call(s.manager, 'rota.shift.save', { name: 'Morning', start: '09:00', end: '15:00', status: 'active' }).data.record_id;
  s.ids.late = s.call(s.manager, 'rota.shift.save', { name: 'Late', start: '15:00', end: '23:00', status: 'active' }).data.record_id;
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  return s;
}

const dayOf = (s, date) => s.call(s.staff, 'rota.week', { from: date }).data.rows[0].days[0];
// Sunday first, as the pattern is sent.
const week = (values) => [0, 1, 2, 3, 4, 5, 6].map((d) => ({ value: values[d] ?? '' }));

test('a weekly pattern fills the rota, leaving leave, holidays, unavailable days and days set by hand alone', () => {
  const s = team();
  const from = nextWeekday(6, 2);
  const to = plus(from, 13);
  // Leave on the first Monday, a holiday on the first Tuesday, the first
  // Wednesday set by hand, and the second Sunday marked as unavailable.
  s.call(s.manager, 'leave.apply', { staff_id: s.ids.sumi, kind: 'unpaid', from: plus(from, 2), to: plus(from, 2), reason: 'Family' });
  s.call(s.owner, 'holidays.save', { date: plus(from, 3), name: 'Victory Day', status: 'active' });
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: plus(from, 4), value: s.ids.morning });
  s.call(s.staff, 'rota.unavailable.save', { date: plus(from, 8), note: 'Exam' });
  const days = week({ 0: s.ids.late, 1: s.ids.late, 2: s.ids.late, 3: s.ids.late, 4: 'usual', 5: 'off', 6: s.ids.late });
  assert.equal(s.call(s.staff, 'rota.pattern', { staff_id: s.ids.sumi, from, to, days }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.manager, 'rota.pattern', { staff_id: s.ids.sumi, from, to: plus(from, 62), days }).data.error.fields.to.code, 'val.pattern_days');
  const r = s.call(s.manager, 'rota.pattern', { staff_id: s.ids.sumi, from, to, days }).data;
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.data.skipped, [
    { date: plus(from, 2), why: 'leave' }, { date: plus(from, 3), why: 'holiday' }, { date: plus(from, 4), why: 'set' }, { date: plus(from, 8), why: 'unavailable' },
  ]);
  assert.equal(r.data.filled, 10);
  assert.equal(dayOf(s, from).shift, 'Late');
  assert.equal(dayOf(s, plus(from, 4)).shift, 'Morning');
  assert.equal(dayOf(s, plus(from, 6)).kind, 'off');
  // Again with another week: days it filled change; with overwrite, so does the one set by hand.
  const again = s.call(s.manager, 'rota.pattern', { staff_id: s.ids.sumi, from, to, days: week({ 0: s.ids.morning, 1: s.ids.morning, 3: s.ids.late }), overwrite: true }).data;
  assert.deepEqual(again.data.skipped.map((x) => x.why), ['leave', 'unavailable']);
  assert.equal(dayOf(s, plus(from, 4)).shift, 'Late');
  assert.equal(dayOf(s, plus(from, 1)).shift, 'Morning');
  // A day left empty in the pattern is left as it was.
  assert.equal(dayOf(s, from).shift, 'Late');
});

test('part-day availability: a shift outside the free hours is noted for the manager', () => {
  const s = team();
  const d = nextWeekday(2, 2);
  assert.equal(s.call(s.staff, 'rota.unavailable.save', { date: d, start: '15:00', end: '14:00' }).data.error.fields.end.code, 'val.time_after');
  s.call(s.staff, 'rota.unavailable.save', { date: d, start: '15:00', note: 'Classes in the morning' });
  assert.deepEqual(s.call(s.staff, 'rota.unavailable').data.items.map((u) => [u.start, u.end]), [['15:00', '']]);
  const morning = s.call(s.manager, 'rota.check', { staff_id: s.ids.sumi, date: d, value: s.ids.morning }).data;
  assert.deepEqual(morning.notes, [{ code: 'rota.note.part_day', params: { start: '15:00', end: '', note: 'Classes in the morning' } }]);
  assert.deepEqual(s.call(s.manager, 'rota.check', { staff_id: s.ids.sumi, date: d, value: s.ids.late }).data.notes, []);
  // Usual hours (10–6) go outside too; setting them says so.
  assert.equal(s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: d, value: 'usual' }).data.data.notes[0].code, 'rota.note.part_day');
});

test('a shift on the weekly day off asks why and owes a day off, given back, taken or settled', () => {
  const s = team();
  const friday = nextWeekday(5, 3);
  assert.equal(s.call(s.manager, 'rota.check', { staff_id: s.ids.sumi, date: friday, value: s.ids.morning }).data.day_off, true);
  assert.equal(s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: friday, value: s.ids.morning }).data.error.fields.reason.code, 'val.required');
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: friday, value: s.ids.morning, reason: 'Book fair' });
  const mine = s.call(s.staff, 'leave.mine').data.owed;
  assert.deepEqual(mine.map((o) => [o.date, o.reason, o.status]), [[friday, 'Book fair', 'owed']]);
  assert.equal(s.call(s.manager, 'rota.week', { from: friday }).data.owed.length, 1);
  // Set back to the day off: nothing is owed.
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: friday, value: 'usual' });
  assert.deepEqual(s.call(s.staff, 'leave.mine').data.owed, []);
  // Owed again; the person asks to take it on a working day, a manager agrees.
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: friday, value: s.ids.late, reason: 'Book fair' });
  const monday = nextWeekday(1, 4);
  assert.equal(s.call(s.staff, 'rota.request', { kind: 'owed', date: plus(friday, 14) }).data.error.fields.date.code, 'val.not_work_day');
  const asked = s.call(s.staff, 'rota.request', { kind: 'owed', date: monday }).data;
  assert.equal(s.call(s.staff, 'rota.request', { kind: 'owed', date: plus(monday, 1) }).data.error.fields.date.code, 'val.none_owed', 'one waiting request for each day owed');
  s.call(s.manager, 'rota.decide', { id: asked.record_id, decision: 'accept' });
  assert.equal(dayOf(s, monday).kind, 'off');
  assert.deepEqual(s.call(s.staff, 'leave.record', {}).data.owed.map((o) => [o.status, o.off_date]), [['given', monday]]);
  assert.equal(s.call(s.staff, 'rota.request', { kind: 'owed', date: plus(monday, 1) }).data.error.fields.date.code, 'val.none_owed');
  // Another owed, settled by a manager with a note; a manager can't settle their own.
  const next = plus(friday, 7);
  s.call(s.owner, 'rota.set', { staff_id: s.ids.rafi, date: next, value: s.ids.late, reason: 'Stock count' });
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: next, value: s.ids.late, reason: 'Stock count' });
  // The manager sees their own (to take) and Sumi's (to give or settle).
  const owed = s.call(s.manager, 'rota.week', { from: next }).data.owed;
  assert.deepEqual(owed.map((o) => o.name).sort(), ['Rafi', 'Sumi']);
  const sumis = owed.find((o) => o.name === 'Sumi');
  assert.equal(s.call(s.manager, 'rota.owed', { id: sumis.id, note: 'Paid for the day' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'rota.owed', { id: sumis.id, note: 'Again' }).data.error.code, 'ALREADY_DECIDED');
  const rafis = owed.find((o) => o.name === 'Rafi');
  assert.equal(s.call(s.manager, 'rota.owed', { id: rafis.id, date: plus(next, 3) }).data.error.code, 'NOT_FOUND');
  assert.equal(s.call(s.owner, 'rota.owed', { id: rafis.id, date: plus(next, 3) }).data.status, 'saved');
});

test('the whole month\'s payroll at once: a list with what to look at, issued by a shareholder', () => {
  const s = team();
  const month = lastMonth();
  const rows = s.call(s.owner, 'payroll.month', { month }).data.rows;
  assert.deepEqual(rows.map((r) => r.issued), [false, false]);
  const sumi = rows.find((r) => r.staff.name === 'Sumi');
  assert.ok(sumi.warnings.some((w) => w.t === 'pay.warn.absent'), 'no punches all month');
  assert.ok(sumi.warnings.some((w) => w.t === 'pay.warn.no_method'));
  // A manager given the payroll permission prepares but doesn't issue.
  const manager = s.call(s.owner, 'users.list', {}).data.items.find((u) => u.username === 'manager');
  s.call(s.owner, 'users.save', { ...manager, grants: [{ perm: 'payroll.view' }, { perm: 'payroll.manage' }], denies: [], accounts: [] });
  assert.equal(s.call(s.manager, 'payroll.issue_all', { month }).data.error.code, 'FORBIDDEN');
  // One issued alone first is left as it is.
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.rafi, month, unpaid_absent_days: 2 });
  const all = s.call(s.owner, 'payroll.issue_all', { month }).data;
  assert.equal(all.data.issued, 1);
  const after = s.call(s.owner, 'payroll.month', { month }).data.rows;
  assert.deepEqual(after.map((r) => r.issued), [true, true]);
  assert.equal(after.find((r) => r.staff.name === 'Sumi').slip.unpaid_absent_days, 0, 'absent days are never cut by themselves');
  assert.equal(s.call(s.owner, 'payroll.issue_all', { month }).data.error.code, 'CONFLICT');
  assert.equal(s.call(s.owner, 'payroll.issue_all', { month: plus(today(), 70).slice(0, 7) }).data.error.fields.month.code, 'val.not_future');
});

test('an advance asked from My pay: decided by the ladder, given from To pay, taken back from pay', () => {
  const s = team();
  const asked = s.call(s.staff, 'advance.ask', { amount: 3000, instalment: 1000, reason: 'Rent' }).data;
  assert.equal(asked.status, 'saved');
  assert.equal(s.call(s.staff, 'advance.ask', { amount: 500, reason: 'More' }).data.error.fields.amount.code, 'val.advance_waiting');
  assert.deepEqual(s.call(s.staff, 'payroll.mine').data.advances.map((a) => [a.amount, a.instalment, a.status]), [[3000, 1000, 'waiting']]);
  // Staff don't decide; managers can't (they don't pay staff); a shareholder does.
  assert.equal(s.call(s.staff, 'advance.decide', { id: asked.record_id, decision: 'accept' }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.manager, 'advance.decide', { id: asked.record_id, decision: 'accept' }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'payroll.month', {}).data.advances.length, 1);
  assert.equal(s.call(s.owner, 'advance.decide', { id: asked.record_id, decision: 'accept' }).data.status, 'saved');
  const line = s.call(s.owner, 'pay.list').data.rows.find((r) => r.who === 'advance');
  assert.deepEqual([line.name, line.amount, line.pay.instalment], ['Sumi', 3000, 1000]);
  const give = (amount) => s.call(s.owner, 'money.save', { ...line.pay, date: today(), amount, account_id: s.ids.cash }).data;
  assert.equal(give(2000).error.fields.amount.code, 'val.advance_amount');
  const paid = give(3000);
  assert.equal(paid.status, 'saved');
  assert.equal(s.call(s.staff, 'payroll.mine').data.advances[0].status, 'paid');
  assert.equal(s.call(s.staff, 'payroll.mine').data.account.advance, 3000);
  assert.equal(s.call(s.owner, 'pay.list').data.rows.some((r) => r.who === 'advance'), false);
  // Cancelled, it is to give again.
  s.call(s.owner, 'money.cancel', { id: paid.record_id, reason: 'Given twice' });
  assert.equal(s.call(s.staff, 'payroll.mine').data.advances[0].status, 'approved');
  // Declined with a note the person sees.
  s.call(s.owner, 'money.save', { ...line.pay, date: today(), amount: 3000, account_id: s.ids.cash });
  const second = s.call(s.staff, 'advance.ask', { amount: 800, reason: 'Medicine' }).data;
  assert.equal(s.call(s.owner, 'advance.decide', { id: second.record_id, decision: 'reject' }).data.error.fields.note.code, 'val.required');
  s.call(s.owner, 'advance.decide', { id: second.record_id, decision: 'reject', note: 'Not this month' });
  assert.deepEqual(s.call(s.staff, 'payroll.mine').data.advances.map((a) => [a.status, a.decide_note]), [['declined', 'Not this month'], ['paid', '']]);
});

test('a salary payment makes a receipt PDF, kept in the staff file and listed in My pay', () => {
  const s = team();
  const month = lastMonth();
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 });
  const paid = s.call(s.owner, 'money.save', { kind: 'salary_paid', date: today(), amount: 5000, account_id: s.ids.cash, party_id: s.ids.sumi, period: month }).data;
  const mine = s.call(s.staff, 'payroll.mine').data.payments;
  assert.deepEqual(mine.map((p) => [p.amount, p.month, p.id]), [[5000, month, paid.record_id]]);
  const file = s.call(s.staff, 'files.get', { id: mine[0].receipt }).data;
  assert.equal(file.mime, 'application/pdf');
  assert.ok(file.name.startsWith('Salary payment receipt Sumi'));
  // In the staff file for those who see pay; not for a manager without it.
  assert.ok(s.call(s.owner, 'staff.get', { id: s.ids.sumi }).data.documents.some((d) => d.id === mine[0].receipt));
  assert.equal(s.call(s.manager, 'files.get', { id: mine[0].receipt }).error.code, 'NOT_FOUND');
  // A correction makes a new receipt; a cancelled payment has none.
  const fixed = s.call(s.owner, 'money.save', { kind: 'salary_paid', date: today(), amount: 4500, account_id: s.ids.cash, party_id: s.ids.sumi, period: month, replaces: paid.record_id, reason: 'Paid 4,500' }).data;
  const now = s.call(s.staff, 'payroll.mine').data.payments;
  assert.deepEqual(now.map((p) => [p.amount, Boolean(p.receipt)]), [[4500, true]]);
  assert.equal(s.call(s.staff, 'files.get', { id: mine[0].receipt }).error.code, 'NOT_FOUND');
  s.call(s.owner, 'money.cancel', { id: fixed.record_id, reason: 'Not paid after all' });
  assert.deepEqual(s.call(s.staff, 'payroll.mine').data.payments, []);
});
