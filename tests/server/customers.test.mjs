// Customers, membership cards and loyalty free drinks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, homeOf } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

test('a customer is kept once by mobile, in its 11-digit form; staff can\'t look customers up', () => {
  const s = shop();
  const r = s.call(s.manager, 'customers.save', { name: 'Nadia', mobile: '+880 1711-222333', email: 'nadia@example.com' }).data;
  assert.equal(r.status, 'saved');
  assert.equal(s.call(s.manager, 'customers.get', { id: r.record_id }).data.mobile, '01711222333');
  assert.equal(s.call(s.manager, 'customers.save', { name: 'Someone', mobile: '01711222333' }).data.error.fields.mobile.code, 'val.mobile_taken');
  assert.equal(s.call(s.manager, 'customers.save', { name: 'Bad', mobile: '12345' }).data.error.fields.mobile.code, 'val.mobile');
  // Every customer has a mobile; an email another customer has is asked about.
  assert.equal(s.call(s.manager, 'customers.save', { name: 'No phone' }).data.error.fields.mobile.code, 'val.required');
  assert.equal(s.call(s.manager, 'customers.save', { name: 'Rumi', mobile: '01911000009', email: 'NADIA@example.com' }).data.error.fields.email.code, 'val.email_taken');
  assert.equal(s.call(s.manager, 'customers.save', { name: 'Rumi', mobile: '01911000009', email: 'nadia@example.com', different_person: true }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'customers.list', { q: '222333' }).data.items[0].name, 'Nadia');
  assert.equal(s.call(s.staff, 'customers.list', {}).error.code, 'FORBIDDEN');
});

test('membership cards: paper numbers once each, two years, renewed from expiry or from today once lapsed; ending soon listed', () => {
  const s = shop();
  const a = s.call(s.manager, 'customers.save', { name: 'Arif', mobile: '01811000001' }).data.record_id;
  const b = s.call(s.manager, 'customers.save', { name: 'Bina', mobile: '01811000002' }).data.record_id;
  assert.equal(s.call(s.manager, 'members.next').data.number, 1);
  const card = s.call(s.manager, 'members.add', { purchase: 2500, customer_id: a, number: 106, issued_on: shift(today, -720) }).data;
  assert.equal(card.data.expires_on, `${Number(shift(today, -720).slice(0, 4)) + 2}${shift(today, -720).slice(4)}`);
  assert.equal(s.call(s.manager, 'members.add', { purchase: 2500, customer_id: b, number: 106 }).data.error.fields.number.code, 'val.number_taken');
  assert.equal(s.call(s.manager, 'members.next').data.number, 107);
  // Issued 720 days ago, it ends within 30 days.
  assert.deepEqual(s.call(s.manager, 'customers.list', { type: 'members', state: 'ending' }).data.items.map((c) => c.name), ['Arif']);
  const renewed = s.call(s.manager, 'members.renew', { id: card.record_id }).data.data.expires_on;
  assert.equal(renewed, `${Number(card.data.expires_on.slice(0, 4)) + 2}${card.data.expires_on.slice(4)}`);
  // A lapsed card renews from the day of renewal.
  const old = s.call(s.manager, 'members.add', { purchase: 2500, customer_id: b, number: 7, issued_on: shift(today, -800) }).data;
  assert.equal(s.call(s.manager, 'members.renew', { id: old.record_id }).data.data.expires_on, `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`);
  const history = s.call(s.manager, 'customers.get', { id: a }).data.history.map((h) => h.what);
  assert.deepEqual(history, ['renewed', 'issued']);
});

test('a card is given for a purchase of at least the minimum; under it only a shareholder gives it anyway; the discounts are shown', () => {
  const s = shop();
  const a = s.call(s.manager, 'customers.save', { name: 'Arif', mobile: '01811000001' }).data.record_id;
  assert.equal(s.call(s.manager, 'members.next').data.min_purchase, 2000);
  assert.equal(s.call(s.manager, 'customers.get', { id: a }).data.offers, null);
  const low = { customer_id: a, number: 9, purchase: 1500 };
  assert.deepEqual(s.call(s.manager, 'members.add', low).data.error.fields.purchase, { code: 'val.below_min_owner', params: { min: 2000 } });
  assert.equal(s.call(s.manager, 'members.add', { ...low, below_min: true }).data.error.fields.purchase.code, 'val.below_min_owner');
  assert.deepEqual(s.call(s.owner, 'members.add', low).data.error.fields.purchase, { code: 'val.below_min_purchase', params: { min: 2000 } });
  assert.equal(s.call(s.owner, 'members.add', { ...low, below_min: true }).data.status, 'saved');
  assert.deepEqual(s.call(s.manager, 'customers.get', { id: a }).data.offers, { books: 5, food: 7, drinks: 10 });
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
  assert.equal(s.call(s.manager, 'customers.list', { type: 'loyalty' }).data.types.find((x) => x.id === 'loyalty').count, 1);
});

