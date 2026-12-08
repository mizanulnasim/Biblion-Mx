// Payroll: each accounting month's payslip per person, each person's
// salary history and pay account.
//
// A payslip is worked out from the salary in force on each day (its
// history, in parts, from dates), the days employed, and the unpaid leave
// and absent days a shareholder chooses to cut when paying
// (shared/hr/pay.js). Until it is issued it is a draft that follows
// attendance and leave; once issued its figures stay as they were. A
// month's salary is paid only once its payslip is issued (owner's choice,
// 3 Dec 2026). One not fully paid some days after the month ends is
// overdue, issued or not (owner decision).
// Advances may be repaid in instalments: the month's instalment is
// suggested as a deduction. Food allowance is shown by week (from the
// day set, Saturday to start), paid oldest week first, with the day it is
// paid up to.
//
// The pay account: what the shop owes the person (starting balance +
// issued payslips + food allowance earned − salary and food paid −
// deductions ± salary adjustments) and the advance they owe back (starting
// advance + advances − deductions). Payments are money entries (Salary
// paid, Food allowance paid, Advance given, Salary deduction); Bonus paid is
// paid as it is given; a Salary adjustment (+ or −) is paid with its month's
// salary.
//
// Everyone sees their own payslips and pay account without a permission.

import { AppError } from '../../shared/contract/errors.js';
import { openingFigure } from './opening.js';
import { saved } from '../../shared/contract/reply.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { leaveDays } from '../../shared/hr/leave.js';
import { addDays, datesBetween } from '../../shared/hr/plan.js';
import { employedDates, foodEarned, foodPaidUpTo, foodRateOf, foodWeeks, instalmentDue, payslipFigures, periodKey, periodOf, salaryOn, salaryTotal } from '../../shared/hr/pay.js';
import { payEffect } from '../../shared/money/kinds.js';
import { owedStatus } from '../../shared/money/owed.js';
import { setting, monthStarts } from '../kernel/settings.js';
import { attendanceMonth } from './attendance.js';
import { planner } from './rota.js';
import { joinedOn, staffOfUser } from './staff.js';
import { tell } from '../kernel/notify.js';
import { logOpen } from '../kernel/opened.js';
import { advancesOf, advancesToPay, advancesWaiting } from './advances.js';
import { receiptsOf } from './pay-receipt.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
// The weeks of food allowance shown on a pay account.
const FOOD_WEEKS_SHOWN = 6;
// The salary payments listed with their receipts on a pay account.
const PAYMENTS_SHOWN = 12;
const counts = (e) => e.status === 'active';
const today = (db) => dhakaDate(db.now.getTime());

const period = (db, key) => periodOf(key, monthStarts(db));
const thisPeriod = (db) => periodKey(today(db), monthStarts(db));

// A person's salary history, oldest first. Before any change was recorded,
// the staff record's salary, in one part.
// Salary changes in force (one waiting for a shareholder doesn't count yet).
const inForce = (c) => c.status !== 'waiting' && c.status !== 'declined';

function salaryChanges(db, staff) {
  const rows = db.all('Salary_Changes').filter((c) => c.staff_id === staff.id && inForce(c)).sort((a, b) => (a.from < b.from ? -1 : 1));
  if (rows.length || !staff.salary) return rows;
  return [{ from: joinedOn(staff), parts: [{ name: '', amount: staff.salary }], total: staff.salary }];
}

function partsOn(changes, date) {
  let found = changes[0] || null;
  for (const c of changes) if (c.from <= date) found = c;
  return found ? found.parts : [];
}

// The figures a payslip for this person and month would have now; the
// unpaid leave and absent days found, all cut unless `cut` says otherwise.
function draft(db, staff, month, p = planner(db), cut = {}) {
  const per = period(db, month);
  const employed = employedDates(per, joinedOn(staff), staff.left_on);
  const changes = salaryChanges(db, staff);
  // Unpaid leave, whole days and half days (counted 0.5).
  const unpaid = employed.map((d) => ({ date: d, plan: p.plan(staff, d) })).filter((x) => x.plan.leave_kind === 'unpaid');
  const att = attendanceMonth(db, staff, { from: per.from, to: per.to });
  const absent = att.days.filter((d) => d.state === 'absent').length;
  // Overtime is paid only when the shop allows it, to people with an hourly
  // rate; all of it unless `cut` says how many hours.
  const rate = setting(db, 'payroll.overtime_paid') ? staff.overtime_rate || 0 : 0;
  const overtimeHours = rate ? (cut.overtime ?? Math.round((att.totals.overtime_min / 60) * 100) / 100) : 0;
  const leaveTaken = leaveDays(unpaid.map((x) => ({ ...p.base(staff, x.date), half: x.plan.half_leave || '' })), setting(db, 'leave.day_counting'));
  const leaveCut = cut.leave ?? leaveTaken;
  const absentCut = cut.absent ?? 0;
  return {
    month, period_from: per.from, period_to: per.to, parts: partsOn(changes, employed.length ? employed[employed.length - 1] : per.to),
    leave_days: leaveTaken, absent_days: absent, unpaid_leave_days: leaveCut, unpaid_absent_days: absentCut,
    overtime_min: att.totals.overtime_min, overtime_hours: overtimeHours, overtime_rate: rate,
    ...payslipFigures({
      period_days: per.days, day_salaries: employed.map((d) => salaryOn(changes, d)),
      divisor_rule: setting(db, 'payroll.unpaid_divisor'), unpaid_leave_days: leaveCut, unpaid_absent_days: absentCut,
      overtime_pay: Math.round(overtimeHours * rate),
    }),
  };
}

