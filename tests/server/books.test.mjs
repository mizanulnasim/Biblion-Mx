// Suppliers, the catalogue, deliveries, stock and typed sales on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings, warningsOf } from './shop.mjs';

function bookshop() {
  const s = shop();
  const id = (r) => r.data.record_id;
  const sup = (fields) => id(s.call(s.owner, 'setup.supplier.save', { status: 'active', ...fields }));
  // Paid as copies sell: 25% commission to the shop, 10% shop discount to customers.
  s.ids.kathgolap = sup({ kind: 'publisher', name: 'Kathgolap Prokash', commission: 25, sell_discount: 10, pays_on: 'sale' });
  // Paid on delivery.
  s.ids.kashful = sup({ kind: 'publisher', name: 'Kashful Press', commission: 20, pays_on: 'delivery' });
  s.ids.dairy = sup({ kind: 'vendor', name: 'Shishir Milk' });
  s.ids.book = id(s.call(s.owner, 'books.save', { title: 'Pashan Nodir Ghat', author: 'Moinul', publisher_id: s.ids.kathgolap, printed_price: 400, status: 'active' }));
  return s;
}

const deliver = (s, token, more = {}) => s.call(token, 'books.delivery.save', {
  date: '2026-11-10', publisher_id: s.ids.kathgolap, challan: 'CH-1',
  lines: [{ book_id: s.ids.book, printed_price: 400, qty: 10, damaged: 1 }], ...more,
}).data;

test('a title sells at its printed price less the shop discount, and costs printed less commission', () => {
  const s = bookshop();
  deliver(s, s.manager);
  const book = s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0];
  assert.equal(book.price, 360);
  assert.equal(book.cost, 300);
  assert.equal(book.on_hand, 9);
  assert.equal(s.call(s.manager, 'books.list', { q: 'pashan' }).data.items[0].cost, null);
});

test('a delivery stocks accepted copies, adds new titles, and records a payment made on delivery', () => {
  const s = bookshop();
  const lines = [
    { book_id: s.ids.book, printed_price: 400, qty: 5 },
    { title: 'Shondhyar Shohor', author: 'Rabeya Nur', printed_price: 200, qty: 4, damaged: 1, unit_cost: 140 },
  ];
  // 30% off where the publisher usually gives 25%: checked and accepted first.
  assert.equal(deliver(s, s.owner, { lines, paid: 500, paid_account_id: s.ids.cash }).error.fields.accept_prices.code, 'val.prices_differ');
  const r = deliver(s, s.owner, { lines, paid: 500, paid_account_id: s.ids.cash, accept_prices: true });
  assert.equal(r.status, 'saved');
  assert.equal(r.data.total_cost, 5 * 300 + 3 * 140);
  const newTitle = s.call(s.owner, 'books.list', { q: 'shondhyar' }).data.items[0];
  assert.equal(newTitle.on_hand, 3);
  assert.equal(newTitle.publisher_id, s.ids.kathgolap);
  const payment = s.call(s.owner, 'money.get', { id: r.data.payment_id }).data.entry;
  assert.equal(payment.kind, 'publisher_payment');
  assert.equal(payment.amount, 500);
});

test('a manager\'s payment on delivery is a request that waits for a shareholder', () => {
  const s = bookshop();
  const r = deliver(s, s.manager, { paid: 100, paid_account_id: s.ids.cash });
  const payment = s.call(s.owner, 'money.get', { id: r.data.payment_id }).data.entry;
  assert.equal(payment.approval, 'waiting');
  assert.deepEqual(payment.wait_reasons.map((w) => w.code), ['approve.why.request']);
});

