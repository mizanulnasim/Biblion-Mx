// The look of events (owner's choice, 4 Dec 2026): a customer's own ticket
// page gets that ticket and nothing else; one status line per state in both
// languages; every email says each fact once, as HTML and as plain text;
// the QR code in an email is a table of a known size; the sheets to print.

import test from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix } from '../../shared/lib/qr.js';
import { ticketParts } from '../../shared/lib/ticket.js';
import { BKASH_BANK, setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const SITE = 'https://example.org/app/';
const HOUR = 3600000;
const count = (text, part) => text.split(part).length - 1;
const latin = (text) => text.replace(/\S+@\S+|https?:\S+/g, '').match(/[A-Za-z]{2,}/g) || [];

// A shop at midday with a paid event and a free one next week, in both languages.
function look() {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'shop', { 'shop.name_bn': 'বিবলিওন', 'shop.address_bn': 'মিরপুর, ঢাকা' });
  setSettings(s, 'events', { 'events.public': true, 'events.hold_hours': 6, 'events.bkash_number': '01700000000', 'events.bank_name': 'Made-up Bank', 'events.bank_account_name': 'Biblion', 'events.bank_account_no': '1234567' });
  const type = s.call(s.manager, 'event_types.save', { name: 'Talk', name_bn: 'আলোচনা', price: 300, capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const event = (more) => s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Poetry night', title_bn: 'কবিতার সন্ধ্যা', date: shift(today, 7), start: '18:30', end: '21:00', capacity: 30, price: 300, publish: true, ...BKASH_BANK, ...more }).data.record_id;
  const ev = event({});
  const free = event({ title: 'Reading circle', title_bn: 'পাঠচক্র', price: 0, date: shift(today, 8) });
  let n = 0;
  const online = (event_id, lang, more = {}) => {
    n += 1;
    return s.call(null, 'public.register', { event_id, name: lang === 'bn' ? 'নাদিয়া ইসলাম' : 'Nadia Islam', phone: `018110001${10 + n}`, email: `guest${n}@example.com`, method: 'bkash', txn_id: `TXN00001${10 + n}`, payer: `017110001${10 + n}`, seats: 2, lang, site: SITE, ...more }).data.record_id;
  };
  const paid = (lang, more) => {
    const id = online(ev, lang, more);
    s.call(s.manager, 'registrations.paid', { id, account_id: s.ids.bkash });
    return id;
  };
  const row = (id, event_id = ev) => s.call(s.manager, 'shop_events.get', { id: event_id }).data.registrations.find((r) => r.id === id);
  const token = (id, event_id) => ticketParts(row(id, event_id).ticket).token;
  const page = (t, lang) => s.call(null, 'public.ticket', { t, lang });
  const mailOf = (id, event_id) => s.state.mails.findLast((m) => m.to === row(id, event_id).email);
  return { s, ev, free, online, paid, row, token, page, mailOf };
}

test('a customer\'s own ticket page: the right check gives that ticket only; a wrong one gives nothing', () => {
  const { s, ev, paid, row, token, page } = look();
  const mine = paid('en');
  const other = paid('en');
  const t = token(mine);
  const got = page(t, 'en').data;
  assert.deepEqual(Object.keys(got).sort(), ['event', 'shop', 'ticket']);
  assert.deepEqual([got.ticket.name, got.ticket.code.replace(' ', ''), got.ticket.state, got.ticket.status], ['Nadia Islam', row(mine).code, 'paid', 'Paid · Tk 600']);
  assert.equal(got.ticket.link, `${SITE}#/gate?t=${t}`);
  assert.equal(got.ticket.page, `${SITE}events.html#/t/${t}`);
  assert.deepEqual(got.event, { id: ev, date: shift(today, 7), start: '18:30', end: '21:00', photo: false });
  // Nothing of anyone else, and nothing the ticket does not show: no mobile, email, payment number or record ids.
  const all = JSON.stringify(got);
  for (const hidden of [row(other).code, row(other).phone, row(mine).phone, row(mine).email, row(mine).txn_id, row(mine).payer, mine, row(mine).customer_id]) assert.equal(all.includes(hidden), false, hidden);
  // A changed check, a changed code, another's check, or nothing at all: no ticket.
  const [code, check] = t.split('.');
  const wrong = [`${code}.${check.slice(0, -1)}${check.endsWith('a') ? 'b' : 'a'}`, `${code.slice(0, -1)}${code.endsWith('A') ? 'B' : 'A'}.${check}`, `${code}.${token(other).split('.')[1]}`, code, ''];
  for (const bad of wrong) {
    const r = page(bad, 'en');
    assert.equal(r.ok, false, bad);
    assert.equal(JSON.stringify(r).includes('Nadia'), false);
  }
  // It needs no sign-in and writes nothing.
  const before = JSON.stringify(row(mine));
  page(t, 'bn');
  assert.equal(JSON.stringify(row(mine)), before);
});

test('a cancelled ticket\'s page says Cancelled and holds no QR link; a registration still being checked has its own page, not a ticket', () => {
  const { s, ev, online, paid, row, token, page } = look();
  const gone = paid('en');
  const t = token(gone);
  assert.ok(page(t, 'en').data.ticket.link);
  s.call(s.manager, 'registrations.cancel', { id: gone, cancel_kind: 'customer' });
  for (const [lang, line] of [['en', 'Cancelled'], ['bn', 'বাতিল হয়েছে']]) {
    const ticket = page(t, lang).data.ticket;
    assert.deepEqual([ticket.state, ticket.status, ticket.link], ['cancelled', line, '']);
  }
  // Until the payment is checked there is no ticket. The email received opens the registration's own page,
  // which says the payment is being checked and holds a code the gate can read (it lets nobody in).
  const waiting = online(ev, 'en');
  assert.equal(row(waiting).ticket, '');
  const received = s.state.mails.findLast((m) => m.to === row(waiting).email);
  assert.doesNotMatch(received.body + received.htmlBody, /#\/gate/);
  const own = /Open your registration: \S+#\/t\/(\S+)/.exec(received.body)[1];
  const { ticket } = page(own, 'en').data;
  assert.deepEqual([ticket.state, ticket.status, ticket.link, ticket.scan.endsWith(own)], ['checking', 'Payment being checked', '', true]);
});

test('one status line for each state, in English and in Bangla', () => {
  const { s, ev, free, online, paid, token, page, mailOf } = look();
  const lines = (t) => ['en', 'bn'].map((lang) => page(t, lang).data.ticket).map((k) => [k.state, k.status]);
  assert.deepEqual(lines(token(paid('en'))), [['paid', 'Paid · Tk 600'], ['paid', 'পেমেন্ট পেয়েছি · ৬০০ টাকা']]);
  const gift = online(free, 'en', { method: undefined, txn_id: undefined, payer: undefined });
  assert.deepEqual(lines(token(gift, free)), [['free', 'Free'], ['free', 'ফ্রি']]);
  const gone = paid('en');
  const goneToken = token(gone);
  s.call(s.manager, 'registrations.cancel', { id: gone, cancel_kind: 'customer' });
  assert.deepEqual(lines(goneToken), [['cancelled', 'Cancelled'], ['cancelled', 'বাতিল হয়েছে']]);
  // A hold that runs out with no decision: the line is in the email that says so.
  const waiting = [online(ev, 'en'), online(ev, 'bn')];
  s.state.now += 7 * HOUR;
  s.server.job();
  assert.match(mailOf(waiting[0]).body, /^Status: Payment not checked in time$/m);
  assert.match(mailOf(waiting[1]).body, /: সময়ের মধ্যে পেমেন্ট যাচাই হয়নি$/m);
  // Only a paid ticket carries the small print about refunds.
  assert.equal(page(token(gift, free), 'en').data.ticket.foot, '');
  // In Bangla nothing but the code is in Latin letters.
  const bn = page(token(paid('bn')), 'bn').data.ticket;
  assert.deepEqual(latin([bn.type, bn.title, bn.day, bn.hours, bn.place, bn.address, bn.name, bn.seats, bn.status, bn.foot, ...Object.values(bn.labels)].join(' ')), []);
});

test('every email to a customer: each fact once in the HTML, the same facts as plain text, no wider than 600', () => {
  const { s, ev, free, online, paid, row, mailOf } = look();
  const checked = [];
  const check = (name, m, facts, absent = []) => {
    checked.push(name);
    assert.ok(m.htmlBody && m.body, name);
    for (const fact of facts) {
      assert.equal(count(m.htmlBody, fact.replace(/&/g, '&amp;')), 1, `${name}: "${fact}" in the HTML`);
      assert.equal(count(m.body, fact), 1, `${name}: "${fact}" in the plain text`);
    }
    for (const part of absent) assert.equal((m.htmlBody + m.body).includes(part), false, `${name}: ${part}`);
    // Mail apps: tables and inline styles only, the reader's own fonts, pictures carried inside.
    assert.doesNotMatch(m.htmlBody, /<style|<script|<link|@font-face|https?:\/\/[^"]*\.(png|jpe?g|woff2?)/i, name);
    assert.match(m.htmlBody, /max-width:560px/);
    assert.ok([...m.htmlBody.matchAll(/width="(\d+)"/g)].every((w) => Number(w[1]) <= 600), name);
    assert.deepEqual([...m.htmlBody.matchAll(/src="([^"]+)"/g)].map((x) => x[1]).filter((src) => !src.startsWith('cid:')), [], name);
  };

  // Received (not a ticket): no QR code, no download.
  const waiting = online(ev, 'en');
  check('received', mailOf(waiting), ['This is not a ticket', 'Poetry night', '2 seats', 'bKash · Tk 600', row(waiting).txn_id, 'within 6 hours'], ['role="img"', 'Download ticket']);
  // The ticket, in each language.
  const mine = paid('en');
  const code = (id, event_id) => row(id, event_id).code.replace(/(.{4})/, '$1 ');
  check('ticket', mailOf(mine), ['Nadia, your ticket is ready', 'Poetry night', '6:30 – 9:00 pm', 'Nadia Islam', '2 seats', 'Paid · Tk 600', code(mine), 'Show this at the entrance', 'Tickets are not refundable, unless Biblion cancels the event.', 'Download ticket', 'Add to calendar'], [row(mine).txn_id, 'bKash']);
  const bangla = paid('bn');
  check('ticket in Bangla', mailOf(bangla), ['কবিতার সন্ধ্যা', 'নাদিয়া ইসলাম', '২টি সিট', 'পেমেন্ট পেয়েছি · ৬০০ টাকা', code(bangla), 'ঢোকার সময় এটি দেখান'], ['Poetry night', 'Paid']);
  assert.deepEqual(latin(mailOf(bangla).body.replace(code(bangla), '')), []);
  // A free ticket: sent at once, with no small print about refunds.
  const gift = online(free, 'en', { method: undefined, txn_id: undefined, payer: undefined });
  check('free ticket', mailOf(gift, free), ['Reading circle', 'Free', code(gift, free)], ['refundable']);
  // Cancelled, the payment kept: the owner's line.
  s.call(s.manager, 'registrations.cancel', { id: mine, cancel_kind: 'customer' });
  check('cancelled, kept', mailOf(mine), ['Poetry night', 'Cancelled', code(mine), 'Tickets aren\'t refundable, so the Tk 600 stays with Biblion.'], ['role="img"', 'Download ticket']);
  // Cancelled with a refund, then the refund sent.
  const back = paid('en');
  s.call(s.owner, 'registrations.cancel', { id: back, cancel_kind: 'event_changed', money: 'refund', account_id: s.ids.bkash });
  check('cancelled, refund', mailOf(back), ['Poetry night', 'Cancelled', code(back), 'We will send Tk 600 back to your bKash number'], ['role="img"']);
  const line = s.call(s.owner, 'pay.list').data.rows.filter((r) => r.who === 'refund').at(-1);
  assert.equal(s.call(s.owner, 'money.save', { ...line.pay, date: today, amount: 600, account_id: s.ids.bkash }).data.status, 'saved');
  check('refund sent', mailOf(back), ['Nadia, your refund is sent.', 'Poetry night', 'Tk 600 refunded', code(back)], ['role="img"']);
  // A hold that ends: bKash's words for bKash, the bank's for a bank transfer.
  const banked = online(ev, 'en', { method: 'bank', txn_id: 'FT26338XYZ', payer: '0011223344' });
  s.state.now += 7 * HOUR;
  s.server.job();
  check('hold ended', mailOf(waiting), ['Poetry night', 'Payment not checked in time', row(waiting).txn_id, 'reply to this email or call us with your transaction ID'], ['role="img"', 'reference or transaction number']);
  check('hold ended, bank', mailOf(banked), ['Poetry night', 'Payment not checked in time', 'FT26338XYZ', 'reply to this email or call us with your reference or transaction number'], ['bKash', 'transaction ID']);
  // The event cancelled: every paid ticket is told once, with its refund.
  const last = paid('en');
  s.call(s.manager, 'shop_events.status', { id: ev, status: 'cancelled', reason: 'The speaker is ill' });
  check('event cancelled', mailOf(last), ['this event is cancelled', 'Poetry night', code(last), 'We will send Tk 600 back to your bKash number'], ['role="img"']);
  // A promotion for an event: the sender's words, the event, one button, the way to stop.
  const customer = s.call(s.manager, 'customers.save', { name: 'Rina', mobile: '01711000001', email: 'rina@example.com', different_person: true }).data.record_id;
  const promo = s.call(s.manager, 'promotions.save', { subject: 'A quiet evening', body: 'Come and read with us.', audience: 'picked', picked: [{ id: customer }], lang: 'en', link_event_id: free }).data.record_id;
  s.call(s.manager, 'promotions.submit', { id: promo, site: `${SITE}index.html` });
  s.call(s.owner, 'promotions.decide', { id: promo, decision: 'approve', site: `${SITE}index.html` });
  const sent = s.state.mails.findLast((m) => m.to === 'rina@example.com');
  check('promotion', sent, ['Come and read with us.', 'Reading circle', '6:30 – 9:00 pm', 'Register', '#/unsubscribe/'], ['role="img"']);
  assert.deepEqual(checked.length, 11);
});

test('the QR code in a ticket email: a table of the code\'s squares, four pixels each with a margin of two squares', () => {
  const { paid, token, mailOf } = look();
  const id = paid('en');
  const html = mailOf(id).htmlBody;
  const matrix = qrMatrix(`${SITE}#/gate?t=${token(id)}`);
  const size = matrix.length + 4;
  const table = /<table role="img"[^>]*>(.*?)<\/table>/s.exec(html);
  assert.ok(table);
  assert.match(table[0], new RegExp(`^<table role="img" aria-label="QR" width="${size * 4}"`));
  const rows = [...table[1].matchAll(/<tr height="(\d+)">(.*?)<\/tr>/g)];
  // A first row of no height gives every column its width; then one row to each row of squares.
  assert.deepEqual([rows.length, rows[0][1], count(rows[0][2], '<td width="4">')], [size + 1, '0', size]);
  const drawn = rows.slice(1).map(([, height, cells]) => {
    assert.equal(height, '4');
    return [...cells.matchAll(/<td colspan="(\d+)"( bgcolor="[^"]+")?>/g)].flatMap(([, span, dark]) => Array(Number(span)).fill(Boolean(dark)));
  });
  const blank = Array(size).fill(false);
  assert.deepEqual(drawn, [blank, blank, ...matrix.map((r) => [false, false, ...r.map(Boolean), false, false]), blank, blank]);
  // Small enough for a mail app to show in full.
  assert.ok(Buffer.byteLength(html) < 40000);
});

test('the sheets to print: every valid ticket, each in the language it was registered in; nothing for one that can\'t come in', () => {
  const { s, ev, online, paid, row } = look();
  const en = paid('en');
  const bn = paid('bn');
  online(ev, 'en');
  const gone = paid('en');
  s.call(s.manager, 'registrations.cancel', { id: gone, cancel_kind: 'customer' });
  const sheet = s.call(s.manager, 'shop_events.print', { id: ev, lang: 'en' }).data;
  assert.deepEqual(sheet.tickets.map((k) => [k.id, k.lang, k.title, k.status]), [[en, 'en', 'Poetry night', 'Paid · Tk 600'], [bn, 'bn', 'কবিতার সন্ধ্যা', 'পেমেন্ট পেয়েছি · ৬০০ টাকা']]);
  assert.ok(sheet.tickets.every((k) => k.link.endsWith(`#/gate?t=${ticketParts(row(k.id).ticket).token}`)));
  assert.deepEqual([sheet.en.title, sheet.bn.title, sheet.en.price, sheet.public_open], ['Poetry night', 'কবিতার সন্ধ্যা', 'Tk 300 a seat', true]);
  // Those who don't run events get the poster's words and no tickets.
  assert.deepEqual(s.call(s.staff, 'shop_events.print', { id: ev, lang: 'en' }).data.tickets, []);
});

test('an event\'s hours come written for the list in both languages; its photo can be taken off again', () => {
  const { s, ev } = look();
  const card = s.call(null, 'public.events', {}).data.items.find((e) => e.id === ev);
  assert.deepEqual(card.hours, { en: '6:30 – 9:00 pm', bn: 'সন্ধ্যা ৬:৩০ – রাত ৯:০০' });
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  assert.equal(s.call(s.manager, 'shop_events.photo', { id: ev, name: 'event.png', mime: 'image/png', data: pixel }).data.status, 'saved');
  assert.equal(s.call(null, 'public.event', { id: ev }).data.event.photo, true);
  assert.equal(s.call(s.manager, 'shop_events.photo_remove', { id: ev }).data.status, 'saved');
  assert.equal(s.call(null, 'public.event', { id: ev }).data.event.photo, false);
  assert.equal(s.call(null, 'public.photo', { id: ev }).ok, false);
});
