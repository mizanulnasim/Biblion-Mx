// A change of shares (rulebook 8.3): someone joins, leaves, or shares move
// between shareholders. One shareholder proposes it (who, the date, the new
// split, and for a leaver how their share is bought out); a different one
// confirms it with their password, never the one leaving. Confirming sets
// the new split from the date (so the month is shared by days), ends a
// leaver's owner salary on the day (by days), records a buyout the business
// pays (at once or in parts, through owner withdrawals) or notes one the
// others pay privately, and keeps the leaver's settlement as it stood. A
// leaver's exit completes once the shop's cash they hold ("Cash with …") is
// at 0: those accounts close, they become inactive, and their sign-in is
// turned off.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { cashEffect } from '../../shared/money/kinds.js';
import { saveShares, statements } from './month.js';
import { isMonthClosed } from '../kernel/locks.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
// Money, in whole Taka (owner's choice).
const r2 = (n) => Math.round(n);
// Quantities, rates for one unit and percentages keep two decimals.
const dec2 = (n) => Math.round(n * 100) / 100;
const NEW = 'new';

function owner(ctx) {
  if (ctx.level !== 3) throw new AppError('FORBIDDEN');
}

function view(db, c) {
  const name = (id) => (db.get('Shareholders', id) || {}).name || '';
  const user = (id) => (db.get('Users', id) || {}).display_name || '';
  return {
    id: c.id, version: c.version, kind: c.kind, shareholder_id: c.shareholder_id, name: c.shareholder_id ? name(c.shareholder_id) : c.new_name, date: c.date,
    shares: c.shares.map((x) => ({ ...x, name: x.shareholder_id === NEW ? c.new_name : name(x.shareholder_id) })),
    buyout_how: c.buyout_how, buyout_amount: c.buyout_amount, buyer_note: c.buyer_note, note: c.note, status: c.status,
    proposed_by: user(c.proposed_by), proposed_by_id: c.proposed_by, confirmed_by: user(c.confirmed_by), confirmed_at: c.confirmed_at,
    cancel_reason: c.cancel_reason, settlement: c.settlement, completed_at: c.completed_at, created_at: c.created_at,
  };
}

function list(ctx) {
  const { db } = ctx;
  return { items: db.all('Share_Changes').sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((c) => view(db, c)) };
}

function propose(ctx, input) {
  owner(ctx);
  const { db } = ctx;
  const joining = input.kind === 'join';
  if (joining ? !input.new_name : !db.get('Shareholders', input.shareholder_id)) throw fieldError(joining ? 'new_name' : 'shareholder_id', 'val.required');
  if (isMonthClosed(db, input.date)) throw fieldError('date', 'val.month_closed', { date: input.date });
  for (const x of input.shares) if (x.shareholder_id === NEW ? !joining : !db.get('Shareholders', x.shareholder_id)) throw fieldError('shares', 'val.not_found');
  const total = dec2(input.shares.reduce((t, x) => t + x.percent, 0));
  if (total !== 100) throw fieldError('shares', 'val.shares_total', { total });
  if (input.kind === 'leave' && input.shares.some((x) => x.shareholder_id === input.shareholder_id && x.percent > 0)) throw fieldError('shares', 'val.leaver_keeps');
  if (input.kind === 'leave' && input.buyout_how !== 'private' && !input.buyout_amount) throw fieldError('buyout_amount', 'val.required');
  const row = db.insert('Share_Changes', {
    kind: input.kind, shareholder_id: joining ? '' : input.shareholder_id, new_name: joining ? input.new_name : '', date: input.date,
    shares: input.shares.filter((x) => x.percent > 0), buyout_how: input.kind === 'leave' ? input.buyout_how : '', buyout_amount: input.kind === 'leave' ? input.buyout_amount || 0 : 0,
    buyer_note: input.buyer_note || '', note: input.note || '', status: 'proposed', proposed_by: ctx.user.id, confirmed_by: '', confirmed_at: '',
    cancel_reason: '', settlement: null, completed_at: '',
  });
  return saved(row.id);
}

