// node --test places.test.mjs : place names and labels, the record by place and by book, and moves.
import test from 'node:test'; import assert from 'node:assert/strict';
import { KINDS, change, comparePlaces, label, move, parsePlace, placeCode, readLabel, stockAt } from './places.js';

const RECORDS = Object.freeze([
  { book: 'kite-season', place: 'A-3-2', copies: 2 },
  { book: 'salt-road', place: 'A-3-2', copies: 1 },
  { book: 'kite-season', place: 'DISPLAY-1', copies: 1 },
]);

test('a shelf is named by room, case and shelf', () => {
  assert.equal(placeCode({ room: 'A', case: 3, shelf: 2 }), 'A-3-2');
  assert.deepEqual(parsePlace('A-3-2'), { code: 'A-3-2', kind: 'shelf', site: null, room: 'A', case: 3, shelf: 2, box: null });
  assert.deepEqual(label('A-3-2'), { code: 'A-3-2', words: 'Room A, case 3, shelf 2', scan: 'PLACE:A-3-2' });
});

test('every kind of place that is not a shelf has a name and a label', () => {
  for (const kind of Object.keys(KINDS).filter((k) => k !== 'shelf')) {
    const code = placeCode({ kind, number: 1 });
    assert.equal(parsePlace(code).kind, kind);
    assert.equal(label(code).words, `${KINDS[kind].words} 1`);
  }
  assert.equal(placeCode({ kind: 'cafe', number: 2 }), 'CAFE-2');
  assert.equal(label('HELD-1').words, 'Held for an order 1');
});

test('names that are not places are refused', () => {
  for (const bad of ['a-3-2', 'A-0-2', 'A-03-2', 'A-3', 'SHOP-1', 'DISPLAY-0', '', null, undefined, 7]) {
    assert.equal(parsePlace(bad), null, String(bad));
  }
  assert.throws(() => placeCode({ room: 'a', case: 3, shelf: 2 }), /Not a place/);
  assert.throws(() => placeCode({ kind: 'attic', number: 1 }), /Not a place/);
  assert.throws(() => label('A-3'), /Not a place/);
});

test('a label read by the phone gives its place, and a book barcode does not', () => {
  assert.equal(readLabel(label('B-12-4').scan), 'B-12-4');
  assert.equal(readLabel(label('DAMAGED-1').scan), 'DAMAGED-1');
  assert.equal(readLabel('0000000000017'), null);
  assert.equal(readLabel('PLACE:nowhere'), null);
  assert.equal(readLabel(undefined), null);
});

test('walking order goes by room, case and shelf as numbers, then the other places', () => {
  const places = ['DAMAGED-1', 'B-1-1', 'A-10-1', 'AA-1-1', 'A-2-10', 'DISPLAY-2', 'A-2-9', 'CAFE-1'];
  assert.deepEqual(places.sort(comparePlaces), ['A-2-9', 'A-2-10', 'A-10-1', 'B-1-1', 'AA-1-1', 'DISPLAY-2', 'DAMAGED-1', 'CAFE-1']);
});

test('the record is read by place and by book', () => {
  const stock = stockAt([...RECORDS, { book: 'salt-road', place: 'A-3-2', copies: 2 }]);
  assert.deepEqual([...stock.byPlace.get('A-3-2')], [['kite-season', 2], ['salt-road', 3]]);
  assert.deepEqual([...stock.byBook.get('kite-season')], [['A-3-2', 2], ['DISPLAY-1', 1]]);
  assert.equal(stock.byPlace.get('B-1-1'), undefined);
});

test('a bad stock row is refused', () => {
  assert.throws(() => stockAt([{ book: 'kite-season', place: 'somewhere', copies: 1 }]), /Not a place/);
  assert.throws(() => stockAt([{ book: '', place: 'A-1-1', copies: 1 }]), /needs a book/);
  for (const copies of [0, -1, 1.5, '2']) {
    assert.throws(() => stockAt([{ book: 'kite-season', place: 'A-1-1', copies }]), /Not a number of copies/);
  }
});

