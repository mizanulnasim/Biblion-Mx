// Backups, restore, reset and storage (rulebook section 23).
//
// A backup is one compressed file of the data only: every table of every
// spreadsheet (sign-ins left out), with a checksum, and the list of every
// document kept on Drive. The files are in the private Backups folder;
// each run is a row of Backup_Runs.
//
// - Every few hours the tables changed since the last backup (kept two
//   days); daily, weekly and monthly whole backups (the monthly one then
//   rebuilt as a test); one before every restore or reset; and on demand.
// - Restore: the chosen backup's checksum is checked, new spreadsheets are
//   built from it, read back and compared, and only then does the app
//   switch to them. The old ones stay in Drive (their ids kept). The
//   activity log, backup list and operation ids carry over; sign-ins
//   don't, so everyone signs in again.
// - Reset: the records of the chosen parts are cleared the same way (new
//   spreadsheets without them); their setup lists stay.
// - Storage: what each spreadsheet's grid and Drive use, checked monthly,
//   when the grids are trimmed.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { BASE_COLUMNS, TABLES } from '../store/tables.js';
import { GROUP_NAMES, cellText } from '../store/db.js';
import {
  allProps, driveUsage, fileBytes, fileState, folderFor, getProp, gunzipText, gzipText, base64ToBytes, bytesToBase64,
  saveFile, setProp, setProps, sha256Hex, sheetGrids, sheetSizes, spreadsheetOf, trashFile, trimSheets, utf8Bytes, uuid,
} from '../platform.js';
import { allRoles } from '../../shared/schema/permissions.js';
import { setting } from '../kernel/settings.js';
import { alertOwners } from '../kernel/notify.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

const HOUR = 3600000;
// Dhaka time, for the schedule and file names.
const local = (ms) => new Date(ms + 6 * HOUR);
const localDay = (iso) => local(Date.parse(iso)).toISOString().slice(0, 10);

// Kinds that hold every table (an incremental one only what changed).
const WHOLE = ['daily', 'weekly', 'monthly', 'before', 'manual'];
const KEEP_SETTING = { daily: 'backup.keep_daily', weekly: 'backup.keep_weekly', monthly: 'backup.keep_monthly' };
const KEEP_FIXED = { before: 10, manual: 10 };
const INCREMENTAL_DAYS = 2;

// Never in a backup: sign-ins, and the punch devices' keys (owner's
// choice: a stolen copy can't sign punches; after a restore each device
// is set up again).
const LEFT_OUT = ['Sessions', 'Device_Codes', 'Trusted_Devices'];
const KEYS_LEFT_OUT = { Punch_Devices: ['secret'] };
function withoutKeys(tables) {
  const out = { ...tables };
  for (const [name, columns] of Object.entries(KEYS_LEFT_OUT)) {
    const [head, ...rows] = out[name] || [];
    if (!head) continue;
    const blank = new Set(columns.map((c) => head.indexOf(c)));
    out[name] = [head, ...rows.map((r) => r.map((v, i) => (blank.has(i) ? '' : v)))];
  }
  return out;
}
// Carried from the data as it is into a restore: the history of what was
// done, the backup list and the operation ids (so nothing sent before is
// applied twice).
const CARRIED = ['Audit_Log', 'Audit_Archives', 'Backup_Runs', 'Ops'];

// The parts a reset clears: each part's records. Its setup lists stay
// (accounts, categories, vendors, titles, café items, staff, shifts …), as
// do users, roles, settings, sign-ins and the history above.
export const RESET_PARTS = Object.freeze({
  money: ['Transactions', 'Expense_Claims', 'Month_Closings', 'Day_Closings', 'Report_Prints', 'Share_Changes', 'Buyouts', 'Loans'],
  books: ['Deliveries', 'Stock_Movements', 'Requisitions', 'Special_Orders', 'Stock_Takes', 'Stock_Take_Counts'],
  cafe: ['Cafe_Counts', 'Cafe_Batches', 'Cafe_Orders', 'Forecast_Events'],
  customers: ['Promotions', 'Member_Cards', 'Free_Drinks', 'Customer_Exports', 'Shop_Events', 'Event_Registrations', 'Bookings'],
  staff: [
    'Punches', 'Attendance_Fixes', 'Rota', 'Rota_Requests', 'Leaves', 'Leave_Adjustments', 'Payslips', 'Salary_Changes', 'Pay_Openings',
    'Tasks', 'Stars_Months', 'Detail_Changes', 'Doc_Reads', 'Reviews', 'Staff_Records', 'Incidents', 'Trainings', 'Applicants',
    'Onboarding', 'Separations', 'Letters', 'Days_Owed', 'Advance_Requests',
  ],
  other: ['Notifications', 'Mail_Outbox', 'Night_Checks', 'Intake_Docs', 'Checklist_Ticks', 'Year_Archives'],
});

