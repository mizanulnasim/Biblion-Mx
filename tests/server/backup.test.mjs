// Backups, restore, reset and storage on the real server bundle (rulebook
// 23): the schedule, what is kept, the checksum, restoring (also from a
// downloaded file and from the changed tables), and resetting parts.

import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { setSettings, shop } from './shop.mjs';
import { TABLES } from '../../server/store/tables.js';
import { RESET_KEEPS, RESET_LISTS, RESET_PARTS } from '../../server/modules/backup.js';
import { ACTIONS } from '../../shared/contract/actions.js';

// Dhaka time (UTC+6) as the server's clock.
const at = (s, local) => { s.state.now = Date.parse(`${local}+06:00`); };
const runs = (s) => s.call(s.owner, 'backup.view').data.runs;
const entries = (s) => s.call(s.owner, 'money.list', { offset: 0, limit: 100 }).data.items.length;
const spend = (s, amount) => s.call(s.owner, 'money.save', { kind: 'expense', date: '2026-12-10', amount, account_id: s.ids.cash, category_id: s.ids.milk });
const relogin = (s) => { s.owner = s.call(null, 'auth.login', { username: 'owner', password: 'owner-pass' }).data.data.token; };

test('every table is either cleared by a reset part or kept, and the parts match the action', () => {
  const parted = [...Object.values(RESET_PARTS).flat(), ...Object.values(RESET_LISTS).flat()];
  assert.deepEqual(Object.keys(TABLES).filter((n) => !parted.includes(n) && !RESET_KEEPS.includes(n)), []);
  assert.deepEqual(parted.filter((n) => RESET_KEEPS.includes(n)), []);
  assert.deepEqual(ACTIONS['backup.reset'].schema.parts.of.part.values, Object.keys(RESET_PARTS));
  assert.deepEqual(Object.keys(RESET_LISTS), Object.keys(RESET_PARTS));
});

test('back up now: the data in one checked file; only for those allowed', () => {
  const s = shop();
  assert.equal(s.call(s.manager, 'backup.view').error.code, 'FORBIDDEN');
  const reply = s.call(s.owner, 'backup.now').data;
  assert.equal(reply.status, 'saved');
  const [run] = runs(s);
  assert.deepEqual([run.kind, run.result, run.kept, run.rows > 0, run.checksum.length], ['manual', 'ok', true, true, 64]);
  const file = Object.values(s.state.files).find((f) => f.name === run.name);
  const content = JSON.parse(zlib.gunzipSync(Buffer.from(file.data, 'base64')).toString('utf8'));
  const data = JSON.parse(content.data);
  // Sign-ins are left out; the documents are listed.
  assert.equal(data.tables.Sessions, undefined);
  assert.ok(data.tables.Users.length > 1);
  assert.ok(Array.isArray(data.documents));
});

test('the schedule: monthly (with a restore test), weekly and daily, then the changed tables', () => {
  const s = shop();
  // Friday 11 December, 04:30 in Dhaka: all three are due, one an hour.
  at(s, '2026-12-11T04:30:00');
  for (let i = 0; i < 4; i++) s.server.job();
  assert.deepEqual(runs(s).map((r) => [r.kind, r.result]).reverse(), [['monthly', 'ok'], ['restore_test', 'ok'], ['weekly', 'ok'], ['daily', 'ok']]);
  assert.equal(runs(s).find((r) => r.kind === 'restore_test').missing, 0);
  // Six hours on: only the tables changed since (an entry, the hourly
  // jobs' own), and not again within six hours.
  at(s, '2026-12-11T10:45:00');
  spend(s, 70);
  s.server.job();
  const inc = runs(s)[0];
  assert.equal(inc.kind, 'incremental');
  assert.ok(inc.tables >= 1 && inc.tables < 10);
  at(s, '2026-12-11T12:45:00');
  spend(s, 20);
  s.server.job();
  assert.equal(runs(s).length, 5);
  // The next day's daily backup; with one daily kept, the earlier one is binned.
  setSettings(s, 'backup', { 'backup.keep_daily': 1 });
  at(s, '2026-12-12T02:10:00');
  s.server.job();
  const daily = runs(s).filter((r) => r.kind === 'daily');
  assert.deepEqual(daily.map((r) => r.kept), [true, false]);
});

