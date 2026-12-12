// node --test note.test.mjs : a delivery note set against the catalogue.
import test from 'node:test'; import assert from 'node:assert/strict';
import { answerLine, asks, builtLine, expectedList, lineCost } from './note.js';
import { CATALOGUE, KITE, NOTE } from './fakes.mjs';

const list = expectedList(NOTE, CATALOGUE);
const line = (n) => list.lines[n - 1];

test('a line whose name and publisher are in the catalogue is matched exactly', () => {
  assert.deepEqual([line(1).match, line(1).edition], ['exact', 'kite']);
  assert.deepEqual([line(3).match, line(3).edition], ['exact', 'salt-2']);
  assert.equal(list.publisher, 'Heron Gate Publishers');
  assert.equal(list.number, 'HG-0457');
});

test('a name close to a record is asked, in both languages, and never taken as the same', () => {
  assert.equal(line(8).match, 'near');
  assert.equal(line(8).edition, null);
  assert.equal(line(8).candidates[0].id, 'monsoon');
  assert.match(line(8).ask.en, /The note says "The Monsoon Arithmetic"\. Is it "Monsoon Arithmetic" \(Heron Gate, Tk 220\)\?/);
  assert.match(line(8).ask.bn, /চালানে লেখা .*২২০ টাকা/);
  assert.deepEqual(asks(list).map((ask) => ask.line), [8]);
});

test('a name like nothing in the catalogue is unknown: a new book', () => {
  assert.deepEqual([line(7).match, line(7).edition, line(7).candidates], ['unknown', null, []]);
});

test('the same name under another publisher is asked, not matched', () => {
  const other = expectedList({ ...NOTE, publisher: 'Lantern Yard', lines: [NOTE.lines[0]] }, CATALOGUE);
  assert.equal(other.lines[0].match, 'near');
  assert.equal(other.lines[0].candidates[0].id, 'kite');
});

test('of twins at two prices the note takes the one at its own price, else asks', () => {
  const twins = [...CATALOGUE, { ...KITE, id: 'kite.2', price: 350, follows: 'kite' }];
  const at = (unitPrice) => expectedList({ ...NOTE, lines: [{ ...NOTE.lines[0], unitPrice }] }, twins).lines[0];
  assert.equal(at(350).edition, 'kite.2');
  assert.equal(at(320).edition, 'kite');
  assert.equal(at(380).match, 'near');
  assert.deepEqual(at(380).candidates.map((c) => c.id).sort(), ['kite', 'kite.2']);
});

test('an alias in Bangla matches, and Bangla figures in a title count as figures', () => {
  const read = expectedList({ ...NOTE, lines: [{ ...NOTE.lines[7], title: 'বর্ষার পাটিগণিত' }, { ...NOTE.lines[2], title: 'The Salt Road ২' }] }, CATALOGUE);
  assert.deepEqual(read.lines.map((l) => l.edition), ['monsoon', 'salt-2']);
});

test('a line costs the printed price less the discount, in whole Taka', () => {
  assert.equal(line(1).cost, 2240);
  assert.equal(lineCost({ unitPrice: 250, discount: 33 }, 3), 503);
  assert.equal(lineCost({ unitPrice: 180 }, 2), 360);
});

test('a near match is answered with one of the editions shown, or with none', () => {
  const yes = answerLine(list, 8, 'monsoon');
  assert.deepEqual([yes.lines[7].match, yes.lines[7].edition, 'ask' in yes.lines[7]], ['exact', 'monsoon', false]);
  assert.equal(answerLine(list, 8, null).lines[7].match, 'unknown');
  assert.throws(() => answerLine(list, 8, 'kite'), /not one of the editions shown/);
  assert.throws(() => answerLine(list, 1, 'kite'), /not waiting/);
  assert.equal(line(8).match, 'near');
});

test('with no note the list is empty and fills as books pass', () => {
  const empty = expectedList(null, CATALOGUE);
  assert.deepEqual(empty, { publisher: null, date: null, number: null, lines: [] });
  const one = builtLine(empty, { title: 'Kite Season', quantity: 4, unitPrice: 320, edition: 'kite' });
  assert.deepEqual(one.lines, [{ line: 1, title: 'Kite Season', quantity: 4, unitPrice: 320, discount: 0, terms: null, match: 'exact', edition: 'kite', candidates: [], built: true, cost: 1280 }]);
  assert.equal(builtLine(one, { title: 'A new book', quantity: 2, unitPrice: null, edition: 'NEW-1' }).lines[1].cost, null);
});

test('a note that cannot be read as one is refused, saying which line', () => {
  const bad = (change) => () => expectedList({ ...NOTE, lines: [{ ...NOTE.lines[0], ...change }] }, CATALOGUE);
  assert.throws(bad({ quantity: 0 }), /Line 1: not a number of copies/);
  assert.throws(bad({ unitPrice: 319.5 }), /whole Taka/);
  assert.throws(bad({ discount: 120 }), /discount/);
  assert.throws(bad({ terms: 'gift' }), /bought or consignment/);
  assert.throws(bad({ title: ' ' }), /no title/);
});
