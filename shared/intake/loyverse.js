// Loyverse's CSV exports (rulebook 10.2, 10.3, 11.6): "Receipts by item"
// (one line per item sold or refunded) and the item list (Items → Export).
// Columns are found by their header names (Loyverse's own, in English);
// `columns` can say which column is which when a header isn't recognised.
// Dates are read in the order the file uses: day/month or month/day, worked
// out from the file unless a setting says which (pos.date_order).

import { latinDigits } from '../lib/digits.js';
import { RECEIPT_NEEDS } from './kinds.js';

const RECEIPT_COLUMNS = {
  date: /^date$|^তারিখ$/i,
  receipt: /receipt (number|no)/i,
  type: /receipt type/i,
  category: /^category$/i,
  sku: /^sku$/i,
  item: /^item( name)?$|^name$/i,
  variant: /^variant/i,
  qty: /^quantity$|^qty$/i,
  gross: /^gross sales$/i,
  discount: /^discounts?$/i,
  net: /^net sales$/i,
  status: /^status$/i,
};
const ITEM_COLUMNS = {
  handle: /^handle$/i,
  sku: /^sku$/i,
  item: /^name$/i,
  category: /^category$/i,
  price: /^(default price|price( \[.*\])?)$/i,
};
const ITEM_NEEDS = ['item', 'price'];

// One CSV line into cells: quoted cells may hold commas and doubled quotes.
export function csvCells(line) {
  const out = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted && c === '"' && line[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) {
      out.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  out.push(cell.trim());
  return out;
}

export const number = (text) => {
  const n = Number(latinDigits(String(text || '')).replace(/[,\s৳]|tk|bdt/gi, ''));
  return Number.isFinite(n) ? n : 0;
};
export const r2 = (n) => Math.round(n * 100) / 100;

// The day/month/year parts of a date cell ("20/11/2026 15:42", "11/20/26 3:42 PM", "2026-11-20 …").
export function dateParts(text) {
  const t = latinDigits(String(text || ''));
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (iso) return { iso: `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}` };
  const m = /(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(t);
  if (!m) return null;
  return { a: Number(m[1]), b: Number(m[2]), year: m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]) };
}

// dmy or mdy: a part over 12 settles it. When every part could be either
// (an export of days 1–12 only), a report's dates sit close together, so
// the order that spreads them over fewer days is taken; else day/month
// (Bangladesh's).
export function orderOf(parts, setting) {
  if (setting === 'dmy' || setting === 'mdy') return setting;
  if (parts.some((p) => p && p.a > 12)) return 'dmy';
  if (parts.some((p) => p && p.b > 12)) return 'mdy';
  const span = (order) => {
    const days = parts.map((p) => Date.parse(`${toDate(p, order)}T00:00:00Z`)).filter((t) => !Number.isNaN(t));
    return days.length ? Math.max(...days) - Math.min(...days) : 0;
  };
  return span('mdy') < span('dmy') ? 'mdy' : 'dmy';
}

export function toDate(p, order) {
  if (!p) return '';
  if (p.iso) return p.iso;
  const [day, month] = order === 'mdy' ? [p.b, p.a] : [p.a, p.b];
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${p.year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// A CSV file's header line, in small letters ('' when none).
export const csvHead = (text) => String(text || '').split(/\r?\n/).slice(0, 10).map((l) => l.toLowerCase()).find((l) => l.includes(',')) || '';

export function headerOf(lines, wanted) {
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const cells = csvCells(lines[i]);
    const col = {};
    cells.forEach((h, j) => {
      for (const [key, re] of Object.entries(wanted)) if (col[key] === undefined && re.test(h)) col[key] = j;
    });
    if (Object.keys(col).length >= 3) return { at: i, header: cells, col };
  }
  return null;
}

// Which Loyverse file this is: 'receipts', 'items', or '' (the reports
// that fill the daily shift: shift-csv.js).
export function loyverseKind(text) {
  const head = csvHead(text);
  if (/receipt (number|no)/.test(head) && /quantity/.test(head)) return 'receipts';
  if (/\bhandle\b/.test(head) && /\bname\b/.test(head)) return 'items';
  return '';
}

// "Receipts by item": {header, col (as found, then as corrected), missing,
// from, to, rows: [{date, category, sku, item, qty, net, discount}]}. A
// refund counts against the sale (negative).
export function readReceipts(text, { dateOrder = 'auto', columns = {} } = {}) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const found = headerOf(lines, RECEIPT_COLUMNS);
  if (!found) return { header: [], col: {}, missing: RECEIPT_NEEDS, rows: [], from: '', to: '' };
  const col = { ...found.col, ...columns };
  const missing = RECEIPT_NEEDS.filter((k) => col[k] === undefined);
  if (missing.length) return { header: found.header, col, missing, rows: [], from: '', to: '' };
  const cells = lines.slice(found.at + 1).map(csvCells);
  const order = orderOf(cells.map((c) => dateParts(c[col.date])), dateOrder);
  const rows = [];
  for (const c of cells) {
    const date = toDate(dateParts(c[col.date]), order);
    let qty = number(c[col.qty]);
    let net = number(c[col.net]);
    if (!date || !qty || !c[col.item]) continue;
    const refund = col.type !== undefined && /refund/i.test(c[col.type]);
    if (refund && qty > 0) {
      qty = -qty;
      net = -Math.abs(net);
    }
    const name = c[col.item] + (col.variant !== undefined && c[col.variant] ? ` (${c[col.variant]})` : '');
    rows.push({
      date, category: col.category !== undefined ? c[col.category] : '', sku: col.sku !== undefined ? c[col.sku] : '', item: name, qty, net: r2(net),
      discount: col.discount !== undefined ? r2(Math.abs(number(c[col.discount]))) * Math.sign(qty) : 0,
    });
  }
  const dates = rows.map((r) => r.date).sort();
  return { header: found.header, col, missing, rows, from: dates[0] || '', to: dates[dates.length - 1] || '' };
}

// The item list: {header, col, missing, rows: [{sku, item, category, price}]}.
export function readItemList(text, { columns = {} } = {}) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const found = headerOf(lines, ITEM_COLUMNS);
  if (!found) return { header: [], col: {}, missing: ITEM_NEEDS, rows: [] };
  const col = { ...found.col, ...columns };
  const missing = ITEM_NEEDS.filter((k) => col[k] === undefined);
  if (missing.length) return { header: found.header, col, missing, rows: [] };
  const rows = lines.slice(found.at + 1).map(csvCells).filter((c) => c[col.item]).map((c) => ({
    sku: col.sku !== undefined ? c[col.sku] : '', item: c[col.item], category: col.category !== undefined ? c[col.category] : '', price: number(c[col.price]),
  }));
  return { header: found.header, col, missing, rows };
}

// Is a Loyverse category one of the book categories (pos.book_categories)?
export const isBookCategory = (category, list) => String(list || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
  .includes(String(category || '').trim().toLowerCase());
