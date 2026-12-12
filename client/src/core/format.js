// Dates and times for display, always in Bangladesh time (UTC+6, no daylight
// saving). Lists show "Sat 21 Nov"; documents show "21 Nov 2026".

import { localDigits, t } from './i18n.js';
import { groupDigits } from '../../../shared/lib/messages.js';
import { latinDigits } from '../../../shared/lib/digits.js';
import { hoursText, timeText } from '../../../shared/lib/clock.js';

// A typed figure as the server reads it: Bangla digits and thousands
// commas are fine; anything else is 0.
export function num(value) {
  const n = Number(latinDigits(String(value ?? '')).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

const DHAKA_OFFSET_MS = 6 * 3600000;
const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
const MONTHS = [
  'date.mon.jan', 'date.mon.feb', 'date.mon.mar', 'date.mon.apr', 'date.mon.may', 'date.mon.jun',
  'date.mon.jul', 'date.mon.aug', 'date.mon.sep', 'date.mon.oct', 'date.mon.nov', 'date.mon.dec',
];

// A time, a date or an amount stays whole: a line never breaks inside it.
const whole = (text) => text.replace(/ /g, '\u00a0');

// "6:30 pm" or "সন্ধ্যা ৬:৩০" from a stored "HH:MM" (shared/lib/clock.js).
export function clock(hhmm) {
  return whole(localDigits(timeText(t, hhmm)));
}

// "9:00 am – 5:00 pm", "6:30 – 9:00 pm" from two stored times.
export function hours(start, end) {
  return whole(localDigits(hoursText(t, start, end)));
}

function parts(iso) {
  const d = new Date(Date.parse(iso) + DHAKA_OFFSET_MS);
  return {
    wd: t(WEEKDAYS[d.getUTCDay()]),
    day: d.getUTCDate(),
    mon: t(MONTHS[d.getUTCMonth()]),
    year: d.getUTCFullYear(),
    time: clock(`${d.getUTCHours()}:${d.getUTCMinutes()}`),
  };
}

export function dateTime(iso) {
  if (!iso) return '';
  const p = parts(iso);
  return whole(t('date.long_time', p)).replace(',\u00a0', ', ');
}

export function dateShortTime(iso) {
  if (!iso) return '';
  const p = parts(iso);
  return whole(t('date.short_time', p)).replace(',\u00a0', ', ');
}

// "10:02 am", Bangladesh time.
export function timeOf(iso) {
  return iso ? parts(iso).time : '';
}

// "7 h 18 min", or "18 min" under an hour, from minutes.
export function duration(minutes) {
  const h = Math.floor(minutes / 60);
  return whole(h ? t('date.duration', { h, m: minutes % 60 }) : t('date.minutes', { m: minutes }));
}

// "Tue 1 Dec"; a date in another year shows it: "Fri 1 Dec 2028".
export function dateShort(iso, withYear = false) {
  if (!iso) return '';
  const p = parts(iso);
  return whole(t(!withYear && p.year === parts(new Date().toISOString()).year ? 'date.short' : 'date.short_year', p));
}

// "1 Dec 2028": a date on a document or card.
export function dateDoc(iso) {
  return iso ? whole(t('date.doc', parts(iso))) : '';
}

function grouped(abs) {
  const whole = Math.trunc(abs);
  const cents = Math.round((abs - whole) * 100);
  return localDigits(groupDigits(whole) + (cents ? `.${String(cents).padStart(2, '0')}` : ''));
}

// "Tk 1,250" or "১,২৫০ টাকা"; paisa shown only when there are any.
export function money(amount) {
  const abs = Math.abs(Math.round(amount));
  return whole(t(amount < 0 ? 'money.amount_negative' : 'money.amount', { amount: grouped(abs) }));
}

// An amount in a table column: "1,250", "−1,250", or "–" for none.
export function figure(amount) {
  const abs = Math.abs(Math.round(amount * 100)) / 100;
  if (!abs) return '–';
  return `${amount < 0 ? '−' : ''}${grouped(abs)}`;
}

// A bare number (copies, days, people) in the person's own digits.
export const count = (n) => localDigits(String(n));

// "Nov 2026" from "2026-11".
export function monthLabel(month) {
  return whole(t('date.month_year', { mon: t(MONTHS[Number(month.slice(5, 7)) - 1]), year: localDigits(month.slice(0, 4)) }));
}

// Today's date in Bangladesh, as YYYY-MM-DD.
export function today() {
  return new Date(Date.now() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}