test('restore: checked, rebuilt, switched; history kept; everyone signs in again', () => {
  const s = shop();
  spend(s, 50);
  s.call(s.owner, 'backup.now');
  const backup = runs(s)[0];
  spend(s, 60);
  assert.equal(entries(s), 2);
  const before = Object.keys(s.state.books).length;
  assert.equal(s.call(s.owner, 'backup.restore', { id: backup.id, reason: 'Testing', confirm: 'restore' }).data.error.fields.confirm.code, 'val.type_word');
  assert.equal(s.call(s.manager, 'backup.restore', { id: backup.id, reason: 'Testing', confirm: 'RESTORE' }).error.code, 'FORBIDDEN');
  const reply = s.call(s.owner, 'backup.restore', { id: backup.id, reason: 'Testing', confirm: 'RESTORE' }).data;
  assert.equal(reply.status, 'saved');
  // Signed out, like everyone.
  assert.equal(s.call(s.owner, 'backup.view').error.code, 'AUTH_REQUIRED');
  assert.equal(s.call(s.manager, 'home.get').error.code, 'AUTH_REQUIRED');
  relogin(s);
  assert.equal(entries(s), 1);
  // New spreadsheets; the old ones stay, and their ids are kept.
  assert.equal(Object.keys(s.state.books).length, before + 6);
  assert.ok(s.state.props.PREV_DB_ID_accounts);
  assert.notEqual(s.state.props.PREV_DB_ID_accounts, s.state.props.DB_ID_accounts);
  // The backup list carried over, with the one taken first and the restore.
  assert.deepEqual(runs(s).slice(0, 3).map((r) => r.kind), ['restore', 'before', 'manual']);
  assert.equal(runs(s)[0].note, 'Testing');
  // The activity log still has the entry made after the backup.
  const log = s.call(s.owner, 'audit.list', { offset: 0, limit: 100 }).data.items;
  assert.ok(log.some((e) => e.table_name === 'Transactions' && e.after && e.after.amount === 60));
  // The app works on the new spreadsheets.
  assert.equal(spend(s, 30).data.status, 'saved');
  assert.equal(entries(s), 2);
});

test('restore from a downloaded file; a changed file is refused', () => {
  const s = shop();
  s.call(s.owner, 'backup.now');
  const id = runs(s)[0].id;
  assert.equal(s.call(s.manager, 'backup.download', { id }).error.code, 'FORBIDDEN');
  const got = s.call(s.owner, 'backup.download', { id }).data.data;
  assert.match(got.name, /^biblion-manual-\d{12}\.json\.gz$/);
  const content = JSON.parse(zlib.gunzipSync(Buffer.from(got.data, 'base64')).toString('utf8'));
  const edited = zlib.gzipSync(JSON.stringify({ ...content, data: content.data.replace('Rahim', 'Rahman') })).toString('base64');
  assert.equal(s.call(s.owner, 'backup.restore', { file: edited, reason: 'Testing', confirm: 'RESTORE' }).data.error.fields.file.code, 'val.backup_damaged');
  assert.equal(s.call(s.owner, 'backup.restore', { file: 'bm90IGEgYmFja3Vw', reason: 'Testing', confirm: 'RESTORE' }).data.error.fields.file.code, 'val.backup_damaged');
  spend(s, 80);
  assert.equal(s.call(s.owner, 'backup.restore', { file: got.data, reason: 'From the copy', confirm: 'RESTORE' }).data.status, 'saved');
  relogin(s);
  assert.equal(entries(s), 0);
});

test('restoring changed tables lays them over the whole backup they started from', () => {
  const s = shop();
  at(s, '2026-12-11T04:30:00');
  for (let i = 0; i < 3; i++) s.server.job();
  at(s, '2026-12-11T11:00:00');
  spend(s, 40);
  s.server.job();
  const inc = runs(s)[0];
  assert.equal(inc.kind, 'incremental');
  spend(s, 90);
  assert.equal(s.call(s.owner, 'backup.restore', { id: inc.id, reason: 'Back to 11:00', confirm: 'RESTORE' }).data.status, 'saved');
  relogin(s);
  assert.equal(entries(s), 1);
});

test('reset clears the chosen parts\' records and keeps their lists; owners stay signed in', () => {
  const s = shop();
  spend(s, 25);
  const accounts = s.call(s.owner, 'setup.money').data.accounts.length;
  assert.equal(s.call(s.owner, 'backup.reset', { parts: [{ part: 'money' }], confirm: 'RESET' }).data.status, 'saved');
  assert.equal(entries(s), 0);
  assert.equal(s.call(s.owner, 'setup.money').data.accounts.length, accounts);
  assert.deepEqual(runs(s).slice(0, 2).map((r) => r.kind), ['reset', 'before']);
  assert.equal(s.call(s.owner, 'backup.reset', { parts: [], confirm: 'RESET' }).data.error.fields.parts.code, 'val.required');
  // With their lists: the categories go too; the accounts always stay.
  assert.ok(s.call(s.owner, 'setup.money').data.categories.length > 0);
  assert.equal(s.call(s.owner, 'backup.reset', { parts: [{ part: 'money' }], lists: true, confirm: 'RESET' }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'setup.money').data.categories.length, 0);
  assert.equal(s.call(s.owner, 'setup.money').data.accounts.length, accounts);
});

