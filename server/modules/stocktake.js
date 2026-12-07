// Full stock-take: start one (all titles, or one publisher's), enter counts
// over several sittings, then apply. Each counted title whose count differs
// from the stock gets a stock change ("count") naming the stock-take; the
// changes follow the stock-change approvals. Titles not counted are left as
// they are or taken as none left, chosen when applying. Each printed price
// a title has copies at is counted on its own line (rulebook D31). Several people can
// count at once (each title keeps who counted it). One stock-take is open
// at a time.
//
// The opening stock (Getting started) is counted the same way, as of the
// start date. Instead of being applied it is sent for approval; a
// shareholder who didn't count or send it approves it (each counted title
// gets its copies, at the publisher's cost rule) or sends it back with a
// reason. It can be done once.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { nextNumber } from '../store/db.js';
import { dhakaDate } from './requisitions.js';
import { setting } from '../kernel/settings.js';
import { bookCosts } from './suppliers.js';
import { countStatus, stockByPrice } from './books.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);

function openTake(db) {
  return db.all('Stock_Takes').find((s) => s.status === 'open' || s.status === 'waiting') || null;
}

// The opening stock once approved, or null.
export function openingStock(db) {
  return db.all('Stock_Takes').find((s) => s.opening && s.status === 'applied') || null;
}

// A count's key: the title and printed price ("BOK-…@400").
const keyOf = (bookId, price) => `${bookId}@${price}`;

// A stock-take's count rows, cleared ones included.
const rowsOf = (db, take) => db.all('Stock_Take_Counts').filter((c) => c.take_id === take.id);

// The counts by key: {book_id, printed_price, counted, counted_by}.
function countsOf(db, take) {
  return new Map(rowsOf(db, take).filter((c) => c.counted !== null).map((c) => [keyOf(c.book_id, c.printed_price), c]));
}

// The last counts applied, as the page lists them; with the one under way,
// the counts on the page (Search everything looks in these).
const recentTakes = (db) => db.all('Stock_Takes').filter((s) => s.status === 'applied').sort((a, b) => (a.applied_at < b.applied_at ? 1 : -1)).slice(0, 5);
export const takesShown = (db) => [openTake(db), ...recentTakes(db)].filter(Boolean);

function current(ctx) {
  const { db } = ctx;
  const take = openTake(db);
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const startDate = setting(db, 'accounting.start_date');
  const opening = { start_date: startDate, done: Boolean(openingStock(db)) };
  const recent = recentTakes(db).map((s) => ({ id: s.id, number: s.number, date: s.date, result: s.result }));
  if (!take) return { take: null, recent, opening };
  const stock = stockByPrice(db);
  const counts = countsOf(db, take);
  const pubs = new Map(db.all('Suppliers').map((s) => [s.id, s.name]));
  // A line for each price with copies, and the title's own price.
  const lines = db.all('Books')
    .filter((b) => b.status === 'active' && (!take.publisher_id || b.publisher_id === take.publisher_id))
    .sort((a, b) => a.title.localeCompare(b.title))
    .flatMap((b) => {
      const per = stock.get(b.id) || new Map();
      const prices = [...new Set([...[...per].filter(([, qty]) => qty !== 0).map(([p]) => p), b.printed_price])].sort((x, y) => x - y);
      return prices.map((price) => {
        const c = counts.get(keyOf(b.id, price));
        return {
          key: keyOf(b.id, price), book_id: b.id, printed_price: price, several: prices.length > 1, title: b.title, author: b.author, publisher: pubs.get(b.publisher_id) || '',
          // Blind while counting (rulebook 10): what the stock says only once
          // the stock-take is sent or applied.
          expected: take.status === 'open' ? null : per.get(price) || 0, counted: c ? c.counted : null, counted_by: c ? users.get(c.counted_by) || '' : '',
        };
      });
    });
  return {
    take: {
      id: take.id, number: take.number, date: take.date, publisher: pubs.get(take.publisher_id) || '', lines,
      opening: Boolean(take.opening), status: take.status, sent_by: users.get(take.sent_by) || '', sent_back_reason: take.sent_back_reason || '',
      can_decide: take.status === 'waiting' && ctx.can('acc.approve') && !counters(take).includes(ctx.user.id),
    },
    recent,
    opening,
  };
}

// Who counted or sent a stock-take: they can't approve it.
const counters = (take) => [take.started_by, take.sent_by].filter(Boolean);

// The opening stock-take, when it waits for this person's approval.
export function openingWaiting(ctx) {
  if (!ctx.can('acc.approve')) return null;
  const take = ctx.db.all('Stock_Takes').find((s) => s.opening && s.status === 'waiting');
  return take && !counters(take).includes(ctx.user.id) ? take : null;
}

function start(ctx, { publisher_id: publisherId, opening }) {
  const { db } = ctx;
  const open = openTake(db);
  if (open) throw fieldError({ publisher_id: { code: 'val.stocktake_open', params: { number: open.number } } });
  if (publisherId && !db.get('Suppliers', publisherId)) throw fieldError({ publisher_id: { code: 'val.not_found', params: {} } });
  const startDate = setting(db, 'accounting.start_date');
  if (opening && !startDate) throw fieldError({ opening: { code: 'val.start_date_first', params: {} } });
  if (opening && openingStock(db)) throw fieldError({ opening: { code: 'val.opening_done', params: {} } });
  const row = db.insert('Stock_Takes', {
    number: nextNumber(db.all('Stock_Takes'), 'ST'), date: opening ? startDate : dhakaDate(db.now), publisher_id: publisherId || '', status: 'open',
    started_by: ctx.user.id, applied_by: '', applied_at: '', result: null, cancel_reason: '',
    opening: Boolean(opening), sent_by: '', sent_back_reason: '',
  });
  return saved(row.id);
}

