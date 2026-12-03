import test from 'node:test';
import assert from 'node:assert/strict';
import { coverDays, stockSuggestion, useRate, usedBetween, weekdayFactors, weightedUse } from '../../shared/cafe/forecast.js';

test('used between counts', () => {
  assert.equal(usedBetween(10, 6, 1, 0, 9), 6);
  assert.equal(usedBetween(2, 0, 0, 0, 5), 0);
});

test('buy-for days: a number, the item\'s own, or automatic; never past shelf life', () => {
  const milk = { shelf_life_days: 3, cover_days: 2 };
  const sugar = { shelf_life_days: 0, cover_days: 30 };
  assert.equal(coverDays(milk, '7'), 3);
  assert.equal(coverDays(milk, 'item'), 2);
  assert.equal(coverDays(milk, 'auto'), 3);
  assert.equal(coverDays(sugar, 'auto'), 30);
  assert.equal(coverDays(sugar, '90'), 90);
});

// Daily counts of a week: 4 a day, 8 on Fridays (2026-11-20 and -27 are Fridays).
const days = (from, n, use) => Array.from({ length: n }, (_, k) => {
  const date = new Date(Date.parse(`${from}T00:00:00Z`) + k * 86400000).toISOString().slice(0, 10);
  return { date, used: use(date), days: 1, counted: 10 };
});
const week = days('2026-11-14', 14, (d) => (new Date(`${d}T00:00:00Z`).getUTCDay() === 5 ? 8 : 4));

test('weighted use: recent days count more; a day the item ran out is left out', () => {
  const steady = weightedUse(days('2026-11-14', 14, () => 4), '2026-11-28', 28);
  assert.equal(Math.round(steady.daily * 100) / 100, 4);
  const late = weightedUse([...days('2026-11-01', 14, () => 2), ...days('2026-11-15', 14, () => 6)], '2026-11-29', 28);
  assert.ok(late.daily > 4);
  const out = weightedUse([...days('2026-11-14', 13, () => 4), { date: '2026-11-27', used: 1, days: 1, counted: 0 }], '2026-11-28', 28);
  assert.equal(Math.round(out.daily * 100) / 100, 4);
});

test('the weekday pattern: Fridays busier; a slow seller\'s chance sales make no pattern', () => {
  const f = weekdayFactors(week, '2026-11-28', 28);
  assert.ok(f[5] > 1.4 && f[1] < 1);
  // One piece every 10 days: no weekday stands out.
  const slow = days('2026-11-01', 28, (d) => (Number(d.slice(8)) % 10 === 0 ? 1 : 0));
  assert.ok(weekdayFactors(slow, '2026-11-29', 28).every((x) => x >= 0.8 && x < 1.2));
  // Two pieces every Friday and nothing else: a real pattern.
  const fridays = days('2026-11-01', 28, (d) => (new Date(`${d}T00:00:00Z`).getUTCDay() === 5 ? 2 : 0));
  assert.ok(weekdayFactors(fridays, '2026-11-29', 28)[5] > 1.5);
});

test('slow use reads per week or one every so many days', () => {
  assert.deepEqual(useRate(2.5, 'litre'), { t: 'cafe.why.use', p: { daily: 2.5, unit: 'litre' } });
  assert.deepEqual(useRate(0.23, 'piece'), { t: 'cafe.why.use_week', p: { weekly: 1.6, unit: 'piece' } });
  assert.deepEqual(useRate(0.128, 'piece'), { t: 'cafe.why.use_every', p: { days: 8, unit: 'piece' } });
});

test('a suggestion: use over cover and delivery days by weekday, safety stock, multiples, with its reasons', () => {
  const item = { unit: 'litre', lead_days: 1, order_multiple: 6, min_order: 0, shelf_life_days: 3 };
  const f = { daily: 4, sd: 1, periods: 14, factors: Array(7).fill(1) };
  const s = stockSuggestion(item, f, { onHand: 2, cover: 3, capped: true, z: 1.28, today: '2026-11-28', eventFactor: () => 1 });
  // 4 a day for 4 days + 1.28 safety − 2 on hand = 15.28: 18 in sixes.
  assert.equal(s.qty, 18);
  assert.deepEqual(s.why.map((w) => w.t), ['cafe.why.use', 'cafe.why.lead', 'cafe.why.safety', 'cafe.why.shelf']);
  // An event doubling demand on the 30th adds its day.
  const event = stockSuggestion(item, f, { onHand: 2, cover: 3, capped: false, z: 0, today: '2026-11-28', eventFactor: (d) => (d === '2026-11-30' ? 2 : 1) });
  assert.deepEqual([event.qty, event.why.some((w) => w.t === 'cafe.why.events')], [18, true]);
  // No history: the usual stock level, or nothing.
  assert.equal(stockSuggestion({ ...item, par_level: 10 }, null, { onHand: 4 }).qty, 6);
  assert.equal(stockSuggestion(item, null, { onHand: 4 }).qty, null);
});
