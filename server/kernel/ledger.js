// The money ledger's running totals (rulebook 25). Every entry that counts
// adds to its accounts' cash, its people's dues, loans and pay accounts
// (shared/money/kinds.js ledgerPairs). Closed years come from what was
// carried forward for them, so they aren't read row by row
// (server/store/db.js totals).

import { cashEffect, ledgerPairs } from '../../shared/money/kinds.js';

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
