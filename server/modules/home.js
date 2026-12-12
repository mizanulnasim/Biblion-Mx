// Home, by role (owner's choice, 2 Dec 2026): one reply with the blocks the
// signed-in person may see, each made by the module that owns its figures
// (the Dashboard's sales and cash, the monthly report's profit, payroll's
// salaries to pay, the approval ladder's list), so Home never works a
// figure out a second way. The person's own punches (attendance.today) and
// tasks (tasks.mine) stay their own actions: the phone keeps those two for
// working offline.
//
//   announcements  to read or acknowledge, and those kept on Home
//   punch          tomorrow's shift, who works today, a day with no punch out
//   shop           today's sales, cash, the month so far, profit, what we owe
//   running        who is in, last night, today so far, warnings, bookings
//   work           the day's jobs in order, each with its state
//   waiting        what waits for this person's decision, by kind
//   pay            salaries to pay, bills falling due, a month to close
//   tasks          the shop's tasks: open today, overdue, to check
//   me             a staff member's star and leave left
//   notifications  the newest unread, and how many

import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays } from '../../shared/hr/plan.js';
import { checklist } from '../kernel/steps.js';
import { approvalItems } from './approvals.js';
import { attendanceMonth, board } from './attendance.js';
import { upcomingBookings } from './bookings.js';
import { findingType, lastCheck } from './checks.js';
import { isDayClosed } from './closing.js';
import { cashOn, lastNight, sales, staffToday } from './dashboard.js';
import { docsWaiting } from './docs.js';
import { papersOpen } from './intake.js';
import { balanceOf } from './leave.js';
import { arrange } from '../../shared/lists/order.js';
import { KINDS, groupFamily } from '../../shared/money/kinds.js';
import { moneyWaiting } from './money.js';
import { monthToClose, profitOverdue, withShares } from './month.js';
import { unread } from './notifications.js';
import { owedSum, toPay } from './pay.js';
import { salariesToPay, salaryOverdue } from './payroll.js';
import { reviewsWaiting } from './performance.js';
import { planner } from './rota.js';
import { probationsDue, staffOfUser } from './staff.js';
import { starsHome } from './stars.js';
import { startLeft } from './start.js';
import { overCreditLimit, publishersDueBy, publishersOverdue, vendorsDueBy } from './suppliers.js';
import { tasksDue, tasksToCheck } from './tasks.js';
import { toOrder } from './to-order.js';

const SHOWN = 3;
const GROUP_ITEMS = 5;
const LOOK_BACK_DAYS = 7;
const DUE_DAYS = 7;

// What waits, by the table of its record: the group it shows in and the
// page that decides it. Money entries are sent whole (they open in place).
const GROUPS = {
  Cafe_Orders: ['cafe_orders', '/cafe/orders'], Punches: ['attendance', '/attendance'], Attendance_Fixes: ['attendance', '/attendance'],
  Leaves: ['leave', '/leave'], Rota_Requests: ['rota', '/rota'], Rota: ['rota', '/rota'], Detail_Changes: ['details', '/staff/changes'],
  Expense_Claims: ['claims', '/claims'], Deliveries: ['deliveries', '/books/deliveries'], Event_Registrations: ['events', '/shop-events'],
  Salary_Changes: ['salaries', '/payroll'], Advance_Requests: ['advances', '/payroll'], Applicants: ['hiring', '/recruitment'], Promotions: ['emails', '/promotions'],
  Stock_Movements: ['stock', '/books?stock=waiting'], Stock_Takes: ['stock', '/books/stocktake'], Tasks: ['tasks', '/tasks'],
};

// The person's own shift: tomorrow's plan, who else works today (names
// only), and the last day in the week before with a punch in and no out.
function punchBlock(db, mine, today) {
  const p = planner(db);
  const working = (s) => s.status === 'active' && s.id !== mine.id && p.plan(s, today).kind === 'work';
  const open = attendanceMonth(db, mine, { from: addDays(today, -LOOK_BACK_DAYS), to: addDays(today, -1) }).days
    .find((d) => d.state === 'incomplete' && !d.correction_pending);
  return {
    tomorrow: p.plan(mine, addDays(today, 1)),
    with: p.plan(mine, today).kind === 'work' ? db.all('Staff').filter(working).map((s) => s.name).sort() : [],
    no_out: open ? { date: open.date, punches: open.punches } : null,
  };
}

// What vendors and publishers are owed is seen by everyone who sees the
// money, as on Vendors & publishers; the other kinds by those who pay them.
const SUPPLIERS = ['acc.vendor.pay', 'acc.publisher.pay'];