// The person's food allowance a day, by date.
const foodRate = (db, staff) => foodRateOf(setting(db, 'food.rates'), salaryChanges(db, staff));

// Days that earn food allowance, from joining to today (or leaving).
function foodDates(db, staff, p) {
  const last = staff.left_on && staff.left_on < today(db) ? staff.left_on : today(db);
  const all = joinedOn(staff) <= last ? datesBetween(joinedOn(staff), last) : [];
  const rule = setting(db, 'food.unpaid_rule');
  if (rule === 'every_day') return all;
  const unpaid = (d) => p.plan(staff, d).kind === 'leave' && p.plan(staff, d).leave_kind === 'unpaid';
  if (rule === 'skip_unpaid') return all.filter((d) => !unpaid(d));
  const worked = new Set(db.all('Punches').filter((x) => x.staff_id === staff.id && x.type === 'in' && (x.status === 'ok' || x.status === 'check')).map((x) => x.date));
  if (rule === 'worked_days') return all.filter((d) => worked.has(d));
  // Absent: a past working day with no punch in.
  const absent = (d) => d < today(db) && p.plan(staff, d).kind === 'work' && !worked.has(d);
  return all.filter((d) => !unpaid(d) && !absent(d));
}

// A person's pay for an accounting month, for the month's figures: the
// issued payslip's net (else the draft's) and the food allowance earned in it.
export function monthPay(db, staff, month, p = planner(db)) {
  const per = period(db, month);
  if (!employedDates(per, joinedOn(staff), staff.left_on).length) return { net: 0, food: 0 };
  const slip = db.all('Payslips').find((s) => s.staff_id === staff.id && s.month === month && s.status === 'issued');
  const net = (slip ? slip.net : salaryChanges(db, staff).length ? draft(db, staff, month, p).net : 0) + adjustmentsFor(db, staff.id, month);
  const food = foodEarned(foodRate(db, staff), foodDates(db, staff, p).filter((d) => d >= per.from && d <= per.to));
  return { net, food };
}

export function payAccount(db, staff, p = planner(db)) {
  const opening = db.all('Pay_Openings').find((o) => o.staff_id === staff.id) || { owed: 0, advance: 0 };
  const slips = db.all('Payslips').filter((s) => s.staff_id === staff.id && s.status === 'issued');
  const entries = db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id);
  const food = foodEarned(foodRate(db, staff), foodDates(db, staff, p));
  // A confirmed final settlement adds unused leave paid out and takes off
  // notice short (server/modules/separation.js).
  const settled = db.all('Separations').filter((x) => x.staff_id === staff.id && (x.status === 'settled' || x.status === 'completed'))
    .reduce((t, x) => t + x.settlement.leave_pay - x.settlement.notice_cut + (x.settlement.adjust_total || 0), 0);
  const dues = duesFromPay(db, staff.id).reduce((t, e) => t + e.amount, 0);
  let owed = (opening.owed || 0) + slips.reduce((t, s) => t + s.net, 0) + food + settled - dues;
  let advance = opening.advance || 0;
  for (const e of entries) {
    const effect = payEffect(e);
    owed += effect.owed;
    advance += effect.advance;
  }
  const sum = (kind) => entries.filter((e) => e.kind === kind).reduce((t, e) => t + e.amount, 0);
  // The advance instalment due this month, less deductions already made in it.
  const per = period(db, thisPeriod(db));
  const deductedNow = entries.filter((e) => e.kind === 'staff_deduction' && e.date >= per.from && e.date <= per.to).reduce((t, e) => t + e.amount, 0);
  const advances = [
    ...(opening.advance ? [{ date: '', amount: opening.advance, instalment: 0 }] : []),
    ...entries.filter((e) => e.kind === 'staff_advance').map((e) => ({ date: e.date, amount: e.amount, instalment: (e.details && e.details.instalment) || 0 })),
  ];
  const due = Math.max(0, instalmentDue(advances, sum('staff_deduction') - deductedNow) - deductedNow);
  return {
    opening_owed: opening.owed || 0, opening_advance: opening.advance || 0, payslips: slips.reduce((t, s) => t + s.net, 0), food_earned: food, settlement: settled,
    salary_paid: sum('salary_paid'), food_paid: sum('food_paid'), dues_taken: dues, deductions: sum('staff_deduction'), advances: sum('staff_advance'), bonuses: sum('bonus_paid'),
    owed: Math.round(owed), advance: Math.round(advance), instalment_due: Math.min(due, Math.round(advance)),
    food_weeks: foodWeeks(foodRate(db, staff), foodDates(db, staff, p), Number(setting(db, 'food.week_start')), sum('food_paid')).slice(-FOOD_WEEKS_SHOWN),
    food_paid_up_to: foodPaidUpTo(foodRate(db, staff), foodDates(db, staff, p), sum('food_paid'), today(db)),
  };
}

