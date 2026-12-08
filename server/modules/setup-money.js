// Setup → Money: money accounts, expense categories, due contacts and
// shareholders. They are history, not just configuration: one no longer
// used is turned inactive. A shareholder can delete one nothing refers to
// (it is marked deleted, hidden everywhere and kept in the activity log).

import { AppError } from '../../shared/contract/errors.js';
import { accountOrder } from '../../shared/money/accounts.js';
import { openingFigure } from './opening.js';
import { saved } from '../../shared/contract/reply.js';
import { stem } from './lists.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

const byName = (a, b) => a.name.localeCompare(b.name);

const live = (rows) => rows.filter((r) => r.status !== 'deleted');

function list(ctx) {
  const { db } = ctx;
  return {
    accounts: live(db.all('Money_Accounts')).map(pick).sort(accountOrder),
    categories: live(db.all('Expense_Categories')).map(pick).sort(byName),
    contacts: live(db.all('Due_Contacts')).map(pick).sort(byName),
    shareholders: live(db.all('Shareholders')).map(pick).sort(byName),
    staff: db.all('Staff').filter((s) => s.status === 'active').map((s) => ({ id: s.id, name: s.name })).sort(byName),
    can_delete: ctx.level === 3,
  };
}

// What refers to a setup item: [table, column] pairs (a column holding a
// list counts any row whose list names it).
const USED_BY = {
  Money_Accounts: [['Transactions', 'account_id'], ['Transactions', 'to_account_id'], ['Users', 'accounts'], ['Recurring_Expenses', 'account_id']],
  Expense_Categories: [['Transactions', 'category_id'], ['Recurring_Expenses', 'category_id']],
  Due_Contacts: [['Transactions', 'party_id']],
  Shareholders: [['Transactions', 'party_id'], ['Money_Accounts', 'shareholder_id'], ['Loans', 'shareholder_id'], ['Users', 'shareholder_id'], ['Share_History', 'shares']],
  Suppliers: [['Transactions', 'party_id'], ['Deliveries', 'publisher_id'], ['Books', 'publisher_id'], ['Requisitions', 'publisher_id'], ['Cafe_Orders', 'vendor_id']],
};

function uses(db, table, id) {
  let n = 0;
  for (const [other, column] of USED_BY[table]) {
    for (const row of db.all(other)) {
      if (row.status === 'deleted') continue;
      const v = row[column];
      if (v === id || (Array.isArray(v) && v.some((x) => x === id || (x && x.shareholder_id === id)))) n++;
    }
  }
  return n;
}

function remove(ctx, { table, id, version }) {
  const { db } = ctx;
  if (ctx.level !== 3) throw new AppError('FORBIDDEN');
  const row = db.get(table, id);
  if (!row || row.status === 'deleted') throw new AppError('NOT_FOUND');
  const n = uses(db, table, id);
  if (n) throw new AppError('IN_USE', { count: n });
  db.update(table, row, { status: 'deleted' }, version);
  return saved(id);
}

function pick(row) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (!['_row', 'created_at', 'created_by', 'updated_at', 'updated_by'].includes(key)) out[key] = value;
  }
  return out;
}

// Insert, or update with the version check.
function upsert(db, table, input, fields) {
  if (!input.id) return db.insert(table, fields);
  const current = db.get(table, input.id);
  if (!current) throw new AppError('NOT_FOUND');
  if (!input.version) throw fieldError('version', 'val.required');
  return db.update(table, current, fields, input.version);
}

function sameName(rows, input) {
  const name = input.name.toLowerCase();
  return rows.find((r) => r.id !== input.id && r.name.toLowerCase() === name);
}