function openById(db, id) {
  const take = db.get('Stock_Takes', id);
  if (!take) throw new AppError('NOT_FOUND');
  if (take.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  return take;
}

function saveCounts(ctx, { id, counts }) {
  const { db } = ctx;
  const take = openById(db, id);
  const rows = new Map(rowsOf(db, take).map((c) => [keyOf(c.book_id, c.printed_price), c]));
  for (const c of counts) {
    const book = db.get('Books', c.book_id);
    const price = c.printed_price || (book ? book.printed_price : 0);
    const row = rows.get(keyOf(c.book_id, price));
    const fields = { counted: c.counted, counted_by: c.counted === null ? '' : ctx.user.id };
    if (row) rows.set(keyOf(c.book_id, price), db.update('Stock_Take_Counts', row, fields));
    else if (c.counted !== null) rows.set(keyOf(c.book_id, price), db.insert('Stock_Take_Counts', { take_id: take.id, book_id: c.book_id, printed_price: price, ...fields }));
  }
  return saved(take.id, { counted: countsOf(db, take).size });
}

function apply(ctx, { id, uncounted }) {
  const { db } = ctx;
  const take = openById(db, id);
  if (take.opening) {
    const n = countsOf(db, take).size;
    if (!n) throw fieldError({ id: { code: 'val.no_lines', params: {} } });
    db.update('Stock_Takes', take, { status: 'waiting', sent_by: ctx.user.id, sent_back_reason: '' });
    return saved(take.id, { waiting: true, counted: n });
  }
  const stock = stockByPrice(db);
  const result = { counted: 0, changed: 0, more: 0, fewer: 0, waiting: 0 };
  const status = countStatus(ctx);
  db.setReason(take.number);
  const counted = countsOf(db, take);
  // Titles and prices in the stock-take not counted: none left, if so chosen.
  const counts = [...counted.values()].map((c) => ({ bookId: c.book_id, price: c.printed_price, count: c.counted, counted: true }));
  if (uncounted === 'zero') {
    for (const b of db.all('Books')) {
      if (b.status !== 'active' || (take.publisher_id && b.publisher_id !== take.publisher_id)) continue;
      for (const [price, qty] of stock.get(b.id) || []) if (qty > 0 && !counted.has(keyOf(b.id, price))) counts.push({ bookId: b.id, price, count: 0, counted: false });
    }
  }
  for (const { bookId, price, count, counted: wasCounted } of counts) {
    if (wasCounted) result.counted++;
    const diff = count - ((stock.get(bookId) || new Map()).get(price) || 0);
    if (!diff) continue;
    result.changed++;
    if (diff > 0) result.more += diff;
    else result.fewer -= diff;
    if (status === 'waiting') result.waiting++;
    db.insert('Stock_Movements', {
      date: take.date, book_id: bookId, kind: 'count', qty: diff, unit_cost: 0, sale_amount: 0, ref_type: 'stocktake', ref_id: take.id, printed_price: price,
      reason: take.number, status, cancel_reason: '', cancelled_by: '', cancelled_at: '', entered_by: ctx.user.id,
    });
  }
  db.update('Stock_Takes', take, { status: 'applied', applied_by: ctx.user.id, applied_at: db.nowIso, result });
  return saved(take.id, result);
}

function decideOpening(ctx, { id, decision, reason }) {
  const { db } = ctx;
  const take = db.get('Stock_Takes', id);
  if (!take || !take.opening) throw new AppError('NOT_FOUND');
  if (take.status !== 'waiting') throw new AppError('CONFLICT', { by: '' });
  if (counters(take).includes(ctx.user.id)) throw new AppError('OWN_ENTRY');
  if (decision === 'send_back') {
    if (!reason) throw fieldError({ reason: { code: 'val.required', params: {} } });
    db.setReason(reason);
    db.update('Stock_Takes', take, { status: 'open', sent_back_reason: reason });
    return saved(take.id);
  }
  const costs = bookCosts(db);
  const result = { counted: 0, changed: 0, more: 0, fewer: 0 };
  db.setReason(take.number);
  for (const { book_id: bookId, printed_price: price, counted } of countsOf(db, take).values()) {
    result.counted++;
    if (!counted) continue;
    result.changed++;
    result.more += counted;
    db.insert('Stock_Movements', {
      date: take.date, book_id: bookId, kind: 'opening', qty: counted, unit_cost: costs.get(bookId) || 0, sale_amount: 0, ref_type: 'stocktake', ref_id: take.id, printed_price: price,
      reason: take.number, status: 'active', cancel_reason: '', cancelled_by: '', cancelled_at: '', entered_by: take.sent_by,
    });
  }
  db.update('Stock_Takes', take, { status: 'applied', applied_by: ctx.user.id, applied_at: db.nowIso, result });
  return saved(take.id, result);
}

function cancel(ctx, { id, reason }) {
  const { db } = ctx;
  const take = openById(db, id);
  db.setReason(reason);
  db.update('Stock_Takes', take, { status: 'cancelled', cancel_reason: reason });
  return saved(take.id);
}

export const STOCKTAKE_HANDLERS = {
  'books.stocktake': current,
  'books.stocktake.start': start,
  'books.stocktake.save': saveCounts,
  'books.stocktake.apply': apply,
  'books.stocktake.cancel': cancel,
  'books.opening.decide': decideOpening,
};
