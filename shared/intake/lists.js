// Reading lists and cards (rulebook 14.4): a shopping list or our own
// order list (a name and how many on each line), a membership or loyalty
// card (its number, the customer's name and mobile), and the members
// ledger (a member a line). What is read is only a start: everything is
// checked on the check screen.

import { latinDigits } from '../lib/digits.js';
import { findDate } from './extract.js';

const UNITS = 'kg|g|gm|gram|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|packet|pkt|box|bottle|dozen|doz|কেজি|গ্রাম|লিটার|পিস|প্যাকেট|বোতল|ডজন|টি|টা';
const QTY = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNITS})?(?![\\p{L}\\p{M}])`, 'iu');
const MOBILE = /(?:\+?88)?0?1[3-9]\d{2}[-\s]?\d{6}/;

const clean = (line) => latinDigits(line).replace(/^\s*(?:\d{1,3}[.)\-:]\s+|[-•*·]\s*)/, '').trim();

// [{name, qty, unit}] from a list a line each ("Milk 10 L", "২. চিনি ২ কেজি",
// "1 Padma Nadir Majhi … 5 978…"): ISBNs and phone numbers aren't quantities;
// the last number on the line is how many (1 when there is none).
export function readListLines(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    let line = clean(raw).replace(/\b97[89][\d-]{10,14}\b|\b\d{9}[\dX]\b/g, '').replace(MOBILE, '').trim();
    if (!/[\p{L}\p{M}]{2,}/u.test(line) || /total|সর্বমোট|date|তারিখ|^sl\b|^title\b|\blist\b|তালিকা/i.test(line)) continue;
    let qty = 1;
    let unit = '';
    const all = [...line.matchAll(new RegExp(QTY.source, 'giu'))];
    const last = all[all.length - 1];
    if (last && Number(last[1]) > 0 && Number(last[1]) < 10000) {
      qty = Number(last[1]);
      unit = (last[2] || '').toLowerCase();
      line = (line.slice(0, last.index) + line.slice(last.index + last[0].length)).trim();
      // A row number before the name, when the line has its own quantity.
      if (all.length > 1 && all[0].index === 0) line = line.replace(/^\d{1,3}\s+/, '');
    }
    const name = line.replace(/\s+[x×]$/i, '').replace(/[,:;\-–]+$/, '').replace(/\s{2,}/g, ' ').trim();
    if (name.length >= 2) out.push({ name, qty, unit, counted: Boolean(last) });
  }
  // Headings above the first line with a number (a shop's or publisher's
  // name, "Requisition") aren't items.
  const first = out.findIndex((l) => l.counted);
  return out.slice(Math.max(first, 0)).map(({ counted: _c, ...l }) => l);
}

// The 11-digit mobile in a piece of text, or ''.
function mobileIn(text) {
  const m = MOBILE.exec(latinDigits(String(text || '')));
  if (!m) return '';
  const digits = m[0].replace(/\D/g, '').replace(/^88/, '');
  return digits.length === 10 ? `0${digits}` : digits;
}

// A card: {number (its paper number), name, mobile, date}.
export function readCard(text) {
  const t = latinDigits(String(text || ''));
  const number = /(?:card|member(?:ship)?|no|নং|নম্বর|সদস্য)\s*(?:no\.?|number|#|:)?\s*[:#.]?\s*(\d{1,6})\b/i.exec(t);
  const name = /(?:name|নাম)\s*[:：-]\s*([^\n\d]{2,60})/i.exec(t);
  return { number: number ? Number(number[1]) : null, name: name ? name[1].trim() : '', mobile: mobileIn(t), date: findDate(t) || '' };
}

// The members ledger: a member a line, with a mobile; the card number is
// the line's last short number, the name what is left in letters.
export function readLedger(text) {
  const rows = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = latinDigits(raw);
    const mobile = mobileIn(line);
    if (!mobile) continue;
    const rest = line.replace(MOBILE, ' ');
    const date = findDate(rest) || '';
    // The last short number, not the row number at the start of the line.
    const numbers = [...rest.replace(/\d{1,4}[./-]\d{1,2}[./-]\d{2,4}/g, ' ').matchAll(/(?:^|\s)(\d{1,6})(?=\s|[.,)]|$)/g)]
      .filter((m) => m.index > 0);
    const number = numbers[numbers.length - 1];
    const name = rest.replace(/\d{1,4}[./-]\d{1,2}[./-]\d{2,4}/g, ' ').replace(/[\d,.;:|()#-]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    rows.push({ name, mobile, number: number ? Number(number[1]) : null, issued_on: date });
  }
  return rows;
}
