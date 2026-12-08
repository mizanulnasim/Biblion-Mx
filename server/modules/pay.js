// To pay: everything the shop owes that this person may pay, as one list.
// Every figure is its own page's: salaries and food allowance from payroll,
// vendors' bills and publishers from the suppliers' accounts, approved
// expense claims, refunds of event registrations to send (event-refunds.js),
// and shareholders' salary and profit from their accounts.
// Each line carries the money entry that pays it (`pay`), so paying from
// here is the money screen's own save, with its rules and approvals.

import { AppError } from '../../shared/contract/errors.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { claimsToPay } from './claims.js';
import { advancesToPay } from './advances.js';
import { refundsToPay } from './event-refunds.js';
import { statements } from './month.js';
import { staffPayLines } from './payroll.js';
import { publishersOwed, vendorsOwed } from './suppliers.js';

// What a shareholder is owed that is paid by a kind of its own.
const SHARE_KINDS = { salary: 'owner_salary', profit: 'profit_share' };

function staffRows(db) {
  const lines = staffPayLines(db);
  return [
    ...lines.salaries.map((x) => ({
      who: 'salary', id: `salary|${x.staff_id}|${x.month}`, name: x.name, month: x.month, amount: x.amount, due_by: x.due_by, overdue: x.overdue, unissued: x.unissued,
      pay: { kind: 'salary_paid', party_id: x.staff_id, period: x.month },
    })),
    ...lines.food.map((x) => ({ who: 'food', id: `food|${x.staff_id}`, name: x.name, amount: x.amount, due_by: '', overdue: false, pay: { kind: 'food_paid', party_id: x.staff_id } })),
  ];
}

// A vendor's bills, one line each (`opening`: what was owed before the
// app's records); a payment names its bill.
const vendorRows = (db, today) => vendorsOwed(db, today).flatMap((v) => v.bills.map((b) => ({
  who: 'vendor', id: `vendor|${v.id}|${b.id}`, name: v.name, bill: b.ref || '', opening: !b.id, date: b.date, amount: b.left, due_by: b.due_by, overdue: b.overdue,
  pay: { kind: 'vendor_payment', party_id: v.id, ref: b.ref || '' },
})));

const publisherRows = (db, today) => publishersOwed(db, today).filter((p) => p.status === 'active').map((p) => ({
  who: 'publisher', id: `publisher|${p.id}`, name: p.name, amount: p.owed, due_by: p.due_by, overdue: p.overdue, pay: { kind: 'publisher_payment', party_id: p.id },
}));

// A claim is paid whole, by an expense in its category that names it.
const claimRows = (ctx) => claimsToPay(ctx).map((c) => ({
  who: 'claim', id: `claim|${c.id}`, name: (ctx.db.get('Staff', c.staff_id) || {}).name || '', category: (ctx.db.get('Expense_Categories', c.category_id) || {}).name || '',
  date: c.date, amount: c.amount, due_by: '', overdue: false, whole: true, pay: { kind: 'expense', category_id: c.category_id, claim_id: c.id },
}));

// An approved advance is given whole, by an Advance given that names it,
// with the instalment the person suggested.
const advanceRows = (ctx) => advancesToPay(ctx).map((r) => ({
  who: 'advance', id: `advance|${r.id}`, name: r.name, amount: r.amount, due_by: '', overdue: false, whole: true,
  pay: { kind: 'staff_advance', party_id: r.staff_id, advance_id: r.id, ...(r.instalment ? { instalment: r.instalment } : {}) },
}));

function shareholderRows(db) {
  const active = new Set(db.all('Shareholders').filter((s) => s.status === 'active').map((s) => s.id));
  return statements(db).filter((s) => active.has(s.id)).flatMap((s) => s.items.filter((x) => SHARE_KINDS[x.kind] && x.state.left > 0).map((x) => ({
    who: 'shareholder', id: `shareholder|${s.id}|${x.kind}|${x.month}`, name: s.name, part: x.kind, month: x.month, amount: x.state.left, due_by: x.due_by, overdue: x.state.status === 'overdue',
    pay: { kind: SHARE_KINDS[x.kind], party_id: s.id },
  })));
}

// Overdue first, then by the day due; lines with no day last.
const order = (a, b) => (a.overdue !== b.overdue ? (a.overdue ? -1 : 1) : (a.due_by || '9') < (b.due_by || '9') ? -1 : (a.due_by || '9') > (b.due_by || '9') ? 1 : a.name.localeCompare(b.name));

// Each kind's permission and its lines, in the order of Home's "What we owe".
const GROUPS = [
  ['acc.vendor.pay', (ctx, today) => vendorRows(ctx.db, today)],
  ['acc.publisher.pay', (ctx, today) => publisherRows(ctx.db, today)],
  ['acc.staffpay', (ctx) => [...staffRows(ctx.db), ...advanceRows(ctx)]],
  ['acc.expense', (ctx) => [...claimRows(ctx), ...refundsToPay(ctx)]],
  ['acc.shareholders', (ctx) => shareholderRows(ctx.db)],
];

// The total of some lines, in whole Taka.
export const owedSum = (rows) => Math.round(rows.reduce((t, r) => t + r.amount, 0));

// What is owed, of the kinds `may` allows (by default those this person
// may pay), with its total. Home's "What we owe" is this too.
export function toPay(ctx, may = (perm) => ctx.can(perm)) {
  const today = dhakaDate(ctx.db.now.getTime());
  const rows = GROUPS.filter(([perm]) => may(perm)).flatMap(([, make]) => make(ctx, today)).sort(order);
  return { today, rows, total: owedSum(rows), overdue: owedSum(rows.filter((r) => r.overdue)) };
}

function list(ctx) {
  if (!GROUPS.some(([perm]) => ctx.can(perm))) throw new AppError('FORBIDDEN');
  return toPay(ctx);
}

export const PAY_HANDLERS = {
  'pay.list': list,
};