// A person's salary adjustments for a month: added (+) or cut (−), paid
// with that month's salary and shown on its payslip.
function adjustmentsFor(db, staffId, month) {
  return db.all('Transactions').filter((e) => counts(e) && e.kind === 'salary_adjustment' && e.party_id === staffId && e.period === month)
    .reduce((t, e) => t + (e.direction === 'out' ? -e.amount : e.amount), 0);
}

// A payslip's (or draft's) figures with the month's adjustments in its net.
function adjusted(db, staffId, figures) {
  const adjustments = adjustmentsFor(db, staffId, figures.month);
  return { ...figures, adjustments, net: figures.net + adjustments };
}

const slipView = (s) => ({
  id: s.id, month: s.month, period_from: s.period_from, period_to: s.period_to, staff_id: s.staff_id, salary: s.salary, parts: s.parts || [],
  month_days: s.month_days, divisor: s.divisor, employed_days: s.employed_days, base: s.base, leave_days: s.leave_days,
  unpaid_leave_days: s.unpaid_leave_days, absent_days: s.absent_days, unpaid_absent_days: s.unpaid_absent_days,
  unpaid_cut: s.unpaid_cut, overtime_min: s.overtime_min || 0, overtime_hours: s.overtime_hours || 0, overtime_rate: s.overtime_rate || 0, overtime_pay: s.overtime_pay || 0,
  net: s.net, note: s.note, status: s.status, cancel_reason: s.cancel_reason, issued_at: s.issued_at,
});

// The person's dues taken back from their pay (their due contacts' entries).
function duesFromPay(db, staffId) {
  const mine = new Set(db.all('Due_Contacts').filter((c) => c.staff_id === staffId).map((c) => c.id));
  return mine.size ? db.all('Transactions').filter((e) => counts(e) && e.kind === 'due_from_pay' && mine.has(e.party_id)) : [];
}

// Paid for a month's salary (`net`): salary paid for it, dues taken back
// from it and advances taken back from pay. What names no month, or is
// more than its month's salary, settles the oldest open item first
// (rulebook 6.7): the opening figure, then each issued payslip in turn.
function paidFor(db, staffId, month, net) {
  const pay = [
    ...db.all('Transactions').filter((e) => counts(e) && e.party_id === staffId && (e.kind === 'salary_paid' || e.kind === 'staff_deduction')),
    ...duesFromPay(db, staffId),
  ];
  const sum = (list) => list.reduce((t, e) => t + e.amount, 0);
  const opening = (db.all('Pay_Openings').find((o) => o.staff_id === staffId) || { owed: 0 }).owed || 0;
  const items = [
    { month: '', net: opening },
    ...db.all('Payslips').filter((s) => s.staff_id === staffId && s.status === 'issued' && s.month !== month).map((s) => ({ month: s.month, net: s.net + adjustmentsFor(db, staffId, s.month) })),
    { month, net },
  ].sort((a, b) => (a.month < b.month ? -1 : 1));
  let pool = sum(pay.filter((e) => !e.period));
  for (const item of items) {
    const named = item.month ? sum(pay.filter((e) => e.period === item.month)) : 0;
    item.paid = Math.min(Math.max(item.net, 0), named);
    item.extra = named - item.paid;
    pool += item.extra;
  }
  for (const item of items) {
    const more = Math.min(Math.max(item.net - item.paid, 0), pool);
    item.paid += more;
    pool -= more;
  }
  // What nothing needed stays shown with the month it named.
  const mine = items.find((x) => x.month === month);
  return mine.paid + Math.min(mine.extra, pool);
}

// The last day a month's salary may be paid: this many days after the
// month ends (the 11 Nov – 10 Dec month is due by 17 Dec).
const dueBy = (db, per) => addDays(per.to, setting(db, 'payroll.overdue_days'));
// Whether a month's salary is overdue: some still to pay after it was due.
const overdue = (db, per, toPay) => toPay > 0 && today(db) > dueBy(db, per);
// How many accounting months back to look for overdue salaries.
const OVERDUE_MONTHS = 12;

