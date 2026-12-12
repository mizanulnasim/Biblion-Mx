// The shop's own events: types with preparation tasks, repeats,
// registrations (public and at the shop) and their money, participants.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BKASH, BKASH_BANK, setSettings, settingsOf, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const code = (r) => (r.error || r.data.error);

function screening(s, more = {}) {
  const type = s.call(s.manager, 'event_types.save', {
    name: 'Movie screening', price: 200, capacity: 30, status: 'active',
    tasks: [{ title: 'Test projector and sound', days_before: 1, role: 'staff' }, { title: 'Set up seating', days_before: 0, role: 'staff' }],
  }).data.record_id;
  return s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Pukur Paarer Golpokotha', date: shift(today, 7), start: '18:00', end: '20:30', capacity: 3, price: 200, publish: true, ...BKASH, ...more }).data;
}

test('a new event starts with its type\'s preparation tasks; a repeat makes each occasion with fresh tasks', () => {
  const s = shop();
  const one = screening(s);
  const got = s.call(s.manager, 'shop_events.get', { id: one.record_id }).data;
  assert.deepEqual(got.tasks.map((x) => [x.title, x.due_date]), [['Test projector and sound', shift(today, 6)], ['Set up seating', shift(today, 7)]]);
  const type = got.type_id;
  const weekly = s.call(s.manager, 'shop_events.save', {
    type_id: type, title: 'Sunday film', date: shift(today, 3), start: '17:00', end: '19:00', capacity: 40, repeat_every: 'week', repeat_count: 3,
    tasks: [{ title: 'Pick the film', days_before: 2, role: 'manager' }],
  }).data;
  assert.equal(weekly.data.ids.length, 3);
  // The places are always set beforehand.
  assert.equal(s.call(s.manager, 'shop_events.save', { type_id: type, title: 'No limit', date: shift(today, 3), start: '17:00', end: '19:00' }).data.error.fields.capacity.code, 'val.required');
  const third = s.call(s.manager, 'shop_events.get', { id: weekly.data.ids[2] }).data;
  assert.deepEqual([third.date, third.tasks[0].title, third.tasks[0].due_date], [shift(today, 17), 'Pick the film', shift(today, 15)]);
  // Each occasion can have its own details.
  assert.equal(s.call(s.manager, 'shop_events.save', { id: third.id, version: third.version, type_id: type, title: 'Dhushor Rail', date: third.date, start: '17:00', end: '19:00', capacity: 40 }).data.status, 'saved');
});

test('public registration: only when on; bKash waits to be verified, which records the money; places run out; one per mobile', () => {
  const s = shop();
  const ev = screening(s).record_id;
  const reg = (fields) => s.call(null, 'public.register', { event_id: ev, name: 'Nadia', phone: '01711222333', email: 'nadia@example.com', method: 'bkash', txn_id: '8N7A6B5C4D', ...fields }).data;
  assert.equal(s.call(null, 'public.events', {}).data.open, false);
  assert.equal(code(reg({})).fields.event_id.code, 'val.event_closed');
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  const list = s.call(null, 'public.events', {}).data;
  assert.deepEqual([list.open, list.items[0].title, list.items[0].left], [true, 'Pukur Paarer Golpokotha', 3]);
  assert.equal(s.call(null, 'public.event', { id: ev }).data.pay.bkash_number, '01700000000');
  const r = reg({ seats: 2, lang: 'en' });
  assert.deepEqual([r.data.status, r.data.amount], ['pending', 400]);
  // The managers get a task to check it, which closes itself when checked.
  const taskOf = () => [today, shift(today, 1)].flatMap((date) => s.call(s.owner, 'tasks.list', { date }).data.items).find((t) => /^Check payment: Nadia, Tk 400 by bKash/.test(t.title));
  // The customer's reference is a random code, not the count of registrations.
  assert.match(r.data.code, /^[A-Z2-9]{8}$/);
  // No ticket yet: the one email so far says the registration has arrived (public-bangla.test.mjs).
  assert.deepEqual(s.state.mails.map((m) => m.subject.replace(/: .*/, '')), ['Registration received']);
  // A mobile already registered gets the same refusal as any other (no telling).
  assert.equal(code(reg({})).fields.phone.code, 'val.cant_register');
  assert.equal(code(reg({ phone: '01811000001', email: null })).fields.email.code, 'val.required');
  assert.equal(code(reg({ phone: '01811000000', seats: 2 })).fields.seats.code, 'val.seats_left');
  assert.equal(code(reg({ phone: '01811000000', website: 'spam' })).code, 'BAD_REQUEST');
  // A transaction ID has at least six letters and digits.
  for (const txn_id of ['x', 'AB-12', '-- -- --']) assert.equal(code(reg({ phone: '01811000002', seats: 1, txn_id })).fields.txn_id.code, 'val.txn_short', txn_id);
  // A manager verifies against the bKash statement: the money comes in.
  assert.equal(taskOf().status, 'open');
  const paid = s.call(s.manager, 'registrations.paid', { id: r.record_id, account_id: s.ids.bkash }).data;
  assert.equal(taskOf().status, 'done');
  assert.equal(s.call(s.owner, 'money.get', { id: paid.data.entry_id }).data.entry.amount, 400);
  const got = s.call(s.manager, 'shop_events.get', { id: ev }).data;
  // The event itself carries no money totals; they are the Money tab's.
  assert.deepEqual([got.totals, got.left], [undefined, 1]);
  assert.equal(s.call(s.manager, 'shop_events.money', { id: ev }).data.collected.bkash, 400);
  // Checked: the email is the ticket, with everything about the purchase.
  const mail = s.state.mails[1];
  assert.equal(mail.to, 'nadia@example.com');
  assert.match(mail.subject, /^Your ticket: Pukur Paarer Golpokotha, /);
  // Each fact once, and one status line (owner's choice, 4 Dec 2026).
  assert.match(mail.body, /Seats: 2 seats\nEntry: Paid · Tk 400\n/);
  assert.match(mail.body, new RegExp(`Show this at the entrance: ${r.data.code.slice(0, 4)} ${r.data.code.slice(4)}`));
  assert.doesNotMatch(mail.body, /8N7A6B5C4D|01711222333/);
  assert.doesNotMatch(mail.body + mail.htmlBody, /confirm/i);
  assert.match(mail.htmlBody, new RegExp(`${r.data.code.slice(0, 4)} ${r.data.code.slice(4)}`));
  assert.match(mail.htmlBody, /NADIA|Nadia/);
  // Short: the opening, the facts once each, the closing line, the two links and the foot.
  assert.ok(mail.body.split('\n').length <= 20);
});

