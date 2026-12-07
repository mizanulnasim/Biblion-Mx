// Times on the pages: a stored "HH:MM" and an ISO moment both read on a
// 12-hour clock, in Bangladesh time, in the person's language.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLocale } from '../../tools/build.mjs';

const files = { en: loadLocale('en'), bn: loadLocale('bn') };
globalThis.window = { BIBLION_BUILD: { locales: { en: 'en', bn: 'bn' } } };
globalThis.document = { documentElement: {}, body: { classList: { toggle() {} } } };
globalThis.fetch = async (name) => ({ ok: true, json: async () => ({ ...files[name] }) });

const { loadLang } = await import('../../client/src/core/i18n.js');
const format = await import('../../client/src/core/format.js');

// The pages keep a time or a date on one line, so its spaces do not break.
const plain = (fn) => (...args) => format[fn](...args).replace(/\u00a0/g, ' ');
const [clock, dateShortTime, dateTime, hours, timeOf] = ['clock', 'dateShortTime', 'dateTime', 'hours', 'timeOf'].map(plain);

test('English: a stored time, hours, and a moment', async () => {
  await loadLang('en');
  assert.deepEqual([clock('00:15'), clock('12:00'), clock('18:39'), clock('')], ['12:15 am', '12:00 pm', '6:39 pm', '']);
  assert.deepEqual([hours('09:00', '17:00'), hours('18:30', '21:00')], ['9:00 am – 5:00 pm', '6:30 – 9:00 pm']);
  assert.equal(timeOf('2026-12-03T12:39:10.000Z'), '6:39 pm');
  assert.equal(timeOf('2026-12-03T18:00:00.000Z'), '12:00 am');
  assert.equal(dateShortTime('2026-12-03T03:05:00.000Z'), 'Thu 3 Dec, 9:05 am');
  assert.equal(dateTime('2026-12-03T06:00:00.000Z'), '3 Dec 2026, 12:00 pm');
});

test('a time never breaks across two lines', async () => {
  await loadLang('en');
  assert.equal(format.hours('09:00', '17:00'), '9:00\u00a0am\u00a0–\u00a05:00\u00a0pm');
  assert.equal(format.dateShortTime('2026-12-03T03:05:00.000Z'), 'Thu\u00a03\u00a0Dec, 9:05\u00a0am');
});

test('Bangla: the part of the day and Bangla digits', async () => {
  await loadLang('bn');
  assert.deepEqual([clock('09:00'), clock('18:30'), clock('00:15')], ['সকাল ৯:০০', 'সন্ধ্যা ৬:৩০', 'রাত ১২:১৫']);
  assert.equal(hours('18:30', '21:00'), 'সন্ধ্যা ৬:৩০ – রাত ৯:০০');
  assert.equal(timeOf('2026-12-03T12:39:10.000Z'), 'সন্ধ্যা ৬:৩৯');
  assert.match(dateShortTime('2026-12-03T03:05:00.000Z'), /, সকাল ৯:০৫$/);
});