// What to look at in a draft before it is issued: absent days (never cut
// by themselves), unpaid leave cut, overtime paid, part of the month
// worked, and no way set to pay the person.
function slipWarnings(staff, f) {
  return [
    ...(f.absent_days ? [{ t: 'pay.warn.absent', p: { count: f.absent_days } }] : []),
    ...(f.unpaid_leave_days ? [{ t: 'pay.warn.unpaid_leave', p: { count: f.unpaid_leave_days } }] : []),
    ...(f.overtime_pay ? [{ t: 'pay.warn.overtime', p: { hours: f.overtime_hours } }] : []),
    ...(f.employed_days < f.month_days ? [{ t: 'pay.warn.part_month', p: { days: f.employed_days, of: f.month_days } }] : []),
    ...(staff.pay_method ? [] : [{ t: 'pay.warn.no_method', p: {} }]),
  ];
}

// The month's payroll: everyone employed in it, with their draft or issued
// payslip, what has been paid for the month (and whether it is overdue),
// and their pay account.
function monthView(ctx, input) {
  const { db } = ctx;
  const month = input.month || thisPeriod(db);
  const per = period(db, month);
  const p = planner(db);
  const slips = db.all('Payslips').filter((s) => s.month === month && s.status === 'issued');
  const rows = db.all('Staff')
    .filter((s) => employedDates(per, joinedOn(s), s.left_on).length && (s.status === 'active' || (s.left_on && s.left_on >= per.from)))
    .filter((s) => s.salary || salaryChanges(db, s).length || slips.some((x) => x.staff_id === s.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => {
      const slip = slips.find((x) => x.staff_id === s.id);
      const figures = adjusted(db, s.id, slip ? slipView(slip) : draft(db, s, month, p));
      const paid = paidFor(db, s.id, month, figures.net);
      const toPay = Math.max(0, figures.net - paid);
      return {
        staff: { id: s.id, name: s.name, position: s.position, status: s.status }, issued: Boolean(slip), slip: figures,
        // The issuer's own payslip, which someone else issues; and what to
        // look at before issuing a draft.
        own: Boolean(ctx.user) && s.user_id === ctx.user.id, warnings: slip ? [] : slipWarnings(s, figures),
        paid, to_pay: toPay, overdue: overdue(db, per, toPay), state: owedStatus({ amount: figures.net, paid, dueBy: dueBy(db, per), today: today(db) }),
        account: payAccount(db, s, p),
      };
    });
  return { month, current: thisPeriod(db), period_from: per.from, period_to: per.to, due_by: dueBy(db, per), rows };
}

// The month's payslips (issued or draft) for the payroll report.
export const payrollMonth = (db, month) => monthView({ db }, { month });

// The month's salaries for the salary report: each person's payslip (or
// draft), paid for the month and still to pay; food allowance earned and
// paid in it; and their advance before, given, taken back and after.
export function salaryReport(db, month) {
  const view = monthView({ db }, { month });
  const p = planner(db);
  const inP = (e) => e.date >= view.period_from && e.date <= view.period_to;
  return {
    period_from: view.period_from, period_to: view.period_to, due_by: view.due_by,
    rows: view.rows.map((r) => {
      const staff = db.get('Staff', r.staff.id);
      const mine = db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id);
      const sum = (kind, f) => mine.filter((e) => e.kind === kind && f(e)).reduce((t, e) => t + e.amount, 0);
      const opening = (db.all('Pay_Openings').find((o) => o.staff_id === staff.id) || { advance: 0 }).advance || 0;
      const advanceTo = (date) => opening + mine.filter((e) => e.date <= date).reduce((t, e) => t + payEffect(e).advance, 0);
      return {
        name: r.staff.name, position: r.staff.position || '', salary: r.slip.salary, net: r.slip.net, paid: r.paid, to_pay: r.to_pay, overdue: r.overdue,
        food_earned: monthPay(db, staff, month, p).food, food_paid: sum('food_paid', inP),
        advance_before: Math.round(advanceTo(addDays(view.period_from, -1))), advance_given: sum('staff_advance', inP),
        deducted: sum('staff_deduction', inP), advance_after: Math.round(advanceTo(view.period_to)),
      };
    }),
  };
}

// What the shop owed a person in pay at the end of a date: their opening
// figure, payslips for months ended by then, food allowance earned to it
// and a settlement on leaving by its last day, less pay given by then.
function staffOwedOn(db, staff, date, p) {
  const opening = (db.all('Pay_Openings').find((o) => o.staff_id === staff.id) || { owed: 0 }).owed || 0;
  const slips = db.all('Payslips').filter((x) => x.staff_id === staff.id && x.status === 'issued' && x.period_to <= date).reduce((t, x) => t + x.net, 0);
  const food = foodEarned(foodRate(db, staff), foodDates(db, staff, p).filter((d) => d <= date));
  const settled = db.all('Separations').filter((x) => x.staff_id === staff.id && (x.status === 'settled' || x.status === 'completed') && x.last_day <= date)
    .reduce((t, x) => t + x.settlement.leave_pay - x.settlement.notice_cut + (x.settlement.adjust_total || 0), 0);
  const paid = db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id && e.date <= date).reduce((t, e) => t + payEffect(e).owed, 0);
  const dues = duesFromPay(db, staff.id).filter((e) => e.date <= date).reduce((t, e) => t + e.amount, 0);
  return Math.round(opening + slips + food + settled + paid - dues);
}

