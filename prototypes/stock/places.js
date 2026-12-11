// Where copies are kept. A place is one shelf of one case in one room ("A-3-2": room A, case 3, shelf 2), or one
// of the numbered places for copies that are not on the shop floor ("DAMAGED-1"). The stock record is a list of
// rows { book, place, copies }; nothing here keeps state, every change returns a new list.

// pick: 0 = picked first for an order, 1 = picked only when the shop floor has none, null = never picked.
export const KINDS = {
  shelf: { words: 'Shelf', pick: 0 },
  display: { words: 'Display', pick: 1 },
  damaged: { words: 'Damaged', pick: null },
  held: { words: 'Held for an order', pick: null },
  event: { words: 'At an event', pick: null },
  cafe: { words: 'Café', pick: null },
};
const SHELF = /^([A-Z]{1,2})-([1-9]\d?)-([1-9]\d?)$/;
const OTHER = /^(DISPLAY|DAMAGED|HELD|EVENT|CAFE)-([1-9]\d?)$/;
// What a printed label's code starts with, so a phone can tell a place from a book's barcode (digits only).
const SCAN = 'PLACE:';

export const parsePlace = (code) => {
  const shelf = SHELF.exec(code);
  if (shelf) return { code, kind: 'shelf', room: shelf[1], case: Number(shelf[2]), shelf: Number(shelf[3]) };
  const other = OTHER.exec(code);
  return other ? { code, kind: other[1].toLowerCase(), number: Number(other[2]) } : null;
};

const known = (code) => {
  const place = parsePlace(code);
  if (!place) throw new Error(`Not a place: ${code}`);
  return place;
};

// { room, case, shelf } or { kind, number } -> the code. Rooms are one or two capital letters; numbers are 1 to 99.
export const placeCode = (place) => {
  const code = place.kind && place.kind !== 'shelf'
    ? `${place.kind.toUpperCase()}-${place.number}`
    : `${place.room}-${place.case}-${place.shelf}`;
  return known(code).code;
};

// What is printed on the label: the code large, the words under it, and `scan` as the phone-readable code.
export const label = (code) => {
  const place = known(code);
  const words = place.kind === 'shelf'
    ? `Room ${place.room}, case ${place.case}, shelf ${place.shelf}`
    : `${KINDS[place.kind].words} ${place.number}`;
  return { code, words, scan: SCAN + code };
};

// What the phone read from a label -> the place code, or null when it is not a place label.
export const readLabel = (scan) => {
  const code = typeof scan === 'string' && scan.startsWith(SCAN) ? scan.slice(SCAN.length) : null;
  return code && parsePlace(code) ? code : null;
};

const two = (n) => String(n).padStart(2, '0');
const walkKey = (code) => {
  const place = known(code);
  return place.kind === 'shelf'
    ? `0 ${place.room.padStart(2)} ${two(place.case)} ${two(place.shelf)}`
    : `1 ${Object.keys(KINDS).indexOf(place.kind)} ${two(place.number)}`;
};
// Walking order: shelves by room, case and shelf as numbers (A-2-1 before A-10-1), then the other places.
export const comparePlaces = (a, b) => {
  const [x, y] = [walkKey(a), walkKey(b)];
  return x < y ? -1 : x > y ? 1 : 0;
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
