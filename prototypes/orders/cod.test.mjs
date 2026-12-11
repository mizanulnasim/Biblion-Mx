// node --test : cash on delivery set against a courier's statement.
import test from 'node:test'; import assert from 'node:assert/strict';
import { CodError, expectedFrom, matchCod } from './cod.js';
import { move, takeOrder } from './order.js';
import { by, fakeStock, orderInput } from './fakes.mjs';

const T = (minute) => `2026-12-11T10:${String(minute).padStart(2, '0')}:00.000Z`;
const stock = fakeStock({ 'bk-kite': 99, 'bk-ferry': 99 });
// A made-up order taken as far as the named state.
const orderAt = (number, state, over = {}) => {
  const details = { pack: { parcels: [{ packing: 'box-small', weightG: 1105 }] }, handOver: { courier: 'sample-a', refs: [`SA-${number}`] } };
  const paths = {
    taken: [], on_the_way: ['confirm', 'pick', 'pack', 'handOver', 'onTheWay'],
    delivered: ['confirm', 'pick', 'pack', 'handOver', 'onTheWay', 'deliver'],
    refused: ['confirm', 'pick', 'pack', 'handOver', 'onTheWay', 'refuse'],
  };
  return paths[state].reduce(
    (order, action, index) => move(order, action, { ...by('Tuli', T(index + 1)), ...details[action] }, stock),
    takeOrder(orderInput({ number, ...over }), by('Tuli', T(0))),
  );
};

test('only delivered orders with cash to bring are expected', () => {
  const part = move(orderAt('B-1005', 'on_the_way'), 'partDeliver', { ...by('Tuli', T(20)), delivered: [{ sku: 'bk-ferry', qty: 1 }] }, stock);
  const paid = move(orderAt('B-1006', 'delivered'), 'pay', { ...by('Owner', T(20)), taka: 1237 }, stock);
  const orders = [
    orderAt('B-1001', 'delivered'), orderAt('B-1002', 'on_the_way'), orderAt('B-1003', 'refused'),
    orderAt('B-1004', 'delivered', { advance: 1250 }), part, paid, orderAt('B-1007', 'taken'),
  ];
  assert.deepEqual(expectedFrom(orders), [{ orderNo: 'B-1001', taka: 1250 }, { orderNo: 'B-1005', taka: 550 }]);
});

test('a statement with matched, short, over, missing and unknown lines', () => {
  const expected = [
    { orderNo: 'B-1001', taka: 1250 }, { orderNo: 'B-1002', taka: 800 }, { orderNo: 'B-1003', taka: 420 },
    { orderNo: 'B-1004', taka: 600 }, { orderNo: 'B-1005', taka: 300 },
  ];
  const lines = [
    { ref: 'SA-1', orderNo: 'B-1001', collected: 1250, charge: 13, paidOver: 1237 },
    { ref: 'SA-2', orderNo: 'B-1002', collected: 800, charge: 10, paidOver: 700 },
    { ref: 'SA-3', orderNo: 'B-1003', collected: 400, charge: 10, paidOver: 390 },
    { ref: 'SA-4', orderNo: 'B-1004', collected: 650, charge: 10, paidOver: 640 },
    { ref: 'SA-9', orderNo: 'B-9999', collected: 500, charge: 10, paidOver: 490 },
    { ref: 'SA-1', orderNo: 'B-1001', collected: 1250, charge: 13, paidOver: 1237 },
  ];
  const { rows, totals, counts } = matchCod(expected, lines);
  assert.deepEqual(rows.map((row) => [row.orderNo, row.kind, row.difference]), [
    ['B-1001', 'matched', 0], ['B-1002', 'short', -90], ['B-1003', 'short', -20], ['B-1004', 'over', 50],
    ['B-9999', 'unknown', 490], ['B-1001', 'unknown', 1237], ['B-1005', 'missing', -300],
  ]);
  assert.deepEqual(rows[1], { kind: 'short', orderNo: 'B-1002', ref: 'SA-2', expected: 800, collected: 800, charge: 10, paidOver: 700, difference: -90 });
  assert.deepEqual(counts, { matched: 1, short: 2, over: 1, missing: 1, unknown: 2 });
  assert.deepEqual(totals, { expected: 3370, collected: 4850, charge: 66, paidOver: 4694, difference: 1367 });
  assert.equal(totals.difference, rows.reduce((sum, row) => sum + row.difference, 0));
  assert.ok(Object.values(totals).every(Number.isSafeInteger));
});

test('less collected at the door is short even when the paying over hides it', () => {
  const { rows } = matchCod([{ orderNo: 'B-1001', taka: 500 }], [{ ref: 'SA-1', orderNo: 'B-1001', collected: 450, charge: 0, paidOver: 500 }]);
  assert.deepEqual([rows[0].kind, rows[0].difference], ['short', 0]);
});

test('nothing expected and nothing stated is an empty, balanced result', () => {
  assert.deepEqual(matchCod([], []), {
    rows: [], totals: { expected: 0, collected: 0, charge: 0, paidOver: 0, difference: 0 },
    counts: { matched: 0, short: 0, over: 0, missing: 0, unknown: 0 },
  });
});

test('money that is not whole Taka, or an order expected twice, is refused', () => {
  const line = { ref: 'SA-1', orderNo: 'B-1001', collected: 1250, charge: 13, paidOver: 1237 };
  assert.throws(() => matchCod([{ orderNo: 'B-1001', taka: 1250 }], [{ ...line, charge: 12.5 }]), (error) => error instanceof CodError && /charge for B-1001/.test(error.message));
  assert.throws(() => matchCod([{ orderNo: 'B-1001', taka: 1250 }], [{ ...line, paidOver: '1237' }]), /paidOver for B-1001/);
  assert.throws(() => matchCod([{ orderNo: 'B-1001', taka: -5 }], []), /expected for B-1001/);
  assert.throws(() => matchCod([{ orderNo: 'B-1001', taka: 5 }, { orderNo: 'B-1001', taka: 5 }], []), /expected twice/);
});
