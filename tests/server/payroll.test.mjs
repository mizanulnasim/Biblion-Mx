// Payslips, pay accounts and the staff pay kinds on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings, warningsOf } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const lastMonth = () => {
  const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};
const daysIn = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

function payroll() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff'), joined_on: plus(today(), -200), salary: 12000 });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager'), joined_on: plus(today(), -200), salary: 20000 });
  // No food allowance unless a test sets one; calendar months unless a
  // test sets the 11th (the default).
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  return s;
}

const pay = (s, fields) => s.call(s.owner, 'money.save', { date: today(), account_id: s.ids.cash, party_id: s.ids.sumi, ...fields }).data;
const row = (s, month, name) => s.call(s.owner, 'payroll.month', { month }).data.rows.find((r) => r.staff.name === name);

test('a payslip: salary, unpaid leave and the absent days a shareholder cuts', () => {
  const s = payroll();
  const month = lastMonth();
  s.call(s.manager, 'leave.apply', { staff_id: s.ids.sumi, kind: 'unpaid', from: `${month}-10`, to: `${month}-10`, reason: 'Personal' });
  const before = row(s, month, 'Sumi');
  assert.equal(before.issued, false);
  assert.equal(before.slip.unpaid_leave_days, 1);
  assert.ok(before.slip.absent_days > 10, 'no punches all month');
  assert.equal(s.call(s.manager, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 1 }).error.code, 'FORBIDDEN');
  const issued = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 1, note: 'Absent on the 3rd without notice' }).data;
  const expected = 12000 - Math.round((12000 * 2) / daysIn(month));
  assert.equal(issued.data.net, expected);
  assert.equal(s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.error.code, 'CONFLICT');
  assert.equal(s.call(s.owner, 'payroll.issue', { staff_id: s.ids.rafi, month, unpaid_absent_days: 999 }).data.error.fields.unpaid_absent_days.code, 'val.max');
  // Cancelled with a reason, then issued again.
  s.call(s.owner, 'payroll.cancel', { id: issued.record_id, reason: 'Absence was agreed' });
  assert.equal(s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.data.net, 12000 - Math.round(12000 / daysIn(month)));
});

test('joining in the middle of a month pays the days employed', () => {
  const s = payroll();
  const month = lastMonth();
  const id = s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name: 'Kamal', status: 'active', joined_on: `${month}-11`, salary: 9000 }).data.record_id;
  const days = daysIn(month) - 10;
  assert.equal(row(s, month, 'Kamal').slip.base, Math.round((9000 * days) / daysIn(month)));
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'fixed_30', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }] });
  assert.equal(row(s, month, 'Kamal').slip.base, Math.round((9000 * days) / 30));
  assert.ok(id);
});

test('the pay account: payslips owed, salary paid for a month, advances recovered by deductions', () => {
  const s = payroll();
  const month = lastMonth();
  const net = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.data.net;
  assert.equal(pay(s, { kind: 'salary_paid', amount: 5000 }).error.fields.period.code, 'val.required');
  assert.equal(pay(s, { kind: 'salary_paid', amount: 5000, period: month }).status, 'saved');
  assert.equal(row(s, month, 'Sumi').to_pay, net - 5000);
  assert.equal(pay(s, { kind: 'staff_deduction', amount: 100 }).error.fields.amount.code, 'val.over_advance');
  pay(s, { kind: 'staff_advance', amount: 2000 });
  assert.equal(pay(s, { kind: 'staff_deduction', amount: 500 }).status, 'saved');
  const account = row(s, month, 'Sumi').account;
  assert.deepEqual([account.owed, account.advance], [net - 5000 - 500, 1500]);
  // A manager can't pay staff.
  assert.equal(s.call(s.manager, 'money.save', { kind: 'salary_paid', date: today(), amount: 1, account_id: s.ids.cash, party_id: s.ids.sumi, period: month }).data.error.code, 'FORBIDDEN');
});

