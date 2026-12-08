// Opening a stored file. Who sees a file is who may see a record it is
// filed on (rulebook 15): an upload by those who handle uploads, a money
// entry by those who see all entries or its maker, a task by those who see
// the task, a delivery by those who see books, a month's reports by those
// who close months, customers' lists and cards by those who see customers.
// The person who uploaded it may always open it. A private business paper
// (a licence, a deed, a tax or bank paper …) is for shareholders only,
// whoever uploaded it (owner's choice, 8 Dec 2026).

import { AppError } from '../../shared/contract/errors.js';
import { bytesToBase64, fileBytes } from '../platform.js';
import { maySeeTask } from './tasks.js';
import { logOpen } from '../kernel/opened.js';
import { INTAKE_KINDS } from '../../shared/intake/kinds.js';
import { isReceipt, mayOpenReceipt } from './pay-receipt.js';

const BY_PREFIX = {
  TRX: (ctx, row) => ctx.can('acc.view_all') || row.entered_by === ctx.user.id,
  TSK: (ctx, row) => maySeeTask(ctx, row),
  DLV: (ctx) => ctx.can('books.view'),
  MCL: (ctx) => ctx.can('closing.month'),
  TTP: (ctx) => ctx.can('tasks.manage'),
  ECL: (ctx, row) => ctx.can('acc.expense') || (ctx.db.get('Staff', row.staff_id) || {}).user_id === ctx.user.id,
  CEX: (ctx) => ctx.can('customers.view'),
  // An event's photo, and its registrations list.
  SEV: (ctx) => ctx.can('events.manage') || ctx.can('customers.view'),
  // A partner's logo.
  EPT: (ctx) => ctx.can('events.manage'),
  MCD: (ctx) => ctx.can('customers.view'),
  FDR: (ctx) => ctx.can('customers.view'),
  CUS: (ctx) => ctx.can('customers.view'),
  // Papers in the library: a staff member's (sensitive ones only for those
  // who see identity papers; the person's own too), their leave's, an
  // applicant's, a supplier's or an account's.
  STF: (ctx, row, file) => row.user_id === ctx.user.id || (ctx.can('staff.view') && (!file.sensitive || ctx.can('staff.identity'))),
  LEV: (ctx, row) => ctx.can('leave.approve') || (ctx.db.get('Staff', row.staff_id) || {}).user_id === ctx.user.id,
  APL: (ctx) => ctx.can('recruitment.manage'),
  SUP: (ctx) => ctx.can('acc.view_all'),
  MAC: (ctx) => ctx.can('acc.view_all'),
};
const TABLE = {
  TRX: 'Transactions', TSK: 'Tasks', DLV: 'Deliveries', MCL: 'Month_Closings', TTP: 'Task_Templates', ECL: 'Expense_Claims', CEX: 'Customer_Exports', SEV: 'Shop_Events', EPT: 'Event_Partners',
  MCD: 'Member_Cards', FDR: 'Free_Drinks', CUS: 'Customers', STF: 'Staff', LEV: 'Leaves', APL: 'Applicants', SUP: 'Suppliers', MAC: 'Money_Accounts',
};

// A private business paper, by its kind.
export const ownersOnly = (file) => Boolean((INTAKE_KINDS[file.kind] || {}).owners);

// May the person see this record (by its id), as for opening its papers?
export function maySeeRecord(ctx, id, file = {}) {
  const prefix = id.split('-')[0];
  const row = TABLE[prefix] ? ctx.db.get(TABLE[prefix], id) : null;
  return Boolean(row && BY_PREFIX[prefix](ctx, row, file));
}

export function mayOpen(ctx, file) {
  if (ownersOnly(file)) return ctx.level >= 3;
  if (isReceipt(file)) return mayOpenReceipt(ctx, file);
  if (file.uploaded_by === ctx.user.id) return true;
  // An upload not yet filed, by those who handle uploads (a sensitive paper
  // only by where it is filed).
  if (!file.sensitive && ctx.can('intake.upload') && ctx.db.all('Intake_Docs').some((d) => d.file_id === file.id)) return true;
  // A repeating task's picture of what to do, copied to the tasks it made.
  if (ctx.db.all('Tasks').some((t) => (t.guide || []).includes(file.id) && maySeeTask(ctx, t))) return true;
  return (file.record_ids || []).some((id) => maySeeRecord(ctx, id, file));
}

function getFile(ctx, { id }) {
  const f = ctx.db.get('Files', id);
  // Not there and not allowed look the same, so ids can't be probed.
  if (!f || f.status === 'removed' || !mayOpen(ctx, f)) throw new AppError('NOT_FOUND');
  if (f.sensitive) logOpen(ctx, 'Files', f.id, f.name);
  return { name: f.name, mime: f.mime, data: bytesToBase64(fileBytes(f.drive_id)) };
}

export const FILE_HANDLERS = { 'files.get': getFile };