// Each part's setup lists, cleared too when asked (owner's choice).
export const RESET_LISTS = Object.freeze({
  money: ['Expense_Categories', 'Due_Contacts', 'Suppliers', 'Recurring_Expenses'],
  books: ['Books'],
  cafe: ['Cafe_Items'],
  customers: ['Customers', 'Event_Types', 'Event_Partners'],
  staff: [
    'Staff', 'Punch_Devices', 'Shifts', 'Unavailable', 'Holidays', 'Leave_Types', 'Task_Templates', 'Teams', 'Docs',
    'Departments', 'Designations', 'Employment_Types', 'Assets', 'Vacancies', 'Doc_Categories',
  ],
  other: ['Task_Categories'],
});

// Never cleared: sign-ins and history; users, roles, settings and
// documents; the money accounts (exactly one cash drawer is needed) and
// the shareholders with their shares (owners' sign-ins point to them).
export const RESET_KEEPS = Object.freeze([
  ...LEFT_OUT, ...CARRIED, 'Users', 'Roles', 'Settings', 'Files', 'Money_Accounts', 'Shareholders', 'Share_History',
]);

const groups = () => Object.keys(GROUP_NAMES);
const groupIds = () => Object.fromEntries(groups().map((g) => [g, getProp(`DB_ID_${g}`)]).filter(([, id]) => id));

// ---- Reading and writing the data ------------------------------------------

// Every table as its grid (the header row, then the rows), straight from
// the sheets.
function readTables(db, leftOut = LEFT_OUT) {
  db.flush();
  const tables = {};
  for (const id of Object.values(groupIds())) {
    for (const [name, grid] of Object.entries(sheetGrids(id))) {
      if (TABLES[name] && !leftOut.includes(name)) tables[name] = grid;
    }
  }
  return tables;
}

// What a grid holds, as text: how a written grid is compared with what
// was read back.
const sameText = (grid) => JSON.stringify(grid.map((row) => row.map((v) => String(v))));
const rowCount = (tables) => Object.values(tables).reduce((n, g) => n + Math.max(g.length - 1, 0), 0);

// The documents kept on Drive (not binned with their record).
const BINNED = ['set_aside', 'discarded', 'removed'];
const documentsOf = (db) => db.all('Files').filter((f) => f.drive_id && !BINNED.includes(f.status)).map((f) => ({ id: f.drive_id, name: f.name, checksum: f.checksum }));

// New spreadsheets holding these tables; each is read back and compared.
// Returns {ids: {group: id}, ok}.
// A new spreadsheet holding these tables (name → grid), each read back
// and compared. Returns {id, ok}.
export function writeTables(title, tables) {
  const sheets = {};
  const wanted = {};
  for (const [name, grid] of Object.entries(tables)) {
    if (!grid.length) continue;
    const header = grid[0].map(String);
    const types = Object.fromEntries([...BASE_COLUMNS, ...TABLES[name].columns].map((c) => c.split(':')).map(([n, t = 's']) => [n, t]));
    const plain = grid.map((row) => header.map((_, c) => (c < row.length ? row[c] : '')));
    wanted[name] = plain;
    sheets[name] = { values: plain.map((row, i) => (i ? row.map((v) => (typeof v === 'string' ? cellText(v) : v)) : row)), formats: header.map((n) => (types[n] === 'n' ? 'General' : '@')) };
  }
  const id = spreadsheetOf(title, sheets);
  const back = sheetGrids(id);
  return { id, ok: Object.keys(sheets).every((name) => sameText(back[name] || []) === sameText(wanted[name])) };
}