test('bookings: a clash is flagged; deposit and the rest come in as other income; a cancelled one refunds as an expense; upcoming on everyone\'s Home', () => {
  const s = shop();
  const date = shift(today, 3);
  const c = s.call(s.manager, 'customers.save', { name: 'Book club', mobile: '01711000099' }).data.record_id;
  const a = s.call(s.manager, 'bookings.save', { date, start: '16:00', end: '18:00', title: 'Poetry evening', phone: '01711-000099', people: 30, fee: 5000, deposit: 2000 }).data;
  assert.deepEqual(a.data.clashes, []);
  const b = s.call(s.manager, 'bookings.save', { date, start: '17:30', end: '19:00', title: 'Book launch', fee: 3000, deposit: 1000 }).data;
  assert.deepEqual(b.data.clashes, ['EV-0001']);
  assert.equal(s.call(s.manager, 'customers.get', { id: c }).data.bookings[0].title, 'Poetry evening');
  // Staff see when and what, not who or how much.
  const seen = s.call(s.staff, 'bookings.list', {}).data.items[0];
  assert.deepEqual([seen.title, seen.fee, seen.phone], ['Poetry evening', undefined, undefined]);
  assert.equal(homeOf(s, s.staff).running.bookings_week, 2);
  assert.equal(s.call(s.manager, 'bookings.confirm', { id: a.record_id }).data.error.fields.account_id.code, 'val.required');
  const dep = s.call(s.manager, 'bookings.confirm', { id: a.record_id, account_id: s.ids.cash }).data.data.entry_id;
  assert.equal(s.call(s.owner, 'money.get', { id: dep }).data.entry.amount, 2000);
  const rest = s.call(s.manager, 'bookings.done', { id: a.record_id, account_id: s.ids.cash }).data.data;
  assert.equal(rest.amount, 3000);
  s.call(s.manager, 'bookings.confirm', { id: b.record_id, account_id: s.ids.cash });
  assert.equal(s.call(s.manager, 'bookings.cancel', { id: b.record_id, reason: 'Author ill', refund: 1000, account_id: s.ids.cash }).data.status, 'saved');
  const earlier = s.call(s.manager, 'bookings.list', { when: 'earlier' }).data.items.map((x) => x.status).sort();
  assert.deepEqual(earlier, ['cancelled', 'done']);
  assert.equal(s.call(s.staff, 'bookings.save', { date, start: '10:00', end: '11:00', title: 'X' }).error.code, 'FORBIDDEN');
});

test('the list downloads as PDF and Excel (members and loyalty sheets), kept as sensitive for those who see customers', () => {
  const s = shop();
  const c = s.call(s.manager, 'customers.save', { name: 'Arif', mobile: '01811000001' }).data.record_id;
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: c, number: 5 });
  s.call(s.manager, 'loyalty.free', { customer_id: c });
  const r = s.call(s.manager, 'customers.export', {}).data;
  assert.equal(r.status, 'saved');
  assert.equal(s.call(s.manager, 'files.get', { id: r.data.xlsx }).data.name.endsWith('.xlsx'), true);
  assert.equal(s.call(s.staff, 'files.get', { id: r.data.pdf }).error.code, 'NOT_FOUND');
  // The PDF's page carries the app's own fonts; the Bangla pair only where Bangla is written.
  const faces = () => Object.values(s.state.files).filter((f) => f.name.endsWith('.pdf')).map((f) => [...Buffer.from(f.data, 'base64').toString('utf8')
    .matchAll(/@font-face \{ font-family: '([^']+)'; font-weight: (\w+); src: url\(data:font\/woff;base64,[A-Za-z0-9+/=]{1000,}\)/g)].map((m) => `${m[1]} ${m[2]}`).join(', '));
  assert.deepEqual(faces(), ['Roboto Mono normal, Barlow normal, Barlow bold']);
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: s.call(s.manager, 'customers.save', { name: 'নাদিয়া ইসলাম', mobile: '01811000002' }).data.record_id, number: 6 });
  s.call(s.manager, 'customers.export', {});
  assert.deepEqual(faces().sort().pop(), 'Roboto Mono normal, Barlow normal, Barlow bold, Anek Bangla normal, Anek Bangla bold');
  assert.equal(s.call(s.staff, 'customers.export', {}).error.code, 'FORBIDDEN');
});
