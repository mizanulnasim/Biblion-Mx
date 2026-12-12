// The café on the real server bundle: items, counts, orders, bills, expiry.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings, warningsOf } from './shop.mjs';

const day = (offset) => new Date(Date.now() + 6 * 3600000 + offset * 86400000).toISOString().slice(0, 10);

function cafe() {
  const s = shop();
  s.ids.dairy = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }).data.record_id;
  s.call(s.owner, 'cafe.starter.add', { keys: [{ key: 'milk' }, { key: 'sugar' }] });
  const items = s.call(s.manager, 'cafe.items').data.items;
  s.ids.milk_item = items.find((i) => i.name === 'Milk').id;
  s.ids.sugar_item = items.find((i) => i.name === 'Sugar').id;
  const milk = items.find((i) => i.name === 'Milk');
  s.call(s.owner, 'cafe.item.save', { ...milk, vendor_id: s.ids.dairy, lead_days: 1, order_multiple: 1, min_order: 0 });
  return s;
}

const count = (s, who, date, lines) => s.call(who, 'cafe.count.save', { date, lines }).data;

test('the checklist adds common items once; staff count but don\'t set up', () => {
  const s = cafe();
  assert.equal(s.call(s.owner, 'cafe.starter.add', { keys: [{ key: 'milk' }, { key: 'eggs' }] }).data.data.added, 1);
  const items = s.call(s.staff, 'cafe.count.get', { date: day(0) }).data.lines.map((l) => [l.name, l.name_bn]);
  assert.deepEqual(items, [['Eggs', 'ডিম'], ['Milk', 'দুধ']]);
  // Nothing counted: the refusal speaks of café items, not book titles.
  assert.equal(count(s, s.staff, day(0), []).error.fields.lines.code, 'val.no_count');
  assert.equal(s.call(s.staff, 'cafe.item.save', { name: 'X', kind: 'stock', unit: 'kg', status: 'active' }).error.code, 'FORBIDDEN');
});

test('use is worked out between counts, and an earlier correction flows into later days', () => {
  const s = cafe();
  count(s, s.staff, day(-2), [{ item_id: s.ids.milk_item, counted: 10 }]);
  count(s, s.staff, day(-1), [{ item_id: s.ids.milk_item, counted: 7, wasted: 1, waste_reason: 'Spilled' }]);
  assert.equal(s.call(s.staff, 'cafe.count.get', { date: day(-1) }).data.lines.find((l) => l.name === 'Milk').used, 2);
  count(s, s.staff, day(-2), [{ item_id: s.ids.milk_item, counted: 12 }]);
  assert.equal(s.call(s.staff, 'cafe.count.get', { date: day(-1) }).data.lines.find((l) => l.name === 'Milk').used, 4);
  const noReason = count(s, s.staff, day(0), [{ item_id: s.ids.milk_item, counted: 5, wasted: 1 }]);
  assert.equal(noReason.error.fields['lines.0.waste_reason'].code, 'val.waste_reason');
});

function history(s) {
  // 15 days of steady use: 5 litres a day, nothing received (counts fall by 5).
  for (let i = 15; i >= 1; i--) count(s, s.staff, day(-i), [{ item_id: s.ids.milk_item, counted: 100 - (15 - i) * 5 }]);
}

test('an order suggests from use; a changed quantity needs a reason; approval follows the setting', () => {
  const s = cafe();
  history(s);
  const id = s.call(s.manager, 'cafe.order.new', { vendor_id: s.ids.dairy, cover: '7' }).data.record_id;
  let o = s.call(s.manager, 'cafe.order.get', { id }).data;
  const line = o.lines.find((l) => l.name === 'Milk');
  // On hand 30; milk keeps 3 days, so the order buys for 3 days, plus 1 day's lead: 5 × 4 − 30 → nothing.
  assert.deepEqual([line.on_hand, line.suggested], [30, 0]);
  const bad = s.call(s.manager, 'cafe.order.save', { id, version: o.version, lines: [{ item_id: line.item_id, qty: 12 }] }).data;
  assert.deepEqual(bad.error.fields['lines.0.reason'], { code: 'val.reason_changed', params: { suggested: 0 } });
  assert.equal(s.call(s.manager, 'cafe.order.save', { id, version: o.version, lines: [{ item_id: line.item_id, qty: 12, reason: 'Event on Friday' }] }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'cafe.order.submit', { id }).data.data.status, 'approved');
  o = s.call(s.manager, 'cafe.order.get', { id }).data;
  assert.deepEqual(o.lines.map((l) => [l.name, l.qty, l.reason]), [['Milk', 12, 'Event on Friday']]);
});