test('what a publisher is owed: as copies sell, or on delivery less returns', () => {
  const s = bookshop();
  deliver(s, s.owner);
  const owedOf = (id) => s.call(s.owner, 'suppliers.list').data.items.find((x) => x.id === id).owed;
  assert.equal(owedOf(s.ids.kathgolap), 0);
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 3, amount: 1080 }] });
  assert.equal(owedOf(s.ids.kathgolap), 900);

  const pro = s.call(s.owner, 'books.save', { title: 'Lalpata', publisher_id: s.ids.kashful, printed_price: 250, status: 'active' }).data.record_id;
  s.call(s.owner, 'books.delivery.save', { date: '2026-11-10', publisher_id: s.ids.kashful, lines: [{ book_id: pro, printed_price: 250, qty: 8 }] });
  assert.equal(owedOf(s.ids.kashful), 1600);
  s.call(s.manager, 'books.adjust', { book_id: pro, date: '2026-11-11', kind: 'returned', qty: 2, reason: 'Unsold, sent back' });
  assert.equal(owedOf(s.ids.kashful), 1200);
});

test('"covers sales up to" is the latest sales day a payment fully settles', () => {
  const s = bookshop();
  deliver(s, s.owner);
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 2, amount: 720 }] });
  s.call(s.manager, 'books.sales.save', { date: '2026-11-14', lines: [{ book_id: s.ids.book, qty: 1, amount: 360 }] });
  const suggest = (amount) => s.call(s.owner, 'publisher.suggest', { id: s.ids.kathgolap, amount }).data;
  assert.equal(suggest(500).suggest, '');
  assert.equal(suggest(600).suggest, '2026-11-12');
  assert.equal(suggest(900).suggest, '2026-11-14');
  s.call(s.owner, 'money.save', { kind: 'publisher_payment', date: '2026-11-15', amount: 600, account_id: s.ids.cash, party_id: s.ids.kathgolap, covers_up_to: '2026-11-12' });
  const after = suggest(300);
  assert.equal(after.owed, 300);
  assert.equal(after.settled_to, '2026-11-12');
  assert.equal(after.suggest, '2026-11-14');
});

test('vendors: owed from purchases on credit, less payments and credit notes; the statement runs', () => {
  const s = bookshop();
  const v = (kind, amount, more = {}) => s.call(s.owner, 'money.save', { kind, date: '2026-11-10', amount, party_id: s.ids.dairy, ...more }).data;
  v('vendor_purchase_credit', 1000, { ref: 'MV-1' });
  v('vendor_payment', 400, { account_id: s.ids.cash });
  v('vendor_credit_note', 50);
  v('vendor_purchase_paid', 300, { account_id: s.ids.cash, ref: 'MV-2' });
  const st = s.call(s.owner, 'supplier.statement', { id: s.ids.dairy }).data;
  assert.deepEqual(st.lines.map((l) => l.owed), [1000, 600, 550]);
  assert.equal(st.supplier.owed, 550);
});

test('D: the same vendor bill number twice is blocked (ignoring case, spaces and punctuation)', () => {
  const s = bookshop();
  const bill = (ref, amount = 700) => s.call(s.manager, 'money.save', { kind: 'vendor_purchase_credit', date: '2026-11-10', amount, party_id: s.ids.dairy, ref }).data;
  const first = bill('INV 77');
  for (const ref of ['inv77', 'INV-77', 'inv/77']) {
    assert.deepEqual(bill(ref).error.fields.ref, { code: 'dup.vendor_bill', params: { id: first.record_id } });
  }
  assert.equal(bill('INV 78', 650).status, 'saved');
});

