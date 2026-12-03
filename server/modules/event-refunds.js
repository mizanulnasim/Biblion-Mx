// Refunds of event registrations as money to pay: an exceptional refund a
// shareholder approved, and what is owed back after Biblion cancelled an
// event. Each is a line in To pay (pay.js); paying it is the money screen's
// own save, an expense under "Customer refunds" marked for the event, which
// names the registration (`refund_id`). Once it is recorded the customer
// gets the "refund sent" email. Kept apart from registrations.js so the
// money screen can use it.

import { AppError } from '../../shared/contract/errors.js';
import { closeSystemTask } from './tasks.js';
import { eventEmail } from './event-rules.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

// The expense category refunds go under (one of the starting lists).
export const refundCategory = (db) => db.all('Expense_Categories').find((c) => c.status === 'active' && c.name === 'Customer refunds');

// What a registration is owed back now: an approved refund's amount, or
// all of it after its event was cancelled; 0 when nothing is.
const owed = (r) => (r.refund_state === 'approved' ? r.refund_amount : r.status === 'refund_due' ? r.amount : 0);

// The refunds to send, for To pay: for those who run events and may enter
// expenses (sending one is an expense).
export function refundsToPay(ctx) {
  const { db } = ctx;
  const category = refundCategory(db);
  if (!category || !ctx.can('events.manage')) return [];
  return db.all('Event_Registrations').filter((r) => owed(r) > 0).map((r) => ({
    who: 'refund', id: `refund|${r.id}`, name: r.name, event: (db.get('Shop_Events', r.event_id) || {}).title || '', way: r.method, to: r.payer || r.phone,
    amount: owed(r), due_by: '', overdue: false, whole: true, pay: { kind: 'expense', category_id: category.id, refund_id: r.id, account_id: r.refund_account || '' },
  }));
}

// An expense that pays a refund: checked, and marked for the registration
// and its event (the entry is changed in place).
export function refundToPay(ctx, id, entry) {
  const r = ctx.db.get('Event_Registrations', id);
  const category = refundCategory(ctx.db);
  if (!r || !owed(r) || !category) throw fieldError('refund_id', 'val.refund_not_open');
  if (entry.kind !== 'expense' || entry.category_id !== category.id || entry.amount !== owed(r)) throw fieldError('amount', 'val.refund_amount', { amount: owed(r) });
  Object.assign(entry, { ref: r.number, event_id: r.event_id, note: entry.note || `Refund: ${r.name}` });
  return r;
}

// Recorded: the registration is settled, its task closes, the customer is told.
export function refundPaid(ctx, r, entryId) {
  const { db } = ctx;
  const amount = owed(r);
  closeSystemTask(db, r.task_id, { done: true, by: ctx.user.id });
  const now = db.update('Event_Registrations', db.get('Event_Registrations', r.id), { status: 'cancelled', refund_state: 'paid', refund_amount: amount, refund_entry: entryId });
  eventEmail(db, now, 'refund_sent', { amount });
}