test('copies are added to and taken from a place, never below none', () => {
  assert.deepEqual(change(RECORDS, 'salt-road', 'A-3-2', -1), [RECORDS[0], RECORDS[2]]);
  assert.deepEqual(change(RECORDS, 'salt-road', 'B-1-1', 2).at(-1), { book: 'salt-road', place: 'B-1-1', copies: 2 });
  assert.throws(() => change(RECORDS, 'salt-road', 'A-3-2', -2), /The record has 1 of salt-road at A-3-2/);
  assert.throws(() => change(RECORDS, 'salt-road', 'nowhere', 1), /Not a place/);
});

test('a move takes copies from one place to another and writes who, when and why', () => {
  const { records, entry } = move(RECORDS, {
    book: 'kite-season', from: 'A-3-2', to: 'DAMAGED-1', copies: 1, who: 'Pola', at: '2026-12-11T10:00:00Z', reason: 'torn cover',
  });
  const stock = stockAt(records).byBook.get('kite-season');
  assert.deepEqual([stock.get('A-3-2'), stock.get('DAMAGED-1'), stock.get('DISPLAY-1')], [1, 1, 1]);
  assert.deepEqual(entry, {
    type: 'move', book: 'kite-season', from: 'A-3-2', to: 'DAMAGED-1', copies: 1, who: 'Pola', at: '2026-12-11T10:00:00Z', reason: 'torn cover',
  });
  assert.equal(RECORDS.length, 3);
});

test('a move that cannot be made is refused', () => {
  const base = { book: 'salt-road', from: 'A-3-2', to: 'B-1-1', copies: 1, who: 'Pola', at: 1 };
  assert.throws(() => move(RECORDS, { ...base, copies: 2 }), /The record has 1/);
  assert.throws(() => move(RECORDS, { ...base, to: 'A-3-2' }), /two different places/);
  assert.throws(() => move(RECORDS, { ...base, to: 'shed' }), /Not a place/);
  assert.throws(() => move(RECORDS, { ...base, copies: 0 }), /Not a number of copies/);
  assert.throws(() => move(RECORDS, { ...base, who: '' }), /who made it and when/);
});

test('place codes have no upper limit: long rooms, large numbers, boxes on a shelf, other stores', () => {
  assert.deepEqual(parsePlace('AB-120-7'), { code: 'AB-120-7', kind: 'shelf', site: null, room: 'AB', case: 120, shelf: 7, box: null });
  assert.deepEqual(parsePlace('W2.A-3-2-14'), { code: 'W2.A-3-2-14', kind: 'shelf', site: 'W2', room: 'A', case: 3, shelf: 2, box: 14 });
  assert.equal(parsePlace('W2.DAMAGED-250').number, 250);
  assert.equal(placeCode({ site: 'W2', room: 'AAC', case: 1000, shelf: 12, box: 3 }), 'W2.AAC-1000-12-3');
  assert.equal(label('W2.A-3-2-14').words, 'Store W2: Room A, case 3, shelf 2, box 14');
  for (const bad of ['A-0-1', 'A-3', 'a-3-2', '2.A-3-2', 'W2.-3-2', 'A-3-2-0', 'A-3-2-1-1']) assert.equal(parsePlace(bad), null, bad);
});

test('walking order stays right at any size', () => {
  const places = ['W2.A-1-1', 'AA-1-1', 'Z-1-1', 'A-100-1', 'A-99-2', 'A-99-1-2', 'A-99-1', 'DISPLAY-1', 'B-1-1'];
  assert.deepEqual([...places].sort(comparePlaces), ['A-99-1', 'A-99-1-2', 'A-99-2', 'A-100-1', 'B-1-1', 'Z-1-1', 'AA-1-1', 'DISPLAY-1', 'W2.A-1-1']);
});
