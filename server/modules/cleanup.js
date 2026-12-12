// The nightly clean-up (rulebook 23.5; owner's choice, 3 Dec 2026): what
// the app keeps and no longer needs is cleared, each rule with its own
// switch in Setup → Backups (docs/DATA_TO_CLEAR.md has the reasons).
//
// Once a night, 03:00–06:00 in Dhaka, after the night's backup. Nothing
// is cleared without a backup from the last two days, and no row changed
// since that backup. Each rule takes at most 500 rows of a table a night,
// in one write, and the run stops at its time budget; the rest waits for
// the next night. A night that cleared something leaves one line in the
// activity log: how many of each, and nothing else.
//
// The books are never touched: money entries, stock changes, punches,
// payslips, closings, papers' photos, cancelled or replaced entries,
// month-end report files, backups, and the record of every save (Ops).

import { roleById } from '../../shared/schema/permissions.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays } from '../../shared/hr/plan.js';
import { fileState, getProp, setProp, trashFile } from '../platform.js';
import { setting } from '../kernel/settings.js';
import { notify } from '../kernel/notify.js';
import { isMonthClosed } from '../kernel/locks.js';
import { isDayClosed } from './closing.js';
import { lastCheck } from './checks.js';
import { lastBackupAt } from './backup.js';

const LAST_DAY = 'CLEANUP_DAY';
const LAST_RUN = 'CLEANUP_LAST';
const DAY_MS = 86400000;
const MAX_ROWS = 500;
// A job may start 4.5 minutes into a run that Apps Script stops at six.
const BUDGET_MS = 75000;
const BACKUP_DAYS = 2;

const ago = (db, days) => new Date(db.now.getTime() - days * DAY_MS).toISOString();
const dayOf = (iso) => dhakaDate(Date.parse(iso));

// A night's rows of a table to clear: live ones the last backup holds as
// they are, 500 at most.
function pick(db, table, gone, run) {
  return db.all(table).filter((r) => r._row >= 2 && r.updated_at < run.backedUp && gone(r)).slice(0, MAX_ROWS);
}

function drop(db, table, gone, run) {
  const rows = pick(db, table, gone, run);
  if (rows.length) db.dropRows(table, rows.map((r) => r._row));
  return rows.length;
}

// A stored file nobody needs: its Drive copy goes to the bin (kept there
// 30 days), its row in the index stays, as when one is removed by hand.
function binFile(db, file) {
  if (fileState(file.drive_id) === 'ok') trashFile(file.drive_id, true);
  db.update('Files', file, { status: 'removed' });
}

// ---- Once the day is closed -------------------------------------------------

// Sign-in codes: used, or run out more than a day ago.
function clearCodes(db, run) {
  const before = ago(db, 1);
  return drop(db, 'Device_Codes', (c) => c.used || c.expires_at < before, run);
}

// Sign-ins and trusted devices that ended (revoked, or run out) more than
// 30 days ago.
function clearSignIns(db, run) {
  const before = ago(db, 30);
  const ended = (r) => (r.revoked && r.updated_at < r.expires_at ? r.updated_at : r.expires_at);
  return ['Sessions', 'Trusted_Devices'].reduce((n, table) => n + drop(db, table, (r) => ended(r) < before, run), 0);
}

// An uploaded paper decided on a day since closed: the entries prepared
// from it are emptied. Its text stays while the paper is kept (the
// library is searched by it, and the upload's page shows it); a discarded
// paper's text is emptied too, and read again if it is brought back.
function clearUploadText(db, run) {
  const todo = pick(db, 'Intake_Docs', (d) => {
    if (d.status === 'discarded') return Boolean(d.text || d.proposal) && run.dayClosed(dayOf(d.updated_at));
    return (d.status === 'confirmed' || d.status === 'attached') && Boolean(d.proposal) && run.dayClosed(dayOf(d.confirmed_at));
  }, run);
  for (const d of todo) db.update('Intake_Docs', d, d.status === 'discarded' ? { text: '', proposal: null } : { proposal: null }, undefined, ['text', 'proposal']);
  return todo.length;
}

// Read notifications older than 90 days. One whose matter is still open
// stays: an approval nobody has decided, a task still open, a paper still
// about to expire (each is made once, by its key).
function clearNotifications(db, run) {
  const before = ago(db, 90);
  const stands = (n) => {
    if (/^(approve|task_due|task_late):/.test(n.key)) return true;
    if (!n.key.startsWith('expiry:')) return false;
    const [, id, date] = n.key.split(':');
    const file = db.get('Files', id);
    return Boolean(file && file.status === 'active' && file.expires_on === date);
  };
  return drop(db, 'Notifications', (n) => Boolean(n.read_at) && n.created_at < before && (Boolean(n.done) || !stands(n)), run);
}

// The counting figures of a stock-take that is applied, once its day and
// the day it was applied are closed. Its result and stock changes stay.
function clearStockCounts(db, run) {
  const done = new Set(db.all('Stock_Takes').filter((t) => t.status === 'applied' && run.dayClosed(t.date) && run.dayClosed(dayOf(t.applied_at))).map((t) => t.id));
  return drop(db, 'Stock_Take_Counts', (c) => done.has(c.take_id), run);
}

// ---- Once the month is closed -----------------------------------------------

// The nightly check's results: the last 60 days stay, and the last one
// whatever its age.
function clearNightChecks(db, run) {
  const before = addDays(run.today, -60);
  const last = lastCheck(db);
  return drop(db, 'Night_Checks', (c) => c.date < before && c.id !== last.id, run);
}

