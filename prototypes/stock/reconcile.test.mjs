// node --test reconcile.test.mjs : a counted shelf against the record, the proposed changes and their approval.
import test from 'node:test'; import assert from 'node:assert/strict';
import { stockAt } from './places.js';
import { mergeShelf } from './shelfcount.js';
import { apply, approve, reconcile } from './reconcile.js';

const PLACE = 'A-3-2';
const STARTED = '2026-12-11T10:00:00Z';
const ENDED = '2026-12-11T10:05:00Z';
// A shelf counted twice with nothing left to ask: the titles given, 30 mm each.
const counted = (...ids) => {
  const sightings = ids.map((id, i) => ({ id, sure: 0.9, x0: i * 30, x1: i * 30 + 30 }));
  return mergeShelf({ length: 600, passes: [{ sightings, from: 0, to: 600 }, { sightings, from: 0, to: 600 }] });
};
const frozen = (rows) => Object.freeze(rows.map((row) => Object.freeze(row)));
const RECORDS = frozen([
  { book: 'kite-season', place: PLACE, copies: 2 },
  { book: 'salt-road', place: PLACE, copies: 1 },
  { book: 'paper-boats', place: 'B-1-4', copies: 1 },
]);
const run = (shelf, records = RECORDS, events = []) => reconcile({ place: PLACE, shelf, records, events, started: STARTED, ended: ENDED });
const at = (records, book, place) => stockAt(records).byBook.get(book)?.get(place) ?? 0;

test('a shelf counted as recorded has nothing to propose', () => {
  const result = run(counted('kite-season', 'salt-road', 'kite-season'));
  assert.deepEqual(result.agreed, [{ book: 'kite-season', copies: 2 }, { book: 'salt-road', copies: 1 }]);
  assert.deepEqual([result.allowed, result.changes, result.unsettled], [[], [], []]);
});

test('a book the record has and the count has not is proposed as missing', () => {
  const result = run(counted('kite-season', 'salt-road'));
  assert.deepEqual(result.changes, [{ kind: 'missing', book: 'kite-season', place: PLACE, copies: 1, was: 2 }]);
});

test('a book counted that the record has nowhere is proposed as extra', () => {
  const result = run(counted('kite-season', 'kite-season', 'salt-road', 'moth-lamp'));
  assert.deepEqual(result.changes, [{ kind: 'extra', book: 'moth-lamp', place: PLACE, copies: 1, was: 0 }]);
});

test('a book on the wrong shelf is proposed as a move from the shelf the record gives', () => {
  const result = run(counted('kite-season', 'kite-season', 'salt-road', 'paper-boats'));
  assert.deepEqual(result.changes, [{
    kind: 'wrong-place', book: 'paper-boats', place: PLACE, copies: 1, was: 0, from: 'B-1-4', candidates: [{ place: 'B-1-4', copies: 1 }],
  }]);
  const entry = approve(result.changes[0], 'Pola', 'shelved on the wrong shelf', '2026-12-11T10:30:00Z');
  assert.deepEqual(entry, {
    type: 'count', kind: 'wrong-place', book: 'paper-boats', place: PLACE, copies: 1, was: 0, from: 'B-1-4',
    who: 'Pola', reason: 'shelved on the wrong shelf', at: '2026-12-11T10:30:00Z',
  });
  const records = apply(RECORDS, entry);
  assert.deepEqual([at(records, 'paper-boats', PLACE), at(records, 'paper-boats', 'B-1-4')], [1, 0]);
});

test('more copies found than the other shelf has: the rest are extra', () => {
  const result = run(counted('kite-season', 'kite-season', 'salt-road', 'paper-boats', 'paper-boats', 'paper-boats'));
  assert.deepEqual(result.changes.map(({ kind, copies }) => [kind, copies]), [['wrong-place', 1], ['extra', 2]]);
});