test('storage: each spreadsheet\'s cells and Drive; grids trimmed each month', () => {
  const s = shop();
  const checked = s.call(s.owner, 'backup.storage').data.data;
  assert.equal(checked.sheets.length, 6);
  assert.ok(checked.sheets.every((g) => g.used <= g.cells));
  at(s, '2026-12-11T05:00:00');
  assert.equal(s.server.job().storage, 1);
  assert.equal(s.server.job().storage, 0);
  const trimmed = s.call(s.owner, 'backup.view').data.storage;
  const core = (x) => x.sheets.find((g) => g.group === 'core');
  assert.ok(core(trimmed).freed > 0);
  assert.ok(core(trimmed).cells < core(checked).cells);
  // The app still writes after the trim (the grid grows again).
  assert.equal(spend(s, 10).data.status, 'saved');
});

test('activity older than two years moves to a checked file on Drive, still searchable', () => {
  const s = shop();
  const before = s.call(s.owner, 'audit.list', { offset: 0, limit: 25 }).data.total;
  assert.ok(before > 10);
  // Two years and more later: the job moves the old entries, once a month.
  s.state.now = Date.parse('2029-01-15T10:00:00+06:00');
  const moved = s.server.job().audit_archive;
  assert.equal(moved, before);
  assert.equal(s.server.job().audit_archive, 0);
  // Sign-ins have long expired by then.
  relogin(s);
  const [archive] = s.call(s.owner, 'audit.archives').data;
  assert.equal(archive.rows, before);
  // The log keeps only what came after (the archive's own record among them).
  const now = s.call(s.owner, 'audit.list', { offset: 0, limit: 100 }).data;
  assert.ok(now.items.every((a) => a.at >= '2029-01-01'));
  // The archive opens and searches like the log.
  const old = s.call(s.owner, 'audit.list', { offset: 0, limit: 25, archive: archive.id }).data;
  assert.equal(old.total, before);
  const found = s.call(s.owner, 'audit.list', { offset: 0, limit: 25, archive: archive.id, q: 'setup.contact.save' }).data;
  assert.ok(found.total >= 1 && found.items.every((a) => a.action === 'setup.contact.save'));
  // A changed file is refused.
  const file = Object.values(s.state.files).find((f) => f.name.startsWith('activity-'));
  const content = JSON.parse(zlib.gunzipSync(Buffer.from(file.data, 'base64')).toString('utf8'));
  file.data = zlib.gzipSync(JSON.stringify({ ...content, data: content.data.replace('Owner', 'Someone') })).toString('base64');
  assert.equal(s.call(s.owner, 'audit.list', { offset: 0, limit: 25, archive: archive.id }).error.fields.archive.code, 'val.archive_damaged');
});

test('a closed year moves to its archive; figures stay as they were; waiting rows stay live; Excel of the year', () => {
  const s = shop();
  s.call(s.owner, 'start.date.save', { start_date: '2025-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  const at = (date, amount, more = {}) => s.call(s.owner, 'money.save', { kind: 'expense', date, amount, account_id: s.ids.cash, category_id: s.ids.milk, note: `Milk ${amount}`, ...more }).data;
  at('2025-03-10', 120);
  at('2025-07-02', 130);
  // A manager's entry waiting for a shareholder stays live.
  const waiting = s.call(s.manager, 'money.save', { kind: 'expense', date: '2025-08-01', amount: 5000, account_id: s.ids.cash, category_id: s.ids.rent }).data;
  at('2026-02-01', 140);
  for (let m = 1; m <= 12; m++) assert.equal(s.call(s.owner, 'month.close', { month: `2025-${String(m).padStart(2, '0')}`, skip_reason: 'Test' }).data.status, 'saved');
  const balance = () => s.call(s.owner, 'money.boot').data.accounts.find((a) => a.id === s.ids.cash).balance;
  const before = { balance: balance(), total: s.call(s.owner, 'money.list', { offset: 0, limit: 100 }).data.total };
  const liveRows = () => Object.values(s.state.books).find((b) => b.sheets.Transactions).sheets.Transactions.cells.filter((r) => r && r.some((v) => v !== '' && v !== undefined)).length;
  const liveBefore = liveRows();
  assert.equal(s.server.job().year_archive, 1);
  assert.ok(liveRows() < liveBefore);
  // Everything reads as before.
  assert.equal(balance(), before.balance);
  assert.equal(s.call(s.owner, 'money.list', { offset: 0, limit: 100 }).data.total, before.total);
  assert.equal(s.call(s.owner, 'money.get', { id: waiting.record_id }).data.entry.approval, 'waiting');
  const [year] = s.call(s.owner, 'archive.years').data;
  assert.equal(year.year, 2025);
  assert.ok(year.rows >= 2);
  const xl = s.call(s.owner, 'archive.download', { year: 2025 }).data;
  assert.equal(xl.name, 'Biblion 2025.xlsx');
  assert.equal(Buffer.from(xl.data, 'base64').subarray(0, 2).toString(), 'PK');
  // Not again the same day, nor for a year not closed.
  assert.equal(s.server.job().year_archive, 0);
  // A partial reset is refused once a year is archived.
  assert.equal(s.call(s.owner, 'backup.reset', { parts: [{ part: 'money' }], confirm: 'RESET' }).data.error.fields.parts.code, 'val.reset_archived');
});
