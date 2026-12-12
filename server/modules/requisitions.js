// Requisitions to publishers. A draft suggests, for each title, copies from
// its forecast (enough for the lead and cover days, less stock and copies
// still expected) or, for a title too new to forecast, replacing what sold
// since the last requisition (or the last N days for a first one); each
// line says why. Customers' open special orders are added. A manager edits it, sends it, and later deliveries
// are matched against it title by title. What is left can be closed with a
// reason. Drafts can also be made automatically each week or month.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { nextNumber } from '../store/db.js';
import { page } from '../kernel/paging.js';
import { recentSales, stockTotals } from '../kernel/ledger.js';
import { keyed } from '../../shared/books/stock.js';
import { setting } from '../kernel/settings.js';
import { getProp, setProp } from '../platform.js';
import { forecast, toOrder } from '../../shared/books/forecast.js';

const DAY_MS = 86400000;
const fieldError = (fields) => new AppError('VALIDATION', {}, fields);

export function dhakaDate(now) {
  return new Date(now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
}

function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

// What is still expected on a line.
function remaining(line) {
  return Math.max(0, line.qty - (line.received || 0) - (line.cancelled || 0));
}

function nextKey(lines) {
  return `L${lines.reduce((max, l) => Math.max(max, Number(l.key.slice(1)) || 0), 0) + 1}`;
}

// Builds a draft for one publisher; null when it would be empty and `skipEmpty`.
function buildDraft(db, userId, publisherId, skipEmpty) {
  const today = dhakaDate(db.now);
  const reqs = db.all('Requisitions').filter((r) => r.publisher_id === publisherId);
  const last = reqs.filter((r) => r.status !== 'draft').map((r) => r.sales_to).sort().pop();
  const from = last ? addDays(last, 1) : addDays(today, -setting(db, 'books.req_days'));
  const books = db.all('Books').filter((b) => b.publisher_id === publisherId && b.status === 'active');
  const ids = new Set(books.map((b) => b.id));
  // Sold since the last requisition, the sales its forecast reads, and
  // what is on hand: from the running totals and the recent days.
  const sold = new Map();
  for (const m of db.since('Stock_Movements', from)) {
    if (m.status === 'active' && ids.has(m.book_id) && m.kind === 'sale' && m.date >= from && m.date <= today) sold.set(m.book_id, (sold.get(m.book_id) || 0) - m.qty);
  }
  const sales = new Map([...recentSales(db, today, (id) => ids.has(id))].map(([id, list]) => [id, list.filter((s) => s.date <= today)]));
  const onHand = new Map(keyed(stockTotals(db), 'q'));
  // Copies still expected from requisitions already sent.
  const expected = new Map();
  for (const r of reqs.filter((x) => x.status === 'sent' || x.status === 'part')) {
    for (const l of r.lines) if (l.book_id) expected.set(l.book_id, (expected.get(l.book_id) || 0) + remaining(l));
  }
  const lines = [];
  for (const b of books) {
    const weekly = forecast(sales.get(b.id) || [], today);
    const stock = onHand.get(b.id) || 0;
    const coming = expected.get(b.id) || 0;
    const qty = weekly === null ? sold.get(b.id) || 0 : toOrder(weekly, stock, coming);
    if (!qty) continue;
    const reason = weekly === null ? { t: 'req.reason.sold', p: { count: qty, since: from } }
      : { t: 'req.reason.forecast', p: { weekly: Math.round(weekly * 10) / 10, stock, expected: coming } };
    lines.push({ key: nextKey([{ key: 'L0' }, ...lines]), book_id: b.id, title: b.title, qty, received: 0, cancelled: 0, special_order_ids: [], reason });
  }
  const orders = db.all('Special_Orders').filter((o) => o.status === 'open' && o.publisher_id === publisherId);
  for (const o of orders) {
    let line = lines.find((l) => (o.book_id ? l.book_id === o.book_id : l.title.toLowerCase() === o.title.toLowerCase()));
    if (!line) {
      line = { key: nextKey([{ key: 'L0' }, ...lines]), book_id: o.book_id || '', title: o.title, qty: 0, received: 0, cancelled: 0, special_order_ids: [] };
      lines.push(line);
    }
    line.qty += o.qty;
    line.special_order_ids.push(o.id);
  }
  if (!lines.length && skipEmpty) return null;
  const row = db.insert('Requisitions', {
    number: nextNumber(db.all('Requisitions'), 'RQ'), publisher_id: publisherId, date: today, status: 'draft', lines,
    sales_from: from, sales_to: today, note: '', sent_at: '', sent_by: '', closed_reason: '', closed_by: '', entered_by: userId,
  });
  for (const o of orders) db.update('Special_Orders', o, { status: 'requested', requisition_id: row.id });
  return row;
}

function openDraft(db, publisherId) {
  return db.all('Requisitions').find((r) => r.publisher_id === publisherId && r.status === 'draft') || null;
}

function build(ctx, { publisher_id: publisherId }) {
  const { db } = ctx;
  const publisher = db.get('Suppliers', publisherId);
  if (!publisher || publisher.kind !== 'publisher') throw fieldError({ publisher_id: { code: 'val.not_found', params: {} } });
  const draft = openDraft(db, publisherId);
  if (draft) throw fieldError({ publisher_id: { code: 'val.draft_exists', params: { number: draft.number } } });
  return saved(buildDraft(db, ctx.user.id, publisherId, false).id);
}

function view(r, db) {
  const publisher = db.get('Suppliers', r.publisher_id);
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  return {
    id: r.id, version: r.version, number: r.number, date: r.date, status: r.status, publisher_id: r.publisher_id,
    publisher: publisher ? publisher.name : '', lines: r.lines.map((l) => ({ ...l, remaining: remaining(l) })),
    sales_from: r.sales_from, sales_to: r.sales_to, note: r.note, sent_at: r.sent_at, sent_by: users.get(r.sent_by) || '',
    closed_reason: r.closed_reason, closed_by: users.get(r.closed_by) || '', entered_by: users.get(r.entered_by) || '',
  };
}

// What the list's search looks through (`publisher` is the publisher's name; Search everything uses it too).
export const requisitionText = (r) => `${r.number} ${r.publisher} ${r.status} ${r.date}`;

function list(ctx, query) {
  const { db } = ctx;
  let rows = db.all('Requisitions');
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  const items = rows.map((r) => {
    const v = view(r, db);
    return {
      ...v, lines: undefined, titles: r.lines.filter((l) => l.qty > 0).length,
      copies: r.lines.reduce((s, l) => s + l.qty, 0), received: r.lines.reduce((s, l) => s + (l.received || 0), 0),
      _row: r._row, created_at: r.created_at,
    };
  });
  const result = page(items, query, requisitionText, (r) => `${r.date}|${r.created_at}`);
  return { ...result, items: result.items.map(({ _row, created_at: _created, ...r }) => r) };
}

// The printed requisition (and its PDF and Excel): SL, title, author,
// copies and ISBN, on the letterhead, as a report model.
export function requisitionDoc(db, r) {
  const books = new Map(db.all('Books').map((b) => [b.id, b]));
  const publisher = db.get('Suppliers', r.publisher_id);
  const col = (id, type = 'text') => ({ label: { t: id, p: {} }, type });
  const rows = r.lines.filter((l) => l.qty > 0).map((l, i) => {
    const book = books.get(l.book_id) || {};
    return [{ n: i + 1 }, { s: l.title }, { s: book.author || '' }, { n: l.qty }, { s: book.isbn || '' }];
  });
  return {
    title: { t: 'req.doc_title', p: { number: r.number } },
    sub: [{ t: 'rep.to_party', p: { name: publisher ? publisher.name : '' } }, { t: 'rep.on_day', p: { date: { d: r.date } } }],
    blocks: [
      { kind: 'table', columns: [col('req.col.sl', 'count'), col('books.title'), col('books.author'), col('books.copies', 'count'), col('books.isbn')], rows, total: null },
      { kind: 'sign', labels: [{ t: 'req.sign_by', p: {} }] },
    ],
  };
}

function get(ctx, { id }) {
  const r = ctx.db.get('Requisitions', id);
  if (!r) throw new AppError('NOT_FOUND');
  const publisher = ctx.db.get('Suppliers', r.publisher_id);
  return { ...view(r, ctx.db), doc: requisitionDoc(ctx.db, r), publisher_email: publisher ? publisher.email || '' : '', file_ids: r.file_ids || [] };
}

function saveDraft(ctx, input) {
  const { db } = ctx;
  const r = db.get('Requisitions', input.id);
  if (!r) throw new AppError('NOT_FOUND');
  if (r.status !== 'draft') throw new AppError('CONFLICT', { by: '' });
  const fields = {};
  const lines = [];
  input.lines.forEach((l, i) => {
    const old = l.key ? r.lines.find((x) => x.key === l.key) : null;
    const book = l.book_id ? db.get('Books', l.book_id) : null;
    if (l.book_id && !book) fields[`lines.${i}.book_id`] = { code: 'val.not_found', params: {} };
    if (!book && !l.title && !old) fields[`lines.${i}.title`] = { code: 'val.required', params: {} };
    lines.push({
      key: old ? old.key : nextKey([{ key: 'L0' }, ...r.lines, ...lines]),
      book_id: book ? book.id : old ? old.book_id : '',
      title: book ? book.title : l.title || (old ? old.title : ''),
      qty: l.qty, received: 0, cancelled: 0,
      special_order_ids: old ? old.special_order_ids : [],
      // Why it was suggested (kept when the copies are changed).
      ...(old && old.reason ? { reason: old.reason } : {}),
    });
  });
  if (Object.keys(fields).length) throw fieldError(fields);
  // Special orders on a line taken out go back to waiting for the next requisition.
  const kept = new Set(lines.flatMap((l) => l.special_order_ids));
  for (const old of r.lines) {
    for (const id of old.special_order_ids) {
      const o = kept.has(id) ? null : db.get('Special_Orders', id);
      if (o && o.status === 'requested') db.update('Special_Orders', o, { status: 'open', requisition_id: '' });
    }
  }
  const row = db.update('Requisitions', r, { lines, note: input.note || '' }, input.version);
  return saved(row.id);
}

// Our own order list, uploaded (rulebook 14.4): a requisition already
// sent, a line for each title (one not in the catalogue by its name),
// matched title by title when the books come.
export function sentRequisition(ctx, { publisher_id: publisherId, date, lines, note }) {
  const { db } = ctx;
  const publisher = db.get('Suppliers', publisherId);
  if (!publisher || publisher.kind !== 'publisher') throw fieldError({ publisher_id: { code: 'val.not_found', params: {} } });
  const kept = [];
  for (const l of lines.filter((x) => x.qty > 0)) {
    const book = l.book_id ? db.get('Books', l.book_id) : null;
    kept.push({ key: nextKey([{ key: 'L0' }, ...kept]), book_id: book ? book.id : '', title: book ? book.title : l.title, qty: l.qty, received: 0, cancelled: 0, special_order_ids: [] });
  }
  if (!kept.length) throw fieldError({ lines: { code: 'val.no_lines', params: {} } });
  return db.insert('Requisitions', {
    number: nextNumber(db.all('Requisitions'), 'RQ'), publisher_id: publisherId, date, status: 'sent', lines: kept, sales_from: '', sales_to: '',
    note: note || '', sent_at: db.nowIso, sent_by: ctx.user.id, closed_reason: '', closed_by: '', entered_by: ctx.user.id,
  });
}

function send(ctx, { id }) {
  const { db } = ctx;
  const r = db.get('Requisitions', id);
  if (!r) throw new AppError('NOT_FOUND');
  if (r.status !== 'draft') throw new AppError('CONFLICT', { by: '' });
  const lines = r.lines.filter((l) => l.qty > 0);
  if (!lines.length) throw fieldError({ lines: { code: 'val.no_lines', params: {} } });
  db.update('Requisitions', r, { lines, status: 'sent', sent_at: db.nowIso, sent_by: ctx.user.id });
  return saved(r.id);
}

function close(ctx, { id, reason }) {
  const { db } = ctx;
  const r = db.get('Requisitions', id);
  if (!r) throw new AppError('NOT_FOUND');
  if (r.status !== 'sent' && r.status !== 'part') throw new AppError('CONFLICT', { by: '' });
  db.setReason(reason);
  const lines = r.lines.map((l) => ({ ...l, cancelled: (l.cancelled || 0) + remaining(l) }));
  db.update('Requisitions', r, { lines, status: 'closed', closed_reason: reason, closed_by: ctx.user.id });
  // Special orders that won't come with it wait for the next requisition.
  for (const o of db.all('Special_Orders')) {
    if (o.requisition_id === r.id && o.status === 'requested') db.update('Special_Orders', o, { status: 'open', requisition_id: '' });
  }
  return saved(r.id);
}

// ---- Automatic drafts (run by the hourly job): weekly, every two weeks or monthly

function periodKey(date, every) {
  if (every === 'monthly') return date.slice(0, 7);
  // The week starts on Saturday, as the shop's week does.
  const d = new Date(`${date}T00:00:00Z`);
  const saturday = new Date(d.getTime() - ((d.getUTCDay() + 1) % 7) * DAY_MS);
  // Every two weeks: weeks counted from a Saturday, in pairs.
  if (every === 'fortnightly') return String(Math.floor((saturday.getTime() - Date.UTC(2000, 0, 1)) / (14 * DAY_MS)));
  return saturday.toISOString().slice(0, 10);
}

export function autoRequisitions(db) {
  const every = setting(db, 'books.req_auto');
  if (every === 'off') return 0;
  const key = `${every}:${periodKey(dhakaDate(db.now), every)}`;
  if (getProp('JOB_req_auto') === key) return 0;
  let made = 0;
  for (const p of db.all('Suppliers')) {
    if (p.kind !== 'publisher' || p.status !== 'active' || openDraft(db, p.id)) continue;
    if (buildDraft(db, 'SYSTEM', p.id, true)) made++;
  }
  setProp('JOB_req_auto', key);
  return made;
}

export const REQUISITION_HANDLERS = {
  'books.reqs': list,
  'books.req.get': get,
  'books.req.build': build,
  'books.req.save': saveDraft,
  'books.req.send': send,
  'books.req.close': close,
};
