// The café forecast kept on each item (rulebook 11.4): worked out again
// whenever its counts, checks or purchases change, and nightly at about
// 03:00 for every item; screens read the kept result.

import { useRate, weekdayFactors, weightedUse } from '../../shared/cafe/forecast.js';
import { setting } from '../kernel/settings.js';
import { dhakaDate } from './requisitions.js';
import { countSpan, countTaken, lastCounts } from '../kernel/ledger.js';
import { ARCHIVED } from '../store/archived.js';

// The stock batches that count (of all, or of those given): those of a
// purchase since cancelled or corrected do not (the correcting entry brings
// its own).
export function liveBatches(db, batches = db.all('Cafe_Batches')) {
  const entries = new Map(db.all('Transactions').map((e) => [e.id, e.status]));
  return batches.filter((b) => !b.entry_id || entries.get(b.entry_id) === 'active');
}

const USE_WINDOW = 28;
const DAY_MS = 86400000;
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

// The order an item's use, waste and expiry are taken from its batches:
// the oldest expiry first (rulebook 11.2), none last.
const useKey = (b) => `${b.expiry_date || '9999'} ${b.received_date} ${b.id}`;
export const byUse = (a, b) => (useKey(a) < useKey(b) ? -1 : 1);

// What the closed years' used-up batches held, by item; null while a year
// is still moving.
const spentBefore = (db) => db.carried('Cafe_Batches', 'used_up', (b) => [[b.item_id, b.qty]]);

// The batches what was used is taken from, and how much the counts took
// from them, by item. A closed year's used-up batches are archived and not
// read: what they held comes off what was taken (everything is read while
// a year is still moving).
export function batchesInUse(db) {
  const spent = spentBefore(db);
  const taken = countTaken(db);
  for (const [item, qty] of Object.entries(spent || {})) taken[item] = (taken[item] || 0) - qty;
  return { taken, batches: liveBatches(db, spent ? db.live('Cafe_Batches') : db.all('Cafe_Batches')) };
}

// For the yearly archive (rulebook 23.4), with no year moving: the live
// batches the year's counts used up, taken in the order above while what
// they took covers a batch whole. Only batches in by the item's last count
// of the year, from a purchase that can no longer change; so every count
// and expiry list reads the same once they have left.
export function usedUpBatches(db, cut) {
  const last = lastCounts(db, addDays(cut, 1));
  const spent = spentBefore(db);
  const all = countTaken(db);
  const left = countTaken(db, cut);
  for (const item of Object.keys(left)) left[item] = Math.min(left[item], all[item] || 0) - (spent[item] || 0);
  const entries = new Map(db.all('Transactions').map((e) => [e.id, e]));
  const settled = (b) => !b.entry_id || (entries.get(b.entry_id).date <= cut && !ARCHIVED.Transactions.keep(entries.get(b.entry_id)));
  const out = new Set();
  for (const b of liveBatches(db, db.live('Cafe_Batches')).sort(byUse)) {
    const item = b.item_id;
    if (left[item] !== undefined && last.has(item) && b.received_date <= last.get(item).date && settled(b) && b.qty <= left[item]) {
      out.add(b.id);
      left[item] -= b.qty;
    } else delete left[item];
  }
  return out;
}

// An item's forecast on a day: {daily, sd, periods, factors, source}, or
// null with too little to go on. Café stock: its counts (14 days of them at
// least). Supplies: the checks typed on orders once two are 14 days apart,
// else what was bought over the last 90 days.
function computeForecast(db, item, today) {
  // Only the window's counts are weighed; of older ones, how many there
  // are and their first and last day (kernel/ledger.js).
  const history = db.since('Cafe_Counts', addDays(today, -USE_WINDOW)).filter((c) => c.item_id === item.id).map((c) => ({ date: c.date, used: c.used, days: c.days, counted: c.counted }));
  const w = weightedUse(history, today, USE_WINDOW);
  if (item.kind === 'supply') {
    const span = countSpan(db);
    if ((span.n[item.id] || 0) >= 2 && daysBetween(span.first[item.id], span.last[item.id]) >= 14 && w.covered) return { ...w, factors: Array(7).fill(1), source: 'checks' };
    const bought = liveBatches(db, db.since('Cafe_Batches', addDays(today, -90))).filter((b) => b.item_id === item.id && b.received_date > addDays(today, -90));
    if (!bought.length) return null;
    const since = bought.map((b) => b.received_date).sort()[0];
    const qty = bought.reduce((s, b) => s + b.qty, 0);
    return { daily: qty / Math.max(14, daysBetween(since, today)), sd: 0, periods: 0, factors: Array(7).fill(1), source: 'purchases' };
  }
  if (w.covered < setting(db, 'cafe.min_history_days')) return null;
  return { ...w, factors: weekdayFactors(history, today, USE_WINDOW), source: 'counts' };
}

// The nightly forecast if it is from today or yesterday, else worked out now.
export function forecastOf(db, item, today) {
  const kept = item.forecast;
  if (kept && kept.date >= addDays(today, -1)) return kept.none ? null : kept;
  return computeForecast(db, item, today);
}

// The nightly job (at about 03:00): each active item's forecast, kept.
export function cafeForecast(db) {
  const hour = Number(new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(11, 13));
  const today = dhakaDate(db.now);
  const items = db.all('Cafe_Items').filter((i) => i.status === 'active');
  if (hour < 3 || !items.length || items.every((i) => i.forecast && i.forecast.date === today)) return 0;
  for (const item of items) db.update('Cafe_Items', item, { forecast: { date: today, ...(computeForecast(db, item, today) || { none: true }) } });
  return items.length;
}

// Planned events: on their days demand is scaled by their factor (%).
export function eventFactor(db) {
  const events = db.all('Forecast_Events').filter((e) => e.status === 'active');
  return (date) => events.filter((e) => e.from <= date && e.to >= date).reduce((f, e) => Math.max(f, (e.factor || 100) / 100), 1);
}

// Works out an item's forecast again and keeps it (after a count, a check
// or a purchase).
export function refreshForecast(db, itemId) {
  const item = db.get('Cafe_Items', itemId);
  if (!item) return;
  const today = dhakaDate(db.now);
  db.update('Cafe_Items', item, { forecast: { date: today, ...(computeForecast(db, item, today) || { none: true }) } });
}

// For a screen: use a day, about how many days what is on hand lasts, and
// the last day to order for it to arrive in time; null with no forecast.
export function forecastSummary(db, item, stock) {
  const f = forecastOf(db, item, dhakaDate(db.now));
  if (!f || !f.daily) return null;
  const lasts = Math.max(0, Math.floor(stock / f.daily));
  const orderBy = addDays(dhakaDate(db.now), Math.max(0, lasts - (item.lead_days || 0)));
  return { daily: Math.round(f.daily * 10000) / 10000, rate: useRate(f.daily, item.unit), lasts, order_by: orderBy, busy: f.factors.map((x, wd) => (x >= 1.2 ? wd : null)).filter((x) => x !== null) };
}
