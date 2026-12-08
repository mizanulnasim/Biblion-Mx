// The money ledger's running totals (rulebook 25). Every entry that counts
// adds to its accounts' cash, its people's dues, loans and pay accounts
// (shared/money/kinds.js ledgerPairs). Closed years come from what was
// carried forward for them, so they aren't read row by row
// (server/store/db.js totals).

import { cashEffect, ledgerPairs } from '../../shared/money/kinds.js';
import { stockPairs } from '../../shared/books/stock.js';

// Every key's total up to a date (all entries, when not given).
export const ledger = (db, upTo) => db.totals('Transactions', 'ledger', ledgerPairs, upTo);

// What the app has in the drawer at the end of `date` without that day's
// shift (and without the entry `except`, a shift being corrected).
export function drawerBefore(db, drawer, date, except = '') {
  const left = db.since('Transactions', date).filter((e) => e.status === 'active' && e.kind === 'daily_shift' && e.date === date);
  const other = except && !left.some((e) => e.id === except) ? db.get('Transactions', except) : null;
  if (other && other.status === 'active' && other.date <= date) left.push(other);
  return (drawer.opening || 0) + (ledger(db, date)[`c|${drawer.id}`] || 0) - left.reduce((sum, e) => sum + cashEffect(e, drawer.id), 0);
}

// The book stock's running totals (shared/books/stock.js), up to a date.
export const stockTotals = (db, upTo) => db.totals('Stock_Movements', 'stock', stockPairs, upTo);

// The first and the last day each title sold: {first: {book: date}, last: …}.
const saleDay = (m) => (m.status === 'active' && m.kind === 'sale' ? [[m.book_id, m.date]] : []);
export const saleDays = (db) => ({
  first: db.totals('Stock_Movements', 'first_sale', saleDay, undefined, (a, b) => (a < b ? a : b)),
  last: db.totals('Stock_Movements', 'last_sale', saleDay, undefined, (a, b) => (a > b ? a : b)),
});

// Every title's sales ({date, qty}) as its forecast reads them on `today`:
// the last weeks' one by one, and before those only the day it first sold
// (the forecast looks at nothing else of them).
const FORECAST_DAYS = 100;
export function recentSales(db, today, keep = () => true) {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - FORECAST_DAYS * 86400000).toISOString().slice(0, 10);
  const out = new Map();
  for (const [bookId, first] of Object.entries(saleDays(db).first)) if (keep(bookId) && first < from) out.set(bookId, [{ date: first, qty: 0 }]);
  for (const m of db.since('Stock_Movements', from)) {
    if (m.status !== 'active' || m.kind !== 'sale' || m.date < from || !keep(m.book_id)) continue;
    if (!out.has(m.book_id)) out.set(m.book_id, []);
    out.get(m.book_id).push({ date: m.date, qty: -m.qty });
  }
  return out;
}

// Café counts, without reading closed years: each item's latest count
// before a day (all days, when not given) as {date, counted}; how much of
// each was used, wasted or expired in all (or up to a day); and how many
// counts each has, with its first and last day.
const earlier = (a, b) => (a < b ? a : b);
const later = (a, b) => (a > b ? a : b);
const dayBefore = (date) => new Date(Date.parse(`${date}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
export function lastCounts(db, before) {
  const kept = db.totals('Cafe_Counts', 'last_count', (c) => [[c.item_id, `${c.date}|${c.counted}`]], before ? dayBefore(before) : undefined, later);
  return new Map(Object.entries(kept).map(([item, text]) => [item, { date: text.slice(0, 10), counted: Number(text.slice(11)) }]));
}
export const countTaken = (db, upTo) => db.totals('Cafe_Counts', 'taken', (c) => [[c.item_id, c.used + c.wasted + c.expired]], upTo);
const countDay = (c) => [[c.item_id, c.date]];
export const countSpan = (db) => ({
  n: db.totals('Cafe_Counts', 'count_n', (c) => [[c.item_id, 1]]),
  first: db.totals('Cafe_Counts', 'first_count', countDay, undefined, earlier),
  last: db.totals('Cafe_Counts', 'last_count_day', countDay, undefined, later),
});
