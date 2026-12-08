// What waits for someone's decision, from every kind of record, by the
// approval ladder (rulebook 3.1): nobody decides their own; a manager's
// entries and requests go to a shareholder; staff entries to a manager or
// a shareholder. Each kind's own module applies the ladder; this gathers
// them for the notification system (server/modules/notifications.js).
//
// An item: {key: "<table>:<id>", area, text: {t, p}, link, at}.

import { effectivePermissions, roleById } from '../../shared/schema/permissions.js';
import { KINDS, groupFamily } from '../../shared/money/kinds.js';
import { setting } from '../kernel/settings.js';
import { waitingChecks } from './attendance.js';
import { leaveWaiting } from './leave.js';
import { outsideWaiting, rotaWaiting } from './rota.js';
import { detailsWaiting } from './staff.js';
import { openingWaiting } from './stocktake.js';
import { tasksToCheck } from './tasks.js';
import { claimsWaiting } from './claims.js';
import { advancesWaiting } from './advances.js';
import { deliveriesWaiting, deliveryPaymentsToRecord, movesWaiting } from './books.js';
import { refundsWaiting, registrationsToVerify } from './registrations.js';
import { promotionsWaiting } from './promotions.js';
import { salaryChangesWaiting } from './payroll.js';
import { applicantsToApprove } from './recruitment.js';

// The request context a job uses to see what a user would see.
export function ctxFor(db, user) {
  const permissions = new Set(effectivePermissions(user));
  return { db, user, level: roleById(user.role_id).level, can: (perm) => permissions.has(perm) };
}

const DAY_MS = 86400000;

