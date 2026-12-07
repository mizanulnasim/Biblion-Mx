// Books: the catalogue, the stock ledger, deliveries from publishers, stock
// changes with a reason, and typed book sales.
//
// Selling price: a title's own price, or its printed price less the
// publisher's shop discount to customers.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { newId } from '../store/db.js';
import { page, recentPage } from '../kernel/paging.js';
import { assertDayOpen, checkAccounts, record } from './money.js';
import { bookCosts, supplierCostRule } from './suppliers.js';
import { ordersArrived } from './special-orders.js';
import { setting } from '../kernel/settings.js';
import { recentSales, saleDays, stockTotals } from '../kernel/ledger.js';
import { keyed } from '../../shared/books/stock.js';
import { alreadyDecided } from '../kernel/decided.js';
import { challanPrices } from '../../shared/books/price.js';
import { LEAD_DAYS, forecast, sellRate } from '../../shared/books/forecast.js';
import { effectivePermissions, roleById } from '../../shared/schema/permissions.js';

// Money, in whole Taka (owner's choice).
const round = (n) => Math.round(n);
const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
// found: a count correction (more); fewer: a count correction (fewer).
const SIGN = { damaged: -1, lost: -1, found: 1, fewer: -1, returned: -1 };

// A title's own price, else the printed price less its publisher's discount
// to customers, else the shop's standard discount.
function sellingPrice(book, publisher, shopDiscount) {
  if (book.sell_price) return book.sell_price;
  const discount = publisher && publisher.sell_discount ? publisher.sell_discount : shopDiscount;
  return Math.round(book.printed_price * (1 - discount / 100));
}

// The last day each title sold.
const lastSold = (db) => new Map(Object.entries(saleDays(db).last));

const onHandMap = (db) => new Map(keyed(stockTotals(db), 'q'));

// ---- Stock by printed price (rulebook D31) ----------------------------------
// Each movement keeps its copies' printed price (older movements: the
// title's). A title's printed price follows its latest delivery; copies
// going out are taken from an older price still in stock first, unless the
// person chooses the price.

const priceOf = (m, book) => m.printed_price || (book ? book.printed_price : 0);

// Map book_id → Map printed price → copies, up to a day if given.
export function stockByPrice(db, to = '') {
  const books = new Map(db.all('Books').map((b) => [b.id, b]));
  const out = new Map();
  for (const [key, qty] of keyed(stockTotals(db, to || undefined), 'p')) {
    const [bookId, kept] = key.split('|');
    const per = out.get(bookId) || new Map();
    const price = priceOf({ printed_price: Number(kept) }, books.get(bookId));
    per.set(price, (per.get(price) || 0) + qty);
    out.set(bookId, per);
  }
  return out;
}

// The prices a title has copies at, lowest first.
const pricesInStock = (byPrice, bookId) => [...(byPrice.get(bookId) || [])].filter(([, qty]) => qty !== 0).map(([price, qty]) => ({ price, qty })).sort((a, b) => a.price - b.price);

// The price copies go out at when none is chosen.
function outPrice(byPrice, book, chosen) {
  if (chosen) return chosen;
  const older = pricesInStock(byPrice, book.id).find((x) => x.qty > 0 && x.price !== book.printed_price);
  return older ? older.price : book.printed_price;
}

function publishers(db) {
  return new Map(db.all('Suppliers').filter((s) => s.kind === 'publisher').map((s) => [s.id, s]));
}

// ctx: the shop's discount and low-stock level, and whether costs show.
function bookView(b, pubs, onHand, costs, ctx) {
  const publisher = pubs.get(b.publisher_id);
  const low = b.low_stock ?? ctx.low;
  return {
    id: b.id, version: b.version, title: b.title, author: b.author, isbn: b.isbn, aliases: b.aliases,
    publisher_id: b.publisher_id, publisher: publisher ? publisher.name : '',
    printed_price: b.printed_price, sell_price: b.sell_price, price: sellingPrice(b, publisher, ctx.discount),
    on_hand: onHand.get(b.id) || 0, cost: ctx.showCost ? costs.get(b.id) : null, status: b.status,
    low_stock: b.low_stock ?? null, low: (onHand.get(b.id) || 0) <= low, loyverse_name: b.loyverse_name || '', loyverse_sku: b.loyverse_sku || '',
    loyverse_price: b.loyverse_price || null, notes: b.notes || '', web: b.web || [],
    // Copies by printed price, when there is more than the title's own.
    prices: ctx.byPrice ? pricesInStock(ctx.byPrice, b.id) : [],
    forecast: ctx.sales ? bookForecast(ctx.sales.get(b.id) || [], onHand.get(b.id) || 0, ctx.today) : null,
  };
}

// Every title's sales ({date, qty}), for its forecast.
function salesByBook(db) {
  return recentSales(db, new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10));
}

// A title's forecast now: copies a week, how many days its stock lasts and
// the day to order by (so copies arrive in time); null until it has sold
// for 4 weeks.
function bookForecast(sales, stock, today) {
  const weekly = forecast(sales, today);
  // None sold lately, or more returned than sold: no speed to show.
  if (!(weekly > 0)) return null;
  const lasts = Math.max(0, Math.floor(stock / (weekly / 7)));
  const by = new Date(Date.parse(`${today}T00:00:00Z`) + Math.max(0, lasts - LEAD_DAYS) * 86400000).toISOString().slice(0, 10);
  return { weekly: Math.round(weekly * 100) / 100, rate: sellRate(weekly), lasts, order_by: by };
}