test('a salary is paid only once its payslip is issued, this month\'s or an overdue one', () => {
  const s = payroll();
  setSettings(s, 'payroll', { 'payroll.overdue_days': 0 });
  for (const month of [lastMonth(), today().slice(0, 7)]) {
    const refused = pay(s, { kind: 'salary_paid', amount: 5000, period: month });
    assert.deepEqual([refused.status, refused.error.fields], ['rejected', { period: { code: 'val.payslip_first', params: { name: 'Sumi', month } } }]);
    // Rafi's payslip isn't Sumi's.
    s.call(s.owner, 'payroll.issue', { staff_id: s.ids.rafi, month, unpaid_absent_days: 0 });
    assert.equal(pay(s, { kind: 'salary_paid', amount: 5000, period: month }).error.fields.period.code, 'val.payslip_first');
    assert.equal(row(s, month, 'Sumi').paid, 0);
    const id = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.record_id;
    const paid = pay(s, { kind: 'salary_paid', amount: 5000, period: month });
    assert.equal(paid.status, 'saved');
    // The payslip cancelled: what was paid stays and can be corrected; nothing new is paid.
    s.call(s.owner, 'payroll.cancel', { id, reason: 'Wrong days' });
    assert.equal(pay(s, { kind: 'salary_paid', amount: 100, period: month }).error.fields.period.code, 'val.payslip_first');
    assert.equal(pay(s, { kind: 'salary_paid', amount: 4000, period: month, replaces: paid.record_id, reason: 'Paid 4,000, not 5,000' }).status, 'saved');
    assert.equal(row(s, month, 'Sumi').paid, 4000);
  }
});

test('food allowance is earned by day from the rate in force', () => {
  const s = payroll();
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 100 }, { from: plus(today(), -9), amount: 150 }] });
  const earned = row(s, today().slice(0, 7), 'Sumi').account.food_earned;
  assert.equal(earned, 191 * 100 + 10 * 150);
  // Sumi's own rate from 4 days ago (today included: 5 days at 200).
  s.call(s.owner, 'salary.change', { staff_id: s.ids.sumi, from: plus(today(), -4), parts: [{ name: '', amount: 12000 }], food_rate: 200 });
  assert.equal(row(s, today().slice(0, 7), 'Sumi').account.food_earned, 191 * 100 + 5 * 150 + 5 * 200);
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'worked_days', 'food.rates': [{ from: '2000-01-01', amount: 100 }] });
  assert.equal(row(s, today().slice(0, 7), 'Sumi').account.food_earned, 0);
});

test('food allowance not on unpaid leave or absent days', () => {
  const s = payroll();
  // Not on unpaid leave or absent days: Sumi never punched in, so only her
  // days off (Fridays), the shop's closed holidays and today earn it.
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'skip_unpaid_absent', 'food.rates': [{ from: '2000-01-01', amount: 100 }] });
  const year = Number(today().slice(0, 4));
  const held = [year - 1, year].map((y) => s.call(s.owner, 'holidays.list', { year: y }).data);
  const closed = new Set(held.flatMap((h) => (h.treatment === 'closed' ? h.items.filter((x) => x.status === 'active').map((x) => x.date) : [])));
  let days = 0;
  for (let d = plus(today(), -200); d <= today(); d = plus(d, 1)) if (d === today() || closed.has(d) || new Date(`${d}T00:00:00Z`).getUTCDay() === 5) days++;
  assert.equal(row(s, today().slice(0, 7), 'Sumi').account.food_earned, days * 100);
});

test('a salary adjustment adds to or cuts the month\'s pay, is paid with it and shows on the payslip', () => {
  const s = payroll();
  const month = lastMonth();
  const before = row(s, month, 'Sumi');
  assert.equal(pay(s, { kind: 'salary_adjustment', amount: 1500, direction: 'in', period: month }).status, 'saved');
  pay(s, { kind: 'salary_adjustment', amount: 500, direction: 'out', period: month });
  assert.equal(pay(s, { kind: 'salary_adjustment', amount: 500, period: month }).error.fields.direction.code, 'val.required');
  const after = row(s, month, 'Sumi');
  assert.deepEqual([after.slip.adjustments, after.slip.net, after.account.owed], [1000, before.slip.net + 1000, before.account.owed + 1000]);
  // Not yet due, so pending until paid.
  setSettings(s, 'payroll', { 'payroll.overdue_days': 60 });
  const id = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.record_id;
  const slip = s.call(s.staff, 'payroll.payslip', { id }).data.slip;
  assert.deepEqual([slip.adjustments, slip.net], [1000, before.slip.net + 1000]);
  assert.equal(row(s, month, 'Sumi').state.status, 'pending');
  pay(s, { kind: 'salary_paid', amount: 1000, period: month });
  assert.deepEqual(row(s, month, 'Sumi').state, { status: 'partial', left: slip.net - 1000, days_late: 0 });
  pay(s, { kind: 'salary_paid', amount: slip.net - 1000, period: month });
  assert.deepEqual([row(s, month, 'Sumi').to_pay, row(s, month, 'Sumi').state.status], [0, 'paid']);
});

