// Loyverse's CSV reports that fill the daily shift (rulebook 7.1): the
// shift report, the sales summary and the sales by payment type. Each gives
// some of the day's figures; read together (server/modules/intake.js) they
// give the whole shift. Columns are found by Loyverse's own header names.

import { csvCells } from '../lib/csv.js';
import { csvHead, dateParts, headerOf, number, orderOf, r2, toDate } from './loyverse.js';

// Which of these reports a file is: 'shifts', 'summary', 'payments', or ''.
export function shiftReportKind(text) {
  const head = csvHead(text);
  if (/shift number/.test(head) && /expected cash/.test(head)) return 'shifts';
  if (/payment type/.test(head) && /(net|payment) amount/.test(head)) return 'payments';
  if (/^"?date"?,/.test(head) && /gross sales/.test(head) && /net sales/.test(head)) return 'summary';
  return '';
}

const SHIFT_COLUMNS = {
  shift_no: /^shift number$/i,
  opened: /^opened( at)?$/i,
  closed: /^closed( at)?$/i,
  starting_cash: /^starting cash$/i,
  cash_payments: /^cash payments$/i,
  cash_refunds: /^cash refunds$/i,
  paid_in: /^paid in$/i,
  paid_out: /^paid out$/i,
  expected_cash: /^expected cash( amount)?$/i,
  actual_cash: /^actual cash( amount)?$/i,
  difference: /^difference$/i,
  gross_sales: /^gross sales$/i,
  refunds: /^refunds$/i,
  discounts: /^discounts?$/i,
  net_sales: /^net sales$/i,
};
const SUMMARY_COLUMNS = { date: /^date$/i, gross_sales: /^gross sales$/i, refunds: /^refunds$/i, discounts: /^discounts?$/i, net_sales: /^net sales$/i };
const PAYMENT_COLUMNS = { name: /^payment type$/i, amount: /^net amount$/i, paid: /^payment amount$/i, refunded: /^refund amount$/i };
// A payment type's name as one of the shift's splits; another is listed as it is.
const PAY_SPLITS = [['cash', /cash|নগদ/i], ['bkash', /bkash|বিকাশ/i], ['due', /due|credit|বাকি/i], ['card', /card|visa|master|amex|bank|কার্ড/i]];
const SUMS = ['starting_cash', 'cash_payments', 'cash_refunds', 'paid_in', 'paid_out', 'expected_cash', 'actual_cash', 'difference', 'gross_sales', 'refunds', 'discounts', 'net_sales'];

// The rows under a found header, as cells; a "Total" row left out.
function bodyOf(lines, found, first) {
  return lines.slice(found.at + 1).map(csvCells).filter((c) => c.some(Boolean) && !/^total$/i.test(c[first] || ''));
}

// The day a report is for, from its file's name ("…-2026-12-05.csv").
const dayInName = (name) => (/(\d{4}-\d{2}-\d{2})(?!.*\d{4}-\d{2}-\d{2})/.exec(String(name || '')) || [])[1] || '';

// The figures for the daily shift in a Loyverse shift report, sales summary
// or payment types CSV: {report, date, …figures, others: [{name, amount}]}
// for the last day in the file (several shifts that day are added up); null
// for any other file. `name` is the file's name (a payment types report has
// no dates of its own).
export function readShiftCsv(text, { dateOrder = 'auto', name = '' } = {}) {
  const report = shiftReportKind(text);
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (report === 'payments') {
    const found = headerOf(lines, PAYMENT_COLUMNS);
    if (!found || found.col.name === undefined) return null;
    const out = { report, date: dayInName(name), others: [] };
    let total = 0;
    for (const c of bodyOf(lines, found, found.col.name)) {
      const amount = r2(found.col.amount !== undefined ? number(c[found.col.amount]) : number(c[found.col.paid]) - number(c[found.col.refunded]));
      const split = (PAY_SPLITS.find(([, re]) => re.test(c[found.col.name])) || [])[0];
      if (split) out[split] = r2((out[split] || 0) + amount);
      else if (amount) out.others.push({ name: c[found.col.name], amount });
      total += amount;
    }
    return { ...out, net_sales: r2(total) };
  }
  if (report !== 'shifts' && report !== 'summary') return null;
  const found = headerOf(lines, report === 'shifts' ? SHIFT_COLUMNS : SUMMARY_COLUMNS);
  const dateCol = !found ? undefined : report === 'shifts' ? found.col.closed ?? found.col.opened : found.col.date;
  if (dateCol === undefined) return null;
  const cells = bodyOf(lines, found, report === 'shifts' ? found.col.shift_no ?? 0 : dateCol);
  const order = orderOf(cells.map((c) => dateParts(c[dateCol])), dateOrder);
  const dated = cells.map((c) => ({ c, date: toDate(dateParts(c[dateCol]), order) })).filter((x) => x.date);
  const date = dated.map((x) => x.date).sort().pop();
  if (!date) return null;
  const day = dated.filter((x) => x.date === date).map((x) => x.c);
  const out = { report, date, others: [] };
  for (const key of SUMS.filter((k) => found.col[k] !== undefined)) out[key] = r2(day.reduce((s, c) => s + number(c[found.col[key]]), 0));
  if (report === 'shifts') {
    // The drawer's own cash sales; the payment types report says the rest.
    if (out.cash_payments !== undefined) out.cash = r2(out.cash_payments - (out.cash_refunds || 0));
    if (found.col.shift_no !== undefined) out.shift_no = day.map((c) => c[found.col.shift_no]).filter(Boolean).join(', ');
  }
  return out;
}