// Titles whose forecast says to order by today, soonest out first.
export function titlesToOrder(db, today) {
  const sales = salesByBook(db);
  const stock = onHandMap(db);
  const pubs = publishers(db);
  return db.all('Books').filter((b) => b.status === 'active').map((b) => {
    const f = bookForecast(sales.get(b.id) || [], stock.get(b.id) || 0, today);
    return f && f.order_by <= today ? { id: b.id, title: b.title, publisher: (pubs.get(b.publisher_id) || {}).name || '', on_hand: stock.get(b.id) || 0, ...f } : null;
  }).filter(Boolean).sort((a, b) => a.lasts - b.lasts);
}

const shopFigures = (db, showCost) => ({ discount: setting(db, 'books.sell_discount'), low: setting(db, 'books.low_stock'), showCost });

// ---- Catalogue ---------------------------------------------------------

function boot(ctx) {
  const { db } = ctx;
  const pubs = publishers(db);
  const onHand = onHandMap(db);
  const costs = bookCosts(db);
  // Worked out once for every title.
  const shop = { ...shopFigures(db, false), byPrice: stockByPrice(db), sales: salesByBook(db), today: new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10) };
  return {
    books: db.all('Books').filter((b) => b.status === 'active').map((b) => bookView(b, pubs, onHand, costs, shop)),
    publishers: [...pubs.values()].filter((p) => p.status === 'active')
      .map((p) => ({ id: p.id, name: p.name, commission: p.commission || 0, sell_discount: p.sell_discount || 0 }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// What the list's search looks through (Search everything uses it too):
// `publisher` is the publisher's name.
export const bookText = (b) => `${b.title} ${b.author} ${b.isbn} ${b.aliases} ${b.publisher}`;

function list(ctx, query) {
  const { db } = ctx;
  const pubs = publishers(db);
  const onHand = onHandMap(db);
  const costs = bookCosts(db);
  let rows = db.all('Books');
  if (query.publisher_id) rows = rows.filter((b) => b.publisher_id === query.publisher_id);
  if (query.stock === 'in') rows = rows.filter((b) => (onHand.get(b.id) || 0) > 0);
  if (query.stock === 'out') rows = rows.filter((b) => (onHand.get(b.id) || 0) <= 0);
  if (query.stock === 'waiting') {
    const waiting = new Set(movesWaiting(ctx).map((m) => m.book_id));
    rows = rows.filter((b) => waiting.has(b.id));
  }
  const shop = { ...shopFigures(db, ctx.can('acc.view_all')), byPrice: stockByPrice(db), sales: salesByBook(db), today: new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10) };
  // Low: at the title's own level or the shop's, or fewer; slow: in stock
  // and unsold for the set days (never sold: since it came in).
  if (query.stock === 'low') rows = rows.filter((b) => b.status === 'active' && (onHand.get(b.id) || 0) <= (b.low_stock ?? shop.low));
  if (query.stock === 'slow') {
    const sold = lastSold(db);
    const since = new Date(db.now.getTime() + 6 * 3600000 - setting(db, 'books.slow_days') * 86400000).toISOString().slice(0, 10);
    rows = rows.filter((b) => b.status === 'active' && (onHand.get(b.id) || 0) > 0 && (sold.get(b.id) || b.created_at.slice(0, 10)) < since);
  }
  const items = rows.map((b) => ({ ...bookView(b, pubs, onHand, costs, shop), _row: b._row, created_at: b.created_at }));
  // The catalogue reads A to Z.
  const result = page(items, query, bookText, (b) => b.title.toLowerCase(), true);
  return { ...result, items: result.items.map(({ _row, created_at: _created, ...b }) => b) };
}

function saveBook(ctx, input) {
  const { db } = ctx;
  const publisher = db.get('Suppliers', input.publisher_id);
  if (!publisher || publisher.kind !== 'publisher') throw fieldError({ publisher_id: { code: 'val.not_found', params: {} } });
  const fields = {
    title: input.title, author: input.author || '', isbn: (input.isbn || '').replace(/[\s-]/g, ''), publisher_id: input.publisher_id,
    printed_price: input.printed_price, sell_price: input.sell_price || 0, aliases: input.aliases || '', status: input.status,
    low_stock: input.low_stock ?? null, loyverse_name: input.loyverse_name || '', loyverse_sku: input.loyverse_sku || '', loyverse_price: input.loyverse_price || 0, notes: input.notes || '',
  };
  const clash = db.all('Books').find((b) => b.id !== input.id && fields.isbn && b.isbn === fields.isbn);
  if (clash) throw fieldError({ isbn: { code: 'val.isbn_taken', params: { title: clash.title } } });
  let row;
  if (!input.id) {
    row = db.insert('Books', fields);
  } else {
    const current = db.get('Books', input.id);
    if (!current) throw new AppError('NOT_FOUND');
    if (!input.version) throw fieldError({ version: { code: 'val.required', params: {} } });
    // A field edited by hand is no longer "from the web".
    const web = (current.web || []).filter((f) => fields[f] === current[f]);
    row = db.update('Books', current, { ...fields, web }, input.version);
  }
  return saved(row.id);
}

// Another name a title is known by, learnt when someone matches a typed or
// read name to it (rulebook M57); a name it already has is left.
function learnAlias(db, book, name) {
  const norm = (x) => String(x || '').trim().toLowerCase();
  const known = [book.title, ...String(book.aliases || '').split(',')].map(norm);
  if (!norm(name) || known.includes(norm(name))) return;
  db.update('Books', book, { aliases: [book.aliases, String(name).trim().replace(/,/g, ' ')].filter(Boolean).join(', ') });
}

// ---- Stock ---------------------------------------------------------------

// fields.printed_price: the copies' printed price (the title's if not given).
function move(ctx, fields) {
  return ctx.db.insert('Stock_Movements', {
    unit_cost: 0, sale_amount: 0, reason: '', status: 'active', cancel_reason: '', cancelled_by: '', cancelled_at: '', entered_by: ctx.user.id,
    printed_price: (ctx.db.get('Books', fields.book_id) || {}).printed_price || 0, ...fields,
  });
}

// Stock changes and typed sales follow the same ladder as deliveries, each
// by its own switch: a waiting one doesn't count until it is approved.
const MOVE_SWITCH = { sale: 'approve.book_sale' };
const MOVE_PERM = { sale: 'books.sell' };
const moveStatus = (ctx, kind) => (deciderLevel(ctx.db, ctx.level, MOVE_SWITCH[kind] || 'approve.book_stock') ? 'waiting' : 'active');

// A stock-take's corrections are stock changes like any other.
export const countStatus = (ctx) => moveStatus(ctx, 'count');

function moveDecider(db, m) {
  const user = db.get('Users', m.entered_by);
  return user ? deciderLevel(db, roleById(user.role_id).level, MOVE_SWITCH[m.kind] || 'approve.book_stock') || 2 : 2;
}

const canDecideMove = (ctx, m) => m.status === 'waiting' && m.entered_by !== ctx.user.id && ctx.can(MOVE_PERM[m.kind] || 'books.adjust') && ctx.level >= moveDecider(ctx.db, m);

// Stock changes and sales waiting for this person's decision.
export function movesWaiting(ctx) {
  return ctx.level < 2 ? [] : ctx.db.live('Stock_Movements').filter((m) => canDecideMove(ctx, m));
}

// A stock change, or a day's typed sales, approved.
function approveMove(ctx, { id }) {
  const { db } = ctx;
  const m = db.get('Stock_Movements', id);
  if (!m) throw new AppError('NOT_FOUND');
  if (m.status !== 'waiting') throw alreadyDecided(ctx, m, 'approved_by', 'approved_at');
  if (m.entered_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!canDecideMove(ctx, m)) throw new AppError('FORBIDDEN');
  assertDayOpen(ctx, m.date, 'id');
  // A day's typed sales are decided together.
  const rows = m.kind === 'sale' ? db.all('Stock_Movements').filter((x) => x.ref_id === m.ref_id && x.status === 'waiting') : [m];
  for (const x of rows) db.update('Stock_Movements', x, { status: 'active', approved_by: ctx.user.id, approved_at: db.nowIso });
  return saved(m.id, { count: rows.length });
}

function adjust(ctx, input) {
  const { db } = ctx;
  assertDayOpen(ctx, input.date, 'date');
  const book = db.get('Books', input.book_id);
  if (!book) throw fieldError({ book_id: { code: 'val.not_found', params: {} } });
  db.setReason(input.reason);
  // Copies found are at the title's price unless chosen; copies out, as sales.
  const printed = SIGN[input.kind] > 0 ? input.printed_price || book.printed_price : outPrice(stockByPrice(db), book, input.printed_price);
  const row = move(ctx, {
    date: input.date, book_id: book.id, kind: input.kind, qty: SIGN[input.kind] * input.qty, printed_price: printed,
    unit_cost: input.kind === 'returned' ? bookCosts(db).get(book.id) : 0, ref_type: 'adjust', ref_id: '', reason: input.reason, status: moveStatus(ctx, input.kind),
  });
  return saved(row.id, { status: row.status });
}

function moves(ctx, { book_id: bookId }) {
  const { db } = ctx;
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const items = db.all('Stock_Movements').filter((m) => m.book_id === bookId)
    .sort((a, b) => (a.date === b.date ? b._row - a._row : a.date < b.date ? 1 : -1))
    .map((m) => ({
      id: m.id, date: m.date, kind: m.kind, qty: m.qty, sale_amount: m.sale_amount, reason: m.reason, ref_id: m.ref_id, printed_price: m.printed_price || 0,
      status: m.status, cancel_reason: m.cancel_reason, entered_by: users.get(m.entered_by) || '',
      can_cancel: (m.status === 'active' || m.status === 'waiting') && (ctx.can('acc.approve') || m.entered_by === ctx.user.id || canDecideMove(ctx, m)),
      can_approve: canDecideMove(ctx, m),
    }));
  return { items };
}

// Every stock movement (sales included), a page at a time, newest first;
// searched by title, kind, reason, date and who; by kind (rulebook 20.4).
function allMoves(ctx, query) {
  const { db } = ctx;
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const titles = new Map(db.all('Books').map((b) => [b.id, b.title]));
  const rows = () => db.all('Stock_Movements').filter((m) => !query.kind || m.kind === query.kind);
  const result = (query.kind ? null : recentPage(db, 'Stock_Movements', query, (m) => m, (m) => m.date, (m) => m.date))
    || page(rows(), query, (m) => `${titles.get(m.book_id) || ''} ${m.kind} ${m.reason} ${m.date} ${users.get(m.entered_by) || ''} ${m.status}`, (m) => m.date);
  return {
    ...result,
    items: result.items.map((m) => ({
      id: m.id, date: m.date, book_id: m.book_id, title: titles.get(m.book_id) || '', kind: m.kind, qty: m.qty, sale_amount: m.sale_amount, reason: m.reason,
      status: m.status, entered_by: users.get(m.entered_by) || '',
    })),
  };
}

function cancelMove(ctx, { id, reason }) {
  const { db } = ctx;
  const m = db.get('Stock_Movements', id);
  if (!m) throw new AppError('NOT_FOUND');
  if (m.status !== 'active' && m.status !== 'waiting') throw new AppError('CONFLICT', { by: '' });
  if (!ctx.can(MOVE_PERM[m.kind] || 'books.adjust')) throw new AppError('FORBIDDEN');
  if (!ctx.can('acc.approve') && m.entered_by !== ctx.user.id && !canDecideMove(ctx, m)) throw new AppError('FORBIDDEN');
  assertDayOpen(ctx, m.date, 'id');
  db.setReason(reason);
  db.update('Stock_Movements', m, { status: 'cancelled', cancel_reason: reason, cancelled_by: ctx.user.id, cancelled_at: db.nowIso });
  return saved(m.id);
}

// ---- Deliveries ------------------------------------------------------------
// Each line is a title already in the catalogue or a new one (title and
// printed price). A copy's cost is the printed price less the publisher's
// commission unless the challan says otherwise.
//   Damaged copies: sent back (not stocked), kept at full cost, or kept at a
//   lower cost.
//   Against a requisition line: copies beyond what is still expected are kept
//   or sent back; copies short are still expected or not coming.
// Each copy's cost follows the publisher price rule (shared/books/price.js);
// a line more than 2 points off the usual commission must be accepted.
// A payment made on delivery is a publisher payment, and the delivery charge
// an expense. Customers' special orders for a title are marked arrived.
//   Only an approved delivery adds stock (rulebook D32): a staff member's
//   waits for a manager; a manager's is final, or waits for a shareholder
//   when the "A manager's book delivery" switch says so; a shareholder's is
//   final. Nobody approves their own.

// self: the delivery being approved (its own challan isn't a duplicate);
// mayPay: whether the person who entered it records money (else a payment
// made on delivery goes to those who do, and no charge is taken here).
function checkDelivery(db, input, mayPay, self = '') {
  const fields = {};
  const publisher = db.get('Suppliers', input.publisher_id);
  if (!publisher || publisher.kind !== 'publisher' || publisher.status !== 'active') fields.publisher_id = { code: 'val.not_found', params: {} };
  // A challan number entered twice for the publisher is blocked.
  const challan = (input.challan || '').trim().toLowerCase();
  const earlier = challan && db.all('Deliveries').find((d) => d.id !== self && d.status !== 'rejected' && d.publisher_id === input.publisher_id && d.challan.trim().toLowerCase() === challan);
  if (earlier) fields.challan = { code: 'dup.challan', params: { id: earlier.id } };
  const req = input.requisition_id ? db.get('Requisitions', input.requisition_id) : null;
  if (input.requisition_id && (!req || req.publisher_id !== input.publisher_id || (req.status !== 'sent' && req.status !== 'part'))) {
    fields.requisition_id = { code: 'val.not_found', params: {} };
  }
  const lines = input.lines || [];
  if (!lines.length) fields.lines = { code: 'val.no_lines', params: {} };
  lines.forEach((l, i) => {
    if (l.book_id) {
      if (!db.get('Books', l.book_id)) fields[`lines.${i}.book_id`] = { code: 'val.not_found', params: {} };
    } else if (!l.title) {
      fields[`lines.${i}.title`] = { code: 'val.required', params: {} };
    }
    if ((l.damaged || 0) > l.qty) fields[`lines.${i}.damaged`] = { code: 'val.more_than_qty', params: {} };
    if (l.damaged_action === 'keep_lower' && (l.damaged_cost === null || l.damaged_cost === undefined)) fields[`lines.${i}.damaged_cost`] = { code: 'val.required', params: {} };
    if (l.req_line && !(req && req.lines.some((x) => x.key === l.req_line))) fields[`lines.${i}.req_line`] = { code: 'val.not_found', params: {} };
  });
  const prices = publisher ? challanPrices(lines, input, publisher.commission || 0) : [];
  const differ = prices.filter((p) => p.differs).length;
  if (differ && !input.accept_prices) fields.accept_prices = { code: 'val.prices_differ', params: { count: differ, usual: publisher.commission || 0 } };
  // A read title or ISBN that isn't the chosen title's: checked first (rulebook M67).
  const checks = lineChecks(db, lines);
  if (checks.length && !input.accept_checks) fields.accept_checks = { code: 'val.lines_differ', params: { count: checks.length } };
  if (mayPay && ((input.paid || 0) > 0 || input.paid_in_full) && !input.paid_account_id) fields.paid_account_id = { code: 'val.required', params: {} };
  if (!mayPay && (input.charge || 0) > 0) fields.charge = { code: 'val.no_money_rights', params: {} };
  if ((input.charge || 0) > 0) {
    if (!input.charge_account_id) fields.charge_account_id = { code: 'val.required', params: {} };
    if (!input.charge_category_id) fields.charge_category_id = { code: 'val.required', params: {} };
  }
  if (Object.keys(fields).length) throw fieldError(fields);
  return { publisher, req, prices, checks };
}

// Lines whose title as read (an uploaded challan) or ISBN isn't the chosen
// title's: [{line, title, read, isbn, book_isbn}].
function lineChecks(db, lines) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
  const out = [];
  lines.forEach((l, i) => {
    const book = l.book_id ? db.get('Books', l.book_id) : null;
    if (!book) return;
    const names = [book.title, book.loyverse_name, ...String(book.aliases || '').split(',')].map(norm).filter(Boolean);
    const titleOff = l.read && !names.includes(norm(l.read));
    const isbnOff = l.isbn && book.isbn && norm(l.isbn) !== norm(book.isbn);
    if (titleOff || isbnOff) out.push({ line: i + 1, title: book.title, read: titleOff ? l.read : '', isbn: isbnOff ? l.isbn : '', book_isbn: isbnOff ? book.isbn : '' });
  });
  return out;
}

const plainEntry = { to_account_id: '', category_id: '', party_id: '', direction: '', covers_up_to: '' };

function saveDelivery(ctx, input) {
  return createDelivery(ctx, input, '');
}

// The level that decides an entry by someone of this level (0: final),
// by the switch for its kind.
const deciderLevel = (db, level, key) => (level >= 3 ? 0 : level === 2 ? (setting(db, key) === 'shareholder' ? 3 : 0) : 2);

const lineTitle = (db, l) => (l.book_id ? (db.get('Books', l.book_id) || { title: '' }).title : l.title);

// Used by the delivery form and by an uploaded challan (with its file).
export function createDelivery(ctx, input, fileId) {
  const { db } = ctx;
  assertDayOpen(ctx, input.date, 'date');
  const { publisher, prices, checks } = checkDelivery(db, input, ctx.can('acc.entry'));
  checkAccounts(ctx, input, ['paid_account_id', 'charge_account_id']);
  const id = newId('DLV');
  const base = {
    id, date: input.date, publisher_id: publisher.id, challan: input.challan || '', note: input.note || '', entered_by: ctx.user.id,
    requisition_id: input.requisition_id || '', file_id: fileId,
    // What was checked when it was entered, for whoever approves it.
    checks: [...checks, ...prices.map((p, i) => ({ p, i })).filter(({ p }) => p.differs).map(({ p, i }) => ({ line: i + 1, title: lineTitle(db, input.lines[i]), off: p.off }))],
  };
  if (deciderLevel(db, ctx.level, 'approve.book_delivery')) {
    // Waiting: the lines as typed; nothing in stock, paid or charged yet.
    const lines = input.lines.map((l, i) => ({
      book_id: l.book_id || '', title: l.book_id ? db.get('Books', l.book_id).title : l.title, printed_price: l.printed_price, qty: l.qty,
      damaged: l.damaged || 0, accepted: 0, unit_cost: prices[i].unit_cost, off: prices[i].off, differs: prices[i].differs,
    }));
    db.insert('Deliveries', { ...base, lines, total_cost: 0, paid: 0, payment_id: '', charge: 0, charge_id: '', status: 'waiting', input });
    return saved(id, { status: 'waiting', total_cost: 0 });
  }
  const done = applyDelivery(ctx, input, id);
  db.insert('Deliveries', { ...base, ...done, status: 'approved', approved_by: ctx.user.id, approved_at: db.nowIso });
  return saved(id, { status: 'approved', total_cost: done.total_cost, payment_id: done.payment_id, charge_id: done.charge_id });
}

// Deliveries waiting for this person's decision.
export function deliveriesWaiting(ctx) {
  const { db } = ctx;
  if (!ctx.can('books.receive') || ctx.level < 2) return [];
  return db.live('Deliveries').filter((d) => d.status === 'waiting' && d.entered_by !== ctx.user.id && ctx.level >= deciderOf(db, d));
}

function deciderOf(db, d) {
  const user = db.get('Users', d.entered_by);
  return user ? deciderLevel(db, roleById(user.role_id).level, 'approve.book_delivery') || 2 : 2;
}

function openWaiting(ctx, id) {
  const { db } = ctx;
  const d = db.get('Deliveries', id);
  if (!d) throw new AppError('NOT_FOUND');
  if (d.status !== 'waiting') throw alreadyDecided(ctx, d, 'approved_by', 'approved_at');
  if (d.entered_by === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (ctx.level < deciderOf(db, d)) throw new AppError('FORBIDDEN');
  return d;
}

// Approved: the delivery is done as the person who entered it (their
// payment follows the money approvals like any of theirs).
function approveDelivery(ctx, { id }) {
  const { db } = ctx;
  const d = openWaiting(ctx, id);
  const user = db.get('Users', d.entered_by);
  const permissions = user ? new Set(effectivePermissions(user)) : null;
  const as = user ? { db, user, level: roleById(user.role_id).level, can: (perm) => permissions.has(perm) } : ctx;
  assertDayOpen(ctx, d.date, 'id');
  checkDelivery(db, d.input, as.can('acc.entry'), d.id);
  const done = applyDelivery(as, d.input, d.id);
  db.update('Deliveries', d, { ...done, status: 'approved', input: null, approved_by: ctx.user.id, approved_at: db.nowIso });
  return saved(d.id, { total_cost: done.total_cost });
}

function rejectDelivery(ctx, { id, reason }) {
  const { db } = ctx;
  const d = openWaiting(ctx, id);
  db.setReason(reason);
  db.update('Deliveries', d, { status: 'rejected', reject_reason: reason, approved_by: ctx.user.id, approved_at: db.nowIso });
  return saved(d.id);
}

// Stock in, the requisition followed, the payment and the charge recorded:
// what the delivery row keeps of it.
function applyDelivery(ctx, input, id) {
  const { db } = ctx;
  const publisher = db.get('Suppliers', input.publisher_id);
  const req = input.requisition_id ? db.get('Requisitions', input.requisition_id) : null;
  const prices = challanPrices(input.lines, input, publisher.commission || 0);
  const reqLines = req ? req.lines.map((l) => ({ ...l })) : [];

  const stored = input.lines.map((l, i) => {
    const book = l.book_id ? db.get('Books', l.book_id) : db.insert('Books', {
      title: l.title, author: l.author || '', isbn: '', publisher_id: publisher.id, printed_price: l.printed_price, sell_price: 0, aliases: '', status: 'active',
    });
    const unitCost = prices[i].unit_cost;
    const damaged = l.damaged || 0;
    const damagedAction = damaged ? l.damaged_action || 'return' : '';
    const keptDamaged = damagedAction === 'keep' || damagedAction === 'keep_lower' ? damaged : 0;
    let good = l.qty - damaged;
    let extraReturned = 0;
    let short = 0;
    const reqLine = l.req_line ? reqLines.find((x) => x.key === l.req_line) : null;
    if (reqLine) {
      const expected = Math.max(0, reqLine.qty - (reqLine.received || 0) - (reqLine.cancelled || 0));
      const arrived = good + keptDamaged;
      if (arrived > expected && l.extra_action === 'return') {
        extraReturned = Math.min(good, arrived - expected);
        good -= extraReturned;
      }
      reqLine.received = (reqLine.received || 0) + Math.min(arrived, expected);
      short = Math.max(0, expected - arrived);
      if (short && l.short_action === 'not_coming') reqLine.cancelled = (reqLine.cancelled || 0) + short;
    }
    // The title's printed price follows its latest delivery.
    if (l.book_id && l.printed_price && l.printed_price !== book.printed_price) db.update('Books', book, { printed_price: l.printed_price });
    if (good > 0) move(ctx, { date: input.date, book_id: book.id, kind: 'receive', qty: good, unit_cost: unitCost, ref_type: 'delivery', ref_id: id, printed_price: l.printed_price });
    if (keptDamaged) {
      move(ctx, {
        date: input.date, book_id: book.id, kind: 'receive', qty: keptDamaged, unit_cost: damagedAction === 'keep_lower' ? l.damaged_cost : unitCost,
        ref_type: 'delivery', ref_id: id, reason: damagedAction,
      });
    }
    if (good + keptDamaged > 0) ordersArrived(db, book, good + keptDamaged);
    return {
      book_id: book.id, title: book.title, printed_price: l.printed_price, qty: l.qty, damaged, damaged_action: damagedAction,
      accepted: good + keptDamaged, unit_cost: unitCost, off: prices[i].off, differs: prices[i].differs, damaged_cost: damagedAction === 'keep_lower' ? l.damaged_cost : null,
      req_line: l.req_line || '', extra_returned: extraReturned, short, short_action: short ? l.short_action || 'expected' : '',
    };
  });
  const total = round(stored.reduce((s, l) => s + (l.accepted - (l.damaged_action === 'keep_lower' ? l.damaged : 0)) * l.unit_cost
    + (l.damaged_action === 'keep_lower' ? l.damaged * l.damaged_cost : 0), 0));

  if (req) {
    const done = reqLines.every((l) => (l.received || 0) + (l.cancelled || 0) >= l.qty);
    db.update('Requisitions', req, { lines: reqLines, status: done ? 'received' : 'part' });
  }

  // Bought with cash: the whole cost paid on the spot, so nothing is owed.
  const paid = input.paid_in_full ? total : input.paid || 0;
  let paymentId = '';
  // Paid by someone who doesn't record money: those who do are asked to.
  if (paid > 0 && !ctx.can('acc.entry')) return { lines: stored, total_cost: total, paid: 0, payment_id: '', pay_todo: paid, charge: 0, charge_id: '' };
  if (paid > 0) {
    paymentId = record(ctx, {
      ...plainEntry, kind: 'publisher_payment', date: input.date, amount: paid, account_id: input.paid_account_id,
      party_id: publisher.id, note: '', ref: input.challan || '',
    }, {}, { checkDuplicates: false }).record_id;
  }
  let chargeId = '';
  if ((input.charge || 0) > 0) {
    const category = db.get('Expense_Categories', input.charge_category_id);
    chargeId = record(ctx, {
      ...plainEntry, kind: 'expense', date: input.date, amount: input.charge, account_id: input.charge_account_id,
      category_id: input.charge_category_id, note: input.challan || '', ref: id,
      category_needs_shareholder: Boolean(category && category.needs_shareholder),
    }, {}, { checkDuplicates: false }).record_id;
  }
  return { lines: stored, total_cost: total, paid, payment_id: paymentId, pay_todo: 0, charge: input.charge || 0, charge_id: chargeId };
}

// Deliveries paid on the spot by someone who doesn't record money, for
// those who do.
export function deliveryPaymentsToRecord(ctx) {
  return ctx.can('acc.entry') ? ctx.db.live('Deliveries').filter((d) => d.status === 'approved' && d.pay_todo > 0) : [];
}

// The payment made on delivery, recorded from an account.
function recordDeliveryPayment(ctx, { id, account_id: accountId }) {
  const { db } = ctx;
  const d = db.get('Deliveries', id);
  if (!d) throw new AppError('NOT_FOUND');
  if (!(d.pay_todo > 0)) throw new AppError('CONFLICT', { by: '' });
  checkAccounts(ctx, { account_id: accountId }, ['account_id']);
  const reply = record(ctx, {
    ...plainEntry, kind: 'publisher_payment', date: d.date, amount: d.pay_todo, account_id: accountId,
    party_id: d.publisher_id, note: '', ref: d.challan,
  }, {}, { checkDuplicates: false });
  db.update('Deliveries', d, { paid: d.pay_todo, payment_id: reply.record_id, pay_todo: 0 });
  return saved(d.id, { payment_id: reply.record_id });
}

// What the deliveries list's search looks through (`publisher` is the publisher's name; Search everything uses it too).
export const deliveryText = (d) => `${d.date} ${d.publisher} ${d.challan} ${d.id}`;

function deliveries(ctx, query) {
  const { db } = ctx;
  const pubs = publishers(db);
  const items = db.all('Deliveries').map((d) => ({
    id: d.id, date: d.date, publisher: pubs.has(d.publisher_id) ? pubs.get(d.publisher_id).name : '', challan: d.challan,
    titles: d.lines.length, copies: d.lines.reduce((s, l) => s + (d.status === 'waiting' || d.status === 'rejected' ? l.qty : l.accepted), 0), total_cost: d.total_cost, paid: d.paid,
    status: d.status || 'approved',
    _row: d._row, created_at: d.created_at,
  }));
  const result = page(items, query, deliveryText, (d) => `${d.date}|${d.created_at}`);
  return { ...result, items: result.items.map(({ _row, created_at: _created, ...d }) => d) };
}

function getDelivery(ctx, { id }) {
  const { db } = ctx;
  const d = db.get('Deliveries', id);
  if (!d) throw new AppError('NOT_FOUND');
  const publisher = db.get('Suppliers', d.publisher_id);
  const waiting = d.status === 'waiting';
  return {
    ...d, _row: undefined, input: undefined, publisher: publisher ? publisher.name : '', status: d.status || 'approved',
    can_pay: d.pay_todo > 0 && ctx.can('acc.entry'),
    can_decide: waiting && d.entered_by !== ctx.user.id && ctx.can('books.receive') && ctx.level >= deciderOf(db, d),
    entered_by_name: (db.get('Users', d.entered_by) || { display_name: '' }).display_name,
    decided_by_name: d.approved_by ? (db.get('Users', d.approved_by) || { display_name: '' }).display_name : '',
  };
}

// ---- Typed sales -------------------------------------------------------------

// A sale entered late (rulebook 9.2): its date already settled by a
// payment to the publisher ("covers up to"), or within a requisition
// already sent, so it isn't paid for or ordered twice.
function lateReason(db, book, date) {
  const paid = db.all('Transactions').filter((e) => e.status === 'active' && e.kind === 'publisher_payment' && e.party_id === book.publisher_id && e.covers_up_to)
    .some((e) => e.covers_up_to >= date);
  if (paid) return 'settled';
  const sent = db.all('Requisitions').some((r) => r.publisher_id === book.publisher_id && r.status !== 'draft' && r.sales_from && r.sales_from <= date && r.sales_to >= date);
  return sent ? 'ordered' : '';
}

// Whether a day's book sales came from a Loyverse upload.
const uploadedDay = (db, date) => db.all('Stock_Movements').some((m) => m.kind === 'sale' && m.ref_type === 'loyverse' && m.date === date && (m.status === 'active' || m.status === 'waiting'));

export function saveSales(ctx, input) {
  const { db } = ctx;
  assertDayOpen(ctx, input.date, 'date');
  // A day already uploaded from Loyverse: typing more needs a reason, and the lines are flagged.
  const afterUpload = uploadedDay(db, input.date);
  if (afterUpload && !input.reason) throw fieldError({ reason: { code: 'val.loyverse_day', params: {} } });
  if (afterUpload) db.setReason(input.reason);
  const fields = {};
  if (!input.lines.length) fields.lines = { code: 'val.no_lines', params: {} };
  input.lines.forEach((l, i) => {
    if (!db.get('Books', l.book_id)) fields[`lines.${i}.book_id`] = { code: 'val.not_found', params: {} };
  });
  if (Object.keys(fields).length) throw fieldError(fields);
  const batch = newId('BSL');
  const status = moveStatus(ctx, 'sale');
  let late = 0;
  const byPrice = stockByPrice(db);
  for (const l of input.lines) {
    if (l.alias) learnAlias(db, db.get('Books', l.book_id), l.alias);
    const printed = outPrice(byPrice, db.get('Books', l.book_id), l.printed_price);
    const reason = afterUpload ? 'after_upload' : lateReason(db, db.get('Books', l.book_id), input.date);
    if (reason) late++;
    move(ctx, {
      date: input.date, book_id: l.book_id, kind: 'sale', qty: -l.qty, sale_amount: l.amount, discount: l.discount || 0, ref_type: 'sales', ref_id: batch, late: reason, status, printed_price: printed,
      // Our own bill to a customer: who it was to.
      reason: input.bill_to ? `Bill to ${input.bill_to}` : '',
    });
  }
  // Titles sold with fewer copies in stock than that: offered as opening stock.
  const stock = onHandMap(db);
  const noStock = [...new Set(input.lines.map((l) => l.book_id))].filter((id) => (stock.get(id) || 0) < 0)
    .map((id) => ({ book_id: id, title: db.get('Books', id).title, short: -stock.get(id) }));
  return saved(batch, { lines: input.lines.length, late, no_stock: noStock, status });
}

// A customer brings copies back: they come back into stock (the sale itself
// stays as it was, so the till still matches), and the refund is an expense under
// "Customer refunds" from an account, or set against a new sale (nothing
// more to record).
function customerReturn(ctx, input) {
  const { db } = ctx;
  assertDayOpen(ctx, input.date, 'date');
  const book = db.get('Books', input.book_id);
  if (!book) throw fieldError({ book_id: { code: 'val.not_found', params: {} } });
  const category = db.all('Expense_Categories').find((c) => c.status === 'active' && c.name === 'Customer refunds');
  if (input.refund === 'cash' && !input.account_id) throw fieldError({ account_id: { code: 'val.required', params: {} } });
  if (input.refund === 'cash') checkAccounts(ctx, input, ['account_id']);
  if (input.refund === 'cash' && !category) throw fieldError({ refund: { code: 'val.no_refund_category', params: {} } });
  db.setReason(input.reason || '');
  const row = move(ctx, {
    date: input.date, book_id: book.id, kind: 'customer_return', qty: input.qty, sale_amount: 0, ref_type: 'return', ref_id: '', reason: input.reason || '',
    printed_price: input.printed_price || book.printed_price,
  });
  if (input.refund === 'cash' && input.amount) {
    const reply = record(ctx, {
      ...plainEntry, kind: 'expense', date: input.date, amount: input.amount, account_id: input.account_id, category_id: category.id,
      note: book.title, ref: row.id, category_needs_shareholder: Boolean(category.needs_shareholder),
    }, {}, { checkDuplicates: false });
    db.update('Stock_Movements', db.get('Stock_Movements', row.id), { ref_id: reply.record_id });
  }
  return saved(row.id);
}

// Copies sold with none recorded in stock, added as opening stock on the
// day of the sale, at the publisher's cost rule.
function addOpening(ctx, { book_id: bookId, qty, date }) {
  const { db } = ctx;
  const book = db.get('Books', bookId);
  if (!book) throw fieldError({ book_id: { code: 'val.not_found', params: {} } });
  assertDayOpen(ctx, date, 'date');
  const publisher = db.get('Suppliers', book.publisher_id);
  db.setReason('Sold with no stock recorded');
  const row = move(ctx, { date, book_id: book.id, kind: 'opening', qty, unit_cost: supplierCostRule(publisher)(book.printed_price), ref_type: 'sales', ref_id: '', reason: 'Sold with no stock recorded' });
  return saved(row.id);
}

function salesDay(ctx, { date }) {
  const { db } = ctx;
  const books = new Map(db.all('Books').map((b) => [b.id, b.title]));
  // Waiting sales are shown, marked, but not in the total.
  const items = db.all('Stock_Movements').filter((m) => m.kind === 'sale' && m.date === date && (m.status === 'active' || m.status === 'waiting'))
    .map((m) => ({ id: m.id, book_id: m.book_id, title: books.get(m.book_id) || '', qty: -m.qty, amount: m.sale_amount, discount: m.discount || 0, late: m.late || '', waiting: m.status === 'waiting' }));
  return { date, items, total: round(items.filter((m) => !m.waiting).reduce((s, m) => s + m.amount, 0)), uploaded: uploadedDay(db, date) };
}

// ---- Loyverse uploads ------------------------------------------------------------

// Sales from Loyverse's "Receipts by item" (lines: {date, book_id, qty,
// amount, discount, alias}, one per title and day). Each replaces the sales
// already there for that title and day (typed, or an earlier upload), which
// are cancelled with the reason. Same approval switch as typed sales.
export function importSales(ctx, lines, docId) {
  const { db } = ctx;
  for (const date of new Set(lines.map((l) => l.date))) assertDayOpen(ctx, date, 'lines');
  const status = moveStatus(ctx, 'sale');
  const byPrice = stockByPrice(db);
  const reason = 'Replaced by the Loyverse upload';
  const keys = new Set(lines.map((l) => `${l.date}|${l.book_id}`));
  let replaced = 0;
  for (const m of db.all('Stock_Movements').filter((x) => x.kind === 'sale' && (x.status === 'active' || x.status === 'waiting') && keys.has(`${x.date}|${x.book_id}`))) {
    db.update('Stock_Movements', m, { status: 'cancelled', cancel_reason: reason, cancelled_by: ctx.user.id, cancelled_at: db.nowIso });
    replaced++;
  }
  if (replaced) db.setReason(reason);
  for (const l of lines) {
    const book = db.get('Books', l.book_id);
    if (l.alias) learnAlias(db, book, l.alias);
    move(ctx, {
      date: l.date, book_id: book.id, kind: 'sale', qty: -l.qty, sale_amount: l.amount, discount: l.discount || 0, ref_type: 'loyverse', ref_id: docId,
      late: lateReason(db, book, l.date), status, printed_price: outPrice(byPrice, book, null),
    });
  }
  return { added: lines.length, replaced, status };
}

// The Loyverse item list (lines: {book_id, item, sku, price}): each title
// keeps its Loyverse name, SKU and price; titles whose Loyverse price is
// more than books.price_check_pct off what they should sell at are listed
// ("change in Loyverse").
export function importItemList(ctx, lines) {
  const { db } = ctx;
  const pubs = new Map(db.all('Suppliers').map((x) => [x.id, x]));
  const pct = setting(db, 'books.price_check_pct');
  const shopDiscount = setting(db, 'books.sell_discount');
  const changes = [];
  for (const l of lines) {
    const book = db.get('Books', l.book_id);
    db.update('Books', book, { loyverse_name: l.item, loyverse_sku: l.sku || book.loyverse_sku, loyverse_price: l.price });
    if (l.item !== book.title) learnAlias(db, db.get('Books', book.id), l.item);
    const should = sellingPrice(book, pubs.get(book.publisher_id), shopDiscount);
    if (should && Math.abs(l.price - should) / should * 100 > pct) changes.push({ book_id: book.id, title: book.title, loyverse: l.price, should });
  }
  return { updated: lines.length, changes };
}

export const BOOK_HANDLERS = {
  'books.boot': boot,
  'books.list': list,
  'books.save': saveBook,
  'books.adjust': adjust,
  'books.moves.all': allMoves,
  'books.moves': moves,
  'books.move.cancel': cancelMove,
  'books.delivery.save': saveDelivery,
  'books.deliveries': deliveries,
  'books.delivery.get': getDelivery,
  'books.sales.save': saveSales,
  'books.sales.opening': addOpening,
  'books.return': customerReturn,
  'books.delivery.approve': approveDelivery,
  'books.move.approve': approveMove,
  'books.delivery.reject': rejectDelivery,
  'books.delivery.pay': recordDeliveryPayment,
  'books.sales.day': salesDay,
};