test('B and C: an expense that names a vendor or publisher offers to switch', () => {
  const s = bookshop();
  const r = s.call(s.manager, 'money.save', { kind: 'expense', date: '2026-11-10', amount: 450, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Paid Shishir Milk for the week' }).data;
  assert.equal(r.status, 'needs_input');
  const w = r.prompt.warnings.find((x) => x.code === 'dup.names_vendor');
  assert.equal(w.fix.kind, 'vendor_purchase_paid');
  assert.equal(w.fix.party_id, s.ids.dairy);
  const p = s.call(s.manager, 'money.save', { kind: 'expense', date: '2026-11-10', amount: 451, account_id: s.ids.cash, category_id: s.ids.milk, note: 'kathgolap prokash dues' }).data;
  assert.equal(p.prompt.warnings[0].fix.kind, 'publisher_payment');
});

test('stock changes need a reason; cancelling one restores the stock', () => {
  const s = bookshop();
  deliver(s, s.owner);
  assert.equal(s.call(s.manager, 'books.adjust', { book_id: s.ids.book, date: '2026-11-11', kind: 'damaged', qty: 1, reason: '' }).data.error.fields.reason.code, 'val.required');
  const m = s.call(s.manager, 'books.adjust', { book_id: s.ids.book, date: '2026-11-11', kind: 'damaged', qty: 2, reason: 'Water damage' }).data.record_id;
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 7);
  s.call(s.manager, 'books.move.cancel', { id: m, reason: 'Wrong title' });
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 9);
});

test('suppliers are set up by shareholders; the catalogue reads A to Z', () => {
  const s = bookshop();
  assert.equal(s.call(s.manager, 'setup.supplier.save', { kind: 'vendor', name: 'X', status: 'active' }).error.code, 'FORBIDDEN');
  s.call(s.manager, 'books.save', { title: 'Ajanpur', publisher_id: s.ids.kathgolap, printed_price: 300, status: 'active' });
  assert.deepEqual(s.call(s.manager, 'books.list').data.items.map((b) => b.title), ['Ajanpur', 'Pashan Nodir Ghat']);
  assert.equal(s.call(s.manager, 'books.list', { stock: 'in' }).data.total, 0);
});

test('bought with cash: the copies and the whole payment together, so nothing is owed', () => {
  const s = bookshop();
  const owedOf = (id) => s.call(s.owner, 'suppliers.list').data.items.find((x) => x.id === id).owed;
  const payload = { date: '2026-11-10', publisher_id: s.ids.kashful, lines: [{ title: 'Stall find', printed_price: 250, qty: 8 }], paid_in_full: true };
  assert.equal(s.call(s.owner, 'books.delivery.save', payload).data.error.fields.paid_account_id.code, 'val.required');
  const d = s.call(s.owner, 'books.delivery.save', { ...payload, paid_account_id: s.ids.cash }).data;
  assert.equal(d.data.total_cost, 1600);
  assert.equal(owedOf(s.ids.kashful), 0);
  const payment = s.call(s.owner, 'money.list', { kind: 'publisher_payment' }).data.items.find((e) => e.party_id === s.ids.kashful);
  assert.equal(payment.amount, 1600);
});

test('a shift with books sales left empty takes the day\'s book sales entered', () => {
  const s = bookshop();
  deliver(s, s.manager);
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 2, amount: 720 }] });
  assert.equal(s.call(s.manager, 'shift.prepare', { date: '2026-11-12' }).data.books_entered, 720);
  const id = s.call(s.owner, 'shift.save', { date: '2026-11-12', net_sales: 5000, cash: 5000, actual_cash: 5000, dues: [] }).data.record_id;
  assert.equal(s.call(s.owner, 'money.get', { id }).data.entry.details.books_sales, 720);
});