const binAll = (ids) => Object.values(ids).forEach((id) => trashFile(id, true));

// If Google fails half-way, what was made so far goes to the bin: those
// copies hold every table and sit outside the private folder.
function build(tables, label) {
  const ids = {};
  let ok = true;
  try {
    for (const group of groups()) {
      const mine = Object.fromEntries(Object.entries(tables).filter(([n]) => TABLES[n] && TABLES[n].group === group));
      const made = writeTables(`${GROUP_NAMES[group]} · ${label}`, mine);
      ids[group] = made.id;
      if (!made.ok) ok = false;
    }
  } catch (err) {
    binAll(ids);
    throw err;
  }
  return { ids, ok };
}

// The app now uses these spreadsheets; the earlier ones are kept (their
// ids too, to switch back), and every table's cache is out of date.
function switchTo(db, ids) {
  const props = { ...groupIds() };
  const next = {};
  for (const [group, id] of Object.entries(ids)) {
    if (props[group]) next[`PREV_DB_ID_${group}`] = props[group];
    next[`DB_ID_${group}`] = id;
  }
  for (const name of Object.keys(TABLES)) next[`TV_${name}`] = uuid();
  setProps(next);
  db.forget();
}

// ---- Backup files ----------------------------------------------------------

// The file: {app, format, kind, made_at, base, checksum, data}, data being
// the tables and documents as JSON text, and checksum its SHA-256.
function packFile(db, kind, tables, base, documents) {
  const data = JSON.stringify({ tables, documents });
  const checksum = sha256Hex(utf8Bytes(data));
  const stamp = local(db.now.getTime()).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const name = `biblion-${kind}-${stamp}.json.gz`;
  return { name, checksum, bytes: gzipText(JSON.stringify({ app: 'biblion', format: 1, kind, made_at: db.nowIso, base, checksum, data }), name) };
}

function writeFile(db, kind, tables, base) {
  const { name, checksum, bytes } = packFile(db, kind, tables, base, documentsOf(db));
  return { file_id: saveFile(folderFor('Backups'), name, 'application/gzip', bytes), name, checksum, bytes: bytes.length };
}

// A whole backup's tables include someone who can sign in as an owner; a
// file of only some tables (or a year archive) never passes.
function hasOwner(tables) {
  const [head, ...body] = tables.Users || [];
  if (!head) return false;
  const owners = new Set(allRoles().filter((r) => r.level === 3).map((r) => r.id));
  return body.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]]))).some((u) => u.status === 'active' && owners.has(u.role_id));
}

// A backup file read back: its tables, if the checksum matches; a damaged
// or edited file is refused.
function readFile(bytes, field, kinds) {
  let file;
  try {
    file = JSON.parse(gunzipText(bytes));
  } catch (err) {
    throw fieldError(field, 'val.backup_damaged');
  }
  if (!file || file.app !== 'biblion' || file.format !== 1 || typeof file.data !== 'string' || sha256Hex(utf8Bytes(file.data)) !== file.checksum) throw fieldError(field, 'val.backup_damaged');
  if (!kinds.includes(file.kind)) throw fieldError(field, 'val.backup_incomplete');
  return { ...file, ...JSON.parse(file.data) };
}

const runs = (db) => db.all('Backup_Runs');
const kept = (db) => runs(db).filter((r) => r.result === 'ok' && r.file_id && !r.removed);
const lastOf = (db, kinds) => kept(db).filter((r) => kinds.includes(r.kind)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0] || null;

// The data a kept backup holds: an incremental one is laid over the whole
// backup it started from and every incremental one in between.
function dataOf(db, run) {
  // Every incremental one since the base, none binned: a gap would bring
  // some tables back older than the rest.
  const chain = run.kind === 'incremental'
    ? [db.get('Backup_Runs', run.base), ...runs(db).filter((r) => r.kind === 'incremental' && r.result === 'ok' && r.base === run.base && r.created_at <= run.created_at).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))]
    : [run];
  if (chain.some((r) => !r || r.removed || r.result !== 'ok')) throw fieldError('id', 'val.backup_damaged');
  const tables = {};
  let documents = [];
  for (const r of chain) {
    const file = readFile(fileBytes(r.file_id), 'id', [...WHOLE, 'incremental']);
    if (file.checksum !== r.checksum) throw fieldError('id', 'val.backup_damaged');
    Object.assign(tables, file.tables);
    documents = file.documents;
  }
  return { tables, documents };
}