const SOURCES = [
  // Money entries waiting for a shareholder.
  (ctx, name) => (ctx.can('acc.approve') ? ctx.db.live('Transactions').filter((e) => e.status === 'active' && e.approval === 'waiting' && e.entered_by !== ctx.user.id)
    .map((e) => ({ key: `Transactions:${e.id}`, at: e.created_at, area: 'accounts', text: { t: 'ntf.money_waiting', p: { name: name.user(e.entered_by), kind: { k: e.kind }, amount: { m: e.amount } } }, link: '/money?state=waiting' })) : []),
  // Final entries flagged for a shareholder, until one looks.
  (ctx, name) => (ctx.can('acc.approve') ? ctx.db.live('Transactions').filter((e) => e.status === 'active' && e.flagged_at && !e.looked_at && e.flagged_by !== ctx.user.id)
    .map((e) => ({ key: `Transactions:${e.id}:flag`, at: e.created_at, area: 'accounts', text: { t: 'ntf.money_flagged', p: { name: name.user(e.flagged_by), kind: { k: e.kind }, amount: { m: e.amount }, reason: e.flag_reason } }, link: '/money' })) : []),
  (ctx, name) => (ctx.can('cafe.approve') ? ctx.db.all('Cafe_Orders').filter((o) => o.status === 'waiting' && o.entered_by !== ctx.user.id)
    .map((o) => ({ key: `Cafe_Orders:${o.id}`, at: o.created_at, area: 'cafe', text: { t: 'ntf.cafe_order', p: { name: name.user(o.entered_by), number: o.number } }, link: '/cafe/orders' })) : []),
  (ctx, name) => {
    if (!ctx.can('attendance.manage')) return [];
    const { punches, fixes } = waitingChecks(ctx);
    return [
      ...punches.map((p) => ({ key: `Punches:${p.id}`, at: p.created_at, area: 'hr', text: { t: 'ntf.punch_check', p: { name: name.staff(p.staff_id), date: { d: p.date } } }, link: '/attendance' })),
      ...fixes.map((f) => ({ key: `Attendance_Fixes:${f.id}`, at: f.created_at, area: 'hr', text: { t: 'ntf.fix_waiting', p: { name: name.staff(f.staff_id), date: { d: f.date } } }, link: '/attendance' })),
    ];
  },
  (ctx, name) => leaveWaiting(ctx).map((l) => ({ key: `Leaves:${l.id}`, at: l.created_at, area: 'hr', text: { t: 'ntf.leave_waiting', p: { name: name.staff(l.staff_id), from: { d: l.from }, to: { d: l.to } } }, link: '/leave' })),
  (ctx, name) => rotaWaiting(ctx).map((r) => ({ key: `Rota_Requests:${r.id}`, at: r.created_at, area: 'hr', text: { t: 'ntf.rota_waiting', p: { name: name.staff(r.staff_id), date: { d: r.date } } }, link: '/rota' })),
  (ctx, name) => outsideWaiting(ctx).map((r) => ({
    key: `Rota:${r.id}`, at: r.created_at, area: 'hr', text: { t: 'ntf.outside_hours', p: { name: name.staff(r.staff_id), date: { d: r.date }, start: r.start, end: r.end } }, link: `/rota?from=${r.date}`,
  })),
  (ctx, name) => detailsWaiting(ctx).map((c) => ({ key: `Detail_Changes:${c.id}`, at: c.created_at, area: 'hr', text: { t: 'ntf.details_waiting', p: { name: name.staff(c.staff_id) } }, link: '/staff/changes' })),
  (ctx, name) => claimsWaiting(ctx).map((c) => ({ key: `Expense_Claims:${c.id}`, at: c.created_at, area: 'accounts', text: { t: 'ntf.claim_waiting', p: { name: name.staff(c.staff_id), amount: { m: c.amount } } }, link: '/claims' })),
  (ctx) => advancesWaiting(ctx).map((r) => ({ key: `Advance_Requests:${r.id}`, at: r.created_at, area: 'hr', text: { t: 'ntf.advance_waiting', p: { name: r.name, amount: { m: r.amount } } }, link: '/payroll' })),
  (ctx, name) => deliveriesWaiting(ctx).map((d) => ({ key: `Deliveries:${d.id}`, at: d.created_at, area: 'books', text: { t: 'ntf.delivery_waiting', p: { name: name.user(d.entered_by), date: { d: d.date } } }, link: '/books/deliveries' })),
  (ctx, name) => deliveryPaymentsToRecord(ctx).map((d) => ({
    key: `Deliveries:${d.id}:pay`, at: d.created_at, area: 'accounts', text: { t: 'ntf.delivery_payment', p: { name: name.user(d.entered_by), amount: { m: d.pay_todo }, date: { d: d.date } } }, link: '/books/deliveries',
  })),
  (ctx) => registrationsToVerify(ctx).map((r) => ({
    key: `Event_Registrations:${r.id}`, at: r.created_at, area: 'events', text: { t: r.method === 'bank' ? 'ntf.registration_verify_bank' : 'ntf.registration_verify', p: { name: r.name, amount: { m: r.amount } } }, link: `/shop-event?id=${r.event_id}&reg=${r.id}`,
  })),
  (ctx, name) => refundsWaiting(ctx).map((r) => ({
    key: `Event_Registrations:${r.id}:refund`, at: r.created_at, area: 'events', text: { t: 'ntf.refund_asked', p: { by: name.user(r.refund_by), name: r.name, amount: { m: r.refund_amount } } }, link: `/shop-event?id=${r.event_id}&reg=${r.id}`,
  })),
  (ctx, name) => salaryChangesWaiting(ctx).map((c) => ({
    key: `Salary_Changes:${c.id}`, at: c.created_at, area: 'hr', text: { t: 'ntf.salary_change', p: { name: name.user(c.entered_by), staff: name.staff(c.staff_id), amount: { m: c.total } } }, link: `/staff/one?id=${c.staff_id}`,
  })),
  (ctx) => applicantsToApprove(ctx).map((a) => ({
    key: `Applicants:${a.id}`, at: a.created_at, area: 'hr', text: { t: 'ntf.applicant_approve', p: { name: a.name, position: a.position } }, link: '/recruitment',
  })),
  (ctx, name) => promotionsWaiting(ctx).map((p) => ({
    key: `Promotions:${p.id}`, at: p.created_at, area: 'events', text: { t: 'ntf.promotion_waiting', p: { name: name.user(p.created_by), subject: p.subject } }, link: `/promotion?id=${p.id}`,
  })),
  // Stock changes one by one; a day's typed sales as one.
  (ctx, name) => {
    const seen = new Set();
    return movesWaiting(ctx).filter((m) => m.kind !== 'sale' || (!seen.has(m.ref_id) && seen.add(m.ref_id))).map((m) => ({
      key: `Stock_Movements:${m.id}`, at: m.created_at, area: 'books',
      text: { t: m.kind === 'sale' ? 'ntf.sales_waiting' : 'ntf.stock_waiting', p: { name: name.user(m.entered_by), date: { d: m.date } } }, link: '/books?stock=waiting',
    }));
  },
  (ctx, name) => tasksToCheck(ctx).map((t) => ({ key: `Tasks:${t.id}`, at: t.created_at, area: 'tasks', text: { t: 'ntf.task_check', p: { name: name.staff(t.staff_id), title: t.title } }, link: '/tasks' })),
  (ctx) => {
    const take = openingWaiting(ctx);
    return take ? [{ key: `Stock_Takes:${take.id}`, at: take.created_at, area: 'books', text: { t: 'ntf.opening_stock', p: {} }, link: '/books/stocktake' }] : [];
  },
];

