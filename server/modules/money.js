// The one money screen: save (with duplicate warnings and the approval
// policy), correct, cancel, approve, list, and the balances.

import { AppError } from '../../shared/contract/errors.js';
import { accountOrder } from '../../shared/money/accounts.js';
import { saved } from '../../shared/contract/reply.js';
import { KINDS, KIND_TYPES, cashEffect, kindAccess, payEffect } from '../../shared/money/kinds.js';
import { ledger } from '../kernel/ledger.js';
import { decide } from '../../shared/rules/approval.js';
import { entryMarks, findDuplicates, findUnusual } from '../../shared/rules/duplicates.js';
import { recentPage, typedPage } from '../kernel/paging.js';
import { approvalSettings, setting } from '../kernel/settings.js';
import { isDayClosed } from './closing.js';
import { isMonthClosed } from '../kernel/locks.js';
import { supplierBalances } from './suppliers.js';
import { assertPayslipIssued, payAccount } from './payroll.js';
import { planner } from './rota.js';
import { tell } from '../kernel/notify.js';
import { alreadyDecided } from '../kernel/decided.js';
import { claimMatches, claimToPay, markClaimPaid } from './claims.js';
import { refundPaid, refundToPay } from './event-refunds.js';
import { advanceToPay, markAdvancePaid } from './advances.js';
import { dropReceipt, keepReceipt } from './pay-receipt.js';
import { matchStatement } from '../../shared/money/statement.js';
import { addBatches, learnItemName, recountItems } from './cafe.js';
import { matchItem } from '../../shared/cafe/match.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);

function permissionsOf(ctx) {
  return ['acc.entry', 'acc.view_all', 'acc.approve', ...Object.values(KINDS).map((k) => k.perm)].filter((p) => ctx.can(p));
}

export function actorOf(ctx) {
  return { level: ctx.level, permissions: permissionsOf(ctx) };
}

const counts = (e) => e.status === 'active';

// ---- Names and balances --------------------------------------------------

export function lookups(db) {
  const map = new Map();
  for (const table of ['Money_Accounts', 'Expense_Categories', 'Due_Contacts', 'Shareholders', 'Suppliers', 'Staff', 'Shop_Events']) {
    for (const row of db.all(table)) map.set(row.id, row);
  }
  for (const user of db.all('Users')) map.set(user.id, user);
  return map;
}

// A purchase's delivery arrangement, with when it was entered in front so
// the latest of a vendor's is kept.
const usualDelivery = (e) => (e.status === 'active' && e.details && e.details.delivery
  ? [[e.party_id, `${e.created_at}|${JSON.stringify({ mode: e.details.delivery.mode, service_id: e.details.delivery.service_id, paid: e.details.delivery.paid })}`]] : []);

function balances(db) {
  const sums = ledger(db);
  const of = (kind, id) => sums[`${kind}|${id}`] || 0;
  const accounts = db.all('Money_Accounts').map((a) => ({ id: a.id, name: a.name, kind: a.kind, status: a.status, balance: (a.opening || 0) + of('c', a.id) }));
  const dues = {};
  for (const c of db.all('Due_Contacts')) dues[c.id] = (c.opening_due || 0) + of('d', c.id);
  const loans = {};
  const advances = {};
  for (const s of db.all('Shareholders')) {
    loans[s.id] = of('l', s.id);
    advances[s.id] = of('pa', s.id);
  }
  return { accounts, dues, loans, advances };
}

export function view(entry, names) {
  const name = (id) => (id && names.get(id) ? names.get(id).name || names.get(id).display_name || names.get(id).title : '');
  return {
    id: entry.id,
    date: entry.date,
    kind: entry.kind,
    amount: entry.amount,
    account_id: entry.account_id,
    account: name(entry.account_id),
    to_account_id: entry.to_account_id,
    to_account: name(entry.to_account_id),
    category_id: entry.category_id,
    category: name(entry.category_id),
    party_id: entry.party_id,
    party: name(entry.party_id),
    direction: entry.direction,
    note: entry.note,
    ref: entry.ref,
    covers_up_to: entry.covers_up_to,
    period: entry.period,
    file_id: entry.file_id,
    event_id: entry.event_id || '',
    event: name(entry.event_id),
    details: entry.details,
    status: entry.status,
    approval: entry.approval,
    wait_reasons: entry.wait_reasons || [],
    dup_reason: entry.dup_reason,
    approved_by: name(entry.approved_by),
    approved_at: entry.approved_at,
    replaces: entry.replaces,
    replaced_by: entry.replaced_by,
    cancel_reason: entry.cancel_reason,
    cancelled_by: name(entry.cancelled_by),
    cancelled_at: entry.cancelled_at,
    flag_reason: entry.flag_reason || '', flagged_by: name(entry.flagged_by), flagged_at: entry.flagged_at || '',
    looked_by: name(entry.looked_by), looked_at: entry.looked_at || '',
    entered_by: entry.entered_by,
    entered_by_name: name(entry.entered_by),
    created_at: entry.created_at,
  };
}

// ---- Who may change an entry ---------------------------------------------
// A shareholder may correct or cancel any entry. The person who entered an
// entry may correct or cancel it while it is still waiting (v1 friction).
function canChange(ctx, entry) {
  if (ctx.can('acc.approve')) return true;
  return entry.entered_by === ctx.user.id && entry.approval === 'waiting';
}