test('people see their own payslips, and only those with payroll.view see others\'', () => {
  const s = payroll();
  const month = lastMonth();
  // Not yet due, so pending until paid.
  setSettings(s, 'payroll', { 'payroll.overdue_days': 60 });
  const id = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 }).data.record_id;
  pay(s, { kind: 'salary_paid', amount: 12000, period: month });
  const mine = s.call(s.staff, 'payroll.mine').data;
  assert.equal(mine.payslips.length, 1);
  assert.equal(mine.account.owed, 0);
  const slip = s.call(s.staff, 'payroll.payslip', { id }).data;
  assert.deepEqual(slip.entries.map((e) => [e.kind, e.amount]), [['salary_paid', 12000]]);
  assert.equal(s.call(s.manager, 'payroll.payslip', { id }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.manager, 'payroll.month', {}).error.code, 'FORBIDDEN');
  // Shareholders have no staff record, so no staff payslip of their own.
  assert.equal(s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name: 'Owner', status: 'active', user_id: s.call(s.owner, 'meta.get').data.user.id, salary: 1 }).data.error.fields.user_id.code, 'val.owner_not_staff');
});

test('a shareholder\'s advance is recovered by a salary deduction', () => {
  const s = payroll();
  const save = (fields) => s.call(s.owner, 'money.save', { date: today(), party_id: s.ids.karim, ...fields }).data;
  assert.equal(save({ kind: 'shareholder_advance', amount: 1000, account_id: s.ids.cash }).status, 'saved');
  assert.equal(save({ kind: 'shareholder_deduction', amount: 1200 }).error.fields.amount.code, 'val.over_advance');
  assert.equal(save({ kind: 'shareholder_deduction', amount: 400 }).status, 'saved');
  const karim = s.call(s.owner, 'money.boot').data.shareholders.find((x) => x.id === s.ids.karim);
  assert.equal(karim.advance, 600);
});

test('the accounting month starts on the 11th by default; a payslip follows its dates', () => {
  const s = shop();
  const id = s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name: 'Kamal', status: 'active', joined_on: '2026-01-01', salary: 9000, days_off: [] }).data.record_id;
  const month = s.call(s.owner, 'payroll.month', { month: '2026-10' }).data;
  assert.deepEqual([month.period_from, month.period_to], ['2026-10-11', '2026-11-10']);
  assert.equal(month.rows.find((r) => r.staff.id === id).slip.month_days, 31);
});

test('salary history in parts, from a date: the payslip counts the days of each; issued months are kept', () => {
  const s = payroll();
  const month = lastMonth();
  const days = daysIn(month);
  // From the 11th of last month: 10 days at 12,000, the rest at 15,000.
  const change = s.call(s.owner, 'salary.change', { staff_id: s.ids.sumi, from: `${month}-11`, parts: [{ name: 'Basic', amount: 10000 }, { name: 'House rent', amount: 5000 }], note: 'Yearly raise' }).data;
  assert.equal(change.data.total, 15000);
  assert.equal(s.call(s.manager, 'salary.change', { staff_id: s.ids.sumi, from: today(), parts: [{ amount: 1 }] }).error.code, 'FORBIDDEN');
  const history = s.call(s.owner, 'salary.history', { staff_id: s.ids.sumi }).data;
  assert.deepEqual(history.changes.map((c) => c.total), [15000, 12000]);
  assert.equal(s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi').salary, 15000);
  const slip = row(s, month, 'Sumi').slip;
  assert.equal(slip.base, Math.round((12000 * 10 + 15000 * (days - 10)) / days));
  assert.deepEqual(slip.parts.map((p) => p.name), ['Basic', 'House rent']);
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 });
  const late = s.call(s.owner, 'salary.change', { staff_id: s.ids.sumi, from: `${month}-20`, parts: [{ amount: 16000 }] }).data;
  assert.equal(late.error.fields.from.code, 'val.payslip_issued');
});

