// An event's own payment details (owner's choice, 7 Dec 2026), on the real
// server bundle: what its form starts from, what it keeps as its own, what
// the customer's page is told, the fallback for an event from before, what
// is refused, and paying in cash at the entrance.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TABLES } from '../../server/store/tables.js';
import { setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const SITE = 'https://example.org/app/';
const SHOP_BANK = { 'events.bank_name': 'Made-up Bank', 'events.bank_account_name': 'Biblion', 'events.bank_account_no': '1234567', 'events.bank_branch': 'Mirpur', 'events.bank_name_bn': 'বানানো ব্যাংক' };
const OWN_BANK = { bank_name: 'Partner Bank', bank_account_name: 'Made-up Partner', bank_account_no: '৯৮৭৬৫৪৩', bank_branch: 'Banani', bank_routing: '০৯০', bank_name_bn: 'পার্টনার ব্যাংক', bank_account_name_bn: 'বানানো পার্টনার', bank_branch_bn: 'বনানী' };

// A shop at midday with the public pages on and its own bKash number and bank account in Setup.
function open() {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000', ...SHOP_BANK });
  const type = s.call(s.manager, 'event_types.save', { name: 'Workshop', price: 500, capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const save = (more = {}) => s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Binding by hand', date: shift(today, 7), start: '16:00', end: '18:00', capacity: 10, price: 500, publish: true, ...more }).data;
  const page = (id) => s.call(null, 'public.event', { id }).data;
  const register = (id, more = {}) => s.call(null, 'public.register', { event_id: id, name: 'Nadia Rahman', phone: '01711222333', email: 'nadia@example.com', seats: 2, lang: 'en', site: SITE, ...more }).data;
  return { s, type, save, page, register, got: (id) => s.call(s.manager, 'shop_events.get', { id }).data };
}

// An event as one made before events kept their own payment details: none kept.
function fromBefore(s, id, ways) {
  // Read from the sheet as changed here, not from the script cache.
  s.state.props.CACHE_OFF = '1';
  const { cells } = s.state.books[s.state.props[`DB_ID_${TABLES.Shop_Events.group}`]].sheets.Shop_Events;
  const row = cells.find((r) => r[cells[0].indexOf('id')] === id);
  for (const name of ['bkash_number', 'bank_name', 'bank_account_name', 'bank_account_no', 'bank_branch', 'bank_routing', 'bank_name_bn', 'bank_account_name_bn', 'bank_branch_bn', 'pay_note', 'pay_note_bn']) row[cells[0].indexOf(name)] = '';
  row[cells[0].indexOf('pay_methods')] = JSON.stringify(ways);
}

test('a new event\'s form starts from Setup\'s details; the event keeps its own copy, which a later change in Setup leaves alone', () => {
  const { s, save, page, got } = open();
  // What the form is filled in with: Setup's number and account.
  const start = s.call(s.manager, 'event_types.list').data.pay;
  assert.deepEqual([start.bkash_number, start.bank_name, start.bank_account_name, start.bank_account_no, start.bank_branch, start.bank_name_bn, start.ways], ['01700000000', 'Made-up Bank', 'Biblion', '1234567', 'Mirpur', 'বানানো ব্যাংক', []]);
  assert.equal(s.call(s.staff, 'event_types.list').error.code, 'FORBIDDEN');
  // Saved as the form had them: the event's own copy.
  const ev = save({ pay_methods: [{ method: 'bkash' }, { method: 'bank' }], bkash_number: start.bkash_number, bank_name: start.bank_name, bank_account_name: start.bank_account_name, bank_account_no: start.bank_account_no }).record_id;
  setSettings(s, 'events', { 'events.bkash_number': '01800000000', 'events.bank_account_no': '7654321', 'events.bank_name': 'Another Bank' });
  const pay = page(ev).pay;
  assert.deepEqual([pay.bkash_number, pay.bank_name, pay.bank_account_no, pay.bank_branch, pay.bank_name_bn], ['01700000000', 'Made-up Bank', '1234567', '', '']);
  assert.deepEqual(got(ev).pay.ways, ['bkash', 'bank']);
  // The next new event starts from Setup as it is now.
  assert.equal(s.call(s.manager, 'event_types.list').data.pay.bkash_number, '01800000000');
});

test('an event\'s own bKash number, bank account and note reach its page, not the shop\'s; only the ways it offers are told', () => {
  const { save, page, got } = open();
  const ev = save({
    pay_methods: [{ method: 'bkash' }, { method: 'bank' }], bkash_number: '০১৯১১-২২২৩৩৩', ...OWN_BANK,
    pay_note: 'A made-up partner collects the money for this workshop.', pay_note_bn: 'এই ওয়ার্কশপের টাকা আমাদের পার্টনার নিচ্ছেন।',
  }).record_id;
  const { event, pay } = page(ev);
  assert.deepEqual(event.ways, ['bkash', 'bank']);
  // Numbers are kept in Latin digits, however typed.
  assert.deepEqual(
    [pay.bkash_number, pay.bank_name, pay.bank_account_name, pay.bank_account_no, pay.bank_branch, pay.bank_routing, pay.bank_name_bn, pay.bank_account_name_bn, pay.bank_branch_bn],
    ['01911222333', 'Partner Bank', 'Made-up Partner', '9876543', 'Banani', '090', 'পার্টনার ব্যাংক', 'বানানো পার্টনার', 'বনানী'],
  );
  assert.deepEqual([pay.pay_note, pay.pay_note_bn], ['A made-up partner collects the money for this workshop.', 'এই ওয়ার্কশপের টাকা আমাদের পার্টনার নিচ্ছেন।']);
  assert.ok(!JSON.stringify(page(ev)).includes('01700000000'));
  // Another event of the same shop has no note, and only cash: no number or account is told.
  const cash = save({ title: 'Paper marbling', date: shift(today, 8), pay_methods: [{ method: 'shop' }] }).record_id;
  const other = page(cash);
  assert.deepEqual([other.event.ways, other.pay.bkash_number, other.pay.bank_account_no, other.pay.bank_name, other.pay.pay_note, other.pay.pay_note_bn], [['shop'], '', '', '', '', '']);
  // Those who run events see what is kept.
  assert.deepEqual([got(ev).pay.bkash_number, got(ev).pay_choice], ['01911222333', ['bkash', 'bank']]);
});

test('those who don\'t run events are told nothing of an event\'s payment details', () => {
  const { s, save } = open();
  const ev = save({ pay_methods: [{ method: 'bkash' }], bkash_number: '01911222333' }).record_id;
  const seen = s.call(s.staff, 'shop_events.get', { id: ev }).data;
  assert.deepEqual([seen.pay, seen.pay_choice, seen.registrations], [undefined, undefined, undefined]);
});

test('an event from before keeps going by Setup: every online way set up, or those it had ticked; never cash', () => {
  const { s, save, page, got, register } = open();
  const ev = save({ pay_methods: [{ method: 'shop' }] }).record_id;
  fromBefore(s, ev, []);
  assert.deepEqual([page(ev).event.ways, page(ev).pay.bkash_number, page(ev).pay.bank_account_no], [['bkash', 'bank'], '01700000000', '1234567']);
  assert.equal(register(ev, { method: 'shop' }).error.fields.method.code, 'val.required');
  // Setup changes: so does what its page says.
  setSettings(s, 'events', { 'events.bkash_number': '01800000000' });
  assert.equal(page(ev).pay.bkash_number, '01800000000');
  // Only bank was ticked for it.
  fromBefore(s, ev, ['bank']);
  assert.deepEqual([page(ev).event.ways, page(ev).pay.bkash_number, got(ev).pay.ways], [['bank'], '', ['bank']]);
  // Setup's account taken out: no way is left, and it can't be published again as it is.
  setSettings(s, 'events', { 'events.bank_account_no': '' });
  assert.deepEqual([page(ev).event.ways, got(ev).pay.ways, got(ev).pay_choice], [[], [], ['bank']]);
  s.call(s.manager, 'shop_events.status', { id: ev, status: 'draft' });
  assert.equal(s.call(s.manager, 'shop_events.status', { id: ev, status: 'published' }).data.error.fields.pay_methods.code, 'val.pay_way');
});

test('what is refused: a price with no way to pay, bKash without a mobile number, a bank without its name, account name and number', () => {
  const { s, save, got } = open();
  const fields = (more) => save(more).error.fields;
  assert.deepEqual(fields({}), { pay_methods: { code: 'val.pay_way', params: {} } });
  assert.deepEqual(fields({ publish: false, pay_methods: [] }), { pay_methods: { code: 'val.pay_way', params: {} } });
  assert.deepEqual(fields({ pay_methods: [{ method: 'bkash' }] }), { bkash_number: { code: 'val.required', params: {} } });
  assert.deepEqual(fields({ pay_methods: [{ method: 'bkash' }], bkash_number: '0171122' }), { bkash_number: { code: 'val.mobile', params: {} } });
  assert.deepEqual(Object.keys(fields({ pay_methods: [{ method: 'bank' }], bank_branch: 'Banani' })).sort(), ['bank_account_name', 'bank_account_no', 'bank_name']);
  assert.deepEqual(Object.keys(fields({ pay_methods: [{ method: 'bkash' }, { method: 'bank' }], bank_name: 'Partner Bank', bank_account_no: '9876543' })).sort(), ['bank_account_name', 'bkash_number']);
  assert.equal(save({ pay_methods: [{ method: 'card' }] }).error.fields['pay_methods.0.method'].code, 'val.choice');
  // Each said in both languages.
  const said = (lang, file, id) => JSON.parse(fs.readFileSync(new URL(`../../locales/${lang}/${file}.json`, import.meta.url), 'utf8'))[id];
  assert.deepEqual([said('en', 'messages', 'val.pay_way'), said('bn', 'messages', 'val.pay_way')], ['Tick at least one way customers can pay.', 'টাকা দেওয়ার অন্তত একটা উপায়ে টিক দিন।']);
  assert.ok(said('bn', 'messages', 'val.mobile') && said('bn', 'core', 'val.required'));
  // Changing an event is checked the same way.
  const ev = save({ pay_methods: [{ method: 'shop' }] }).record_id;
  const e = got(ev);
  const change = (more) => s.call(s.manager, 'shop_events.save', { id: ev, version: e.version, type_id: e.type_id, title: e.title, date: e.date, start: e.start, end: e.end, capacity: 10, price: 500, ...more }).data;
  assert.equal(change({ pay_methods: [] }).error.fields.pay_methods.code, 'val.pay_way');
  assert.equal(change({ pay_methods: [{ method: 'bkash' }], bkash_number: 'none' }).error.fields.bkash_number.code, 'val.mobile');
  // Only someone who runs events may save one.
  assert.equal(s.call(s.staff, 'shop_events.save', { type_id: e.type_id, title: 'Mine', date: e.date, start: e.start, end: e.end, capacity: 5 }).error.code, 'FORBIDDEN');
  // Details of a way not ticked are not kept, and a free event keeps none.
  assert.equal(change({ pay_methods: [{ method: 'shop' }], bkash_number: '01911222333', ...OWN_BANK, pay_note: 'Bring the exact amount.' }).status, 'saved');
  assert.deepEqual([got(ev).pay.bkash_number, got(ev).pay.bank_name, got(ev).pay.pay_note, got(ev).pay.ways], ['01700000000', 'Made-up Bank', 'Bring the exact amount.', ['shop']]);
  const free = save({ title: 'Open house', date: shift(today, 9), price: 0, pay_methods: [{ method: 'shop' }], pay_note: 'Nothing to pay.' }).record_id;
  assert.deepEqual([got(free).pay.ways, got(free).pay_choice, got(free).pay.pay_note], [[], [], '']);
});

test('paying at the entrance: only where the event offers it, never for a free event; a ticket at once, no payment to check, and the gate says what is due', () => {
  const { s, save, register, got } = open();
  const online = save({ pay_methods: [{ method: 'bkash' }], bkash_number: '01911222333' }).record_id;
  assert.equal(register(online, { method: 'shop' }).error.fields.method.code, 'val.required');
  const free = save({ title: 'Open house', date: shift(today, 9), price: 0 }).record_id;
  assert.deepEqual([register(free, { method: 'shop' }).data.status, got(free).registrations[0].method], ['free', 'free']);
  const ev = save({ title: 'Paper marbling', date: today, start: '18:00', end: '20:00', capacity: 3, pay_methods: [{ method: 'bkash' }, { method: 'shop' }], bkash_number: '01911222333' }).record_id;
  const mails = s.state.mails.length;
  const r = register(ev, { method: 'shop', phone: '01711000009' });
  // No transaction ID is asked for; it is a ticket at once, saying what to pay.
  assert.deepEqual([r.status, r.data.status, r.data.amount, r.data.hours, r.data.page], ['saved', 'pay_at_shop', 1000, 0, undefined]);
  assert.deepEqual([r.data.ticket.ticket.state, r.data.ticket.ticket.status], ['door', 'Pay Tk 1000 at the entrance']);
  assert.ok(r.data.ticket.ticket.link);
  const mail = s.state.mails.at(-1);
  assert.deepEqual([s.state.mails.length, mail.to], [mails + 1, 'nadia@example.com']);
  assert.match(mail.subject, /^Your ticket: Paper marbling, /);
  assert.match(mail.body, /Pay Tk 1000 at the entrance/);
  // Not a payment to check: no task for the managers, nothing waiting, no money in.
  const e = got(ev);
  const reg = e.registrations[0];
  assert.deepEqual([reg.status, reg.method, reg.txn_id, reg.source, e.taken], ['pay_at_shop', 'shop', '', 'public', 2]);
  assert.equal(s.call(s.manager, 'tasks.list', {}).data.items.filter((x) => /Nadia/.test(x.title)).length, 0);
  const money = s.call(s.manager, 'shop_events.money', { id: ev }).data;
  assert.deepEqual([money.collected_total, money.waiting.count], [0, 0]);
  // The protections stand: the robot's field, one registration a mobile, the places.
  assert.equal(register(ev, { method: 'shop', phone: '01711000010', website: 'http://spam.example' }).error.code, 'BAD_REQUEST');
  assert.equal(register(ev, { method: 'shop', phone: '01711000009' }).error.fields.phone.code, 'val.cant_register');
  assert.equal(register(ev, { method: 'shop', phone: '01711000010' }).error.fields.seats.code, 'val.seats_left');
  // At the gate: not let in yet, and only what is due is told.
  const gate = s.call(s.staff, 'gate.check', { event_id: ev, t: r.data.ticket.ticket.link }).data.data;
  assert.deepEqual([gate.result, gate.due, gate.name], ['door', 1000, 'Nadia Rahman']);
  assert.deepEqual(s.call(s.staff, 'gate.list', { event_id: ev }).data.rows.map((x) => [x.state, x.due]), [['door', 1000]]);
  // A manager takes the money: paid, the income recorded, the ticket sent again as paid.
  assert.equal(s.call(s.staff, 'registrations.paid', { id: reg.id, account_id: s.ids.cash }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.manager, 'registrations.paid', { id: reg.id, account_id: s.ids.cash }).data.status, 'saved');
  assert.deepEqual([got(ev).registrations[0].status, s.call(s.manager, 'shop_events.money', { id: ev }).data.collected_total], ['paid', 1000]);
  assert.match(s.state.mails.at(-1).body, /Paid · Tk 1000/);
  assert.equal(s.call(s.staff, 'gate.check', { event_id: ev, t: r.data.ticket.ticket.link }).data.data.result, 'came');
});

test('the public guard on registrations in an hour covers paying at the entrance too', () => {
  const { s, save, register } = open();
  const ev = save({ capacity: 200, pay_methods: [{ method: 'shop' }] }).record_id;
  for (let i = 0; i < 60; i++) assert.equal(register(ev, { method: 'shop', seats: 1, phone: `017110001${String(i).padStart(2, '0')}` }).status, 'saved');
  assert.equal(register(ev, { method: 'shop', seats: 1, phone: '01711000999' }).error.code, 'BUSY');
  assert.equal(s.call(s.manager, 'shop_events.get', { id: ev }).data.taken, 60);
});

test('the poster\'s line on paying says the ways the event offers, in English and Bangla', () => {
  const { s, save } = open();
  const bank = { bank_name: 'Partner Bank', bank_account_name: 'Made-up Partner', bank_account_no: '9876543' };
  const line = (ways, more = {}) => {
    const words = s.call(s.manager, 'shop_events.print', { id: save({ pay_methods: ways.map((method) => ({ method })), bkash_number: '01911222333', ...bank, ...more }).record_id, lang: 'en' }).data;
    return [words.en.pay, words.bn.pay];
  };
  assert.deepEqual(line(['bkash', 'bank']), ['Pay by bKash or bank transfer on your own phone.', 'নিজের ফোন থেকেই বিকাশ বা ব্যাংক ট্রান্সফারে টাকা দিন।']);
  assert.deepEqual(line(['bkash']), ['Pay by bKash on your own phone.', 'নিজের ফোন থেকেই বিকাশে টাকা দিন।']);
  assert.deepEqual(line(['bank']), ['Pay by bank transfer on your own phone.', 'নিজের ফোন থেকেই ব্যাংক ট্রান্সফারে টাকা দিন।']);
  assert.deepEqual(line(['shop']), ['Pay at the entrance.', 'টাকা গেটে দিলেই হবে।']);
  assert.deepEqual(line(['bkash', 'shop']), ['Pay by bKash on your own phone. Or pay at the entrance.', 'নিজের ফোন থেকেই বিকাশে টাকা দিন। চাইলে গেটেও টাকা দিতে পারবেন।']);
  assert.deepEqual(line(['bkash', 'bank', 'shop'])[0], 'Pay by bKash or bank transfer on your own phone. Or pay at the entrance.');
  assert.deepEqual(line([], { price: 0 }), ['', '']);
});
