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
  s.ids.pathak = id(s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Pathak', commission: 25, pays_on: 'sale', status: 'active' }));
  s.ids.padma = id(s.call(s.owner, 'books.save', { title: 'Padma Nadir Majhi', publisher_id: s.ids.pathak, printed_price: 400, status: 'active' }));
  s.ids.gitanjali = id(s.call(s.owner, 'books.save', { title: 'Gitanjali', publisher_id: s.ids.pathak, printed_price: 300, status: 'active' }));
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
    row(day(-2), '1-1001', 'Sale', 'Books', 'BK-1', 'Padma Nadir Majhi', 2, 800, 40, 760),
    row(day(-2), '1-1002', 'Sale', 'Books', '', 'Gitanjali (Bangla)', 1, 300, 0, 300),
    row(day(-2), '1-1007', 'Sale', 'Books', '', 'Lalsalu', 1, 250, 0, 250),
    row(day(-2), '1-1003', 'Refund', 'Books', 'BK-1', 'Padma Nadir Majhi', 1, 400, 20, 380),
    row(day(-1), '1-1004', 'Sale', 'Books', 'BK-1', 'Padma Nadir Majhi', 3, 1200, 0, 1200),
    row(day(-2), '1-1005', 'Sale', 'Bakery', '', 'Chocolate brownie', 12, 1440, 0, 1440),
    row(day(-2), '1-1006', 'Sale', 'Drinks', '', 'Latte', 5, 1000, 0, 1000),
  ].join('\n');
  const { id, doc } = upload(s, 'receipts.csv', csv);
  assert.equal(doc.guess, 'loyverse_receipts');
  s.call(s.manager, 'intake.kind', { id, kind: 'loyverse_receipts' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  assert.deepEqual([p.from, p.to, p.missing], [day(-2), day(-1), []]);
  assert.deepEqual(p.lines.map((l) => [l.date, l.item, l.qty, l.amount, l.discount, Boolean(l.book_id)]), [
    [day(-2), 'Gitanjali (Bangla)', 1, 300, 0, true],
    [day(-2), 'Lalsalu', 1, 250, 0, false],
    [day(-2), 'Padma Nadir Majhi', 1, 380, 20, true],
    [day(-1), 'Padma Nadir Majhi', 3, 1200, 0, true],
  ]);
  assert.deepEqual(p.cafe.map((c) => [c.name, c.sold, c.used, c.gap]), [['Brownie', 12, 6, true]]);
  assert.equal(p.cafe_unknown, 1);
  assert.ok(p.unsure.includes('new_titles'));
});

test('confirming replaces typed sales for the same title and day; typing on an uploaded day needs a reason and is flagged', () => {
  const s = books();
  s.call(s.manager, 'books.sales.save', { date: day(-2), lines: [{ book_id: s.ids.padma, qty: 5, amount: 1900 }, { book_id: s.ids.gitanjali, qty: 1, amount: 300 }] });
  const csv = [HEAD, row(day(-2), '1-2001', 'Sale', 'Books', 'BK-1', 'Padma Nadir Majhi', 2, 800, 0, 800)].join('\n');
  const { id } = upload(s, 'day.csv', csv);
  s.call(s.manager, 'intake.kind', { id, kind: 'loyverse_receipts' });
  const line = s.call(s.manager, 'intake.get', { id }).data.proposal.lines[0];
  assert.equal(line.typed, 5);
  const done = s.call(s.manager, 'intake.confirm', { id, date: day(-2), sales: [{ date: line.date, book_id: line.book_id, qty: line.qty, amount: line.amount, discount: line.discount }] }).data;
  assert.deepEqual([done.data.added, done.data.replaced], [1, 1]);
  const sales = s.call(s.manager, 'books.sales.day', { date: day(-2) }).data;
  assert.deepEqual(sales.items.map((m) => [m.title, m.qty, m.amount]).sort(), [['Gitanjali', 1, 300], ['Padma Nadir Majhi', 2, 800]]);
  assert.equal(sales.uploaded, true);
  const typed = (fields) => s.call(s.manager, 'books.sales.save', { date: day(-2), lines: [{ book_id: s.ids.gitanjali, qty: 1, amount: 300 }], ...fields }).data;
  assert.equal(typed({}).error.fields.reason.code, 'val.loyverse_day');
  assert.equal(typed({ reason: 'Sold at the book fair stall' }).status, 'saved');
  assert.equal(s.call(s.manager, 'books.sales.day', { date: day(-2) }).data.items.filter((m) => m.late === 'after_upload').length, 1);
});

test('the item list keeps Loyverse names and prices on the titles, and lists prices to change', () => {
  const s = books();
  const csv = [
    'Handle,SKU,Name,Category,Sold by weight,Option 1 name,Option 1 value,Default price,Available for sale [Biblion],Price [Biblion],In stock [Biblion],Track stock,Cost,Barcode',
    'padma,BK-1,Padma Nadir Majhi (Pathak),Books,N,,,400,Y,400,10,Y,300,',
    'gitanjali,BK-2,Gitanjali,Books,N,,,300,Y,300,4,Y,225,',
    'lalsalu,BK-3,Lalsalu,Books,N,,,250,Y,250,2,Y,190,',
    'latte,DR-1,Latte,Drinks,N,,,200,Y,200,,N,60,',
  ].join('\n');
  const { id, doc } = upload(s, 'items.csv', csv);
  assert.equal(doc.guess, 'loyverse_items');
  // Padma should sell at 380 (5% off), Gitanjali at 300.
  setSettings(s, 'books', { 'books.sell_discount': 5 });
  s.call(s.owner, 'books.save', { id: s.ids.gitanjali, title: 'Gitanjali', publisher_id: s.ids.pathak, printed_price: 300, sell_price: 300, status: 'active', version: 1 });
  s.call(s.manager, 'intake.kind', { id, kind: 'loyverse_items' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  // The latte isn't a book; Lalsalu isn't in the catalogue (left out on Confirm).
  assert.deepEqual(p.lines.map((l) => [l.item, l.price, Boolean(l.book_id)]), [['Padma Nadir Majhi (Pathak)', 400, true], ['Gitanjali', 300, true], ['Lalsalu', 250, false]]);
  const done = s.call(s.manager, 'intake.confirm', { id, date: day(0), items: p.lines }).data;
  assert.equal(done.data.updated, 2);
  assert.deepEqual(done.data.changes.map((c) => [c.title, c.loyverse, c.should]), [['Padma Nadir Majhi', 400, 380]]);
  const book = s.call(s.manager, 'books.list', { q: 'Padma' }).data.items[0];
  assert.deepEqual([book.loyverse_sku, book.loyverse_price], ['BK-1', 400]);
});
