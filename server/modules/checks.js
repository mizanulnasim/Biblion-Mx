// The data check and the nightly check (rulebook M38, M39).
//
// The data check, over a range of dates: broken links (an entry naming an
// account, category, person, loan or file that doesn't exist), figures that
// don't add up (a shift's parts and its sales, a delivery's lines and its
// total) and missing pieces (a day the shop was open with no shift). It is
// also a month-closing step.
//
// The nightly check (01:00–06:00, once a night, or "Check now"): the data
// check over the last 60 days, possible duplicates in them, money accounts
// and book stock below zero, and entries waiting more than a day.
// Shareholders are told only when something is found.

import { TABLES } from '../store/tables.js';
import { saved } from '../../shared/contract/reply.js';
import { roleById } from '../../shared/schema/permissions.js';
import { KINDS, shortOverNow } from '../../shared/money/kinds.js';
import { drawerBefore, ledger, stockTotals } from '../kernel/ledger.js';
import { keyed } from '../../shared/books/stock.js';
import { findDuplicates } from '../../shared/rules/duplicates.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays, datesBetween } from '../../shared/hr/plan.js';
import { setting } from '../kernel/settings.js';
import { notify } from '../kernel/notify.js';

const DAYS_BACK = 60;
const DAY_MS = 86400000;
// Money, in whole Taka (owner's choice).
const round = (n) => Math.round(n);
const counts = (e) => e.status === 'active';
const item = (code, params = {}, link = '') => ({ code, params, link });

// The tables an entry's references point into.
const REFS = [['account_id', 'Money_Accounts'], ['to_account_id', 'Money_Accounts'], ['category_id', 'Expense_Categories']];
const PARTY = { contact: 'Due_Contacts', shareholder: 'Shareholders', vendor: 'Suppliers', publisher: 'Suppliers', staff: 'Staff' };

export function dataCheck(db, from, to) {
  const out = [];
  const entries = db.since('Transactions', from).filter((e) => counts(e) && e.date >= from && e.date <= to);
  for (const e of entries) {
    const broken = (field) => out.push(item('chk.broken_link', { id: e.id, field }, `/money?q=${e.id}`));
    for (const [field, table] of REFS) if (e[field] && !db.get(table, e[field])) broken(field);
    const party = PARTY[KINDS[e.kind].party];
    if (e.party_id && party && !db.get(party, e.party_id)) broken('party_id');
    if (e.file_id && !db.get('Files', e.file_id)) broken('file_id');
    if (e.details && e.details.loan_id && !db.get('Loans', e.details.loan_id)) broken('loan_id');
    if (e.kind === 'daily_shift') {
      const d = e.details;
      const parts = round(d.cash + d.bkash + d.card + d.dues.reduce((t, x) => t + x.amount, 0));
      if (parts !== e.amount) out.push(item('chk.shift_split', { date: { d: e.date } }, `/daily?date=${e.date}`));
      // A drawer entry dated on or before the day came in after the shift.
      const drawer = db.get('Money_Accounts', e.account_id);
      const now = drawer ? shortOverNow(e, drawerBefore(db, drawer, e.date)) : d.short_over;
      if (now !== d.short_over) out.push(item('chk.shift_stale', { date: { d: e.date }, kept: { m: d.short_over }, now: { m: now } }, `/daily?date=${e.date}`));
    }
  }
  for (const v of db.since('Deliveries', from).filter((x) => x.date >= from && x.date <= to && x.status !== 'waiting' && x.status !== 'rejected')) {
    const lines = round(v.lines.reduce((t, l) => t + (l.accepted - (l.damaged_action === 'keep_lower' ? l.damaged : 0)) * l.unit_cost + (l.damaged_action === 'keep_lower' ? l.damaged * l.damaged_cost : 0), 0));
    if (lines !== v.total_cost) out.push(item('chk.delivery_total', { id: v.id }, '/books'));
  }
  // Days the shop was open with no shift, from the start date.
  const start = setting(db, 'accounting.start_date') || from;
  const open = new Set(setting(db, 'org.open_days').map(Number));
  const shifts = new Set(entries.filter((e) => e.kind === 'daily_shift').map((e) => e.date));
  const yesterday = addDays(dhakaDate(db.now.getTime()), -1);
  const last = to < yesterday ? to : yesterday;
  const missing = last >= from ? datesBetween(from > start ? from : start, last).filter((date) => open.has(new Date(`${date}T00:00:00Z`).getUTCDay()) && !shifts.has(date)) : [];
  // One line for them all: how many, the first and the last.
  if (missing.length) out.push(item('chk.no_shift', { count: missing.length, first: { d: missing[0] }, last: { d: missing[missing.length - 1] } }, `/daily?date=${missing[0]}`));
  return out;
}

