// Table access over Google Sheets.
// - Row 1 of each sheet holds the column names; columns are matched by name.
// - Text is written with the plain-text format so Sheets never turns it into
//   dates or numbers.
// - A table is read at most once per request and kept in memory for it.
// - Every insert and update outside the log tables is written to Audit_Log.
// - Updates check the record's version (conflict check on every edit).

import { latinDigits } from '../../shared/lib/digits.js';
import { BASE_COLUMNS, TABLES } from './tables.js';
import { ARCHIVED } from './archived.js';
import { allProps, base64ToBytes, buildId, bytesToBase64, cacheGetAll, cachePutAll, createSpreadsheet, fileBytes, getProp, gunzipText, gzipText, openSpreadsheet, setProp, setProps, uuid } from '../platform.js';
import { AppError } from '../../shared/contract/errors.js';

export const GROUP_NAMES = { core: 'Biblion data · core', accounts: 'Biblion data · accounts', books: 'Biblion data · books', cafe: 'Biblion data · café', hr: 'Biblion data · staff', customers: 'Biblion data · customers' };

function parseColumn(spec) {
  const [name, type = 's'] = spec.split(':');
  return { name, type };
}

const COLUMNS = {};
for (const table of Object.keys(TABLES)) {
  COLUMNS[table] = [...BASE_COLUMNS, ...TABLES[table].columns].map(parseColumn);
}

function encode(type, value) {
  if (value === null || value === undefined) return '';
  if (type === 'j') return JSON.stringify(value);
  if (type === 'b') return value ? '1' : '';
  if (type === 'n') return Number(value);
  return cellText(String(value));
}

// Sheets makes a formula of any value starting with "=", even in a
// plain-text cell; a leading apostrophe keeps it text and is dropped when
// read (so text already starting with one gets a second).
export function cellText(text) {
  return text[0] === '=' || text[0] === "'" ? `'${text}` : text;
}

function decode(type, value) {
  if (value === '' || value === null || value === undefined) {
    if (type === 'b') return false;
    return type === 's' ? '' : null;
  }
  if (type === 'j') return JSON.parse(value);
  if (type === 'b') return value === '1' || value === true;
  // A number typed by hand in the sheet may come as text: Bangla digits and
  // thousands commas are read; anything else stays "not a number", which
  // the nightly check names (server/modules/checks.js).
  if (type === 'n') return typeof value === 'number' ? value : Number(latinDigits(String(value)).replace(/,/g, '').trim());
  return String(value);
}

export function isInitialized() {
  return Boolean(getProp('DB_ID_core'));
}

export function createDatabase() {
  for (const group of Object.keys(GROUP_NAMES)) {
    if (!getProp(`DB_ID_${group}`)) setProp(`DB_ID_${group}`, createSpreadsheet(GROUP_NAMES[group]).getId());
  }
}

// The next person-friendly number in a table: RQ-0001, RQ-0002… (writes hold
// the script lock, so two can't take the same number).
export function nextNumber(rows, prefix) {
  const last = rows.reduce((max, r) => Math.max(max, Number(String(r.number || '').split('-').pop()) || 0), 0);
  return `${prefix}-${String(last + 1).padStart(4, '0')}`;
}

