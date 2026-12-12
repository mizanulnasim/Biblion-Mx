// The shareholders' daily warnings email on the real server bundle: sent
// once a day after closing, only to shareholders who gave an address and
// left it on, only with something to say, in their language.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// The shop "closes" at 00:01 and the email goes straight after, so it is
// due for yesterday whenever the test runs.
// The daily warnings emails (the hourly notifications email is separate).
const daily = (s) => s.state.mails.filter((m) => !/notification|নোটিফিকেশন/.test(m.subject));

function shopWithEmail() {
  const s = shop();
  // Midday (Dhaka) today: a run around midnight must not change which day is "yesterday" half-way.
  s.state.now = Date.parse(`${today()}T12:00:00+06:00`);
  setSettings(s, 'attendance', { 'attendance.shop_open': '00:00', 'attendance.shop_close': '00:01', 'notify.after_close_min': 0 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -30) });
  return s;
}

test('sent once for yesterday: no shift, not closed, an entry waiting', () => {
  const s = shopWithEmail();
  // A manager may turn email on, but the daily warnings go to shareholders.
  assert.equal(s.call(s.manager, 'me.notify', { email: 'boss@example.com', enabled: true }).data.status, 'saved');
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  // A manager's entry over the limit waits for a shareholder.
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk });
  s.server.job();
  assert.equal(daily(s).length, 1);
  const [mail] = daily(s);
  assert.equal(mail.to, 'owner@example.com');
  assert.match(mail.body, /No daily shift was entered for/);
  assert.match(mail.body, /isn't closed yet/);
  assert.match(mail.body, /1 money entry waits for your approval/);
  assert.match(mail.subject, /3 things need you/);
  // The same day is never sent twice; the next run sends today's.
  s.server.job();
  assert.equal(daily(s).length, 2);
  s.server.job();
  assert.equal(daily(s).length, 2);
});

test('nothing to say, turned off, or no address: no email; Bangla for a Bangla reader', () => {
  const s = shopWithEmail();
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), 5) });
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  s.server.job();
  assert.equal(daily(s).length, 0);
  // Something to say, but the email is turned off.
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk });
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: false });
  s.server.job();
  assert.equal(daily(s).length, 0);
  s.call(s.owner, 'me.settings', { lang: 'bn' });
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  s.state.props.DAILY_EMAIL_DAY = '';
  s.server.job();
  assert.match(daily(s)[0].body, /আপনার অনুমোদনের অপেক্ষায়/);
});

test('the weekly digest: Saturday morning, once, to every shareholder, by email when on', () => {
  const s = shop();
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  const job = () => s.server.job().weekly_digest;
  // Friday: nothing; Saturday 08:00: not yet; 09:30: sent, once.
  s.state.now = Date.parse('2026-12-11T10:00:00+06:00');
  assert.equal(job(), 0);
  s.state.now = Date.parse('2026-12-12T08:00:00+06:00');
  assert.equal(job(), 0);
  s.state.now = Date.parse('2026-12-12T09:30:00+06:00');
  const before = s.state.mails.length;
  assert.equal(job(), 2);
  assert.equal(job(), 0);
  const mail = s.state.mails.slice(before).find((m) => m.to === 'owner@example.com');
  assert.match(mail.subject, /the week to/);
  assert.match(mail.body, /Profit so far this month/);
});
