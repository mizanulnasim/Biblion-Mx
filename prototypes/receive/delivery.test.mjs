// node --test delivery.test.mjs : one title at a time through a delivery.
import test from 'node:test'; import assert from 'node:assert/strict';
import { stockAt } from '../stock/places.js';
import { answer, answerNote, close, count, damaged, notChanged, photo, shelve, show, showMore, start } from './delivery.js';
import { AT, CATALOGUE, GROUPS, NOTE, scan, STOCK, WAITING, WHO } from './fakes.mjs';

const begin = (over = {}) => start({ note: NOTE, catalogue: CATALOGUE, groups: GROUPS, stock: STOCK, waiting: WAITING, who: WHO, at: AT, ...over });
const at = (state, book, place) => stockAt(state.stock).byBook.get(book)?.get(place) ?? 0;
const KITE_SEEN = { barcode: '9990000000017' };
const KITE_PHOTO = { price: 320, printing: 1, year: 2024 };

test('starting reads the note, asks its near matches, and says what to do', () => {
  const state = begin();
  assert.match(state.card.en, /Delivery note HG-0457 read: 8 titles\. The note says "The Monsoon Arithmetic".*Show the first book\./);
  assert.match(state.card.bn, /চালান HG-0457 পড়া হয়েছে: ৮টি বই।/);
  assert.equal(answerNote(state, 8, 'monsoon').list.lines[7].edition, 'monsoon');
  assert.throws(() => begin({ who: '' }), /who received it and when/);
  assert.throws(() => begin({ places: { held: 'A-1-1', damaged: 'DAMAGED-1' } }), /held place/);
});

test('a known book takes four actions: show, photo, count, shelf label', () => {
  let state = show(begin(), KITE_SEEN);
  assert.equal(state.current.path, 'known');
  assert.match(state.card.en, /Known by its barcode: "Kite Season" \(Heron Gate, Tk 320\)\. Photograph the price and printing\./);
  state = photo(state, KITE_PHOTO);
  assert.match(state.card.en, /Price and printing as recorded\. Count the copies\./);
  state = count(state, { said: 'ten' });
  assert.match(state.card.en, /10 copies, as on the note\. 10 for shelf A-3-2, where the others are: scan its label\./);
  assert.match(state.card.bn, /১০ কপি A-3-2 তাকে/);
  state = shelve(state, scan('A-3-2'));
  assert.equal(state.current, null);
  assert.equal(at(state, 'kite', 'A-3-2'), 16);
  assert.deepEqual(state.queue.map((item) => item.type), ['receipt', 'place']);
  assert.deepEqual(state.queue[0], { type: 'receipt', who: WHO, at: AT, edition: 'kite', copies: 10, countedBy: 'said', line: 1, terms: 'bought', unitPrice: 320 });
  assert.equal(state.catalogue, CATALOGUE);
  assert.equal(STOCK.length, 7);
});

test('the shelf proposed is where most copies are; another scanned shelf is taken as it is', () => {
  let state = count(photo(show(begin(), { barcode: '9990000000031' }), { price: 350, editionNumber: 2 }), { typed: 6 });
  assert.equal(state.current.plan.shelf, 'A-2-1');
  state = shelve(state, scan('C-1-1'));
  assert.match(state.card.en, /Put at C-1-1, not A-2-1\. Recorded\./);
  assert.equal(at(state, 'river', 'C-1-1'), 7);
});

test('a scan that is not a shelf label changes nothing and says so', () => {
  const counted = count(show(begin(), KITE_SEEN), { typed: 10 });
  for (const [bad, words] of [['9990000000017', /not a place label/], [scan('DAMAGED-1'), /held or damaged copies/], [undefined, /not a place label/]]) {
    const state = shelve(counted, bad);
    assert.match(state.card.en, words);
    assert.equal(state.current, counted.current);
    assert.equal(state.stock, STOCK);
  }
});

test('steps out of order are answered, not refused', () => {
  const state = begin();
  assert.match(count(state, { typed: 3 }).card.en, /Show a book first/);
  assert.match(photo(state, { price: 1 }).card.bn, /আগে একটি বই দেখান/);
  assert.match(shelve(show(state, KITE_SEEN), scan('A-3-2')).card.en, /Count the copies first/);
  assert.match(damaged(show(state, KITE_SEEN), 1, 'torn').card.en, /Count the copies first/);
  assert.match(answer(show(state, KITE_SEEN), 'kite').card.en, /Nothing is being asked/);
  assert.match(notChanged(show(state, KITE_SEEN)).card.en, /Nothing is marked as changed/);
  assert.match(count(show(state, KITE_SEEN), { said: 'many' }).card.en, /How many copies/);
});

