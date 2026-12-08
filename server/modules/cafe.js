// Café items, the checklist of common items, the daily closing count (with
// waste and expiry), and what is about to expire.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { STARTER_ITEMS } from '../../shared/cafe/starter.js';
import { usedBetween } from '../../shared/cafe/forecast.js';
import { matchItem, sameName } from '../../shared/cafe/match.js';
import { setting } from '../kernel/settings.js';
import { dhakaDate } from './requisitions.js';
import { assertMonthOpen } from '../kernel/locks.js';
import { batchesInUse, byUse, forecastSummary, liveBatches, refreshForecast } from './cafe-forecast.js';
import { lastCounts } from '../kernel/ledger.js';

const DAY_MS = 86400000;
const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
const round = (n) => Math.round(n * 100) / 100;

function pick(item) {
  return {
    id: item.id, version: item.version, name: item.name, name_bn: item.name_bn, aliases: item.aliases, kind: item.kind, unit: item.unit,
    vendor_id: item.vendor_id, shelf_life_days: item.shelf_life_days || 0, cover_days: item.cover_days || 14, lead_days: item.lead_days || 0,
    min_order: item.min_order || 0, order_multiple: item.order_multiple || 1, unit_cost: item.unit_cost || 0, status: item.status,
    category: item.category || '', par_level: item.par_level || 0, sell_price: item.sell_price || 0, loyverse_name: item.loyverse_name || '',
    daily: !item.not_daily, notes: item.notes || '', sort: item.sort || 0, buy_unit: item.buy_unit || '', pieces_per: item.pieces_per || 0,
  };
}

// Items in their set order, then by name.
export const byPlace = (a, b) => (a.sort || 0) - (b.sort || 0) || a.name.localeCompare(b.name);

function items(ctx) {
  const { db } = ctx;
  return { items: db.all('Cafe_Items').map((i) => ({ ...pick(i), forecast: i.status === 'active' ? forecastSummary(db, i, onHand(db, i.id)) : null })).sort(byPlace), starter: STARTER_ITEMS };
}

function saveItem(ctx, input) {
  const { db } = ctx;
  if (db.all('Cafe_Items').some((i) => i.id !== input.id && i.name.toLowerCase() === input.name.toLowerCase())) throw fieldError({ name: { code: 'val.taken', params: {} } });
  if (input.vendor_id) {
    const v = db.get('Suppliers', input.vendor_id);
    if (!v || v.kind !== 'vendor') throw fieldError({ vendor_id: { code: 'val.not_found', params: {} } });
  }
  const fields = {
    name: input.name, name_bn: input.name_bn || '', aliases: input.aliases || '', kind: input.kind, unit: input.unit,
    vendor_id: input.vendor_id || '', shelf_life_days: input.shelf_life_days || 0, cover_days: input.cover_days || 14,
    lead_days: input.lead_days || 0, min_order: input.min_order || 0, order_multiple: input.order_multiple || 1, status: input.status,
    category: input.category || '', par_level: input.par_level || 0, sell_price: input.sell_price || 0, loyverse_name: input.loyverse_name || '',
    not_daily: input.daily === false, notes: input.notes || '', sort: input.sort || 0,
    buy_unit: input.pieces_per > 1 ? input.buy_unit || '' : '', pieces_per: input.pieces_per > 1 ? input.pieces_per : 0,
  };
  if (fields.pieces_per && !fields.buy_unit) throw fieldError({ buy_unit: { code: 'val.required', params: {} } });
  let row;
  if (!input.id) {
    row = db.insert('Cafe_Items', { ...fields, unit_cost: 0 });
  } else {
    const current = db.get('Cafe_Items', input.id);
    if (!current) throw new AppError('NOT_FOUND');
    if (!input.version) throw fieldError({ version: { code: 'val.required', params: {} } });
    row = db.update('Cafe_Items', current, fields, input.version);
  }
  return saved(row.id);
}

