// Statements from a bank, bKash or Nagad (rulebook 6.14), read three ways:
// - rows with a header row (a CSV or Excel download) naming the columns:
//   date; amount, or money out and money in; details; a reference or TrxID;
//   the balance; in English or Bangla;
// - text read from a PDF or a photo: each line with a date and an amount,
//   the balance being the last figure when there are two or more.
// Each line becomes {date, amount (+ in, − out), note, ref, unsure}; lines
// without a date or an amount (balances, totals) are left out. The sign
// comes from the change in the balance, otherwise from the columns or a
// minus, otherwise from the words; a line none of them settles is unsure
// (the person checks it).
//
// matchStatement pairs each line with an entry on the account of the same
// amount (by its effect on the account), the same reference, or else within
// two days, each used once.

import { findDate } from '../intake/extract.js';
import { latinDigits } from '../lib/digits.js';
import { csvCells } from '../intake/loyverse.js';

const COLUMNS = {
  date: /date|তারিখ/i,
  amount: /^(amount|টাকা|পরিমাণ)$/i,
  out: /debit|withdraw|money out|paid out|উত্তোলন|ডেবিট/i,
  in: /credit|deposit|money in|received|জমা|ক্রেডিট/i,
  balance: /balance|ব্যালেন্স|স্থিতি/i,
  type: /^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|transaction type|ধরন)$/i,
  note: /detail|description|narration|particular|remark|বিবরণ/i,
  ref: /ref|trx|transaction id|cheque|রেফ/i,
};

// Words that say which way money went, when nothing else does.
const OUT_WORDS = /withdraw|debit|\bdr\b|send money|sent|payment|paid|cash ?out|charge|fee|purchase|transfer to|bill pay|উত্তোলন|ডেবিট|পাঠানো|পেমেন্ট|খরচ/i;
const IN_WORDS = /deposit|credit|\bcr\b|received|receive|cash ?in|refund|transfer from|interest|জমা|ক্রেডিট|গ্রহণ/i;

const number = (text) => {
  const t = latinDigits(String(text ?? '')).replace(/[,\s৳]|tk|bdt/gi, '');
  const negative = /^\(.*\)$/.test(t) || t.startsWith('-');
  const n = Number(t.replace(/[()+-]/g, ''));
  return Number.isFinite(n) && t !== '' ? (negative ? -n : n) : null;
};
const cents = (n) => Math.round(n * 100) / 100;

// A date cell: written, or an Excel day number (days from 30 Dec 1899).
function dateOf(cell) {
  const n = Number(cell);
  if (/^\d{5}(\.\d+)?$/.test(String(cell).trim()) && n > 20000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).toISOString().slice(0, 10);
  return findDate(cell);
}

function byWords(text) {
  const out = OUT_WORDS.test(text);
  const inn = IN_WORDS.test(text);
  return out === inn ? 0 : out ? -1 : 1;
}

// Rows in the statement's order: {date, amount, sure, balance, words} for
// a line, {balance} alone for an opening or closing balance. Where the
// balances run up or down by the lines' amounts (oldest first or newest
// first), the change says each line's sign.
function settle(rows) {
  const b = rows.map((r) => (typeof r.balance === 'number' ? r.balance : null));
  const fits = (i, j) => j >= 0 && j < rows.length && rows[i].amount !== undefined && b[i] !== null && b[j] !== null
    && Math.abs(Math.abs(b[i] - b[j]) - Math.abs(rows[i].amount)) < 0.01;
  const count = (step) => rows.filter((r, i) => fits(i, i - step)).length;
  const step = count(1) >= count(-1) ? 1 : -1;
  return rows.map((r, i) => {
    if (r.amount === undefined) return null;
    let amount = r.amount;
    let sure = r.sure;
    if (fits(i, i - step)) {
      amount = Math.sign(b[i] - b[i - step]) * Math.abs(amount);
      sure = true;
    } else if (!sure && byWords(r.words)) {
      amount = byWords(r.words) * Math.abs(amount);
      sure = true;
    }
    return { date: r.date, amount: cents(amount), note: r.note, ref: r.ref, unsure: !sure };
  }).filter(Boolean);
}