test('supplier details and terms: fixed payment months set the due date; over the credit limit shows on Home; terms need the setup permission', () => {
  const s = bookshop();
  const dyu = s.call(s.owner, 'setup.supplier.save', {
    kind: 'publisher', name: 'Dyu', commission: 25, pays_on: 'delivery', status: 'active', contact: 'Mr Dyu', email: 'orders@example.com',
    schedule: 'fixed', pay_months: [3, 6, 9, 12].map((month) => ({ month })), pay_day_from: 5, pay_day_to: 10, credit_limit: 1000,
  }).data;
  assert.equal(dyu.status, 'saved');
  const row = () => s.call(s.owner, 'suppliers.list').data.items.find((x) => x.id === dyu.record_id);
  assert.deepEqual([row().schedule, row().pay_months, row().contact], ['fixed', [3, 6, 9, 12], 'Mr Dyu']);
  // A schedule needs its figures.
  assert.equal(s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'X', status: 'active', schedule: 'within' }).data.error.fields.pay_days.code, 'val.required');
  // 8 copies at Tk 250 less 25%: Tk 1,500 owed, over the limit.
  s.call(s.owner, 'books.delivery.save', { date: '2026-11-10', publisher_id: dyu.record_id, lines: [{ title: 'New title', printed_price: 250, qty: 8 }] });
  assert.deepEqual(warningsOf(s, s.owner, 'home.over_limit').map((w) => w.text.p), [{ name: 'Dyu', owed: { m: 1500 }, limit: { m: 1000 } }]);
  // The tracker's due date: the end of the next window after the delivery.
  const tracker = s.call(s.owner, 'reports.get', { report: 'tracker', date: '2026-11-20' }).data.model.blocks[0].rows.find((r) => r[0] === 'Dyu');
  assert.ok(JSON.stringify(tracker).includes('"2026-12-10"'));
});

test('vendor bills: a payment pays the bill it names, else the oldest; overdue bills show on Home and in the vendor tracker', () => {
  const s = bookshop();
  const id = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk Ltd', status: 'active', schedule: 'within', pay_days: 7 }).data.record_id;
  const save = (fields) => s.call(s.owner, 'money.save', { party_id: id, account_id: s.ids.cash, ...fields }).data;
  save({ kind: 'vendor_purchase_credit', date: '2026-11-01', amount: 1000, ref: 'MV-7' });
  save({ kind: 'vendor_purchase_credit', date: '2026-11-05', amount: 500, ref: 'MV-8' });
  save({ kind: 'vendor_payment', date: '2026-11-06', amount: 500, ref: 'mv 8' });
  const bills = s.call(s.owner, 'supplier.statement', { id }).data.bills;
  assert.deepEqual(bills.map((b) => [b.ref, b.status, b.left]), [['MV-7', 'open', 1000], ['MV-8', 'paid', 0]]);
  // MV-7 was due by 8 Nov: overdue now.
  const late = warningsOf(s, s.owner, 'home.publisher_overdue').find((w) => w.text.p.name === 'Shishir Milk Ltd');
  assert.deepEqual([late.link, late.text.p.since, late.text.p.amount], ['/reports?report=vendor_tracker', { d: '2026-11-09' }, { m: 1000 }]);
  const row = s.call(s.owner, 'reports.get', { report: 'vendor_tracker' }).data.model.blocks[0].rows.find((r) => r[0] === 'Shishir Milk Ltd');
  assert.deepEqual([row[2], row[5]], [1000, 1000]);
});

test('a sale entered for a day already settled by a payment is flagged late', () => {
  const s = bookshop();
  deliver(s, s.manager);
  s.call(s.owner, 'money.save', { kind: 'publisher_payment', date: '2026-11-15', amount: 100, account_id: s.ids.cash, party_id: s.ids.kathgolap, covers_up_to: '2026-11-14' });
  const r = s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 1, amount: 360 }] }).data;
  assert.equal(r.data.late, 1);
  assert.equal(s.call(s.manager, 'books.sales.day', { date: '2026-11-12' }).data.items[0].late, 'settled');
  const onTime = s.call(s.manager, 'books.sales.save', { date: '2026-11-16', lines: [{ book_id: s.ids.book, qty: 1, amount: 360 }] }).data;
  assert.equal(onTime.data.late, 0);
});

