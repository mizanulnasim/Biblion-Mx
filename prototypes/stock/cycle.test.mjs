// node --test cycle.test.mjs : many places counted in one cycle: the baseline, copies not found yet, pairing into
// moves, swaps and merges, unnamed copies, what is left with its value, write-offs and the hand-count sample.
import test from 'node:test'; import assert from 'node:assert/strict';
import { UNNAMED, stockAt } from './places.js';
import { pick } from './pick.js';
import { apply, approve, reconcile } from './reconcile.js';
import { baseline, cycle, sample, writeOff } from './cycle.js';

const frozen = (rows) => Object.freeze(rows.map((row) => Object.freeze(row)));
// A place counted with nothing left to ask, one minute for each count, in the order given.
const count = (place, ids, minute = 0) => ({
  place, shelf: { books: ids.map((id) => ({ id })), ask: [] },
  started: `2026-12-11T10:${String(minute).padStart(2, '0')}:00Z`, ended: `2026-12-11T10:${String(minute).padStart(2, '0')}:50Z`,
});
const PLACES = ['A-3-1', 'A-3-2', 'A-3-3', 'A-4-2', 'B-1-4', 'DISPLAY-1', 'CAFE-1', 'HELD-1', 'DAMAGED-1', 'EVENT-1', 'W2.A-3-1', 'W2.DISPLAY-1'];
const NEAR = ['A-3-1', 'A-3-3', 'DISPLAY-1', 'CAFE-1', 'HELD-1', 'DAMAGED-1'];
const CATALOGUE = new Map([
  ['kite-season', { title: 'Kite Season', cost: 210, owner: 'own' }],
  ['kite-season-2nd', { title: 'Kite Season', cost: 240, owner: 'own' }],
  ['salt-road-1', { title: 'The Salt Road, volume 1', cost: 300, owner: 'consignment', publisher: 'Heron Gate' }],
  ['salt-road-2', { title: 'The Salt Road, volume 2', cost: 320, owner: 'consignment', publisher: 'Heron Gate' }],
  ['paper-boats', { title: 'Paper Boats', cost: 150, owner: 'own' }],
  ['paper-boats-dup', { title: 'Paper Boats', cost: 150, owner: 'own' }],
  ['moth-lamp', { title: 'Moth Lamp', cost: 95, owner: 'own' }],
]);
const LOOKALIKES = [['salt-road-1', 'salt-road-2']];
const RECORDS = frozen([
  { book: 'kite-season', place: 'A-3-2', copies: 2 },
  { book: 'salt-road-1', place: 'A-3-2', copies: 1 },
  { book: 'paper-boats', place: 'B-1-4', copies: 1 },
]);
const AS_RECORDED = ['kite-season', 'kite-season', 'salt-road-1'];
const run = (counts, more = {}) => cycle({ counts, records: RECORDS, places: PLACES, catalogue: CATALOGUE, lookalikes: LOOKALIKES, ...more });
const near = (minute = 1) => NEAR.map((place, i) => count(place, [], minute + i));
const at = (records, book, place) => stockAt(records).byBook.get(book)?.get(place) ?? 0;

test('the first full count becomes the record and proposes nothing', () => {
  const open = { kind: 'unrecognised', n: 2, x0: 30, x1: 34, width: 4 };
  const thin = { place: 'A-3-1', shelf: { books: [{ id: 'moth-lamp' }, { id: null }], ask: [open] } };
  const result = baseline([count('B-1-4', ['paper-boats']), count('A-3-2', ['salt-road-1', 'kite-season', UNNAMED, 'kite-season']), thin], ['A-3-1', 'A-3-2', 'A-10-1', 'B-1-4', 'DISPLAY-1']);
  assert.deepEqual(result, {
    records: [
      { book: 'moth-lamp', place: 'A-3-1', copies: 1 },
      { book: UNNAMED, place: 'A-3-2', copies: 1 }, { book: 'kite-season', place: 'A-3-2', copies: 2 }, { book: 'salt-road-1', place: 'A-3-2', copies: 1 },
      { book: 'paper-boats', place: 'B-1-4', copies: 1 },
    ],
    open: [{ place: 'A-3-1', ask: [open] }],
    uncounted: ['A-10-1', 'DISPLAY-1'],
  });
  assert.throws(() => baseline([count('A-3-2', []), count('A-3-2', [])]), /one count for each place/);
  assert.throws(() => baseline([count('shed', [])]), /Not a place/);
});