// The tables whose figures feed balances, costs and pay.
const NUMBER_TABLES = ['Transactions', 'Stock_Movements', 'Deliveries', 'Cafe_Batches', 'Cafe_Counts', 'Payslips', 'Money_Accounts', 'Shareholders', 'Staff'];

function nightly(db) {
  const today = dhakaDate(db.now.getTime());
  const from = addDays(today, -DAYS_BACK);
  const out = dataCheck(db, from, today);
  // Possible duplicates: each entry against those before it.
  const recent = db.since('Transactions', from).filter((e) => counts(e) && e.date >= from).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const seen = new Set();
  recent.forEach((e, i) => {
    for (const w of findDuplicates(e, recent.slice(0, i))) {
      for (const other of w.existing) {
        const key = [other, e.id].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(item('chk.duplicate', { id: e.id, other }, `/money?q=${e.id}`));
      }
    }
  });
  // Entries still waiting stay in the open years.
  const all = db.live('Transactions').filter(counts);
  const sums = ledger(db);
  for (const a of db.all('Money_Accounts').filter((x) => x.status === 'active')) {
    const balance = round((a.opening || 0) + (sums[`c|${a.id}`] || 0));
    if (balance < 0) out.push(item('chk.balance_below', { name: a.name, amount: { m: balance } }, '/money'));
  }
  // A figure typed over by hand in the sheet that is no longer a number
  // would silently spoil every total it is in.
  for (const table of NUMBER_TABLES) {
    const columns = TABLES[table].columns.filter((c) => c.endsWith(':n')).map((c) => c.slice(0, -2));
    for (const row of db.all(table)) {
      const bad = columns.find((c) => Number.isNaN(row[c]));
      if (bad) out.push(item('chk.not_number', { table, id: row.id, column: bad }, ''));
    }
  }
  const stock = new Map(keyed(stockTotals(db), 'q'));
  for (const [id, qty] of stock) if (qty < 0) out.push(item('chk.stock_below', { title: (db.get('Books', id) || {}).title || id, qty }, '/books'));
  const late = db.since('Stock_Movements', from).filter((m) => m.status === 'active' && m.kind === 'sale' && m.late && m.date >= from).length;
  if (late) out.push(item('chk.late_sales', { count: late }, '/books'));
  const old = all.filter((e) => e.approval === 'waiting' && db.now.getTime() - Date.parse(e.created_at) > DAY_MS).length;
  if (old) out.push(item('chk.waiting_long', { count: old }, '/money?state=waiting'));
  return out;
}

// Runs the nightly check, keeps what it found, and tells shareholders when
// there is something.
function runCheck(db, by) {
  const today = dhakaDate(db.now.getTime());
  const items = nightly(db);
  db.insert('Night_Checks', { date: today, items, ran_at: db.nowIso, by });
  if (items.length) {
    for (const u of db.all('Users').filter((x) => x.status === 'active' && (roleById(x.role_id) || { level: 0 }).level === 3)) {
      notify(db, u.id, { area: 'accounts', key: `night:${today}:${db.nowIso}`, series: 'night:', text: { t: 'ntf.night_found', p: { count: items.length } }, link: '/dashboard' });
    }
  }
  return items;
}

// The hourly job: once a night, between 01:00 and 06:00 in Dhaka.
export function nightlyCheck(db) {
  const hour = Number(new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(11, 13));
  const today = dhakaDate(db.now.getTime());
  if (hour < 1 || hour >= 6 || db.all('Night_Checks').some((c) => c.date === today && c.by === 'SYSTEM')) return 0;
  return runCheck(db, 'SYSTEM').length;
}

// The last check run (null before the first).
export const lastCheck = (db) => db.all('Night_Checks').sort((a, b) => (a.ran_at < b.ran_at ? 1 : -1))[0] || null;

// The colour family of a finding (shared/lists/order.js): most are about
// money; `other` is a figure in the sheet that belongs to none.
const FINDING = { 'chk.stock_below': 'stock', 'chk.late_sales': 'stock', 'chk.delivery_total': 'buying', 'chk.not_number': 'other' };
export const findingType = (code) => FINDING[code] || 'money';

export const CHECK_HANDLERS = {
  'checks.view': (ctx) => {
    const c = lastCheck(ctx.db);
    return c ? { ran_at: c.ran_at, items: c.items.map((i) => ({ ...i, type: findingType(i.code) })) } : null;
  },
  'checks.run': (ctx) => {
    runCheck(ctx.db, ctx.user.id);
    return saved('checks');
  },
};