export function newId(prefix) {
  return `${prefix}-${uuid().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

// How long a table stays in the script cache, and the largest table kept
// there (in characters as kept; bigger ones are always read from the
// sheet). A table over CACHE_PACK characters is kept compressed, about a
// tenth of its size, so a year or two of the busiest table still fits and
// a request reads it from the cache, not cell by cell from the sheet.
const CACHE_SECONDS = 600;
const CACHE_PACK = 60000;
// A closed year's archive never changes: kept as long as the cache allows.
const ARCHIVE_SECONDS = 21600;
// A cache value may be 100 KB; Bangla text takes three bytes a character.
const CACHE_CHUNK = 30000;
const CACHE_MAX = 900000;
// Rows a full sheet grows by at a time.
const GROW_ROWS = 500;

// actor: {id, name} of the person writing; context: {action, op_id, reason}
// cache: the request may use the script cache. Each table has a version (a
// script property) that every write changes, and the cache is keyed by it,
// so a reader never gets a table as it was before a write. A table the
// request itself changes is read from the sheet from then on.
// Script property CACHE_OFF turns the cache off.
export function openDb(now, { cache = false } = {}) {
  const nowIso = now.toISOString();
  const spreadsheets = {};
  const sheets = {};
  const rowsCache = {};
  // Live rows read without their closed years (see live()); dropped as
  // soon as the table changes or is read whole.
  const liveCache = {};
  const fromCache = new Set();
  // Tables this request changes: read from the sheet from then on.
  const bypass = new Set();
  let props = null;
  let actor = { id: '', name: '' };
  let context = { action: '', op_id: '' };
  // Every row this request changed, to undo them if it fails part-way:
  // {table, rowNumber, before} (before: null for a row it added).
  let journal = null;
  // Row writes wait here until flush(): table → Map(rowNumber → values), so
  // a request makes one sheet call per run of rows instead of several per
  // row. nextRow: the next empty row of each table. dirty: tables whose
  // version changes at the flush. flushed: "table:row" already on the sheet.
  const pending = {};
  // The rows this request added, by table.
  const added = {};
  const nextRow = {};
  const dirty = new Set();
  const flushed = new Set();

  const useCache = (table) => {
    if (!cache || bypass.has(table) || TABLES[table].lookup) return false;
    if (!props) props = allProps();
    return !props.CACHE_OFF;
  };
  const versionKey = (table) => `TV_${table}`;
  // A table this request changed gets a new version at the flush.
  function touched(table) {
    dirty.add(table);
  }

  function cached(table) {
    const key = `T:${table}:${props[versionKey(table)] || '0'}`;
    // Most tables fit one chunk: it is asked for with the head, in one call.
    const first = cacheGetAll([key, `${key}:0`]);
    if (!first[key]) return null;
    const meta = JSON.parse(first[key]);
    const keys = Array.from({ length: meta.chunks }, (_, i) => `${key}:${i}`);
    const parts = meta.chunks > 1 ? { ...first, ...cacheGetAll(keys.slice(1)) } : first;
    if (keys.some((k) => !(k in parts))) return null;
    const text = keys.map((k) => parts[k]).join('');
    return { header: meta.header, values: JSON.parse(meta.packed ? gunzipText(base64ToBytes(text)) : text) };
  }

  function keep(table, header, values) {
    const plain = JSON.stringify(values);
    const packed = plain.length > CACHE_PACK;
    const text = packed ? bytesToBase64(gzipText(plain, table)) : plain;
    if (text.length > CACHE_MAX) return;
    const key = `T:${table}:${props[versionKey(table)] || '0'}`;
    const out = {};
    let chunks = 0;
    for (let i = 0; i < text.length || chunks === 0; i += CACHE_CHUNK) out[`${key}:${chunks++}`] = text.slice(i, i + CACHE_CHUNK);
    out[key] = JSON.stringify({ header, chunks, packed });
    // The cache only saves time: a table it won't take is read from the
    // sheet next time, as before.
    try {
      cachePutAll(out, CACHE_SECONDS);
    } catch (err) {
      bypass.add(table);
    }
  }

  function spreadsheet(group) {
    if (!spreadsheets[group]) {
      if (!isInitialized()) throw new AppError('NOT_INITIALIZED');
      // A group added in a later release is created the first time it is used.
      if (!getProp(`DB_ID_${group}`)) createDatabase();
      spreadsheets[group] = openSpreadsheet(getProp(`DB_ID_${group}`));
    }
    return spreadsheets[group];
  }

  // Returns {sheet, header: [names], rows} and adds any missing columns.
  // withRows: read the whole sheet in one call (rows: the values under
  // the header); otherwise only the header is read.
  function open(table, withRows = false) {
    if (sheets[table]) return sheets[table];
    const book = spreadsheet(TABLES[table].group);
    let sheet = book.getSheetByName(table);
    const wanted = COLUMNS[table].map((c) => c.name);
    let header = [];
    let rows = null;
    if (!sheet) {
      sheet = book.insertSheet(table);
      if (withRows) rows = [];
    } else if (withRows) {
      const grid = sheet.getDataRange().getValues();
      header = grid[0].map(String);
      while (header.length && header[header.length - 1] === '') header.pop();
      rows = grid.slice(1);
    } else if (sheet.getLastColumn() > 0) {
      header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    }
    const missing = wanted.filter((name) => !header.includes(name));
    if (missing.length) {
      // A range outside the sheet's grid can't be written: widen it first.
      const cols = sheet.getMaxColumns();
      if (header.length + missing.length > cols) sheet.insertColumnsAfter(cols, header.length + missing.length - cols);
      sheet.getRange(1, header.length + 1, 1, missing.length).setValues([missing]);
      header = header.concat(missing);
    }
    sheets[table] = { sheet, header, rows };
    return sheets[table];
  }

  function types(table) {
    const map = {};
    for (const c of COLUMNS[table]) map[c.name] = c.type;
    return map;
  }

  function readRow(table, header, values, rowNumber) {
    const t = types(table);
    const row = { _row: rowNumber };
    header.forEach((name, i) => {
      if (t[name]) row[name] = decode(t[name], values[i]);
    });
    return row;
  }

  // A closed year's rows of an archived table (rulebook 23.4), read from
  // its checked file once per request. They come first, numbered below 1
  // so they can't be written.
  const yearFiles = {};
  let archivedNo = 0;
  // A year's archive file as it is on Drive (compressed), from the cache
  // when it is there: fetching it from Drive on every request cost seconds.
  function yearBytes(y) {
    const key = `Y:${y.year}:${y.checksum}`;
    if (!props) props = allProps();
    const on = cache && !props.CACHE_OFF;
    if (on) {
      const head = cacheGetAll([key])[key];
      if (head) {
        const keys = Array.from({ length: Number(head) }, (_, i) => `${key}:${i}`);
        const parts = cacheGetAll(keys);
        if (keys.every((k) => k in parts)) return base64ToBytes(keys.map((k) => parts[k]).join(''));
      }
    }
    const bytes = fileBytes(y.file_id);
    const text = bytesToBase64(bytes);
    if (on && text.length <= CACHE_MAX) {
      const out = {};
      let chunks = 0;
      for (let i = 0; i < text.length; i += CACHE_CHUNK) out[`${key}:${chunks++}`] = text.slice(i, i + CACHE_CHUNK);
      out[key] = String(chunks);
      try {
        cachePutAll(out, ARCHIVE_SECONDS);
      } catch (err) {
        // Not kept: read from Drive again next time.
      }
    }
    return bytes;
  }

  // A year still moving (its rows not all out of the live table yet) gives
  // only the rows already gone, so none is counted twice.
  function archiveRows(table, live = [], from = '') {
    if (!ARCHIVED[table]) return [];
    // Only the years that reach `from`, when one is given.
    const years = all('Year_Archives').filter((y) => !from || !(y.status === 'done' && y.cut && y.cut < from)).sort((a, b) => a.year - b.year);
    const liveIds = years.some((y) => y.status === 'moving') ? new Set(live.map((r) => r.id)) : null;
    const out = [];
    for (const y of years) {
      if (!yearFiles[y.year]) yearFiles[y.year] = JSON.parse(JSON.parse(gunzipText(yearBytes(y))).data).tables;
      const grid = yearFiles[y.year][table];
      if (!grid || grid.length < 2) continue;
      const header = grid[0].map(String);
      for (const values of grid.slice(1)) {
        const row = readRow(table, header, values, 0);
        if (y.status === 'moving' && liveIds.has(row.id)) continue;
        out.push({ ...row, _row: --archivedNo });
      }
    }
    return out;
  }
  const withArchive = (table, rows) => (ARCHIVED[table] ? [...archiveRows(table, rows), ...rows] : rows);

  // Running totals (rulebook 25). `pairsOf(row)` gives a row's [key, amount]
  // pairs (an account's cash, a person's due …); the result is every key's
  // sum over the table's rows dated up to `upTo` (all, when not given).
  // A closed year's rows never change, so their sums are worked out once
  // and remembered (by year, by this build of the app and by `name`); only
  // the live rows are added up each time, and the year's rows aren't read.
  // A date inside a closed year, or a year still moving, is added up row by
  // row from everything, as before. The figures are the same either way.
  // `merge` joins two amounts of a key: added, unless given (the earlier
  // or later of two dates, say).
  const adder = (pairsOf, merge) => (into, rows) => {
    for (const r of rows) for (const [k, v] of pairsOf(r)) if (v) into[k] = k in into ? merge(into[k], v) : v;
    return into;
  };
  const plus = (a, b) => a + b;

  function totals(table, name, pairsOf, upTo, merge = plus) {
    const rule = ARCHIVED[table];
    const add = adder(pairsOf, merge);
    const within = (r) => !upTo || r[rule.date] <= upTo;
    if (!rule) return add({}, all(table));
    const years = all('Year_Archives');
    // Carried forward only when every closed year ended by that date.
    if (!years.length || !years.every((y) => y.status === 'done' && y.cut && (!upTo || y.cut <= upTo))) return add({}, all(table).filter(within));
    const out = {};
    for (const y of years) for (const [k, v] of Object.entries(carriedOf(y, table, name, add))) out[k] = k in out ? merge(out[k], v) : v;
    return add(out, live(table).filter(within));
  }

  // Whether every closed year ended before this date, so its rows are all
  // older (a year still moving, or archived before its last day was kept,
  // can't say).
  const closedBefore = (date) => all('Year_Archives').every((y) => y.status === 'done' && y.cut && y.cut < date);

  // The closed years of a table as a whole: how many rows they hold and
  // their last day; null when that can't be said without reading them.
  function closedYears(table) {
    const years = all('Year_Archives');
    if (!closedBefore('9999')) return null;
    return { count: years.reduce((n, y) => n + ((y.counts || {})[table] || 0), 0), cut: years.reduce((d, y) => (y.cut > d ? y.cut : d), '') };
  }

  // A table's rows dated from `from` on, and any older ones still live:
  // without reading the closed years when they all ended before it. For
  // what only looks at recent days (a day's shift, this month's entries).
  function since(table, from) {
    if (!ARCHIVED[table] || rowsCache[table] || !all('Year_Archives').length) return all(table);
    if (closedBefore(from)) return live(table);
    // Some closed years reach that date: theirs are added, older ones not.
    const rows = live(table);
    return [...archiveRows(table, rows, from), ...rows];
  }

  // How many rows a table has, without reading its closed years.
  function count(table) {
    const closed = ARCHIVED[table] ? closedYears(table) : { count: 0 };
    return closed ? live(table).length + closed.count : all(table).length;
  }

  // The closed years' part of totals() alone (null when it can't be said):
  // to see whether anything older than the live rows could matter.
  function carried(table, name, pairsOf) {
    const years = all('Year_Archives');
    if (!years.every((y) => y.status === 'done')) return null;
    const out = {};
    for (const y of years) for (const [k, v] of Object.entries(carriedOf(y, table, name, adder(pairsOf, plus)))) out[k] = (out[k] || 0) + v;
    return out;
  }

  // One closed year's sums for totals(); from the cache, else from the
  // year's rows (then kept).
  function carriedOf(y, table, name, add) {
    const key = `C:${y.year}:${y.checksum}:${buildId()}:${table}:${name}`;
    if (!props) props = allProps();
    const on = cache && !props.CACHE_OFF;
    const hit = on ? cacheGetAll([key])[key] : null;
    if (hit) return JSON.parse(hit);
    if (!yearFiles[y.year]) yearFiles[y.year] = JSON.parse(JSON.parse(gunzipText(yearBytes(y))).data).tables;
    const grid = yearFiles[y.year][table] || [];
    const header = (grid[0] || []).map(String);
    const rows = grid.slice(1).map((values) => readRow(table, header, values, 0));
    const made = add({}, rows);
    if (on) {
      try {
        cachePutAll({ [key]: JSON.stringify(made) }, ARCHIVE_SECONDS);
      } catch (err) {
        // Not kept: worked out again next time.
      }
    }
    return made;
  }

  // The rows still in the live table: every row of a table that is never
  // archived; for one that is, without its closed years. For lists of what
  // is waiting, to check or owed, which the archive always leaves live
  // (server/store/archived.js), so closed years needn't be read for them.
  function live(table) {
    if (!ARCHIVED[table] || !all('Year_Archives').length) return all(table);
    if (rowsCache[table]) return rowsCache[table].filter((r) => r._row >= 2);
    if (!liveCache[table]) liveCache[table] = readLive(table);
    return liveCache[table];
  }

  function all(table) {
    if (rowsCache[table]) return rowsCache[table];
    if (liveCache[table]) {
      rowsCache[table] = withArchive(table, liveCache[table]);
      delete liveCache[table];
      return rowsCache[table];
    }
    rowsCache[table] = withArchive(table, readLive(table));
    return rowsCache[table];
  }

  // A table's live rows, from the cache or the sheet.
  function readLive(table) {
    if (useCache(table)) {
      const hit = cached(table);
      if (hit) {
        fromCache.add(table);
        return hit.values.map((v, i) => readRow(table, hit.header, v, i + 2));
      }
    }
    flushTable(table);
    const wasOpen = Boolean(sheets[table]);
    const opened = open(table, true);
    const { sheet, header } = opened;
    let values;
    if (!wasOpen && opened.rows) {
      // Read with the header just now: drop trailing empty rows, and pad or
      // cut each row to the header (new columns are empty).
      values = opened.rows.map((v) => header.map((_, i) => (i < v.length ? v[i] : '')));
      while (values.length && values[values.length - 1].every((v) => v === '' || v === null)) values.pop();
      opened.rows = null;
    } else {
      const last = sheet.getLastRow();
      values = last > 1 ? sheet.getRange(2, 1, last - 1, header.length).getValues() : [];
    }
    if (useCache(table)) keep(table, header, values);
    return values.map((v, i) => readRow(table, header, v, i + 2));
  }

  // A table about to be changed is read again from the sheet if this
  // request had it from the cache, so nothing stale is written back.
  function fresh(table) {
    bypass.add(table);
    delete liveCache[table];
    if (!fromCache.has(table)) return;
    fromCache.delete(table);
    delete rowsCache[table];
  }

  // Finds the first row whose column equals value, without reading the
  // table (from the whole table when it can come from the cache).
  function findOne(table, column, value) {
    if (!rowsCache[table] && useCache(table)) {
      // Among the live rows first: a closed year is read only for a row
      // that isn't there.
      const hit = live(table).find((r) => r[column] === value);
      if (hit) return hit;
      all(table);
    }
    if (rowsCache[table]) return rowsCache[table].find((r) => r[column] === value) || null;
    flushTable(table);
    const { sheet, header } = open(table);
    const col = header.indexOf(column) + 1;
    const last = sheet.getLastRow();
    const cell = col && last > 1 ? sheet.getRange(2, col, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext() : null;
    if (!cell) return col && ARCHIVED[table] ? archiveRows(table).find((r) => r[column] === value) || null : null;
    const rowNumber = cell.getRow();
    return readRow(table, header, sheet.getRange(rowNumber, 1, 1, header.length).getValues()[0], rowNumber);
  }

  function get(table, id) {
    return findOne(table, 'id', id);
  }

  function encodeRow(table, row) {
    const t = types(table);
    return open(table).header.map((name) => (t[name] ? encode(t[name], row[name]) : ''));
  }

  function writeRow(table, rowNumber, row) {
    (pending[table] ||= new Map()).set(rowNumber, encodeRow(table, row));
  }

  // Writes a table's waiting rows, one sheet call per run of rows.
  function flushTable(table) {
    const rows = pending[table];
    if (!rows || !rows.size) return;
    delete pending[table];
    const opened = open(table);
    const { sheet, header } = opened;
    const t = types(table);
    const formats = header.map((name) => (t[name] === 'n' ? 'General' : '@'));
    const numbers = [...rows.keys()].sort((a, b) => a - b);
    // New rows past the sheet's grid: it grows first, with room to spare
    // (a range outside the grid can't be written).
    const last = numbers[numbers.length - 1];
    if (opened.maxRows === undefined || last > opened.maxRows) opened.maxRows = sheet.getMaxRows();
    if (last > opened.maxRows) {
      sheet.insertRowsAfter(opened.maxRows, last - opened.maxRows + GROW_ROWS);
      opened.maxRows = last + GROW_ROWS;
    }
    for (let i = 0; i < numbers.length;) {
      let j = i;
      while (j + 1 < numbers.length && numbers[j + 1] === numbers[j] + 1) j++;
      const run = numbers.slice(i, j + 1);
      const range = sheet.getRange(run[0], 1, run.length, header.length);
      range.setNumberFormats(run.map(() => formats));
      range.setValues(run.map((n) => rows.get(n)));
      for (const n of run) flushed.add(`${table}:${n}`);
      i = j + 1;
    }
  }

  // For a read that made rows (a notification brought up to date, a list
  // opened and logged) without holding the lock: called once it holds it.
  // A row another request has added since takes the place this one chose,
  // so its new rows move down past the sheet's last row before going out.
  function flushAfterRead() {
    for (const table of Object.keys(pending)) {
      const mine = (added[table] || []).filter((n) => pending[table].has(n));
      if (!mine.length) continue;
      const shift = open(table).sheet.getLastRow() + 1 - Math.min(...mine);
      if (shift <= 0) continue;
      const moved = new Map([...pending[table]].map(([n, row]) => [mine.includes(n) ? n + shift : n, row]));
      pending[table] = moved;
    }
    flush();
  }

  // Everything waiting goes to the sheets, and changed tables get new
  // versions (one property write).
  function flush() {
    for (const table of Object.keys(pending)) flushTable(table);
    if (!dirty.size) return;
    const versions = {};
    for (const table of dirty) versions[versionKey(table)] = uuid();
    dirty.clear();
    setProps(versions);
    if (props) for (const key of Object.keys(versions)) delete props[key];
  }

  function publicView(table, row) {
    const hidden = new Set(TABLES[table].secret || []);
    const out = {};
    for (const c of TABLES[table].columns) {
      const name = parseColumn(c).name;
      if (!hidden.has(name)) out[name] = row[name];
    }
    return out;
  }

  function audit(table, recordId, before, after) {
    if (TABLES[table].log) return;
    insert('Audit_Log', {
      user_id: actor.id,
      user_name: actor.name,
      action: context.action,
      table_name: table,
      record_id: recordId,
      before,
      after,
      reason: context.reason || '',
      op_id: context.op_id,
    });
  }

  function insert(table, data) {
    fresh(table);
    const row = {
      ...data,
      id: data.id || newId(TABLES[table].prefix),
      created_at: nowIso,
      created_by: actor.id,
      updated_at: nowIso,
      updated_by: actor.id,
      version: 1,
    };
    if (!nextRow[table]) {
      flushTable(table);
      nextRow[table] = Math.max(open(table).sheet.getLastRow(), 1) + 1;
    }
    const rowNumber = nextRow[table]++;
    (added[table] ||= []).push(rowNumber);
    writeRow(table, rowNumber, row);
    if (journal) journal.push({ table, rowNumber, before: null });
    touched(table);
    row._row = rowNumber;
    delete liveCache[table];
    if (rowsCache[table]) rowsCache[table].push(row);
    audit(table, row.id, null, publicView(table, row));
    return row;
  }

  // `version` must match the stored version, or the edit is refused.
  // `unlogged`: columns emptied because nobody needs them any more (the
  // nightly clean-up); the log names them without a copy of what they held.
  function update(table, given, patch, version, unlogged = []) {
    let current = given;
    if (fromCache.has(table)) {
      fresh(table);
      current = findOne(table, 'id', given.id);
      if (!current) throw new AppError('NOT_FOUND');
      // Changed by someone since the copy it was read from.
      if (version === undefined && current.version !== given.version) throw new AppError('CONFLICT', { by: current.updated_by });
    }
    // A closed year's archived row is never changed.
    if (current._row < 1) throw new AppError('CONFLICT', { by: '' });
    if (version !== undefined && version !== current.version) {
      throw new AppError('CONFLICT', { by: current.updated_by });
    }
    const row = { ...current, ...patch, updated_at: nowIso, updated_by: actor.id, version: current.version + 1 };
    if (journal && !journal.some((j) => j.table === table && j.rowNumber === current._row)) journal.push({ table, rowNumber: current._row, before: current });
    writeRow(table, current._row, row);
    touched(table);
    delete liveCache[table];
    if (rowsCache[table]) rowsCache[table] = rowsCache[table].map((r) => (r._row === row._row ? row : r));
    const before = {};
    const after = {};
    const shown = publicView(table, row);
    const old = publicView(table, current);
    for (const key of Object.keys(shown)) {
      if (JSON.stringify(shown[key]) !== JSON.stringify(old[key])) {
        before[key] = old[key];
        after[key] = shown[key];
      }
    }
    // A change to a secret column is logged by name, never by value.
    for (const key of TABLES[table].secret || []) {
      if (row[key] !== current[key]) {
        before[key] = '***';
        after[key] = '***';
      }
    }
    for (const key of unlogged) if (before[key]) before[key] = '***';
    if (Object.keys(after).length) audit(table, row.id, before, after);
    return row;
  }

  return {
    now,
    nowIso,
    setActor(next) {
      actor = { id: next.id, name: next.display_name || next.name || '' };
    },
    setContext(next) {
      context = next;
    },
    // A write request: journal every change from here on.
    begin() {
      journal = [];
    },
    // Undo every change since begin(): changed rows get their earlier
    // values back, and added rows are removed (they are the last rows, and
    // the write lock is held, so nothing came after them).
    rollback() {
      if (!journal) return;
      const done = journal;
      journal = null;
      const onSheet = (j) => flushed.has(`${j.table}:${j.rowNumber}`);
      // Rows not yet written are simply dropped; written ones are undone.
      for (const j of done) if (pending[j.table]) pending[j.table].delete(j.rowNumber);
      for (const j of done.filter((x) => x.before && onSheet(x))) {
        writeRow(j.table, j.rowNumber, j.before);
        flushTable(j.table);
      }
      for (const j of done.filter((x) => !x.before && onSheet(x)).sort((a, b) => b.rowNumber - a.rowNumber)) open(j.table).sheet.deleteRow(j.rowNumber);
      for (const table of new Set(done.map((j) => j.table))) {
        delete rowsCache[table];
        delete liveCache[table];
        delete nextRow[table];
        touched(table);
      }
      flush();
    },
    // Removes these live rows of a table (sheet row numbers) once a closed
    // year's rows are safely archived: each run of rows deleted whole, the
    // last first, so a stop part-way leaves every row either live or gone,
    // never doubled or blanked. Everything waiting is written first; the
    // table is read afresh after.
    dropRows(table, rowNumbers) {
      flush();
      const { sheet } = open(table);
      const runs = [];
      for (const n of [...new Set(rowNumbers)].sort((a, b) => b - a)) {
        const run = runs[runs.length - 1];
        if (run && run.from === n + 1) run.from = n;
        else runs.push({ from: n, to: n });
      }
      for (const run of runs) sheet.deleteRows(run.from, run.to - run.from + 1);
      for (const store of [sheets, rowsCache, liveCache, nextRow]) delete store[table];
      fromCache.delete(table);
      bypass.add(table);
      touched(table);
      flush();
    },
    // Removes a table's first `count` rows (the oldest: the activity log
    // once they are archived). Everything waiting is written first.
    dropFirst(table, count) {
      flush();
      open(table).sheet.deleteRows(2, count);
      for (const store of [sheets, rowsCache, liveCache, nextRow]) delete store[table];
      fromCache.delete(table);
      bypass.add(table);
      touched(table);
      flush();
    },
    // After the app switched to other spreadsheets (a restore or reset):
    // everything waiting is written first, then this request forgets what
    // it had open and read, and can't undo what came before.
    forget() {
      flush();
      journal = null;
      for (const store of [spreadsheets, sheets, rowsCache, liveCache, nextRow]) for (const key of Object.keys(store)) delete store[key];
      fromCache.clear();
      flushed.clear();
    },
    // Changes so far stay even if the write then fails (a wrong password
    // still counts towards the lockout).
    commit() {
      flush();
      if (journal) journal = [];
    },
    // The reason given for this write (a cancellation, a duplicate), kept in the activity log.
    setReason(reason) {
      context = { ...context, reason };
    },
    live,
    since,
    count,
    carried,
    closedBefore,
    closedYears,
    totals,
    flush,
    flushAfterRead,
    hasWaiting: () => Object.values(pending).some((rows) => rows.size),
    all,
    get,
    findOne,
    insert,
    update,
  };
}