function changeable(ctx, id, field) {
  const entry = ctx.db.get('Transactions', id);
  if (!entry) throw fieldError({ [field]: { code: 'val.not_found', params: {} } });
  // Changed meanwhile (corrected or cancelled by someone else): fail clearly, never a second replacement (S7).
  if (entry.status !== 'active') {
    const by = ctx.db.get('Users', entry.cancelled_by || entry.updated_by);
    throw new AppError('CONFLICT', { by: by ? by.display_name : '' });
  }
  if (!canChange(ctx, entry)) throw new AppError('FORBIDDEN');
  assertDayOpen(ctx, entry.date, field);
  return entry;
}

// A closed day's money is changed only by a shareholder (who may also reopen the day).
export function assertDayOpen(ctx, date, field) {
  if (isMonthClosed(ctx.db, date)) throw fieldError({ [field]: { code: 'val.month_locked', params: { date } } });
  if (!ctx.can('acc.approve') && isDayClosed(ctx.db, date)) {
    throw fieldError({ [field]: { code: 'val.day_closed', params: { date } } });
  }
}

// ---- Reads ---------------------------------------------------------------

function boot(ctx) {
  const { db } = ctx;
  const active = (rows) => rows.filter((r) => r.status === 'active').map((r) => ({ ...r, _row: undefined }));
  const sums = balances(db);
  const kinds = {};
  for (const id of Object.keys(KINDS)) kinds[id] = kindAccess(permissionsOf(ctx), id);
  const owed = supplierBalances(db);
  return {
    kinds,
    approval: approvalSettings(db),
    actor: actorOf(ctx),
    accounts: usableAccounts(ctx).map((a) => ({
      id: a.id, name: a.name, kind: a.kind,
      balance: ctx.can('acc.view_all') ? sums.accounts.find((s) => s.id === a.id).balance : null,
    })),
    categories: active(db.all('Expense_Categories')).map((c) => ({ id: c.id, name: c.name, area: c.area, needs_shareholder: c.needs_shareholder })),
    // Café items, for a vendor purchase's lines.
    cafe_items: active(db.all('Cafe_Items')).map((i) => ({ id: i.id, name: i.name, name_bn: i.name_bn, aliases: i.aliases, unit: i.pieces_per > 1 ? i.buy_unit : i.unit })),
    // Open loans, for loan entries to name theirs (interest is worked out on it).
    loans: db.all('Loans').filter((l) => l.status === 'open').map((l) => ({ id: l.id, number: l.number, shareholder_id: l.shareholder_id, direction: l.direction, rate: l.rate })),
    contacts: active(db.all('Due_Contacts')).map((c) => ({ id: c.id, name: c.name, phone: c.phone, due: sums.dues[c.id], from_pay: Boolean(c.staff_id || c.shareholder_id) })),
    shareholders: active(db.all('Shareholders')).map((s) => ({
      id: s.id, name: s.name, loan: ctx.can('acc.view_all') ? sums.loans[s.id] : null, advance: ctx.can('acc.view_all') ? sums.advances[s.id] : null,
    })),
    // Staff (and people who left, for their last pay), with their pay
    // account for those who pay staff.
    staff: ctx.can('acc.staffpay') ? staffChoices(db) : [],
    suppliers: active(db.all('Suppliers')).map((s) => ({
      id: s.id, kind: s.kind, name: s.name, pays_on: s.pays_on, owed: ctx.can('acc.view_all') ? owed.get(s.id) || 0 : null, delivery_service: Boolean(s.delivery_service),
    })),
    // The shop's events an entry can be for: recent (60 days back) and
    // upcoming, the nearest day first.
    events: eventChoices(db),
    // Each vendor's usual delivery arrangement: their last purchase's.
    delivery_usual: Object.fromEntries(Object.entries(db.totals('Transactions', 'delivery_usual', usualDelivery, undefined, (a, b) => (a > b ? a : b)))
      .map(([party, kept]) => [party, JSON.parse(kept.slice(kept.indexOf('|') + 1))])),
    habits: habits(ctx, kinds),
  };
}

// The person's own entries of the last months, for the money form's smart
// defaults (rulebook 6.2): `last`, the last entry of each kind they may
// still enter ("Repeat last"); `usual`, the account and the vendor (or
// other party) they use most for each kind, and for each kind and category
// ("kind|category"), the latest winning a tie.
const HABIT_DAYS = 180;
const REPEATED = ['category_id', 'amount', 'account_id', 'to_account_id', 'party_id', 'direction', 'note'];
function habits(ctx, kinds) {
  const from = new Date(ctx.db.now.getTime() - HABIT_DAYS * 86400000).toISOString().slice(0, 10);
  const mine = ctx.db.since('Transactions', from).filter((e) => counts(e) && e.entered_by === ctx.user.id && e.date >= from && kinds[e.kind] && kinds[e.kind] !== 'none')
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  const last = {};
  const tally = {};
  for (const e of mine) {
    last[e.kind] = { ...Object.fromEntries(REPEATED.filter((f) => e[f]).map((f) => [f, e[f]])), utility: ((e.details || {}).utility || {}).kind || '' };
    for (const key of [e.kind, e.category_id ? `${e.kind}|${e.category_id}` : '']) {
      for (const field of key ? ['account_id', 'party_id'] : []) {
        if (!e[field]) continue;
        const seen = ((tally[key] ||= {})[field] ||= {});
        // Put last again, so the latest used wins a tie.
        const times = (seen[e[field]] || 0) + 1;
        delete seen[e[field]];
        seen[e[field]] = times;
      }
    }
  }
  const most = (seen) => Object.keys(seen).reduce((best, id) => (seen[id] >= seen[best] ? id : best));
  const usual = Object.fromEntries(Object.entries(tally).map(([key, fields]) => [key, Object.fromEntries(Object.entries(fields).map(([f, seen]) => [f, most(seen)]))]));
  return { last, usual };
}

