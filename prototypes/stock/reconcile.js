// A counted shelf set against the stock record for that place. The result is a list of proposed changes and
// nothing else: the record is untouched until a person approves a change (approve), which yields a log entry,
// and the entry is applied (apply).
//
// Sales and moves made while the count was going on are allowed for by their times. The count saw each book at
// some moment between its start and its end, and which moment is not known. So for each title the record is
// walked back through the log: first to what it said at the count's end, then through the count, noting the
// fewest and the most copies it said were on the shelf at any moment of it. A count anywhere from fewest to most
// agrees with the record; only a count outside that is a difference.
//
// What cannot be told: a copy found here that the record puts on another shelf is proposed as a move from there,
// but whether it really left that shelf is known only when that shelf is counted too. A copy missing here may be
// standing on a shelf not yet counted; this looks at one place at a time.

import { change, comparePlaces, parsePlace, stockAt } from './places.js';

const when = (time) => (typeof time === 'number' ? time : Date.parse(time));

// The copies an entry of the log put on (+) or took off (-) a place. An approved count change corrects the
// record without any book being carried, so it puts on and takes off nothing.
const effect = (event, book, place) => {
  if (event.type === 'count') return 0;
  if (event.type !== 'sale' && event.type !== 'move') throw new Error(`Not a known log entry: ${event.type}`);
  if (event.book !== book) return 0;
  if (event.type === 'sale') return event.place === place ? -event.copies : 0;
  return (event.to === place ? event.copies : 0) - (event.from === place ? event.copies : 0);
};

// shelf: what mergeShelf gave for this place. records: the stock record as it is now. events: the log (sales
// { type: 'sale', book, place, copies, at } and moves as places.js writes them). started, ended: the count's times.
// Gives:
//   agreed   [{ book, copies }]              counted as recorded
//   allowed  [{ book, counted, low, high }]  the record changed during the count and the count fits
//   changes  proposed, each { kind, book, place, copies, was (the record's copies here now) }:
//            missing      the record has `copies` more here than were counted
//            extra        `copies` more were counted here than the record has anywhere
//            wrong-place  `copies` counted here that the record puts elsewhere: `candidates` lists where, `from`
//                         is set when there is only one such place and must be chosen otherwise
//   unsettled  the shelf's open questions. While there are any, a missing book may be one of them: those
//              changes are marked doubt: true.
export const reconcile = ({ place, shelf, records, events = [], started, ended }) => {
  if (!parsePlace(place)) throw new Error(`Not a place: ${place}`);
  const [start, end] = [when(started), when(ended)];
  if (!(start <= end)) throw new Error('A count needs the times it started and ended.');
  const counted = new Map();
  for (const { id } of shelf.books) if (id !== null) counted.set(id, (counted.get(id) ?? 0) + 1);
  const stock = stockAt(records);
  const here = stock.byPlace.get(place) ?? new Map();
  const log = events.map((event) => ({ ...event, at: when(event.at) })).filter((event) => event.at >= start).sort((a, b) => b.at - a.at);
  const doubt = shelf.ask.length > 0;
  const result = { place, started, ended, agreed: [], allowed: [], changes: [], unsettled: shelf.ask };

  for (const book of [...new Set([...counted.keys(), ...here.keys(), ...log.map((event) => event.book)])].sort()) {
    const seen = counted.get(book) ?? 0;
    const was = here.get(book) ?? 0;
    let level = was;
    for (const event of log.filter((e) => e.at > end)) level -= effect(event, book, place);
    let [low, high] = [level, level];
    for (const event of log.filter((e) => e.at <= end)) {
      level -= effect(event, book, place);
      [low, high] = [Math.min(low, level), Math.max(high, level)];
    }
    const propose = (kind, copies, more) => copies > 0 && result.changes.push({ kind, book, place, copies, was, ...more });
    if (seen < low) {
      // A copy sold or carried off after the count was there to be sold: the count missed it, the record is right.
      propose('missing', Math.min(low - seen, was), doubt && { doubt });
    } else if (seen > high) {
      const candidates = [...(stock.byBook.get(book) ?? [])].filter(([code]) => code !== place)
        .map(([code, copies]) => ({ place: code, copies })).sort((a, b) => comparePlaces(a.place, b.place));
      const elsewhere = Math.min(seen - high, Math.max(0, ...candidates.map((c) => c.copies)));
      propose('wrong-place', elsewhere, { from: candidates.length === 1 ? candidates[0].place : null, candidates });
      propose('extra', seen - high - elsewhere);
    } else if (low < high) {
      result.allowed.push({ book, counted: seen, low, high });
    } else if (seen) {
      result.agreed.push({ book, copies: seen });
    }
  }
  return result;
};

// A person approves one proposed change -> the log entry. For a wrong-place change with several candidates the
// change is passed with `from` filled in: approve({ ...change, from: 'A-1-1' }, who, reason).
export const approve = (proposed, who, reason, at = new Date().toISOString()) => {
  if (typeof who !== 'string' || !who.trim() || typeof reason !== 'string' || !reason.trim()) {
    throw new Error('An approval needs who approves and the reason.');
  }
  const { kind, book, place, copies, was, from } = proposed;
  if (kind === 'wrong-place' && !proposed.candidates.some((c) => c.place === from && c.copies >= copies)) {
    throw new Error('Say which place the copies came from.');
  }
  return { type: 'count', kind, book, place, copies, was, ...(kind === 'wrong-place' && { from }), who: who.trim(), reason: reason.trim(), at };
};

// An approval's log entry carried out on the record. Refused when the record at that place is no longer what it
// was when the change was proposed (a sale, a move, or another approval came between).
export const apply = (records, entry) => {
  const { kind, book, place, copies } = entry;
  if ((stockAt(records).byPlace.get(place)?.get(book) ?? 0) !== entry.was) {
    throw new Error('The record has changed since this was proposed; reconcile again.');
  }
  if (kind === 'missing') return change(records, book, place, -copies);
  if (kind === 'extra') return change(records, book, place, copies);
  return change(change(records, book, entry.from, -copies), book, place, copies);
};