function proposed(ctx, id) {
  owner(ctx);
  const c = ctx.db.get('Share_Changes', id);
  if (!c) throw new AppError('NOT_FOUND');
  if (c.status !== 'proposed') throw new AppError('CONFLICT', { by: '' });
  return c;
}

// The shareholder record a sign-in is linked to.
const shareholderOf = (ctx) => ctx.user.shareholder_id || '';

function confirm(ctx, { id }) {
  const { db } = ctx;
  const c = proposed(ctx, id);
  if (c.proposed_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (c.kind === 'leave' && shareholderOf(ctx) === c.shareholder_id) throw new AppError('OWN_ENTRY');
  ctx.confirm();
  let joinerId = '';
  if (c.kind === 'join') joinerId = db.insert('Shareholders', { name: c.new_name, phone: '', salary: 0, salary_from: c.date, status: 'active', opening_owed: 0, opening_owes: 0, left_on: '' }).id;
  saveShares(ctx, { from: c.date, shares: c.shares.map((x) => ({ shareholder_id: x.shareholder_id === NEW ? joinerId : x.shareholder_id, percent: x.percent })), note: c.note || c.kind });
  let settlement = null;
  if (c.kind === 'leave') {
    const leaver = db.get('Shareholders', c.shareholder_id);
    db.update('Shareholders', leaver, { left_on: c.date });
    // The account before the buyout is added, so the statement's lines
    // (owed, owes, buyout) add up to its total once.
    const row = statements(db, c.date).find((x) => x.id === leaver.id);
    if (c.buyout_how !== 'private') {
      db.insert('Buyouts', { shareholder_id: leaver.id, amount: c.buyout_amount, date: c.date, due_by: c.date, change_id: c.id, note: c.buyout_how, status: 'active' });
    }
    settlement = { as_of: c.date, owed_to_them: row.owed_to_them, owes_business: row.owes_business, settle: row.settle, held: row.held, buyout: c.buyout_how === 'private' ? 0 : c.buyout_amount };
  }
  db.update('Share_Changes', c, {
    status: 'confirmed', confirmed_by: ctx.user.id, confirmed_at: db.nowIso, settlement,
    shares: c.shares.map((x) => ({ ...x, shareholder_id: x.shareholder_id === NEW ? joinerId : x.shareholder_id })), shareholder_id: c.shareholder_id || joinerId,
  });
  return saved(c.id);
}

function cancel(ctx, { id, reason }) {
  const c = proposed(ctx, id);
  ctx.db.setReason(reason);
  ctx.db.update('Share_Changes', c, { status: 'cancelled', cancel_reason: reason });
  return saved(c.id);
}

// A leaver's exit completes once the shop's cash they hold is at 0.
function complete(ctx, { id }) {
  owner(ctx);
  const { db } = ctx;
  const c = db.get('Share_Changes', id);
  if (!c || c.kind !== 'leave') throw new AppError('NOT_FOUND');
  if (c.status !== 'confirmed') throw new AppError('CONFLICT', { by: '' });
  const entries = db.all('Transactions').filter((e) => e.status === 'active');
  const held = db.all('Money_Accounts').filter((a) => a.kind === 'owner' && a.shareholder_id === c.shareholder_id && a.status === 'active');
  const left = r2(held.reduce((t, a) => t + entries.reduce((u, e) => u + cashEffect(e, a.id), a.opening || 0), 0));
  if (left) throw fieldError('id', 'val.cash_held', { amount: left });
  for (const a of held) db.update('Money_Accounts', a, { status: 'inactive' });
  db.update('Shareholders', db.get('Shareholders', c.shareholder_id), { status: 'inactive' });
  for (const u of db.all('Users').filter((x) => x.shareholder_id === c.shareholder_id && x.status === 'active')) db.update('Users', u, { status: 'inactive' });
  db.update('Share_Changes', c, { status: 'completed', completed_at: db.nowIso });
  return saved(c.id);
}

export const SHARE_CHANGE_HANDLERS = {
  'shares.changes': list,
  'shares.change.propose': propose,
  'shares.change.confirm': confirm,
  'shares.change.cancel': cancel,
  'shares.change.complete': complete,
};
