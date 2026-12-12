// node --test flow.test.mjs : whole deliveries from the carton to the closing summary, with and without a note.
import test from 'node:test'; import assert from 'node:assert/strict';
import { stockAt } from '../stock/places.js';
import { answer, close, count, damaged, photo, shelve, show, showMore, start } from './delivery.js';
import { AT, CATALOGUE, GROUPS, NOTE, scan, STOCK, WAITING, WHO } from './fakes.mjs';

const at = (state, book, place) => stockAt(state.stock).byBook.get(book)?.get(place) ?? 0;
const flagsOf = (end) => Object.fromEntries(end.summary.map((row) => [row.title, row.flags]));

test('a delivery of eight titles against its note', () => {
  let s = start({ note: NOTE, catalogue: CATALOGUE, groups: GROUPS, stock: STOCK, waiting: WAITING, who: WHO, at: AT });

  // 1. Known, by its barcode; two copies fewer than the note says.
  s = show(s, { barcode: '9990000000017' });
  s = photo(s, 'Price: Tk 320\nFirst printing: 2024');
  s = count(s, { said: 'eight' });
  assert.match(s.card.en, /8 copies; the note says 10: 2 short\./);
  s = shelve(s, scan('A-3-2'));

  // 2. Known, with no barcode, by its cover; one copy more than the note says. The price is not read: not asked.
  s = show(s, { cover: [{ id: 'tin', score: 0.94 }, { id: 'monsoon', score: 0.41 }] });
  assert.equal(s.current.recognition.by, 'cover');
  s = photo(s, {});
  s = count(s, { said: 'ছয়টি', pileGrams: 1262 });
  assert.match(s.card.bn, /৬ কপি; চালানে ৫: ১ কপি বেশি।/);
  assert.equal(s.current.pile.verdict, 'agrees');
  s = shelve(s, scan('B-1-4'));

  // 3. One of a look-alike pair: the cover is not enough, the title page settles it.
  s = show(s, { cover: [{ id: 'salt-1', score: 0.96 }, { id: 'salt-2', score: 0.95 }] });
  assert.equal(s.current.recognition.ask.kind, 'barcode-or-title-page');
  s = showMore(s, { words: 'The Salt Road\nVolume 2\nNabil Chowdhury Example\nPublisher: Heron Gate' });
  assert.equal(s.current.record.id, 'salt-2');
  s = photo(s, { price: 400 });
  s = count(s, { typed: 4 });
  assert.match(s.card.en, /4 for a shelf\. It has no place yet/);
  s = shelve(s, scan('A-3-3'));

  // 4. The price has changed; two customers wait for five copies between them and four have come.
  s = show(s, { barcode: '9990000000024' });
  s = photo(s, 'মূল্য: ৩০০ টাকা\nদ্বিতীয় মুদ্রণ: ২০২৫');
  assert.equal(s.current.path, 'changed');
  s = count(s, { typed: 4 });
  assert.match(s.card.en, /Set 2 aside for order ORD-0009\. Set 2 aside for order ORD-0012\. Order ORD-0012 still waits for 1\./);
  s = shelve(s);

  // 5. A new edition number, at the same price.
  s = show(s, { barcode: '9990000000031' });
  s = photo(s, 'Price: Tk 350\nThird edition, 2026');
  assert.deepEqual(s.current.proposal.changed, ['editionNumber', 'year']);
  s = count(s, { typed: 6 });
  s = shelve(s, scan('A-2-1'));

  // 6. No edition number printed: none asked for. Two copies damaged; one held for a customer.
  s = show(s, { barcode: '9990000000048' });
  s = photo(s, 'দাম ১৮০ টাকা');
  assert.equal(s.current.path, 'known');
  assert.doesNotMatch(s.card.en, /edition/);
  s = count(s, { scans: Array(8).fill('9990000000048') });
  s = damaged(s, 2, 'covers crushed in the carton');
  s = shelve(s, scan('B-2-2'));

  // 7. A book the shop has never had.
  s = show(s, { barcode: '9990000000994', words: { title: 'Paper Boats at Noon', publisher: 'Heron Gate' } });
  assert.equal(s.current.path, 'new');
  assert.match(s.card.en, /Not in the catalogue: a new book.*Count the copies now/);
  s = photo(s, { price: 260 });
  s = count(s, { typed: 5 });
  s = shelve(s, scan('C-2-1'));

  // 8. Looks new, but is nearly a record the shop has: shown beside it, and the person says it is the same.
  s = show(s, { words: { title: 'The Monsoon Arithmetic', publisher: 'Heron Gate' } });
  assert.deepEqual([s.current.path, s.current.recognition.ask.kind], ['new', 'same-as']);
  assert.match(s.card.en, /Is this the same as "Monsoon Arithmetic" \(Heron Gate, Tk 220\)\?/);
  s = answer(s, 'monsoon');
  assert.equal(s.current.path, 'known');
  s = photo(s, { price: 220 });
  s = count(s, { typed: 3 });
  s = shelve(s, scan('C-2-2'));

  const end = close(s);
  assert.deepEqual(flagsOf(end), {
    'Kite Season': ['short'],
    'Tin Roof Songs': ['extra'],
    'The Salt Road 2': [],
    'The Lamp Seller': ['changed'],
    'River Grammar': ['changed'],
    'Mango Ledger': ['damaged'],
    'Paper Boats at Noon': ['new'],
    'The Monsoon Arithmetic': [],
  });
  assert.equal(end.summary[0].words.en, 'Kite Season: noted 10, received 8: short 2.');
  assert.equal(end.summary[5].words.bn, 'Mango Ledger: চালানে ৮, পাওয়া গেছে ৮: নষ্ট ২।');
  assert.deepEqual(end.summary[5].reasons, ['covers crushed in the carton']);
  assert.deepEqual(end.summary.map((row) => row.editions), [['kite'], ['tin'], ['salt-2'], ['lamp.2'], ['river.2'], ['mango'], ['NEW-1'], ['monsoon']]);

  // The publisher's statement, bought and consignment apart, at the note's prices less its discounts.
  assert.deepEqual(end.totals, {
    bought: { noted: { copies: 32, amount: 5873 }, received: { copies: 29, amount: 5348 }, damaged: { copies: 2, amount: 252 } },
    consignment: { noted: { copies: 13, amount: 3270 }, received: { copies: 13, amount: 3270 }, damaged: { copies: 0, amount: 0 } },
  });
  assert.equal(end.notOnNote, 0);
  assert.deepEqual([end.uncounted, end.asks], [[], []]);

  // The record after it: new records beside the old, copies where they were put.
  assert.deepEqual(end.state.catalogue.slice(CATALOGUE.length).map((record) => [record.id, record.follows ?? null, record.price]), [['lamp.2', 'lamp', 300], ['river.2', 'river', 350], ['NEW-1', null, 260]]);
  assert.equal(end.state.catalogue.find((record) => record.id === 'river.2').editionNumber, 3);
  assert.deepEqual(end.state.groups, [['salt-1', 'salt-2'], ['lamp', 'lamp.2'], ['river', 'river.2']]);
  assert.deepEqual(
    [at(end.state, 'kite', 'A-3-2'), at(end.state, 'tin', 'B-1-4'), at(end.state, 'salt-2', 'A-3-3'), at(end.state, 'lamp.2', 'HELD-1'), at(end.state, 'river.2', 'A-2-1'), at(end.state, 'mango', 'B-2-2'), at(end.state, 'mango', 'HELD-1'), at(end.state, 'mango', 'DAMAGED-1'), at(end.state, 'NEW-1', 'C-2-1'), at(end.state, 'monsoon', 'C-2-2')],
    [14, 8, 4, 4, 6, 9, 1, 2, 5, 3],
  );
  assert.equal(end.state.list.lines[7].edition, 'monsoon');
  assert.equal(end.state.list.lines[6].edition, 'NEW-1');

  // Everything to send once there is a connection, in the order it happened.
  const sent = end.queue.map((item) => item.type);
  assert.equal(sent.at(-1), 'delivery-closed');
  assert.deepEqual(Object.fromEntries([...new Set(sent)].map((type) => [type, sent.filter((t) => t === type).length])), { receipt: 8, place: 7, 'new-edition': 2, hold: 3, damage: 1, 'new-book': 1, 'delivery-closed': 1 });
  assert.deepEqual(end.queue.find((item) => item.type === 'new-book').needs, ['photos', 'size', 'weight', 'details']);
  assert.match(end.card.en, /Delivery closed: 8 titles, 6 with something to settle\. 23 things wait to be sent\./);
  assert.equal(STOCK.length, 7);
  assert.equal(CATALOGUE.length, 8);
});

