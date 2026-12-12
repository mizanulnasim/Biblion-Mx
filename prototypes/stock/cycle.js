// A counting cycle: the counts of many places set against the record and against one another, so that a person
// sees one proposed move where two shelves each showed a difference. Each place is reconciled by reconcile.js
// (which allows for sales and moves made during its count); this file only pairs and sorts what those leave.
// Nothing here changes the record: every item it gives is approved and applied with reconcile.js approve and apply.
//
//   baseline(counts)             the first full count: the record as counted, with no differences proposed
//   cycle({ counts, ... })       a later count: paired proposals, copies not found yet, what is left with its value
//   writeOff(entry, catalogue)   a copy approved as missing, proposed for writing off: an approval of its own
//   sample(handCount, phoneCount) one shelf counted by hand against the phone's count: the method's own error
//
// A count is { place, shelf, started, ended, sample? }: shelf is what shelfcount.js gave for the place (for a pile
// counted by hand, { books: [{ id }], ask: [] } serves), and sample is that shelf's hand-count sample, if one was
// taken. A cycle may be spread over days and people: each count carries its own times.
//
// What cannot be told, said plainly:
// - Which copy moved where is not known, only that the numbers pair: a copy missing from one shelf and one more
//   of the same edition on another are proposed as one move, in walking order when there are several ways.
// - "Everywhere it could be" is a rule, not knowledge: the copy's own place, the shelves next above and below in
//   the same case (and their boxes), and every display, café, held and damaged place of the same store. A copy
//   carried to another case is found only as an extra there. Copies at an event are not looked for.
// - A swap is proposed from the numbers and the likeness alone; the sales handed in are shown beside it, and
//   whether one of them was really entered on the wrong edition is for the person to say.
// - Two proposals that touch the same edition at the same place cannot both be applied from one cycle: the second
//   is refused as stale, and the cycle is run again.
// - The value is the catalogue's cost for each copy, not what that copy was bought for.

import { UNNAMED, comparePlaces, parsePlace, stockAt } from './places.js';
import { reconcile } from './reconcile.js';

// The places, beside shelves near its own, where a copy off its shelf is looked for before it is called missing.
const ELSEWHERE = ['display', 'cafe', 'held', 'damaged'];

// The counts in walking order, each place once.
const inOrder = (counts) => {
  const places = counts.map((count) => count.place);
  for (const place of places) if (!parsePlace(place)) throw new Error(`Not a place: ${place}`);
  if (new Set(places).size !== places.length) throw new Error('A cycle takes one count for each place: keep the latest.');
  return [...counts].sort((a, b) => comparePlaces(a.place, b.place));
};

const tally = (ids) => ids.reduce((count, id) => count.set(id, (count.get(id) ?? 0) + 1), new Map());

// The first full count is a starting point, not a comparison: until every place has been counted once, a
// difference says more about the old record than about the stock. So the counts become the record as they stand.
// Gives:
//   records    [{ book, place, copies }] for every book the counts named (an unnamed copy under UNNAMED)
//   open       [{ place, ask }] the counts' open questions; a book not yet named is in no row until it is answered
//   uncounted  the places of `places` (the shop's list) that no count covered: the baseline is not full until
//              this is empty
export const baseline = (counts, places = []) => {
  const ordered = inOrder(counts);
  const records = ordered.flatMap(({ place, shelf }) => [...tally(shelf.books.map((book) => book.id).filter((id) => id !== null))]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([book, copies]) => ({ book, place, copies })));
  return {
    records,
    open: ordered.filter(({ shelf }) => shelf.ask.length).map(({ place, shelf }) => ({ place, ask: shelf.ask })),
    uncounted: places.filter((place) => !counts.some((count) => count.place === place)).sort(comparePlaces),
  };
};

const couldBe = (code, all) => {
  const home = parsePlace(code);
  return all.filter((other) => {
    const place = parsePlace(other);
    if (place.site !== home.site) return false;
    if (place.kind !== 'shelf') return ELSEWHERE.includes(place.kind);
    return home.kind === 'shelf' && place.room === home.room && place.case === home.case && Math.abs(place.shelf - home.shelf) <= 1;
  });
};

// What copies cost and whose they are. An edition the catalogue does not have has no value to give.
const worth = (catalogue, book, copies) => {
  const edition = catalogue.get(book);
  if (!edition) return { value: null, owner: null };
  return { value: edition.cost * copies, owner: edition.owner, ...(edition.owner === 'consignment' && { publisher: edition.publisher }) };
};

const checked = (catalogue) => {
  for (const [id, { title, cost, owner, publisher }] of catalogue) {
    if (typeof title !== 'string' || !title.trim()) throw new Error(`${id}: the catalogue needs its title.`);
    if (!Number.isSafeInteger(cost) || cost < 0) throw new Error(`${id}: the cost is whole Taka.`);
    if (owner !== 'own' && !(owner === 'consignment' && typeof publisher === 'string' && publisher.trim())) {
      throw new Error(`${id}: a copy is the shop's own, or on consignment from a named publisher.`);
    }
  }
  return catalogue;
};