test('unpaid leave cut is chosen when paying; an unpaid month is overdue after the set days', () => {
  const s = payroll();
  const month = lastMonth();
  s.call(s.manager, 'leave.apply', { staff_id: s.ids.sumi, kind: 'unpaid', from: `${month}-10`, to: `${month}-10`, reason: 'Personal' });
  assert.equal(s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_leave_days: 2, unpaid_absent_days: 0 }).data.error.fields.unpaid_leave_days.code, 'val.max');
  const issued = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_leave_days: 0, unpaid_absent_days: 0, note: 'Leave agreed as paid' }).data;
  assert.equal(issued.data.net, 12000);
  const sumi = row(s, month, 'Sumi');
  assert.deepEqual([sumi.slip.leave_days, sumi.slip.unpaid_leave_days], [1, 0]);
  // Last calendar month ended before today; with 0 days allowed it is overdue,
  // with the amount left, for payroll and for the person.
  setSettings(s, 'payroll', { 'payroll.overdue_days': 0 });
  assert.equal(row(s, month, 'Sumi').overdue, true);
  const mine = s.call(s.staff, 'payroll.mine').data.overdue;
  assert.deepEqual(mine.find((o) => o.month === month), { month, due_by: `${month}-${String(daysIn(month)).padStart(2, '0')}`, left: 12000, issued: true });
  // Not issued (Rafi's): overdue all the same.
  assert.equal(row(s, month, 'Rafi').overdue, true);
  assert.equal(warningsOf(s, s.owner, 'home.salary_overdue')[0].text.p.count >= 1, true);
  pay(s, { kind: 'salary_paid', amount: 10000, period: month });
  assert.equal(row(s, month, 'Sumi').to_pay, 2000);
  assert.equal(row(s, month, 'Sumi').overdue, true);
  const late = Math.round((Date.parse(today()) - Date.parse(`${month}-${String(daysIn(month)).padStart(2, '0')}`)) / DAY);
  assert.deepEqual(row(s, month, 'Sumi').state, { status: 'overdue', left: 2000, days_late: late });
  pay(s, { kind: 'salary_paid', amount: 2000, period: month });
  assert.equal(row(s, month, 'Sumi').overdue, false);
});

test('an advance repaid in instalments: the instalment is suggested as the month\'s deduction', () => {
  const s = payroll();
  pay(s, { kind: 'staff_advance', amount: 3000, instalment: 1000 });
  const account = () => row(s, lastMonth(), 'Sumi').account;
  assert.equal(account().instalment_due, 1000);
  pay(s, { kind: 'staff_deduction', amount: 1000 });
  assert.deepEqual([account().advance, account().instalment_due], [2000, 0]);
});

test('an unpaid half day cuts half a day\'s pay', () => {
  const s = payroll();
  const month = lastMonth();
  s.call(s.manager, 'leave.apply', { staff_id: s.ids.sumi, kind: 'unpaid', half: 'second', from: `${month}-12`, to: `${month}-12`, reason: 'Personal' });
  const slip = row(s, month, 'Sumi').slip;
  assert.equal(slip.leave_days, 0.5);
  assert.equal(slip.unpaid_cut, Math.round((12000 * 0.5) / daysIn(month)));
});

