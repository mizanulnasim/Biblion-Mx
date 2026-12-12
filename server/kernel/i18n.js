// Message text on the server, for emails, in a person's language. The
// build puts the messages in the server bundle as BIBLION_LOCALES.

import { digitsFor, formatMessage, groupDigits } from '../../shared/lib/messages.js';
import { KINDS } from '../../shared/money/kinds.js';
import { TIME, hoursText as hoursSaid, timeText as timeSaid } from '../../shared/lib/clock.js';

const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
const MONTHS = [
  'date.mon.jan', 'date.mon.feb', 'date.mon.mar', 'date.mon.apr', 'date.mon.may', 'date.mon.jun',
  'date.mon.jul', 'date.mon.aug', 'date.mon.sep', 'date.mon.oct', 'date.mon.nov', 'date.mon.dec',
];

export function text(lang, id, params = {}) {
  const messages = (globalThis.BIBLION_LOCALES || {})[lang] || {};
  return id in messages ? formatMessage(lang, messages[id], params) : id;
}

// "Sat 12 Dec" from "2026-12-12".
export function dayText(lang, date) {
  const d = new Date(`${date}T00:00:00Z`);
  return text(lang, 'date.short', { wd: text(lang, WEEKDAYS[d.getUTCDay()]), day: d.getUTCDate(), mon: text(lang, MONTHS[d.getUTCMonth()]) });
}

// "Sat 12 Dec 2026" from "2026-12-12".
export function dayYearText(lang, date) {
  const d = new Date(`${date}T00:00:00Z`);
  return text(lang, 'date.short_year', { wd: text(lang, WEEKDAYS[d.getUTCDay()]), day: d.getUTCDate(), mon: text(lang, MONTHS[d.getUTCMonth()]), year: d.getUTCFullYear() });
}

// "30 Jun 2027" from "2027-06-30".
export function dateText(lang, date) {
  const d = new Date(`${date}T00:00:00Z`);
  return text(lang, 'date.doc', { day: d.getUTCDate(), mon: text(lang, MONTHS[d.getUTCMonth()]), year: d.getUTCFullYear() });
}

// An amount in a table column: "1,250", "−1,250", or "–" for none.
export function figureText(lang, amount) {
  const abs = Math.abs(Math.round(amount * 100)) / 100;
  if (!abs) return '–';
  const whole = Math.trunc(abs);
  const cents = Math.round((abs - whole) * 100);
  return `${amount < 0 ? '−' : ''}${digitsFor(lang, groupDigits(whole) + (cents ? `.${String(cents).padStart(2, '0')}` : ''))}`;
}

// "Tk 1,250" or "১,২৫০ টাকা".
export function moneyText(lang, amount) {
  const abs = Math.abs(Math.round(amount * 100)) / 100;
  const whole = Math.trunc(abs);
  const cents = Math.round((abs - whole) * 100);
  const figures = digitsFor(lang, groupDigits(whole) + (cents ? `.${String(cents).padStart(2, '0')}` : ''));
  return text(lang, amount < 0 ? 'money.amount_negative' : 'money.amount', { amount: figures });
}

// "November 2026" from "2026-11".
export function monthText(lang, month) {
  return text(lang, 'date.month_year', { mon: text(lang, MONTHS[Number(month.slice(5, 7)) - 1]), year: digitsFor(lang, month.slice(0, 4)) });
}

// A stored message ({t, p}) in a language: a param {d: date}, {m: amount},
// {mo: month} or {k: money kind} is written out, and a stored time of day
// ("18:30") is said on a 12-hour clock.
export function messageText(lang, message) {
  const params = {};
  for (const [k, v] of Object.entries(message.p || {})) {
    if (v && typeof v === 'object') {
      if ('d' in v) params[k] = dayText(lang, v.d);
      else if ('m' in v) params[k] = moneyText(lang, v.m);
      else if ('mo' in v) params[k] = v.mo ? monthText(lang, v.mo) : '';
      else params[k] = text(lang, KINDS[v.k].label);
    } else params[k] = TIME.test(v) ? timeText(lang, v) : v;
  }
  return text(lang, message.t, params);
}

// "6:30 pm" or "সন্ধ্যা ৬:৩০" from a stored "HH:MM" (shared/lib/clock.js).
export function timeText(lang, hhmm) {
  return digitsFor(lang, timeSaid((id, params) => text(lang, id, params), hhmm));
}

// "9:00 am – 5:00 pm", "6:30 – 9:00 pm"; "সন্ধ্যা ৬:৩০ – রাত ৯:০০".
export function hoursText(lang, start, end) {
  return digitsFor(lang, hoursSaid((id, params) => text(lang, id, params), start, end));
}

// "Sat 21 Nov, 2:05 pm" in Bangladesh time, from an ISO time.
export function whenText(lang, iso) {
  const local = new Date(Date.parse(iso) + 6 * 3600000).toISOString();
  return `${dayText(lang, local.slice(0, 10))}, ${timeText(lang, local.slice(11, 16))}`;
}
