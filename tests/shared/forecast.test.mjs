// The book forecast: Croston's method on weekly sales.

import test from 'node:test';
import assert from 'node:assert/strict';
import { croston, forecast, sellRate, toOrder, weeklySales } from '../../shared/books/forecast.js';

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

test('slow sellers: one copy a month is forecast and ordered; the speed reads as one every so many weeks', () => {
  const sales = ['2026-09-07', '2026-10-05', '2026-11-02', '2026-11-30'].map((date) => ({ date, qty: 1 }));
  const weekly = forecast(sales, '2026-11-30');
  assert.ok(weekly > 0.2 && weekly < 0.35);
  assert.equal(toOrder(weekly, 0, 0), 2);
  assert.equal(toOrder(weekly, 2, 0), 0);
  assert.deepEqual(sellRate(weekly), { t: 'books.rate_every', p: { weeks: Math.round(1 / weekly) } });
  assert.deepEqual(sellRate(3.24), { t: 'books.rate_week', p: { weekly: 3.2 } });
});

test('no speed is a word, never Infinity: nothing used, nothing (or less than nothing) sold', async () => {
  const { useRate } = await import('../../shared/cafe/forecast.js');
  const { sellRate } = await import('../../shared/books/forecast.js');
  assert.deepEqual(useRate(0, 'litre'), { t: 'cafe.why.unused', p: {} });
  assert.equal(sellRate(0), null);
  assert.equal(sellRate(-0.5), null);
  assert.equal(useRate(0.1, 'kg').p.days, 10);
});
