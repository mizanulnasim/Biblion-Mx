import test from 'node:test';
import assert from 'node:assert/strict';
import { closeMatcher, matcher } from '../../shared/lib/search.js';

test('an empty search matches everything (no matcher)', () => {
  assert.equal(matcher(''), null);
  assert.equal(matcher('   '), null);
});

test('words of 3+ characters match anywhere, all words must match', () => {
  const m = matcher('pay rah');
  assert.equal(m('Salary payment to Rahim'), true);
  assert.equal(m('Salary payment to Karim'), false);
});

test('short words match whole words only', () => {
  const m = matcher('tk 50');
  assert.equal(m('Paid tk 50 cash'), true);
  assert.equal(m('Paid tka 500 cash'), false);
});

test('an ISO date is one word', () => {
  const m = matcher('2026-11-21');
  assert.equal(m('entry 2026-11-21 cash'), true);
  assert.equal(m('entry 2026-11-22 cash'), false);
});

test('Bangla digits are read as numbers, in the query and in the text', () => {
  assert.equal(matcher('৫০০')('Tk 500'), true);
  assert.equal(matcher('500')('টাকা ৫০০'), true);
});

test('an amount typed with thousands commas finds the figure, in either digits', () => {
  assert.equal(matcher('3,250')('expense 3250 Cash drawer'), true);
  assert.equal(matcher('৩,২৫০')('expense 3250 Cash drawer'), true);
  assert.equal(matcher('1,25,000')('income 125000'), true);
  assert.equal(matcher('3,250')('expense 250 for 3 jars'), false);
});

test('Bangla vowel signs are part of words', () => {
  assert.equal(matcher('বই')('নতুন বই এসেছে'), true);
  assert.equal(matcher('বই')('বইয়ের দোকান'), false);
});

test('a date typed as the app shows it is read as that date', () => {
  assert.equal(matcher('5 Nov 2026')('entry 2026-11-05 cash'), true);
  assert.equal(matcher('৫ নভে ২০২৬')('entry 2026-11-05 cash'), true);
  assert.equal(matcher('Thu 5 November 2026 rent')('rent 2026-11-05'), true);
  assert.equal(matcher('5 Nov 2026')('entry 2026-11-06 cash'), false);
  // Without a year: that day of any year.
  assert.equal(matcher('thu 5 nov')('entry 2025-11-05'), true);
  assert.equal(matcher('5 nov')('entry 2026-11-15'), false);
  // Not a month: left as typed.
  assert.equal(matcher('3 marbles 2026')('3 marbles 2026'), true);
});

test('a small spelling mistake in a name is forgiven: one from 4 letters, two from 8', () => {
  assert.equal(closeMatcher('rahmna')('Abdur Rahman'), true);
  assert.equal(closeMatcher('rahmn')('Rahman'), true);
  assert.equal(closeMatcher('rxhmxn')('Rahman'), false);
  assert.equal(closeMatcher('bibhutibhusn bandopadhay')('Bibhutibhushan Bandyopadhyay'), true);
  assert.equal(closeMatcher('রহমন')('আব্দুর রহমান'), true);
  // Every word must still be found; a number only as typed.
  assert.equal(closeMatcher('rahmna 2026')('Rahman'), false);
  assert.equal(closeMatcher('rahmna 2026')('Rahman 2026'), true);
  // Nothing to forgive in short words, numbers and codes.
  for (const q of ['ram', '3250', '01711000000', 'tk 7781', 'a1b2c3']) assert.equal(closeMatcher(q), null, q);
});