test('what the note and the carton disagree on is listed, nothing settled silently', () => {
  const note = { ...NOTE, lines: [NOTE.lines[0], { ...NOTE.lines[3], unitPrice: 280 }, NOTE.lines[7]] };
  let s = start({ note, catalogue: CATALOGUE, groups: GROUPS, stock: STOCK, who: WHO, at: AT });
  // The book says 300 where the note says 280; a title that is not on the note at all; one line never shown.
  s = shelve(count(photo(show(s, { barcode: '9990000000024' }), { price: 300 }), { typed: 4 }), scan('B-3-1'));
  s = shelve(count(photo(show(s, { barcode: '9990000000048' }), { price: 180 }), { typed: 2 }), scan('B-2-2'));
  const end = close(s);
  assert.deepEqual(flagsOf(end), {
    'Kite Season': ['short'],
    'The Lamp Seller': ['price differs', 'changed'],
    'The Monsoon Arithmetic': ['short'],
    'Mango Ledger': ['wrong book'],
  });
  assert.equal(end.summary[3].words.en, 'Mango Ledger: received 2: not on the note.');
  assert.equal(end.summary[1].words.bn, 'The Lamp Seller: চালানে ৪, পাওয়া গেছে ৪: দাম চালানের সঙ্গে মেলে না; বদলেছে: নতুন সংস্করণের রেকর্ড।');
  assert.equal(end.notOnNote, 2);
  assert.deepEqual(end.asks.map((ask) => ask.line), [3]);
  assert.deepEqual(end.totals.bought, { noted: { copies: 14, amount: 3024 }, received: { copies: 4, amount: 784 }, damaged: { copies: 0, amount: 0 } });
});

