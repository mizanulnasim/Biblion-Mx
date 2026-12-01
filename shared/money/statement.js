// Statements from a bank, bKash or Nagad (rulebook M37), read from CSV text:
// the header row names the columns (date; amount, or money out and money in;
// details; a reference or TrxID), in English or Bangla. Each line becomes
// {date, amount (+ in, − out), note, ref}; lines without a date or an amount
// (balances, totals) are left out.
//
// matchStatement pairs each line with an entry on the account of the same
// amount (by its effect on the account), the same reference, or else within
// two days, each used once.

import { findDate } from '../intake/extract.js';
import { latinDigits } from '../lib/search.js';

const COLUMNS = {
  date: /date|তারিখ/i,
  amount: /^(amount|টাকা|পরিমাণ)$/i,
  out: /debit|withdraw|money out|paid out|উত্তোলন|ডেবিট/i,
  in: /credit|deposit|money in|received|জমা|ক্রেডিট/i,
  note: /detail|description|narration|particular|remark|বিবরণ/i,
  ref: /ref|trx|transaction id|cheque|রেফ/i,
};

// One CSV line into cells: quoted cells may hold commas and doubled quotes.
function cells(line) {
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

const number = (text) => {
  const t = latinDigits(String(text || '')).replace(/[,\s৳]|tk|bdt/gi, '');
  const negative = /^\(.*\)$/.test(t) || t.startsWith('-');
  const n = Number(t.replace(/[()+-]/g, ''));
  return Number.isFinite(n) && t !== '' ? (negative ? -n : n) : null;
};

export function readStatement(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const headerAt = lines.findIndex((l) => COLUMNS.date.test(l));
  if (headerAt < 0) return { lines: [], columns: false };
  const header = cells(lines[headerAt]);
  const col = {};
  header.forEach((h, i) => {
    for (const [key, re] of Object.entries(COLUMNS)) if (col[key] === undefined && re.test(h)) col[key] = i;
  });
  if (col.amount === undefined && col.out === undefined && col.in === undefined) return { lines: [], columns: false };
  const out = [];
  for (const line of lines.slice(headerAt + 1)) {
    const c = cells(line);
    const date = findDate(c[col.date]);
    let amount = col.amount !== undefined ? number(c[col.amount]) : null;
    if (amount === null) {
      const paidOut = col.out !== undefined ? number(c[col.out]) : null;
      const paidIn = col.in !== undefined ? number(c[col.in]) : null;
      if (paidOut) amount = -Math.abs(paidOut);
      else if (paidIn) amount = Math.abs(paidIn);
    }
    if (!date || !amount) continue;
    out.push({ date, amount: Math.round(amount * 100) / 100, note: col.note !== undefined ? c[col.note] || '' : '', ref: col.ref !== undefined ? c[col.ref] || '' : '' });
  }
  return { lines: out, columns: true };
}

const DAY_MS = 86400000;
const apart = (a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
const sameRef = (a, b) => Boolean(a && b) && a.trim().toUpperCase() === b.trim().toUpperCase();

// lines: the statement's; entries: [{id, date, effect, ref, …}] on the account.
// → {matched: [{line, entry}], missing: [line], extra: [entry]}
export function matchStatement(lines, entries) {
  const free = new Set(entries.map((e) => e.id));
  const matched = [];
  const missing = [];
  for (const line of lines) {
    const same = entries.filter((e) => free.has(e.id) && e.effect === line.amount);
    const found = same.find((e) => sameRef(e.ref, line.ref))
      || same.filter((e) => apart(e.date, line.date) <= 2).sort((a, b) => apart(a.date, line.date) - apart(b.date, line.date))[0];
    if (found) {
      free.delete(found.id);
      matched.push({ line, entry: found });
    } else missing.push(line);
  }
  return { matched, missing, extra: entries.filter((e) => free.has(e.id)) };
}
