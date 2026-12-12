// Loyverse uploads: "Receipts by item" as book sales (replacing typed ones)
// with café items compared with their use, and the item list's prices.
// The files are made up, in Loyverse's export layout.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const day = (offset) => new Date(Date.now() + 6 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const dmy = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const HEAD = 'Date,Receipt number,Receipt type,Category,SKU,Item,Variant,Modifiers applied,Quantity,Gross sales,Discounts,Net sales,Cost of goods,Gross profit,Taxes,Dining option,POS,Store,Cashier name,Customer name,Customer contacts,Comment,Status';
const row = (date, receipt, type, category, sku, item, qty, gross, discount, net) => `${dmy(date)} 15:42,${receipt},${type},${category},${sku},"${item}",,,${qty},${gross},${discount},${net},0,0,0,,POS 1,Biblion,Rina,,,,Closed`;

function books() {
  const s = shop();
  const id = (r) => r.data.record_id;
  s.ids.kathgolap = id(s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Kathgolap', commission: 25, pays_on: 'sale', status: 'active' }));
  s.ids.pashan = id(s.call(s.owner, 'books.save', { title: 'Pashan Nodir Ghat', publisher_id: s.ids.kathgolap, printed_price: 400, status: 'active' }));
  s.ids.ghasforing = id(s.call(s.owner, 'books.save', { title: 'Ghasforing', publisher_id: s.ids.kathgolap, printed_price: 300, status: 'active' }));
  s.call(s.owner, 'cafe.starter.add', { keys: [{ key: 'milk' }] });
  s.ids.brownie = id(s.call(s.owner, 'cafe.item.save', { name: 'Brownie', kind: 'stock', unit: 'piece', status: 'active', loyverse_name: 'Chocolate brownie' }));
  return s;
}

function upload(s, name, text) {
  const id = s.call(s.manager, 'intake.upload', { name, mime: 'text/csv', data: b64(text) }).data.record_id;
  return { id, doc: s.call(s.manager, 'intake.get', { id }).data };
}

test('receipts by item: recognised, book lines by title and day, refunds against sales; café items beside their use', () => {
  const s = books();
  // Brownies: 10 counted, then 4 left a day later (6 used); Loyverse sold 12.
  s.call(s.staff, 'cafe.count.save', { date: day(-3), lines: [{ item_id: s.ids.brownie, counted: 10 }] });
  s.call(s.staff, 'cafe.count.save', { date: day(-2), lines: [{ item_id: s.ids.brownie, counted: 4 }] });
  const csv = [HEAD,
    row(day(-2), '1-1001', 'Sale', 'Books', 'BK-1', 'Pashan Nodir Ghat', 2, 800, 40, 760),
    row(day(-2), '1-1002', 'Sale', 'Books', '', 'Ghasforing (Bangla)', 1, 300, 0, 300),
    row(day(-2), '1-1007', 'Sale', 'Books', '', 'Lalpata', 1, 250, 0, 250),
    row(day(-2), '1-1003', 'Refund', 'Books', 'BK-1', 'Pashan Nodir Ghat', 1, 400, 20, 380),
    row(day(-1), '1-1004', 'Sale', 'Books', 'BK-1', 'Pashan Nodir Ghat', 3, 1200, 0, 1200),
    row(day(-2), '1-1005', 'Sale', 'Bakery', '', 'Chocolate brownie', 12, 1440, 0, 1440),
    row(day(-2), '1-1006', 'Sale', 'Drinks', '', 'Latte', 5, 1000, 0, 1000),
  ].join('\n');
  const { id, doc } = upload(s, 'receipts.csv', csv);
  assert.equal(doc.guess, 'loyverse_receipts');
  s.call(s.manager, 'intake.kind', { id, kind: 'loyverse_receipts' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  assert.deepEqual([p.from, p.to, p.missing], [day(-2), day(-1), []]);
  assert.deepEqual(p.lines.map((l) => [l.date, l.item, l.qty, l.amount, l.discount, Boolean(l.book_id)]), [
    [day(-2), 'Ghasforing (Bangla)', 1, 300, 0, true],
    [day(-2), 'Lalpata', 1, 250, 0, false],
    [day(-2), 'Pashan Nodir Ghat', 1, 380, 20, true],
    [day(-1), 'Pashan Nodir Ghat', 3, 1200, 0, true],
  ]);
  assert.deepEqual(p.cafe.map((c) => [c.name, c.sold, c.used, c.gap]), [['Brownie', 12, 6, true]]);
  assert.equal(p.cafe_unknown, 1);
  assert.ok(p.unsure.includes('new_titles'));
});

test('confirming replaces typed sales for the same title and day; typing on an uploaded day needs a reason and is flagged', () => {
  const s = books();
  s.call(s.manager, 'books.sales.save', { date: day(-2), lines: [{ book_id: s.ids.pashan, qty: 5, amount: 1900 }, { book_id: s.ids.ghasforing, qty: 1, amount: 300 }] });
  const csv = [HEAD, row(day(-2), '1-2001', 'Sale', 'Books', 'BK-1', 'Pashan Nodir Ghat', 2, 800, 0, 800)].join('\n');
  const { id } = upload(s, 'day.csv', csv);
  s.call(s.manager, 'intake.kind', { id, kind: 'loyverse_receipts' });
  const line = s.call(s.manager, 'intake.get', { id }).data.proposal.lines[0];
  assert.equal(line.typed, 5);
  const done = s.call(s.manager, 'intake.confirm', { id, date: day(-2), sales: [{ date: line.date, book_id: line.book_id, qty: line.qty, amount: line.amount, discount: line.discount }] }).data;
  assert.deepEqual([done.data.added, done.data.replaced], [1, 1]);
  const sales = s.call(s.manager, 'books.sales.day', { date: day(-2) }).data;
  assert.deepEqual(sales.items.map((m) => [m.title, m.qty, m.amount]).sort(), [['Ghasforing', 1, 300], ['Pashan Nodir Ghat', 2, 800]]);
  assert.equal(sales.uploaded, true);
  const typed = (fields) => s.call(s.manager, 'books.sales.save', { date: day(-2), lines: [{ book_id: s.ids.ghasforing, qty: 1, amount: 300 }], ...fields }).data;
  assert.equal(typed({}).error.fields.reason.code, 'val.loyverse_day');
  assert.equal(typed({ reason: 'Sold at the book fair stall' }).status, 'saved');
  assert.equal(s.call(s.manager, 'books.sales.day', { date: day(-2) }).data.items.filter((m) => m.late === 'after_upload').length, 1);
});

test('the item list keeps Loyverse names and prices on the titles, and lists prices to change', () => {
  const s = books();
  const csv = [
    'Handle,SKU,Name,Category,Sold by weight,Option 1 name,Option 1 value,Default price,Available for sale [Biblion],Price [Biblion],In stock [Biblion],Track stock,Cost,Barcode',
    'pashan,BK-1,Pashan Nodir Ghat (Kathgolap),Books,N,,,400,Y,400,10,Y,300,',
    'ghasforing,BK-2,Ghasforing,Books,N,,,300,Y,300,4,Y,225,',
    'lalpata,BK-3,Lalpata,Books,N,,,250,Y,250,2,Y,190,',
    'latte,DR-1,Latte,Drinks,N,,,200,Y,200,,N,60,',
  ].join('\n');
  const { id, doc } = upload(s, 'items.csv', csv);
  assert.equal(doc.guess, 'loyverse_items');
  // Pashan should sell at 380 (5% off), Ghasforing at 300.
  setSettings(s, 'books', { 'books.sell_discount': 5 });
  s.call(s.owner, 'books.save', { id: s.ids.ghasforing, title: 'Ghasforing', publisher_id: s.ids.kathgolap, printed_price: 300, sell_price: 300, status: 'active', version: 1 });
  s.call(s.manager, 'intake.kind', { id, kind: 'loyverse_items' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  // The latte isn't a book; Lalpata isn't in the catalogue (left out on Confirm).
  assert.deepEqual(p.lines.map((l) => [l.item, l.price, Boolean(l.book_id)]), [['Pashan Nodir Ghat (Kathgolap)', 400, true], ['Ghasforing', 300, true], ['Lalpata', 250, false]]);
  const done = s.call(s.manager, 'intake.confirm', { id, date: day(0), items: p.lines }).data;
  assert.equal(done.data.updated, 2);
  assert.deepEqual(done.data.changes.map((c) => [c.title, c.loyverse, c.should]), [['Pashan Nodir Ghat', 400, 380]]);
  const book = s.call(s.manager, 'books.list', { q: 'Pashan' }).data.items[0];
  assert.deepEqual([book.loyverse_sku, book.loyverse_price], ['BK-1', 400]);
});

// Loyverse's three reports for a day (made-up figures in its export layout):
// each recognised by itself, read together into one daily shift.
const SHIFTS = (date) => ['Shift number,Store,POS,Opened,Closed,Opened by,Closed by,Starting cash,Cash payments,Cash refunds,Paid in,Paid out,Expected cash amount,Actual cash amount,Difference,Gross sales,Refunds,Discounts,Net sales',
  `41,Biblion,POS 1,${dmy(date)} 10:02,${dmy(date)} 22:41,Rina,Rina,"2,000.00","14,250.00",0.00,0.00,500.00,"15,750.00","15,700.00",-50.00,"28,940.00",250.00,"1,190.00","27,500.00"`].join('\n');
const SUMMARY = (date) => ['Date,Gross sales,Refunds,Discounts,Net sales,Cost of goods,Gross profit,Margin,Taxes',
  `${dmy(day(-3))},"25,100.00",0.00,900.00,"24,200.00","15,300.00","8,900.00",36.78%,0.00`,
  `${dmy(date)},"28,940.00",250.00,"1,190.00","27,500.00","17,120.00","10,380.00",37.75%,0.00`].join('\n');
const PAYMENTS = ['Payment type,Payment transactions,Payment amount,Refund transactions,Refund amount,Net amount',
  'Cash,58,"14,250.00",0,0.00,"14,250.00"', 'bKash,21,"8,300.00",1,250.00,"8,050.00"', 'Card,9,"5,200.00",0,0.00,"5,200.00"', 'Nagad,1,150.00,0,0.00,150.00',
  'Total,89,"27,900.00",1,250.00,"27,650.00"'].join('\n');

test('the shift report, sales summary and payment types CSVs fill one daily shift, each filed on it', () => {
  const s = books();
  const date = day(-1);
  const shifts = upload(s, 'shifts.csv', SHIFTS(date));
  assert.deepEqual([shifts.doc.kind, shifts.doc.status], ['shift_report', 'ready']);
  const alone = shifts.doc.proposal;
  assert.deepEqual([alone.shift.date, alone.shift.cash, alone.shift.actual_cash, alone.shift.expected_cash, alone.shift.net_sales, alone.shift.shift_no, alone.with], [date, 14250, 15700, 15750, 27500, '41', []]);
  // The payment types report has no date of its own: it goes with the day waiting.
  const payments = upload(s, 'sales-by-payment-type.csv', PAYMENTS);
  assert.deepEqual([payments.doc.proposal.shift.date, payments.doc.proposal.unsure], [date, []]);
  const summary = upload(s, 'sales-summary.csv', SUMMARY(date));
  const p = summary.doc.proposal;
  assert.deepEqual([p.shift.date, p.shift.net_sales, p.shift.cash, p.shift.bkash, p.shift.card, p.shift.actual_cash, p.shift.expected_cash], [date, 27500, 14250, 8050, 5200, 15700, 15750]);
  assert.deepEqual(p.shift.others, [{ name: 'Nagad', amount: 150 }]);
  assert.deepEqual([...p.shift.reports].sort(), ['payments', 'shifts', 'summary']);
  assert.deepEqual([...p.with].sort(), [payments.id, shifts.id].sort());
  // The first one, opened again, has the others merged too.
  const again = s.call(s.manager, 'intake.get', { id: shifts.id }).data.proposal;
  assert.deepEqual([again.shift.bkash, [...again.with].sort()], [8050, [payments.id, summary.id].sort()]);
  // Net sales are the shift report's (not the payment types' total), whichever report is opened.
  assert.equal(s.call(s.manager, 'intake.get', { id: payments.id }).data.proposal.shift.net_sales, 27500);
  const shift = s.call(s.manager, 'shift.save', { date, net_sales: 27500, cash: 14250, bkash: 8050, card: 5200, actual_cash: 15700, bkash_account_id: s.ids.bkash, card_account_id: s.ids.bkash, dues: [] }).data;
  for (const id of [...p.with, summary.id]) assert.equal(s.call(s.manager, 'intake.attach', { id, record_id: shift.record_id }).data.status, 'saved');
  assert.deepEqual([shifts.id, payments.id, summary.id].map((id) => s.call(s.manager, 'intake.get', { id }).data.status), ['attached', 'attached', 'attached']);
});

test('a payment types report takes the day in its file name, else that of a dated report waiting, else today (to check)', () => {
  const s = books();
  upload(s, 'shifts.csv', SHIFTS(day(-5)));
  const { doc } = upload(s, 'payments.csv', PAYMENTS);
  // The waiting shift report is dated, so a dateless one takes its day.
  assert.equal(doc.proposal.shift.date, day(-5));
  const fresh = books();
  const named = upload(fresh, `sales-by-payment-type-${day(-2)}-${day(-2)}.csv`, PAYMENTS).doc.proposal;
  assert.deepEqual([named.shift.date, named.unsure], [day(-2), ['actual_cash']]);
  const bare = upload(fresh, 'payments.csv', PAYMENTS.replace('Cash,58', 'Cash ,58')).doc.proposal;
  assert.equal(bare.shift.date, day(-2));
  const lone = upload(books(), 'payments.csv', PAYMENTS).doc.proposal;
  assert.deepEqual([lone.shift.date, lone.unsure], [day(0), ['actual_cash', 'date']]);
});