test('a question holds the count until it is answered, by the person or by more of the book', () => {
  const asked = show(begin(), { cover: [{ id: 'salt-2', score: 0.96 }, { id: 'salt-1', score: 0.95 }] });
  assert.equal(asked.current.path, 'ask');
  assert.match(count(asked, { typed: 4 }).card.en, /must be settled first.*Show the barcode or the title page/);
  assert.equal(showMore(asked, { words: { title: 'The Salt Road', volume: 'Volume 2' } }).current.record.id, 'salt-2');
  assert.equal(answer(asked, 'salt-1').current.record.id, 'salt-1');
  assert.equal(answer(asked, null).current.path, 'new');
});

test('a changed price is shown on one card, makes a new record on counting, and joins the look-alikes', () => {
  let state = photo(show(begin(), { barcode: '9990000000024' }), 'মূল্য: ৩০০ টাকা\nদ্বিতীয় মুদ্রণ ২০২৫');
  assert.equal(state.current.path, 'changed');
  assert.match(state.card.en, /has changed: price: Tk 280 -> Tk 300\. A new edition record is made with only this changed\. Count the copies\./);
  state = shelve(count(state, { typed: 6 }), scan('B-3-1'));
  const made = state.catalogue.find((record) => record.id === 'lamp.2');
  assert.deepEqual([made.price, made.follows, made.printing, made.barcode], [300, 'lamp', 2, '9990000000024']);
  assert.deepEqual(state.groups, [['salt-1', 'salt-2'], ['lamp', 'lamp.2']]);
  assert.deepEqual(state.queue[0], { type: 'new-edition', record: made, follows: 'lamp', changed: ['price'], toConfirm: ['grams'] });
  assert.equal(at(state, 'lamp.2', 'HELD-1'), 5);
  assert.equal(at(state, 'lamp.2', 'B-3-1'), 1);
  assert.equal(at(state, 'lamp', 'B-3-1'), 0);
});

test('a second carton of the changed book is told from its twin by the price photo alone', () => {
  let state = shelve(count(photo(show(begin(), { barcode: '9990000000024' }), { price: 300 }), { typed: 2 }), undefined);
  state = show(state, { barcode: '9990000000024' });
  assert.deepEqual([state.current.path, state.current.recognition.ask.kind], ['ask', 'which']);
  state = photo(state, { price: 300 });
  assert.deepEqual([state.current.path, state.current.record.id], ['known', 'lamp.2']);
  state = count(state, { typed: 2 });
  assert.match(state.card.en, /4 copies, as on the note\./);
  assert.equal(state.catalogue.length, CATALOGUE.length + 1);
});

test('a misread photo is put right with one action, before or after the count', () => {
  const changed = photo(show(begin(), KITE_SEEN), { price: 820 });
  assert.equal(changed.current.path, 'changed');
  const before = notChanged(changed);
  assert.equal(before.current.path, 'known');
  const after = shelve(notChanged(count(changed, { typed: 10 })), scan('A-3-2'));
  assert.equal(after.catalogue, CATALOGUE);
  assert.equal(at(after, 'kite', 'A-3-2'), 16);
  assert.deepEqual(close(after).summary[0].flags, []);
});

test('a price known only from the note still raises the question', () => {
  const state = show(begin(), { barcode: '9990000000024' });
  assert.equal(state.current.path, 'changed');
  assert.match(state.card.en, /Tk 280 -> Tk 300 \(from the delivery note; the book was not read\)/);
  assert.equal(photo(state, { price: 280 }).current.path, 'known');
  assert.match(photo(state, { price: 280 }).card.en, /The note prices it at Tk 300; the book says Tk 280\./);
});

test('waiting orders are served oldest first, and the one left short is named', () => {
  const state = count(photo(show(begin(), { barcode: '9990000000024' }), { price: 300 }), { typed: 4 });
  assert.deepEqual(state.current.plan, { holds: [{ order: 'ORD-0009', copies: 2 }, { order: 'ORD-0012', copies: 2 }], stillWaiting: [{ order: 'ORD-0012', copies: 1 }], rest: 0, shelf: null });
  assert.match(state.card.en, /Set 2 aside for order ORD-0009\. Set 2 aside for order ORD-0012\. Order ORD-0012 still waits for 1\. Nothing is left for the shelf/);
  assert.match(state.card.bn, /অর্ডার ORD-0012 আরও ১ কপির অপেক্ষায়/);
  const done = shelve(state);
  assert.deepEqual(done.waiting.map((order) => order.copies), [1, 0, 1]);
  assert.deepEqual(done.queue.filter((item) => item.type === 'hold').map((item) => [item.order, item.copies, item.place]), [['ORD-0009', 2, 'HELD-1'], ['ORD-0012', 2, 'HELD-1']]);
});