test('a supply\'s on-hand check is recorded and the suggestion follows it', () => {
  const s = cafe();
  const id = s.call(s.manager, 'cafe.order.new', { cover: '30' }).data.record_id;
  const o = s.call(s.manager, 'cafe.order.get', { id }).data;
  const sugar = o.lines.find((l) => l.name === 'Sugar');
  assert.equal(sugar.suggested, null);
  s.call(s.manager, 'cafe.order.save', { id, version: o.version, lines: [{ item_id: sugar.item_id, on_hand: 4, qty: 10 }] });
  assert.equal(s.call(s.manager, 'cafe.order.get', { id }).data.lines.find((l) => l.name === 'Sugar').on_hand, 4);
});

test('bills: a vendor purchase, batches with expiry, part then fully bought; expiry is listed oldest first', () => {
  const s = cafe();
  const id = s.call(s.manager, 'cafe.order.new', { vendor_id: s.ids.dairy, cover: '7' }).data.record_id;
  let o = s.call(s.manager, 'cafe.order.get', { id }).data;
  const milk = o.lines.find((l) => l.name === 'Milk');
  s.call(s.manager, 'cafe.order.save', { id, version: o.version, lines: [{ item_id: milk.item_id, qty: 20, reason: 'Opening stock' }] });
  s.call(s.manager, 'cafe.order.submit', { id });
  const bill = (qty, more) => s.call(s.manager, 'cafe.order.receive', {
    id, date: day(0), vendor_id: s.ids.dairy, paid: 'now', account_id: s.ids.cash, lines: [{ item_id: milk.item_id, qty, cost: 90 }], ...more,
  }).data;
  // Paid only from an account the person may use, as on the money screen.
  const bank = s.call(s.owner, 'setup.money').data.accounts.find((a) => a.name === 'Bank').id;
  assert.equal(bill(8, { bill_no: 'MV-0', account_id: bank }).error.fields.account_id.code, 'val.account_not_yours');
  const first = bill(8, { bill_no: 'MV-1', lines: [{ item_id: milk.item_id, qty: 8, cost: 90, expiry: day(1) }] });
  assert.equal(first.status, 'saved');
  assert.equal(first.data.amount, 720);
  const entry = s.call(s.owner, 'money.get', { id: first.data.entry_id }).data.entry;
  assert.deepEqual([entry.kind, entry.amount, entry.party], ['vendor_purchase_paid', 720, 'Shishir Milk']);
  assert.equal(s.call(s.manager, 'cafe.order.get', { id }).data.status, 'part');
  // The same bill number again is refused, like any vendor bill.
  assert.equal(bill(12, { bill_no: 'mv 1' }).error.fields.ref.code, 'dup.vendor_bill');
  bill(12, { bill_no: 'MV-2' });
  o = s.call(s.manager, 'cafe.order.get', { id }).data;
  assert.deepEqual([o.status, o.lines[0].bought], ['bought', 20]);
  // 8 expire tomorrow, 12 in 3 days (milk's shelf life); tomorrow is within the warning.
  let soon = s.call(s.manager, 'cafe.expiry').data.items;
  assert.deepEqual(soon.map((x) => [x.left, x.in_days]), [[8, 1]]);
  // A count tomorrow: 11 left, so 9 used; the older batch goes first.
  count(s, s.staff, day(1), [{ item_id: milk.item_id, counted: 11 }]);
  soon = s.call(s.manager, 'cafe.expiry').data.items;
  assert.deepEqual(soon, []);
  // Expiry & waste: the month's waste by item, at the last price paid.
  count(s, s.staff, day(1), [{ item_id: milk.item_id, counted: 11, wasted: 2, waste_reason: 'Spilled' }]);
  const waste = s.call(s.manager, 'cafe.waste', { month: day(1).slice(0, 7) }).data;
  assert.deepEqual(waste.items.map((x) => [x.name, x.qty, x.cost, x.reasons]), [['Milk', 2, 180, 'Spilled']]);
  assert.equal(waste.total, 180);
  assert.deepEqual(s.call(s.manager, 'cafe.waste', { month: '2020-01' }).data.items, []);
  assert.equal(s.call(s.staff, 'cafe.waste', {}).error.code, 'FORBIDDEN');
});

