// node --test recognise.test.mjs : which book one shown copy is, from what a recogniser would report.
import test from 'node:test'; import assert from 'node:assert/strict';
import { decide, joined, recognise } from './recognise.js';
import { CATALOGUE, GROUPS, KITE } from './fakes.mjs';

const shop = { catalogue: CATALOGUE, groups: GROUPS };
const see = (observation, context = shop) => recognise(observation, context);

test('the look-alikes of the made-up catalogue are the two volumes', () => {
  assert.deepEqual(GROUPS, [['salt-1', 'salt-2']]);
});

test('a barcode in one record is that edition, whatever the cover looks like', () => {
  const result = see({ barcode: '9990000000017', cover: [{ id: 'tin', score: 0.95 }] });
  assert.deepEqual([result.path, result.edition, result.by], ['known', 'kite', 'barcode']);
  assert.match(result.why.en, /Known by its barcode: "Kite Season" \(Heron Gate, Tk 320\)/);
  assert.match(result.why.bn, /বারকোড দেখে চেনা গেছে/);
});

test('with no barcode a strong, clear cover match is taken; then the spine', () => {
  assert.deepEqual([see({ cover: [{ id: 'tin', score: 0.93 }, { id: 'mango', score: 0.4 }] }).edition, see({ cover: [{ id: 'tin', score: 0.93 }] }).by], ['tin', 'cover']);
  const bySpine = see({ cover: [{ id: 'mango', score: 0.3 }], spine: [{ id: 'tin', score: 0.9 }] });
  assert.deepEqual([bySpine.path, bySpine.edition, bySpine.by], ['known', 'tin', 'spine']);
});

test('a weak match is asked, never assumed: a low score, or two editions too close', () => {
  const weak = see({ cover: [{ id: 'tin', score: 0.7 }] });
  assert.deepEqual([weak.path, weak.ask.kind, weak.ask.candidates], ['ask', 'confirm', ['tin']]);
  const close = see({ cover: [{ id: 'tin', score: 0.9 }, { id: 'mango', score: 0.86 }] });
  assert.deepEqual([close.path, close.ask.candidates], ['ask', ['tin', 'mango']]);
  assert.match(close.ask.words.en, /not surely/);
  assert.match(close.ask.words.bn, /নিশ্চিত নয়/);
});

test('a look-alike is never accepted from its cover or spine alone', () => {
  for (const view of ['cover', 'spine']) {
    const result = see({ [view]: [{ id: 'salt-2', score: 0.97 }, { id: 'salt-1', score: 0.95 }] });
    assert.deepEqual([result.path, result.ask.kind, result.ask.candidates], ['ask', 'barcode-or-title-page', ['salt-1', 'salt-2']]);
    assert.match(result.ask.words.en, /Show the barcode or the title page/);
  }
});

test('the title page tells look-alike volumes apart, as recognised text or as words', () => {
  const cover = [{ id: 'salt-1', score: 0.96 }, { id: 'salt-2', score: 0.96 }];
  const text = see({ cover, words: 'The Salt Road\nVolume 2\nNabil Chowdhury Example\nPublisher: Heron Gate' });
  assert.deepEqual([text.path, text.edition, text.by], ['known', 'salt-2', 'title-page']);
  assert.equal(see({ cover, words: { title: 'The Salt Road', volume: '1' } }).edition, 'salt-1');
});

test('twins that share a barcode are asked about, with the price photo named as the way out', () => {
  const twins = { catalogue: [...CATALOGUE, { ...KITE, id: 'kite.2', price: 350, follows: 'kite' }], groups: joined(GROUPS, 'kite', 'kite.2') };
  const result = see({ barcode: '9990000000017' }, twins);
  assert.deepEqual([result.path, result.ask.kind, result.ask.candidates], ['ask', 'which', ['kite', 'kite.2']]);
  assert.match(result.ask.words.en, /Photograph the price and printing/);
  assert.equal(see({ cover: [{ id: 'kite', score: 0.95 }] }, twins).ask.kind, 'barcode-or-title-page');
  assert.equal(see({ cover: [{ id: 'kite', score: 0.95 }], words: { title: 'Kite Season' } }, twins).ask.kind, 'which');
});

test('nothing like it in the catalogue is a new book', () => {
  assert.equal(see({ barcode: '9990000000994' }).path, 'new');
  const result = see({ words: { title: 'Paper Boats at Noon', publisher: 'Heron Gate' }, cover: [{ id: 'tin', score: 0.2 }] });
  assert.deepEqual([result.path, result.ask, result.shares], ['new', undefined, undefined]);
  assert.match(result.why.bn, /নতুন বই/);
});

test('a new book close to an existing record is shown beside it, so it is not entered twice', () => {
  const byName = see({ words: { title: 'The Monsoon Arithmetic', publisher: 'Heron Gate' } });
  assert.deepEqual([byName.path, byName.ask.kind, byName.ask.candidates], ['new', 'same-as', ['monsoon']]);
  assert.match(byName.ask.words.en, /Is this the same as "Monsoon Arithmetic"/);
  const byLook = see({ barcode: '9990000000994', cover: [{ id: 'tin', score: 0.95 }] });
  assert.deepEqual([byLook.path, byLook.ask.kind, byLook.ask.candidates], ['new', 'same-as', ['tin']]);
});

test('a known title under another publisher or translator is new, and names the edition it shares with', () => {
  const result = see({ words: { title: 'Kite Season', publisher: 'Lantern Yard' } });
  assert.deepEqual([result.path, result.shares, result.ask], ['new', 'kite', undefined]);
  const translated = { catalogue: [...CATALOGUE, { ...KITE, id: 'kite-bn', translator: 'Anis Test Rahman' }], groups: GROUPS };
  assert.equal(see({ words: { title: 'Kite Season', publisher: 'Heron Gate', translator: 'Bela Sample Kar' } }, { ...translated, catalogue: translated.catalogue.slice(1) }).shares, 'kite-bn');
});

test('the title page alone is enough for a book that has no look-alike', () => {
  const result = see({ words: 'Tin Roof Songs\nMirza Anwar Testwala\nPublisher: Heron Gate' });
  assert.deepEqual([result.path, result.edition, result.by], ['known', 'tin', 'title-page']);
});

test('an observation that says nothing asks to be shown again', () => {
  const result = see({ cover: [{ id: 'tin', score: 0.2 }] });
  assert.equal(see({}).ask.kind, 'show-again');
  assert.equal(result.path, 'new');
});

test('the person answers a question with one of the editions shown, or with none', () => {
  const asked = see({ cover: [{ id: 'salt-2', score: 0.97 }] });
  const chosen = decide(asked, 'salt-1', shop);
  assert.deepEqual([chosen.path, chosen.edition, chosen.by], ['known', 'salt-1', 'person']);
  assert.equal(decide(asked, null, shop).path, 'new');
  assert.throws(() => decide(asked, 'kite', shop), /not one of the editions shown/);
  assert.throws(() => decide(see({ barcode: '9990000000017' }), 'kite', shop), /Nothing was asked/);
});

test('joining two editions merges the groups they were in', () => {
  assert.deepEqual(joined(GROUPS, 'kite', 'kite.2'), [['salt-1', 'salt-2'], ['kite', 'kite.2']]);
  assert.deepEqual(joined(GROUPS, 'salt-2', 'salt-2.2'), [['salt-1', 'salt-2', 'salt-2.2']]);
});