// A person's pay over a range of dates, for the payables report: owed
// before it, earned in it (payslips for months ending in it, food
// allowance, a leaving settlement), paid, taken back from advances, and
// owed at its end.
export function staffPayFigures(db, staff, from, to, p = planner(db)) {
  const inR = (d) => d >= from && d <= to;
  const slips = db.all('Payslips').filter((x) => x.staff_id === staff.id && x.status === 'issued' && inR(x.period_to)).reduce((t, x) => t + x.net, 0);
  const food = foodEarned(foodRate(db, staff), foodDates(db, staff, p).filter(inR));
  const settled = db.all('Separations').filter((x) => x.staff_id === staff.id && (x.status === 'settled' || x.status === 'completed') && inR(x.last_day))
    .reduce((t, x) => t + x.settlement.leave_pay - x.settlement.notice_cut + (x.settlement.adjust_total || 0), 0);
  const sum = (kinds) => db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id && kinds.includes(e.kind) && inR(e.date)).reduce((t, e) => t + e.amount, 0);
  // Salary adjustments add to (or cut) what was earned; dues taken back
  // from pay settle it like a deduction.
  const adjustments = db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id && e.kind === 'salary_adjustment' && inR(e.date)).reduce((t, e) => t + payEffect(e).owed, 0);
  const dues = duesFromPay(db, staff.id).filter((e) => inR(e.date)).reduce((t, e) => t + e.amount, 0);
  return {
    start: staffOwedOn(db, staff, addDays(from, -1), p), earned: Math.round(slips + food + settled + adjustments), paid: sum(['salary_paid', 'food_paid']),
    other: sum(['staff_deduction']) + dues, end: staffOwedOn(db, staff, to, p),
  };
}

// The day the app's records start: the setting, else the day it was set up.
export function recordsStart(db) {
  const set = setting(db, 'accounting.start_date');
  if (set) return set;
  const setUp = db.all('Users').reduce((first, u) => (u.created_at < first ? u.created_at : first), db.nowIso);
  return dhakaDate(Date.parse(setUp));
}

// The months before this one whose due date has passed, newest first, from
// the month the app was set up (pay before it is in the starting balances).
function pastDue(db) {
  const startDay = monthStarts(db);
  const firstMonth = periodKey(recordsStart(db), startDay);
  const out = [];
  let per = period(db, thisPeriod(db));
  for (let i = 0; i < OVERDUE_MONTHS; i++) {
    per = period(db, periodKey(addDays(per.from, -1), startDay));
    if (per.key < firstMonth) break;
    if (today(db) > dueBy(db, per)) out.push(per);
  }
  return out;
}

// A person's overdue salaries: [{month, due_by, left, issued}].
function overdueFor(db, staff, p) {
  return pastDue(db).filter((per) => employedDates(per, joinedOn(staff), staff.left_on).length).map((per) => {
    const slip = db.all('Payslips').find((s) => s.staff_id === staff.id && s.month === per.key && s.status === 'issued');
    const net = (slip ? slip.net : salaryChanges(db, staff).length ? draft(db, staff, per.key, p).net : 0) + adjustmentsFor(db, staff.id, per.key);
    return { month: per.key, due_by: dueBy(db, per), left: Math.max(0, net - paidFor(db, staff.id, per.key, net)), issued: Boolean(slip) };
  }).filter((x) => x.left > 0);
}

// Every month's salary overdue, person by person (for the daily email).
// Without its payslip (`issued` false), `left` is the draft's figure.
export function salaryOverdueList(db) {
  const p = planner(db);
  return db.all('Staff').filter((s) => s.status === 'active' || s.left_on)
    .flatMap((s) => overdueFor(db, s, p).map((x) => ({ staff_id: s.id, name: s.name, month: x.month, left: x.left, due_by: x.due_by, issued: x.issued })));
}

// For Home: how many months' salaries are overdue, across everyone.
export function salaryOverdue(ctx) {
  const { db } = ctx;
  if (!ctx.can('payroll.view')) return 0;
  const p = planner(db);
  return db.all('Staff').filter((s) => s.status === 'active' || s.left_on).reduce((n, s) => n + overdueFor(db, s, p).length, 0);
}

// A month's salary is paid only once the person's payslip for it is issued
// (owner's choice, 3 Dec 2026). A leaver's final pay keeps the final
// settlement's own rule: it is confirmed only once every payslip up to the
// last day is issued, and what is then owed is paid as one amount.
export function assertPayslipIssued(db, staffId, month) {
  if (db.all('Payslips').some((s) => s.staff_id === staffId && s.month === month && s.status === 'issued')) return;
  if (db.all('Separations').some((x) => x.staff_id === staffId && (x.status === 'settled' || x.status === 'completed'))) return;
  throw fieldError('period', 'val.payslip_first', { name: db.get('Staff', staffId).name, month });
}

