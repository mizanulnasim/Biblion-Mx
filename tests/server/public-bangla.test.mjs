// The customer page in Bangla: the shop's Bangla name and address, an event
// type's Bangla name and an event's Bangla title, place and description
// reach the page, the ticket and the emails (the English where none is
// written); a bKash or bank registration is answered at once; a refused
// registration names the field at fault.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BKASH, setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const LATIN = /[A-Za-z]/;

function open() {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  return s;
}

function evening(s, more = {}, type = {}) {
  const typeId = s.call(s.manager, 'event_types.save', { name: 'Poetry evening', price: 150, capacity: 30, status: 'active', tasks: [], ...type }).data.record_id;
  return s.call(s.manager, 'shop_events.save', { type_id: typeId, title: 'Winter poems', venue: 'First floor', description: 'A made-up evening.', date: shift(today, 7), start: '18:30', end: '21:00', capacity: 20, price: 150, publish: true, ...BKASH, ...more }).data.record_id;
}

const BANGLA = { title_bn: 'শীতের কবিতা', venue_bn: 'দোতলা', description_bn: 'একটি বানানো সন্ধ্যা।' };
const register = (s, ev, fields = {}) => s.call(null, 'public.register', { event_id: ev, name: 'রিনা', phone: '01711222333', email: 'rina@example.com', lang: 'bn', method: 'bkash', txn_id: '8N7A6B5C4D', seats: 2, ...fields }).data;

test('The shop\'s Bangla name and address, a type\'s Bangla name and an event\'s Bangla words reach the customer page; the English stays where none is written', () => {
  const s = open();
  const plain = evening(s);
  // To start with: the shop's Bangla name is বিবলিওন; nothing else is in Bangla.
  const before = s.call(null, 'public.event', { id: plain }).data;
  assert.deepEqual([before.shop.name, before.shop.name_bn, before.shop.address_bn], ['Biblion', 'বিবলিওন', '']);
  assert.deepEqual([before.event.title, before.event.title_bn, before.event.type, before.event.type_bn, before.event.venue_bn, before.event.description_bn], ['Winter poems', '', 'Poetry evening', '', '', '']);
  setSettings(s, 'shop', { 'shop.address_bn': 'মিরপুর, ঢাকা' });
  const ev = evening(s, { ...BANGLA, date: shift(today, 8) }, { name: 'Recital', name_bn: 'কবিতার আসর' });
  const page = s.call(null, 'public.event', { id: ev }).data;
  assert.deepEqual([page.event.title, page.event.title_bn, page.event.venue, page.event.venue_bn, page.event.description, page.event.description_bn],
    ['Winter poems', 'শীতের কবিতা', 'First floor', 'দোতলা', 'A made-up evening.', 'একটি বানানো সন্ধ্যা।']);
  assert.deepEqual([page.event.type, page.event.type_bn, page.shop.address_bn], ['Recital', 'কবিতার আসর', 'মিরপুর, ঢাকা']);
  const listed = s.call(null, 'public.events').data;
  assert.deepEqual(listed.items.map((e) => [e.title_bn, e.type_bn]), [['', ''], ['শীতের কবিতা', 'কবিতার আসর']]);
  assert.equal(listed.shop.tagline_bn, 'বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র');
  // Those who run events see and can change the Bangla words; the list finds an event by them.
  const got = s.call(s.manager, 'shop_events.get', { id: ev }).data;
  assert.deepEqual([got.title_bn, got.venue_bn, got.description_bn, got.type_bn], ['শীতের কবিতা', 'দোতলা', 'একটি বানানো সন্ধ্যা।', 'কবিতার আসর']);
  assert.deepEqual(s.call(s.manager, 'shop_events.list', { q: 'শীতের' }).data.items.map((e) => e.id), [ev]);
  assert.equal(s.call(s.manager, 'meta.get').data.shop.name_bn, 'বিবলিওন');
});