// Older backups of a kind beyond what is kept go to Drive's bin.
function tidy(db, kind) {
  const all = kept(db).filter((r) => r.kind === kind).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const keep = kind === 'incremental' ? null : KEEP_FIXED[kind] || setting(db, KEEP_SETTING[kind]);
  const cutoff = new Date(db.now.getTime() - INCREMENTAL_DAYS * 24 * HOUR).toISOString();
  const live = kept(db).filter((r) => r.kind === 'incremental');
  // A whole backup stays while incremental ones are laid over it, and an
  // incremental one while a later one of the same chain is kept.
  const needed = (r) => live.some((x) => (keep === null ? x.base === r.base : x.base === r.id) && x.created_at >= cutoff);
  const bin = (r) => {
    trashFile(r.file_id, true);
    db.update('Backup_Runs', r, { removed: true });
  };
  all.forEach((r, i) => {
    if (keep === null ? r.created_at >= cutoff : i < keep) return;
    if (needed(r)) return;
    bin(r);
    // Changed tables laid over a binned backup can't be restored any more.
    live.filter((x) => x.base === r.id).forEach(bin);
  });
}

// When the newest kept backup was made ('' with none): what it holds can
// be brought back, so the nightly clean-up removes nothing newer.
export const lastBackupAt = (db) => (lastOf(db, [...WHOLE, 'incremental']) || { created_at: '' }).created_at;

const versions = () => Object.fromEntries(Object.entries(allProps()).filter(([k]) => k.startsWith('TV_')));

// The backup taken before a change to the data as a whole (an archived
// year too).
export function backUpBefore(db) {
  return backUp(db, 'before');
}

// Makes a backup of this kind; returns its run row. A failure is recorded
// and alerts the owners, then thrown on.
function backUp(db, kind) {
  try {
    const now = versions();
    let tables;
    let base = '';
    if (kind === 'incremental') {
      const last = lastOf(db, [...WHOLE, 'incremental']);
      const whole = lastOf(db, WHOLE);
      if (!last || !whole) return null;
      const changed = Object.keys(TABLES).filter((n) => !LEFT_OUT.includes(n) && now[`TV_${n}`] !== (last.versions || {})[`TV_${n}`]);
      // The backup list and the log of making it change with every backup:
      // on their own, nothing changed.
      if (!changed.some((n) => n !== 'Backup_Runs' && n !== 'Audit_Log')) return null;
      tables = Object.fromEntries(Object.entries(readTables(db)).filter(([n]) => changed.includes(n)));
      base = whole.id;
    } else {
      tables = readTables(db);
    }
    tables = withoutKeys(tables);
    const file = writeFile(db, kind, tables, base);
    const row = db.insert('Backup_Runs', {
      kind, ...file, tables: Object.keys(tables).length, rows: rowCount(tables), result: 'ok', note: '', base, versions: now, removed: false, documents: documentsOf(db).length, missing: 0,
    });
    tidy(db, kind);
    return row;
  } catch (err) {
    if (err instanceof AppError) throw err;
    failed(db, kind, err);
    // Kept, and the owners told, though the request itself fails.
    db.commit();
    throw err;
  }
}

function failed(db, kind, err) {
  const note = String((err && err.message) || err).slice(0, 300);
  db.insert('Backup_Runs', { kind, file_id: '', name: '', checksum: '', bytes: 0, tables: 0, rows: 0, result: 'failed', note, base: '', versions: {}, removed: false, documents: 0, missing: 0 });
  alertOwners(db, { key: `backup:${kind}:${db.nowIso.slice(0, 13)}`, id: 'ntf.backup_failed', params: { error: note.slice(0, 200) }, link: '/backup' });
}