const EVENT_DAYS_BACK = 60;
function eventChoices(db) {
  const day = (ms) => new Date(ms + 6 * 3600000).toISOString().slice(0, 10);
  const on = day(db.now.getTime());
  const from = day(db.now.getTime() - EVENT_DAYS_BACK * 86400000);
  const far = (e) => Math.abs(Date.parse(e.date) - Date.parse(on));
  return db.all('Shop_Events').filter((e) => e.date >= from && e.status !== 'cancelled').sort((a, b) => far(a) - far(b)).map((e) => ({ id: e.id, title: e.title, date: e.date }));
}

function staffChoices(db) {
  const p = planner(db);
  return db.all('Staff').filter((s) => s.status === 'active' || s.left_on).sort((a, b) => a.name.localeCompare(b.name)).map((s) => {
    const account = payAccount(db, s, p);
    return { id: s.id, name: s.name, status: s.status, owed: account.owed, advance: account.advance };
  });
}

const STATE_FILTERS = {
  waiting: (e) => e.status === 'active' && e.approval === 'waiting',
  final: (e) => e.status === 'active' && e.approval === 'final',
  cancelled: (e) => e.status !== 'active',
};

// What the list's search looks through, and its order: newest first by the
// entry's date, then by when it was saved (Search everything uses both).
export const entryText = (e) => [e.id, e.date, e.amount, e.account, e.to_account, e.category, e.party, e.event, e.note, e.ref, e.entered_by_name].join(' ');
export const entryKey = (e) => `${e.date}|${e.created_at}`;

// Which entries the person sees: without acc.view_all only what they
// entered; staff only the last 7 days of it.
export function entrySeen(ctx) {
  const since = new Date(ctx.db.now.getTime() + 6 * 3600000 - 7 * 86400000).toISOString().slice(0, 10);
  return (e) => (ctx.can('acc.view_all') || e.entered_by === ctx.user.id) && (ctx.level >= 2 || e.date >= since);
}

// An entry's facts for the list's types and "Sort by" (shared/lists/order.js):
// waiting entries are the most urgent, then flagged ones nobody looked at.
const entryFacts = (e) => ({
  type: KINDS[e.kind].group, at: e.created_at, amount: e.amount, person: e.entered_by_name,
  urgent: e.status !== 'active' ? 0 : e.approval === 'waiting' ? 2 : e.flagged_at && !e.looked_at ? 1 : 0,
});

// type: one of KIND_TYPES; sort: one of LIST_SORTS.money (newest first when
// not given). The entries are the same whatever the order: only those the
// person may see.
function list(ctx, query) {
  const { db } = ctx;
  const names = lookups(db);
  // The whole list's first pages needn't read closed years (kernel/paging.js):
  // the types then come without counts, which would need every year.
  if (ctx.can('acc.view_all') && ctx.level >= 2 && !query.kind && !query.state && !query.type && (query.sort || 'newest') === 'newest') {
    const recent = recentPage(db, 'Transactions', query, (e) => ({ ...view(e, names), _row: e._row }), entryKey, (e) => e.date);
    if (recent) {
      const live = new Set(db.live('Transactions').map((e) => KINDS[e.kind].group));
      return { ...recent, items: recent.items.map(({ _row, ...e }) => e), types: KIND_TYPES.filter((id) => live.has(id)).map((id) => ({ id, count: null })), all: recent.total };
    }
  }
  const since = new Date(db.now.getTime() + 6 * 3600000 - 7 * 86400000).toISOString().slice(0, 10);
  let rows = (ctx.level < 2 ? db.since('Transactions', since) : db.all('Transactions')).filter(entrySeen(ctx));
  if (query.kind) rows = rows.filter((e) => e.kind === query.kind);
  if (query.state) rows = rows.filter(STATE_FILTERS[query.state]);
  const items = rows.map((e) => ({ ...view(e, names), _row: e._row }));
  const result = typedPage(items, query, entryText, { of: entryFacts, order: KIND_TYPES, usual: 'newest', keyOf: entryKey });
  return { ...result, items: result.items.map(({ _row, ...e }) => e) };
}

function get(ctx, { id }) {
  const { db } = ctx;
  const entry = db.get('Transactions', id);
  if (!entry || (!ctx.can('acc.view_all') && entry.entered_by !== ctx.user.id)) throw new AppError('NOT_FOUND');
  const names = lookups(db);
  // The chain of corrections, oldest first.
  const history = [];
  let cursor = entry;
  while (cursor && cursor.replaces) {
    cursor = db.get('Transactions', cursor.replaces);
    if (cursor) history.unshift(view(cursor, names));
  }
  return {
    entry: view(entry, names),
    history,
    can: {
      change: entry.status === 'active' && canChange(ctx, entry),
      approve: entry.status === 'active' && entry.approval === 'waiting' && ctx.can('acc.approve') && entry.entered_by !== ctx.user.id,
      flag: mayFlag(ctx, entry),
      look: entry.status === 'active' && Boolean(entry.flagged_at) && !entry.looked_at && ctx.can('acc.approve') && entry.flagged_by !== ctx.user.id,
    },
  };
}