test('overtime is paid only to people with an hourly rate, the hours chosen when issuing', () => {
  const s = payroll();
  const month = lastMonth();
  // The 14th of last month: in at 10:00, out at 20:00 against 10:00–18:00.
  let date = `${month}-14`;
  while (new Date(`${date}T00:00:00Z`).getUTCDay() === 5) date = plus(date, 1);
  for (const [type, time] of [['in', '10:00'], ['out', '20:00']]) s.call(s.owner, 'attendance.fix', { staff_id: s.ids.sumi, date, type, time, reason: 'Stock-take' });
  const before = row(s, month, 'Sumi').slip;
  assert.deepEqual([before.overtime_min, before.overtime_hours, before.overtime_pay], [120, 0, 0]);
  const sumi = s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi');
  assert.equal(s.call(s.owner, 'staff.save', { reason: 'Registered for the test', ...sumi, days_off: sumi.days_off.map((day) => ({ day })), overtime_rate: 100, pin: null }).data.status, 'saved');
  // A rate alone isn't enough: the shop must allow overtime pay (off to start).
  assert.equal(row(s, month, 'Sumi').slip.overtime_pay, 0);
  setSettings(s, 'payroll', { 'payroll.overtime_paid': true });
  assert.deepEqual([row(s, month, 'Sumi').slip.overtime_hours, row(s, month, 'Sumi').slip.overtime_pay], [2, 200]);
  assert.equal(s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0, overtime_hours: 3 }).data.error.fields.overtime_hours.code, 'val.max');
  const issued = s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0, overtime_hours: 1.5 }).data;
  assert.equal(issued.data.net, 12000 - Math.round((12000 * row(s, month, 'Sumi').slip.leave_days) / daysIn(month)) + 150);
});

test('pay staff: this month per person with what to pay; vendor bills: who is owed', () => {
  const s = payroll();
  const month = today().slice(0, 7);
  const sumi = () => s.call(s.owner, 'pay.staff').data.rows.find((r) => r.staff.name === 'Sumi');
  assert.equal(s.call(s.owner, 'pay.staff').data.month, month);
  // A draft isn't offered for paying; issued, what is left is.
  assert.deepEqual([sumi().to_pay, sumi().unissued, sumi().state.status], [0, true, 'pending']);
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 });
  assert.deepEqual([sumi().to_pay, sumi().unissued], [sumi().salary, false]);
  pay(s, { kind: 'salary_paid', amount: 2000, period: month });
  assert.deepEqual([sumi().paid, sumi().to_pay, sumi().state.status], [2000, sumi().salary - 2000, 'partial']);
  const vendor = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Milk Vita', status: 'active' }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: today(), amount: 900, party_id: vendor, ref: 'B-1' });
  assert.deepEqual(s.call(s.owner, 'pay.vendors').data.items.map((v) => [v.name, v.owed]), [['Milk Vita', 900]]);
  assert.equal(s.call(s.staff, 'pay.staff').error.code, 'FORBIDDEN');
});

test('food allowance: weeks from the day set, paid oldest first, and the day it is paid up to (ahead too)', () => {
  const s = payroll();
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 100 }], 'food.week_start': '0' });
  const account = () => row(s, today().slice(0, 7), 'Sumi').account;
  // Every week starts on a Sunday.
  assert.ok(account().food_weeks.every((w) => new Date(`${w.from}T00:00:00Z`).getUTCDay() === 0));
  const earned = account().food_earned;
  pay(s, { kind: 'food_paid', amount: earned - 150 });
  // Everything but the last day and a half: paid up to the day before yesterday.
  assert.equal(account().food_paid_up_to, plus(today(), -2));
  const last = account().food_weeks.at(-1);
  assert.equal(last.earned - last.paid, 150);
  // Paid three days ahead.
  pay(s, { kind: 'food_paid', amount: 450 });
  assert.equal(account().food_paid_up_to, plus(today(), 3));
});