test('damaged copies need a reason, go to the damaged place, and are not held for a customer', () => {
  let state = count(photo(show(begin(), { barcode: '9990000000048' }), { price: 180 }), { scans: Array(8).fill('9990000000048') });
  assert.match(damaged(state, 2).card.en, /What is the damage/);
  assert.match(damaged(state, 9, 'wet').card.en, /Not a number of damaged copies out of 8/);
  state = damaged(damaged(state, 2, 'water-stained covers'), 1, 'torn spine');
  assert.deepEqual([state.current.plan.holds, state.current.plan.rest, state.current.plan.shelf], [[{ order: 'ORD-0015', copies: 1 }], 4, 'B-2-2']);
  assert.match(state.card.en, /3 damaged: to DAMAGED-1\. 4 for shelf B-2-2/);
  state = shelve(state, scan('B-2-2'));
  assert.deepEqual([at(state, 'mango', 'DAMAGED-1'), at(state, 'mango', 'HELD-1'), at(state, 'mango', 'B-2-2')], [3, 1, 8]);
  assert.deepEqual(state.queue.filter((item) => item.type === 'damage').map((item) => [item.copies, item.reason]), [[2, 'water-stained covers'], [1, 'torn spine']]);
});

test('the pile on the scale checks the count, and a stray barcode in the pile is named', () => {
  const shown = photo(show(begin(), KITE_SEEN), KITE_PHOTO);
  assert.match(count(shown, { typed: 10, pileGrams: 2702 }).card.en, /You gave 10; the pile weighs like 9\. Count again\./);
  assert.equal(count(shown, { typed: 10, pileGrams: 3004 }).current.pile.verdict, 'agrees');
  const strays = count(shown, { scans: ['9990000000017', '9990000000024'] });
  assert.equal(strays.current.copies, 1);
  assert.match(strays.card.en, /1 in the pile had another barcode/);
  assert.match(count(count(shown, { typed: 9 }), { typed: 10 }).card.en, /10 copies, as on the note/);
});

test('a detail printed on the book and missing from the record is filled into the same record', () => {
  const state = shelve(count(photo(show(begin(), { barcode: '9990000000048' }), { price: 180, editionNumber: 1 }), { typed: 8 }), scan('B-2-2'));
  assert.equal(state.catalogue.find((record) => record.id === 'mango').editionNumber, 1);
  assert.equal(state.catalogue.length, CATALOGUE.length);
  assert.deepEqual(state.queue[0], { type: 'details-filled', edition: 'mango', fields: ['editionNumber'] });
});

test('showing the next book puts the last one down as far as it got; nothing is lost', () => {
  let state = count(photo(show(begin(), KITE_SEEN), KITE_PHOTO), { typed: 10 });
  state = show(state, { cover: [{ id: 'tin', score: 0.95 }] });
  assert.deepEqual([state.entries[0].copies, state.entries[0].unshelved, state.entries[0].place], [10, 10, null]);
  assert.equal(at(state, 'kite', 'A-3-2'), 6);
  state = show(state, { barcode: '9990000000048' });
  assert.deepEqual(state.uncounted.map((title) => [title.words.en, title.path]), [['"Tin Roof Songs" (Heron Gate, Tk 250)', 'known']]);
  const end = close(state);
  assert.deepEqual(end.summary[0].flags, ['not shelved']);
  assert.equal(end.uncounted.length, 2);
});

test('a title shown twice adds up against its line of the note', () => {
  let state = shelve(count(photo(show(begin(), KITE_SEEN), KITE_PHOTO), { typed: 6 }), scan('A-3-2'));
  state = count(photo(show(state, KITE_SEEN), KITE_PHOTO), { typed: 4 });
  assert.match(state.card.en, /10 copies, as on the note/);
  const end = close(shelve(state, scan('A-3-2')));
  assert.deepEqual([end.summary[0].received, end.summary[0].flags], [10, []]);
});