// counts: this cycle's counts. records: the stock record as it is now. events: the log, as reconcile.js takes it.
// places: every place the shop has (the record's and the counts' places are added). catalogue: a Map from edition
// id to { title, cost (whole Taka for one copy), owner: 'own' | 'consignment', publisher (the consignor's name) }.
// lookalikes: the look-alike groups (lookalike.js groups). sales: the sales since the last cycle,
// [{ type: 'sale', book, place, copies, at }], shown beside a swap. merges: [{ keep, drop }], two catalogue
// entries someone has found to be one book.
// Gives:
//   proposals    paired before anyone sees them, each approved with reconcile.js approve:
//                wrong-place  a move: `copies` missing at `from` and found at `place`. `unconfirmed: true` when the
//                             record's place for them has not been counted in this cycle (`from` is then chosen
//                             as in reconcile.js when there are several `candidates`)
//                swap         `book` is missing at `place` and `extra.book`, its look-alike or an edition of the
//                             same title (`why`), is extra at `extra.place`: a sale was probably entered on the
//                             wrong edition. `sales` are the sales recorded on the extra edition
//                merge        every copy recorded under `book` is to be recorded under `into`
//   intake       [{ kind: 'unnamed', place, copies, ... }] copies counted that are in no catalogue entry: on
//                approval kept in the record under UNNAMED at their place, to be taken in; never sellable
//   notFoundYet  [{ book, place, copies, was, still }] copies the count did not find, while `still` lists places
//                they could be that this cycle has not counted. Not proposed, and not called missing
//   left         what remains, each { kind: 'missing' | 'extra', book, place, copies, was, value (at cost, whole
//                Taka), owner ('own' | 'consignment'), publisher (the consignor) } and doubt: true as in
//                reconcile.js. Approving a missing copy corrects the record; writing it off is writeOff
//   unsettled    [{ place, ask }] the counts' open questions
//   samples      [{ place, ...sample }] the hand-count samples taken in this cycle
export const cycle = ({ counts, records, events = [], places = [], catalogue, lookalikes = [], sales = [], merges = [] }) => {
  checked(catalogue);
  const ordered = inOrder(counts);
  const counted = ordered.map((count) => count.place);
  const stock = stockAt(records);
  const all = [...new Set([...places, ...stock.byPlace.keys(), ...counted])].sort(comparePlaces);

  const missing = [];
  const surplus = [];
  for (const count of ordered) {
    // A book named at the count that the catalogue does not have is an unnamed copy, whatever it was called.
    const books = count.shelf.books.map((book) => (book.id === null || catalogue.has(book.id) ? book : { ...book, id: UNNAMED }));
    for (const { kind, book, place, copies, was, doubt } of reconcile({ ...count, shelf: { ...count.shelf, books }, records, events }).changes) {
      const over = surplus.find((found) => found.book === book && found.place === place);
      if (kind === 'missing') missing.push({ book, place, copies, was, ...(doubt && { doubt }) });
      else if (over) over.copies += copies;
      else surplus.push({ book, place, copies, was });
    }
  }
  const take = (lost, found) => {
    const copies = Math.min(lost.copies, found.copies);
    lost.copies -= copies;
    found.copies -= copies;
    return copies;
  };
  const named = (list) => list.filter((item) => item.book !== UNNAMED);
  const proposals = [];

  // Missing here, extra there, the same edition: one move.
  for (const lost of named(missing)) {
    for (const found of surplus.filter((item) => item.book === lost.book)) {
      const copies = take(lost, found);
      if (copies) {
        proposals.push({ kind: 'wrong-place', book: lost.book, place: found.place, copies, was: found.was, from: lost.place, candidates: [{ place: lost.place, copies: lost.was }] });
      }
    }
  }
  // Extra here, and the record has the edition at a place not yet counted: a move from there, to be confirmed
  // when that place is counted.
  for (const found of named(surplus).filter((item) => item.copies)) {
    const candidates = [...(stock.byBook.get(found.book) ?? [])].filter(([place]) => !counted.includes(place))
      .map(([place, copies]) => ({ place, copies })).sort((a, b) => comparePlaces(a.place, b.place));
    const copies = Math.min(found.copies, Math.max(0, ...candidates.map((candidate) => candidate.copies)));
    if (copies) {
      found.copies -= copies;
      proposals.push({ kind: 'wrong-place', book: found.book, place: found.place, copies, was: found.was, from: candidates.length === 1 ? candidates[0].place : null, candidates, unconfirmed: true });
    }
  }

  const notFoundYet = [];
  const searched = [];
  for (const lost of missing.filter((item) => item.copies)) {
    const still = couldBe(lost.place, all).filter((place) => !counted.includes(place));
    if (still.length) notFoundYet.push({ book: lost.book, place: lost.place, copies: lost.copies, was: lost.was, still });
    else searched.push(lost);
  }

  // Missing edition A, extra edition B, and the two are look-alikes or one title: the customer most likely took
  // A and the sale was entered on B. Only for copies already looked for everywhere, and the same shelf first.
  const title = (book) => catalogue.get(book)?.title.trim().toLowerCase();
  const likeness = (a, b) => {
    if (lookalikes.some((group) => group.includes(a) && group.includes(b))) return 'look-alike';
    return title(a) !== undefined && title(a) === title(b) ? 'same-title' : null;
  };
  for (const lost of named(searched)) {
    const others = surplus.filter((item) => item.book !== lost.book && likeness(lost.book, item.book))
      .sort((a, b) => (b.place === lost.place) - (a.place === lost.place));
    for (const found of others) {
      const copies = take(lost, found);
      if (copies) {
        proposals.push({
          kind: 'swap', book: lost.book, place: lost.place, copies, was: lost.was,
          extra: { book: found.book, place: found.place, was: found.was },
          why: likeness(lost.book, found.book),
          sales: sales.filter((sale) => sale.book === found.book),
        });
      }
    }
  }

  for (const { keep, drop } of merges) {
    if (!keep || !drop || keep === drop) throw new Error('A merge needs the entry kept and the entry dropped.');
    const copies = [...(stock.byBook.get(drop)?.values() ?? [])].reduce((sum, there) => sum + there, 0);
    proposals.push({ kind: 'merge', book: drop, into: keep, copies, was: copies });
  }

  const remaining = (list, kind) => list.filter((item) => item.copies).map((item) => ({ kind, ...item, ...worth(catalogue, item.book, item.copies) }));
  return {
    proposals,
    intake: surplus.filter((item) => item.book === UNNAMED && item.copies).map((item) => ({ kind: 'unnamed', ...item })),
    notFoundYet,
    left: [...remaining(searched, 'missing'), ...remaining(named(surplus), 'extra')],
    unsettled: ordered.filter(({ shelf }) => shelf.ask.length).map(({ place, shelf }) => ({ place, ask: shelf.ask })),
    samples: ordered.filter((count) => count.sample).map(({ place, sample: taken }) => ({ place, ...taken })),
  };
};

