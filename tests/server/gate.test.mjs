// The gate on an event's day: anyone signed in checks people in by scanning
// the ticket or ticking a name; what can't come in is refused with why.
// Gate staff see no money, emails or whole mobile numbers.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ticketParts } from '../../shared/lib/ticket.js';
import { BKASH, setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const SITE = 'https://example.org/app/';

// A shop at midday with a paid event today (and one next week), and
// registrations of each kind for today's. (A registration to be paid at the
// entrance is made only by a customer, for an event that takes cash there:
// event-payment.test.mjs has it at the gate.)
function gateDay() {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000' });
  const type = s.call(s.manager, 'event_types.save', { name: 'Talk', price: 200, capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const event = (title, date, more = {}) => s.call(s.manager, 'shop_events.save', { type_id: type, title, date, start: '18:00', end: '20:00', capacity: 30, price: 200, publish: true, ...BKASH, ...more }).data.record_id;
  const ev = event('Poetry night', today);
  const later = event('Next week', shift(today, 7));
  const add = (event_id, name, phone, more = {}) => s.call(s.manager, 'registrations.add', { event_id, name, phone, email: `${phone}@example.com`, method: 'shop', site: SITE, ...more }).data.record_id;
  // What the customer is given at once: the page of a registration still being checked.
  let unpaidPage = '';
  const online = (name, phone, txn) => {
    const reply = s.call(null, 'public.register', { event_id: ev, name, phone, email: `${phone}@example.com`, method: 'bkash', txn_id: txn, seats: 1, site: SITE }).data;
    unpaidPage = reply.data.page;
    return reply.record_id;
  };
  const regs = {
    paid: add(ev, 'Arif Hossain', '01811000001', { seats: 2, account_id: s.ids.cash }),
    second: add(ev, 'Bina Das', '01811000002', { account_id: s.ids.cash }),
    unpaid: online('Chitra Roy', '01811000003', 'TXN0000001'),
    gone: add(ev, 'Dipu Khan', '01811000004', { account_id: s.ids.cash }),
    other: add(later, 'Emon Ali', '01811000005', { account_id: s.ids.cash }),
  };
  const view = (id) => s.call(s.manager, 'shop_events.get', { id }).data.registrations;
  const token = (id, event = ev) => ticketParts(view(event).find((r) => r.id === id).ticket).token;
  // The ticket Dipu still holds after his registration is cancelled.
  const old = token(regs.gone);
  s.call(s.manager, 'registrations.cancel', { id: regs.gone, cancel_kind: 'customer', money: 'keep' });
  return { s, ev, later, regs, token, view, old, unpaidPage };
}

test('the ticket check: made on the server from a kept secret; a changed code or check is no ticket', () => {
  const { s, ev, regs, token } = gateDay();
  const t = token(regs.paid);
  assert.match(t, /^[A-Z2-9]{8}\.[a-z2-9]{6}$/);
  // The same registration always gets the same link; another one a different check.
  assert.equal(token(regs.paid), t);
  assert.notEqual(token(regs.second).split('.')[1], t.split('.')[1]);
  assert.equal(s.state.props.TICKET_SECRET.length >= 32, true);
  const check = (text) => s.call(s.staff, 'gate.check', { event_id: ev, t: text }).data.data;
  // A right code with a wrong check, a bare code, a made-up one: unknown, nothing told.
  const [code, sum] = t.split('.');
  const wrong = `${code}.${sum.slice(1)}${sum[0] === 'a' ? 'b' : 'a'}`;
  for (const text of [wrong, code, 'ZZZZ2222.abcdef', 'hello', `${SITE}#/gate?t=${wrong}`]) assert.deepEqual(check(text), { result: 'unknown' }, text);
  // The whole link from the QR code, or the token alone, lets them in.
  assert.equal(check(`${SITE}#/gate?t=${t}`).result, 'came');
  // The public page never gets a check for a registration still to be checked.
  const pending = s.call(null, 'public.register', { event_id: ev, name: 'Fahim', phone: '01811000009', email: 'fahim@example.com', method: 'bkash', txn_id: 'TXN0000009', seats: 1, site: SITE }).data;
  assert.equal(pending.data.ticket, undefined);
  assert.doesNotMatch(JSON.stringify([pending, s.call(null, 'public.event', { id: ev }).data, s.call(null, 'public.events', {}).data]), /gate\?t=|TICKET_SECRET/);
});

test('scanning marks came at once, with when and by whom; each ticket that can\'t come in is refused and nothing is marked', () => {
  const { s, ev, later, regs, token, view, old, unpaidPage } = gateDay();
  const check = (t, event_id = ev, who = s.staff) => s.call(who, 'gate.check', { event_id, t }).data.data;
  const first = check(token(regs.paid));
  assert.deepEqual([first.result, first.name, first.seats, first.event.came, first.event.of], ['came', 'Arif Hossain', 2, 2, 3]);
  const row = view(ev).find((r) => r.id === regs.paid);
  assert.deepEqual([row.came, row.came_at, row.came_by_name], [true, new Date(s.state.now).toISOString(), 'Staff']);
  // Again: already came, with the time; still one arrival.
  s.state.now += 60000;
  const again = check(token(regs.paid));
  assert.deepEqual([again.result, again.came_at, again.event.came], ['already', row.came_at, 2]);
  // Cancelled; another event's ticket (its title and date); not a ticket yet.
  assert.equal(check(old).result, 'cancelled');
  assert.equal(view(ev).find((r) => r.id === regs.gone).ticket, '');
  const other = check(token(regs.other, later));
  assert.deepEqual([other.result, other.event.title, other.event.date, other.name], ['other', 'Next week', shift(today, 7), undefined]);
  assert.equal(view(ev).filter((r) => r.came).length, 1);
  assert.equal(view(later).filter((r) => r.came).length, 0);
  // A payment not yet checked: its tick and its scan say so (send to the manager), and mark nothing.
  const unpaid = s.call(s.staff, 'gate.came', { id: regs.unpaid, came: true }).data.data;
  assert.deepEqual([unpaid.result, unpaid.event.came], ['checking', 2]);
  const waiting = ticketParts(unpaidPage).token;
  assert.equal(s.call(null, 'public.ticket', { t: waiting }).data.ticket.scan.includes(waiting), true);
  assert.deepEqual([check(waiting).result, Boolean(view(ev).find((r) => r.id === regs.unpaid).came)], ['checking', false]);
  assert.match(s.state.mails.find((m) => /Chitra|01811000003/.test(`${m.to}`)).body, /Open your registration: \S+#\/t\//);
  // Once the manager checks the payment it is a ticket.
  s.call(s.manager, 'registrations.paid', { id: regs.unpaid, account_id: s.ids.bkash });
  assert.equal(check(token(regs.unpaid)).result, 'came');
  // The same scan sent twice (a retry) marks once.
  const op = 'op-gate-1';
  const one = s.call(s.staff, 'gate.came', { id: regs.second, came: true }, op).data;
  assert.deepEqual([one.data.result, s.call(s.staff, 'gate.came', { id: regs.second, came: true }, op).data], ['came', one]);
});

test('the gate by role: everyone signed in for today\'s event, other days only those who run events; no money, email or whole mobile', () => {
  const { s, ev, later, regs, token } = gateDay();
  assert.equal(s.call(null, 'gate.list', {}).error.code, 'AUTH_REQUIRED');
  assert.equal(s.call(null, 'gate.check', { t: token(regs.paid) }).error.code, 'AUTH_REQUIRED');
  for (const who of ['staff', 'manager', 'owner']) {
    // Today's only event opens by itself.
    const got = s.call(s[who], 'gate.list', {}).data;
    assert.deepEqual([got.today.map((e) => e.title), got.event.title, got.event.came, got.event.of], [['Poetry night'], 'Poetry night', 0, 3], who);
    assert.deepEqual(Object.keys(got.rows[0]).sort(), ['came', 'came_at', 'code', 'id', 'name', 'phone4', 'seats', 'state'], who);
    assert.deepEqual(got.rows.map((r) => [r.name, r.phone4, r.state]), [
      ['Arif Hossain', '0001', 'valid'], ['Bina Das', '0002', 'valid'], ['Chitra Roy', '0003', 'checking'], ['Dipu Khan', '0004', 'cancelled'],
    ], who);
    // Nothing of the money, the emails, the whole numbers or the transaction.
    assert.doesNotMatch(JSON.stringify(got), /example\.com|018110000|TXN0|amount|method|"price"|entry|payer/, who);
  }
  // Another day's event: refused to staff in every way, open to those who run events.
  assert.equal(s.call(s.staff, 'gate.list', { event_id: later }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'gate.came', { id: regs.other, came: true }).data.error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'gate.check', { event_id: later, t: token(regs.other, later) }).data.error.code, 'FORBIDDEN');
  // Opened from the ticket's own link (no event chosen): staff are told whose day it is, no more.
  assert.deepEqual(Object.keys(s.call(s.staff, 'gate.check', { t: token(regs.other, later) }).data.data).sort(), ['event', 'result']);
  assert.deepEqual(s.call(s.staff, 'gate.list', {}).data.others, []);
  // Yesterday's event: the manager may still mark it, staff not.
  s.state.now += 86400000;
  assert.equal(s.call(s.staff, 'gate.list', { event_id: ev }).error.code, 'FORBIDDEN');
  const late = s.call(s.manager, 'gate.list', {}).data;
  assert.deepEqual([late.today, late.others.map((e) => e.title), late.event], [[], ['Poetry night'], null]);
  assert.equal(s.call(s.manager, 'gate.check', { event_id: ev, t: token(regs.paid) }).data.data.result, 'came');
  // A reply to a scan carries the name, the places and the count: no money.
  const reply = s.call(s.owner, 'gate.check', { event_id: ev, t: token(regs.paid) }).data.data;
  assert.deepEqual(Object.keys(reply).sort(), ['came_at', 'event', 'id', 'name', 'result', 'seats']);
  assert.deepEqual(Object.keys(reply.event).sort(), ['came', 'date', 'id', 'of', 'start', 'title', 'title_bn']);
});

test('a tick by mistake: whoever ticked may undo it for five minutes, those who run events any time', () => {
  const { s, regs } = gateDay();
  const tick = (who, came) => s.call(who, 'gate.came', { id: regs.paid, came }).data;
  assert.equal(tick(s.staff, true).data.result, 'came');
  // Someone else on the gate can't undo it; the one who ticked can.
  const second = s.call(s.owner, 'users.save', { display_name: 'Second', username: 'second', role_id: 'ROL-STAFF', status: 'active', password: 'temp-second-1' });
  assert.equal(second.data.status, 'saved');
  const other = s.call(null, 'auth.login', { username: 'second', password: 'temp-second-1' }).data.data.token;
  s.call(other, 'auth.first_password', { next: 'second-pass' });
  assert.equal(tick(other, false).error.code, 'FORBIDDEN');
  s.state.now += 4 * 60000;
  const undone = tick(s.staff, false).data;
  assert.deepEqual([undone.result, undone.event.came, undone.came_at], ['undone', 0, '']);
  // After five minutes only those who run events.
  assert.equal(tick(s.staff, true).data.result, 'came');
  s.state.now += 6 * 60000;
  assert.equal(tick(s.staff, false).error.code, 'FORBIDDEN');
  assert.equal(tick(s.manager, false).data.result, 'undone');
});

test('on the event\'s page: came counts places; everyone came marks only those with a ticket', () => {
  const { s, ev, regs, view } = gateDay();
  assert.equal(s.call(s.staff, 'registrations.came', { event_id: ev, came: true }).error.code, 'FORBIDDEN');
  assert.deepEqual(s.call(s.manager, 'registrations.came', { id: regs.paid, came: true }).data.data, { came: 2, of: 3 });
  assert.equal(s.call(s.manager, 'registrations.came', { id: regs.unpaid, came: true }).data.error.code, 'CONFLICT');
  assert.deepEqual(s.call(s.manager, 'registrations.came', { event_id: ev, came: true }).data.data, { came: 3, of: 3 });
  assert.deepEqual(view(ev).filter((r) => r.came).map((r) => r.name).sort(), ['Arif Hossain', 'Bina Das']);
  // The money and the report still count them.
  const money = s.call(s.owner, 'shop_events.money', { id: ev }).data;
  assert.deepEqual([money.collected.shop, money.waiting.count], [800, 1]);
});