test('a manager\'s order waits when a shareholder must confirm; nobody approves their own', () => {
  const s = cafe();
  setSettings(s, 'cafe', { 'approve.cafe_order': 'shareholder' });
  const id = s.call(s.manager, 'cafe.order.new', { cover: '7' }).data.record_id;
  const o = s.call(s.manager, 'cafe.order.get', { id }).data;
  s.call(s.manager, 'cafe.order.save', { id, version: o.version, lines: o.lines.map((l) => ({ item_id: l.item_id, qty: 5, reason: 'Opening stock' })) });
  assert.equal(s.call(s.manager, 'cafe.order.submit', { id }).data.data.status, 'waiting');
  assert.equal(s.call(s.manager, 'cafe.order.approve', { id }).data.error.code, 'OWN_ENTRY');
  assert.equal(s.call(s.owner, 'cafe.order.approve', { id }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'cafe.order.close', { id, reason: 'Bought elsewhere' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'cafe.order.get', { id }).data.status, 'closed');
});

test('day closing asks for the café count', () => {
  const s = cafe();
  const steps = () => s.call(s.manager, 'closing.day', { date: day(0) }).data.steps;
  const step = () => steps().find((x) => x.id === 'cafe').state;
  assert.equal(step(), 'todo');
  // The checklist runs like a manager's "Today's work": the café count first.
  assert.deepEqual(steps().map((x) => x.id).filter((id) => id !== 'tasks'), ['cafe', 'shift', 'cash', 'deliveries', 'waiting']);
  count(s, s.staff, day(0), [{ item_id: s.ids.milk_item, counted: 3 }]);
  assert.equal(step(), 'done');
});

test('a vendor purchase with item lines: they add up to the amount, and café items come in as batches', () => {
  const s = shop();
  const vendor = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }).data.record_id;
  const milk = s.call(s.owner, 'cafe.item.save', { name: 'Fresh milk', kind: 'stock', unit: 'litre', status: 'active', shelf_life_days: 3 }).data.record_id;
  const date = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  const buy = (amount) => s.call(s.owner, 'money.save', {
    kind: 'vendor_purchase_credit', date, amount, party_id: vendor, ref: 'MV-1',
    items: [{ item_id: milk, qty: 10, rate: 90 }, { name: 'Paper cups', qty: 100, unit: 'pcs', rate: 2 }],
  }).data;
  assert.deepEqual(buy(1000).error.fields.amount, { code: 'val.items_total', params: { total: 1100 } });
  const id = buy(1100).record_id;
  const entry = s.call(s.owner, 'money.get', { id }).data.entry;
  assert.deepEqual(entry.details.items.map((l) => [l.name, l.qty, l.unit, l.rate]), [['Fresh milk', 10, 'litre', 90], ['Paper cups', 100, 'pcs', 2]]);
  const item = s.call(s.owner, 'cafe.items').data.items.find((x) => x.id === milk);
  assert.equal(item.unit_cost, 90);
  // Price memory: milk at 150 a litre against the usual 90 is warned.
  const dear = s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date, amount: 1500, party_id: vendor, ref: 'MV-9', items: [{ item_id: milk, qty: 10, rate: 150 }] }).data;
  assert.deepEqual(dear.prompt.warnings.map((w) => [w.code, w.params]), [['warn.rate', { name: 'Fresh milk', rate: 150, usual: 90, unit: 'litre' }]]);
});

test('a delivery service\'s charge is its own linked bill; cancelling the purchase cancels it; the arrangement is remembered', () => {
  const s = shop();
  const vendor = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }).data.record_id;
  const ghuri = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Ghuri Delivery', status: 'active', delivery_service: true }).data.record_id;
  const date = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  const buy = (fields) => s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date, amount: 800, party_id: vendor, ref: 'MV-2', ...fields }).data;
  assert.equal(buy({ delivery_mode: 'service', delivery_service_id: vendor, delivery_amount: 60 }).error.fields.delivery_service_id.code, 'val.not_found');
  const id = buy({ delivery_mode: 'service', delivery_service_id: ghuri, delivery_amount: 60, delivery_paid: 'later' }).record_id;
  const purchase = s.call(s.owner, 'money.get', { id }).data.entry;
  const linked = s.call(s.owner, 'money.get', { id: purchase.details.delivery.entry_id }).data.entry;
  assert.deepEqual([linked.kind, linked.party_id, linked.amount, linked.details.delivery_of], ['vendor_purchase_credit', ghuri, 60, id]);
  assert.deepEqual(s.call(s.owner, 'money.boot').data.delivery_usual[vendor], { mode: 'service', service_id: ghuri, paid: 'later' });
  s.call(s.owner, 'money.cancel', { id, reason: 'Wrong bill' });
  assert.equal(s.call(s.owner, 'money.get', { id: linked.id }).data.entry.status, 'cancelled');
});