// The monthly test: the latest monthly backup rebuilt into spreadsheets
// that are read back, compared and binned; and every document it lists
// looked for on Drive.
function restoreTest(db, run) {
  try {
    const data = dataOf(db, run);
    const { ids, ok } = build(data.tables, 'restore test');
    binAll(ids);
    const missing = data.documents.filter((d) => fileState(d.id) !== 'ok').length;
    db.insert('Backup_Runs', {
      kind: 'restore_test', file_id: '', name: run.name, checksum: run.checksum, bytes: 0, tables: Object.keys(data.tables).length, rows: rowCount(data.tables),
      result: ok && !missing ? 'ok' : 'failed', note: ok ? '' : 'Rebuilt tables differ', base: run.id, versions: {}, removed: false, documents: data.documents.length, missing,
    });
    if (!ok || missing) alertOwners(db, { key: `backup:test:${db.nowIso.slice(0, 10)}`, id: missing && ok ? 'ntf.backup_missing' : 'ntf.backup_test_failed', params: { count: missing }, link: '/backup' });
  } catch (err) {
    failed(db, 'restore_test', err);
  }
}

// ---- The schedule (the hourly job) -------------------------------------------

function dueKind(db) {
  const now = local(db.now.getTime());
  const date = now.toISOString().slice(0, 10);
  const hour = now.getUTCHours();
  const last = (kind) => {
    const r = lastOf(db, [kind]);
    return r ? localDay(r.created_at) : '';
  };
  if (now.getUTCDate() >= 11 && hour >= 4 && last('monthly').slice(0, 7) !== date.slice(0, 7)) return 'monthly';
  if (String(now.getUTCDay()) === String(setting(db, 'backup.weekly_day')) && hour >= 3 && last('weekly') !== date) return 'weekly';
  if (hour >= setting(db, 'backup.daily_hour') && last('daily') !== date) return 'daily';
  const any = lastOf(db, [...WHOLE, 'incremental']);
  if (any && db.now.getTime() - Date.parse(any.created_at) >= setting(db, 'backup.incremental_hours') * HOUR) return 'incremental';
  return '';
}

// One backup an hour at most, the biggest one due first.
export function backupJob(db) {
  const kind = dueKind(db);
  if (!kind) return 0;
  let run;
  try {
    run = backUp(db, kind);
  } catch (err) {
    return 0;
  }
  if (run && kind === 'monthly') restoreTest(db, run);
  return run ? 1 : 0;
}

// Monthly: each spreadsheet's grid trimmed, and the storage measured.
export function storageJob(db) {
  const month = localDay(db.nowIso).slice(0, 7);
  if (getProp('STORAGE_MONTH') === month) return 0;
  measure(true);
  setProp('STORAGE_MONTH', month);
  return 1;
}

// Storage as last measured: each spreadsheet's cells (a spreadsheet holds
// at most 10 million) and Drive against its limit.
function measure(trim) {
  const sheets = Object.entries(groupIds()).map(([group, id]) => {
    const freed = trim ? trimSheets(id) : 0;
    const sizes = sheetSizes(id);
    return { group, cells: sizes.reduce((n, s) => n + s.rows * s.cols, 0), used: sizes.reduce((n, s) => n + s.used_rows * s.used_cols, 0), freed };
  });
  const result = { at: new Date().toISOString(), sheets, drive: driveUsage() };
  setProp('STORAGE', JSON.stringify(result));
  return result;
}

// ---- Actions ----------------------------------------------------------------

const ownersOnly = (ctx) => {
  if (ctx.level < 3) throw new AppError('FORBIDDEN');
};

function view(ctx) {
  const { db } = ctx;
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const list = runs(db).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 80).map((r) => ({
    id: r.id, kind: r.kind, at: r.created_at, by: r.created_by === 'SYSTEM' ? '' : users.get(r.created_by) || '', name: r.name, rows: r.rows, tables: r.tables, bytes: r.bytes,
    checksum: r.checksum, result: r.result, note: r.note, kept: r.result === 'ok' && Boolean(r.file_id) && !r.removed, documents: r.documents, missing: r.missing,
  }));
  const stored = getProp('STORAGE');
  return { runs: list, storage: stored ? JSON.parse(stored) : null, owner: ctx.level >= 3, parts: Object.keys(RESET_PARTS) };
}

function backUpNow(ctx) {
  const run = backUp(ctx.db, 'manual');
  return saved(run.id, { rows: run.rows });
}

