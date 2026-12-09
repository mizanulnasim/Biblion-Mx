// The yearly archive (rulebook 23.4) and what moves with a closed year:
// café batches used up before it ended, its activity log and its ended
// sign-ins. Every café count and expiry list reads as before.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const at = (s, local) => { s.state.now = Date.parse(`${local}+06:00`); };
// The ids of a table's rows still in the live sheet.
const liveIds = (s, table) => {
  const { cells } = Object.values(s.state.books).find((b) => b.sheets[table]).sheets[table];
  const col = cells[0].indexOf('id');
  return cells.slice(1).filter((r) => r && r[col]).map((r) => r[col]);
};

function closedYear() {
  const s = shop();
  s.call(s.owner, 'start.date.save', { start_date: '2025-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  setSettings(s, 'cafe', { 'cafe.expiry_warn_days': 30 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  return s;
}

const closeYear = (s) => {
  for (let m = 1; m <= 12; m++) assert.equal(s.call(s.owner, 'month.close', { month: `2025-${String(m).padStart(2, '0')}`, skip_reason: 'Test' }).data.status, 'saved');
};

test('café batches used up in a closed year move with it; counts and the expiry list read the same', () => {
  const s = closedYear();
  const vendor = s.call(s.owner, 'setup.supplier.save', { status: 'active', kind: 'vendor', name: 'Shishir Milk' }).data.record_id;
  const milk = s.call(s.owner, 'cafe.item.save', { name: 'Milk', kind: 'stock', unit: 'L', status: 'active' }).data.record_id;
  const buy = (date, qty, expiry, item = milk) => s.call(s.owner, 'money.save', { kind: 'vendor_purchase_paid', date, amount: qty * 100, account_id: s.ids.cash, party_id: vendor, items: [{ item_id: item, qty, rate: 100, expiry }] }).data;
  const count = (date, counted, item = milk) => assert.equal(s.call(s.owner, 'cafe.count.save', { date, lines: [{ item_id: item, counted }] }).data.status, 'saved');
  count('2025-11-01', 0);
  buy('2025-11-02', 10, '2025-11-20');
  count('2025-11-10', 4);
  buy('2025-11-15', 8, '2026-03-01');
  count('2025-11-25', 2);
  buy('2025-12-20', 5, '2026-01-10');
  count('2025-12-28', 3);
  // In after the year's last count: stays, though the year is closed.
  buy('2025-12-30', 6, '2026-02-01');
  // A purchase later cancelled brings no stock, and stays where it is.
  const cancelled = buy('2025-12-05', 4, '2025-12-15');
  s.call(s.owner, 'money.cancel', { id: cancelled.record_id, reason: 'Wrong vendor' });
  count('2026-01-05', 9);
  closeYear(s);
  at(s, '2026-02-15T12:00:00');
  const figures = () => JSON.stringify({
    counts: ['2025-11-25', '2025-12-28', '2026-01-05', '2026-02-14'].map((date) => s.call(s.owner, 'cafe.count.get', { date }).data),
    expiry: s.call(s.owner, 'cafe.expiry').data,
    items: s.call(s.owner, 'cafe.items').data.items.map((i) => [i.name, i.on_hand, i.forecast]),
  }, (key, value) => (key === 'version' || key === 'updated_at' ? undefined : value));
  const before = figures();
  const batches = liveIds(s, 'Cafe_Batches');
  assert.equal(batches.length, 5);
  assert.equal(s.server.job().year_archive, 1);
  // The two the year's counts used up (10 and 5) left; the half-used one,
  // the one in after the last count and the cancelled one stay.
  assert.equal(liveIds(s, 'Cafe_Batches').length, 3);
  assert.equal(figures(), before);
  s.state.props.CACHE_OFF = '1';
  assert.equal(figures(), before);
  delete s.state.props.CACHE_OFF;
  assert.ok(JSON.parse(before).expiry.items.length >= 2);
  // A count after the archive carries on from what is left.
  count('2026-02-14', 5);
  const line = s.call(s.owner, 'cafe.count.get', { date: '2026-02-14' }).data.lines[0];
  assert.deepEqual([line.before, line.received, line.used], [9, 0, 4]);
  const left = s.call(s.owner, 'cafe.expiry').data.items.map((i) => [i.expiry_date, i.left]);
  // 24 taken in all: 15 from the archived batches, then 6 of February's and 3 of March's.
  assert.deepEqual(left, [['2026-03-01', 5]]);
});

test('a closed year\'s activity log and ended sign-ins move with it; the activity still opens', () => {
  const s = closedYear();
  at(s, '2025-05-04T10:00:00');
  const old = s.call(null, 'auth.login', { username: 'manager', password: 'manager-pass' }).data.data.token;
  s.call(old, 'auth.logout');
  s.call(s.owner, 'money.save', { kind: 'expense', date: '2025-05-04', amount: 120, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Milk for May' });
  at(s, '2025-12-31T23:30:00');
  s.call(s.owner, 'money.save', { kind: 'expense', date: '2025-12-31', amount: 90, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Milk on the last night' });
  at(s, '2026-01-01T00:30:00');
  s.call(s.owner, 'money.save', { kind: 'income', date: '2026-01-01', amount: 500, account_id: s.ids.cash });
  closeYear(s);
  at(s, '2026-02-15T12:00:00');
  const sessions = liveIds(s, 'Sessions').length;
  // The whole live log, page by page.
  const log = () => {
    const out = [];
    for (let offset = 0; offset === out.length; offset += 100) out.push(...s.call(s.owner, 'audit.list', { offset, limit: 100 }).data.items);
    return out;
  };
  const year = log().filter((a) => a.at < '2025-12-31T18:00:00.000Z').length;
  assert.equal(year, 3);
  assert.equal(s.server.job().year_archive, 1);
  // The live log keeps only what came after the year's last day.
  assert.ok(log().every((a) => a.at >= '2025-12-31T18:00:00.000Z'));
  assert.ok(log().some((a) => a.at.startsWith('2025-12-31T18:30')));
  // The year's activity is an archive of its own, opened and searched like the log.
  const archive = s.call(s.owner, 'audit.archives').data.find((a) => a.to < '2025-12-31T18:00:00.000Z');
  assert.equal(archive.rows, year);
  const found = s.call(s.owner, 'audit.list', { offset: 0, limit: 25, archive: archive.id, q: 'money.save' }).data;
  assert.equal(found.total, 2);
  // The ended sign-in left; the live ones stay and still work, and no token went with it.
  assert.equal(liveIds(s, 'Sessions').length, sessions - 1);
  assert.ok(!s.call(s.manager, 'notify.count').error);
  const [closed] = s.call(s.owner, 'archive.years').data;
  assert.equal(closed.year, 2025);
  const file = Object.values(s.state.books).find((b) => b.name === 'Biblion archive · 2025');
  assert.ok(file.sheets.Audit_Log && file.sheets.Sessions);
  assert.equal(file.sheets.Sessions.cells[0].includes('token_hash'), false);
  // The year's Excel has its activity too.
  const xl = Buffer.from(s.call(s.owner, 'archive.download', { year: 2025 }).data.data, 'base64').toString('latin1');
  assert.match(xl, /Audit_Log/);
});
