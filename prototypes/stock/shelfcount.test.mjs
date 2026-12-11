// node --test shelfcount.test.mjs : passes over one shelf, written by hand, merged into one entry per book.
import test from 'node:test'; import assert from 'node:assert/strict';
import { answer, mergeShelf } from './shelfcount.js';

// Books standing side by side from `start`: [id, width in mm, sure].
const row = (start, ...books) => {
  let x = start;
  return books.map(([id, width, sure = 0.9]) => ({ id, sure, x0: x, x1: (x += width) }));
};
// A pass as a phone would give it: every position a little out, by a different amount for each book.
const shaky = (sightings, mm) => sightings.map((s, i) => ({ ...s, x0: s.x0 + mm * Math.sin(i * 2.4), x1: s.x1 + mm * Math.sin(i * 2.4) }));
const SHELF = [['kite-season', 28], ['salt-road', 34], ['paper-boats', 19], ['night-ferry', 41], ['tin-roof', 25], ['slow-river', 31], ['blue-ledger', 22], ['moth-lamp', 36]];
const LENGTH = 236;
const IDS = SHELF.map(([id]) => id);
const ids = (shelf) => shelf.books.map((book) => book.id);
const seen = (shelf) => shelf.books.map((book) => book.seen);
const kinds = (shelf) => shelf.ask.map((question) => question.kind);

test('two full passes that agree give each book once, sure, with nothing to ask', () => {
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }, { sightings: shaky(row(0, ...SHELF), 2) }] });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [2, 2, 2, 2, 2, 2, 2, 2]);
  assert.ok(shelf.books.every((book) => book.looked === 2 && book.sure === 0.99));
  assert.deepEqual(shelf.books.map((book) => book.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(shelf.ask, []);
});

test('a pass made right to left gives the same shelf', () => {
  const forward = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }, { sightings: row(0, ...SHELF) }] });
  const reversed = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }, { sightings: row(0, ...SHELF).reverse() }] });
  assert.deepEqual(reversed.books.map(({ reads, ...book }) => book), forward.books.map(({ reads, ...book }) => book));
  assert.deepEqual(reversed.ask, []);
});

test('books in the overlap of two photos of one pass are counted once', () => {
  const all = row(0, ...SHELF);
  const photos = [...all.slice(0, 5), ...shaky(all.slice(2), 1.5)];
  const one = mergeShelf({ length: LENGTH, passes: [{ sightings: photos }] });
  assert.deepEqual(ids(one), IDS);
  assert.deepEqual(seen(one), [1, 1, 1, 1, 1, 1, 1, 1]);
  assert.equal(one.books[3].reads.length, 2);
  const two = mergeShelf({ length: LENGTH, passes: [{ sightings: photos }, { sightings: all }] });
  assert.deepEqual(ids(two), IDS);
  assert.deepEqual(seen(two), [2, 2, 2, 2, 2, 2, 2, 2]);
});

test('a single pass is not a check: the person is asked to pass again, once, for the whole stretch', () => {
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }] });
  assert.deepEqual(shelf.ask, [{ kind: 'unchecked', x0: 0, x1: 236, width: 236 }]);
});

test('three copies of one title in a row, seen as 3, 2 and 3, are three books', () => {
  const copy = ['kite-season', 22];
  const all = row(0, ['salt-road', 30], copy, copy, copy, ['tin-roof', 30]);
  const shelf = mergeShelf({
    length: 126,
    passes: [{ sightings: all }, { sightings: shaky(all.filter((_, i) => i !== 2), 2), from: 0, to: 126 }, { sightings: [...all].reverse() }],
  });
  assert.deepEqual(ids(shelf), ['salt-road', 'kite-season', 'kite-season', 'kite-season', 'tin-roof']);
  assert.deepEqual(seen(shelf), [3, 3, 2, 3, 3]);
  assert.ok(shelf.books.every((book) => book.looked === 3));
  assert.deepEqual(shelf.ask, []);
});

test('two copies side by side, each pass seeing a different one, stay two and both are asked about', () => {
  const copy = ['kite-season', 22];
  const all = row(0, ['salt-road', 30], copy, copy, ['tin-roof', 30]);
  const shelf = mergeShelf({
    length: 104,
    passes: [{ sightings: all.filter((_, i) => i !== 2), from: 0, to: 104 }, { sightings: all.filter((_, i) => i !== 1), from: 0, to: 104 }],
  });
  assert.deepEqual(ids(shelf), ['salt-road', 'kite-season', 'kite-season', 'tin-roof']);
  assert.deepEqual(seen(shelf), [2, 1, 1, 2]);
  assert.deepEqual(shelf.ask.map(({ kind, n }) => [kind, n]), [['once', 2], ['once', 3]]);
});

