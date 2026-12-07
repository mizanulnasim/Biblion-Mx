// Expense claims (rulebook M29): a staff member spent their own money for
// the shop and asks for it back, with the receipt. Someone who enters
// expenses and is above them on the ladder (a shareholder for a manager's)
// approves or declines it, with a note. An approved claim is paid through
// an expense that names it; the claimant is told each step. Guard G: an
// expense of the same amount as an open approved claim offers to link it.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { tell } from '../kernel/notify.js';
import { alreadyDecided } from '../kernel/decided.js';
import { assertMonthOpen } from '../kernel/locks.js';
import { storeFile } from './files.js';
import { mayDecideFor, staffOfUser } from './staff.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

function view(db, c) {
  const staff = db.get('Staff', c.staff_id) || {};
  const category = db.get('Expense_Categories', c.category_id) || {};
  const by = c.decided_by ? db.get('Users', c.decided_by) : null;
  return {
    id: c.id, date: c.date, staff_id: c.staff_id, name: staff.name || '', category_id: c.category_id, category: category.name || '', amount: c.amount,
    note: c.note, file_id: c.file_id, status: c.status, decided_by: by ? by.display_name : '', decide_note: c.decide_note, entry_id: c.entry_id, created_at: c.created_at,
  };
}

const newestFirst = (a, b) => (a.created_at < b.created_at ? 1 : -1);

function mine(ctx) {
  const me = staffOfUser(ctx.db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  return {
    items: ctx.db.all('Expense_Claims').filter((c) => c.staff_id === me.id).sort(newestFirst).map((c) => view(ctx.db, c)),
    categories: ctx.db.all('Expense_Categories').filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name })),
  };
}

function send(ctx, input) {
  const { db } = ctx;
  const me = staffOfUser(db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  assertMonthOpen(db, input.date, 'date');
  const category = db.get('Expense_Categories', input.category_id);
  if (!category || category.status !== 'active') throw fieldError('category_id', 'val.not_found');
  const row = db.insert('Expense_Claims', {
    date: input.date, staff_id: me.id, category_id: category.id, amount: input.amount, note: input.note || '', file_id: '', status: 'waiting',
    decided_by: '', decided_at: '', decide_note: '', entry_id: '',
  });
  if (input.data) db.update('Expense_Claims', row, { file_id: storeFile(ctx, input, 'Claims', [row.id]).id });
  return saved(row.id);
}

function withdraw(ctx, { id }) {
  const { db } = ctx;
  const c = db.get('Expense_Claims', id);
  const me = staffOfUser(db, ctx.user.id);
  if (!c || !me || c.staff_id !== me.id) throw new AppError('NOT_FOUND');
  if (c.status !== 'waiting') throw new AppError('CONFLICT', { by: '' });
  db.update('Expense_Claims', c, { status: 'withdrawn' });
  return saved(c.id);
}

// Claims this person may decide (waiting) or pay (approved).
function mayHandle(ctx, c) {
  const staff = ctx.db.get('Staff', c.staff_id);
  return Boolean(staff && mayDecideFor(ctx, staff, 'acc.expense'));
}

export function claimsWaiting(ctx) {
  return ctx.db.all('Expense_Claims').filter((c) => c.status === 'waiting' && mayHandle(ctx, c));
}

// Approved and not yet paid, for those who pay them.
export function claimsToPay(ctx) {
  return ctx.db.all('Expense_Claims').filter((c) => c.status === 'approved' && mayHandle(ctx, c));
}

// Still to decide or pay, by this person.
const toHandle = (ctx) => (c) => (c.status === 'waiting' || c.status === 'approved') && mayHandle(ctx, c);

function list(ctx) {
  const { db } = ctx;
  return { items: db.all('Expense_Claims').filter(toHandle(ctx)).sort(newestFirst).map((c) => view(db, c)) };
}

// The claims on a person's Claims page: their own, and those they are to
// decide or pay (Search everything looks in these).
export function claimsSeen(ctx) {
  const me = staffOfUser(ctx.db, ctx.user.id);
  const handled = ctx.can('acc.expense') ? toHandle(ctx) : () => false;
  return ctx.db.all('Expense_Claims').filter((c) => (me && c.staff_id === me.id) || handled(c));
}

function decide(ctx, { id, decision, note }) {
  const { db } = ctx;
  const c = db.get('Expense_Claims', id);
  if (!c || !mayHandle(ctx, c)) throw new AppError('NOT_FOUND');
  if (c.status !== 'waiting') alreadyDecided(ctx, c, c.decided_by, c.decided_at);
  if (decision === 'reject' && !note) throw fieldError('note', 'val.required');
  db.setReason(note || '');
  db.update('Expense_Claims', c, { status: decision === 'accept' ? 'approved' : 'rejected', decided_by: ctx.user.id, decided_at: db.nowIso, decide_note: note || '' });
  const staff = db.get('Staff', c.staff_id);
  tell(ctx, staff.user_id, 'accounts', decision === 'accept' ? 'msg.claim_approved' : 'msg.claim_declined', { amount: { m: c.amount }, note: note || '' }, '/claims');
  return saved(c.id);
}

// An expense that pays a claim: the claim must be approved and unpaid, of
// the same amount; it is marked paid and the claimant told.
export function claimToPay(ctx, claimId, entry) {
  const c = ctx.db.get('Expense_Claims', claimId);
  if (!c || !mayHandle(ctx, c) || c.status !== 'approved') throw fieldError('claim_id', 'val.claim_not_open');
  if (entry.kind !== 'expense' || entry.amount !== c.amount) throw fieldError('amount', 'val.claim_amount', { amount: c.amount });
  return c;
}

export function markClaimPaid(ctx, c, entryId) {
  const { db } = ctx;
  db.update('Expense_Claims', c, { status: 'paid', entry_id: entryId });
  if (c.file_id) {
    const file = db.get('Files', c.file_id);
    db.update('Files', file, { record_ids: [...file.record_ids, entryId] });
  }
  tell(ctx, (db.get('Staff', c.staff_id) || {}).user_id, 'accounts', 'msg.claim_paid', { amount: { m: c.amount } }, '/claims');
}

// Guard G: approved claims not yet paid with this amount (offer to link),
// and paid ones (warn).
export function claimMatches(ctx, entry) {
  if (entry.kind !== 'expense') return [];
  const same = ctx.db.all('Expense_Claims').filter((c) => c.amount === entry.amount && mayHandle(ctx, c));
  const open = same.filter((c) => c.status === 'approved').map((c) => view(ctx.db, c));
  const paid = same.filter((c) => c.status === 'paid').map((c) => c.entry_id);
  return [
    ...(open.length ? [{ code: 'dup.claim_open', params: {}, existing: [], claims: open }] : []),
    ...(paid.length ? [{ code: 'dup.claim_paid', params: {}, existing: paid }] : []),
  ];
}

export const CLAIM_HANDLERS = {
  'claims.mine': mine,
  'claims.send': send,
  'claims.withdraw': withdraw,
  'claims.list': list,
  'claims.decide': decide,
};