// The figures a shareholder opens the app for, each from its own page's
// function: sales and cash as on the Dashboard, the profit as on the
// monthly report, and what is owed, which is To pay's list with its total
// (owner's choice, 3 Dec 2026), in parts by kind.
function shopBlock(ctx, today) {
  const { db } = ctx;
  const s = sales(db, today);
  const owed = toPay(ctx, (perm) => SUPPLIERS.includes(perm) || ctx.can(perm));
  const part = (...kinds) => owedSum(owed.rows.filter((r) => kinds.includes(r.who)));
  return {
    sales: { today: s.today, last_week: s.last_week },
    on_hand: cashOn(db, today).on_hand,
    month: { key: s.month.key, from: s.month.from, to: s.month.to, total: s.month.total },
    profit: withShares(db, s.month.key).profit,
    owe: { total: owed.total, suppliers: part('vendor', 'publisher'), salaries: part('salary'), food: part('food'), claims: part('claim'), shareholders: part('shareholder') },
  };
}

// Warnings, as stored messages: [{text: {t, p}, link, type}] (type: the
// colour family, shared/lists/order.js).
function warnings(ctx) {
  const { db } = ctx;
  const out = [];
  const say = (type, t, p, link = '') => out.push({ text: { t, p }, link, type });
  const check = ctx.can('acc.view_all') ? lastCheck(db) : null;
  for (const i of check ? check.items : []) say(findingType(i.code), i.code, i.params, i.link);
  const salaries = salaryOverdue(ctx);
  if (salaries) say('staff', 'home.salary_overdue', { count: salaries }, '/payroll');
  const profit = profitOverdue(ctx);
  if (profit) say('money', 'home.profit_overdue', { amount: { m: profit } }, '/shareholders');
  for (const x of publishersOverdue(ctx)) {
    // Managers are told but can't open the tracker.
    say('buying', 'home.publisher_overdue', { name: x.name, since: { d: x.since }, amount: { m: x.owed } }, ctx.can('acc.view_all') ? `/reports?report=${x.kind === 'vendor' ? 'vendor_tracker' : 'tracker'}` : '');
  }
  for (const x of overCreditLimit(ctx)) say('buying', 'home.over_limit', { name: x.name, owed: { m: x.owed }, limit: { m: x.limit } }, ctx.can('acc.view_all') ? '/suppliers' : '');
  for (const x of probationsDue(ctx)) say('staff', 'home.probation', { name: x.name, date: { d: x.end } }, `/staff/one?id=${x.id}`);
  const order = toOrder(ctx);
  if (order.cafe.length) say('buying', 'home.cafe_to_order', { count: order.cafe.length }, '/cafe/orders');
  if (order.books.length) say('buying', 'home.books_to_order', { count: order.books.length }, '/books/reqs');
  return out;
}

// Who is in, as the Dashboard counts them, with the names that matter.
function peopleBlock(ctx, today) {
  const { rows } = board(ctx, { date: today });
  const names = (test) => rows.filter(test).map((r) => r.staff.name);
  const count = staffToday(ctx.db, today);
  return {
    in: count.in, of: count.today,
    late: names((r) => r.late_min > 0), on_break: names((r) => r.state === 'break'), absent: names((r) => r.state === 'absent'), not_in: names((r) => r.state === 'not_in'),
  };
}

function runningBlock(ctx, today, steps) {
  const { db } = ctx;
  const night = ctx.can('closing.day') ? lastNight(db, today) : null;
  const step = (id) => steps.find((s) => s.id === id);
  const week = upcomingBookings(ctx);
  return {
    people: ctx.can('attendance.view') ? peopleBlock(ctx, today) : null,
    // The drawer's amount is a money figure: only for those who see the money.
    last_night: night && { date: night.date, shift: night.shift, closed: night.closed, drawer: Math.sign(night.short_over), ...(ctx.can('acc.view_all') ? { short_over: night.short_over } : {}) },
    today: ctx.level >= 3 && ctx.can('closing.day') ? { shift: step('shift').state === 'done', cafe: step('cafe') ? step('cafe').state === 'done' : null, closed: isDayClosed(db, today) } : null,
    warnings: warnings(ctx),
    bookings: week.filter((b) => b.date === today),
    bookings_week: week.length,
    events: db.all('Shop_Events').filter((e) => e.date === today && e.status !== 'cancelled').map((e) => ({ id: e.id, title: e.title, start: e.start, gate: e.status !== 'draft' })),
  };
}