test('a delivery with no note at all builds its list as the books pass', () => {
  let s = start({ catalogue: CATALOGUE, groups: GROUPS, stock: STOCK, waiting: WAITING, who: WHO, at: AT, terms: 'consignment', discount: 25 });
  assert.match(s.card.en, /No delivery note: the list is made as the books pass/);
  assert.deepEqual(s.list.lines, []);

  s = shelve(count(photo(show(s, { barcode: '9990000000017' }), { price: 320, printing: 1 }), { typed: 5 }), scan('A-3-2'));
  assert.equal(s.queue[0].line, 1);
  // A known title from another publisher: new for its body, the shared details filled in to confirm.
  s = show(s, { words: 'Kite Season\nPola Dishari\nPublisher: Lantern Yard' });
  assert.equal(s.current.path, 'new');
  assert.match(s.card.en, /A new edition of "Kite Season" \(Heron Gate, Tk 320\)\. Filled in from it, to confirm: work, title, author/);
  s = shelve(count(photo(s, { price: 340 }), { typed: 3 }), scan('A-3-2'));
  // A changed price with no note; one copy damaged.
  s = damaged(count(photo(show(s, { barcode: '9990000000048' }), { price: 200 }), { typed: 4 }), 1, 'pages uncut');
  s = shelve(s, scan('B-2-2'));

  const end = close(s);
  assert.deepEqual(end.state.list.lines.map((line) => [line.title, line.quantity, line.unitPrice, line.terms, line.edition]), [
    ['Kite Season', 5, 320, 'consignment', 'kite'],
    ['Kite Season', 3, 340, 'consignment', 'NEW-1'],
    ['Mango Ledger', 4, 200, 'consignment', 'mango.2'],
  ]);
  assert.deepEqual(end.summary.map((row) => row.flags), [[], ['new'], ['damaged', 'changed']]);
  assert.equal(end.summary[0].words.en, 'Kite Season: received 5.');
  assert.deepEqual(end.totals, { consignment: { noted: { copies: 0, amount: 0 }, received: { copies: 11, amount: 2415 }, damaged: { copies: 1, amount: 150 } } });
  const draft = end.queue.find((item) => item.type === 'new-book');
  assert.deepEqual([draft.record.publisher, draft.record.author, draft.record.price, draft.toConfirm.includes('author')], ['Lantern Yard', 'Pola Dishari', 340, true]);
  assert.deepEqual([at(end.state, 'mango.2', 'HELD-1'), at(end.state, 'mango.2', 'DAMAGED-1'), at(end.state, 'mango.2', 'B-2-2')], [1, 1, 2]);

  const bare = close(shelve(count(show(start({ catalogue: CATALOGUE, who: WHO, at: AT }), { barcode: '9990000000017' }), { typed: 2 }), scan('A-3-2')));
  assert.deepEqual(Object.keys(bare.totals), ['unstated']);
});