test('the vendor purchases report: by vendor with delivery and full cost, by item with rates and their change, and delivery services', () => {
  const s = shop();
  const vendor = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }).data.record_id;
  const ghuri = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Ghuri Delivery', status: 'active', delivery_service: true }).data.record_id;
  const buy = (date, rate, ref) => s.call(s.owner, 'money.save', {
    kind: 'vendor_purchase_credit', date, amount: 10 * rate, party_id: vendor, ref, items: [{ name: 'Milk', unit: 'litre', qty: 10, rate }],
    delivery_mode: 'service', delivery_service_id: ghuri, delivery_amount: 50, delivery_paid: 'later',
  }).data;
  buy('2026-11-03', 80, 'A1');
  buy('2026-11-10', 100, 'A2');
  const blocks = s.call(s.owner, 'reports.get', { report: 'vendor_purchases', from: '2026-11-01', to: '2026-11-30' }).data.model.blocks;
  const [vendorTable, itemTable, serviceTable] = blocks.filter((b) => b.kind === 'table');
  assert.deepEqual(vendorTable.rows, [[{ s: 'Shishir Milk' }, { n: 2 }, 1800, 100, 1900]]);
  assert.deepEqual(itemTable.rows, [[{ s: 'Shishir Milk' }, { s: 'Milk' }, { n: 20 }, { s: 'litre' }, 90, 80, 100, 25]]);
  assert.deepEqual(serviceTable.rows, [[{ s: 'Ghuri Delivery' }, { n: 2 }, 100]]);
});

test('item details: not counted daily leaves the count sheet; an order tops up to the usual level with no use yet', () => {
  const s = cafe();
  const milk = s.call(s.manager, 'cafe.items').data.items.find((i) => i.name === 'Milk');
  assert.equal(s.call(s.owner, 'cafe.item.save', { ...milk, category: 'Dairy', par_level: 12, sort: 1, daily: false }).data.status, 'saved');
  const saved = s.call(s.manager, 'cafe.items').data.items.find((i) => i.name === 'Milk');
  assert.deepEqual([saved.category, saved.par_level, saved.daily, saved.sort], ['Dairy', 12, false, 1]);
  assert.equal(s.call(s.manager, 'cafe.count.get', { date: day(0) }).data.lines.some((l) => l.item_id === milk.id), false);
  const id = s.call(s.manager, 'cafe.order.new', { vendor_id: s.ids.dairy, cover: '7' }).data.record_id;
  assert.equal(s.call(s.manager, 'cafe.order.get', { id }).data.lines.find((l) => l.item_id === milk.id).suggested, 12);
});

