// node --test count.test.mjs : the number of copies, against the note and against the pile's weight.
import test from 'node:test'; import assert from 'node:assert/strict';
import { againstNote, pileCheck, readCount } from './count.js';
import { KITE, TIN } from './fakes.mjs';

test('a number said in English or Bangla, with or without the word for copies', () => {
  const said = (text) => readCount({ said: text }).copies;
  assert.deepEqual(['twelve', 'twenty five copies', 'twenty-one books', '3', 'বারো কপি', '১২টি', 'একটা', 'পাচটি'].map(said), [12, 25, 21, 3, 12, 12, 1, 5]);
  assert.deepEqual(readCount({ said: 'forty' }), { copies: 40, by: 'said' });
});

test('what is not a number of copies is asked again, in both languages', () => {
  for (const input of [{ said: '2 kg' }, { said: 'zero' }, { said: 'ten two' }, { said: 'some' }, { typed: 0 }, { typed: 2.5 }, {}]) {
    const result = readCount(input);
    assert.equal(result.copies, null);
    assert.match(result.ask.en, /How many copies/);
    assert.match(result.ask.bn, /কত কপি/);
  }
});

test('a typed number is taken as it is', () => {
  assert.deepEqual(readCount({ typed: 8 }), { copies: 8, by: 'typed' });
});

test('scanned copies are counted by this edition\'s barcode, and strangers in the pile are named', () => {
  assert.deepEqual(readCount({ scans: Array(4).fill('9990000000017') }, KITE), { copies: 4, by: 'scan' });
  assert.deepEqual(readCount({ scans: ['9990000000017', '9990000000024', '999-0000000017'] }, KITE), { copies: 2, by: 'scan', strays: ['9990000000024'] });
  assert.match(readCount({ scans: ['9990000000017'] }, TIN).ask.en, /no barcode on record/);
});

test('the count beside the note: as noted, short, extra', () => {
  assert.deepEqual([againstNote(10, 10).verdict, againstNote(10, 10).by], ['as-noted', 0]);
  const short = againstNote(8, 10);
  assert.deepEqual([short.verdict, short.by], ['short', 2]);
  assert.match(short.words.en, /8 copies; the note says 10: 2 short/);
  assert.match(short.words.bn, /৮ কপি; চালানে ১০: ২ কপি কম/);
  assert.deepEqual([againstNote(6, 5).verdict, againstNote(6, 5).by], ['extra', 1]);
});

test('a pile that weighs like the count agrees with it', () => {
  const check = pileCheck({ pileGrams: 3012, copyGrams: 300, counted: 10 });
  assert.deepEqual([check.verdict, check.fits, check.estimate], ['agrees', [10], 10]);
});

test('a pile that weighs like another number says so and gives the number', () => {
  const check = pileCheck({ pileGrams: 2705, copyGrams: 300, counted: 10 });
  assert.deepEqual([check.verdict, check.reason, check.fits], ['differs', 'miscount', [9]]);
  assert.match(check.words.en, /You gave 10; the pile weighs like 9/);
  assert.match(check.words.bn, /আবার গুনুন/);
});

test('a pile that fits no whole number of copies points at another book or other paper', () => {
  const check = pileCheck({ pileGrams: 1150, copyGrams: 300, counted: 4 });
  assert.deepEqual([check.verdict, check.reason, check.fits], ['differs', 'no-count-fits', []]);
  assert.match(check.words.en, /weigh one copy/);
});

test('the check says when it cannot decide: a large pile, no weight on record, more than the scale takes', () => {
  const large = pileCheck({ pileGrams: 4500, copyGrams: 150, counted: 30 });
  assert.deepEqual([large.verdict, large.reason, large.fits], ['cannot-decide', 'pile-too-large', [30, 31]]);
  assert.match(large.words.en, /too large for its weight to tell 30 from 31/);
  assert.equal(pileCheck({ pileGrams: 900, copyGrams: undefined, counted: 4 }).reason, 'no-weight');
  assert.equal(pileCheck({ pileGrams: 6200, copyGrams: 300, counted: 20 }).reason, 'over-scale');
  assert.equal(pileCheck({ pileGrams: 0, copyGrams: 300, counted: 20 }).reason, 'no-pile');
});

test('the tolerance comes from the scale and from the book: a truer scale and evener books decide more', () => {
  const pile = { pileGrams: 4500, copyGrams: 150, counted: 30 };
  assert.equal(pileCheck({ ...pile, scaleGrams: 1, spread: 0.005 }).verdict, 'agrees');
  assert.equal(pileCheck({ pileGrams: 1800, copyGrams: 150, counted: 12, scaleGrams: 5, spread: 0.05 }).verdict, 'cannot-decide');
});
