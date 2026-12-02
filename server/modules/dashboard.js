// The Dashboard, for those who see all the money: what waits for them, urgent
// first; sales today against the same weekday last week and the same day
// last month, the month so far and where it is heading, books against café
// and by weekday; where money went, what is on hand and owed, and cash
// ahead (on hand less what falls due in 14 days); staff today and tomorrow;
// tasks; café stock running low; best-selling books; last night's closing;
// and what managers made final today. Each figure says where it comes from
// so the screen can open what is behind it.

import { roleById } from '../../shared/schema/permissions.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays, datesBetween } from '../../shared/hr/plan.js';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { monthStarts, setting } from '../kernel/settings.js';
import { approvalItems } from './approvals.js';
import { lookups } from './money.js';
import { balancesOn } from './reports.js';
import { publishersDueBy, supplierBalances } from './suppliers.js';
import { salaryOverdueList } from './payroll.js';
import { planner } from './rota.js';
import { tasksDue, tasksToCheck } from './tasks.js';
import { toOrder } from './to-order.js';
import { isDayClosed } from './closing.js';

// Money, in whole Taka (owner's choice).
const r2 = (n) => Math.round(n);
const AHEAD_DAYS = 14;
const WEEKDAY_DAYS = 28;
const TOP = 5;