// A final entry a manager made can be flagged for a shareholder, with why
// (rulebook 3.4): by its maker or anyone who sees every entry, but not by
// a shareholder (who would look at it themselves). Nothing about it changes.
function mayFlag(ctx, entry) {
  return entry.status === 'active' && entry.approval === 'final' && !entry.flagged_at && ctx.level < 3
    && (entry.entered_by === ctx.user.id || ctx.can('acc.view_all'));
}

function flag(ctx, { id, reason }) {
  const { db } = ctx;
  const entry = db.get('Transactions', id);
  if (!entry || (!ctx.can('acc.view_all') && entry.entered_by !== ctx.user.id)) throw new AppError('NOT_FOUND');
  if (!mayFlag(ctx, entry)) throw new AppError('CONFLICT', { by: '' });
  db.setReason(reason);
  db.update('Transactions', entry, { flag_reason: reason, flagged_by: ctx.user.id, flagged_at: db.nowIso });
  return saved(entry.id);
}

// A shareholder has looked at a flagged entry; whoever flagged it is told.
function look(ctx, { id }) {
  const { db } = ctx;
  const entry = db.get('Transactions', id);
  if (!entry || !entry.flagged_at) throw new AppError('NOT_FOUND');
  if (entry.looked_at) throw alreadyDecided(ctx, entry, 'looked_by', 'looked_at');
  if (entry.flagged_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  db.update('Transactions', entry, { looked_by: ctx.user.id, looked_at: db.nowIso });
  tell(ctx, entry.flagged_by, 'accounts', 'msg.flag_looked', { kind: { k: entry.kind }, amount: { m: entry.amount }, name: ctx.user.display_name }, '/money');
  return saved(entry.id);
}

// ---- Save ----------------------------------------------------------------

// The advance a person still owes back, leaving out an entry being corrected.
function advanceOf(db, table, id, replacing) {
  const entries = db.all('Transactions').filter((e) => counts(e) && e.party_id === id && e.id !== replacing);
  const start = table === 'Staff' ? (db.all('Pay_Openings').find((o) => o.staff_id === id) || { advance: 0 }).advance : 0;
  return entries.reduce((t, e) => t + payEffect(e).advance, start || 0);
}

// Checks the fields each kind needs, and that the records named exist and are active.
function shape(db, input) {
  const kind = KINDS[input.kind];
  const fields = {};
  const need = (field) => {
    if (!input[field]) fields[field] = { code: 'val.required', params: {} };
  };
  const activeIn = (table, field) => {
    if (!input[field]) return null;
    const row = db.get(table, input[field]);
    if (!row || row.status !== 'active') fields[field] = { code: 'val.not_found', params: {} };
    return row;
  };
  if (kind.cash !== 'none') need('account_id');
  if (kind.cash === 'transfer') {
    need('to_account_id');
    if (input.to_account_id && input.to_account_id === input.account_id) fields.to_account_id = { code: 'val.same_account', params: {} };
  }
  if (kind.cash === 'either' || kind.sign) need('direction');
  if (kind.party === 'category') need('category_id');
  if (kind.party && kind.party !== 'category') need('party_id');
  activeIn('Money_Accounts', 'account_id');
  activeIn('Money_Accounts', 'to_account_id');
  const category = kind.party === 'category' ? activeIn('Expense_Categories', 'category_id') : null;
  const contact = kind.party === 'contact' ? activeIn('Due_Contacts', 'party_id') : null;
  // Only a staff member's or shareholder's due is taken back from pay.
  if (input.kind === 'due_from_pay' && contact && !contact.staff_id && !contact.shareholder_id) fields.party_id = { code: 'val.not_pay_person', params: {} };
  if (kind.party === 'shareholder') activeIn('Shareholders', 'party_id');
  if (kind.party === 'staff' && input.party_id) {
    const person = db.get('Staff', input.party_id);
    if (!person || (person.status !== 'active' && !person.left_on)) fields.party_id = { code: 'val.not_found', params: {} };
  }
  if (kind.period) need('period');
  // A loan entry names its loan (for interest), of the same shareholder.
  if (kind.loan && input.loan_id) {
    const loan = db.get('Loans', input.loan_id);
    if (!loan || loan.status !== 'open' || loan.shareholder_id !== input.party_id) fields.loan_id = { code: 'val.not_found', params: {} };
  }
  // A deduction recovers an advance, so it can't be more than is owed back.
  if ((input.kind === 'staff_deduction' || input.kind === 'shareholder_deduction') && input.party_id && !fields.party_id) {
    const outstanding = advanceOf(db, input.kind === 'staff_deduction' ? 'Staff' : 'Shareholders', input.party_id, input.replaces);
    if (input.amount > outstanding) fields.amount = { code: 'val.over_advance', params: { advance: outstanding } };
  }
  if (kind.party === 'vendor' || kind.party === 'publisher') {
    const supplier = activeIn('Suppliers', 'party_id');
    if (supplier && supplier.kind !== kind.party) fields.party_id = { code: 'val.not_found', params: {} };
  }
  // A purchase's lines add up to its amount; a café item must be one.
  const lines = kind.bill && input.items && input.items.length ? input.items : null;
  if (lines) {
    lines.forEach((l, i) => {
      if (l.item_id && !db.get('Cafe_Items', l.item_id)) fields[`items.${i}.item_id`] = { code: 'val.not_found', params: {} };
      if (!l.item_id && !l.name) fields[`items.${i}.name`] = { code: 'val.required', params: {} };
    });
    const onBill = input.delivery_mode === 'vendor' ? input.delivery_amount || 0 : 0;
    const total = Math.round((lines.reduce((t, l) => t + l.qty * l.rate, 0) + onBill) * 100) / 100;
    if (total !== input.amount) fields.amount = { code: 'val.items_total', params: { total } };
  }
  // A delivery service's own bill: the service, the charge, and paid now from an account or owed.
  const service = kind.bill && input.delivery_mode === 'service' ? activeIn('Suppliers', 'delivery_service_id') : null;
  if (kind.bill && input.delivery_mode === 'service') {
    if (!input.delivery_service_id) fields.delivery_service_id = { code: 'val.required', params: {} };
    else if (service && !service.delivery_service) fields.delivery_service_id = { code: 'val.not_found', params: {} };
    if (!input.delivery_amount) fields.delivery_amount = { code: 'val.required', params: {} };
    if (input.delivery_paid === 'now' && !input.delivery_account_id) fields.delivery_account_id = { code: 'val.required', params: {} };
  }
  // "For event": one of the shop's events (kinds that can be a cost or an income of one).
  if (kind.event && input.event_id && !db.get('Shop_Events', input.event_id)) fields.event_id = { code: 'val.not_found', params: {} };
  // A utility bill names the month it is for.
  if (input.kind === 'expense' && input.utility && !input.bill_month) fields.bill_month = { code: 'val.required', params: {} };
  if (Object.keys(fields).length) throw fieldError(fields);
  const utility = input.kind === 'expense' && input.utility ? {
    utility: {
      kind: input.utility, month: input.bill_month, units: input.units ?? null, meter: input.meter ?? null, late_fee: input.late_fee || 0, due_date: input.due_date || '',
    },
  } : null;
  return {
    kind: input.kind,
    date: input.date,
    amount: input.amount,
    account_id: kind.cash === 'none' ? '' : input.account_id,
    to_account_id: kind.cash === 'transfer' ? input.to_account_id : '',
    category_id: kind.party === 'category' ? input.category_id : '',
    party_id: kind.party && kind.party !== 'category' ? input.party_id : '',
    direction: kind.cash === 'either' || kind.sign ? input.direction : '',
    note: input.note || '',
    ref: input.ref || '',
    covers_up_to: kind.covers ? input.covers_up_to || '' : '',
    period: kind.period ? input.period : '',
    event_id: kind.event ? input.event_id || '' : '',
    ...(kind.instalment && input.instalment ? { details: { instalment: input.instalment } } : {}),
    ...(kind.loan && input.loan_id ? { details: { loan_id: input.loan_id } } : {}),
    ...(utility ? { details: utility } : {}),
    ...(kind.bill && input.delivery_mode && input.delivery_mode !== 'none' ? { delivery: {
      mode: input.delivery_mode, amount: input.delivery_amount || 0, service_id: input.delivery_mode === 'service' ? input.delivery_service_id : '',
      paid: input.delivery_mode === 'service' ? input.delivery_paid || 'later' : '', account_id: input.delivery_mode === 'service' && input.delivery_paid === 'now' ? input.delivery_account_id : '',
    } } : {}),
    ...(lines ? { details: { items: lines.map((l) => itemLine(db, l)) } } : {}),
    category_needs_shareholder: Boolean(category && category.needs_shareholder),
  };
}

function prompt(warnings, db) {
  const names = lookups(db);
  return {
    warnings: warnings.map((w) => ({
      code: w.code,
      params: w.params,
      fix: w.fix || null,
      existing: w.existing.map((id) => view(db.get('Transactions', id), names)),
      uploads: w.uploads || [],
      claims: w.claims || [],
    })),
  };
}

// Saves a checked entry: duplicate warnings (needs_input until a reason is
// given; a blocking one is a field error), the approval policy, the
// correction it replaces, and the other half it cancels. Used by the money
// screen, the daily shift, and payments made with a book delivery (which
// skip the duplicate checks: the delivery itself is the record).
// Guard H: a paper for the same kind, party (or category) and amount was
// uploaded and read but not entered yet: offer to open it. (An entry made
// from that upload carries its file and isn't warned about it.)
function notEntered(db, entry) {
  const about = (e) => e.category_id || e.party_id || '';
  const docs = db.all('Intake_Docs').filter((d) => d.status === 'ready' && d.file_id !== entry.file_id && d.proposal && d.proposal.target === 'money'
    && d.proposal.entry.kind === entry.kind && d.proposal.entry.amount === entry.amount && about(d.proposal.entry) === about(entry));
  return docs.length ? [{ code: 'dup.uploaded', params: {}, existing: [], uploads: docs.map((d) => d.id) }] : [];
}

// A purchase line as kept: a typed name that is one of a café item's names
// is that item; a name the person matched to an item by hand (alias) is
// learnt as another name for it.
function itemLine(db, l) {
  const item = l.item_id ? db.get('Cafe_Items', l.item_id) : matchItem(db.all('Cafe_Items').filter((i) => i.status === 'active'), l.name);
  if (item && l.alias) learnItemName(db, item, l.alias);
  // An item bought whole (a cake) is bought in its whole unit unless said.
  const unit = l.unit || (item ? item.buy_unit || item.unit : '');
  return { item_id: item ? item.id : '', name: item ? item.name : l.name, qty: l.qty, unit, rate: l.rate, expiry: l.expiry || '' };
}

// Price memory (rulebook 6.2): a purchase line whose rate is over half again,
// or under two thirds of, the middle of the item's last 5 rates is warned.
const RATE_LAST = 5;
function rateWarnings(entry, others) {
  const lines = ((entry.details || {}).items || []).filter((l) => l.item_id);
  if (!lines.length) return [];
  const past = others.filter((o) => o.date <= entry.date && o.details && o.details.items).sort((a, b) => (a.date < b.date ? 1 : -1));
  const out = [];
  for (const l of lines) {
    const rates = past.flatMap((o) => o.details.items.filter((x) => x.item_id === l.item_id && x.unit === l.unit).map((x) => x.rate)).slice(0, RATE_LAST).sort((a, b) => a - b);
    if (!rates.length) continue;
    const usual = rates[Math.floor(rates.length / 2)];
    if (l.rate > usual * 1.5 || l.rate * 1.5 < usual) out.push({ code: 'warn.rate', params: { name: l.name, rate: l.rate, usual, unit: l.unit }, existing: [] });
  }
  return out;
}

// The entries a new one is checked against. The checks look a year back
// at most (twins, pairs, unusual amounts), except a vendor's bill number, a
// bKash TrxID and an item's last rates, which look at everything: a closed
// year older than that is read only when it holds the same bill number or
// TrxID, or rates the last year doesn't have enough of.
function earlier(db, entry) {
  const from = new Date(Date.parse(`${entry.date}T00:00:00Z`) - 366 * 86400000).toISOString().slice(0, 10);
  const recent = db.since('Transactions', from);
  const old = db.carried('Transactions', 'marks', entryMarks);
  if (!old) return db.all('Transactions');
  const lines = ((entry.details || {}).items || []).filter((l) => l.item_id);
  const enough = (l) => recent.filter((o) => counts(o) && o.date <= entry.date && o.details && o.details.items)
    .reduce((n, o) => n + o.details.items.filter((x) => x.item_id === l.item_id && x.unit === l.unit).length, 0) >= RATE_LAST;
  const needs = entryMarks({ ...entry, status: 'active' }).some(([key]) => old[key] && (!key.startsWith('i|') || !enough(lines.find((l) => key === `i|${l.item_id}|${l.unit}`))));
  return needs ? db.all('Transactions') : recent;
}

export function record(ctx, entry, input, { checkDuplicates = true } = {}) {
  const { db } = ctx;
  assertDayOpen(ctx, entry.date, 'date');
  const old = input.replaces ? changeable(ctx, input.replaces, 'replaces') : null;
  if (old && (old.kind === 'daily_shift') !== (entry.kind === 'daily_shift')) throw fieldError({ replaces: { code: 'val.format', params: {} } });
  const pair = input.pair_id ? changeable(ctx, input.pair_id, 'pair_id') : null;
  if (pair && entry.kind !== 'transfer') throw fieldError({ pair_id: { code: 'val.format', params: {} } });
  // A correction of a salary already paid stays with its person and month.
  const samePay = old && old.kind === 'salary_paid' && old.party_id === entry.party_id && old.period === entry.period;
  if (entry.kind === 'salary_paid' && !samePay) assertPayslipIssued(db, entry.party_id, entry.period);

  const ignore = new Set([input.replaces, input.pair_id]);
  const others = earlier(db, entry).filter((e) => counts(e) && !ignore.has(e.id));
  const suppliers = db.all('Suppliers').filter((s) => s.status === 'active');
  // An expense paying an approved claim names it (and isn't warned about it).
  const claim = input.claim_id ? claimToPay(ctx, input.claim_id, entry) : null;
  // An Advance given paying an approved request names it.
  const advance = input.advance_id ? advanceToPay(ctx, input.advance_id, entry) : null;
  const warnings = checkDuplicates ? [...findDuplicates(entry, others, suppliers), ...notEntered(db, entry), ...(claim ? [] : claimMatches(ctx, entry)), ...findUnusual(entry, others), ...rateWarnings(entry, others)] : [];
  const blocking = warnings.find((w) => w.blocks);
  if (blocking) throw fieldError({ [blocking.blocks]: { code: blocking.code, params: blocking.params } });
  if (warnings.length && !input.reason) return { status: 'needs_input', prompt: prompt(warnings, db) };
  const dupReason = warnings.length ? input.reason : '';

  const decision = decide(actorOf(ctx), { ...entry, dup_reason: dupReason }, approvalSettings(db));
  if (dupReason) db.setReason(dupReason);
  const row = db.insert('Transactions', {
    kind: entry.kind,
    date: entry.date,
    amount: entry.amount,
    account_id: entry.account_id,
    to_account_id: entry.to_account_id,
    category_id: entry.category_id,
    party_id: entry.party_id,
    direction: entry.direction,
    note: entry.note,
    ref: entry.ref,
    details: claim ? { ...(entry.details || {}), claim_id: claim.id } : entry.details || null,
    covers_up_to: entry.covers_up_to || '',
    period: entry.period || '',
    file_id: entry.file_id || '',
    event_id: entry.event_id || '',
    status: 'active',
    approval: decision.final ? 'final' : 'waiting',
    wait_reasons: decision.reasons,
    approved_by: '',
    approved_at: '',
    dup_reason: dupReason,
    replaces: old ? old.id : '',
    replaced_by: '',
    entered_by: ctx.user.id,
  });
  if (old) {
    db.update('Transactions', old, { status: 'replaced', replaced_by: row.id });
    followDelivery(ctx, old, { status: 'replaced', replaced_by: row.id });
    followAdvance(db, old, { entry_id: row.id });
    dropReceipt(db, old.id);
  }
  if (claim) markClaimPaid(ctx, claim, row.id);
  if (advance) markAdvancePaid(ctx, advance, row.id);
  // Each salary payment has its receipt, kept in the person's staff file.
  if (row.kind === 'salary_paid') keepReceipt(ctx, row);
  // A salary paid is told to the person (not again when it is corrected).
  if (row.kind === 'salary_paid' && !old) {
    const staff = db.get('Staff', row.party_id);
    if (staff) tell(ctx, staff.user_id, 'hr', 'msg.salary_paid', { amount: { m: row.amount }, month: { mo: row.period } }, '/me/pay');
  }
  if (pair) {
    db.setReason(input.reason || '');
    db.update('Transactions', pair, { status: 'cancelled', replaced_by: row.id, cancel_reason: input.reason || '', cancelled_by: ctx.user.id, cancelled_at: db.nowIso });
  }
  return saved(row.id, { approval: row.approval, reasons: decision.reasons });
}

// The accounts a person may use (rulebook 2.3): anyone with full money
// access, any account; anyone else, those set for them, or else the kinds
// in the setting. A shareholder's "Cash with …" account is only theirs.
function usableAccounts(ctx) {
  const { db } = ctx;
  const mine = (a) => a.kind !== 'owner' || (ctx.user.shareholder_id && a.shareholder_id === ctx.user.shareholder_id);
  const all = db.all('Money_Accounts').filter((a) => a.status === 'active').sort(accountOrder);
  if (ctx.can('acc.view_all')) return all.filter((a) => a.kind !== 'owner' || mine(a) || !db.all('Users').some((u) => u.shareholder_id === a.shareholder_id));
  const set = ctx.user.accounts || [];
  const kinds = setting(db, 'acc.limited_account_kinds');
  return all.filter((a) => (set.length ? set.includes(a.id) : kinds.includes(a.kind)) && mine(a));
}

// A money entry checked and ready for record(), without saving it.
// Matches a statement's lines against the account's entries in its dates
// (two days either side for matching): matched, on the statement only (to
// add), and in the app only.
function matchLines(ctx, { account_id: accountId, lines }) {
  const { db } = ctx;
  if (!db.get('Money_Accounts', accountId)) throw fieldError({ account_id: { code: 'val.not_found', params: {} } });
  if (!lines.length) return { matched: [], missing: [], extra: [] };
  const dates = lines.map((l) => l.date).sort();
  const near = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const names = lookups(db);
  const entries = db.all('Transactions').filter((e) => counts(e) && e.date >= near(dates[0], -2) && e.date <= near(dates[dates.length - 1], 2))
    .map((e) => ({ ...view(e, names), effect: Math.round(cashEffect(e, accountId) * 100) / 100 })).filter((e) => e.effect);
  const r = matchStatement(lines, entries);
  return { ...r, extra: r.extra.filter((e) => e.date >= dates[0] && e.date <= dates[dates.length - 1]) };
}

// Accounts named in these fields must be ones the person may use, also
// for payments made inside a delivery, a refund or café receiving.
export function checkAccounts(ctx, input, fields) {
  const usable = new Set(usableAccounts(ctx).map((a) => a.id));
  for (const field of fields) {
    if (input[field] && !usable.has(input[field])) throw new AppError('VALIDATION', {}, { [field]: { code: 'val.account_not_yours', params: {} } });
  }
}

export function prepareEntry(ctx, input) {
  if (kindAccess(permissionsOf(ctx), input.kind) === 'none') throw new AppError('FORBIDDEN');
  const entry = shape(ctx.db, input);
  checkAccounts(ctx, input, ['account_id', 'to_account_id']);
  return entry;
}

function save(ctx, input) {
  const entry = prepareEntry(ctx, input);
  // An expense paying an event registration's refund names it (To pay).
  const refund = input.refund_id ? refundToPay(ctx, input.refund_id, entry) : null;
  const reply = record(ctx, entry, input, { checkDuplicates: !refund });
  if (refund && reply.status === 'saved') refundPaid(ctx, refund, reply.record_id);
  // Café items bought come in as stock batches. A correction brings its
  // own: those of the entry it replaces no longer count.
  if (reply.status !== 'saved') return reply;
  if (input.replaces) recountItems(ctx.db, ((ctx.db.get('Transactions', input.replaces) || {}).details || {}).items || []);
  if (entry.details && entry.details.items) addBatches(ctx.db, entry.details.items, entry.date, reply.record_id);
  if (entry.delivery) keepDelivery(ctx, entry, reply.record_id);
  return reply;
}

// A purchase's delivery is kept on it; a delivery service's charge is its
// own bill for that service, linked both ways.
function keepDelivery(ctx, entry, purchaseId) {
  const { db } = ctx;
  const d = entry.delivery;
  const purchase = db.get('Transactions', purchaseId);
  let linked = '';
  if (d.mode === 'service') {
    linked = db.insert('Transactions', {
      kind: d.paid === 'now' ? 'vendor_purchase_paid' : 'vendor_purchase_credit', date: entry.date, amount: d.amount, account_id: d.account_id, to_account_id: '',
      category_id: '', party_id: d.service_id, direction: '', note: entry.note, ref: entry.ref, details: { delivery_of: purchaseId }, covers_up_to: '', period: '', file_id: '',
      status: 'active', approval: purchase.approval, wait_reasons: purchase.wait_reasons, approved_by: '', approved_at: '', dup_reason: '', replaces: '', replaced_by: '', entered_by: ctx.user.id,
    }).id;
  }
  db.update('Transactions', purchase, { details: { ...(purchase.details || {}), delivery: { ...d, entry_id: linked } } });
}

// An advance request paid by an entry follows it: to the correction, or
// back to approved and unpaid when it is cancelled.
function followAdvance(db, entry, fields) {
  const r = entry.kind === 'staff_advance' && db.all('Advance_Requests').find((x) => x.entry_id === entry.id);
  if (r) db.update('Advance_Requests', r, fields);
}

// What a purchase's linked delivery bill does when the purchase is cancelled
// or corrected: the same.
function followDelivery(ctx, entry, fields) {
  const linked = entry.details && entry.details.delivery && entry.details.delivery.entry_id ? ctx.db.get('Transactions', entry.details.delivery.entry_id) : null;
  if (linked && linked.status === 'active') ctx.db.update('Transactions', linked, fields);
}

function cancel(ctx, input) {
  const { db } = ctx;
  const entry = changeable(ctx, input.id, 'id');
  db.setReason(input.reason);
  db.update('Transactions', entry, { status: 'cancelled', cancel_reason: input.reason, cancelled_by: ctx.user.id, cancelled_at: db.nowIso });
  followDelivery(ctx, entry, { status: 'cancelled', cancel_reason: input.reason, cancelled_by: ctx.user.id, cancelled_at: db.nowIso });
  // Its café stock no longer counts; nor does its receipt or the advance it paid.
  recountItems(db, (entry.details || {}).items || []);
  dropReceipt(db, entry.id);
  followAdvance(db, entry, { status: 'approved', entry_id: '' });
  // Cancelled by someone else: whoever entered it is told why.
  tell(ctx, entry.entered_by, 'accounts', 'msg.entry_cancelled', { kind: { k: entry.kind }, amount: { m: entry.amount }, reason: input.reason }, '/money');
  return saved(entry.id);
}

function approve(ctx, input) {
  const { db } = ctx;
  const entry = db.get('Transactions', input.id);
  if (!entry) throw new AppError('NOT_FOUND');
  if (entry.status !== 'active' || entry.approval !== 'waiting') throw alreadyDecided(ctx, entry, entry.approved_by ? 'approved_by' : 'cancelled_by', entry.approved_by ? 'approved_at' : 'cancelled_at');
  // Nobody approves their own entry.
  if (entry.entered_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  db.update('Transactions', entry, { approval: 'final', approved_by: ctx.user.id, approved_at: db.nowIso });
  return saved(entry.id);
}

// ---- Home: what waits (server/modules/home.js) -----------------------------

export function moneyWaiting(ctx) {
  const { db } = ctx;
  if (!ctx.can('acc.entry')) return { waiting: [], mine_waiting: 0, today: null };
  const date = new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
  // Today's first jobs for people who do them: the shift, then closing the day.
  const today = ctx.can('acc.daily') ? {
    date,
    shift: db.since('Transactions', date).some((e) => e.kind === 'daily_shift' && e.status === 'active' && e.date === date),
    closed: isDayClosed(db, date),
  } : null;
  const names = lookups(db);
  const waiting = db.live('Transactions').filter((e) => e.status === 'active' && e.approval === 'waiting');
  // Flagged entries wait for a look, beside those waiting for approval.
  const flagged = db.live('Transactions').filter((e) => e.status === 'active' && e.flagged_at && !e.looked_at && e.flagged_by !== ctx.user.id);
  return {
    waiting: ctx.can('acc.approve')
      ? [...waiting.filter((e) => e.entered_by !== ctx.user.id), ...flagged].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((e) => view(e, names))
      : [],
    mine_waiting: waiting.filter((e) => e.entered_by === ctx.user.id).length,
    today,
  };
}

export const MONEY_HANDLERS = {
  'statements.match': matchLines,
  'money.boot': boot,
  'money.list': list,
  'money.get': get,
  'money.flag': flag,
  'money.flag.look': look,
  'money.save': save,
  'money.cancel': cancel,
  'money.approve': approve,
};