function saveAccount(ctx, input) {
  const { db } = ctx;
  const rows = db.all('Money_Accounts');
  if (sameName(rows, input)) throw fieldError('name', 'val.taken');
  // Exactly one cash drawer: the daily cash count is checked against it.
  const otherDrawer = rows.find((r) => r.id !== input.id && r.kind === 'drawer' && r.status === 'active');
  if (input.kind === 'drawer' && input.status === 'active' && otherDrawer) throw fieldError('kind', 'val.one_drawer', { name: otherDrawer.name });
  const current = input.id ? rows.find((r) => r.id === input.id) : null;
  if (current && current.kind === 'drawer' && current.status === 'active' && (input.kind !== 'drawer' || input.status !== 'active') && !otherDrawer) {
    throw fieldError(input.kind !== 'drawer' ? 'kind' : 'status', 'val.need_drawer');
  }
  // Only money held by a shareholder names who holds it.
  if (input.shareholder_id && (input.kind !== 'owner' || !db.get('Shareholders', input.shareholder_id))) throw fieldError('shareholder_id', input.kind !== 'owner' ? 'val.holder_owner_only' : 'val.not_found');
  if (input.kind === 'owner' && !input.shareholder_id) throw fieldError('shareholder_id', 'val.required');
  // Changing an opening figure asks for the password again.
  if ((input.opening || 0) !== ((current && current.opening) || 0)) openingFigure(ctx, 'opening', !current);
  const row = upsert(db, 'Money_Accounts', input, { name: input.name, kind: input.kind, opening: input.opening || 0, status: input.status, shareholder_id: input.shareholder_id || '' });
  return saved(row.id, pick(row));
}

function saveCategory(ctx, input) {
  const { db } = ctx;
  const rows = db.all('Expense_Categories');
  if (sameName(rows, input)) throw fieldError('name', 'val.taken');
  const close = rows.find((r) => r.id !== input.id && stem(r.name) === stem(input.name));
  if (close && !input.confirm_similar) throw fieldError('name', 'val.similar', { name: close.name });
  const row = upsert(db, 'Expense_Categories', input, {
    name: input.name, area: input.area, needs_shareholder: Boolean(input.needs_shareholder), status: input.status,
  });
  return saved(row.id, pick(row));
}

// A contact may be a staff member or a shareholder (one of them), whose
// dues can then be taken back from their pay.
function saveContact(ctx, input) {
  const { db } = ctx;
  const current = input.id ? db.get('Due_Contacts', input.id) : null;
  if (input.staff_id && input.shareholder_id) throw fieldError('shareholder_id', 'val.one_of');
  if (input.staff_id && !db.get('Staff', input.staff_id)) throw fieldError('staff_id', 'val.not_found');
  if (input.shareholder_id && !db.get('Shareholders', input.shareholder_id)) throw fieldError('shareholder_id', 'val.not_found');
  if ((input.opening_due || 0) !== ((current && current.opening_due) || 0)) openingFigure(ctx, 'opening_due', !current);
  const row = upsert(db, 'Due_Contacts', input, {
    name: input.name, phone: input.phone || '', opening_due: input.opening_due || 0, status: input.status,
    staff_id: input.staff_id || '', shareholder_id: input.shareholder_id || '',
  });
  return saved(row.id, pick(row));
}

function saveShareholder(ctx, input) {
  const { db } = ctx;
  if (sameName(db.all('Shareholders'), input)) throw fieldError('name', 'val.taken');
  const current = input.id ? db.get('Shareholders', input.id) : null;
  const was = current || {};
  if ((input.opening_owed || 0) !== (was.opening_owed || 0) || (input.opening_owes || 0) !== (was.opening_owes || 0)) openingFigure(ctx, (input.opening_owed || 0) !== (was.opening_owed || 0) ? 'opening_owed' : 'opening_owes', !current);
  const row = upsert(db, 'Shareholders', input, {
    name: input.name, phone: input.phone || '', salary: input.salary || 0, salary_from: input.salary_from || '', status: input.status,
    opening_owed: input.opening_owed || 0, opening_owes: input.opening_owes || 0,
  });
  return saved(row.id, pick(row));
}

export const SETUP_MONEY_HANDLERS = {
  'setup.money': list,
  'setup.item.remove': remove,
  'setup.account.save': saveAccount,
  'setup.category.save': saveCategory,
  'setup.contact.save': saveContact,
  'setup.shareholder.save': saveShareholder,
};