// Another name an item is known by, learnt from a correction; a name it
// already has is left.
export function learnItemName(db, item, name) {
  if (!String(name || '').trim() || matchItem([item], name)) return;
  db.update('Cafe_Items', item, { aliases: [item.aliases, String(name).trim().replace(/,/g, ' ')].filter(Boolean).join(', ') });
}

// "Bought, but not in the item list" (rulebook M74): names typed on
// purchase lines that are no café item, with how often and when last.
const BILLS = ['vendor_purchase_paid', 'vendor_purchase_credit'];
// Bills of an archived year stay as they were.
const unlistedLines = (db) => db.all('Transactions').filter((e) => e._row >= 2 && e.status === 'active' && BILLS.includes(e.kind) && e.details && e.details.items)
  .flatMap((e) => e.details.items.filter((l) => !l.item_id && l.name).map((l) => ({ e, l })));

function unlisted(ctx) {
  const groups = [];
  for (const { e, l } of unlistedLines(ctx.db)) {
    let g = groups.find((x) => sameName(x.name, l.name));
    if (!g) groups.push(g = { name: l.name, unit: l.unit, bills: 0, last: '', qty: 0 });
    g.bills++;
    g.qty = round(g.qty + l.qty);
    if (e.date > g.last) g.last = e.date;
  }
  return { items: groups.sort((a, b) => (a.last < b.last ? 1 : -1)) };
}

// A bought name linked to an item (made new for it, or one already there):
// past bills' lines with that name name the item, and the name is learnt.
// Their copies aren't added to stock now (the counts since then hold them).
function linkUnlisted(ctx, { name, item_id: itemId }) {
  const { db } = ctx;
  const item = db.get('Cafe_Items', itemId);
  if (!item) throw fieldError({ item_id: { code: 'val.not_found', params: {} } });
  let linked = 0;
  db.setReason(`Linked to ${item.name}`);
  for (const e of new Set(unlistedLines(db).filter(({ l }) => sameName(l.name, name)).map(({ e }) => e))) {
    const items = e.details.items.map((l) => (!l.item_id && sameName(l.name, name) ? { ...l, item_id: item.id } : l));
    linked += items.filter((l, i) => l.item_id && !e.details.items[i].item_id).length;
    db.update('Transactions', e, { details: { ...e.details, items } });
  }
  learnItemName(db, item, name);
  return saved(item.id, { linked });
}

// Adds the chosen common items; ones already there (by name) are skipped.
function addStarter(ctx, { keys }) {
  const { db } = ctx;
  const have = new Set(db.all('Cafe_Items').map((i) => i.name.toLowerCase()));
  let added = 0;
  for (const { key } of keys) {
    const s = STARTER_ITEMS.find((x) => x.key === key);
    if (!s || have.has(s.name.toLowerCase())) continue;
    db.insert('Cafe_Items', {
      name: s.name, name_bn: s.name_bn, aliases: '', kind: s.kind, unit: s.unit, vendor_id: '', shelf_life_days: s.shelf,
      cover_days: s.cover, lead_days: 1, min_order: 0, order_multiple: 1, unit_cost: 0, status: 'active',
    });
    have.add(s.name.toLowerCase());
    added++;
  }
  return saved(null, { added });
}

// ---- Counts ----------------------------------------------------------------------

// A closed year's used-up batches all came in by the item's last count of
// that year, so they are read only for a day inside a closed year.
function receivedBetween(db, itemId, after, upTo) {
  return liveBatches(db, db.since('Cafe_Batches', upTo)).filter((b) => b.item_id === itemId && (!after || b.received_date > after) && b.received_date <= upTo)
    .reduce((s, b) => s + b.qty, 0);
}