test('a title misread in one pass is one book with two readings, and is asked about', () => {
  const wrong = row(0, ...SHELF).map((s) => (s.id === 'night-ferry' ? { ...s, id: 'night-fury', sure: 0.55 } : s));
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }, { sightings: wrong }] });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [2, 2, 2, 2, 2, 2, 2, 2]);
  assert.equal(shelf.books[3].sure, 0.56);
  assert.deepEqual(shelf.ask, [{
    kind: 'conflict', n: 4, x0: 81, x1: 122, width: 41,
    reads: [{ pass: 1, id: 'night-ferry', sure: 0.9 }, { pass: 2, id: 'night-fury', sure: 0.55 }],
  }]);
  const settled = answer(shelf, shelf.ask[0], { id: 'night-ferry' });
  assert.deepEqual([settled.books[3].id, settled.books[3].sure, settled.books[3].checked, settled.ask], ['night-ferry', 1, true, []]);
});

test('a misreading that is a title standing further along the shelf does not pull the pass out of place', () => {
  const wrong = row(0, ...SHELF).filter((s) => s.id !== 'tin-roof').map((s) => (s.id === 'paper-boats' ? { ...s, id: 'tin-roof', sure: 0.5 } : s));
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }, { sightings: wrong, from: 0, to: LENGTH }] });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [2, 2, 2, 2, 1, 2, 2, 2]);
  assert.deepEqual(shelf.ask.map(({ kind, n }) => [kind, n]), [['conflict', 3], ['once', 5]]);
});

test('a thin book seen but not recognised is listed with its position and width, never guessed', () => {
  const books = [...SHELF.slice(0, 3), [null, 4, 0], ...SHELF.slice(3)];
  const shelf = mergeShelf({ length: 240, passes: [{ sightings: row(0, ...books) }, { sightings: shaky(row(0, ...books), 1) }] });
  assert.equal(shelf.books.length, 9);
  assert.deepEqual([shelf.books[3].id, shelf.books[3].sure, shelf.books[3].seen], [null, 0, 2]);
  assert.deepEqual(shelf.ask, [{ kind: 'unrecognised', n: 4, x0: 81.4, x1: 85.4, width: 4 }]);
  const named = answer(shelf, shelf.ask[0], { id: 'thin-pamphlet' });
  assert.deepEqual([named.books[3].id, named.books.length, named.ask], ['thin-pamphlet', 9, []]);
  const gone = answer(shelf, shelf.ask[0], { none: true });
  assert.deepEqual([ids(gone).includes(null), gone.books.length, kinds(gone)], [false, 8, ['gap']]);
});

test('a thin book one pass recognised and the other did not is one book under the title read', () => {
  const thin = (id, sure) => [...SHELF.slice(0, 3), [id, 5, sure], ...SHELF.slice(3)];
  const shelf = mergeShelf({ length: 241, passes: [{ sightings: row(0, ...thin(null, 0)) }, { sightings: row(0, ...thin('thin-pamphlet', 0.7)) }] });
  assert.deepEqual([shelf.books.length, shelf.books[3].id, shelf.books[3].seen, shelf.books[3].sure], [9, 'thin-pamphlet', 2, 0.7]);
  assert.deepEqual(shelf.ask, []);
});

test('a book no pass saw is not counted; the room it leaves is asked about and can be filled by the person', () => {
  const missed = row(0, ...SHELF).filter((s) => s.id !== 'paper-boats');
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: missed }, { sightings: [...missed].reverse() }] });
  assert.equal(shelf.books.length, 7);
  assert.deepEqual(shelf.ask, [{ kind: 'gap', x0: 62, x1: 81, width: 19 }]);
  const filled = answer(shelf, shelf.ask[0], { id: 'paper-boats' });
  assert.deepEqual([ids(filled), filled.books[2].checked, filled.ask], [IDS, true, []]);
  const empty = answer(shelf, shelf.ask[0], { none: true });
  assert.deepEqual([empty.books.length, empty.ask], [7, []]);
});

