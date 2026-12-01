// Pay worked out the same way everywhere: the accounting month, a person's
// salary on a date, a month's payslip, food allowance earned (by week, at
// the shop's rate or the person's own), and
// the advance instalment due. Amounts are whole taka.
//
// The accounting month starts on a set day (Settings → Payroll; 1 is the
// calendar month). A month is named by the month it starts in: with the
// 11th, "2026-11" is 11 November to 10 December.
//
// Payslip for one person and month:
//   divisor        days in the period ('period_days') or 30 ('fixed_30');
//                  'none': no adjustment, unpaid days aren't cut
//   employed days  the period's days from joining to leaving
//   base           the salary for a whole period employed (by the days of
//                  each salary when it changed in the period); otherwise
//                  the salary of each day employed ÷ divisor
//   unpaid cut     salary ÷ divisor × (unpaid leave days and absent days a
//                  shareholder chose to cut), at the period's last salary
//   overtime pay   overtime hours chosen × the person's hourly rate
//   net            base − unpaid cut (never below zero) + overtime pay
// Payments, deductions and bonuses are not on the payslip's net: they move
// the person's pay account (shared/money/kinds.js, payEffect).

import { addDays, datesBetween } from './plan.js';

const pad = (n) => String(n).padStart(2, '0');
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// The day an accounting month starts on. `starts` is the day, or its
// history [{after: 'YYYY-MM', day}] when it was changed with months already
// closed: each day counts for the months after `after` (the first for all
// before). The month a change follows keeps its old start and runs to the
// day before the next month's new start, so no day is in two months or none.
function startOf(key, starts) {
  const day = typeof starts === 'number' ? starts : starts.reduce((d, s) => (key > s.after ? s.day : d), starts[0].day);
  const [y, m] = key.split('-').map(Number);
  return `${key}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

const nextKey = (key) => {
  const [y, m] = key.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
};

// The dates of accounting month `key` ("YYYY-MM") (a start day the month
// doesn't have means its last day).
export function periodOf(key, starts) {
  const from = startOf(key, starts);
  const to = addDays(startOf(nextKey(key), starts), -1);
  return { key, from, to, days: datesBetween(from, to).length };
}

// The accounting month a date falls in.
export function periodKey(date, starts) {
  const key = date.slice(0, 7);
  if (date >= startOf(key, starts)) return key;
  const [y, m] = key.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}

// The period's dates the person was employed.
export function employedDates(period, joinedOn, leftOn) {
  return datesBetween(period.from, period.to).filter((d) => d >= joinedOn && (!leftOn || d <= leftOn));
}

// A salary is made of parts [{name, amount}]; its total is what counts.
export const salaryTotal = (parts) => Math.round(parts.reduce((s, p) => s + p.amount, 0));

// The salary on a date: the latest change from on or before it
// ({from, total}); before the first change, the first one.
export function salaryOn(changes, date) {
  const sorted = changes.slice().sort((a, b) => (a.from < b.from ? -1 : 1));
  let found = sorted[0] || null;
  for (const c of sorted) if (c.from <= date) found = c;
  return found ? found.total : 0;
}

// day_salaries: the salary on each employed day of the period, in order.
export function payslipFigures({ period_days: periodDays, day_salaries: daySalaries, divisor_rule: rule, unpaid_leave_days: leaveDays, unpaid_absent_days: absentDays, overtime_pay: overtime = 0 }) {
  const divisor = rule === 'fixed_30' ? 30 : periodDays;
  const salary = daySalaries.length ? daySalaries[daySalaries.length - 1] : 0;
  const sum = daySalaries.reduce((s, x) => s + x, 0);
  let base;
  if (daySalaries.length < periodDays) base = Math.round(sum / divisor);
  else base = daySalaries.every((x) => x === salary) ? salary : Math.round(sum / periodDays);
  const cut = rule === 'none' ? 0 : Math.round((salary * (leaveDays + absentDays)) / divisor);
  return { salary, month_days: periodDays, divisor, employed_days: daySalaries.length, base, unpaid_cut: Math.min(cut, base), overtime_pay: overtime, net: Math.max(0, base - cut) + overtime };
}

// The allowance a day on `date`: the latest rate starting on or before it.
function rateOn(rates, date) {
  let amount = 0;
  for (const r of rates.slice().sort((a, b) => (a.from < b.from ? -1 : 1))) if (r.from <= date) amount = r.amount;
  return amount;
}

// One person's food allowance a day on a date: the rate in the salary in
// force then (food_rate, when set: null means the shop's), else the shop's
// rate. changes: [{from, food_rate}].
export function foodRateOf(rates, changes) {
  const sorted = changes.slice().sort((a, b) => (a.from < b.from ? -1 : 1));
  return (date) => {
    let own = null;
    for (const c of sorted) if (c.from <= date) own = c.food_rate ?? null;
    return own === null ? rateOn(rates, date) : own;
  };
}

// Food allowance earned on the given dates, at rateOf(date) a day.
export function foodEarned(rateOf, dates) {
  return Math.round(dates.reduce((sum, d) => sum + rateOf(d), 0));
}

// The day a week starts on for a date; startDay 0–6 (Sunday–Saturday).
function weekStart(date, startDay) {
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((wd - startDay + 7) % 7));
}

// Food allowance earned, by week, oldest first, with what is paid set
// against the oldest weeks first: [{from, to, earned, paid}].
export function foodWeeks(rateOf, dates, startDay, paid) {
  const weeks = new Map();
  for (const d of dates) {
    const from = weekStart(d, startDay);
    if (!weeks.has(from)) weeks.set(from, []);
    weeks.get(from).push(d);
  }
  let left = paid;
  return [...weeks.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([from, ds]) => {
    const earned = foodEarned(rateOf, ds);
    const covered = Math.min(earned, Math.max(0, left));
    left -= covered;
    return { from, to: addDays(from, 6), earned, paid: covered };
  });
}

// The last day food allowance is paid up to: the earning days covered by
// what was paid, oldest first; anything paid beyond them covers the days
// after `today` at today's rate (paid ahead). '' when nothing is covered.
export function foodPaidUpTo(rateOf, dates, paid, today) {
  let left = paid;
  let upTo = '';
  for (const d of dates) {
    if (left < rateOf(d)) return upTo;
    left -= rateOf(d);
    upTo = d;
  }
  const rate = rateOf(today);
  for (let d = addDays(today, 1); rate > 0 && left >= rate; d = addDays(d, 1)) {
    left -= rate;
    upTo = d;
  }
  return upTo;
}

// The deduction to suggest this month for advances repaid in instalments.
// advances: [{date, amount, instalment}] (instalment 0: all at once);
// repaid: what deductions have taken back so far, set against the oldest
// advances first.
export function instalmentDue(advances, repaid) {
  let left = repaid;
  let due = 0;
  for (const a of advances.slice().sort((x, y) => (x.date < y.date ? -1 : 1))) {
    const taken = Math.min(left, a.amount);
    left -= taken;
    const owing = a.amount - taken;
    if (owing > 0) due += a.instalment ? Math.min(a.instalment, owing) : owing;
  }
  return Math.round(due);
}