// The day's jobs in the order they are done, for those below a shareholder
// who do them; a job the person may not do is left out.
function workBlock(ctx, today, steps) {
  if (ctx.level >= 3) return [];
  const { db } = ctx;
  const done = (id) => steps.some((s) => s.id === id && s.state === 'done');
  const daily = ctx.can('acc.daily') || ctx.can('closing.day');
  return [
    ...(ctx.can('intake.upload') && daily ? [{ id: 'papers', count: papersOpen(db) }] : []),
    ...(ctx.can('cafe.count') && daily && steps.some((s) => s.id === 'cafe') ? [{ id: 'cafe', done: done('cafe') }] : []),
    ...(ctx.can('acc.daily') ? [{ id: 'shift', done: done('shift') }] : []),
    ...(ctx.can('closing.day') ? [{ id: 'close', done: isDayClosed(db, today) }] : []),
  ];
}

// A waiting money entry's type, as the Dashboard counts it.
const entryType = (e) => groupFamily(KINDS[e.kind].group);

// What waits for this person, by kind. type: the group's colour family
// (shared/lists/order.js); the groups of a family sit together, the
// families in the order of the type buttons; count: everything in the group;
// items: the first few (money entries likewise: entries, entries_count, and entry_types:
// how many of each type).
function waitingBlock(ctx) {
  const money = moneyWaiting(ctx);
  const groups = new Map();
  for (const i of approvalItems(ctx)) {
    const [table] = i.key.split(':');
    if (!GROUPS[table]) continue;
    const [kind, link] = GROUPS[table];
    if (!groups.has(kind)) groups.set(kind, { kind, link, type: i.type, count: 0, items: [] });
    const g = groups.get(kind);
    g.count++;
    if (g.items.length < GROUP_ITEMS) g.items.push({ text: i.text, link: i.link });
  }
  const reviews = reviewsWaiting(ctx);
  return {
    entries: money.waiting.slice(0, GROUP_ITEMS).map((e) => ({ ...e, type: entryType(e) })),
    entries_count: money.waiting.length,
    entry_types: money.waiting.reduce((n, e) => ({ ...n, [entryType(e)]: (n[entryType(e)] || 0) + 1 }), {}),
    groups: arrange([...groups.values(), ...(reviews ? [{ kind: 'reviews', link: '/reviews', type: 'staff', count: reviews, items: [] }] : [])], 'type'),
    mine: money.mine_waiting,
  };
}

// To pay soon, for those who pay: null where there is nothing.
function payBlock(ctx, today) {
  const { db } = ctx;
  const salaries = ctx.can('acc.staffpay') ? salariesToPay(db) : null;
  const until = addDays(today, DUE_DAYS);
  const bills = [...(ctx.can('acc.publisher.pay') ? publishersDueBy(db, today, until) : []), ...(ctx.can('acc.vendor.pay') ? vendorsDueBy(db, today, until) : [])];
  return {
    salaries: salaries && salaries.count ? salaries : null,
    bills: bills.length ? { count: bills.length, total: Math.round(bills.reduce((t, b) => t + b.owed, 0)) } : null,
    month: ctx.can('closing.month') ? monthToClose(db) : '',
  };
}

function view(ctx) {
  const { db } = ctx;
  const today = dhakaDate(db.now.getTime());
  const mine = staffOfUser(db, ctx.user.id);
  const docs = docsWaiting(ctx);
  const news = unread(ctx);
  const steps = ctx.can('acc.daily') || ctx.can('closing.day') ? checklist(db, 'day', today) : [];
  const stars = ctx.level === 1 && mine ? starsHome(ctx) : null;
  return {
    today,
    // Procedures are read on a staff member's own page.
    announcements: { items: docs.announcements.slice(0, SHOWN), count: docs.announcements.length, procedures: mine ? docs.procedures : 0 },
    punch: mine ? punchBlock(db, mine, today) : null,
    shop: ctx.can('acc.view_all') ? shopBlock(ctx, today) : null,
    running: runningBlock(ctx, today, steps),
    work: workBlock(ctx, today, steps),
    waiting: waitingBlock(ctx),
    pay: ctx.can('acc.view_all') ? payBlock(ctx, today) : null,
    tasks: ctx.can('tasks.view_all') ? { ...tasksDue(db, today), to_check: tasksToCheck(ctx).length } : null,
    me: ctx.level === 1 && mine ? { star: stars && stars.me, leave: balanceOf(db, mine).balance } : null,
    notifications: { items: news.slice(0, SHOWN), count: news.length },
    start: startLeft(ctx),
  };
}

export const HOME_HANDLERS = { 'home.view': view };
