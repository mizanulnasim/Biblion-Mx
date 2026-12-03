// The publisher price rule on a delivery.

import test from 'node:test';
import assert from 'node:assert/strict';
import { challanPrices } from '../../shared/books/price.js';

const lines = [{ printed_price: 400, qty: 2 }, { printed_price: 200, qty: 1, discount_pct: 30 }, { printed_price: 100, qty: 1, unit_cost: 70 }];

test('price per copy, then the line\'s %, then the challan\'s %, else the usual commission', () => {
  const p = challanPrices(lines, {}, 25);
  assert.deepEqual(p.map((x) => [x.unit_cost, x.off, x.source, x.differs]), [[300, 25, 'usual', false], [140, 30, 'line', true], [70, 30, 'price', true]]);
  assert.deepEqual(challanPrices(lines, { discount_pct: 26 }, 25).map((x) => [x.unit_cost, x.source, x.differs]), [[296, 'challan', false], [140, 'line', true], [70, 'price', true]]);
});

test('"Less" on the challan is shared across lines by their printed value', () => {
  // 1000 printed in all; Less 250: a quarter off each.
  const p = challanPrices([{ printed_price: 400, qty: 2 }, { printed_price: 200, qty: 1 }], { less: 250 }, 25);
  assert.deepEqual(p.map((x) => [x.unit_cost, x.off, x.source]), [[300, 25, 'less'], [150, 25, 'less']]);
});