test('low stock at the shop\'s level or the title\'s own; slow sellers; the shop discount when a publisher has none', () => {
  const s = bookshop();
  deliver(s, s.manager);
  const plain = s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Plain', commission: 20, status: 'active' }).data.record_id;
  const other = s.call(s.owner, 'books.save', { title: 'Second title', publisher_id: plain, printed_price: 200, status: 'active', low_stock: 5 }).data.record_id;
  s.call(s.owner, 'books.delivery.save', { date: '2026-11-10', publisher_id: plain, lines: [{ book_id: other, printed_price: 200, qty: 3 }] });
  const list = (stock) => s.call(s.owner, 'books.list', { stock }).data.items.map((b) => b.title);
  // 9 copies of the first (level 1), 3 of the second (its own level 5).
  assert.deepEqual(list('low'), ['Second title']);
  assert.deepEqual(list('slow'), []);
  setSettings(s, 'books', { 'books.sell_discount': 10 });
  assert.equal(s.call(s.owner, 'books.list', { q: 'second' }).data.items[0].price, 180);
});

test('a sale line keeps the customer\'s discount; selling more than in stock is offered as opening stock', () => {
  const s = bookshop();
  deliver(s, s.manager);
  const r = s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 10, amount: 3500, discount: 100 }] }).data;
  assert.deepEqual(r.data.no_stock, [{ book_id: s.ids.book, title: 'Pashan Nodir Ghat', short: 1 }]);
  assert.equal(s.call(s.manager, 'books.sales.day', { date: '2026-11-12' }).data.items[0].discount, 100);
  assert.equal(s.call(s.staff, 'books.sales.opening', { book_id: s.ids.book, qty: 1, date: '2026-11-12' }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'books.sales.opening', { book_id: s.ids.book, qty: 1, date: '2026-11-12' }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 0);
});

test('a customer return: copies back, the refund an expense under Customer refunds', () => {
  const s = bookshop();
  deliver(s, s.manager);
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 2, amount: 720 }] });
  const r = s.call(s.manager, 'books.return', { date: '2026-11-13', book_id: s.ids.book, qty: 1, amount: 360, refund: 'cash', account_id: s.ids.cash }).data;
  assert.equal(r.status, 'saved');
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 8);
  const refund = s.call(s.owner, 'money.list', { kind: 'expense' }).data.items.find((e) => e.amount === 360);
  assert.equal(refund.category, 'Customer refunds');
  const cashless = s.call(s.manager, 'books.return', { date: '2026-11-13', book_id: s.ids.book, qty: 1, amount: 360, refund: 'cash' }).data;
  assert.equal(cashless.error.fields.account_id.code, 'val.required');
});

test('a manager\'s delivery waits for a shareholder when the switch says so, and adds stock only once approved', () => {
  const s = bookshop();
  setSettings(s, 'books', { 'approve.book_delivery': 'shareholder' });
  const r = deliver(s, s.manager, { paid: 500, paid_account_id: s.ids.cash });
  assert.equal(r.data.status, 'waiting');
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 0);
  const code = (reply) => (reply.error || reply.data.error).code;
  assert.equal(code(s.call(s.manager, 'books.delivery.approve', { id: r.record_id })), 'OWN_ENTRY');
  const ok = s.call(s.owner, 'books.delivery.approve', { id: r.record_id }).data;
  assert.equal(ok.status, 'saved');
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 9);
  const d = s.call(s.owner, 'books.delivery.get', { id: r.record_id }).data;
  assert.equal(d.status, 'approved');
  assert.equal(d.total_cost, 2700);
  assert.ok(d.payment_id);
  // Decided once only.
  assert.equal(code(s.call(s.owner, 'books.delivery.approve', { id: r.record_id })), 'ALREADY_DECIDED');
  const second = deliver(s, s.manager, { challan: 'CH-2' });
  assert.equal(s.call(s.owner, 'books.delivery.reject', { id: second.record_id, reason: 'Wrong shop' }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand, 9);
});

