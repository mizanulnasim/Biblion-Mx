// Asking for an advance (rulebook 16.6): a staff member asks from My pay
// with the amount, a reason and the instalment they suggest. Someone who
// pays staff and is above them on the ladder (a shareholder for a
// manager's) approves or declines it, with a note the person sees. An
// approved one waits in To pay; the Advance given that names it marks it
// paid, and from then on it is taken back from pay like any advance.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { tell } from '../kernel/notify.js';
import { alreadyDecided } from '../kernel/decided.js';
import { mayDecideFor, staffOfUser } from './staff.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

const advanceView = (r) => ({
  id: r.id, amount: r.amount, instalment: r.instalment || 0, reason: r.reason, status: r.status, decide_note: r.decide_note, created_at: r.created_at,
});

// A person's own requests, newest first.
export function advancesOf(db, staffId) {
  return db.all('Advance_Requests').filter((r) => r.staff_id === staffId).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map(advanceView);
}

function ask(ctx, input) {
  const { db } = ctx;
  const me = staffOfUser(db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  if (db.all('Advance_Requests').some((r) => r.staff_id === me.id && r.status === 'waiting')) throw fieldError('amount', 'val.advance_waiting');
  if (input.instalment > input.amount) throw fieldError('instalment', 'val.max', { max: input.amount });
  const row = db.insert('Advance_Requests', {
    staff_id: me.id, amount: input.amount, instalment: input.instalment || 0, reason: input.reason, status: 'waiting', decided_by: '', decided_at: '', decide_note: '', entry_id: '',
  });
  return saved(row.id);
}

const mayHandle = (ctx, r) => mayDecideFor(ctx, ctx.db.get('Staff', r.staff_id), 'acc.staffpay');

// Waiting for this person to decide, and approved ones for them to pay,
// with the person's name.
const withName = (db, r) => ({ ...advanceView(r), staff_id: r.staff_id, name: (db.get('Staff', r.staff_id) || { name: '' }).name });
export const advancesWaiting = (ctx) => ctx.db.all('Advance_Requests').filter((r) => r.status === 'waiting' && mayHandle(ctx, r)).map((r) => withName(ctx.db, r));
export const advancesToPay = (ctx) => ctx.db.all('Advance_Requests').filter((r) => r.status === 'approved' && mayHandle(ctx, r)).map((r) => withName(ctx.db, r));

function decide(ctx, { id, decision, note }) {
  const { db } = ctx;
  const r = db.get('Advance_Requests', id);
  if (!r || !mayHandle(ctx, r)) throw new AppError('NOT_FOUND');
  if (r.status !== 'waiting') throw alreadyDecided(ctx, r);
  if (decision === 'reject' && !note) throw fieldError('note', 'val.required');
  db.setReason(note || '');
  db.update('Advance_Requests', r, { status: decision === 'accept' ? 'approved' : 'declined', decided_by: ctx.user.id, decided_at: db.nowIso, decide_note: note || '' });
  tell(ctx, (db.get('Staff', r.staff_id) || {}).user_id, 'hr', decision === 'accept' ? 'msg.advance_approved' : 'msg.advance_declined', { amount: { m: r.amount }, note: note || '' }, '/me/pay');
  return saved(r.id);
}

// An Advance given that pays an approved request: to the same person, of
// the amount approved.
export function advanceToPay(ctx, id, entry) {
  const r = ctx.db.get('Advance_Requests', id);
  if (!r || !mayHandle(ctx, r) || r.status !== 'approved') throw fieldError('advance_id', 'val.advance_not_open');
  if (entry.kind !== 'staff_advance' || entry.party_id !== r.staff_id || entry.amount !== r.amount) throw fieldError('amount', 'val.advance_amount', { amount: r.amount });
  return r;
}

export function markAdvancePaid(ctx, r, entryId) {
  ctx.db.update('Advance_Requests', r, { status: 'paid', entry_id: entryId });
  tell(ctx, (ctx.db.get('Staff', r.staff_id) || {}).user_id, 'hr', 'msg.advance_paid', { amount: { m: r.amount } }, '/me/pay');
}

export const ADVANCE_HANDLERS = {
  'advance.ask': ask,
  'advance.decide': decide,
};