test('a staff member\'s or shareholder\'s due is taken back from their pay', () => {
  const s = payroll();
  const month = lastMonth();
  const contact = (fields) => s.call(s.owner, 'setup.contact.save', { name: 'x', status: 'active', ...fields }).data;
  assert.equal(contact({ name: 'Both', staff_id: s.ids.sumi, shareholder_id: s.ids.karim }).error.fields.shareholder_id.code, 'val.one_of');
  const sumiDue = contact({ name: 'Sumi (staff)', staff_id: s.ids.sumi }).record_id;
  const karimDue = contact({ name: 'Karim (shareholder)', shareholder_id: s.ids.karim }).record_id;
  const plain = contact({ name: 'A customer' }).record_id;
  const save = (fields) => s.call(s.owner, 'money.save', { date: today(), account_id: s.ids.cash, ...fields }).data;
  save({ kind: 'due_taken', amount: 500, party_id: sumiDue });
  const before = row(s, month, 'Sumi');
  assert.equal(save({ kind: 'due_from_pay', amount: 500, party_id: plain, period: month }).error.fields.party_id.code, 'val.not_pay_person');
  assert.equal(save({ kind: 'due_from_pay', amount: 500, party_id: sumiDue, period: month }).status, 'saved');
  const after = row(s, month, 'Sumi');
  assert.deepEqual([after.paid - before.paid, before.account.owed - after.account.owed, after.account.dues_taken], [500, 500, 500]);
  assert.equal(s.call(s.owner, 'money.boot').data.contacts.find((c) => c.id === sumiDue).due, 0);
  // A shareholder's: off what the shop owes them.
  const owed = () => s.call(s.owner, 'shareholders.view').data.statements.find((x) => x.id === s.ids.karim);
  const was = owed().owed_to_them;
  save({ kind: 'due_from_pay', amount: 300, party_id: karimDue, period: month });
  assert.deepEqual([was - owed().owed_to_them, owed().dues_taken], [300, 300]);
});

test('a manager\'s salary change waits for a shareholder; no adjustment cuts nothing for unpaid days; the pay method stays private', () => {
  const s = payroll();
  const month = lastMonth();
  // A manager with salary rights (granted to them here) changes a salary: it waits.
  const managerUser = s.call(s.owner, 'users.list', {}).data.items.find((u) => u.username === 'manager');
  s.call(s.owner, 'users.save', { ...managerUser, grants: [{ perm: 'salary.edit' }, { perm: 'salary.view' }], denies: [], reason: 'Salary rights for the test' });
  const asked = s.call(s.manager, 'salary.change', { staff_id: s.ids.sumi, from: today(), parts: [{ name: '', amount: 15000 }], note: 'Promotion' }).data;
  assert.equal(asked.data.status, 'waiting');
  assert.equal(s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi').salary, 12000);
  assert.ok(s.call(s.owner, 'notify.list', {}).data.items.some((n) => n.text.t === 'ntf.salary_change'));
  s.call(s.owner, 'salary.decide', { id: asked.record_id, decision: 'accept' });
  assert.equal(s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi').salary, 15000);
  // No adjustment: unpaid days aren't cut.
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'none' });
  assert.equal(row(s, month, 'Sumi').slip.unpaid_cut, 0);
  // The pay method and account: with the salary, private.
  const now = s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi');
  s.call(s.owner, 'staff.save', { reason: 'x', ...now, days_off: now.days_off.map((day) => ({ day })), pay_method: 'bkash', pay_account: '01711000000', pin: null });
  assert.equal(s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi').pay_method, 'bkash');
  assert.equal(s.call(s.staff, 'staff.list', {}).error.code, 'FORBIDDEN');
});

test('overtime shows to shareholders only: attendance for a manager or the person carries none', () => {
  const s = payroll();
  const month = lastMonth();
  let date = `${month}-14`;
  while (new Date(`${date}T00:00:00Z`).getUTCDay() === 5) date = plus(date, 1);
  for (const [type, time] of [['in', '10:00'], ['out', '20:00']]) s.call(s.owner, 'attendance.fix', { staff_id: s.ids.sumi, date, type, time, reason: 'Stock-take' });
  const asked = { staff_id: s.ids.sumi, month };
  const owner = s.call(s.owner, 'attendance.staff', asked).data;
  assert.equal(owner.totals.overtime_min, 120);
  const manager = s.call(s.manager, 'attendance.staff', asked);
  assert.equal(manager.ok, true, JSON.stringify(manager.error));
  assert.doesNotMatch(JSON.stringify(manager.data), /overtime_min/);
  assert.equal(manager.data.totals.worked_min, owner.totals.worked_min);
  for (const action of ['attendance.today', 'attendance.board', 'team.today']) assert.doesNotMatch(JSON.stringify(s.call(s.manager, action, {}).data), /overtime_min/, action);
  // The hours report has the column for a shareholder only.
  const cols = (who) => s.call(who, 'reports.get', { report: 'hr_hours', from: `${month}-01`, to: date }).data.model.blocks[0].columns.length;
  assert.equal(cols(s.owner) - cols(s.manager), 1);
});