test('A bKash registration is answered at once, in the page\'s language: not the ticket, nothing confirmed; the ticket comes when the payment is checked', () => {
  const s = open();
  setSettings(s, 'shop', { 'shop.address_bn': 'মিরপুর, ঢাকা', 'shop.phone': '' });
  const ev = evening(s, BANGLA, { name_bn: 'কবিতার আসর' });
  const r = register(s, ev);
  assert.deepEqual([r.status, r.data.status], ['saved', 'pending']);
  assert.equal(s.state.mails.length, 1);
  const got = s.state.mails[0];
  assert.equal(got.to, 'rina@example.com');
  // Owner's choice, 4 Dec 2026: "Registration received (not a ticket)", and
  // the hours are the hold's own (Setup: 24).
  assert.equal(got.subject, 'রেজিস্ট্রেশন পেয়েছি: শীতের কবিতা (এটি টিকিট নয়)');
  // One opening sentence, then the card's facts, each once, then the one closing line and the foot (owner's choice, 4 Dec 2026).
  const shown = `${r.data.code.slice(0, 4)} ${r.data.code.slice(4)}`;
  assert.match(got.body, new RegExp(`^রিনা, আপনার রেজিস্ট্রেশন পেয়েছি।\\n\\nকবিতার আসর: শীতের কবিতা\\nএটি টিকিট নয়\\nতারিখ: .*\\nসিট: ২টি সিট\\nপেমেন্ট: বিকাশ · ৩০০ টাকা\\nট্রানজেকশন আইডি: 8N7A6B5C4D\\nরেফারেন্স: ${shown}\\n\\nপেমেন্ট মিলিয়ে দেখে ২৪ ঘণ্টার মধ্যে আপনার টিকিট ইমেইলে পাঠিয়ে দেব।\\n\\nআপনার রেজিস্ট্রেশন দেখুন: \\S+\\n\\nবিবলিওন · বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র · মিরপুর, ঢাকা · biblion\\.bacc@gmail\\.com\\n$`));
  assert.ok(!/কনফার্ম|confirm/i.test(`${got.subject}${got.body}`));
  // The same email as HTML, with the plain text beside it.
  assert.match(got.htmlBody, /এটি টিকিট নয়/);
  // All in Bangla, but for the customer's own code and transaction ID, the registration's link and the shop's email address.
  assert.ok(!LATIN.test(`${got.subject}${got.body}`.replace(/\S+#\/t\/\S+/, '').replace(shown, '').replace('8N7A6B5C4D', '').replace('biblion.bacc@gmail.com', '')), got.body);
  // Checked by a manager: one more email, the ticket, as before; no second copy of the first.
  assert.equal(s.call(s.manager, 'registrations.paid', { id: r.record_id, account_id: s.ids.bkash }).data.status, 'saved');
  assert.equal(s.state.mails.length, 2);
  const ticket = s.state.mails[1];
  assert.match(ticket.subject, /^আপনার টিকিট: শীতের কবিতা, /);
  assert.match(ticket.body, /^রিনা, আপনার টিকিট তৈরি। ইভেন্টে ঢোকার সময় এটি দেখালেই হবে।\n\nকবিতার আসর: শীতের কবিতা\nতারিখ: .*\nসময়: সন্ধ্যা ৬:৩০ – রাত ৯:০০\nস্থান: দোতলা, মিরপুর, ঢাকা\n/);
  assert.match(ticket.body, /পেমেন্ট পেয়েছি · ৩০০ টাকা/);
  assert.ok(!/কনফার্ম|confirm/i.test(`${ticket.subject}${ticket.body}${ticket.htmlBody}`));
  for (const words of ['কবিতার আসর', 'শীতের কবিতা', 'দোতলা', 'মিরপুর, ঢাকা']) assert.ok(ticket.htmlBody.includes(words), words);
  for (const english of ['Poetry evening', 'Winter poems', 'First floor', 'Mirpur']) assert.ok(!ticket.htmlBody.includes(english), english);
});

test('In English, and with no Bangla words written, the emails use the English ones', () => {
  const s = open();
  const ev = evening(s, BANGLA, { name_bn: 'কবিতার আসর' });
  const r = register(s, ev, { lang: 'en', name: 'Rina' });
  const got = s.state.mails[0];
  assert.equal(got.subject, 'Registration received: Winter poems (not a ticket)');
  assert.match(got.body, new RegExp(`^Rina, we have your registration\\.\\n\\nPoetry evening: Winter poems\\nThis is not a ticket\\nDate: .*\\nSeats: 2 seats\\nPayment: bKash · Tk 300\\nTransaction ID: 8N7A6B5C4D\\nReference: ${r.data.code.slice(0, 4)} ${r.data.code.slice(4)}\\n\\nWe check the payment and email your ticket within 24 hours\\.\\n\\nOpen your registration: \\S+\\n\\nBiblion · Bookstore café and cultural space · `));
  s.call(s.manager, 'registrations.paid', { id: r.record_id, account_id: s.ids.bkash });
  assert.match(s.state.mails[1].subject, /^Your ticket: Winter poems, /);
  assert.ok(!/[ঀ-৿]/.test(s.state.mails[1].htmlBody));
  // A Bangla page, an event with nothing written in Bangla: its English words, under the shop's Bangla name.
  const plain = evening(s, { date: shift(today, 9) }, { name: 'Open mic' });
  register(s, plain, { phone: '01811000001', email: 'karim@example.com', txn_id: 'TXN-000002' });
  const second = s.state.mails.find((m) => m.to === 'karim@example.com');
  assert.equal(second.subject, 'রেজিস্ট্রেশন পেয়েছি: Winter poems (এটি টিকিট নয়)');
  assert.match(second.body, /\nবিবলিওন · .*House# 1\/2/);
});

test('No email at once without an address, for a free event, or when paid at the shop; when the day\'s emails have run out the registration still stands', () => {
  const s = open();
  const ev = evening(s);
  // At the counter by bKash with no email: nothing to send to.
  assert.equal(s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Arif', phone: '01811000001', method: 'bkash', txn_id: 'TXN-000001' }).data.status, 'saved');
  // Paid in cash at the shop: confirmed there and then, so only the ticket goes.
  assert.equal(s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Bina', phone: '01811000002', email: 'bina@example.com', method: 'shop', account_id: s.ids.cash }).data.status, 'saved');
  assert.deepEqual(s.state.mails.map((m) => [m.to, m.subject.replace(/: .*/, '')]), [['bina@example.com', 'Your ticket']]);
  // A free event: the ticket at once, and nothing else.
  const free = evening(s, { price: 0, date: shift(today, 8) }, { name: 'Reading circle' });
  assert.equal(register(s, free, { method: null, txn_id: null, lang: 'en' }).data.status, 'free');
  assert.deepEqual(s.state.mails.slice(1).map((m) => m.subject.replace(/: .*/, '')), ['Your ticket']);
  // No emails left today: the registration is kept all the same, and its
  // email waits in the outbox (mail-outbox.test.mjs).
  s.state.quota = 0;
  const kept = register(s, ev, { phone: '01811000003', email: 'cara@example.com', txn_id: 'TXN-000003' });
  assert.deepEqual([kept.status, kept.data.status, s.state.mails.length], ['saved', 'pending', 2]);
});

test('A refused registration names each field at fault; the reply says nothing of other customers', () => {
  const s = open();
  const ev = evening(s);
  const fields = (more) => register(s, ev, more).error.fields;
  // What the form itself can tell: an empty name, an email that isn't one.
  assert.deepEqual(Object.entries(fields({ name: '', email: 'rina@' })).map(([name, e]) => [name, e.code]), [['name', 'val.required'], ['email', 'val.email']]);
  // What only the shop can tell, each under its own field, all at once.
  const bad = fields({ phone: '12345', email: null, seats: 10, txn_id: 'x' });
  assert.deepEqual(Object.fromEntries(Object.entries(bad).map(([name, e]) => [name, e.code])), { phone: 'val.mobile', seats: 'val.max', txn_id: 'val.txn_short', email: 'val.required' });
  assert.equal(fields({ txn_id: null }).txn_id.code, 'val.required');
  // A Bangla mobile number is the same number.
  assert.equal(register(s, ev, { phone: '০১৭১১-২২২৩৩৩' }).status, 'saved');
  const again = register(s, ev, { phone: '+880 1711 222333', txn_id: 'TXN-000009' });
  assert.deepEqual(Object.keys(again.error.fields), ['phone']);
  // Nothing of the first registration is in any public reply.
  const all = JSON.stringify([again, s.call(null, 'public.events').data, s.call(null, 'public.event', { id: ev }).data]);
  for (const secret of ['রিনা', '01711222333', 'rina@example.com', '8N7A6B5C4D', 'REG-', 'customer_id', 'amount":300']) assert.ok(!all.includes(secret), secret);
});
