// The book forecast: Croston's method on weekly sales.

import test from 'node:test';
import assert from 'node:assert/strict';
import { croston, forecast, toOrder, weeklySales } from '../../shared/books/forecast.js';

test('weekly sales: the last week ends today', () => {
  assert.deepEqual(weeklySales([{ date: '2026-11-30', qty: 2 }, { date: '2026-11-24', qty: 1 }, { date: '2026-11-23', qty: 3 }], '2026-11-30', 3), [0, 3, 3]);
});

test('Croston: steady sales forecast that rate; now-and-then sales a lower one', () => {
  assert.equal(croston([2, 2, 2, 2]), 2);
  // 4 copies every other week: about 2 a week.
  assert.ok(Math.abs(croston([0, 4, 0, 4, 0, 4, 0, 4]) - 2) < 0.3);
  assert.equal(croston([0, 0, 0]), 0);
});

test('a title is forecast once it first sold 4 weeks ago; copies to order cover lead and cover days', () => {
  assert.equal(forecast([{ date: '2026-11-20', qty: 5 }], '2026-11-30'), null);
  const weekly = forecast([{ date: '2026-10-26', qty: 7 }, { date: '2026-11-09', qty: 7 }, { date: '2026-11-23', qty: 7 }], '2026-11-30');
  assert.ok(weekly > 3 && weekly < 4);
  // 7 a week for 37 days is 37 copies, less 10 in stock and 5 coming.
  assert.equal(toOrder(7, 10, 5), 22);
  assert.equal(toOrder(1, 50, 0), 0);
});