test('item names: any of an item\'s names finds it, a close one picked is learnt, and bought names not in the list are made or linked', () => {
  const s = shop();
  const vendor = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }).data.record_id;
  const milk = s.call(s.owner, 'cafe.item.save', { name: 'Fresh milk', name_bn: 'দুধ', kind: 'stock', unit: 'litre', status: 'active' }).data.record_id;
  const date = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  const buy = (items, ref) => s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date, amount: items.reduce((t, l) => t + l.qty * l.rate, 0), party_id: vendor, ref, items }).data;
  // Typed in Bangla: it is the item. A slip matched by hand: learnt.
  const a = buy([{ name: 'দুধ', qty: 2, rate: 90 }, { item_id: milk, alias: 'Frsh milk', qty: 1, rate: 90 }, { name: 'Bread loaf', qty: 3, unit: 'pcs', rate: 40 }], 'A-1');
  const lines = s.call(s.owner, 'money.get', { id: a.record_id }).data.entry.details.items;
  assert.deepEqual(lines.map((l) => l.item_id === milk), [true, true, false]);
  assert.equal(s.call(s.owner, 'cafe.items').data.items.find((x) => x.id === milk).aliases, 'Frsh milk');
  buy([{ name: 'bread  loaf', qty: 2, unit: 'pcs', rate: 40 }], 'A-2');
  const unlisted = s.call(s.owner, 'cafe.unlisted').data.items;
  assert.deepEqual(unlisted.map((u) => [u.name, u.bills, u.qty]), [['Bread loaf', 2, 5]]);
  const bread = s.call(s.owner, 'cafe.item.save', { name: 'Bread', kind: 'stock', unit: 'pcs', status: 'active' }).data.record_id;
  assert.equal(s.call(s.owner, 'cafe.unlisted.link', { name: 'Bread loaf', item_id: bread }).data.data.linked, 2);
  assert.equal(s.call(s.owner, 'cafe.unlisted').data.items.length, 0);
  assert.equal(s.call(s.owner, 'cafe.items').data.items.find((x) => x.id === bread).aliases, 'Bread loaf');
});

test('a name typed on an order becomes a supply item when the order is approved; the order prints as a document', () => {
  const s = cafe();
  const id = s.call(s.manager, 'cafe.order.new', { vendor_id: s.ids.dairy, cover: '7' }).data.record_id;
  let o = s.call(s.manager, 'cafe.order.get', { id }).data;
  const lines = o.lines.map((l) => ({ item_id: l.item_id, qty: l.suggested ?? 0, reason: null }));
  assert.equal(s.call(s.manager, 'cafe.order.save', { id, version: o.version, lines: [...lines, { name: 'Tissue box', unit: 'box', qty: 4 }] }).data.status, 'saved');
  o = s.call(s.manager, 'cafe.order.get', { id }).data;
  assert.equal(o.lines.find((l) => l.name === 'Tissue box').item_id, '');
  assert.equal(s.call(s.manager, 'cafe.order.submit', { id }).data.status, 'saved');
  o = s.call(s.manager, 'cafe.order.get', { id }).data;
  const tissue = s.call(s.manager, 'cafe.items').data.items.find((i) => i.name === 'Tissue box');
  assert.deepEqual([tissue.kind, tissue.unit, tissue.vendor_id, o.lines.find((l) => l.name === 'Tissue box').item_id], ['supply', 'box', s.ids.dairy, tissue.id]);
  assert.deepEqual(o.doc.blocks[0].rows.at(-1).slice(1).map((c) => c.s ?? c), ['Tissue box', 4, 'box']);
});

test('the forecast says why; the delivery charge is kept near its share; planned events add; supplies learn from purchases', () => {
  const s = cafe();
  const coffee = s.call(s.owner, 'cafe.item.save', { name: 'Coffee beans', kind: 'stock', unit: 'kg', vendor_id: s.ids.dairy, lead_days: 1, status: 'active' }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: day(-16), amount: 5300, party_id: s.ids.dairy, ref: 'C-1', items: [{ item_id: coffee, qty: 10, rate: 500 }], delivery_mode: 'vendor', delivery_amount: 300 });
  // Half a kilo a day for 15 days: 3 left.
  for (let i = 15; i >= 1; i--) count(s, s.staff, day(-i), [{ item_id: coffee, counted: 10 - (15 - i) * 0.5 - 0.5 }]);
  const order = () => {
    const id = s.call(s.manager, 'cafe.order.new', { vendor_id: s.ids.dairy, cover: '7' }).data.record_id;
    return s.call(s.manager, 'cafe.order.get', { id }).data.lines.find((l) => l.item_id === coffee);
  };
  const line = order();
  // 0.5 × 8 days − 2.5 on hand is 1.5, rounded up to 2 kg (Tk 1,000); a Tk 300 charge is 30%: three times as much.
  assert.equal(line.suggested, 6);
  assert.deepEqual(line.why.map((w) => w.t), ['cafe.why.use_week', 'cafe.why.lead', 'cafe.why.delivery']);
  s.call(s.owner, 'list.forecast_events.save', { name: 'Book fair', from: day(1), to: day(8), factor: 200, status: 'active' });
  assert.ok(order().why.some((w) => w.t === 'cafe.why.events'));
  // A supply with no checks: from what was bought, with 15% extra.
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: day(-20), amount: 600, party_id: s.ids.dairy, ref: 'S-1', items: [{ item_id: s.ids.sugar_item, qty: 6, rate: 100 }] });
  const id = s.call(s.manager, 'cafe.order.new', { cover: '30' }).data.record_id;
  const sugar = s.call(s.manager, 'cafe.order.get', { id }).data.lines.find((l) => l.item_id === s.ids.sugar_item);
  assert.ok(sugar.suggested > 0 && sugar.why.some((w) => w.t === 'cafe.why.extra'));
});