test('part passes that start from an unknown point are brought onto the shelf by the titles they share', () => {
  const all = row(0, ...SHELF);
  const off = (sightings, mm) => sightings.map((s) => ({ ...s, x0: s.x0 + mm, x1: s.x1 + mm }));
  const shelf = mergeShelf({
    length: LENGTH,
    passes: [{ sightings: all }, { sightings: off(all.slice(4), 25) }, { sightings: off(all.slice(0, 5), -40).reverse() }],
  });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [2, 2, 2, 2, 3, 2, 2, 2]);
  assert.deepEqual(shelf.books.map((book) => book.x0), [0, 28, 62, 81, 122, 147, 178, 200]);
  assert.deepEqual(shelf.ask, []);
});

test('two part passes cover the shelf between them: the overlap is checked, the rest is asked for', () => {
  const all = row(0, ...SHELF);
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: all.slice(0, 5) }, { sightings: all.slice(3) }] });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [1, 1, 1, 2, 2, 1, 1, 1]);
  assert.deepEqual(shelf.ask, [{ kind: 'unchecked', x0: 0, x1: 81, width: 81 }, { kind: 'unchecked', x0: 147, x1: 236, width: 89 }]);
});

test('a pass that judged the scale wrong is stretched back before it is compared', () => {
  const stretched = row(0, ...SHELF).map((s) => ({ ...s, x0: s.x0 * 1.06 + 12, x1: s.x1 * 1.06 + 12 }));
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF), from: 0, to: LENGTH }, { sightings: stretched }] });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(shelf.ask, []);
});

test('a stretch no pass showed is said, not taken as empty', () => {
  const shelf = mergeShelf({ length: 600, passes: [{ sightings: row(0, ...SHELF), from: 0, to: 300 }, { sightings: row(0, ...SHELF), from: 0, to: 280 }] });
  assert.deepEqual(shelf.ask, [{ kind: 'unseen', x0: 300, x1: 600, width: 300 }]);
  const whole = mergeShelf({ length: 600, passes: [{ sightings: row(0, ...SHELF), from: 0, to: 600 }, { sightings: row(0, ...SHELF), from: 0, to: 600 }] });
  assert.deepEqual(whole.ask, []);
});

test('a thin book read at two places a few mm apart is not silently made two: it is asked about', () => {
  const thin = (at) => [...row(0, ...SHELF.slice(0, 3)), { id: 'thin-pamphlet', sure: 0.8, x0: at, x1: at + 5 }, ...row(86, ...SHELF.slice(3))];
  const shelf = mergeShelf({ length: 241, passes: [{ sightings: thin(81), from: 0, to: 241 }, { sightings: thin(77), from: 0, to: 241 }] });
  assert.equal(shelf.books.length, 10);
  assert.deepEqual(shelf.ask.map(({ kind, n, beside }) => [kind, n, beside]), [['once', 4, undefined], ['crowded', 4, 3], ['once', 5, undefined]]);
  const one = answer(shelf, shelf.ask[1], { none: true });
  assert.equal(one.books.filter((book) => book.id === 'thin-pamphlet').length, 1);
});

test('a barcode is an exact reading and needs no second sighting; a weak reading is asked about', () => {
  const sightings = (sure) => row(0, ['kite-season', 28, sure], ['salt-road', 34, sure]);
  const coded = [{ ...sightings(0.4)[0], barcode: '0000000000017' }, sightings(0.4)[1]];
  const shelf = mergeShelf({ length: 62, passes: [{ sightings: coded }, { sightings: sightings(0.3).slice(1), from: 0, to: 62 }] });
  assert.deepEqual(shelf.books.map((book) => [book.id, book.seen, book.sure]), [['kite-season', 1, 1], ['salt-road', 2, 0.58]]);
  assert.deepEqual(shelf.ask.map(({ kind, n }) => [kind, n]), [['unsure', 2]]);
});

