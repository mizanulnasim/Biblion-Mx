// The yearly archive (rulebook 23.4). Once every accounting month of a
// year is closed, that year's rows of the busiest tables (server/store/
// archived.js) move to the year's own archive spreadsheet, with a checked
// compressed copy the app reads them back from. Rows still waiting, open or
// owed stay live. Reads add archived rows back, so every balance and
// statement is as before; archived rows can't be changed. The year's
// activity log and ended sign-ins go too: the activity into a checked file
// of its own that Activity log → Archived opens, the sign-ins never read
// back. A whole year can be downloaded as Excel.

import { AppError } from '../../shared/contract/errors.js';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { xlsx } from '../../shared/lib/xlsx.js';
import { BASE_COLUMNS, TABLES } from '../store/tables.js';
import { ARCHIVED, SIGN_INS } from '../store/archived.js';
import { bytesToBase64, fileBytes, folderFor, getProp, gunzipText, gzipText, saveFile, setProp, sha256Hex, sheetGrids, utf8Bytes } from '../platform.js';
import { setting, monthStarts } from '../kernel/settings.js';
import { alertOwners } from '../kernel/notify.js';
import { backUpBefore, writeTables } from './backup.js';
import { archived, saveActivity } from './audit.js';
import { usedUpBatches } from './cafe-forecast.js';

const LAST_DAY = 'YEAR_ARCHIVE_DAY';
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

// The oldest year not yet archived whose every accounting month (from the
// start date's) is closed, and has ended; or null.
function readyYear(db) {
  const startDay = monthStarts(db);
  const start = setting(db, 'accounting.start_date');
  if (!start) return null;
  const firstKey = periodKey(start, startDay);
  const closed = new Set(db.all('Month_Closings').filter((c) => c.status === 'closed').map((c) => c.month));
  const done = new Set(db.all('Year_Archives').map((a) => a.year));
  const thisYear = Number(dhakaDate(db.now.getTime()).slice(0, 4));
  for (let year = Number(firstKey.slice(0, 4)); year < thisYear; year++) {
    if (done.has(year)) continue;
    const keys = MONTHS.map((m) => `${year}-${m}`).filter((k) => k >= firstKey);
    if (!keys.length || !keys.every((k) => closed.has(k))) return null;
    return { year, cut: periodOf(`${year}-12`, startDay).to };
  }
  return null;
}

// The year is listed first ("moving") and written to the sheet; only then
// do its rows leave the live tables, and the listing says so after. Reads
// meanwhile give each row once (server/store/db.js), and a run stopped
// part-way is finished by the next one.
function archiveYear(db, { year, cut }) {
  backUpBefore(db);
  db.flush();
  // Rows written up to the end of the year's last day (Dhaka time).
  const end = new Date(Date.parse(`${cut}T00:00:00+06:00`) + 86400000).toISOString();
  const about = { cut, now: db.nowIso, usedUp: usedUpBatches(db, cut) };
  const chosen = {};
  for (const [name, rule] of Object.entries(ARCHIVED)) chosen[name] = db.all(name).filter((r) => r._row >= 2 && r[rule.date] && r[rule.date] <= cut && !rule.keep(r, about));
  for (const [name, ended] of Object.entries(SIGN_INS)) chosen[name] = db.all(name).filter((r) => r.created_at < end && ended(r, about));
  chosen.Audit_Log = db.all('Audit_Log').filter((r) => r.created_at < end);
  const names = Object.keys(chosen).filter((n) => chosen[n].length);
  if (!names.length) return null;
  const grids = {};
  for (const group of new Set(names.map((n) => TABLES[n].group))) Object.assign(grids, sheetGrids(getProp(`DB_ID_${group}`), names));
  const tables = {};
  const counts = {};
  for (const name of names) {
    // Secrets (a sign-in's token) stay out of the archive.
    const grid = grids[name];
    const cols = grid[0].map((h, i) => ((TABLES[name].secret || []).includes(h) ? -1 : i)).filter((i) => i >= 0);
    tables[name] = [grid[0], ...chosen[name].map((r) => grid[r._row - 1])].map((row) => cols.map((i) => row[i]));
    counts[name] = chosen[name].length;
  }
  // The year's own spreadsheet, and the files the app reads it from, all
  // checked before anything leaves the live tables. The activity, the
  // largest by far, has its own file, so reading the year's figures back
  // never opens it.
  const sheet = writeTables(`Biblion archive · ${year}`, tables);
  delete tables.Audit_Log;
  const data = JSON.stringify({ tables });
  const checksum = sha256Hex(utf8Bytes(data));
  const name = `biblion-year-${year}.json.gz`;
  const fileId = saveFile(folderFor('Year archives'), name, 'application/gzip', gzipText(JSON.stringify({ app: 'biblion', kind: 'year', format: 1, year, checksum, data }), name));
  const back = JSON.parse(gunzipText(fileBytes(fileId)));
  if (!sheet.ok || sha256Hex(utf8Bytes(back.data)) !== checksum) throw new Error('The archive did not read back as written');
  const activity = chosen.Audit_Log.length ? saveActivity(db, chosen.Audit_Log).id : '';
  const row = db.insert('Year_Archives', { year, spreadsheet_id: sheet.id, file_id: fileId, checksum, counts, status: 'moving', cut, activity });
  db.flush();
  return finish(db, row);
}

