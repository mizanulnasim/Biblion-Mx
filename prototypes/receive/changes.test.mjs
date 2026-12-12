// node --test changes.test.mjs : the price-and-printing photo beside the record, and what a change makes.
import test from 'node:test'; import assert from 'node:assert/strict';
import { compare, newEditionOf, pickByPhoto, propose, readPricePhoto } from './changes.js';
import { KITE, LAMP, MANGO, RIVER, TIN } from './fakes.mjs';

test('the photo\'s text gives the price, the printing or edition number and its year', () => {
  assert.deepEqual(readPricePhoto('মূল্য: ৩৫০ টাকা\nদ্বিতীয় মুদ্রণ: ফেব্রুয়ারি ২০২৬'), { price: 350, printing: 2, year: 2026 });
  assert.deepEqual(readPricePhoto('Price: Tk 350\nThird edition, 2026'), { price: 350, editionNumber: 3, year: 2026 });
  assert.deepEqual(readPricePhoto('৩য় সংস্করণ ২০২৫\nমূল্য: ২০০ টাকা'), { price: 200, editionNumber: 3, year: 2025 });
  assert.deepEqual(readPricePhoto('Reprint 2026\nPrice: 300 taka'), { price: 300, printing: 'reprint 2026', year: 2026 });
  assert.deepEqual(readPricePhoto('দাম ৩২০ টাকা'), { price: 320 });
});

test('a photo that agrees with the record gives no differences', () => {
  const same = compare(KITE, { price: 320, printing: 'First printing', year: 2024 }, 320);
  assert.deepEqual([same.differences, same.fills, same.unread], [[], [], []]);
  assert.deepEqual(same.note, { price: 320, printed: 320, differs: false });
});

test('price, printing, edition number and year are each a difference when they differ', () => {
  assert.deepEqual(compare(LAMP, { price: 300, printing: 2, year: 2025 }).differences, [{ field: 'price', recorded: 280, seen: 300, from: 'book' }]);
  assert.deepEqual(compare(LAMP, { price: 280, printing: 'তৃতীয় মুদ্রণ', year: 2026 }).differences.map((d) => d.field), ['printing', 'year']);
  assert.deepEqual(compare(RIVER, { price: 350, editionNumber: 3 }).differences, [{ field: 'editionNumber', recorded: 2, seen: 3, from: 'book' }]);
});

test('where no edition number is read, none is asked for and none is missed', () => {
  const none = compare(RIVER, { price: 350 });
  assert.deepEqual([none.differences, none.unread], [[], ['printing']]);
  assert.deepEqual(compare(MANGO, { price: 180 }).differences, []);
});

test('a detail printed on the book that the record lacks is filled in, not taken for a change', () => {
  const filled = compare(MANGO, { price: 180, editionNumber: 1, year: 2026 });
  assert.deepEqual(filled.differences, []);
  assert.deepEqual(filled.fills, [{ field: 'editionNumber', seen: 1 }, { field: 'year', seen: 2026 }]);
  assert.deepEqual(compare(TIN, { barcode: '9990000000994' }).fills, [{ field: 'barcode', seen: '9990000000994' }]);
  assert.equal(compare(KITE, { barcode: '9990000000994' }).differences[0].field, 'barcode');
});

test('the note\'s price raises the question only while the book\'s own price is unread', () => {
  const unread = compare(LAMP, {}, 300);
  assert.deepEqual(unread.differences, [{ field: 'price', recorded: 280, seen: 300, from: 'note' }]);
  assert.deepEqual(unread.unread, ['price', 'printing']);
  const read = compare(LAMP, { price: 280 }, 300);
  assert.deepEqual(read.differences, []);
  assert.deepEqual(read.note, { price: 300, printed: 280, differs: true });
  assert.equal(compare(LAMP, { price: 300 }, 300).note.differs, false);
});

test('a change proposes a new record copied from the old with only the changed details, and says which', () => {
  const { differences } = compare(LAMP, { price: 300, printing: 2 });
  const proposal = propose(LAMP, differences, 'lamp.2');
  assert.deepEqual(proposal.changed, ['price']);
  assert.deepEqual(proposal.record, { ...LAMP, id: 'lamp.2', follows: 'lamp', price: 300 });
  assert.deepEqual(proposal.toConfirm, ['grams']);
  assert.match(proposal.card.en, /"The Lamp Seller" \(Heron Gate, Tk 280\) has changed: price: Tk 280 -> Tk 300\. A new edition record/);
  assert.match(proposal.card.bn, /বদলেছে: দাম: ২৮০ টাকা -> ৩০০ টাকা/);
  assert.equal(LAMP.price, 280);
});

test('a new edition number alone makes a new record that differs only in that number', () => {
  const proposal = propose(RIVER, compare(RIVER, { price: 350, editionNumber: 3 }).differences, 'river.2');
  assert.deepEqual(proposal.record, { ...RIVER, id: 'river.2', follows: 'river', editionNumber: 3 });
  assert.match(proposal.card.en, /edition number: 2 -> 3/);
  assert.throws(() => propose(RIVER, [], 'river.2'), /Nothing changed/);
});

test('a change known only from the note says so on the card', () => {
  const proposal = propose(LAMP, compare(LAMP, {}, 300).differences, 'lamp.2');
  assert.match(proposal.card.en, /from the delivery note; the book was not read/);
  assert.match(proposal.card.bn, /চালান থেকে/);
});

test('between twins the photo picks the one it fits; fitting none, the newest; fitting several, nobody', () => {
  const twins = [KITE, { ...KITE, id: 'kite.2', price: 350, follows: 'kite' }];
  assert.equal(pickByPhoto(twins, { price: 350 }).id, 'kite.2');
  assert.equal(pickByPhoto(twins, { price: 320 }).id, 'kite');
  assert.equal(pickByPhoto(twins, { price: 380 }).id, 'kite.2');
  assert.equal(pickByPhoto(twins, { year: 2024 }), null);
  assert.equal(pickByPhoto(twins, {}), null);
  assert.equal(pickByPhoto([KITE, LAMP], { price: 999 }), null);
});

test('a known title from another publisher is new for its body, with the shared details to confirm', () => {
  const draft = newEditionOf(KITE, { title: 'Kite Season', publisher: 'Lantern Yard', translator: 'Bela Sample Kar' }, 'NEW-1');
  assert.deepEqual(draft.record, { work: 'kite', title: 'Kite Season', author: 'Pola Dishari', subject: 'fiction', tags: ['novel'], description: 'About Kite Season.', publisher: 'Lantern Yard', translator: 'Bela Sample Kar', id: 'NEW-1' });
  assert.deepEqual(draft.toConfirm, ['work', 'title', 'author', 'subject', 'tags', 'description']);
  assert.deepEqual(draft.needs, ['photos', 'size', 'weight', 'details']);
  assert.ok(!('price' in draft.record) && !('barcode' in draft.record) && !('grams' in draft.record));
  assert.match(draft.card.en, /to confirm: work, title, author/);
  assert.match(draft.card.bn, /নিশ্চিত করুন/);
});
