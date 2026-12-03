// A time of day on a 12-hour clock, in English and Bangla: the shared
// helper, and the server's own use of it (emails, reports, notifications).

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLocale } from '../../tools/build.mjs';
import { formatMessage } from '../../shared/lib/messages.js';
import { hoursText, timeText } from '../../shared/lib/clock.js';

const locales = { en: loadLocale('en'), bn: loadLocale('bn') };
globalThis.BIBLION_LOCALES = locales;
const server = await import('../../server/kernel/i18n.js');

const say = (lang) => (id, params) => formatMessage(lang, locales[lang][id], params);
const en = (hhmm) => timeText(say('en'), hhmm);
const bn = (hhmm) => server.timeText('bn', hhmm);

test('one time in English: am and pm in small letters, no leading zero', () => {
  assert.deepEqual(['00:00', '00:15', '09:00', '11:59', '12:00', '12:15', '13:05', '18:30', '23:59'].map(en),
    ['12:00 am', '12:15 am', '9:00 am', '11:59 am', '12:00 pm', '12:15 pm', '1:05 pm', '6:30 pm', '11:59 pm']);
});

test('one time in Bangla: the part of the day first, then Bangla digits', () => {
  assert.deepEqual(['00:15', '04:30', '09:00', '12:00', '14:59', '15:00', '18:30', '20:00', '23:30'].map(bn),
    ['রাত ১২:১৫', 'ভোর ৪:৩০', 'সকাল ৯:০০', 'দুপুর ১২:০০', 'দুপুর ২:৫৯', 'বিকেল ৩:০০', 'সন্ধ্যা ৬:৩০', 'রাত ৮:০০', 'রাত ১১:৩০']);
});

test('no time gives nothing; a time without its leading zeros reads the same', () => {
  assert.deepEqual([en(''), en(null), en('9:5'), en('0:0')], ['', '', '9:05 am', '12:00 am']);
});

test('hours across am and pm name both; within one, am or pm is said once', () => {
  const hours = (a, b) => hoursText(say('en'), a, b);
  assert.equal(hours('09:00', '17:00'), '9:00 am – 5:00 pm');
  assert.equal(hours('18:30', '21:00'), '6:30 – 9:00 pm');
  assert.equal(hours('07:00', '11:30'), '7:00 – 11:30 am');
  assert.equal(hours('11:00', '12:00'), '11:00 am – 12:00 pm');
  assert.equal(hours('12:00', '15:00'), '12:00 – 3:00 pm');
  assert.equal(hours('22:00', '00:30'), '10:00 pm – 12:30 am');
});

test('hours in Bangla: each part of the day, once where both share it', () => {
  assert.equal(server.hoursText('bn', '18:30', '21:00'), 'সন্ধ্যা ৬:৩০ – রাত ৯:০০');
  assert.equal(server.hoursText('bn', '09:00', '17:00'), 'সকাল ৯:০০ – বিকেল ৫:০০');
  assert.equal(server.hoursText('bn', '18:00', '19:30'), 'সন্ধ্যা ৬:০০ – ৭:৩০');
  assert.equal(server.hoursText('bn', '22:00', '00:30'), 'রাত ১০:০০ – ১২:৩০');
});

test('the server writes a moment in Bangladesh time, and the times in a stored message', () => {
  assert.equal(server.whenText('en', '2026-12-03T12:39:00.000Z'), 'Thu 3 Dec, 6:39 pm');
  assert.equal(server.whenText('en', '2026-12-03T18:05:00.000Z'), 'Fri 4 Dec, 12:05 am');
  assert.equal(server.messageText('en', { t: 'msg.task_due', p: { title: 'Dust the shelves', date: { d: '2026-12-03' }, time: '15:00' } }), 'Your task “Dust the shelves” is due Thu 3 Dec at 3:00 pm.');
  // A name or a code is never read as a time.
  assert.equal(server.messageText('en', { t: 'ntf.done_by', p: { name: 'Room 12:30b' } }), server.text('en', 'ntf.done_by', { name: 'Room 12:30b' }));
  assert.equal(server.messageText('en', { t: 'ntf.outside_hours', p: { name: 'Mitu', date: { d: '2026-12-03' }, start: '07:00', end: '13:00' } }), 'Mitu: a shift 7:00 am – 1:00 pm on Thu 3 Dec is outside opening hours');
  assert.match(server.messageText('bn', { t: 'ntf.outside_hours', p: { name: 'Mitu', date: { d: '2026-12-03' }, start: '07:00', end: '13:00' } }), / সকাল ৭:০০ – দুপুর ১:০০ শিফটটি /);
});