// Works out `used` for every count of an item from the one before it, so a
// count entered or corrected for an earlier day flows into the later ones.
// Before an item's first count it had nothing on hand except what came in;
// that use counts for expiry, but not for daily averages (its days are unknown).
// Café items bought on a vendor purchase come in as batches, with their
// expiry (else the item's shelf life from the day bought); each item's cost
// becomes its latest rate. lines: [{item_id, qty, rate, expiry}].
export function addBatches(db, lines, date, entryId, orderId = '') {
  for (const l of lines.filter((x) => x.item_id)) {
    const item = db.get('Cafe_Items', l.item_id);
    const expiry = l.expiry || (item.shelf_life_days ? new Date(Date.parse(`${date}T00:00:00Z`) + item.shelf_life_days * 86400000).toISOString().slice(0, 10) : '');
    // Bought whole (a cake at Tk 1,200): in stock as its pieces, each costing its share.
    const per = item.pieces_per > 1 && l.unit !== item.unit ? item.pieces_per : 1;
    const cost = Math.round((l.rate / per) * 100) / 100;
    db.insert('Cafe_Batches', { item_id: item.id, received_date: date, expiry_date: expiry, qty: l.qty * per, unit_cost: cost, order_id: orderId, entry_id: entryId });
    if (l.rate) db.update('Cafe_Items', item, { unit_cost: cost });
    recount(db, item.id);
  }
}

// After a purchase is cancelled: its items' counts follow.
export const recountItems = (db, lines) => new Set(lines.filter((l) => l.item_id).map((l) => l.item_id)).forEach((id) => recount(db, id));

function recount(db, itemId) {
  // The counts still live (a closed year's can't change); the first one
  // follows the latest count before it, wherever that is kept.
  const rows = db.live('Cafe_Counts').filter((c) => c.item_id === itemId).sort((a, b) => (a.date < b.date ? -1 : 1));
  const before = rows.length ? lastCounts(db, rows[0].date).get(itemId) : null;
  rows.forEach((c, i) => {
    const prev = rows[i - 1] || before;
    const received = round(receivedBetween(db, itemId, prev ? prev.date : '', c.date));
    const used = round(usedBetween(prev ? prev.counted : 0, received, c.wasted, c.expired, c.counted));
    const span = prev ? days(prev.date, c.date) : 0;
    if (c._row >= 2 && (c.received !== received || c.used !== used || c.days !== span)) db.update('Cafe_Counts', c, { received, used, days: span });
  });
  // New counts, checks or purchases: the forecast follows at once.
  refreshForecast(db, itemId);
}

// What is on hand now: the latest count, plus what came in after it.
export function onHand(db, itemId) {
  const last = lastCounts(db).get(itemId);
  return round((last ? last.counted : 0) + receivedBetween(db, itemId, last ? last.date : '', '9999-12-31'));
}

// Upserts one count (or supply check) and recomputes the item's history.
export function putCount(db, userId, date, line) {
  const existing = db.since('Cafe_Counts', date).find((c) => c.item_id === line.item_id && c.date === date);
  const fields = {
    counted: line.counted, wasted: line.wasted || 0, waste_reason: line.waste_reason || '', expired: line.expired || 0, counted_by: userId,
  };
  if (existing) db.update('Cafe_Counts', existing, fields);
  else db.insert('Cafe_Counts', { date, item_id: line.item_id, ...fields, received: 0, used: 0, days: 0 });
  recount(db, line.item_id);
}

function countSheet(ctx, { date }) {
  const { db } = ctx;
  const counts = db.since('Cafe_Counts', date);
  const earlier = lastCounts(db, date);
  // Stock items counted at the daily closing, in their set order.
  const lines = db.all('Cafe_Items').filter((i) => i.status === 'active' && i.kind === 'stock' && !i.not_daily).sort(byPlace).map((item) => {
    const prev = earlier.get(item.id);
    const today = counts.find((c) => c.item_id === item.id && c.date === date);
    const received = round(receivedBetween(db, item.id, prev ? prev.date : '', date));
    // Counts are blind (rulebook 11): what should be there, and the
    // forecast that would show it, only once this day's count is in.
    const blind = !today;
    return {
      item_id: item.id, name: item.name, name_bn: item.name_bn, unit: item.unit, blind,
      before: prev && !blind ? prev.counted : null, before_date: prev && !blind ? prev.date : '', received: blind ? null : received,
      expected: prev && !blind ? round(prev.counted + received) : null,
      counted: today ? today.counted : null, wasted: today ? today.wasted : 0, waste_reason: today ? today.waste_reason : '',
      expired: today ? today.expired : 0, used: today ? today.used : null,
      forecast: blind ? null : forecastSummary(db, item, onHand(db, item.id)),
    };
  });
  return { date, lines, saved: lines.some((l) => l.counted !== null) };
}

