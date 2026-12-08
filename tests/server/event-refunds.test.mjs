// Cancelling a registration: the payment is kept by rule; an exceptional
// refund is asked by a manager and decided by a shareholder, then paid from
// To pay. A payment never checked is either recorded and refunded, or
// nothing was received. The customer is told the reason from a short list.
// Holds: the hours promised are true, the managers are reminded, and a hold
// that runs out tells the customer.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BKASH_BANK, homeOf, setSettings, shop, unreadOf } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const HOUR = 3600000;
const code = (r) => (r.error || r.data.error);
// The refunds waiting for this person's decision (Home's waiting list).
const asked = (s, token) => homeOf(s, token).waiting.groups.flatMap((g) => g.items).filter((i) => i.text.t === 'ntf.refund_asked');

function evening(more = {}) {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000', 'events.bank_name': 'Made-up Bank', 'events.bank_account_name': 'Biblion', 'events.bank_account_no': '1234567' });
  const type = s.call(s.manager, 'event_types.save', { name: 'Talk', price: 200, capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const ev = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Poetry night', date: shift(today, 7), start: '18:00', end: '20:00', capacity: 4, price: 200, publish: true, ...BKASH_BANK, ...more }).data.record_id;
  const online = (name, n, fields = {}) => s.call(null, 'public.register', { event_id: ev, name, phone: `0181100000${n}`, email: `${name.toLowerCase()}@example.com`, method: 'bkash', txn_id: `TXN00000${n}`, payer: `0171100000${n}`, seats: 2, lang: 'en', ...fields }).data;
  const paid = (name, n, fields) => {
    const id = online(name, n, fields).record_id;
    s.call(s.manager, 'registrations.paid', { id, account_id: s.ids.bkash });
    return id;
  };
  const reg = (id) => s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations.find((r) => r.id === id);
  const mailsTo = (name) => s.state.mails.filter((m) => m.to === `${name.toLowerCase()}@example.com`);
  const cancel = (who, id, fields) => s.call(who, 'registrations.cancel', { id, cancel_kind: 'customer', ...fields });
  const lines = (who) => s.call(who, 'pay.list').data.rows.filter((r) => r.who === 'refund');
  return { s, ev, online, paid, reg, mailsTo, cancel, lines };
}

test('cancelling keeps the payment by rule; the email gives the reason from the list, never staff\'s own note', () => {
  const { s, paid, reg, mailsTo, cancel, lines } = evening();
  const id = paid('Nadia', 1);
  // The reason is asked for, from the list.
  assert.equal(code(s.call(s.manager, 'registrations.cancel', { id, note: 'Rude on the phone' })).fields.cancel_kind.code, 'val.required');
  assert.equal(cancel(s.staff, id, {}).error.code, 'FORBIDDEN');
  assert.equal(cancel(s.manager, id, { note: 'Rude on the phone', money: 'keep' }).data.status, 'saved');
  const r = reg(id);
  assert.deepEqual([r.status, r.cancel_kind, r.cancel_reason, r.refund_state || ''], ['cancelled', 'customer', 'Rude on the phone', '']);
  const mail = mailsTo('Nadia').at(-1);
  assert.match(mail.subject, /^Registration cancelled: Poetry night/);
  assert.match(mail.body, /Nadia, your registration is cancelled\. This ticket no longer works\./);
  assert.match(mail.body, /Reason: You asked us to cancel\./);
  assert.match(mail.body, /Tickets aren't refundable, so the Tk 400 stays with Biblion\./);
  assert.doesNotMatch(mail.body + mail.htmlBody, /Rude|refund is on its way|will send/);
  // Nothing is owed, nothing waits for anyone; the money stays collected.
  assert.deepEqual(lines(s.owner), []);
  assert.equal(s.call(s.owner, 'shop_events.money', { id: r.event_id }).data.collected.bkash, 400);
  // "The event changed" and "Other" read as they should ("Other" gives no reason line).
  const second = paid('Omar', 2);
  cancel(s.manager, second, { cancel_kind: 'event_changed' });
  assert.match(mailsTo('Omar').at(-1).body, /Reason: The event changed\./);
  const third = paid('Puja', 3);
  cancel(s.manager, third, { cancel_kind: 'other', note: 'Internal' });
  assert.doesNotMatch(mailsTo('Puja').at(-1).body, /Reason|Internal/);
});

test('an exceptional refund: a manager asks, a shareholder approves, it is paid from To pay and the customer is told each time', () => {
  const { s, ev, paid, reg, mailsTo, cancel, lines } = evening();
  const id = paid('Nadia', 1);
  // More than was paid is refused; the account it will go from is needed.
  assert.equal(code(cancel(s.manager, id, { money: 'refund', amount: 500, account_id: s.ids.bkash })).fields.amount.code, 'val.refund_max');
  assert.equal(code(cancel(s.manager, id, { money: 'refund', amount: 300 })).fields.account_id.code, 'val.required');
  const reply = cancel(s.manager, id, { money: 'refund', amount: 300, account_id: s.ids.bkash, note: 'Hospital' }).data;
  assert.deepEqual([reply.status, reply.data.refund], ['saved', 'requested']);
  assert.deepEqual([reg(id).status, reg(id).refund_state, reg(id).refund_amount], ['cancelled', 'requested', 300]);
  assert.match(mailsTo('Nadia').at(-1).body, /We are checking whether we can return your Tk 300\./);
  // Not owed until a shareholder says so; the manager can't decide it.
  assert.deepEqual(lines(s.owner), []);
  assert.equal(s.call(s.manager, 'registrations.refund_decide', { id, decision: 'approve' }).error.code, 'FORBIDDEN');
  // It waits in the shareholder's approvals.
  assert.deepEqual(asked(s, s.owner).map((i) => [i.text.p.by, i.text.p.name, i.text.p.amount.m]), [['Manager', 'Nadia', 300]]);
  // In Notifications it is under Events, not Money.
  assert.deepEqual(s.call(s.owner, 'notify.list', { area: 'events' }).data.items.map((n) => n.text.t), ['ntf.refund_asked']);
  assert.deepEqual(asked(s, s.manager), []);
  assert.equal(s.call(s.owner, 'registrations.refund_decide', { id, decision: 'approve' }).data.status, 'saved');
  assert.equal(code(s.call(s.owner, 'registrations.refund_decide', { id, decision: 'refuse' })).code, 'ALREADY_DECIDED');
  assert.match(mailsTo('Nadia').at(-1).body, /We will send Tk 300 back to your bKash number, and email you when it is sent\./);
  assert.deepEqual(unreadOf(s, s.manager).filter((n) => n.text.t === 'ntf.refund_approved').map((n) => n.text.p.name), ['Nadia']);
  // Now it is a refund to send, in To pay, for those who run events.
  const [line] = lines(s.manager);
  assert.deepEqual([line.name, line.amount, line.event, line.way, line.to, line.pay.kind], ['Nadia', 300, 'Poetry night', 'bkash', '01711000001', 'expense']);
  assert.equal(s.call(s.staff, 'pay.list').error.code, 'FORBIDDEN');
  // Paid whole, under Customer refunds: any other amount is refused.
  const pay = (amount) => s.call(s.manager, 'money.save', { ...line.pay, date: today, amount, account_id: s.ids.bkash });
  assert.equal(code(pay(200)).fields.amount.code, 'val.refund_amount');
  const entry = pay(300).data.record_id;
  const got = s.call(s.owner, 'money.get', { id: entry }).data.entry;
  assert.deepEqual([got.kind, got.amount, got.event_id, got.category], ['expense', 300, ev, 'Customer refunds']);
  assert.deepEqual([reg(id).refund_state, reg(id).refund_entry, lines(s.manager)], ['paid', entry, []]);
  const sent = mailsTo('Nadia').at(-1);
  assert.match(sent.subject, /^Refund sent: Poetry night/);
  assert.match(sent.body, /We sent Tk 300 back to your bKash number\. If it has not arrived in 3 days, call us\./);
  // Paying it twice is refused.
  assert.equal(code(pay(300)).fields.refund_id.code, 'val.refund_not_open');
  const money = s.call(s.owner, 'shop_events.money', { id: ev }).data;
  assert.deepEqual([money.collected.bkash, money.refunded], [400, 300]);
});

test('a refund refused stays cancelled with the payment kept; a shareholder cancelling approves in the same step', () => {
  const { s, paid, reg, mailsTo, cancel, lines } = evening();
  const id = paid('Nadia', 1);
  cancel(s.manager, id, { money: 'refund', account_id: s.ids.bkash });
  assert.equal(reg(id).refund_amount, 400);
  assert.equal(s.call(s.owner, 'registrations.refund_decide', { id, decision: 'refuse' }).data.status, 'saved');
  assert.deepEqual([reg(id).status, reg(id).refund_state, lines(s.owner)], ['cancelled', 'refused', []]);
  assert.deepEqual(unreadOf(s, s.manager).filter((n) => n.text.t === 'ntf.refund_refused').length, 1);
  assert.match(mailsTo('Nadia').at(-1).body, /Tickets aren't refundable, so the Tk 400 stays with Biblion\./);
  // The owner's own: approved at once, to a bank account in the bank's words.
  const bank = paid('Omar', 2, { method: 'bank' });
  const one = cancel(s.owner, bank, { money: 'refund', amount: 100, account_id: s.ids.bkash }).data;
  assert.equal(one.data.refund, 'approved');
  assert.match(mailsTo('Omar').at(-1).body, /We will send Tk 100 back to your bank account, and email you when it is sent\./);
  assert.deepEqual(lines(s.owner).map((l) => [l.name, l.amount]), [['Omar', 100]]);
  assert.deepEqual(asked(s, s.owner), []);
});

test('cancelling a payment never checked: recorded and refunded, or nothing was received; never a promise of money nobody saw', () => {
  const { s, ev, online, reg, mailsTo, cancel, lines } = evening();
  // Nothing was received: a plain cancellation, no word of a refund.
  const a = online('Nadia', 1).record_id;
  assert.equal(cancel(s.manager, a, { money: 'none' }).data.status, 'saved');
  const plain = mailsTo('Nadia').at(-1).body;
  assert.match(plain, /Nadia, your registration is cancelled\./);
  assert.match(plain, /We could not find a payment for this registration\./);
  assert.doesNotMatch(plain, /refund|send .* back|This ticket no longer works|not refunded/i);
  assert.deepEqual([reg(a).status, reg(a).refund_state || '', reg(a).entry_id], ['cancelled', '', '']);
  // They did pay: the payment is recorded first (the account it came into is needed), then refunded.
  const b = online('Omar', 2).record_id;
  assert.equal(code(cancel(s.owner, b, { money: 'refund', account_id: s.ids.bkash })).fields.paid_into.code, 'val.required');
  assert.equal(cancel(s.owner, b, { money: 'refund', account_id: s.ids.bkash, paid_into: s.ids.bkash }).data.data.refund, 'approved');
  // They never had a ticket, so the email doesn't speak of one.
  assert.match(mailsTo('Omar').at(-1).body, /Omar, your registration is cancelled\.\n/);
  assert.doesNotMatch(mailsTo('Omar').at(-1).body, /ticket no longer works/);
  const r = reg(b);
  assert.equal(s.call(s.owner, 'money.get', { id: r.entry_id }).data.entry.amount, 400);
  assert.deepEqual(lines(s.owner).map((l) => [l.name, l.amount]), [['Omar', 400]]);
  const money = s.call(s.owner, 'shop_events.money', { id: ev }).data;
  assert.deepEqual([money.collected.bkash, money.waiting.count], [400, 0]);
});

test('Biblion cancels the event: paid tickets are owed back; a payment never checked goes to the managers first', () => {
  const { s, ev, online, paid, reg, mailsTo, lines } = evening();
  const a = paid('Nadia', 1);
  const b = online('Omar', 2).record_id;
  s.call(s.manager, 'shop_events.status', { id: ev, status: 'cancelled', reason: 'Speaker is ill' });
  assert.deepEqual([reg(a).status, reg(b).status], ['refund_due', 'unchecked']);
  assert.match(mailsTo('Nadia').at(-1).body, /We will send Tk 400 back to your bKash number/);
  const told = mailsTo('Omar').at(-1).body;
  assert.match(told, /If you paid, we will check your payment and send it back in full\./);
  assert.doesNotMatch(told, /We will send Tk/);
  // Only the checked one is a refund to send; the other is on the managers' list to check.
  assert.deepEqual(lines(s.manager).map((l) => l.name), ['Nadia']);
  const tasks = s.call(s.owner, 'tasks.list', { date: today }).data.items.filter((t) => t.status === 'open').map((t) => t.title.replace(/:.*/, ''));
  assert.deepEqual(tasks.sort(), ['Check payment, refund if it came', 'Send refund']);
  // Checked: the money is recorded and owed straight back, with no ticket.
  const before = mailsTo('Omar').length;
  s.call(s.manager, 'registrations.paid', { id: b, account_id: s.ids.bkash });
  assert.deepEqual([reg(b).status, mailsTo('Omar').length], ['refund_due', before]);
  // "Send refund" on the event's page tells the customer too.
  s.call(s.manager, 'registrations.refund', { id: b, account_id: s.ids.bkash });
  assert.match(mailsTo('Omar').at(-1).subject, /^Refund sent/);
  // The other one paid from To pay.
  const [line] = lines(s.manager);
  assert.equal(s.call(s.manager, 'money.save', { ...line.pay, date: today, amount: 400, account_id: s.ids.bkash }).data.status, 'saved');
  assert.deepEqual([reg(a).status, mailsTo('Nadia').at(-1).subject.replace(/: .*/, '')], ['cancelled', 'Refund sent']);
});

test('the hours promised are true: the hold, or "before the event starts"; a reminder at half-time; a hold that ends tells the customer', () => {
  const { s, ev, online, reg, mailsTo } = evening();
  setSettings(s, 'events', { 'events.hold_hours': 6 });
  const a = online('Nadia', 1);
  assert.equal(a.data.hours, 6);
  assert.match(mailsTo('Nadia')[0].body, /within 6 hours/);
  // The managers have a task from the first minute.
  const task = () => s.call(s.owner, 'tasks.list', { date: today }).data.items.find((t) => /^Check payment: Nadia/.test(t.title));
  assert.equal(task().status, 'open');
  // Nothing at two hours; at half-time each manager is reminded, once.
  const told = (id) => unreadOf(s, s.manager).filter((n) => n.text.t === id);
  s.state.now += 2 * HOUR;
  s.server.job();
  assert.equal(told('ntf.hold_half').length, 0);
  s.state.now += 1.5 * HOUR;
  s.server.job();
  s.server.job();
  assert.deepEqual(told('ntf.hold_half').map((n) => [n.text.p.name, n.text.p.hours]), [['Nadia', 3]]);
  // The hold ends with no decision: the places are free, the customer and the managers are told.
  s.state.now += 3 * HOUR;
  assert.equal(s.server.job().event_holds, 1);
  assert.deepEqual([reg(a.record_id).status, s.call(null, 'public.event', { id: ev }).data.event.left], ['expired', 4]);
  const mail = mailsTo('Nadia').at(-1);
  assert.match(mail.subject, /^We couldn't confirm your payment: Poetry night/);
  assert.match(mail.body, /Nadia, we couldn't confirm your payment in time, so your seats are released\./);
  assert.match(mail.body, /If you did pay, reply to this email or call us with your transaction ID and we'll sort it out\./);
  assert.equal(told('ntf.hold_ended').length, 1);
  assert.notEqual(task().status, 'open');
  // Told once.
  s.state.now += HOUR;
  s.server.job();
  assert.equal(mailsTo('Nadia').length, 2);
  // Still verifiable afterwards while places remain: then the ticket goes.
  assert.equal(s.call(s.manager, 'registrations.paid', { id: a.record_id, account_id: s.ids.bkash }).data.status, 'saved');
  assert.match(mailsTo('Nadia').at(-1).subject, /^Your ticket/);
});

test('an event that starts before the hold would end promises only "before the event starts"', () => {
  const { s, online, mailsTo } = evening({ date: today, start: '18:00', end: '20:00' });
  const a = online('Nadia', 1);
  assert.equal(a.data.hours, 0);
  const body = mailsTo('Nadia')[0].body;
  assert.match(body, /before the event starts/);
  assert.doesNotMatch(body, /within \d+ hours/);
  // At the start the hold is over.
  s.state.now = Date.parse(`${today}T18:00:00+06:00`);
  assert.equal(s.server.job().event_holds, 1);
});