test('positions given as fractions of the shelf are the same shelf', () => {
  const mm = row(0, ...SHELF);
  const fraction = mm.map((s) => ({ ...s, x0: s.x0 / 800, x1: s.x1 / 800 }));
  const shelf = mergeShelf({ length: 800, passes: [{ sightings: mm, from: 0, to: 800 }, { sightings: fraction, unit: 'fraction', from: 0, to: 1 }] });
  assert.deepEqual(ids(shelf), IDS);
  assert.deepEqual(seen(shelf), [2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(shelf.ask, []);
});

test('an empty shelf counted twice is empty, with nothing to ask', () => {
  const shelf = mergeShelf({ length: 800, passes: [{ sightings: [], from: 0, to: 800 }, { sightings: [], from: 0, to: 800 }] });
  assert.deepEqual([shelf.books, shelf.ask], [[], []]);
});

test('input that cannot be a count is refused', () => {
  const one = (sighting) => () => mergeShelf({ length: 100, passes: [{ sightings: [{ id: 'kite-season', sure: 0.9, x0: 0, x1: 20, ...sighting }] }] });
  assert.throws(() => mergeShelf({ length: 0, passes: [{ sightings: [] }] }), /needs a length/);
  assert.throws(() => mergeShelf({ length: 100, passes: [] }), /at least one pass/);
  assert.throws(one({ id: '' }), /needs an id, or null/);
  assert.throws(one({ sure: 1.2 }), /Not a confidence/);
  assert.throws(one({ sure: undefined }), /Not a confidence/);
  assert.throws(one({ x1: 0 }), /where it starts and ends/);
  assert.throws(one({ x0: NaN }), /where it starts and ends/);
});

test('an answer must be to an open question, and be a book or none; stretches are answered by another pass', () => {
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF, [null, 4, 0]) }] });
  const [unchecked, unrecognised] = shelf.ask;
  assert.deepEqual([unchecked.kind, unrecognised.kind], ['unchecked', 'unrecognised']);
  assert.throws(() => answer(shelf, unchecked, { id: 'kite-season' }), /Make another pass/);
  assert.throws(() => answer(shelf, { ...unrecognised }, { none: true }), /not open on this shelf/);
  assert.throws(() => answer(shelf, unrecognised, {}), /a book, or with none/);
  assert.throws(() => answer(shelf, unrecognised, { id: 'kite-season', none: true }), /a book, or with none/);
});

test('a look-alike is always asked about, however sure both passes are, with the editions it could be', () => {
  const lookalikes = [['salt-road', 'salt-road-2']];
  const passes = [{ sightings: row(0, ...SHELF) }, { sightings: shaky(row(0, ...SHELF), 2) }];
  const shelf = mergeShelf({ length: LENGTH, passes, lookalikes });
  assert.equal(shelf.books[1].sure, 0.99);
  assert.deepEqual(shelf.ask, [{ kind: 'lookalike', n: 2, x0: 28, x1: 62, width: 34, among: ['salt-road', 'salt-road-2'] }]);
  assert.deepEqual(mergeShelf({ length: LENGTH, passes }).ask, []);
  assert.deepEqual(mergeShelf({ length: LENGTH, passes, lookalikes: [['slow-tide', 'slow-tide-2']] }).ask, []);
});

test('a look-alike whose barcode was read is not asked about; one pulled out and named stays answered', () => {
  const lookalikes = [['salt-road', 'salt-road-2']];
  const scanned = row(0, ...SHELF).map((s) => (s.id === 'salt-road' ? { ...s, barcode: '0000000000017' } : s));
  assert.deepEqual(mergeShelf({ length: LENGTH, passes: [{ sightings: scanned }, { sightings: row(0, ...SHELF) }], lookalikes }).ask, []);
  const shelf = mergeShelf({ length: LENGTH, passes: [{ sightings: row(0, ...SHELF) }, { sightings: row(0, ...SHELF) }], lookalikes });
  const shown = answer(shelf, shelf.ask[0], { id: 'salt-road-2' });
  assert.deepEqual([shown.books[1].id, shown.books[1].checked, shown.ask], ['salt-road-2', true, []]);
  const gap = row(0, ...SHELF.filter(([id]) => id !== 'paper-boats').slice(0, 2), ['night-ferry', 41]).map((s) => (s.id === 'night-ferry' ? { ...s, x0: 81, x1: 122 } : s));
  const filled = mergeShelf({ length: 122, passes: [{ sightings: gap }, { sightings: gap }], lookalikes });
  assert.deepEqual(filled.ask.map((question) => question.kind), ['lookalike', 'gap']);
  assert.deepEqual(answer(filled, filled.ask[1], { id: 'salt-road' }).ask.map((question) => question.kind), ['lookalike']);
});

test('a barcode read as another edition does not settle a look-alike read from the spine', () => {
  const lookalikes = [['salt-road', 'salt-road-2']];
  const one = [{ id: 'salt-road', sure: 0.9, x0: 0, x1: 34 }];
  const other = [{ id: 'salt-road-2', sure: 0.4, x0: 0, x1: 34 }];
  const shelf = mergeShelf({ length: 34, passes: [{ sightings: [...one, { ...one[0] }] }, { sightings: one }, { sightings: other }], lookalikes });
  assert.deepEqual(shelf.ask.map((question) => question.kind), ['lookalike']);
});
