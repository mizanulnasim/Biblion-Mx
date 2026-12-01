// Customers, membership cards and loyalty free drinks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

test('a customer is kept once by mobile, in its 11-digit form; staff can\'t look customers up', () => {
  const s = shop();
  const r = s.call(s.manager, 'customers.save', { name: 'Nadia', mobile: '+880 1711-222333', email: 'nadia@example.com' }).data;
  assert.equal(r.status, 'saved');
  assert.equal(s.call(s.manager, 'customers.get', { id: r.record_id }).data.mobile, '01711222333');
  assert.equal(s.call(s.manager, 'customers.save', { name: 'Someone', mobile: '01711222333' }).data.error.fields.mobile.code, 'val.mobile_taken');
  assert.equal(s.call(s.manager, 'customers.save', { name: 'Bad', mobile: '12345' }).data.error.fields.mobile.code, 'val.mobile');
  assert.equal(s.call(s.manager, 'customers.list', { q: '222333' }).data.items[0].name, 'Nadia');
  assert.equal(s.call(s.staff, 'customers.list', {}).error.code, 'FORBIDDEN');
});

test('membership cards: paper numbers once each, two years, renewed from expiry or from today once lapsed; ending soon listed', () => {
  const s = shop();
  const a = s.call(s.manager, 'customers.save', { name: 'Arif', mobile: '01811000001' }).data.record_id;
  const b = s.call(s.manager, 'customers.save', { name: 'Bina', mobile: '01811000002' }).data.record_id;
  assert.equal(s.call(s.manager, 'members.next').data.number, 1);
  const card = s.call(s.manager, 'members.add', { customer_id: a, number: 106, issued_on: shift(today, -720) }).data;
  assert.equal(card.data.expires_on, `${Number(shift(today, -720).slice(0, 4)) + 2}${shift(today, -720).slice(4)}`);
  assert.equal(s.call(s.manager, 'members.add', { customer_id: b, number: 106 }).data.error.fields.number.code, 'val.number_taken');
  assert.equal(s.call(s.manager, 'members.next').data.number, 107);
  // Issued 720 days ago, it ends within 30 days.
  assert.deepEqual(s.call(s.manager, 'customers.list', { tab: 'members', state: 'ending' }).data.items.map((c) => c.name), ['Arif']);
  const renewed = s.call(s.manager, 'members.renew', { id: card.record_id }).data.data.expires_on;
  assert.equal(renewed, `${Number(card.data.expires_on.slice(0, 4)) + 2}${card.data.expires_on.slice(4)}`);
  // A lapsed card renews from the day of renewal.
  const old = s.call(s.manager, 'members.add', { customer_id: b, number: 7, issued_on: shift(today, -800) }).data;
  assert.equal(s.call(s.manager, 'members.renew', { id: old.record_id }).data.data.expires_on, `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`);
  const history = s.call(s.manager, 'customers.get', { id: a }).data.history.map((h) => h.what);
  assert.deepEqual(history, ['renewed', 'issued']);
});

test('loyalty: one free drink per full card; a second the same day is asked about; a mistaken one cancelled', () => {
  const s = shop();
  const c = s.call(s.manager, 'customers.save', { name: 'Rumi', mobile: '01911000003' }).data.record_id;
  assert.equal(s.call(s.manager, 'loyalty.free', { customer_id: c }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'loyalty.free', { customer_id: c }).data.error.fields.confirm_same_day.code, 'val.free_same_day');
  const second = s.call(s.manager, 'loyalty.free', { customer_id: c, confirm_same_day: true }).data.record_id;
  assert.deepEqual(s.call(s.manager, 'customers.get', { id: c }).data.loyalty, { free: 2, last: today, bought: 20 });
  s.call(s.manager, 'loyalty.cancel', { id: second, reason: 'Typed twice' });
  const got = s.call(s.manager, 'customers.get', { id: c }).data;
  assert.equal(got.loyalty.free, 1);
  assert.ok(got.history.some((h) => h.what === 'free_cancelled' && h.reason === 'Typed twice'));
  assert.equal(s.call(s.manager, 'customers.list', { tab: 'loyalty' }).data.counts.loyalty, 1);
});