test('a copy not on its shelf is not found yet until every place it could be has been counted', () => {
  const first = run([count('A-3-2', ['kite-season', 'salt-road-1'])]);
  assert.deepEqual(first.notFoundYet, [{ book: 'kite-season', place: 'A-3-2', copies: 1, was: 2, still: ['A-3-1', 'A-3-3', 'DISPLAY-1', 'DAMAGED-1', 'HELD-1', 'CAFE-1'] }]);
  assert.deepEqual([first.proposals, first.left], [[], []]);
  const most = run([count('A-3-2', ['kite-season', 'salt-road-1']), ...near().slice(0, 5)]);
  assert.deepEqual([most.notFoundYet[0].still, most.left], [['DAMAGED-1'], []]);
});

test('once everywhere has been counted the copy is missing, with its value at cost and whose it is', () => {
  const result = run([count('A-3-2', ['kite-season']), ...near()]);
  assert.deepEqual(result.notFoundYet, []);
  assert.deepEqual(result.left, [
    { kind: 'missing', book: 'kite-season', place: 'A-3-2', copies: 1, was: 2, value: 210, owner: 'own' },
    { kind: 'missing', book: 'salt-road-1', place: 'A-3-2', copies: 1, was: 1, value: 300, owner: 'consignment', publisher: 'Heron Gate' },
  ]);
});

test('other cases, an event and another store are not places a copy is waited for; a display copy waits for the other such places', () => {
  const records = frozen([...RECORDS, { book: 'moth-lamp', place: 'DISPLAY-1', copies: 1 }, { book: 'moth-lamp', place: 'W2.A-3-1', copies: 1 }]);
  const result = run([count('DISPLAY-1', []), count('W2.A-3-1', [])], { records });
  assert.deepEqual(result.notFoundYet.map(({ place, still }) => [place, still]), [['DISPLAY-1', ['DAMAGED-1', 'HELD-1', 'CAFE-1']], ['W2.A-3-1', ['W2.DISPLAY-1']]]);
});

test('missing here and extra there of one edition is one proposed move, whichever shelf was counted first', () => {
  for (const counts of [[count('A-3-2', ['kite-season', 'salt-road-1'], 0), count('B-1-4', ['paper-boats', 'kite-season'], 1)], [count('B-1-4', ['paper-boats', 'kite-season'], 0), count('A-3-2', ['kite-season', 'salt-road-1'], 1)]]) {
    const result = run(counts);
    assert.deepEqual(result.proposals, [{
      kind: 'wrong-place', book: 'kite-season', place: 'B-1-4', copies: 1, was: 0, from: 'A-3-2', candidates: [{ place: 'A-3-2', copies: 2 }],
    }]);
    assert.deepEqual([result.notFoundYet, result.left], [[], []]);
    const after = apply(RECORDS, approve(result.proposals[0], 'Pola', 'shelved in the wrong case'));
    assert.deepEqual([at(after, 'kite-season', 'A-3-2'), at(after, 'kite-season', 'B-1-4')], [1, 1]);
    assert.deepEqual(run(counts, { records: after }).proposals, []);
  }
});