// A closed month's payslips are locked too (rulebook 4.4).
const monthClosed = (db, month) => db.all('Month_Closings').some((c) => c.month === month && c.status === 'closed');

// The month may have payslips issued: not ahead, not closed.
function assertIssuable(db, month) {
  if (month > thisPeriod(db)) throw fieldError('month', 'val.not_future');
  if (monthClosed(db, month)) throw fieldError('month', 'val.month_locked', { date: month });
}

// Issues one payslip as its draft stands, with what the issuer chose to
// cut and pay; the person is told.
function issueSlip(ctx, staff, month, choices, note = '') {
  const { db } = ctx;
  const d = draft(db, staff, month, planner(db), choices);
  const row = db.insert('Payslips', {
    ...d, staff_id: staff.id, note, status: 'issued', cancel_reason: '', issued_by: ctx.user.id, issued_at: db.nowIso,
  });
  tell(ctx, staff.user_id, 'hr', 'msg.payslip_issued', { month: { mo: month }, net: { m: row.net } }, `/payslip?id=${row.id}`);
  return row;
}

function issue(ctx, input) {
  const { db } = ctx;
  const staff = db.get('Staff', input.staff_id);
  if (!staff) throw new AppError('NOT_FOUND');
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  assertIssuable(db, input.month);
  if (!salaryChanges(db, staff).length) throw fieldError('staff_id', 'val.no_salary');
  if (db.all('Payslips').some((s) => s.staff_id === staff.id && s.month === input.month && s.status === 'issued')) throw new AppError('CONFLICT', { by: '' });
  const found = draft(db, staff, input.month);
  const leave = input.unpaid_leave_days ?? found.leave_days;
  if (leave > found.leave_days) throw fieldError('unpaid_leave_days', 'val.max', { max: found.leave_days });
  if (input.unpaid_absent_days > found.absent_days) throw fieldError('unpaid_absent_days', 'val.max', { max: found.absent_days });
  const overtime = input.overtime_hours ?? found.overtime_hours;
  if (overtime > found.overtime_hours) throw fieldError('overtime_hours', 'val.max', { max: found.overtime_hours });
  const row = issueSlip(ctx, staff, input.month, { leave, absent: input.unpaid_absent_days, overtime }, input.note || '');
  return saved(row.id, { net: row.net });
}

// The whole month at once (rulebook 16.6): a shareholder issues every
// draft as it stands (unpaid leave cut, absent days not cut, all overtime
// paid); one already issued, or the shareholder's own, is left as it is.
function issueAll(ctx, { month }) {
  const { db } = ctx;
  if (ctx.level < 3) throw new AppError('FORBIDDEN');
  assertIssuable(db, month);
  let issued = 0;
  for (const r of monthView(ctx, { month }).rows) {
    const staff = db.get('Staff', r.staff.id);
    if (r.issued || r.own || !salaryChanges(db, staff).length) continue;
    issueSlip(ctx, staff, month, {});
    issued++;
  }
  if (!issued) throw new AppError('CONFLICT', { by: '' });
  return saved(null, { issued });
}

function cancel(ctx, { id, reason }) {
  const { db } = ctx;
  const slip = db.get('Payslips', id);
  if (!slip) throw new AppError('NOT_FOUND');
  if (slip.status !== 'issued') throw new AppError('CONFLICT', { by: '' });
  if (monthClosed(db, slip.month)) throw fieldError('id', 'val.month_locked', { date: slip.month });
  db.setReason(reason);
  db.update('Payslips', slip, { status: 'cancelled', cancel_reason: reason });
  return saved(slip.id);
}

// One payslip, as a document: the person's own, or anyone's with payroll.view.
// Whose pay and payslips a person may open: their own, or anyone's with
// payroll.view (Search everything finds payslips by the same rule).
export const payOpenTo = (ctx, staff) => staff.user_id === ctx.user.id || ctx.can('payroll.view');

function payslip(ctx, { id }) {
  const { db } = ctx;
  const slip = db.get('Payslips', id);
  if (!slip) throw new AppError('NOT_FOUND');
  const staff = db.get('Staff', slip.staff_id);
  if (!payOpenTo(ctx, staff)) throw new AppError('FORBIDDEN');
  // Someone else's payslip is a sensitive record.
  if (staff.user_id !== ctx.user.id) logOpen(ctx, 'Payslips', slip.id, staff.name);
  const inPeriod = (date) => date >= slip.period_from && date <= slip.period_to;
  const inMonth = db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id
    && (e.kind === 'salary_paid' ? e.period === slip.month : inPeriod(e.date) && ['staff_deduction', 'bonus_paid', 'food_paid', 'staff_advance'].includes(e.kind)));
  return {
    staff: { number: staff.number, name: staff.name, name_bn: staff.name_bn, position: staff.position, joined_on: joinedOn(staff) },
    slip: adjusted(db, staff.id, slipView(slip)),
    entries: inMonth.sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => ({ date: e.date, kind: e.kind, amount: e.amount })),
  };
}