test('when the record puts the book in several other places the person says which it came from', () => {
  const records = frozen([...RECORDS, { book: 'paper-boats', place: 'DISPLAY-1', copies: 1 }]);
  const [proposed] = run(counted('kite-season', 'kite-season', 'salt-road', 'paper-boats'), records).changes;
  assert.deepEqual([proposed.from, proposed.candidates], [null, [{ place: 'B-1-4', copies: 1 }, { place: 'DISPLAY-1', copies: 1 }]]);
  assert.throws(() => approve(proposed, 'Pola', 'found here'), /which place the copies came from/);
  assert.throws(() => approve({ ...proposed, from: 'C-1-1' }, 'Pola', 'found here'), /which place the copies came from/);
  const after = apply(records, approve({ ...proposed, from: 'DISPLAY-1' }, 'Pola', 'taken off the display'));
  assert.deepEqual([at(after, 'paper-boats', PLACE), at(after, 'paper-boats', 'DISPLAY-1'), at(after, 'paper-boats', 'B-1-4')], [1, 0, 1]);
});

test('a book sold during the count agrees whether the count saw it or not', () => {
  const sold = frozen([{ book: 'kite-season', place: PLACE, copies: 1 }, ...RECORDS.slice(1)]);
  const events = [{ type: 'sale', book: 'kite-season', place: PLACE, copies: 1, at: '2026-12-11T10:02:00Z' }];
  for (const shelf of [counted('kite-season', 'kite-season', 'salt-road'), counted('kite-season', 'salt-road')]) {
    const result = run(shelf, sold, events);
    assert.deepEqual(result.changes, []);
    assert.deepEqual(result.allowed, [{ book: 'kite-season', counted: shelf.books.length - 1, low: 1, high: 2 }]);
  }
  assert.deepEqual(run(counted('salt-road'), sold, events).changes, [{ kind: 'missing', book: 'kite-season', place: PLACE, copies: 1, was: 1 }]);
});

test('a book sold after the count ended was rightly counted; one sold before it began was rightly not', () => {
  const sold = frozen([{ book: 'kite-season', place: PLACE, copies: 1 }, ...RECORDS.slice(1)]);
  const sale = (time) => [{ type: 'sale', book: 'kite-season', place: PLACE, copies: 1, at: time }];
  const after = run(counted('kite-season', 'kite-season', 'salt-road'), sold, sale('2026-12-11T10:20:00Z'));
  assert.deepEqual([after.changes, after.allowed], [[], []]);
  assert.deepEqual(after.agreed[0], { book: 'kite-season', copies: 2 });
  const before = run(counted('kite-season', 'kite-season', 'salt-road'), sold, sale('2026-12-11T09:50:00Z'));
  assert.deepEqual(before.changes, [{ kind: 'extra', book: 'kite-season', place: PLACE, copies: 1, was: 1 }]);
});

test('the last copy sold after a count that missed it is not proposed as missing', () => {
  const sold = frozen(RECORDS.slice(0, 1).concat(RECORDS.slice(2)));
  const events = [{ type: 'sale', book: 'salt-road', place: PLACE, copies: 1, at: '2026-12-11T10:20:00Z' }];
  assert.deepEqual(run(counted('kite-season', 'kite-season'), sold, events).changes, []);
});

test('a book carried to or from the shelf during the count is allowed for, with times as numbers too', () => {
  const moved = frozen([...RECORDS.slice(0, 2), { book: 'paper-boats', place: PLACE, copies: 1 }]);
  const events = [{ type: 'move', book: 'paper-boats', from: 'B-1-4', to: PLACE, copies: 1, who: 'Tin', at: Date.parse('2026-12-11T10:03:00Z'), reason: '' }];
  for (const shelf of [counted('kite-season', 'kite-season', 'salt-road'), counted('kite-season', 'kite-season', 'salt-road', 'paper-boats')]) {
    const result = reconcile({ place: PLACE, shelf, records: moved, events, started: Date.parse(STARTED), ended: Date.parse(ENDED) });
    assert.deepEqual([result.changes, result.allowed.map((a) => a.book)], [[], ['paper-boats']]);
  }
  const elsewhere = reconcile({ place: 'B-1-4', shelf: counted('paper-boats'), records: moved, events, started: STARTED, ended: ENDED });
  assert.deepEqual([elsewhere.changes, elsewhere.allowed], [[], [{ book: 'paper-boats', counted: 1, low: 0, high: 1 }]]);
});