test('an extra copy whose recorded shelf is not yet counted is a move to be confirmed; counted and full, it is extra', () => {
  const found = count('A-3-2', [...AS_RECORDED, 'paper-boats']);
  assert.deepEqual(run([found]).proposals, [{
    kind: 'wrong-place', book: 'paper-boats', place: 'A-3-2', copies: 1, was: 0, from: 'B-1-4', candidates: [{ place: 'B-1-4', copies: 1 }], unconfirmed: true,
  }]);
  const both = run([found, count('B-1-4', ['paper-boats'], 1)]);
  assert.deepEqual(both.proposals, []);
  assert.deepEqual(both.left, [{ kind: 'extra', book: 'paper-boats', place: 'A-3-2', copies: 1, was: 0, value: 150, owner: 'own' }]);
});

test('missing one edition and extra its look-alike is a proposed swap that carries the sales of the extra edition', () => {
  const sales = [
    { type: 'sale', book: 'salt-road-2', place: 'A-3-2', copies: 1, at: '2026-12-09T15:00:00Z' },
    { type: 'sale', book: 'kite-season', place: 'A-3-2', copies: 1, at: '2026-12-09T16:00:00Z' },
  ];
  const counts = [count('A-3-2', ['kite-season', 'kite-season', 'salt-road-2']), ...near()];
  const result = run(counts, { sales });
  assert.deepEqual(result.proposals, [{
    kind: 'swap', book: 'salt-road-1', place: 'A-3-2', copies: 1, was: 1, extra: { book: 'salt-road-2', place: 'A-3-2', was: 0 }, why: 'look-alike', sales: [sales[0]],
  }]);
  assert.deepEqual(result.left, []);
  const entry = approve({ ...result.proposals[0], sale: sales[0] }, 'Owner', 'volume 1 was sold and entered as volume 2', '2026-12-11T11:00:00Z');
  assert.deepEqual(entry, {
    type: 'count', kind: 'swap', book: 'salt-road-1', place: 'A-3-2', copies: 1, was: 1, extra: { book: 'salt-road-2', place: 'A-3-2', was: 0 }, sale: sales[0],
    who: 'Owner', reason: 'volume 1 was sold and entered as volume 2', at: '2026-12-11T11:00:00Z',
  });
  const after = apply(RECORDS, entry);
  assert.deepEqual([at(after, 'salt-road-1', 'A-3-2'), at(after, 'salt-road-2', 'A-3-2')], [0, 1]);
  assert.throws(() => apply(after, entry), /has changed since this was proposed/);
  assert.deepEqual(run(counts, { records: after, events: [entry] }).proposals, []);
});

test('two editions of one title swap too; unlike books do not, and a copy not yet looked for everywhere does not', () => {
  const counts = [count('A-3-2', ['kite-season', 'salt-road-1']), count('B-1-4', ['paper-boats', 'kite-season-2nd'], 1), ...near(2)];
  const [swap] = run(counts).proposals;
  assert.deepEqual([swap.kind, swap.book, swap.extra, swap.why, swap.sales], ['swap', 'kite-season', { book: 'kite-season-2nd', place: 'B-1-4', was: 0 }, 'same-title', []]);
  const unlike = run([count('A-3-2', ['kite-season', 'salt-road-1', 'moth-lamp']), ...near()]);
  assert.deepEqual([unlike.proposals, unlike.left.map((item) => [item.kind, item.book])], [[], [['missing', 'kite-season'], ['extra', 'moth-lamp']]]);
  const early = run(counts.slice(0, 2));
  assert.deepEqual([early.proposals, early.notFoundYet.length, early.left.map((item) => item.kind)], [[], 1, ['extra']]);
});

test('two catalogue entries for one book are carried through as a proposed merge', () => {
  const records = frozen([...RECORDS, { book: 'paper-boats-dup', place: 'B-1-4', copies: 2 }, { book: 'paper-boats-dup', place: 'DISPLAY-1', copies: 1 }]);
  const result = run([], { records, merges: [{ keep: 'paper-boats', drop: 'paper-boats-dup' }] });
  assert.deepEqual(result.proposals, [{ kind: 'merge', book: 'paper-boats-dup', into: 'paper-boats', copies: 3, was: 3 }]);
  const entry = approve(result.proposals[0], 'Owner', 'entered twice at intake');
  const after = apply(records, entry);
  assert.deepEqual([at(after, 'paper-boats', 'B-1-4'), at(after, 'paper-boats', 'DISPLAY-1'), stockAt(after).byBook.has('paper-boats-dup')], [3, 1, false]);
  assert.throws(() => apply(after, entry), /has changed since this was proposed/);
  assert.throws(() => run([], { merges: [{ keep: 'paper-boats', drop: 'paper-boats' }] }), /the entry kept and the entry dropped/);
});