// A closed day's ticks, once its month is closed: the closing keeps the
// checklist as it was (a day never closed keeps its ticks). Month,
// onboarding, clearance and Getting started ticks stay.
function clearDayTicks(db, run) {
  const closed = new Set(db.all('Day_Closings').filter((c) => c.status === 'closed').map((c) => c.date));
  return drop(db, 'Checklist_Ticks', (t) => t.list === 'day' && closed.has(t.ref) && isMonthClosed(db, t.ref), run);
}

// Downloaded customer lists: after 30 days the files go to the bin; the
// row stays as the note of who downloaded a list, and when.
function clearExports(db, run) {
  const before = addDays(run.today, -30);
  const todo = pick(db, 'Customer_Exports', (x) => x.file_ids.length > 0 && x.date < before, run);
  for (const x of todo) {
    for (const file of x.file_ids.map((id) => db.get('Files', id)).filter((f) => f && f.status === 'active')) binFile(db, file);
    db.update('Customer_Exports', x, { file_ids: [] });
  }
  return todo.length;
}

// Who read an announcement published more than 365 days ago, once it is
// withdrawn or replaced by a later version. Reads of the version still
// shown stay (without them it would come back as unread); job
// descriptions and procedures are acknowledgements and always stay.
function clearAnnouncementReads(db, run) {
  const before = ago(db, 365);
  const old = new Map(db.all('Docs').filter((d) => d.kind === 'announcement' && d.published_at && d.published_at < before).map((d) => [d.id, d]));
  return drop(db, 'Doc_Reads', (r) => old.has(r.doc_id) && (old.get(r.doc_id).status !== 'active' || r.version_no !== old.get(r.doc_id).version_no), run);
}

// Applicants not taken or who withdrew, two years after that: the row is
// deleted and their papers binned (a paper also filed on someone else
// only loses the applicant). Never someone with a staff record.
function clearApplicants(db, run) {
  const cut = new Date(db.now);
  cut.setUTCFullYear(cut.getUTCFullYear() - 2);
  const closedAt = (a) => ((a.history || []).slice(-1)[0] || {}).at || a.updated_at;
  const rows = pick(db, 'Applicants', (a) => (a.stage === 'rejected' || a.stage === 'withdrawn') && !a.staff_id && closedAt(a) < cut.toISOString(), run);
  if (!rows.length) return 0;
  const ids = new Set(rows.map((a) => a.id));
  for (const file of db.all('Files').filter((f) => (f.status === 'active' || f.status === 'replaced') && (f.record_ids || []).some((id) => ids.has(id)))) {
    const others = file.record_ids.filter((id) => !ids.has(id));
    if (others.length) db.update('Files', file, { record_ids: others });
    else binFile(db, file);
  }
  db.dropRows('Applicants', rows.map((a) => a._row));
  return rows.length;
}

// In order; `key` names the rule in its setting (cleanup.<key>), in the
// activity log and on the Backup page.
const RULES = [
  ['codes', clearCodes],
  ['signins', clearSignIns],
  ['upload_text', clearUploadText],
  ['notifications', clearNotifications],
  ['stock_counts', clearStockCounts],
  ['night_checks', clearNightChecks],
  ['day_ticks', clearDayTicks],
  ['exports', clearExports],
  ['announcement_reads', clearAnnouncementReads],
  ['applicants', clearApplicants],
];

// The hourly job: once a night.
export function cleanupJob(db) {
  const started = Date.now();
  const today = dhakaDate(db.now.getTime());
  const hour = Number(new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(11, 13));
  if (hour < 3 || hour >= 6 || getProp(LAST_DAY) === today) return 0;
  setProp(LAST_DAY, today);
  const backedUp = lastBackupAt(db);
  if (backedUp < ago(db, BACKUP_DAYS)) {
    // Shareholders are told, as for the nightly check's findings.
    for (const u of db.all('Users').filter((x) => x.status === 'active' && (roleById(x.role_id) || { level: 0 }).level === 3)) {
      notify(db, u.id, { area: 'core', key: `cleanup:${today}`, series: 'cleanup:', text: { t: 'ntf.cleanup_no_backup', p: { days: BACKUP_DAYS } }, link: '/backup' });
    }
    setProp(LAST_RUN, JSON.stringify({ at: db.nowIso, counts: {}, no_backup: true }));
    return 0;
  }
  const days = new Map();
  const dayClosed = (date) => {
    if (!days.has(date)) days.set(date, isDayClosed(db, date));
    return days.get(date);
  };
  const run = { today, backedUp, dayClosed };
  const counts = {};
  for (const [key, clear] of RULES) {
    if (Date.now() - started > BUDGET_MS) break;
    if (!setting(db, `cleanup.${key}`)) continue;
    const n = clear(db, run);
    if (n) counts[key] = n;
  }
  const total = Object.values(counts).reduce((n, c) => n + c, 0);
  if (total) {
    db.insert('Audit_Log', { user_id: 'SYSTEM', user_name: 'Biblion', action: 'job.cleanup', table_name: '', record_id: '', before: null, after: counts, reason: '', op_id: '' });
  }
  setProp(LAST_RUN, JSON.stringify({ at: db.nowIso, counts }));
  return total;
}

// The last night's run, for the Backup page: {at, counts, no_backup}, or
// null before the first.
function lastRun() {
  const kept = getProp(LAST_RUN);
  return kept ? JSON.parse(kept) : null;
}

export const CLEANUP_HANDLERS = {
  'cleanup.last': lastRun,
};