// The person's own pay account and payslips; with payroll.view, anyone's
// (staff_id), for the Pay tab of their page.
function mine(ctx, { staff_id: staffId } = {}) {
  const { db } = ctx;
  const me = staffId ? db.get('Staff', staffId) : staffOfUser(db, ctx.user.id);
  if (!me) throw new AppError(staffId ? 'NOT_FOUND' : 'NO_STAFF');
  if (!payOpenTo(ctx, me)) throw new AppError('FORBIDDEN');
  const slips = db.all('Payslips').filter((s) => s.staff_id === me.id && s.status === 'issued').sort((a, b) => (a.month < b.month ? 1 : -1));
  const receipts = receiptsOf(db, me.id);
  const payments = db.all('Transactions').filter((e) => counts(e) && e.party_id === me.id && e.kind === 'salary_paid').sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, PAYMENTS_SHOWN);
  return {
    staff: { id: me.id, name: me.name }, account: payAccount(db, me), payslips: slips.map((s) => adjusted(db, me.id, slipView(s))), overdue: overdueFor(db, me, planner(db)),
    // Each salary payment with its receipt, and the advances asked for.
    payments: payments.map((e) => ({ id: e.id, date: e.date, month: e.period, amount: e.amount, receipt: receipts.get(e.id) || '' })),
    advances: advancesOf(db, me.id),
  };
}

function saveOpening(ctx, input) {
  const { db } = ctx;
  const staff = db.get('Staff', input.staff_id);
  if (!staff) throw new AppError('NOT_FOUND');
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  const row = db.all('Pay_Openings').find((o) => o.staff_id === staff.id);
  const fields = { owed: input.owed || 0, advance: input.advance || 0 };
  if (!row || row.owed !== fields.owed || row.advance !== fields.advance) openingFigure(ctx, fields.owed !== ((row && row.owed) || 0) ? 'owed' : 'advance', true);
  if (row) db.update('Pay_Openings', row, fields);
  else db.insert('Pay_Openings', { staff_id: staff.id, ...fields });
  return saved(staff.id, payAccount(db, staff));
}

// ---- Salary history ----------------------------------------------------------

// Keeps the staff record's salary to the one in force today (also run by
// the hourly job, for changes from a later date). Returns how many changed.
export function syncSalaries(db) {
  let changed = 0;
  for (const staff of db.all('Staff')) {
    const changes = db.all('Salary_Changes').filter((c) => c.staff_id === staff.id && inForce(c));
    if (!changes.length) continue;
    const now = salaryOn(changes, today(db));
    if (now !== staff.salary) {
      db.update('Staff', staff, { salary: now });
      changed++;
    }
  }
  return changed;
}

function history(ctx, { staff_id: staffId }) {
  const { db } = ctx;
  const staff = db.get('Staff', staffId);
  if (!staff) throw new AppError('NOT_FOUND');
  return {
    staff: { id: staff.id, name: staff.name, salary: staff.salary || 0 },
    changes: salaryChanges(db, staff).slice().reverse().map((c) => ({ id: c.id || '', from: c.from, parts: c.parts, total: c.total, food_rate: c.food_rate ?? null, note: c.note || '' })),
    // Changes a manager made, waiting for a shareholder.
    waiting: db.all('Salary_Changes').filter((c) => c.staff_id === staff.id && c.status === 'waiting').map((c) => ({ id: c.id, from: c.from, total: c.total, note: c.note || '' })),
  };
}

function changeSalary(ctx, input) {
  const { db } = ctx;
  const staff = db.get('Staff', input.staff_id);
  if (!staff) throw new AppError('NOT_FOUND');
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!input.parts.length) throw fieldError('parts', 'val.required');
  if (input.from < joinedOn(staff)) throw fieldError('from', 'val.before_joining');
  // A change before an issued payslip's month would leave that payslip wrong.
  const issued = db.all('Payslips').filter((s) => s.staff_id === staff.id && s.status === 'issued' && s.period_to >= input.from);
  if (issued.length) throw fieldError('from', 'val.payslip_issued', { month: issued[0].month });
  const fields = {
    parts: input.parts.map((x) => ({ name: x.name || '', amount: x.amount })), total: salaryTotal(input.parts), food_rate: input.food_rate,
    note: input.note || '', entered_by: ctx.user.id,
  };
  const same = db.all('Salary_Changes').find((c) => c.staff_id === staff.id && c.from === input.from);
  // The first recorded change keeps the salary from joining until it.
  if (!db.all('Salary_Changes').some((c) => c.staff_id === staff.id) && staff.salary && input.from > joinedOn(staff)) {
    db.insert('Salary_Changes', { staff_id: staff.id, from: joinedOn(staff), parts: [{ name: '', amount: staff.salary }], total: staff.salary, food_rate: null, note: '', entered_by: ctx.user.id });
  }
  // A change made by a manager waits for a shareholder (rulebook 16.6).
  const status = ctx.level >= 3 ? '' : 'waiting';
  const row = same && inForce(same) && !status ? db.update('Salary_Changes', same, { ...fields, status })
    : db.insert('Salary_Changes', { staff_id: staff.id, from: input.from, ...fields, status, decided_by: '' });
  syncSalaries(db);
  return saved(row.id, { total: fields.total, status: status || 'final' });
}