test('nothing in the record changes until a change is approved and applied', () => {
  const result = run(counted('kite-season', 'salt-road'));
  assert.deepEqual(RECORDS, [
    { book: 'kite-season', place: PLACE, copies: 2 }, { book: 'salt-road', place: PLACE, copies: 1 }, { book: 'paper-boats', place: 'B-1-4', copies: 1 },
  ]);
  const entry = approve(result.changes[0], ' Pola ', ' not on the shelf, not in the back room ');
  assert.deepEqual([entry.type, entry.kind, entry.who, entry.reason, 'from' in entry], ['count', 'missing', 'Pola', 'not on the shelf, not in the back room', false]);
  assert.ok(!Number.isNaN(Date.parse(entry.at)));
  const after = apply(RECORDS, entry);
  assert.deepEqual([at(after, 'kite-season', PLACE), at(RECORDS, 'kite-season', PLACE)], [1, 2]);
  assert.deepEqual(run(counted('kite-season', 'salt-road'), after, [entry]).changes, []);
});

test('an approval without a person or a reason is refused', () => {
  const [proposed] = run(counted('kite-season', 'salt-road')).changes;
  for (const [who, reason] of [['', 'lost'], ['Pola', ''], ['Pola', '   '], [undefined, 'lost'], ['Pola', undefined]]) {
    assert.throws(() => approve(proposed, who, reason), /who approves and the reason/);
  }
});

test('an approval made on a record that has since changed is refused', () => {
  const [proposed] = run(counted('kite-season', 'salt-road')).changes;
  const entry = approve(proposed, 'Pola', 'lost');
  const once = apply(RECORDS, entry);
  assert.throws(() => apply(once, entry), /has changed since this was proposed/);
});

test('an extra copy is added on approval', () => {
  const [proposed] = run(counted('kite-season', 'kite-season', 'salt-road', 'moth-lamp')).changes;
  assert.equal(at(apply(RECORDS, approve(proposed, 'Tin', 'never entered at intake')), 'moth-lamp', PLACE), 1);
});

test('while the shelf has open questions a missing book is marked as doubtful', () => {
  const sightings = [{ id: 'kite-season', sure: 0.9, x0: 0, x1: 30 }, { id: null, sure: 0, x0: 30, x1: 34 }, { id: 'salt-road', sure: 0.9, x0: 34, x1: 64 }];
  const shelf = mergeShelf({ length: 64, passes: [{ sightings }, { sightings }] });
  const result = run(shelf);
  assert.deepEqual(result.changes, [{ kind: 'missing', book: 'kite-season', place: PLACE, copies: 1, was: 2, doubt: true }]);
  assert.deepEqual(result.unsettled.map((question) => question.kind), ['unrecognised']);
});

test('a count without its place or times, or a log entry of an unknown kind, is refused', () => {
  const shelf = counted('kite-season');
  assert.throws(() => reconcile({ place: 'shed', shelf, records: RECORDS, started: STARTED, ended: ENDED }), /Not a place/);
  assert.throws(() => reconcile({ place: PLACE, shelf, records: RECORDS, started: ENDED, ended: STARTED }), /started and ended/);
  assert.throws(() => reconcile({ place: PLACE, shelf, records: RECORDS, started: STARTED }), /started and ended/);
  assert.throws(() => run(shelf, RECORDS, [{ type: 'gift', book: 'kite-season', place: PLACE, copies: 1, at: ENDED }]), /Not a known log entry/);
});