// The ids of the rows a year's archive holds, by table.
function heldIds(db, archive) {
  const { tables } = JSON.parse(JSON.parse(gunzipText(fileBytes(archive.file_id))).data);
  const ids = Object.fromEntries(Object.entries(tables).map(([name, grid]) => [name, new Set(grid.slice(1).map((r) => r[grid[0].indexOf('id')]))]));
  const log = archive.activity && db.get('Audit_Archives', archive.activity);
  if (log) ids.Audit_Log = new Set(archived(log.file_id, log.checksum).map((a) => a.id));
  return ids;
}

// The live rows a moving year's files hold leave their tables; then the
// year is done.
function finish(db, archive) {
  for (const [name, ids] of Object.entries(heldIds(db, archive))) {
    const going = db.all(name).filter((r) => r._row >= 2 && ids.has(r.id)).map((r) => r._row);
    if (going.length) db.dropRows(name, going);
  }
  return db.update('Year_Archives', db.get('Year_Archives', archive.id), { status: 'done' });
}

// Hourly, at most once a day: the oldest closed year ready, if any.
export function yearArchiveJob(db) {
  const today = dhakaDate(db.now.getTime());
  if (getProp(LAST_DAY) === today) return 0;
  setProp(LAST_DAY, today);
  const moving = db.all('Year_Archives').find((a) => a.status === 'moving');
  const ready = moving ? { year: moving.year } : readyYear(db);
  if (!ready) return 0;
  try {
    return (moving ? finish(db, moving) : archiveYear(db, ready)) ? 1 : 0;
  } catch (err) {
    alertOwners(db, { key: `year:${ready.year}:${today}`, id: 'ntf.year_archive_failed', params: { year: ready.year, error: String((err && err.message) || err).slice(0, 200) }, link: '/backup' });
    return 0;
  }
}

function years(ctx) {
  return ctx.db.all('Year_Archives').slice().sort((a, b) => b.year - a.year)
    .map((a) => ({ year: a.year, rows: Object.values(a.counts || {}).reduce((n, c) => n + c, 0), at: a.created_at }));
}

// A whole archived year as Excel: one sheet per table.
function download(ctx, { year }) {
  const a = ctx.db.all('Year_Archives').find((x) => x.year === year);
  if (!a) throw new AppError('NOT_FOUND');
  const file = JSON.parse(gunzipText(fileBytes(a.file_id)));
  if (sha256Hex(utf8Bytes(file.data)) !== a.checksum) throw new AppError('VALIDATION', {}, { year: { code: 'val.archive_damaged', params: {} } });
  const { tables } = JSON.parse(file.data);
  const sheets = Object.entries(tables).map(([name, rows]) => ({ name, rows }));
  const log = a.activity && ctx.db.get('Audit_Archives', a.activity);
  if (log) {
    const header = [...BASE_COLUMNS, ...TABLES.Audit_Log.columns].map((c) => c.split(':')[0]);
    const cell = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : v ?? '');
    sheets.push({ name: 'Audit_Log', rows: [header, ...archived(log.file_id, log.checksum).map((e) => header.map((h) => cell(e[h])))] });
  }
  return { name: `Biblion ${year}.xlsx`, data: bytesToBase64(Array.from(xlsx(sheets), (b) => (b > 127 ? b - 256 : b))) };
}

export const YEAR_ARCHIVE_HANDLERS = {
  'archive.years': years,
  'archive.download': download,
};
