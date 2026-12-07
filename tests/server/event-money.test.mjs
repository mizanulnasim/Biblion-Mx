// An event's money: collected by way of paying, waiting to be checked,
// refunded, the entries marked "For event" and the result; who came; what
// each role sees; and the report "Events: income, cost and result".

import test from 'node:test';
import assert from 'node:assert/strict';
import { BKASH_BANK, setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const tomorrow = shift(today, 1);
const id = (reply) => reply.data.record_id;

// Midday today, a film night tomorrow (Tk 200 a place): Arif pays cash for
// two places, Bina by bKash and Chitra by bank (both checked), Dola's bKash
// payment still waits, and Emon paid cash, cancelled and got Tk 150 back.
function filmNight() {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', { 'events.public': true, 'events.bkash_number': '01700000000', 'events.bank_account_no': '1234567890' });
  const type = id(s.call(s.manager, 'event_types.save', { name: 'Movie screening', price: 200, capacity: 30, status: 'active', tasks: [] }));
  const ev = id(s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Hirak Rajar Deshe', date: tomorrow, start: '18:00', end: '20:00', capacity: 20, price: 200, publish: true, no_tasks: true, ...BKASH_BANK }));
  const add = (name, phone, fields) => id(s.call(s.manager, 'registrations.add', { event_id: ev, name, phone, ...fields }));
  const regs = {
    arif: add('Arif', '01811000001', { method: 'shop', seats: 2, account_id: s.ids.cash }),
    bina: add('Bina', '01811000002', { method: 'bkash', txn_id: 'BKASH00001' }),
    chitra: add('Chitra', '01811000003', { method: 'bank', txn_id: 'BANK000001' }),
    dola: add('Dola', '01811000004', { method: 'bkash', txn_id: 'BKASH00002' }),
    emon: add('Emon', '01811000005', { method: 'shop', account_id: s.ids.cash }),
  };
  s.call(s.manager, 'registrations.paid', { id: regs.bina, account_id: s.ids.bkash });
  s.call(s.manager, 'registrations.paid', { id: regs.chitra, account_id: s.ids.bkash });
  // An exceptional refund: the manager asks, a shareholder approves, and it is paid from To pay.
  assert.equal(s.call(s.manager, 'registrations.cancel', { id: regs.emon, cancel_kind: 'customer', note: 'Fell ill', money: 'refund', amount: 150, account_id: s.ids.cash }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'registrations.refund_decide', { id: regs.emon, decision: 'approve' }).data.status, 'saved');
  const line = s.call(s.manager, 'pay.list').data.rows.find((r) => r.who === 'refund');
  assert.equal(s.call(s.manager, 'money.save', { ...line.pay, date: today, amount: line.amount }).data.status, 'saved');
  const cost = (token, amount, more = {}) => s.call(token, 'money.save', { kind: 'expense', date: today, amount, account_id: s.ids.cash, category_id: s.ids.milk, event_id: ev, ...more });
  return { s, ev, type, regs, cost, money: (token) => s.call(token, 'shop_events.money', { id: ev }) };
}

test('an event\'s money: collected by way of paying, waiting, refunded, its costs and what it made', () => {
  const { s, ev, cost, money } = filmNight();
  const snacks = id(cost(s.manager, 300, { note: 'Snacks' }));
  id(cost(s.owner, 500, { note: 'Projector hire' }));
  // Other money it brought in, and an entry that is for no event.
  id(s.call(s.owner, 'money.save', { kind: 'income', date: today, amount: 1000, account_id: s.ids.cash, note: 'Sponsor', event_id: ev }));
  id(s.call(s.owner, 'money.save', { kind: 'expense', date: today, amount: 70, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Milk' }));
  const m = money(s.owner).data;
  // Emon's Tk 200 came in and Tk 150 went back; the registrations' own
  // entries are counted once, as collected.
  assert.deepEqual(m.collected, { shop: 600, bkash: 200, bank: 200 });
  assert.deepEqual([m.collected_total, m.waiting, m.refunded, m.free], [1000, { count: 1, amount: 200 }, 150, 0]);
  assert.deepEqual(m.costs.map((x) => [x.note, x.amount, x.entered_by_name, x.event]), [['Snacks', 300, 'Manager', 'Hirak Rajar Deshe'], ['Projector hire', 500, 'Owner', 'Hirak Rajar Deshe']]);
  assert.deepEqual([m.spent, m.other_total, m.all, m.result], [800, 1000, true, 1050]);
  // A registration's income entry and its refund name the event too.
  const entries = s.call(s.owner, 'money.list', { q: 'Hirak Rajar Deshe' }).data.items;
  assert.equal(entries.filter((x) => x.event === 'Hirak Rajar Deshe').length, 8);
  // A correction keeps the event: the new amount counts, the old entry not.
  assert.equal(cost(s.owner, 350, { note: 'Snacks', replaces: snacks, reason: 'Wrong amount' }).data.status, 'saved');
  assert.deepEqual([money(s.owner).data.spent, money(s.owner).data.costs.length], [850, 2]);
  // A correction that takes the event off takes the cost off the event.
  const again = money(s.owner).data.costs.find((x) => x.note === 'Snacks').id;
  assert.equal(s.call(s.owner, 'money.save', { kind: 'expense', date: today, amount: 350, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Snacks', replaces: again, reason: 'Not for the event' }).data.status, 'saved');
  assert.deepEqual([money(s.owner).data.spent, money(s.owner).data.result], [500, 1350]);
  // A cancelled cost no longer counts.
  const projector = money(s.owner).data.costs[0].id;
  s.call(s.owner, 'money.cancel', { id: projector, reason: 'Entered twice' });
  assert.deepEqual([money(s.owner).data.spent, money(s.owner).data.result], [0, 1850]);
});

test('a registration\'s payment corrected or cancelled in Money changes what the event collected, and is never counted twice', () => {
  const { s, ev, regs, money } = filmNight();
  const entryOf = (reg) => s.call(s.owner, 'shop_events.get', { id: ev }).data.registrations.find((r) => r.id === reg).entry_id;
  const bina = s.call(s.owner, 'money.get', { id: entryOf(regs.bina) }).data.entry;
  assert.deepEqual([bina.kind, bina.amount, bina.event_id], ['income', 200, ev]);
  // bKash kept Tk 20: the entry is corrected to what arrived.
  const fixed = s.call(s.owner, 'money.save', { kind: 'income', date: bina.date, amount: 180, account_id: bina.account_id, note: bina.note, ref: bina.ref, event_id: ev, replaces: bina.id, reason: 'bKash charge' }).data;
  assert.equal(fixed.status, 'saved');
  let m = money(s.owner).data;
  assert.deepEqual([m.collected.bkash, m.collected_total, m.other.length, m.result], [180, 980, 0, 830]);
  // The corrected entry cancelled: nothing collected for that registration.
  s.call(s.owner, 'money.cancel', { id: fixed.record_id, reason: 'Never arrived' });
  m = money(s.owner).data;
  assert.deepEqual([m.collected.bkash, m.collected_total, m.result], [0, 800, 650]);
});

test('"For event" on a money entry: the event must exist; other kinds don\'t take it; entries without it are as before', () => {
  const { s, ev, cost, money } = filmNight();
  assert.equal(cost(s.manager, 100, { event_id: 'SEV-000000000000' }).data.error.fields.event_id.code, 'val.not_found');
  // A transfer is no cost: the event is left off it.
  const transfer = id(s.call(s.owner, 'money.save', { kind: 'transfer', date: today, amount: 50, account_id: s.ids.cash, to_account_id: s.ids.bkash, event_id: ev }));
  assert.equal(s.call(s.owner, 'money.get', { id: transfer }).data.entry.event_id, '');
  // An entry without it (as every entry before this) reads as for no event.
  const plain = id(s.call(s.manager, 'money.save', { kind: 'expense', date: today, amount: 70, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Milk' }));
  const got = s.call(s.manager, 'money.get', { id: plain }).data.entry;
  assert.deepEqual([got.event_id, got.event], ['', '']);
  assert.deepEqual([money(s.owner).data.costs.length, money(s.owner).data.spent], [0, 0]);
  // The money form offers recent and upcoming events.
  assert.deepEqual(s.call(s.manager, 'money.boot').data.events, [{ id: ev, title: 'Hirak Rajar Deshe', date: tomorrow }]);
  // A vendor's bill can be a cost of the event too.
  const vendor = id(s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Sound House', status: 'active' }));
  id(s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: today, amount: 900, party_id: vendor, ref: 'SH-17', event_id: ev }));
  assert.deepEqual(money(s.owner).data.costs.map((x) => [x.kind, x.party, x.amount]), [['vendor_purchase_credit', 'Sound House', 900]]);
});

test('each role: staff get no event money; a manager the registrations\' figures and their own costs; a shareholder everything', () => {
  const { s, ev, cost, money } = filmNight();
  id(cost(s.manager, 300, { note: 'Snacks' }));
  id(cost(s.owner, 500, { note: 'Projector hire' }));
  id(s.call(s.owner, 'money.save', { kind: 'income', date: today, amount: 1000, account_id: s.ids.cash, note: 'Sponsor', event_id: ev }));
  assert.equal(money(s.staff).error.code, 'FORBIDDEN');
  const mine = money(s.manager).data;
  // What the manager already sees on the registrations, and only the
  // entries the money screen shows them: so no result.
  assert.deepEqual([mine.collected_total, mine.waiting.amount, mine.refunded], [1000, 200, 150]);
  assert.deepEqual([mine.costs.map((x) => x.note), mine.spent, mine.other, mine.other_total, mine.all, mine.result], [['Snacks'], 300, [], 0, false, null]);
  const all = money(s.owner).data;
  assert.deepEqual([all.costs.length, all.spent, all.other_total, all.all, all.result], [2, 800, 1000, true, 1050]);
  // Staff see the event, its places and how many came, and no registrations or money.
  const seen = s.call(s.staff, 'shop_events.get', { id: ev }).data;
  assert.deepEqual([seen.places, seen.registrations], [{ registered: 5, confirmed: 4, came: 0 }, undefined]);
  assert.equal(s.call(s.staff, 'money.save', { kind: 'expense', date: today, amount: 10, account_id: s.ids.cash, category_id: s.ids.milk, event_id: ev }).error.code, 'FORBIDDEN');
});

test('who came: ticked from the event\'s day on, one registration or everyone confirmed', () => {
  const { s, ev, regs } = filmNight();
  const came = (token, fields) => s.call(token, 'registrations.came', fields);
  const places = () => s.call(s.manager, 'shop_events.get', { id: ev }).data.places;
  assert.deepEqual(places(), { registered: 5, confirmed: 4, came: 0 });
  assert.equal(s.call(s.manager, 'shop_events.get', { id: ev }).data.came_open, false);
  assert.equal(came(s.manager, { id: regs.arif, came: true }).data.error.fields.came.code, 'val.event_not_yet');
  // The day of the event.
  s.state.now = Date.parse(`${tomorrow}T12:00:00+06:00`);
  assert.equal(s.call(s.manager, 'shop_events.get', { id: ev }).data.came_open, true);
  assert.equal(came(s.staff, { id: regs.arif, came: true }).error.code, 'FORBIDDEN');
  assert.equal(came(s.manager, { id: regs.arif, came: true }).data.status, 'saved');
  // Dola's unchecked payment ran out; only confirmed places count.
  assert.deepEqual(places(), { registered: 4, confirmed: 4, came: 2 });
  assert.equal(came(s.manager, { id: regs.dola, came: true }).data.error.code, 'CONFLICT');
  assert.equal(came(s.manager, { event_id: ev, came: true }).data.status, 'saved');
  assert.deepEqual(places(), { registered: 4, confirmed: 4, came: 4 });
  assert.equal(came(s.manager, { id: regs.bina, came: false }).data.status, 'saved');
  assert.deepEqual(places(), { registered: 4, confirmed: 4, came: 3 });
  const list = s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations;
  assert.deepEqual(list.map((r) => [r.name, Boolean(r.came)]), [['Arif', true], ['Bina', false], ['Chitra', true], ['Dola', false], ['Emon', false]]);
});

test('the report "Events: income, cost and result": a row for each event in the dates, with totals; for those who see all money', () => {
  const { s, ev, type, cost } = filmNight();
  id(cost(s.manager, 300, { note: 'Snacks' }));
  id(s.call(s.owner, 'money.save', { kind: 'income', date: today, amount: 1000, account_id: s.ids.cash, note: 'Sponsor', event_id: ev }));
  // A free reading the day after, with a cost: it lost that much.
  const reading = id(s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Poetry reading', date: shift(today, 2), start: '17:00', end: '18:00', capacity: 10, publish: true, no_tasks: true }));
  s.call(s.manager, 'registrations.add', { event_id: reading, name: 'Farid', phone: '01811000006', seats: 3 });
  id(cost(s.owner, 250, { note: 'Tea', event_id: reading }));
  // A cancelled event nothing was paid for is left out; one outside the dates too.
  const off = id(s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Called off', date: shift(today, 2), start: '10:00', end: '11:00', capacity: 10, no_tasks: true }));
  s.call(s.manager, 'shop_events.status', { id: off, status: 'cancelled', reason: 'No speaker' });
  s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Next month', date: shift(today, 40), start: '10:00', end: '11:00', capacity: 10, no_tasks: true });
  assert.equal(s.call(s.manager, 'reports.get', { report: 'events_result' }).error.code, 'FORBIDDEN');
  const model = s.call(s.owner, 'reports.get', { report: 'events_result', from: today, to: shift(today, 7) }).data.model;
  const [table, note] = model.blocks;
  assert.equal(model.title.t, 'rep.title.events_result');
  assert.deepEqual(table.columns.map((c) => c.label.t), ['rep.col.date', 'rep.col.event', 'rep.col.event_type', 'rep.col.registered', 'rep.col.confirmed', 'rep.col.came',
    'rep.col.collected', 'rep.col.other_in', 'rep.col.refunded', 'rep.col.spent', 'rep.col.result']);
  assert.deepEqual(table.rows, [
    [{ d: tomorrow }, { s: 'Hirak Rajar Deshe' }, { s: 'Movie screening' }, { n: 5 }, { n: 4 }, { n: 0 }, 1000, 1000, 150, 300, 1550],
    [{ d: shift(today, 2) }, { s: 'Poetry reading' }, { s: 'Movie screening' }, { n: 3 }, { n: 3 }, { n: 0 }, 0, 0, 0, 250, -250],
  ]);
  assert.deepEqual(table.total, [{ t: 'rep.col.total', p: {} }, '', '', { n: 8 }, { n: 7 }, { n: 0 }, 1000, 1000, 150, 550, 1300]);
  assert.equal(note.text.t, 'rep.events_note');
  // The event's page says the same.
  assert.equal(s.call(s.owner, 'shop_events.money', { id: ev }).data.result, 1550);
  assert.equal(s.call(s.owner, 'shop_events.money', { id: reading }).data.free, 3);
  const empty = s.call(s.owner, 'reports.get', { report: 'events_result', from: shift(today, -30), to: shift(today, -20) }).data.model;
  assert.equal(empty.blocks[0].text.t, 'rep.no_events');
});

test('a space booking shows its fee charged, what has been received and what is still due', () => {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  const seen = (token = s.manager) => s.call(token, 'bookings.list', {}).data.items.concat(s.call(token, 'bookings.list', { when: 'earlier' }).data.items)[0];
  const b = id(s.call(s.manager, 'bookings.save', { date: tomorrow, start: '16:00', end: '18:00', title: 'Poetry evening', fee: 5000, deposit: 2000 }));
  assert.deepEqual([seen().fee, seen().received, seen().due], [5000, 0, 5000]);
  s.call(s.manager, 'bookings.confirm', { id: b, account_id: s.ids.cash });
  assert.deepEqual([seen().received, seen().due], [2000, 3000]);
  s.call(s.manager, 'bookings.done', { id: b, account_id: s.ids.cash });
  assert.deepEqual([seen().received, seen().due], [5000, 0]);
  // Staff see the booking and none of its money.
  assert.deepEqual([seen(s.staff).title, seen(s.staff).fee, seen(s.staff).received], ['Poetry evening', undefined, undefined]);
  // Cancelled after its deposit: nothing more is due; the refund is shown.
  const c = id(s.call(s.manager, 'bookings.save', { date: shift(today, 3), start: '10:00', end: '12:00', title: 'Book launch', fee: 3000, deposit: 1000 }));
  s.call(s.manager, 'bookings.confirm', { id: c, account_id: s.ids.cash });
  s.call(s.manager, 'bookings.cancel', { id: c, reason: 'Postponed', refund: 400, account_id: s.ids.cash });
  const gone = s.call(s.manager, 'bookings.list', { when: 'earlier' }).data.items.find((x) => x.id === c);
  assert.deepEqual([gone.received, gone.refund, gone.due], [1000, 400, 0]);
});