// The file itself, to keep a copy elsewhere (asks for the password).
function download(ctx, { id }) {
  ownersOnly(ctx);
  const run = ctx.db.get('Backup_Runs', id);
  if (!run || !run.file_id || run.removed) throw new AppError('NOT_FOUND');
  if (run.kind !== 'incremental') return saved(run.id, { name: run.name, data: bytesToBase64(fileBytes(run.file_id)) });
  // Only some tables changed in this one: the file is made whole, as it
  // would be restored.
  const { tables, documents } = dataOf(ctx.db, run);
  const { name, bytes } = packFile(ctx.db, 'merged', tables, '', documents);
  return saved(run.id, { name, data: bytesToBase64(bytes) });
}

// Restore (owners): from a kept backup, or a downloaded file sent back.
function restore(ctx, { id, file, reason, confirm }) {
  ownersOnly(ctx);
  const { db } = ctx;
  if (confirm !== 'RESTORE') throw fieldError('confirm', 'val.type_word', { word: 'RESTORE' });
  if (!id && !file) throw fieldError('file', 'val.required');
  const from = id ? db.get('Backup_Runs', id) : null;
  if (id && (!from || !from.file_id || from.removed)) throw new AppError('NOT_FOUND');
  const data = from ? dataOf(db, from) : readFile(base64ToBytes(file), 'file', [...WHOLE, 'merged']);
  if (!hasOwner(data.tables)) throw fieldError(from ? 'id' : 'file', 'val.backup_incomplete');
  // A backup of the data as it is now, kept even if the restore fails.
  backUp(db, 'before');
  db.commit();
  const tables = { ...data.tables, ...readTables(db, Object.keys(TABLES).filter((n) => !CARRIED.includes(n))) };
  const { ids, ok } = build(tables, localDay(db.nowIso));
  if (!ok) {
    binAll(ids);
    throw new AppError('RESTORE_FAILED');
  }
  switchTo(db, ids);
  db.setReason(reason);
  const row = db.insert('Backup_Runs', {
    kind: 'restore', file_id: '', name: from ? from.name : 'file', checksum: '', bytes: 0, tables: Object.keys(tables).length, rows: rowCount(tables), result: 'ok', note: reason, base: from ? from.id : '', versions: {}, removed: false, documents: 0, missing: 0,
  });
  return saved(row.id, { signed_out: true });
}

// Reset (owners): the chosen parts' records cleared.
function reset(ctx, { parts, lists, confirm }) {
  ownersOnly(ctx);
  const { db } = ctx;
  if (confirm !== 'RESET') throw fieldError('confirm', 'val.type_word', { word: 'RESET' });
  const chosen = [...new Set((parts || []).map((p) => p.part))];
  if (!chosen.length) throw fieldError('parts', 'val.required');
  // Archived years' rows would come back after clearing one part: with a
  // year archived, only everything (archives too) can be cleared.
  if (db.all('Year_Archives').length && !Object.keys(RESET_PARTS).every((p) => chosen.includes(p))) throw fieldError('parts', 'val.reset_archived');
  backUp(db, 'before');
  db.commit();
  const cleared = new Set(chosen.flatMap((p) => [...RESET_PARTS[p], ...(lists ? RESET_LISTS[p] : [])]));
  const tables = readTables(db, []);
  for (const name of cleared) if (tables[name]) tables[name] = tables[name].slice(0, 1);
  const { ids, ok } = build(tables, localDay(db.nowIso));
  if (!ok) {
    binAll(ids);
    throw new AppError('RESTORE_FAILED');
  }
  switchTo(db, ids);
  db.setReason(chosen.join(', '));
  const row = db.insert('Backup_Runs', {
    kind: 'reset', file_id: '', name: lists ? 'lists' : '', checksum: '', bytes: 0, tables: cleared.size, rows: 0, result: 'ok', note: chosen.join(', '), base: '', versions: {}, removed: false, documents: 0, missing: 0,
  });
  return saved(row.id);
}

function checkStorage() {
  return saved('storage', measure(false));
}

export const BACKUP_HANDLERS = {
  'backup.view': view,
  'backup.now': backUpNow,
  'backup.download': download,
  'backup.restore': restore,
  'backup.reset': reset,
  'backup.storage': checkStorage,
};
