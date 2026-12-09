// Requisitions, deliveries against them, special orders, stock-take and the
// automatic requisition job, on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings, unreadOf } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

function bookshop() {
  const s = shop();
  const id = (r) => r.data.record_id;
  s.ids.kathgolap = id(s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Kathgolap', commission: 25, sell_discount: 10, pays_on: 'sale', status: 'active' }));
  s.ids.book = id(s.call(s.owner, 'books.save', { title: 'Ajanpur', publisher_id: s.ids.kathgolap, printed_price: 400, status: 'active' }));
  s.ids.other = id(s.call(s.owner, 'books.save', { title: 'Lalpata', publisher_id: s.ids.kathgolap, printed_price: 200, status: 'active' }));
  s.ids.ship = id(s.call(s.owner, 'setup.category.save', { name: 'Book shipping', area: 'books', status: 'active' }));
  // 10 in stock, 4 sold today.
  s.call(s.owner, 'books.delivery.save', { date: today, publisher_id: s.ids.kathgolap, lines: [{ book_id: s.ids.book, printed_price: 400, qty: 10 }] });
  s.call(s.manager, 'books.sales.save', { date: today, lines: [{ book_id: s.ids.book, qty: 4, amount: 1440 }] });
  return s;
}

const stock = (s, q) => s.call(s.owner, 'books.list', { q }).data.items[0].on_hand;

function sentRequisition(s) {
  s.call(s.staff, 'books.order.save', { customer_name: 'Mitu', phone: '01711-222333', book_id: s.ids.other, qty: 1 });
  const id = s.call(s.manager, 'books.req.build', { publisher_id: s.ids.kathgolap }).data.record_id;
  s.call(s.manager, 'books.req.send', { id });
  return s.call(s.manager, 'books.req.get', { id }).data;
}

test('a draft replaces what sold and adds open special orders', () => {
  const s = bookshop();
  s.call(s.staff, 'books.order.save', { customer_name: 'Mitu', phone: '01711-222333', book_id: s.ids.other, qty: 1 });
  s.call(s.staff, 'books.order.save', { customer_name: 'Rana', phone: '01811000000', title: 'Kolsi', publisher_id: s.ids.kathgolap, qty: 2 });
  const id = s.call(s.manager, 'books.req.build', { publisher_id: s.ids.kathgolap }).data.record_id;
  const req = s.call(s.manager, 'books.req.get', { id }).data;
  assert.equal(req.number, 'RQ-0001');
  assert.deepEqual(req.lines.map((l) => [l.title, l.qty, l.special_order_ids.length]), [['Ajanpur', 4, 0], ['Lalpata', 1, 1], ['Kolsi', 2, 1]]);
  assert.deepEqual(s.call(s.manager, 'books.orders', { status: 'open' }).data.items.map((o) => o.status), ['requested', 'requested']);
  assert.equal(s.call(s.manager, 'books.req.build', { publisher_id: s.ids.kathgolap }).data.error.fields.publisher_id.code, 'val.draft_exists');
});

test('editing a draft: a line taken out sends its special order back to waiting', () => {
  const s = bookshop();
  s.call(s.staff, 'books.order.save', { customer_name: 'Mitu', phone: '01711222333', book_id: s.ids.other, qty: 1 });
  const id = s.call(s.manager, 'books.req.build', { publisher_id: s.ids.kathgolap }).data.record_id;
  const req = s.call(s.manager, 'books.req.get', { id }).data;
  const ajanpur = req.lines.find((l) => l.title === 'Ajanpur');
  assert.equal(s.call(s.manager, 'books.req.save', { id, version: req.version, lines: [{ key: ajanpur.key, qty: 6 }, { title: 'Nilche Deyal', qty: 2 }] }).data.status, 'saved');
  const after = s.call(s.manager, 'books.req.get', { id }).data;
  assert.deepEqual(after.lines.map((l) => [l.title, l.qty]), [['Ajanpur', 6], ['Nilche Deyal', 2]]);
  assert.equal(s.call(s.manager, 'books.orders', { status: 'open' }).data.items[0].status, 'open');
});

test('deliveries against a requisition: short copies expected or not coming, extras kept or sent back', () => {
  const s = bookshop();
  const req = sentRequisition(s);
  const line = req.lines.find((l) => l.title === 'Ajanpur');
  const deliver = (qty, more) => s.call(s.manager, 'books.delivery.save', {
    date: today, publisher_id: s.ids.kathgolap, requisition_id: req.id,
    lines: [{ book_id: s.ids.book, printed_price: 400, qty, req_line: line.key, ...more }],
  }).data;
  assert.equal(deliver(3, { short_action: 'expected' }).status, 'saved');
  let now = s.call(s.manager, 'books.req.get', { id: req.id }).data;
  assert.equal(now.status, 'part');
  assert.equal(now.lines.find((l) => l.key === line.key).remaining, 1);
  // One still expected; three arrive: two extra, sent back.
  deliver(3, { extra_action: 'return' });
  now = s.call(s.manager, 'books.req.get', { id: req.id }).data;
  assert.equal(now.lines.find((l) => l.key === line.key).remaining, 0);
  assert.equal(stock(s, 'ajanpur'), 6 + 3 + 1);
  // The other line (Lalpata, a special order) is not coming: closed by a short.
  const lal = now.lines.find((l) => l.title === 'Lalpata');
  s.call(s.manager, 'books.delivery.save', { date: today, publisher_id: s.ids.kathgolap, requisition_id: req.id, lines: [{ book_id: s.ids.other, printed_price: 200, qty: 0 + 1, damaged: 1, req_line: lal.key, short_action: 'not_coming' }] });
  assert.equal(s.call(s.manager, 'books.req.get', { id: req.id }).data.status, 'received');
});

test('damaged copies kept at a lower cost are stocked at that cost; the delivery charge is an expense', () => {
  const s = bookshop();
  const r = s.call(s.owner, 'books.delivery.save', {
    date: today, publisher_id: s.ids.kathgolap,
    lines: [{ book_id: s.ids.other, printed_price: 200, qty: 5, damaged: 2, damaged_action: 'keep_lower', damaged_cost: 50 }],
    charge: 120, charge_account_id: s.ids.cash, charge_category_id: s.ids.ship,
  }).data;
  assert.equal(r.data.total_cost, 3 * 150 + 2 * 50);
  assert.equal(stock(s, 'lalpata'), 5);
  const charge = s.call(s.owner, 'money.get', { id: r.data.charge_id }).data.entry;
  assert.deepEqual([charge.kind, charge.amount, charge.category], ['expense', 120, 'Book shipping']);
});

test('special orders arrive with the delivery and are followed up; staff take orders but can\'t look them up', () => {
  const s = bookshop();
  const req = sentRequisition(s);
  assert.equal(s.call(s.staff, 'books.orders').error.code, 'FORBIDDEN');
  const lal = req.lines.find((l) => l.title === 'Lalpata');
  s.call(s.manager, 'books.delivery.save', { date: today, publisher_id: s.ids.kathgolap, requisition_id: req.id, lines: [{ book_id: s.ids.other, printed_price: 200, qty: 1, req_line: lal.key }] });
  const order = s.call(s.manager, 'books.orders', { status: 'arrived' }).data.items[0];
  assert.deepEqual([order.customer_name, order.phone, order.status], ['Mitu', '01711222333', 'arrived']);
  // The staff member who took it is told, to call the customer.
  assert.ok(unreadOf(s, s.staff).some((n) => n.text.t === 'msg.order_arrived' && n.text.p.customer === 'Mitu'));
  assert.equal(s.call(s.manager, 'books.order.act', { id: order.id, act: 'told' }).data.status, 'saved');
  // The list opens on every order not yet collected: a new one and one that has arrived.
  s.call(s.staff, 'books.order.save', { customer_name: 'Rana', phone: '01811000000', book_id: s.ids.book, qty: 1 });
  assert.deepEqual(s.call(s.manager, 'books.orders', { status: 'active' }).data.items.map((o) => o.status).sort(), ['open', 'told']);
  assert.equal(s.call(s.manager, 'books.order.act', { id: order.id, act: 'cancel' }).data.error.fields.reason.code, 'val.required');
  assert.equal(s.call(s.manager, 'books.order.act', { id: order.id, act: 'collected' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'books.orders', { status: 'done' }).data.total, 1);
  assert.deepEqual(s.call(s.manager, 'books.orders', { status: 'active' }).data.items.map((o) => o.customer_name), ['Rana']);
});

test('closing a requisition sends its waiting special orders back for the next one', () => {
  const s = bookshop();
  const req = sentRequisition(s);
  assert.equal(s.call(s.manager, 'books.req.close', { id: req.id, reason: 'Out of print' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'books.orders', { status: 'open' }).data.items[0].status, 'open');
  assert.equal(s.call(s.manager, 'books.req.get', { id: req.id }).data.status, 'closed');
});

test('stock-take: one at a time, counts over several sittings, applied as stock changes', () => {
  const s = bookshop();
  const id = s.call(s.manager, 'books.stocktake.start', {}).data.record_id;
  assert.equal(s.call(s.manager, 'books.stocktake.start', {}).data.error.fields.publisher_id.code, 'val.stocktake_open');
  s.call(s.manager, 'books.stocktake.save', { id, counts: [{ book_id: s.ids.book, counted: 5 }, { book_id: s.ids.other, counted: 3 }] });
  // A count cleared in a later sitting; another changed.
  s.call(s.manager, 'books.stocktake.save', { id, counts: [{ book_id: s.ids.other, counted: null }, { book_id: s.ids.book, counted: 4 }] });
  s.call(s.manager, 'books.stocktake.save', { id, counts: [{ book_id: s.ids.book, counted: 5 }] });
  const take = s.call(s.manager, 'books.stocktake').data.take;
  assert.deepEqual(take.lines.map((l) => [l.title, l.expected, l.counted]), [['Ajanpur', null, 5], ['Lalpata', null, null]]);
  const r = s.call(s.manager, 'books.stocktake.apply', { id }).data;
  assert.deepEqual(r.data, { counted: 1, changed: 1, more: 0, fewer: 1, waiting: 0 });
  assert.equal(stock(s, 'ajanpur'), 5);
  assert.equal(s.call(s.manager, 'books.stocktake').data.take, null);
});

test('stock-take: several counters, titles not counted taken as none left, corrections waiting by the switch', () => {
  const s = bookshop();
  setSettings(s, 'books', { 'approve.book_stock': 'shareholder' });
  const id = s.call(s.manager, 'books.stocktake.start', {}).data.record_id;
  s.call(s.owner, 'books.stocktake.save', { id, counts: [{ book_id: s.ids.other, counted: 2 }] });
  const take = s.call(s.manager, 'books.stocktake').data.take;
  assert.equal(take.lines.find((l) => l.title === 'Lalpata').counted_by, 'Owner');
  const r = s.call(s.manager, 'books.stocktake.apply', { id, uncounted: 'zero' }).data;
  assert.deepEqual(r.data, { counted: 1, changed: 2, more: 2, fewer: 6, waiting: 2 });
  assert.equal(stock(s, 'ajanpur'), 6);
  const count = s.call(s.owner, 'books.moves', { book_id: s.ids.book }).data.items.find((m) => m.kind === 'count');
  s.call(s.owner, 'books.move.approve', { id: count.id });
  assert.equal(stock(s, 'ajanpur'), 0);
});

test('the hourly job drafts requisitions once per week when set to', () => {
  const s = bookshop();
  // The requisitions job's result (the hourly run holds other jobs too).
  const job = () => s.server.job().req_auto;
  assert.equal(job(), 0);
  setSettings(s, 'books', { 'books.req_auto': 'weekly' });
  assert.equal(job(), 1);
  assert.equal(job(), 0);
  const drafts = s.call(s.manager, 'books.reqs', { status: 'draft' }).data.items;
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].entered_by, '');
});

test('a requisition suggests copies from a title\'s forecast once it has sold for 4 weeks, saying why', () => {
  const s = bookshop();
  const ago = (days) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
  s.call(s.owner, 'books.delivery.save', { date: ago(40), publisher_id: s.ids.kathgolap, challan: 'OLD', lines: [{ book_id: s.ids.other, printed_price: 200, qty: 20 }] });
  for (const days of [35, 28, 21, 14, 7]) s.call(s.manager, 'books.sales.save', { date: ago(days), lines: [{ book_id: s.ids.other, qty: 3, amount: 540 }] });
  const id = s.call(s.manager, 'books.req.build', { publisher_id: s.ids.kathgolap }).data.record_id;
  const line = s.call(s.manager, 'books.req.get', { id }).data.lines.find((l) => l.book_id === s.ids.other);
  assert.equal(line.reason.t, 'req.reason.forecast');
  // About 2.7 a week for 37 days is 15 copies, less the 5 in stock.
  assert.deepEqual([line.qty, line.reason.p.stock], [10, 5]);
});

test('a sent requisition prints with SL, title, author, copies and ISBN, and is emailed to the publisher with PDF and Excel', () => {
  const s = bookshop();
  const req = sentRequisition(s);
  assert.deepEqual(req.doc.blocks[0].rows[0].map((c) => c.s ?? c.n), [1, 'Ajanpur', '', 4, '']);
  assert.equal(s.call(s.manager, 'books.req.email', { id: req.id }).data.error.fields.id.code, 'val.no_publisher_email');
  const pub = s.call(s.owner, 'suppliers.list', {}).data.items.find((x) => x.id === s.ids.kathgolap);
  s.call(s.owner, 'setup.supplier.save', { ...pub, pay_days: null, pay_day_from: null, pay_day_to: null, email: 'orders@example.com' });
  assert.equal(s.call(s.manager, 'books.req.email', { id: req.id }).data.status, 'saved');
  const mail = s.state.mails.find((m) => m.to === 'orders@example.com');
  assert.equal(mail.attachments.length, 2);
  assert.equal(s.call(s.manager, 'books.req.get', { id: req.id }).data.file_ids.length, 2);
});

test('a title shows its forecast once it has sold for 4 weeks', () => {
  const s = bookshop();
  const ago = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
  s.call(s.owner, 'books.delivery.save', { date: ago(40), publisher_id: s.ids.kathgolap, challan: 'F-1', lines: [{ book_id: s.ids.other, printed_price: 200, qty: 30 }] });
  const book = () => s.call(s.owner, 'books.list', { q: 'lalpata' }).data.items[0];
  assert.equal(book().forecast, null);
  for (const n of [35, 28, 21, 14, 7]) s.call(s.manager, 'books.sales.save', { date: ago(n), lines: [{ book_id: s.ids.other, qty: 3, amount: 540 }] });
  const f = book().forecast;
  assert.ok(f.weekly > 2 && f.weekly < 3.5);
  assert.ok(f.lasts > 30);
});
