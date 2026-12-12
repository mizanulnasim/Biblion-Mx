// One page of a list, newest first, searched across every entry.

import { matcher } from '../../shared/lib/search.js';
import { PAGE_SIZES } from '../../shared/contract/actions.js';
import { arrange } from '../../shared/lists/order.js';

// keyOf gives the sort key; largest first (newest first), or smallest first
// with `ascending` (A to Z). Ties fall back to row order. reorder: another
// order put on top of that one (rows that tie in it keep this one).
export function page(rows, query, textOf, keyOf = (r) => r.created_at, ascending = false, reorder = (sorted) => sorted) {
  const match = matcher(query.q);
  const found = reorder((match ? rows.filter((r) => match(textOf(r))) : rows.slice())
    .sort((a, b) => {
      const ka = keyOf(a);
      const kb = keyOf(b);
      if (ka === kb) return ascending ? a._row - b._row : b._row - a._row;
      return (ka < kb ? 1 : -1) * (ascending ? -1 : 1);
    }));
  const limit = query.limit || PAGE_SIZES[0];
  const offset = Math.min(query.offset || 0, Math.max(0, found.length - 1));
  const start = offset - (offset % limit);
  return { items: found.slice(start, start + limit), total: found.length, offset: start, limit };
}

// A list with types and a "Sort by" (shared/lists/order.js): one page of
// the type asked for (query.type) in the order asked for (query.sort), with
// `types`, how many of each type the search found, and `all`, how many in
// all. of: a row's facts; order: the list's types; is(row, type): whether a
// row shows under a type (a row may show under more than one). usual: the
// list's own order (keyOf), which asking for it by name leaves as it is.
export function typedPage(rows, query, textOf, { of, order, usual, keyOf, ascending, is = (row, type) => of(row).type === type }) {
  const match = matcher(query.q);
  const found = match ? rows.filter((r) => match(textOf(r))) : rows;
  const types = order.map((id) => ({ id, count: found.filter((r) => is(r, id)).length })).filter((x) => x.count);
  const result = page(query.type ? found.filter((r) => is(r, query.type)) : found, { ...query, q: '' }, textOf, keyOf, ascending, (sorted) => (query.sort === usual ? sorted : arrange(sorted, query.sort, of, order)));
  return { ...result, types, all: found.length };
}

// The first pages of a whole list (unsearched, unfiltered) of a table whose
// closed years are archived, from its live rows alone: right when the page
// is full and ends after the closed years' last day, since every closed
// year's row is older and comes later. The total adds the closed years'
// count. Null when the page needs them: the caller then reads everything.
export function recentPage(db, table, query, toItem, keyOf, dateOf) {
  const closed = db.closedYears(table);
  if (!closed || !closed.count || query.q) return null;
  const recent = page(db.live(table).map(toItem), query, () => '', keyOf);
  const end = recent.items[recent.items.length - 1];
  if ((query.offset || 0) >= recent.total || recent.items.length < recent.limit || dateOf(end) <= closed.cut) return null;
  return { ...recent, total: recent.total + closed.count };
}
