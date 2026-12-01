// The yearly archive (rulebook 23.4). Once every accounting month of a
// year is closed, that year's rows of the busiest tables (server/store/
// archived.js) move to the year's own archive spreadsheet, with a checked
// compressed copy the app reads them back from. Rows still waiting, open or
// owed stay live. Reads add archived rows back, so every balance and
// statement is as before; archived rows can't be changed. A whole year
// can be downloaded as Excel.

import { AppError } from '../../shared/contract/errors.js';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { xlsx } from '../../shared/lib/xlsx.js';
import { TABLES } from '../store/tables.js';
import { ARCHIVED } from '../store/archived.js';
import { bytesToBase64, fileBytes, folderFor, getProp, gunzipText, gzipText, saveFile, setProp, sha256Hex, sheetGrids, utf8Bytes } from '../platform.js';
import { setting } from '../kernel/settings.js';
import { alertOwners } from '../kernel/notify.js';
import { backUpBefore, writeTables } from './backup.js';

const LAST_DAY = 'YEAR_ARCHIVE_DAY';
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

// The oldest year not yet archived whose every accounting month (from the
// start date's) is closed, and has ended; or null.
function readyYear(db) {
  const startDay = setting(db, 'accounting.month_start_day');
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
  const grids = {};
  for (const group of new Set(Object.keys(ARCHIVED).map((n) => TABLES[n].group))) Object.assign(grids, sheetGrids(getProp(`DB_ID_${group}`)));
  const tables = {};
  const counts = {};
  for (const [name, rule] of Object.entries(ARCHIVED)) {
    const goes = db.all(name).filter((r) => r._row >= 2 && r[rule.date] && r[rule.date] <= cut && !rule.keep(r));
    if (!goes.length) continue;
    const grid = grids[name];
    tables[name] = [grid[0], ...goes.map((r) => grid[r._row - 1])];
    counts[name] = goes.length;
  }
  if (!Object.keys(tables).length) return null;
  // The year's own spreadsheet, and the file the app reads it from, both
  // checked before anything leaves the live tables.
  const sheet = writeTables(`Biblion archive · ${year}`, tables);
  const data = JSON.stringify({ tables });
  const checksum = sha256Hex(utf8Bytes(data));
  const name = `biblion-year-${year}.json.gz`;
  const fileId = saveFile(folderFor('Year archives'), name, 'application/gzip', gzipText(JSON.stringify({ app: 'biblion', kind: 'year', format: 1, year, checksum, data }), name));
  const back = JSON.parse(gunzipText(fileBytes(fileId)));
  if (!sheet.ok || sha256Hex(utf8Bytes(back.data)) !== checksum) throw new Error('The archive did not read back as written');
  const row = db.insert('Year_Archives', { year, spreadsheet_id: sheet.id, file_id: fileId, checksum, counts, status: 'moving' });
  db.flush();
  return finish(db, row);
}

// The live rows a moving year's file holds leave their tables; then the
// year is done.
function finish(db, archive) {
  const { tables } = JSON.parse(JSON.parse(gunzipText(fileBytes(archive.file_id))).data);
  for (const [name, grid] of Object.entries(tables)) {
    const ids = new Set(grid.slice(1).map((r) => r[grid[0].indexOf('id')]));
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
  return { name: `Biblion ${year}.xlsx`, data: bytesToBase64(Array.from(xlsx(sheets), (b) => (b > 127 ? b - 256 : b))) };
}

export const YEAR_ARCHIVE_HANDLERS = {
  'archive.years': years,
  'archive.download': download,
};