test('a manager\'s stock change and typed sales wait for a shareholder by their switches', () => {
  const s = bookshop();
  deliver(s, s.manager);
  setSettings(s, 'books', { 'approve.book_stock': 'shareholder', 'approve.book_sale': 'shareholder' });
  const change = s.call(s.manager, 'books.adjust', { date: '2026-11-11', book_id: s.ids.book, kind: 'lost', qty: 2, reason: 'Missing from the shelf' }).data;
  assert.equal(change.data.status, 'waiting');
  const sales = s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 1, amount: 360 }, { book_id: s.ids.book, qty: 1, amount: 360 }] }).data;
  assert.equal(sales.data.status, 'waiting');
  const onHand = () => s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].on_hand;
  assert.equal(onHand(), 9);
  assert.equal(s.call(s.owner, 'books.list', { stock: 'waiting' }).data.items.length, 1);
  const moves = s.call(s.owner, 'books.moves', { book_id: s.ids.book }).data.items;
  const sale = moves.find((m) => m.kind === 'sale');
  assert.equal(sale.can_approve, true);
  assert.equal(s.call(s.owner, 'books.move.approve', { id: sale.id }).data.data.count, 2);
  assert.equal(onHand(), 7);
  const lost = moves.find((m) => m.kind === 'lost');
  assert.equal(s.call(s.owner, 'books.move.cancel', { id: lost.id, reason: 'Found it' }).data.status, 'saved');
  assert.equal(onHand(), 7);
  assert.equal(s.call(s.owner, 'books.list', { stock: 'waiting' }).data.items.length, 0);
});

test('a challan number entered twice for a publisher is blocked', () => {
  const s = bookshop();
  deliver(s, s.manager);
  const again = deliver(s, s.manager, { challan: ' ch-1 ' });
  assert.equal(again.error.fields.challan.code, 'dup.challan');
});

test('a delivery paid by someone who doesn\'t record money: those who do record it, and staff\'s delivery waits for a manager', () => {
  const s = bookshop();
  const role = s.call(s.owner, 'roles.save', { name: 'Receiver', level: 1, permissions: [{ perm: 'books.view' }, { perm: 'books.receive' }], status: 'active' }).data.record_id;
  const staff = s.call(s.owner, 'users.list', {}).data.items.find((u) => u.username === 'staff');
  s.call(s.owner, 'users.save', { ...staff, role_id: role, grants: [], denies: [], accounts: [] });
  const r = deliver(s, s.staff, { paid: 500 });
  assert.equal(r.data.status, 'waiting');
  assert.equal(s.call(s.manager, 'books.delivery.approve', { id: r.record_id }).data.status, 'saved');
  const d = s.call(s.manager, 'books.delivery.get', { id: r.record_id }).data;
  assert.deepEqual([d.paid, d.pay_todo, d.can_pay], [0, 500, true]);
  assert.equal(s.call(s.manager, 'books.delivery.pay', { id: r.record_id, account_id: s.ids.cash }).data.status, 'saved');
  const after = s.call(s.manager, 'books.delivery.get', { id: r.record_id }).data;
  assert.deepEqual([after.paid, after.pay_todo, Boolean(after.payment_id)], [500, 0, true]);
});

test('book reports: stock with value, discrepancies, movements, low stock, requisitions', () => {
  const s = bookshop();
  deliver(s, s.manager);
  s.call(s.manager, 'books.adjust', { date: '2026-11-11', book_id: s.ids.book, kind: 'lost', qty: 2, reason: 'Missing' });
  const model = (report, more) => s.call(s.owner, 'reports.get', { report, ...more }).data.model;
  const stock = model('book_stock', { date: '2026-11-30' });
  assert.deepEqual(stock.blocks[1].total.slice(1), [{ n: 1 }, { n: 7 }, 2100]);
  // Before the delivery: nothing.
  assert.equal(model('book_stock', { date: '2026-11-01' }).blocks[0].kind, 'note');
  const gap = model('book_discrepancies', { from: '2026-11-01', to: '2026-11-30' }).blocks[0];
  assert.deepEqual(gap.rows[0].slice(1), [{ n: 2 }, { n: 0 }, -600]);
  assert.equal(model('book_movements', { from: '2026-11-01', to: '2026-11-30' }).blocks[0].rows.length, 2);
  assert.equal(model('book_low', { date: '2026-11-30' }).blocks[0].kind, 'note');
  assert.equal(model('requisitions', { from: '2026-11-01', to: '2026-11-30' }).blocks[0].kind, 'note');
});

