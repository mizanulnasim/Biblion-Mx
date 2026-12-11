// Where copies are kept. A place is one shelf of one case in one room ("A-3-2": room A, case 3, shelf 2), or one
// of the numbered places for copies that are not on the shop floor ("DAMAGED-1"). The code has no upper limit, so
// it serves any amount of storage: rooms run A to Z, then AA, AB and on; case, shelf and the other numbers are any
// whole number from 1; a shelf may be divided further into numbered boxes ("A-3-2-14"); and a second building or
// store goes in front with a dot ("W2.A-3-2"), the shop itself having none. The stock record is a list of rows
// { book, place, copies }; nothing here keeps state, every change returns a new list.

// pick: 0 = picked first for an order, 1 = picked only when the shop floor has none, null = never picked.
export const KINDS = {
  shelf: { words: 'Shelf', pick: 0 },
  display: { words: 'Display', pick: 1 },
  damaged: { words: 'Damaged', pick: null },
  held: { words: 'Held for an order', pick: null },
  event: { words: 'At an event', pick: null },
  cafe: { words: 'Café', pick: null },
};
// The book a copy is recorded under when it was found on a shelf and is in no catalogue entry: it is kept in the
// record at its place so that it is not lost, waits for intake, and is never sold (pick.js refuses it).
export const UNNAMED = 'UNNAMED';
const SITE = '(?:([A-Z][A-Z0-9]*)\\.)?';
const SHELF = new RegExp(`^${SITE}([A-Z]+)-([1-9]\\d*)-([1-9]\\d*)(?:-([1-9]\\d*))?$`);
const OTHER = new RegExp(`^${SITE}(DISPLAY|DAMAGED|HELD|EVENT|CAFE)-([1-9]\\d*)$`);
// What a printed label's code starts with, so a phone can tell a place from a book's barcode (digits only).
const SCAN = 'PLACE:';

export const parsePlace = (code) => {
  const shelf = SHELF.exec(code);
  if (shelf) return { code, kind: 'shelf', site: shelf[1] ?? null, room: shelf[2], case: Number(shelf[3]), shelf: Number(shelf[4]), box: shelf[5] ? Number(shelf[5]) : null };
  const other = OTHER.exec(code);
  return other ? { code, kind: other[2].toLowerCase(), site: other[1] ?? null, number: Number(other[3]) } : null;
};

const known = (code) => {
  const place = parsePlace(code);
  if (!place) throw new Error(`Not a place: ${code}`);
  return place;
};

// { site?, room, case, shelf, box? } or { site?, kind, number } -> the code.
export const placeCode = (place) => {
  const within = place.kind && place.kind !== 'shelf'
    ? `${place.kind.toUpperCase()}-${place.number}`
    : `${place.room}-${place.case}-${place.shelf}${place.box ? `-${place.box}` : ''}`;
  return known(place.site ? `${place.site}.${within}` : within).code;
};

// What is printed on the label: the code large, the words under it, and `scan` as the phone-readable code.
export const label = (code) => {
  const place = known(code);
  const within = place.kind === 'shelf'
    ? `Room ${place.room}, case ${place.case}, shelf ${place.shelf}${place.box ? `, box ${place.box}` : ''}`
    : `${KINDS[place.kind].words} ${place.number}`;
  const words = place.site ? `Store ${place.site}: ${within}` : within;
  return { code, words, scan: SCAN + code };
};

// What the phone read from a label -> the place code, or null when it is not a place label.
export const readLabel = (scan) => {
  const code = typeof scan === 'string' && scan.startsWith(SCAN) ? scan.slice(SCAN.length) : null;
  return code && parsePlace(code) ? code : null;
};

// Walking order: the shop before other stores; shelves by room (A to Z before AA), case, shelf and box as numbers
// (A-2-1 before A-10-1), then the other places.
const walkKey = (code) => {
  const place = known(code);
  return place.kind === 'shelf'
    ? [place.site ?? '', 0, place.room.length, place.room, place.case, place.shelf, place.box ?? 0]
    : [place.site ?? '', 1, Object.keys(KINDS).indexOf(place.kind), '', place.number, 0, 0];
};
export const comparePlaces = (a, b) => {
  const [x, y] = [walkKey(a), walkKey(b)];
  const at = x.findIndex((part, i) => part !== y[i]);
  return at < 0 ? 0 : x[at] < y[at] ? -1 : 1;
};

// The record seen both ways: byPlace.get(place).get(book) and byBook.get(book).get(place) are numbers of copies.
export const stockAt = (records) => {
  const byPlace = new Map();
  const byBook = new Map();
  const add = (map, key, inner, copies) => {
    if (!map.has(key)) map.set(key, new Map());
    map.get(key).set(inner, (map.get(key).get(inner) ?? 0) + copies);
  };
  for (const { book, place, copies } of records) {
    known(place);
    if (typeof book !== 'string' || !book) throw new Error('A stock row needs a book.');
    if (!Number.isInteger(copies) || copies < 1) throw new Error(`Not a number of copies: ${copies}`);
    add(byPlace, place, book, copies);
    add(byBook, book, place, copies);
  }
  return { byPlace, byBook };
};

// The record with `by` copies more (or fewer, when negative) of a book at a place.
export const change = (records, book, place, by) => {
  known(place);
  const now = stockAt(records).byBook.get(book)?.get(place) ?? 0;
  if (!Number.isInteger(by) || now + by < 0) throw new Error(`The record has ${now} of ${book} at ${place}.`);
  const rest = records.filter((row) => !(row.book === book && row.place === place));
  return now + by ? [...rest, { book, place, copies: now + by }] : rest;
};

// Copies carried from one place to another: the new record and the log entry for it.
export const move = (records, { book, from, to, copies, who, at, reason = '' }) => {
  if (from === to) throw new Error('A move needs two different places.');
  if (!Number.isInteger(copies) || copies < 1) throw new Error(`Not a number of copies: ${copies}`);
  if (!who || !at) throw new Error('A move needs who made it and when.');
  return {
    records: change(change(records, book, from, -copies), book, to, copies),
    entry: { type: 'move', book, from, to, copies, who, at, reason },
  };
};