function saveCount(ctx, { date, lines }) {
  const { db } = ctx;
  assertMonthOpen(db, date, 'date');
  const fields = {};
  if (!lines.length) fields.lines = { code: 'val.no_count', params: {} };
  lines.forEach((l, i) => {
    const item = db.get('Cafe_Items', l.item_id);
    if (!item) fields[`lines.${i}.item_id`] = { code: 'val.not_found', params: {} };
    if ((l.wasted || 0) > 0 && !l.waste_reason) fields[`lines.${i}.waste_reason`] = { code: 'val.waste_reason', params: {} };
  });
  if (Object.keys(fields).length) throw fieldError(fields);
  for (const l of lines) putCount(db, ctx.user.id, date, l);
  return saved(null, { counted: lines.length });
}

// ---- Expiry -------------------------------------------------------------------------
// Each item's use, waste and expiry are taken from its batches oldest first;
// what is left in a batch that expires soon (or has) is listed.

function expiry(ctx) {
  const { db } = ctx;
  const today = dhakaDate(db.now);
  const warn = setting(db, 'cafe.expiry_warn_days');
  const out = [];
  const inUse = batchesInUse(db);
  for (const item of db.all('Cafe_Items').filter((i) => i.status === 'active')) {
    let taken = inUse.taken[item.id] || 0;
    const batches = inUse.batches.filter((b) => b.item_id === item.id).sort(byUse);
    for (const b of batches) {
      const fromThis = Math.min(b.qty, taken);
      taken -= fromThis;
      const left = round(b.qty - fromThis);
      if (left <= 0 || !b.expiry_date) continue;
      const inDays = days(today, b.expiry_date);
      if (inDays <= warn) out.push({ item_id: item.id, name: item.name, name_bn: item.name_bn, unit: item.unit, expiry_date: b.expiry_date, left, in_days: inDays });
    }
  }
  return { items: out.sort((a, b) => (a.expiry_date < b.expiry_date ? -1 : 1)), warn_days: warn };
}

// Café › Expiry & waste: what expires in the next days, and a month's
// waste by item (wasted and thrown away expired), each at the item's
// latest cost; the most costly first. month: this month when not given.
function waste(ctx, { month }) {
  const { db } = ctx;
  const shown = month || dhakaDate(db.now).slice(0, 7);
  const by = new Map();
  for (const c of db.since('Cafe_Counts', `${shown}-01`).filter((x) => x.date.slice(0, 7) === shown && (x.wasted || x.expired))) {
    const row = by.get(c.item_id) || { wasted: 0, expired: 0, reasons: new Set() };
    row.wasted += c.wasted || 0;
    row.expired += c.expired || 0;
    if (c.waste_reason) row.reasons.add(c.waste_reason);
    by.set(c.item_id, row);
  }
  const items = [...by].map(([id, w]) => {
    const item = db.get('Cafe_Items', id) || { name: id, name_bn: '', unit: '', unit_cost: 0 };
    const qty = round(w.wasted + w.expired);
    return {
      item_id: id, name: item.name, name_bn: item.name_bn, unit: item.unit, wasted: round(w.wasted), expired: round(w.expired),
      qty, cost: Math.round(qty * (item.unit_cost || 0)), reasons: [...w.reasons].join(', '),
    };
  }).sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name));
  return { month: shown, expiring: expiry(ctx), items, total: items.reduce((s, x) => s + x.cost, 0) };
}

export const CAFE_HANDLERS = {
  'cafe.unlisted': unlisted,
  'cafe.unlisted.link': linkUnlisted,
  'cafe.items': items,
  'cafe.item.save': saveItem,
  'cafe.starter.add': addStarter,
  'cafe.count.get': countSheet,
  'cafe.count.save': saveCount,
  'cafe.expiry': expiry,
  'cafe.waste': waste,
};