test('places: never more sold than set; customers see the number only for the last 10, then "sold out"; staff always see it', () => {
  const s = shop();
  setSettings(s, 'events', { 'events.public': true, 'events.max_seats': 50 });
  const ev = screening(s, { capacity: 14, price: 0, listed: true }).record_id;
  const seen = () => s.call(null, 'public.event', { id: ev }).data.event;
  const reg = (phone, seats) => s.call(null, 'public.register', { event_id: ev, name: 'Guest', phone, email: `${phone}@example.com`, seats }).data;
  assert.deepEqual([seen().left, seen().sold_out], [null, false]);
  // Asking for more than are left doesn't tell how many are, while that's private.
  const tooMany = code(reg('01811000010', 15)).fields.seats;
  assert.deepEqual([tooMany.code, tooMany.params.left], ['val.seats_left', null]);
  reg('01811000011', 4);
  assert.deepEqual([seen().left, seen().sold_out], [10, false]);
  assert.equal(code(reg('01811000012', 11)).fields.seats.params.left, 10);
  reg('01811000013', 10);
  assert.deepEqual([seen().left, seen().sold_out], [0, true]);
  assert.equal(s.call(null, 'public.events', {}).data.items[0].sold_out, true);
  assert.equal(code(reg('01811000014', 1)).fields.seats.code, 'val.seats_left');
  // Staff can't sell past the places either, and see the numbers.
  assert.equal(code(s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Walk-in', phone: '01811000015' })).fields.seats.code, 'val.seats_left');
  const got = s.call(s.manager, 'shop_events.get', { id: ev }).data;
  assert.deepEqual([got.taken, got.capacity, got.left], [14, 14, 0]);
});

test('at the shop: registered and paid at the counter; participants show members and loyalty customers', () => {
  const s = shop();
  const ev = screening(s).record_id;
  const c = s.call(s.manager, 'customers.save', { name: 'Arif', mobile: '01811000001' }).data.record_id;
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: c, number: 3 });
  const r = s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Arif', phone: '01811-000001', method: 'shop', account_id: s.ids.cash }).data;
  assert.equal(r.status, 'saved');
  // No place without its money: cash at the counter needs the account it goes into.
  assert.equal(s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Bina', phone: '01811000002', method: 'shop' }).data.error.fields.account_id.code, 'val.required');
  const people = s.call(s.manager, 'participants.list', { group: 'members' }).data.items;
  assert.deepEqual(people.map((p) => [p.name, p.member, p.events]), [['Arif', true, 1]]);
  const regs = s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations;
  assert.deepEqual(regs.map((x) => x.status), ['paid']);
  // Online there is no "pay at the shop".
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  assert.equal(s.call(null, 'public.register', { event_id: ev, name: 'Cara', phone: '01811000003', email: 'cara@example.com', method: 'shop' }).data.error.fields.method.code, 'val.required');
  assert.equal(s.call(s.staff, 'registrations.add', { event_id: ev, name: 'X', phone: '01811000009', method: 'shop' }).error.code, 'FORBIDDEN');
});

test('the public pages show events and how to pay, and nothing about customers, money or staff', () => {
  const s = shop();
  const ev = screening(s).record_id;
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Arif', phone: '01811000001', email: 'arif@example.com', method: 'shop', account_id: s.ids.cash });
  const all = JSON.stringify([s.call(null, 'public.events', {}).data, s.call(null, 'public.event', { id: ev }).data]);
  for (const secret of ['Arif', '01811000001', 'arif@example.com', 'REG-', 'entered_by', 'task', 'Test projector']) assert.ok(!all.includes(secret), secret);
  // The line under the list's heading is the shop's own, when set.
  setSettings(s, 'events', { 'events.intro': 'Films every Friday.', 'events.intro_bn': 'প্রতি শুক্রবার সিনেমা।' });
  assert.deepEqual(s.call(null, 'public.events', {}).data.intro, { en: 'Films every Friday.', bn: 'প্রতি শুক্রবার সিনেমা।' });
  // A draft or unlisted event isn't there at all.
  const hidden = s.call(s.manager, 'shop_events.save', { type_id: s.call(s.manager, 'event_types.list').data.items[0].id, title: 'Staff party', date: shift(today, 9), start: '18:00', end: '20:00', capacity: 20, listed: false, publish: true }).data.record_id;
  // Its page says no more than a wrong link's does.
  const none = s.call(null, 'public.event', { id: hidden }).data;
  assert.deepEqual([none.event, none.cancelled], [null, false]);
  assert.deepEqual(s.call(null, 'public.event', { id: 'SEV-NOSUCH' }).data, none);
  // The page offers no more places in one booking than the shop allows.
  assert.equal(s.call(null, 'public.event', { id: ev }).data.pay.max_seats, settingsOf(s, 'events')['events.max_seats']);
  assert.equal(s.call(null, 'public.photo', { id: hidden }).error.code, 'NOT_FOUND');
  // Staff-only actions need a sign-in.
  assert.equal(s.call(null, 'shop_events.get', { id: ev }).error.code, 'AUTH_REQUIRED');
});

test('an event\'s registrations download as PDF and Excel, kept for those who run events', () => {
  const s = shop();
  const ev = screening(s).record_id;
  s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Arif', phone: '01811000001', method: 'shop', account_id: s.ids.cash });
  const r = s.call(s.manager, 'shop_events.export', { id: ev }).data;
  assert.equal(s.call(s.manager, 'files.get', { id: r.data.xlsx }).data.name.endsWith('.xlsx'), true);
  assert.equal(s.call(s.staff, 'files.get', { id: r.data.pdf }).error.code, 'NOT_FOUND');
  // A sensitive list says so on the page.
  const pdf = Buffer.from(s.call(s.manager, 'files.get', { id: r.data.pdf }).data.data, 'base64').toString('utf8');
  assert.match(pdf, /class="secret">Confidential: for Biblion's managers and shareholders only/);
});

test('an unchecked payment holds its places only for a while; a transaction ID pays once', () => {
  const s = shop();
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  // Starts today at midnight: any hold has already run out (never past the start).
  const type = s.call(s.manager, 'event_types.save', { name: 'Talk', price: 100, capacity: 2, status: 'active', tasks: [] }).data.record_id;
  const ev = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Early talk', date: today, start: '00:00', end: '23:59', capacity: 2, price: 100, publish: true, ...BKASH }).data.record_id;
  const reg = (phone, txn, seats = 2) => s.call(null, 'public.register', { event_id: ev, name: 'N', phone, email: `${phone}@example.com`, method: 'bkash', txn_id: txn, seats }).data;
  const first = reg('01711000001', 'aaa111');
  assert.equal(first.data.status, 'pending');
  // Its hold is over: it shows as expired and its places are free again.
  const got = s.call(s.manager, 'shop_events.get', { id: ev }).data;
  assert.deepEqual([got.registrations[0].status, got.left], ['expired', 2]);
  // The same transaction ID can't pay for another registration (any case).
  assert.equal(code(reg('01711000002', 'AAA111')).fields.txn_id.code, 'val.txn_used');
  // The hourly job marks it expired; a second registration takes the places.
  assert.equal(s.server.job().event_holds, 1);
  const second = s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Cash', phone: '01711000003', method: 'shop', seats: 2, account_id: s.ids.cash }).data;
  assert.equal(second.status, 'saved');
  // Checking the expired one now: refused, its places are gone.
  assert.equal(code(s.call(s.manager, 'registrations.paid', { id: first.record_id, account_id: s.ids.bkash }).data).fields.seats.code, 'val.seats_left');
});

test('tickets are not refundable: a refund is at most what was paid; cancelling an event owes everyone their money back', () => {
  const s = shop();
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  const ev = screening(s, { capacity: 10 }).record_id;
  const r = s.call(null, 'public.register', { event_id: ev, name: 'Nadia', phone: '01711222333', email: 'nadia@example.com', method: 'bkash', txn_id: 'R1X2Y3', seats: 2 }).data;
  // Every ticket says so.
  s.call(s.manager, 'registrations.paid', { id: r.record_id, account_id: s.ids.bkash });
  const ticket = s.state.mails.find((m) => m.to === 'nadia@example.com' && /^Your ticket/.test(m.subject));
  assert.match(ticket.body, /Tickets are not refundable, unless Biblion cancels the event\./);
  // A manager may ask to pay back in an exceptional case, never more than was paid.
  const big = s.call(s.manager, 'registrations.cancel', { id: r.record_id, cancel_kind: 'customer', note: 'Asked', money: 'refund', amount: 500, account_id: s.ids.bkash }).data;
  assert.equal(code(big).fields.amount.code, 'val.refund_max');
  // A cash booking, then Biblion cancels the event: owed back in full, a task, an email.
  const cash = s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Arif', phone: '01811000001', email: 'arif@example.com', method: 'shop', seats: 1, account_id: s.ids.cash }).data;
  assert.equal(cash.status, 'saved');
  s.state.mails.length = 0;
  assert.equal(s.call(s.manager, 'shop_events.status', { id: ev, status: 'cancelled', reason: 'Projector broke' }).data.status, 'saved');
  // Its page now says it was cancelled, with the shop's foot.
  const gone = s.call(null, 'public.event', { id: ev }).data;
  assert.deepEqual([gone.event, gone.cancelled, typeof gone.shop.name], [null, true, 'string']);
  const regs = s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations;
  assert.deepEqual(regs.map((x) => x.status), ['refund_due', 'refund_due']);
  const mails = s.state.mails.map((m) => [m.to, /cancelled/.test(m.body), /send Tk 400 back to your bKash number/.test(m.body)]);
  assert.deepEqual(mails, [['nadia@example.com', true, true], ['arif@example.com', true, false]]);
  const tasks = s.call(s.owner, 'tasks.list', { date: today }).data.items.filter((t) => /^Send refund:/.test(t.title));
  assert.equal(tasks.length, 2);
  // Sending it records the money out and closes the task.
  assert.equal(s.call(s.manager, 'registrations.refund', { id: regs[0].id, account_id: s.ids.bkash }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations[0].status, 'cancelled');
  // The customer is told it was sent.
  assert.match(s.state.mails.at(-1).body, /We sent Tk 400 back to your bKash number/);
});

test('each event can take only some ways to pay; the payment steps can be written in Setup', () => {
  const s = shop();
  setSettings(s, 'events', {
    'events.public': true, 'events.bkash_number': '01700000000', 'events.bank_name': 'Made-up Bank', 'events.bank_account_name': 'Biblion', 'events.bank_account_no': '1234567',
    'events.bkash_steps': 'Send [amount] to [number]\nType the Transaction ID',
  });
  const all = screening(s, BKASH_BANK).record_id;
  const type = s.call(s.manager, 'shop_events.get', { id: all }).data.type_id;
  const bankOnly = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Bank only night', date: shift(today, 8), start: '18:00', end: '20:00', capacity: 10, price: 200, publish: true, ...BKASH_BANK, pay_methods: [{ method: 'bank' }] }).data.record_id;
  assert.deepEqual(s.call(null, 'public.event', { id: all }).data.event.ways, ['bkash', 'bank']);
  const pub = s.call(null, 'public.event', { id: bankOnly }).data;
  assert.deepEqual(pub.event.ways, ['bank']);
  // Only what this event offers is told: no bKash number.
  assert.deepEqual([pub.pay.bkash_number, pub.pay.bank_account_no], ['', '1234567']);
  assert.equal(pub.pay.steps.bkash.en, 'Send [amount] to [number]\nType the Transaction ID');
  assert.deepEqual(s.call(s.manager, 'shop_events.get', { id: bankOnly }).data.pay_choice, ['bank']);
  // A way the event doesn't take is refused.
  assert.equal(s.call(null, 'public.register', { event_id: bankOnly, name: 'Cara', phone: '01811000003', email: 'cara@example.com', method: 'bkash', txn_id: 'MADEUP1' }).data.error.fields.method.code, 'val.required');
  assert.equal(s.call(null, 'public.register', { event_id: bankOnly, name: 'Cara', phone: '01811000003', email: 'cara@example.com', method: 'bank', txn_id: 'MADEUP2' }).data.status, 'saved');
});

test('The shop has a colour and an event can have its own: on the public page and in the ticket email', () => {
  const s = shop();
  setSettings(s, 'events', { 'events.public': true });
  // The shop's colour to start with; the event has none of its own.
  const plain = screening(s, { price: 0, colour: '#5b8b77' }).record_id;
  assert.equal(s.call(s.manager, 'shop_events.get', { id: plain }).data.colour, '#5b8b77');
  assert.equal(s.call(null, 'public.event', { id: plain }).data.event.colour, '');
  // An autumn event in orange.
  const autumn = s.call(s.manager, 'shop_events.save', { type_id: s.call(s.manager, 'shop_events.get', { id: plain }).data.type_id, title: 'Autumn reading', date: shift(today, 9), start: '17:00', end: '18:00', capacity: 10, publish: true, colour: '#FF7A00' }).data.record_id;
  assert.equal(s.call(null, 'public.event', { id: autumn }).data.event.colour, '#ff7a00');
  assert.equal(s.call(null, 'public.events').data.shop.colour, '#5b8b77');
  // The owner changes the shop's colour: the plain event follows, the autumn one keeps its own.
  setSettings(s, 'shop', { 'shop.colour': '#1e6fff' });
  assert.equal(s.call(s.manager, 'shop_events.get', { id: plain }).data.colour, '#1e6fff');
  assert.equal(s.call(s.manager, 'shop_events.get', { id: autumn }).data.colour, '#ff7a00');
  assert.equal(s.call(s.manager, 'meta.get').data.shop.colour, '#1e6fff');
  // The ticket email carries the event's colour, darkened only as far as it needs to read on white.
  const reg = (ev, phone) => s.call(null, 'public.register', { event_id: ev, name: 'Guest', phone, email: `${phone}@example.com`, seats: 1 }).data;
  assert.equal(reg(autumn, '01711000001').status, 'saved');
  assert.equal(reg(plain, '01711000002').status, 'saved');
  const html = (phone) => s.state.mails.find((m) => m.to === `${phone}@example.com`).htmlBody;
  assert.match(html('01711000001'), /color:#a64f00/);
  assert.match(html('01711000002'), /color:#1b64e6/);
  assert.equal(code(s.call(s.manager, 'shop_events.save', { type_id: 'x', title: 'Bad', date: shift(today, 9), start: '17:00', end: '18:00', capacity: 10, colour: 'orange' })).fields.colour.code, 'val.format');
});

test('A mobile number typed in Bangla digits is the same number', () => {
  const s = shop();
  setSettings(s, 'events', { 'events.public': true });
  const ev = screening(s, { price: 0 }).record_id;
  const r = s.call(null, 'public.register', { event_id: ev, name: 'Nadia', phone: '০১৭১১-২২২৩৩৩', email: 'nadia@example.com', seats: 2 }).data;
  assert.equal(r.status, 'saved', JSON.stringify(r));
  assert.equal(s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations[0].phone, '01711222333');
});

test('About the shop and its opening hours reach the customer page only when written', () => {
  const s = shop();
  setSettings(s, 'events', { 'events.public': true });
  const before = s.call(null, 'public.events').data.shop;
  assert.deepEqual([before.about, before.hours], [{ en: '', bn: '' }, { en: '', bn: '' }]);
  setSettings(s, 'shop', { 'shop.about': 'A made-up bookstore café.', 'shop.hours': 'Saturday to Thursday 10am to 9pm\nFriday 3pm to 9pm', 'shop.hours_bn': 'শনি থেকে বৃহস্পতি সকাল ১০টা থেকে রাত ৯টা' });
  const after = s.call(null, 'public.events').data.shop;
  assert.equal(after.about.en, 'A made-up bookstore café.');
  assert.equal(after.hours.bn, 'শনি থেকে বৃহস্পতি সকাল ১০টা থেকে রাত ৯টা');
  assert.equal(after.tagline, 'Bookstore café and cultural space');
});
