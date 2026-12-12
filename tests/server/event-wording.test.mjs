// Events in the customer's words: a bank transfer in the bank's own words,
// the one line for the events list, no "confirmed" anywhere, the
// registrations list with who came and the year, and a promotion's date.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BKASH_BANK, setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const year = shift(today, 7).slice(0, 4);
const bnDigits = (text) => text.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

function open(more = {}) {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', {
    'events.public': true, 'events.bkash_number': '01700000000', 'events.bank_name': 'Made-up Bank', 'events.bank_name_bn': 'বানানো ব্যাংক', 'events.bank_account_name': 'Biblion',
    'events.bank_account_name_bn': 'বিবলিওন', 'events.bank_account_no': '1234567', 'events.bank_branch': 'Dhanmondi', 'events.bank_branch_bn': 'ধানমন্ডি',
  });
  const type = s.call(s.manager, 'event_types.save', { name: 'Talk', price: 200, capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const ev = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Poetry night', title_bn: 'কবিতার সন্ধ্যা', date: shift(today, 7), start: '18:00', end: '20:00', capacity: 30, price: 200, publish: true, ...BKASH_BANK, ...more }).data;
  return { s, ev: ev.record_id, type, saved: ev };
}

test('a bank transfer end to end, in the bank\'s words and the shop\'s Bangla', () => {
  const { s, ev } = open({ bank_branch: 'Dhanmondi', bank_name_bn: 'বানানো ব্যাংক', bank_account_name_bn: 'বিবলিওন', bank_branch_bn: 'ধানমন্ডি' });
  const pay = s.call(null, 'public.event', { id: ev }).data.pay;
  assert.deepEqual(
    [pay.bank_name, pay.bank_account_name, pay.bank_account_no, pay.bank_branch, pay.bank_routing, pay.bank_name_bn, pay.bank_account_name_bn, pay.bank_branch_bn],
    ['Made-up Bank', 'Biblion', '1234567', 'Dhanmondi', '', 'বানানো ব্যাংক', 'বিবলিওন', 'ধানমন্ডি'],
  );
  const r = s.call(null, 'public.register', { event_id: ev, name: 'Nadia', phone: '01711222333', email: 'nadia@example.com', method: 'bank', txn_id: 'FT26338XYZ', payer: '0011223344', seats: 1, lang: 'en' }).data;
  assert.equal(r.data.status, 'pending');
  const received = s.state.mails.at(-1);
  assert.match(received.subject, /^Registration received: Poetry night .*\(not a ticket\)$/);
  assert.match(received.body, /Reference \/ transaction number: FT26338XYZ/);
  assert.doesNotMatch(received.body, /TrxID|bKash/);
  // It is checked against the bank statement, into a bank account: the
  // form offers the accounts by kind (a manager sees the kinds Setup lets managers use).
  const bankAccount = s.call(s.owner, 'setup.account.save', { name: 'Kadam Bank', kind: 'bank', opening: 0, status: 'active' }).data.record_id;
  assert.ok(s.call(s.owner, 'money.boot').data.accounts.filter((a) => a.kind === 'bank').some((a) => a.id === bankAccount));
  assert.deepEqual(s.call(s.manager, 'money.boot').data.accounts.filter((a) => a.kind === 'bank'), []);
  assert.equal(s.call(s.owner, 'registrations.paid', { id: r.record_id, account_id: bankAccount }).data.status, 'saved');
  const ticket = s.state.mails.at(-1);
  // The ticket says each fact once, with one status line (owner's choice, 4 Dec 2026): how it was paid is not on it.
  assert.match(ticket.body, /Entry: Paid · Tk 200/);
  assert.doesNotMatch(ticket.body + ticket.htmlBody, /FT26338XYZ|Bank transfer/);
  assert.doesNotMatch(ticket.body + ticket.htmlBody, /TrxID|confirm/i);
  // A refund goes back to the bank account, in those words.
  s.call(s.owner, 'registrations.cancel', { id: r.record_id, cancel_kind: 'event_changed', money: 'refund', account_id: bankAccount });
  assert.match(s.state.mails.at(-1).body, /We will send Tk 200 back to your bank account/);
});

test('the one line for the events list: optional, at most 120 letters, on the public pages in both languages', () => {
  const { s, ev, type, saved } = open({ blurb: 'An evening of new poems.', blurb_bn: 'নতুন কবিতার এক সন্ধ্যা।' });
  assert.equal(saved.status, 'saved');
  const card = s.call(null, 'public.events', {}).data.items[0];
  assert.deepEqual([card.blurb, card.blurb_bn], ['An evening of new poems.', 'নতুন কবিতার এক সন্ধ্যা।']);
  assert.equal(s.call(null, 'public.event', { id: ev }).data.event.blurb_bn, 'নতুন কবিতার এক সন্ধ্যা।');
  assert.equal(s.call(s.staff, 'shop_events.get', { id: ev }).data.blurb, 'An evening of new poems.');
  const long = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Long', date: shift(today, 8), start: '18:00', end: '20:00', capacity: 5, blurb: 'x'.repeat(121) });
  assert.equal((long.error || long.data.error).fields.blurb.code, 'val.too_long');
  // Without one, an empty line.
  const plain = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Plain', date: shift(today, 9), start: '18:00', end: '20:00', capacity: 5, publish: true }).data.record_id;
  assert.equal(s.call(null, 'public.event', { id: plain }).data.event.blurb, '');
});

test('nothing a customer reads says "confirmed": a free ticket and a paid one, in English and Bangla', () => {
  const { s, ev, type } = open();
  const free = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Reading circle', date: shift(today, 8), start: '18:00', end: '20:00', capacity: 5, price: 0, publish: true }).data.record_id;
  for (const [n, lang] of [[1, 'en'], [2, 'bn']]) {
    s.call(null, 'public.register', { event_id: free, name: 'Guest', phone: `0171100000${n}`, email: `free${n}@example.com`, seats: 1, lang });
    const paid = s.call(null, 'public.register', { event_id: ev, name: 'Guest', phone: `0171100000${n}`, email: `paid${n}@example.com`, method: 'bkash', txn_id: `TXN00000${n}`, seats: 2, lang }).data.record_id;
    s.call(s.manager, 'registrations.paid', { id: paid, account_id: s.ids.bkash });
  }
  const all = s.state.mails.map((m) => `${m.subject}\n${m.body}\n${m.htmlBody || ''}`).join('\n');
  assert.equal(s.state.mails.length, 6);
  assert.doesNotMatch(all, /confirm|কনফার্ম|নিশ্চিত/i);
  assert.match(all, /Paid · Tk 400/);
  assert.match(all, /পেমেন্ট পেয়েছি · ৪০০ টাকা/);
  assert.match(all, /ফ্রি/);
  // The Bangla no-refund line is the owner's.
  assert.match(all, /টিকিটের টাকা ফেরত দেওয়া হয় না। তবে আমরা ইভেন্ট বাতিল করলে পুরো টাকা ফেরত পাবেন।/);
});

test('the registrations list to print has who came and the year in its date', () => {
  const { s, ev } = open({ date: today });
  const a = s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Arif', phone: '01811000001', method: 'shop', account_id: s.ids.cash }).data.record_id;
  s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Bina', phone: '01811000002', method: 'shop', account_id: s.ids.cash });
  s.call(s.staff, 'gate.came', { id: a, came: true });
  const files = s.call(s.manager, 'shop_events.export', { id: ev }).data.data;
  const pdf = Buffer.from(s.call(s.manager, 'files.get', { id: files.pdf }).data.data, 'base64').toString('utf8');
  assert.match(pdf, new RegExp(`\\b${today.slice(0, 4)}\\b`));
  assert.match(pdf, /<th[^>]*>Came<\/th>/);
  // Its hours on a 12-hour clock, never "18:00–20:00".
  assert.match(pdf, /<p>6:00 – 8:00 pm<\/p>/);
  assert.doesNotMatch(pdf, /18:00|20:00/);
  assert.equal((pdf.match(/✓/g) || []).length, 1);
  assert.match(pdf, /Paid · Tk 200/);
});

test('a promotion for an event gives its date with the year, and Bangla endings joined as written', () => {
  const { s, ev } = open();
  setSettings(s, 'shop', { 'shop.name_bn': 'বিবলিওন' });
  const c = s.call(s.manager, 'customers.save', { name: 'Rina', mobile: '01711000001', email: 'rina@example.com', different_person: true }).data.record_id;
  const send = (lang) => {
    const id = s.call(s.manager, 'promotions.save', { subject: 'Poetry', body: 'Come along.', audience: 'picked', picked: [{ id: c }], lang, link_event_id: ev }).data.record_id;
    s.call(s.manager, 'promotions.submit', { id, site: 'https://example.org/app/index.html' });
    assert.equal(s.call(s.owner, 'promotions.decide', { id, decision: 'approve', site: 'https://example.org/app/index.html' }).data.status, 'saved');
    return s.state.mails.at(-1).body;
  };
  const en = send('en');
  assert.match(en, new RegExp(`Date: \\w+ \\d+ \\w+ ${year}\\nTime: 6:00 – 8:00 pm`));
  const bn = send('bn');
  assert.match(bn, new RegExp(bnDigits(year)));
  assert.match(bn, /কবিতার সন্ধ্যা/);
  assert.doesNotMatch(bn, /-এর|-এ\b/);
});
