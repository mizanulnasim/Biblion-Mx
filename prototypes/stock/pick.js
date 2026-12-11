// Which copy to take from which place for an order. Copies are held for the order where they stand (the record
// is not changed: a held copy is still on its shelf until someone picks it), and the pick list comes back in
// walking order. Shop-floor shelves are used first and display copies only when the shelves have none; copies
// that are damaged, held, at an event or at the café are never picked, and neither is a copy another order holds.
// An unnamed copy (found at a count, in no catalogue entry) cannot be on an order at all until it has been taken in.

import { KINDS, UNNAMED, comparePlaces, parsePlace, stockAt } from './places.js';

// order: the order's id. lines: [{ book, copies }]. records: the stock record. holds: the holds already made,
// [{ order, book, place, copies }].
// Gives:
//   picks  [{ place, book, copies }] in walking order
//   holds  the holds with this order's added
//   unmet  [{ book, wanted, short, out }] for lines that cannot be met in full: what could be found is still
//          held, `short` is how many are lacking, and `out` lists copies that exist but may not be picked,
//          [{ place, copies, why }]
export const pick = ({ order, lines, records, holds = [] }) => {
  if (typeof order !== 'string' || !order) throw new Error('A pick needs the order it is for.');
  if (holds.some((hold) => hold.order === order)) throw new Error(`Order ${order} already holds its copies.`);
  const wanted = new Map();
  for (const { book, copies } of lines) {
    if (!Number.isInteger(copies) || copies < 1) throw new Error(`Not a number of copies: ${copies}`);
    if (book === UNNAMED) throw new Error('An unnamed copy cannot be sold until it has been taken in.');
    wanted.set(book, (wanted.get(book) ?? 0) + copies);
  }
  const stock = stockAt(records);
  const heldAt = (book, place) => holds.filter((h) => h.book === book && h.place === place).reduce((sum, h) => sum + h.copies, 0);
  const rank = (place) => KINDS[parsePlace(place).kind].pick;
  const picks = [];
  const unmet = [];
  for (const [book, copies] of wanted) {
    const places = [...(stock.byBook.get(book) ?? [])];
    const out = places.filter(([place]) => rank(place) === null).map(([place, there]) => ({ place, copies: there, why: KINDS[parsePlace(place).kind].words }));
    let need = copies;
    for (const [place, there] of places.filter(([code]) => rank(code) !== null).sort((a, b) => rank(a[0]) - rank(b[0]) || comparePlaces(a[0], b[0]))) {
      const held = Math.min(there, heldAt(book, place));
      if (held) out.push({ place, copies: held, why: 'Held for another order' });
      const take = Math.min(need, there - held);
      if (take) picks.push({ place, book, copies: take });
      need -= take;
    }
    if (need) unmet.push({ book, wanted: copies, short: need, out: out.sort((a, b) => comparePlaces(a.place, b.place)) });
  }
  picks.sort((a, b) => comparePlaces(a.place, b.place) || (a.book < b.book ? -1 : 1));
  return { picks, holds: [...holds, ...picks.map((line) => ({ order, ...line }))], unmet };
};