// Rows of cells (a CSV's lines, an Excel sheet's rows).
export function readRows(rows) {
  const headerAt = rows.findIndex((cells) => cells.filter((c) => String(c).trim()).length >= 2 && cells.some((c) => COLUMNS.date.test(c)));
  if (headerAt < 0) return { lines: [], columns: false };
  const col = {};
  rows[headerAt].forEach((h, i) => {
    for (const [key, re] of Object.entries(COLUMNS)) if (col[key] === undefined && re.test(String(h).trim())) col[key] = i;
  });
  if (col.amount === undefined && col.out === undefined && col.in === undefined) return { lines: [], columns: false };
  const cell = (c, key) => (col[key] !== undefined ? String(c[col[key]] ?? '').trim() : '');
  const body = rows.slice(headerAt + 1);
  // One amount column with no minus anywhere says nothing of the sign.
  const signed = col.amount !== undefined && body.some((c) => (number(cell(c, 'amount')) || 0) < 0);
  const out = [];
  for (const c of body) {
    const date = dateOf(cell(c, 'date'));
    let amount = col.amount !== undefined ? number(cell(c, 'amount')) : null;
    let sure = signed;
    if (!amount) {
      const paidOut = number(cell(c, 'out'));
      const paidIn = number(cell(c, 'in'));
      if (paidOut) amount = -Math.abs(paidOut);
      else if (paidIn) amount = Math.abs(paidIn);
      sure = Boolean(amount);
    }
    const balance = number(cell(c, 'balance'));
    if (date && amount) out.push({ date, amount, sure, balance, words: `${cell(c, 'type')} ${cell(c, 'note')}`, note: cell(c, 'note').slice(0, 300), ref: cell(c, 'ref').slice(0, 60) });
    else if (balance !== null) out.push({ balance });
  }
  return { lines: settle(out), columns: true };
}

// The parts of a line of read text that are no amount: dates, times and
// transaction ids.
const DATE_TEXT = /\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)?[\s-]+[A-Za-z]{3,9}\.?,?[\s-]+\d{2,4}\b/g;
const TIME_TEXT = /\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?/gi;
const REF_TEXT = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{8,12}\b/;
// A figure: with thousands commas or two decimals, or a plain number that
// doesn't start with 0 (an account or phone number does).
const FIGURE = /(?<![\d,.])\(?-?(?:\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}|[1-9]\d{0,7})\)?(?![\d,.]*\d)/g;

// Text read from a PDF or a photo, a line at a time.
function readLines(text) {
  const rows = [];
  for (const raw of latinDigits(String(text || '')).split(/\r?\n/)) {
    const date = findDate(raw);
    const ref = (REF_TEXT.exec(raw) || [''])[0];
    const plain = raw.replace(DATE_TEXT, ' ').replace(TIME_TEXT, ' ');
    const rest = ref ? plain.replace(ref, ' ') : plain;
    const figures = [...rest.matchAll(FIGURE)].map((m) => number(m[0])).filter((n) => n);
    if (!date) {
      // "Opening balance 12,000.00": a balance the first line's change starts from.
      if (/balance|ব্যালেন্স/i.test(raw) && figures.length) rows.push({ balance: figures[figures.length - 1] });
      continue;
    }
    if (!figures.length) continue;
    const amount = figures.length > 1 ? figures[figures.length - 2] : figures[0];
    const note = rest.replace(FIGURE, ' ').replace(/[|;]+/g, ' ').replace(/\s+/g, ' ').trim();
    rows.push({ date, amount, sure: amount < 0, balance: figures.length > 1 ? figures[figures.length - 1] : null, words: note, note: note.slice(0, 300), ref });
  }
  return settle(rows);
}

// A CSV download, or text read from a PDF or photo.
export function readStatement(text) {
  const rows = String(text || '').split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.includes('\t') ? l.split('\t').map((c) => c.trim()) : csvCells(l)));
  const byColumns = readRows(rows);
  return byColumns.lines.length ? byColumns : { lines: readLines(text), columns: byColumns.columns };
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