test('a copy in no catalogue entry is an unnamed copy at its place: listed for intake, kept, never sold', () => {
  const counts = [count('A-3-2', [...AS_RECORDED, UNNAMED, 'a-book-nobody-entered'])];
  const result = run(counts);
  assert.deepEqual(result.intake, [{ kind: 'unnamed', book: UNNAMED, place: 'A-3-2', copies: 2, was: 0 }]);
  assert.deepEqual([result.proposals, result.left], [[], []]);
  const after = apply(RECORDS, approve(result.intake[0], 'Tin', 'not in the catalogue; put on the intake list'));
  assert.equal(at(after, UNNAMED, 'A-3-2'), 2);
  assert.throws(() => pick({ order: 'order-50', lines: [{ book: UNNAMED, copies: 1 }], records: after }), /cannot be sold until it has been taken in/);
  assert.deepEqual(run(counts, { records: after }).intake, []);
  const elsewhere = run([count('B-1-4', ['paper-boats', UNNAMED])], { records: after });
  assert.deepEqual([elsewhere.intake.map((item) => item.place), elsewhere.proposals], [['B-1-4'], []]);
});

test('writing off a missing copy is an approval of its own, after the copy was approved as missing', () => {
  const result = run([count('A-3-2', ['kite-season', 'kite-season']), ...near()]);
  const [lost] = result.left;
  assert.throws(() => writeOff(lost, CATALOGUE), /approved as missing/);
  const entry = approve(lost, 'Owner', 'looked for everywhere', '2026-12-11T11:00:00Z');
  const after = apply(RECORDS, entry);
  assert.equal(at(after, 'salt-road-1', 'A-3-2'), 0);
  const proposed = writeOff(entry, CATALOGUE);
  assert.deepEqual(proposed, { kind: 'write-off', book: 'salt-road-1', place: 'A-3-2', copies: 1, value: 300, owner: 'consignment', publisher: 'Heron Gate' });
  assert.throws(() => approve(proposed, 'Owner', ''), /who approves and the reason/);
  const written = approve(proposed, 'Owner', 'lost; to go on the publisher statement', '2026-12-11T11:05:00Z');
  assert.deepEqual(written, {
    type: 'write-off', kind: 'write-off', book: 'salt-road-1', place: 'A-3-2', copies: 1, value: 300, owner: 'consignment', publisher: 'Heron Gate',
    who: 'Owner', reason: 'lost; to go on the publisher statement', at: '2026-12-11T11:05:00Z',
  });
  assert.throws(() => apply(after, written), /A write-off is for the accounts/);
  const again = reconcile({ place: 'A-3-2', shelf: count('A-3-2', ['kite-season', 'kite-season']).shelf, records: after, events: [entry, written], started: '2026-12-11T10:00:00Z', ended: '2026-12-11T12:00:00Z' });
  assert.deepEqual(again.changes, []);
  assert.throws(() => writeOff({ ...entry, book: UNNAMED }, CATALOGUE), /no cost in the catalogue/);
});