test('selling strength: copies, per 30 days, over at least 30 days', () => {
  const s = bookshop();
  deliver(s, s.manager);
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 3, amount: 1080 }] });
  const model = s.call(s.owner, 'reports.get', { report: 'book_selling', from: '2026-11-25', to: '2026-11-30' }).data.model;
  // Six days asked: 30 kept, so the 12th is in.
  assert.deepEqual(model.blocks[0].rows[0].slice(2, 4), [{ n: 3 }, 3]);
});

test('web look-ups fill an empty ISBN, marked from the web until edited by hand', () => {
  const s = bookshop();
  s.state.fetch['https://openlibrary.org/search.json?title=Pashan'] = { docs: [{ author_name: ['Someone Else'], isbn: ['0123456789', '9789840000001'] }] };
  assert.equal(s.server.job().web_lookup, 1);
  let book = s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0];
  assert.deepEqual([book.author, book.isbn, book.web], ['Moinul', '9789840000001', ['isbn']]);
  // Looked up once.
  assert.equal(s.server.job().web_lookup, 0);
  s.call(s.owner, 'books.save', { ...book, isbn: '9789840000002', aliases: '', notes: '', loyverse_name: '', loyverse_sku: '', loyverse_price: null, low_stock: null, sell_price: null });
  book = s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0];
  assert.deepEqual(book.web, []);
});

test('a typed name matched to a title by hand is learnt as another name for it', () => {
  const s = bookshop();
  deliver(s, s.manager);
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 1, amount: 360, alias: 'Pashaan Nodir Ghat' }] });
  s.call(s.manager, 'books.sales.save', { date: '2026-11-13', lines: [{ book_id: s.ids.book, qty: 1, amount: 360, alias: 'pashaan nodir ghat ' }] });
  assert.equal(s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0].aliases, 'Pashaan Nodir Ghat');
});

test('stock is kept by title and printed price: older copies go out first, the stock-take counts each price', () => {
  const s = bookshop();
  deliver(s, s.manager);
  // A reprint at a new price: the title's price follows it.
  deliver(s, s.manager, { challan: 'CH-2', lines: [{ book_id: s.ids.book, printed_price: 450, qty: 5 }] });
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 2, amount: 720 }] });
  s.call(s.manager, 'books.sales.save', { date: '2026-11-12', lines: [{ book_id: s.ids.book, qty: 1, amount: 405, printed_price: 450 }] });
  const book = s.call(s.owner, 'books.list', { q: 'pashan' }).data.items[0];
  assert.deepEqual([book.printed_price, book.on_hand, book.prices], [450, 11, [{ price: 400, qty: 7 }, { price: 450, qty: 4 }]]);
  const id = s.call(s.manager, 'books.stocktake.start', {}).data.record_id;
  const lines = s.call(s.manager, 'books.stocktake').data.take.lines;
  // A line for each price; blind while counting (no expected numbers).
  assert.deepEqual(lines.map((l) => [l.printed_price, l.expected]), [[400, null], [450, null]]);
  s.call(s.manager, 'books.stocktake.save', { id, counts: [{ book_id: s.ids.book, printed_price: 400, counted: 6 }] });
  assert.equal(s.call(s.manager, 'books.stocktake.apply', { id, uncounted: 'leave' }).data.data.fewer, 1);
  // The stock-take is dated today.
  const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  const stock = s.call(s.owner, 'reports.get', { report: 'book_stock', date: today }).data.model.blocks[3];
  assert.deepEqual(stock.rows.map((r) => [r[2], r[3].n]), [[400, 6], [450, 4]]);
});