// The same day of the previous month (its last day when shorter).
function sameDayLastMonth(date) {
  const [y, m, d] = date.split('-').map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  return `${py}-${String(pm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export function sales(db, today) {
  const period = periodOf(periodKey(today, monthStarts(db)), monthStarts(db));
  // Only the days looked at below: this month, four weeks back, the same day last month.
  const earliest = [period.from, addDays(today, -WEEKDAY_DAYS), sameDayLastMonth(today)].sort()[0];
  const shifts = new Map(db.since('Transactions', earliest).filter((e) => e.kind === 'daily_shift' && e.status === 'active').map((e) => [e.date, e]));
  const on = (date) => ({ date, amount: shifts.has(date) ? shifts.get(date).amount : null });
  const openDays = new Set(setting(db, 'org.open_days').map(Number));
  const open = (date) => openDays.has(new Date(`${date}T00:00:00Z`).getUTCDay());
  const month = datesBetween(period.from, today).map((d) => shifts.get(d)).filter(Boolean);
  const total = r2(month.reduce((a, e) => a + e.amount, 0));
  const books = r2(month.reduce((a, e) => a + (e.details.books_sales || 0), 0));
  // Each weekday's average over the last four weeks, Saturday first.
  const recent = datesBetween(addDays(today, -WEEKDAY_DAYS), addDays(today, -1)).map((d) => shifts.get(d)).filter(Boolean);
  const weekdays = [6, 0, 1, 2, 3, 4, 5].map((day) => {
    const of = recent.filter((e) => new Date(`${e.date}T00:00:00Z`).getUTCDay() === day);
    return { day, days: of.length, average: of.length ? r2(of.reduce((a, e) => a + e.amount, 0) / of.length) : 0 };
  });
  return {
    today: on(today), last_week: on(addDays(today, -7)), last_month: on(sameDayLastMonth(today)),
    month: {
      key: period.key, from: period.from, to: period.to, total, books, cafe: r2(total - books), days: month.length,
      // The average of the days with a shift, over the month's open days.
      projected: month.length ? Math.round((total / month.length) * datesBetween(period.from, period.to).filter(open).length) : null,
    },
    weekdays,
  };
}

// Every account's balance on a date, and what is on hand in all.
export function cashOn(db, date) {
  const accounts = balancesOn(db, date);
  return { accounts, on_hand: r2(accounts.reduce((a, b) => a + b.balance, 0)) };
}

// What the shop owes its vendors and publishers, in all.
export const owedToSuppliers = (db) => r2([...supplierBalances(db).values()].reduce((a, n) => a + Math.max(0, n), 0));

function money(db, today, period) {
  const names = lookups(db);
  const { accounts, on_hand: onHand } = cashOn(db, today);
  const spent = new Map();
  for (const e of db.since('Transactions', period.from)) {
    if (e.status !== 'active' || e.kind !== 'expense' || e.date < period.from || e.date > today) continue;
    spent.set(e.category_id, r2((spent.get(e.category_id) || 0) + e.amount));
  }
  const went = [...spent].map(([id, amount]) => ({ name: (names.get(id) || {}).name || '', amount })).sort((a, b) => b.amount - a.amount);
  // Falling due: publishers due within the days ahead, and salaries overdue.
  const publishers = publishersDueBy(db, today, addDays(today, AHEAD_DAYS)).reduce((a, d) => a + d.owed, 0);
  const salaries = salaryOverdueList(db).reduce((a, s) => a + s.left, 0);
  const due = r2(publishers + salaries);
  return {
    accounts, on_hand: onHand, owed: owedToSuppliers(db),
    went: [...went.slice(0, TOP), ...(went.length > TOP ? [{ name: '', amount: r2(went.slice(TOP).reduce((a, x) => a + x.amount, 0)) }] : [])],
    ahead: { due, publishers: r2(publishers), salaries: r2(salaries), left: r2(onHand - due), days: AHEAD_DAYS },
  };
}

export function staffToday(db, today) {
  const p = planner(db);
  const active = db.all('Staff').filter((s) => s.status === 'active' && (!s.joined_on || s.joined_on <= today));
  const working = (date) => active.filter((s) => p.plan(s, date).kind === 'work' && !(s.left_on && date > s.left_on)).length;
  const inNow = new Set(db.since('Punches', today).filter((x) => x.date === today && x.type === 'in' && (x.status === 'ok' || x.status === 'check')).map((x) => x.staff_id));
  return { today: working(today), in: active.filter((s) => inNow.has(s.id)).length, tomorrow: working(addDays(today, 1)), total: active.length };
}

function bestBooks(db, today) {
  const from = addDays(today, -30);
  const sold = new Map();
  for (const m of db.since('Stock_Movements', from)) {
    if (m.status !== 'active' || m.kind !== 'sale' || m.date < from || m.date > today) continue;
    const x = sold.get(m.book_id) || { qty: 0, amount: 0 };
    sold.set(m.book_id, { qty: x.qty - m.qty, amount: r2(x.amount + (m.sale_amount || 0)) });
  }
  return [...sold].map(([id, x]) => ({ id, title: (db.get('Books', id) || {}).title || '', ...x })).sort((a, b) => b.qty - a.qty).slice(0, TOP);
}

export function lastNight(db, today) {
  const date = addDays(today, -1);
  const shift = db.since('Transactions', date).find((e) => e.kind === 'daily_shift' && e.status === 'active' && e.date === date);
  return { date, shift: Boolean(shift), short_over: shift ? shift.details.short_over || 0 : 0, closed: isDayClosed(db, date) };
}

function madeFinal(db, today) {
  const managers = new Set(db.all('Users').filter((u) => (roleById(u.role_id) || { level: 0 }).level === 2).map((u) => u.id));
  const names = lookups(db);
  // Made today, so dated in a month still open: never in a closed year.
  return db.live('Transactions').filter((e) => e.status === 'active' && e.approval === 'final' && managers.has(e.entered_by) && dhakaDate(Date.parse(e.created_at)) === today)
    .map((e) => ({ id: e.id, kind: e.kind, amount: e.amount, name: (names.get(e.entered_by) || {}).display_name || '' }));
}

function get(ctx) {
  const { db } = ctx;
  const today = dhakaDate(db.now.getTime());
  const s = sales(db, today);
  return {
    today,
    waiting: approvalItems(ctx).map((i) => ({ text: i.text, link: i.link, area: i.area })),
    sales: s,
    money: money(db, today, s.month),
    staff: staffToday(db, today),
    tasks: { ...tasksDue(db, today), to_check: tasksToCheck(ctx).length },
    to_order: toOrder(ctx),
    books: bestBooks(db, today),
    last_night: lastNight(db, today),
    made_final: madeFinal(db, today),
  };
}

export const DASHBOARD_HANDLERS = { 'dashboard.get': get };