// A copy approved as missing (the log entry reconcile.js approve gave) -> the proposal to write it off, with its
// value at cost and whose copy it was. It is approved in its turn, with its own name and reason, and that entry
// goes to the accounts: a consignment copy changes the publisher's statement, the shop's own copy is a loss.
export const writeOff = (entry, catalogue) => {
  if (entry.type !== 'count' || entry.kind !== 'missing') throw new Error('Only a copy approved as missing can be written off.');
  const { book, place, copies } = entry;
  const cost = worth(checked(catalogue), book, copies);
  if (cost.value === null) throw new Error(`${book} has no cost in the catalogue.`);
  return { kind: 'write-off', book, place, copies, ...cost };
};

// One shelf counted by hand and by phone -> how far the phone's count was out. handCount: the books the person
// counted, one id for each copy, in any order. phoneCount: the shelf shelfcount.js gave, as it stood before the
// hand count (answer its questions first to measure the method with its questions, or not, to measure it bare).
// Gives { books (by hand), missed, doubled, misnamed, unnamed, rate }:
//   missed    copies the hand count has and the phone does not
//   doubled   copies the phone has and the hand count does not
//   misnamed  a copy short under one edition and one over under another, taken as one book given the wrong name
//   unnamed   books the phone saw and did not name, up to the number the hand count is short by: these were
//             asked about, so they are not errors (any beyond that are counted as doubled)
//   rate      missed, doubled and misnamed together for each book counted by hand (null for an empty shelf)
// The hand count gives numbers for each edition and no positions, so a book missed and another counted twice
// look the same as one book misnamed; the three figures are the fewest errors that explain the difference.
export const sample = (handCount, phoneCount) => {
  const [hand, phone] = [tally(handCount), tally(phoneCount.books.map((book) => book.id))];
  const notNamed = phone.get(null) ?? 0;
  phone.delete(null);
  let [short, over] = [0, 0];
  for (const id of new Set([...hand.keys(), ...phone.keys()])) {
    const lacking = (hand.get(id) ?? 0) - (phone.get(id) ?? 0);
    if (lacking > 0) short += lacking; else over -= lacking;
  }
  const unnamed = Math.min(short, notNamed);
  short -= unnamed;
  over += notNamed - unnamed;
  const misnamed = Math.min(short, over);
  const [missed, doubled] = [short - misnamed, over - misnamed];
  const books = handCount.length;
  return { books, missed, doubled, misnamed, unnamed, rate: books ? Math.round(((missed + doubled + misnamed) / books) * 1000) / 1000 : null };
};