// The colour family of what waits (shared/lists/order.js), by its record's
// table; a money entry by its kind (a vendor's or publisher's is buying).
const FAMILY = {
  Cafe_Orders: 'buying', Deliveries: 'buying', Punches: 'staff', Attendance_Fixes: 'staff', Leaves: 'staff', Rota_Requests: 'staff', Rota: 'staff',
  Detail_Changes: 'staff', Salary_Changes: 'staff', Advance_Requests: 'staff', Applicants: 'staff', Event_Registrations: 'events', Promotions: 'events',
  Stock_Movements: 'stock', Stock_Takes: 'stock', Tasks: 'tasks',
};

// Each item also carries what a mixed list sorts by: its type, when it
// started waiting (at), urgent (1 once it waits longer than
// approve.waiting_days), who asked (person) and, only where its words
// already say an amount, that amount.
export function approvalItems(ctx) {
  const { db } = ctx;
  const name = {
    user: (id) => (db.get('Users', id) || { display_name: '' }).display_name,
    staff: (id) => (db.get('Staff', id) || { name: '' }).name,
  };
  const late = new Date(db.now.getTime() - setting(db, 'approve.waiting_days') * DAY_MS).toISOString();
  return SOURCES.flatMap((source) => source(ctx, name)).map((i) => {
    const said = Object.values(i.text.p).find((v) => v && typeof v === 'object' && 'm' in v);
    return {
      ...i, at: i.at || '', urgent: i.at && i.at < late ? 1 : 0, person: i.text.p.name || '', ...(said ? { amount: said.m } : {}),
      type: FAMILY[i.key.split(':')[0]] || (i.text.p.kind ? groupFamily(KINDS[i.text.p.kind.k].group) : 'money'),
    };
  });
}

// Who decided a record that no longer waits, for "Done: approved by …".
const DECIDER = ['looked_by', 'decided_by', 'approved_by', 'checked_by', 'applied_by', 'cancelled_by'];

export function decidedBy(db, key) {
  const [table, id, what] = key.split(':');
  const row = db.get(table, id);
  // A delivery payment: whoever recorded it.
  const payment = what === 'pay' && row && row.payment_id ? db.get('Transactions', row.payment_id) : null;
  const by = row && (what === 'flag' ? row.looked_by : what === 'refund' ? row.refund_decided_by : what === 'pay' ? payment && payment.entered_by : DECIDER.map((c) => row[c]).find(Boolean));
  const user = by ? db.get('Users', by) : null;
  return user ? user.display_name : '';
}
