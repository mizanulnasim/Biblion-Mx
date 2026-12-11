// node --test pick.test.mjs : which copies an order takes, from where, in what order, and what it cannot have.
import test from 'node:test'; import assert from 'node:assert/strict';
import { pick } from './pick.js';
import { UNNAMED } from './places.js';

const RECORDS = Object.freeze([
  { book: 'kite-season', place: 'B-1-4', copies: 1 },
  { book: 'kite-season', place: 'A-3-2', copies: 1 },
  { book: 'kite-season', place: 'DISPLAY-1', copies: 1 },
  { book: 'salt-road', place: 'A-10-1', copies: 3 },
  { book: 'paper-boats', place: 'A-2-5', copies: 1 },
  { book: 'night-ferry', place: 'DISPLAY-1', copies: 1 },
  { book: 'tin-roof', place: 'DAMAGED-1', copies: 1 },
  { book: 'tin-roof', place: 'HELD-1', copies: 1 },
  { book: 'tin-roof', place: 'CAFE-1', copies: 1 },
  { book: 'tin-roof', place: 'EVENT-1', copies: 2 },
]);
const order = (lines, holds) => pick({ order: 'order-41', lines, records: RECORDS, holds });

test('a copy on a shop-floor shelf is taken before the display copy', () => {
  const result = order([{ book: 'kite-season', copies: 1 }]);
  assert.deepEqual(result.picks, [{ place: 'A-3-2', book: 'kite-season', copies: 1 }]);
  assert.deepEqual(result.holds, [{ order: 'order-41', place: 'A-3-2', book: 'kite-season', copies: 1 }]);
  assert.deepEqual(result.unmet, []);
});

test('an order needing two copies takes them from two places', () => {
  const result = order([{ book: 'kite-season', copies: 2 }]);
  assert.deepEqual(result.picks, [{ place: 'A-3-2', book: 'kite-season', copies: 1 }, { place: 'B-1-4', book: 'kite-season', copies: 1 }]);
  assert.deepEqual(result.unmet, []);
});

test('the display copy is taken only when the shelves have no more', () => {
  assert.deepEqual(order([{ book: 'kite-season', copies: 3 }]).picks.map((line) => line.place), ['A-3-2', 'B-1-4', 'DISPLAY-1']);
  assert.deepEqual(order([{ book: 'night-ferry', copies: 1 }]).picks, [{ place: 'DISPLAY-1', book: 'night-ferry', copies: 1 }]);
});

test('the pick list is in walking order whatever order the lines came in', () => {
  const result = order([{ book: 'night-ferry', copies: 1 }, { book: 'kite-season', copies: 2 }, { book: 'salt-road', copies: 2 }, { book: 'paper-boats', copies: 1 }]);
  assert.deepEqual(result.picks.map((line) => [line.place, line.book, line.copies]), [
    ['A-2-5', 'paper-boats', 1], ['A-3-2', 'kite-season', 1], ['A-10-1', 'salt-road', 2], ['B-1-4', 'kite-season', 1], ['DISPLAY-1', 'night-ferry', 1],
  ]);
  assert.equal(result.holds.length, 5);
});

test('copies that are damaged, held, at the café or at an event are never picked: the order cannot be met', () => {
  const result = order([{ book: 'tin-roof', copies: 1 }]);
  assert.deepEqual([result.picks, result.holds], [[], []]);
  assert.deepEqual(result.unmet, [{
    book: 'tin-roof', wanted: 1, short: 1,
    out: [
      { place: 'DAMAGED-1', copies: 1, why: 'Damaged' }, { place: 'HELD-1', copies: 1, why: 'Held for an order' },
      { place: 'EVENT-1', copies: 2, why: 'At an event' }, { place: 'CAFE-1', copies: 1, why: 'Café' },
    ],
  }]);
});

test('a book the shop does not have cannot be met, and the rest of the order still is', () => {
  const result = order([{ book: 'moth-lamp', copies: 1 }, { book: 'paper-boats', copies: 1 }]);
  assert.deepEqual(result.picks, [{ place: 'A-2-5', book: 'paper-boats', copies: 1 }]);
  assert.deepEqual(result.unmet, [{ book: 'moth-lamp', wanted: 1, short: 1, out: [] }]);
});

test('a line met only in part holds what there is and says how many are lacking', () => {
  const result = order([{ book: 'salt-road', copies: 5 }]);
  assert.deepEqual(result.picks, [{ place: 'A-10-1', book: 'salt-road', copies: 3 }]);
  assert.deepEqual(result.unmet, [{ book: 'salt-road', wanted: 5, short: 2, out: [] }]);
});

test('a copy another order holds is not taken', () => {
  const held = [{ order: 'order-40', place: 'A-3-2', book: 'kite-season', copies: 1 }, { order: 'order-40', place: 'A-10-1', book: 'salt-road', copies: 3 }];
  const result = order([{ book: 'kite-season', copies: 1 }, { book: 'salt-road', copies: 1 }], held);
  assert.deepEqual(result.picks, [{ place: 'B-1-4', book: 'kite-season', copies: 1 }]);
  assert.deepEqual(result.unmet, [{ book: 'salt-road', wanted: 1, short: 1, out: [{ place: 'A-10-1', copies: 3, why: 'Held for another order' }] }]);
  assert.deepEqual(result.holds, [...held, { order: 'order-41', place: 'B-1-4', book: 'kite-season', copies: 1 }]);
});

test('two orders one after the other cannot both take the last copy', () => {
  const first = order([{ book: 'paper-boats', copies: 1 }]);
  const second = pick({ order: 'order-42', lines: [{ book: 'paper-boats', copies: 1 }], records: RECORDS, holds: first.holds });
  assert.deepEqual([second.picks, second.unmet[0].short], [[], 1]);
});

test('two lines for one book are one need', () => {
  const result = order([{ book: 'salt-road', copies: 1 }, { book: 'salt-road', copies: 1 }]);
  assert.deepEqual(result.picks, [{ place: 'A-10-1', book: 'salt-road', copies: 2 }]);
});

test('the record is not changed by a pick', () => {
  order([{ book: 'kite-season', copies: 3 }]);
  assert.equal(RECORDS.length, 10);
  assert.deepEqual(RECORDS[1], { book: 'kite-season', place: 'A-3-2', copies: 1 });
});

test('a pick without its order, with a bad number of copies, or made twice for one order is refused', () => {
  assert.throws(() => pick({ order: '', lines: [], records: RECORDS }), /needs the order/);
  assert.throws(() => order([{ book: 'kite-season', copies: 0 }]), /Not a number of copies/);
  assert.throws(() => order([{ book: 'kite-season', copies: 1 }], [{ order: 'order-41', place: 'A-3-2', book: 'kite-season', copies: 1 }]), /already holds/);
});

test('an unnamed copy found at a count is never put on an order', () => {
  const records = [...RECORDS, { book: UNNAMED, place: 'A-3-2', copies: 1 }];
  assert.throws(() => pick({ order: 'order-43', lines: [{ book: UNNAMED, copies: 1 }], records }), /cannot be sold until it has been taken in/);
  const result = pick({ order: 'order-43', lines: [{ book: 'kite-season', copies: 1 }], records });
  assert.deepEqual(result.picks, [{ place: 'A-3-2', book: 'kite-season', copies: 1 }]);
});