// Salary changes waiting for this shareholder (not their own).
export function salaryChangesWaiting(ctx) {
  if (ctx.level < 3) return [];
  return ctx.db.all('Salary_Changes').filter((c) => c.status === 'waiting' && c.entered_by !== ctx.user.id);
}

function decideSalary(ctx, { id, decision, note }) {
  const { db } = ctx;
  const c = db.get('Salary_Changes', id);
  if (!c || c.status !== 'waiting') throw new AppError('NOT_FOUND');
  if (ctx.level < 3) throw new AppError('FORBIDDEN');
  if (c.entered_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (decision === 'reject' && !note) throw fieldError('note', 'val.required');
  if (note) db.setReason(note);
  if (decision === 'accept') {
    // It replaces one in force from the same date.
    for (const old of db.all('Salary_Changes').filter((x) => x.id !== c.id && x.staff_id === c.staff_id && x.from === c.from && inForce(x))) db.update('Salary_Changes', old, { status: 'declined' });
  }
  db.update('Salary_Changes', c, { status: decision === 'accept' ? '' : 'declined', decided_by: ctx.user.id, note: note ? `${c.note ? `${c.note} · ` : ''}${note}` : c.note });
  syncSalaries(db);
  return saved(c.id);
}

// Pay staff: this month for each person working now: the salary (payslip
// or draft, with adjustments) and food allowance earned in it, what was paid
// in it, the salary still to pay for it with its status, the food allowance
// owed, and what the shop owes them overall (less than 0: paid ahead).
// unissued: the salary can't be paid yet, for want of its payslip, and has
// no amount to pay until then (the payslip settles the days cut).
function payStaff(ctx) {
  const { db } = ctx;
  const view = monthView(ctx, {});
  const p = planner(db);
  return {
    month: view.month, period_from: view.period_from, period_to: view.period_to, due_by: view.due_by,
    rows: view.rows.filter((r) => r.staff.status === 'active').map((r) => {
      const staff = db.get('Staff', r.staff.id);
      const paidIn = db.all('Transactions').filter((e) => counts(e) && e.party_id === staff.id && (e.kind === 'salary_paid' || e.kind === 'food_paid')
        && e.date >= view.period_from && e.date <= view.period_to).reduce((t, e) => t + e.amount, 0);
      return {
        staff: r.staff, salary: r.slip.net, food: monthPay(db, staff, view.month, p).food, paid: paidIn,
        // A salary is paid once its payslip is issued.
        to_pay: r.issued ? r.to_pay : 0, issued: r.issued, unissued: !r.issued && r.to_pay > 0, state: r.state, food_owed: Math.max(0, r.account.food_earned - r.account.food_paid), owed: r.account.owed,
      };
    }),
  };
}

// Staff pay not yet paid, line by line, for To pay. Salaries: this month's
// and every earlier month's overdue; `unissued` ones wait for their payslip
// and have no amount. Food: the allowance owed to each person working now.
export function staffPayLines(db) {
  const now = payStaff({ db });
  return {
    salaries: [
      ...salaryOverdueList(db).map((x) => ({ staff_id: x.staff_id, name: x.name, month: x.month, amount: x.issued ? x.left : 0, due_by: x.due_by, overdue: true, unissued: !x.issued })),
      ...now.rows.filter((r) => r.to_pay > 0 || r.unissued)
        .map((r) => ({ staff_id: r.staff.id, name: r.staff.name, month: now.month, amount: r.to_pay, due_by: now.due_by, overdue: r.state.status === 'overdue', unissued: r.unissued })),
    ],
    food: now.rows.filter((r) => r.food_owed > 0).map((r) => ({ staff_id: r.staff.id, name: r.staff.name, amount: r.food_owed })),
  };
}

// Salaries that can be paid now: this month's and every earlier month's
// overdue whose payslip is issued.
export function salariesToPay(db) {
  const lines = staffPayLines(db).salaries.filter((x) => x.amount > 0);
  return { count: new Set(lines.map((x) => x.staff_id)).size, total: Math.round(lines.reduce((t, x) => t + x.amount, 0)) };
}

export const PAYROLL_HANDLERS = {
  'pay.staff': payStaff,
  // With the advances asked for that this person decides or gives.
  'payroll.month': (ctx, input) => ({ ...monthView(ctx, input), advances: [...advancesWaiting(ctx), ...advancesToPay(ctx)] }),
  'payroll.issue': issue,
  'payroll.issue_all': issueAll,
  'payroll.cancel': cancel,
  'payroll.payslip': payslip,
  'payroll.mine': mine,
  'payroll.opening.save': saveOpening,
  'salary.history': history,
  'salary.change': changeSalary,
  'salary.decide': decideSalary,
};