test('the forecast follows each count at once and shows on the count sheet and the items list', () => {
  const s = cafe();
  history(s);
  const line = () => s.call(s.manager, 'cafe.count.get', { date: day(0) }).data.lines.find((l) => l.item_id === s.ids.milk_item);
  // Blind before today's count: no expected amount or forecast on the sheet;
  // the items list has it (5 a day, 30 on hand: lasts 6 days, order 1 day ahead).
  assert.deepEqual([line().blind, line().expected, line().forecast], [true, null, null]);
  const listed = () => s.call(s.manager, 'cafe.items').data.items.find((i) => i.id === s.ids.milk_item).forecast;
  assert.deepEqual([listed().daily, listed().lasts, listed().order_by], [5, 6, day(5)]);
  // Today's count: 10 used since yesterday's 30 left 20, so use goes up at once.
  count(s, s.staff, day(0), [{ item_id: s.ids.milk_item, counted: 20 }]);
  assert.ok(line().forecast.daily > 5);
  assert.equal(line().forecast.lasts, 3);
  assert.ok(s.call(s.manager, 'cafe.items').data.items.find((i) => i.id === s.ids.milk_item).forecast.daily > 5);
});

test('what to order today: on the Dashboard and counted on Home, for those who order', () => {
  const s = cafe();
  history(s);
  assert.equal(s.call(s.owner, 'dashboard.get').data.to_order.cafe.length, 0);
  // 4 left at 5 a day: it won't last the day it takes to arrive.
  count(s, s.staff, day(0), [{ item_id: s.ids.milk_item, counted: 4 }]);
  const milk = s.call(s.owner, 'dashboard.get').data.to_order.cafe[0];
  assert.deepEqual([milk.name, milk.lasts], ['Milk', 0]);
  assert.deepEqual(warningsOf(s, s.manager, 'home.cafe_to_order').map((w) => w.text.p.count), [1]);
  assert.deepEqual(warningsOf(s, s.staff, 'home.cafe_to_order'), []);
});

test('a cake bought whole and sold by the slice: stock and cost in slices, orders in whole cakes', () => {
  const s = cafe();
  const cake = s.call(s.owner, 'cafe.item.save', { name: 'Chocolate cake', kind: 'stock', unit: 'slice', buy_unit: 'cake', pieces_per: 8, vendor_id: s.ids.dairy, lead_days: 1, shelf_life_days: 4, status: 'active' }).data.record_id;
  assert.equal(s.call(s.owner, 'cafe.item.save', { name: 'Cheesecake', kind: 'stock', unit: 'slice', pieces_per: 8, status: 'active' }).data.error.fields.buy_unit.code, 'val.required');
  // Two cakes at Tk 1,200 each: 16 slices at Tk 150.
  s.call(s.owner, 'money.save', { kind: 'vendor_purchase_credit', date: day(-15), amount: 2400, party_id: s.ids.dairy, ref: 'CK-1', items: [{ item_id: cake, qty: 2, rate: 1200 }] });
  const item = s.call(s.manager, 'cafe.items').data.items.find((i) => i.id === cake);
  assert.equal(item.unit_cost, 150);
  // A slice a day since: 1 left.
  for (let i = 15; i >= 1; i--) count(s, s.staff, day(-i), [{ item_id: cake, counted: i }]);
  const id = s.call(s.manager, 'cafe.order.new', { vendor_id: s.ids.dairy, cover: '7' }).data.record_id;
  const line = s.call(s.manager, 'cafe.order.get', { id }).data.lines.find((l) => l.item_id === cake);
  // About a slice a day for its 4-day shelf life and a day to come, less 1: in whole cakes.
  assert.deepEqual([line.unit, line.suggested], ['cake', 1]);
  assert.ok(line.why.some((w) => w.t === 'cafe.why.pieces'));
});