test('nothing in the record changes in a cycle, and a doubtful count and its open questions are carried', () => {
  const ask = [{ kind: 'unrecognised', n: 2, x0: 30, x1: 34, width: 4 }];
  const doubtful = { ...count('A-3-2', ['kite-season', 'salt-road-1']), shelf: { books: [{ id: 'kite-season' }, { id: null }, { id: 'salt-road-1' }], ask } };
  const result = run([doubtful, ...near()]);
  assert.deepEqual(result.left, [{ kind: 'missing', book: 'kite-season', place: 'A-3-2', copies: 1, was: 2, doubt: true, value: 210, owner: 'own' }]);
  assert.deepEqual(result.unsettled, [{ place: 'A-3-2', ask }]);
  assert.deepEqual(RECORDS, [{ book: 'kite-season', place: 'A-3-2', copies: 2 }, { book: 'salt-road-1', place: 'A-3-2', copies: 1 }, { book: 'paper-boats', place: 'B-1-4', copies: 1 }]);
});

test('a copy sold while the cycle was going on is neither missing nor paired', () => {
  const sold = frozen([{ book: 'kite-season', place: 'A-3-2', copies: 1 }, ...RECORDS.slice(1)]);
  const events = [{ type: 'sale', book: 'kite-season', place: 'A-3-2', copies: 1, at: '2026-12-11T10:30:00Z' }];
  const result = run([count('A-3-2', AS_RECORDED), ...near()], { records: sold, events });
  assert.deepEqual([result.proposals, result.notFoundYet, result.left], [[], [], []]);
});

test('a hand count against the phone gives the method its own error for that shelf', () => {
  const phone = (...ids) => ({ books: ids.map((id) => ({ id })) });
  const hand = ['kite-season', 'kite-season', 'salt-road-1', 'paper-boats', 'moth-lamp'];
  assert.deepEqual(sample(hand, phone(...hand)), { books: 5, missed: 0, doubled: 0, misnamed: 0, unnamed: 0, rate: 0 });
  assert.deepEqual(sample(hand, phone('kite-season', 'salt-road-1', 'paper-boats', 'moth-lamp')), { books: 5, missed: 1, doubled: 0, misnamed: 0, unnamed: 0, rate: 0.2 });
  assert.deepEqual(sample(hand, phone(...hand, 'moth-lamp')), { books: 5, missed: 0, doubled: 1, misnamed: 0, unnamed: 0, rate: 0.2 });
  assert.deepEqual(sample(hand, phone('kite-season', 'kite-season', 'salt-road-2', 'paper-boats', 'moth-lamp')), { books: 5, missed: 0, doubled: 0, misnamed: 1, unnamed: 0, rate: 0.2 });
  assert.deepEqual(sample(hand, phone('kite-season', 'kite-season', 'salt-road-2', 'paper-boats', null, 'paper-boats')), { books: 5, missed: 0, doubled: 1, misnamed: 1, unnamed: 1, rate: 0.4 });
  assert.deepEqual(sample(hand, phone('kite-season', 'kite-season', 'salt-road-1', 'paper-boats', 'moth-lamp', null)), { books: 5, missed: 0, doubled: 1, misnamed: 0, unnamed: 0, rate: 0.2 });
  assert.deepEqual(sample([], phone()), { books: 0, missed: 0, doubled: 0, misnamed: 0, unnamed: 0, rate: null });
});

test('the sample is kept with its count, so each shelf shows how far its figures can be trusted', () => {
  const shelf = count('A-3-2', ['kite-season', 'salt-road-1']);
  const result = run([{ ...shelf, sample: sample(AS_RECORDED, shelf.shelf) }, count('B-1-4', ['paper-boats'], 1)]);
  assert.deepEqual(result.samples, [{ place: 'A-3-2', books: 3, missed: 1, doubled: 0, misnamed: 0, unnamed: 0, rate: 0.333 }]);
});

test('a cycle with a place counted twice, or a catalogue without cost or owner, is refused', () => {
  assert.throws(() => run([count('A-3-2', []), count('A-3-2', [])]), /one count for each place/);
  for (const bad of [{ title: 'Moth Lamp', cost: 95.5, owner: 'own' }, { title: 'Moth Lamp', cost: 95, owner: 'consignment' }, { title: '', cost: 95, owner: 'own' }]) {
    assert.throws(() => run([], { catalogue: new Map([['moth-lamp', bad]]) }), /moth-lamp/);
  }
});
