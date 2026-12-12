// A fake of the Google Apps Script services the server uses, for the local
// preview and the tests. It runs the real server bundle (dist/gas/Code.js) in
// a sandbox. State is a plain object that the caller may save to disk.
//
// Like real Sheets, a cell whose format is not plain text ('@') turns a
// number-looking string into a number, so a missing text format shows up
// here as it would in production.

import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const unsigned = (bytes) => Buffer.from(typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes.map((b) => b & 255));

// A sheet's grid: new sheets are 1000 rows by 26 columns, as in Sheets.
const maxRows = (sheet) => sheet.rows ?? Math.max(1000, sheet.cells.length);
const maxCols = (sheet) => sheet.cols ?? Math.max(26, ...sheet.cells.map((line) => (line || []).length));

function makeRange(sheet, row, col, rows, cols, tally) {
  // Like Sheets: a range outside the grid can't be had.
  if (row < 1 || col < 1 || row + rows - 1 > maxRows(sheet) || col + cols - 1 > maxCols(sheet)) {
    throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
  }
  const cells = sheet.cells;
  const range = {
    getRow: () => row,
    getValues() {
      tally('reads');
      const out = [];
      for (let r = 0; r < rows; r++) {
        const line = cells[row - 1 + r] || [];
        const values = [];
        for (let c = 0; c < cols; c++) {
          const v = line[col - 1 + c];
          values.push(v === undefined || v === null ? '' : v);
        }
        out.push(values);
      }
      return out;
    },
    setValues(values) {
      values.forEach((line, r) => {
        const target = cells[row - 1 + r] || (cells[row - 1 + r] = []);
        const formats = (sheet.formats[row - 1 + r] || []);
        line.forEach((v, c) => {
          const plain = formats[col - 1 + c] === '@';
          // Like Sheets: a leading apostrophe keeps text as written (and is
          // not stored); "=" starts a formula whatever the format.
          if (typeof v === 'string' && v[0] === "'") target[col - 1 + c] = v.slice(1);
          else if (typeof v === 'string' && v[0] === '=') target[col - 1 + c] = '#FORMULA';
          else target[col - 1 + c] = !plain && typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
        });
      });
      for (let r = 0; r < cells.length; r++) if (!cells[r]) cells[r] = [];
      return range;
    },
    clearContent() {
      for (let r = 0; r < rows; r++) {
        const line = cells[row - 1 + r];
        if (line) for (let c = 0; c < cols; c++) line[col - 1 + c] = '';
      }
      return range;
    },
    setNumberFormats(formats) {
      formats.forEach((line, r) => {
        const target = sheet.formats[row - 1 + r] || (sheet.formats[row - 1 + r] = []);
        line.forEach((f, c) => { target[col - 1 + c] = f; });
      });
      for (let r = 0; r < sheet.formats.length; r++) if (!sheet.formats[r]) sheet.formats[r] = [];
      return range;
    },
    createTextFinder(text) {
      let whole = false;
      const finder = {
        matchEntireCell(flag) { whole = flag; return finder; },
        findNext() {
          const values = range.getValues();
          for (let r = 0; r < values.length; r++) {
            for (let c = 0; c < values[r].length; c++) {
              const v = String(values[r][c]);
              if (whole ? v === text : v.includes(text)) return makeRange(sheet, row + r, col + c, 1, 1, tally);
            }
          }
          return null;
        },
      };
      return finder;
    },
  };
  return range;
}

function makeSheet(sheet, tally) {
  return {
    getLastRow() {
      for (let r = sheet.cells.length; r > 0; r--) {
        if ((sheet.cells[r - 1] || []).some((v) => v !== '' && v !== undefined && v !== null)) return r;
      }
      return 0;
    },
    getLastColumn() {
      return sheet.cells.reduce((max, line) => Math.max(max, (line || []).length), 0);
    },
    getRange: (row, col, rows = 1, cols = 1) => makeRange(sheet, row, col, rows, cols, tally),
    getDataRange() {
      const self = makeSheet(sheet, tally);
      return makeRange(sheet, 1, 1, Math.max(self.getLastRow(), 1), Math.max(self.getLastColumn(), 1), tally);
    },
    deleteRow(row) {
      makeSheet(sheet, tally).deleteRows(row, 1);
    },
    getName: () => sheet.name,
    getMaxRows: () => maxRows(sheet),
    getMaxColumns: () => maxCols(sheet),
    insertRowsAfter(after, n) {
      const size = maxRows(sheet);
      sheet.cells.splice(after, 0, ...Array.from({ length: Math.min(n, Math.max(sheet.cells.length - after, 0)) }, () => []));
      sheet.formats.splice(after, 0, ...Array.from({ length: Math.min(n, Math.max(sheet.formats.length - after, 0)) }, () => []));
      sheet.rows = size + n;
    },
    insertColumnsAfter(after, n) {
      const size = maxCols(sheet);
      for (const line of [...sheet.cells, ...sheet.formats]) if (line && line.length > after) line.splice(after, 0, ...Array(n).fill(''));
      sheet.cols = size + n;
    },
    deleteRows(start, n) {
      const size = maxRows(sheet);
      sheet.cells.splice(start - 1, n);
      sheet.formats.splice(start - 1, n);
      sheet.rows = size - n;
    },
    deleteColumns(start, n) {
      const size = maxCols(sheet);
      for (const line of [...sheet.cells, ...sheet.formats]) if (line) line.splice(start - 1, n);
      sheet.cols = size - n;
    },
  };
}

function makeSpreadsheet(id, book, tally) {
  return {
    getId: () => id,
    getSheetByName: (name) => (book.sheets[name] ? makeSheet(book.sheets[name], tally) : null),
    insertSheet(name) {
      book.sheets[name] = { name, cells: [], formats: [], rows: 1000, cols: 26 };
      return makeSheet(book.sheets[name], tally);
    },
    getSheets: () => Object.entries(book.sheets).map(([name, sheet]) => makeSheet(Object.assign(sheet, { name }), tally)),
  };
}

// state.files: Drive files {name, mime, data (base64), trashed}.
// state.ocr: text that "text reading" returns for a file name (tests and
// preview set it; there is no real text recognition on this computer).
// state.fetch: replies for UrlFetchApp by URL start, or none (no network).
// state.gmail: the mailbox's threads [{id, labels: [name], messages:
// [{from, attachments: [{name, mime, data (base64)}]}]}] (made-up mail).
export function emptyState() {
  return { props: {}, books: {}, files: {}, ocr: {}, fetch: {}, mails: [] };
}

function blob(bytes, mime, name) {
  const buf = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : unsigned(bytes);
  return {
    getBytes: () => signed(buf),
    getDataAsString: () => buf.toString('utf8'),
    getContentType: () => mime,
    getName: () => name,
    // A stand-in PDF: the page itself after a PDF header.
    getAs: (type) => blob(Buffer.concat([Buffer.from('%PDF-1.4 stand-in\n'), buf]), type, name.replace(/\.html$/, '.pdf')),
    _buf: buf,
  };
}

function driveServices(state, tally) {
  state.files = state.files || {};
  state.ocr = state.ocr || {};
  state.fetch = state.fetch || {};
  const file = (id) => {
    // A spreadsheet is a Drive file too (it can be binned).
    const book = state.books && state.books[id];
    if (book) return { getId: () => id, setTrashed: (v) => { book.trashed = v; }, isTrashed: () => Boolean(book.trashed), getSize: () => 0 };
    const f = state.files[id];
    if (!f) throw new Error(`No file ${id}`);
    return {
      getId: () => id,
      isTrashed: () => Boolean(f.trashed),
      getSize: () => Buffer.from(f.data, 'base64').length,
      getBlob: () => {
        tally('files');
        return blob(signed(Buffer.from(f.data, 'base64')), f.mime, f.name);
      },
      setTrashed: (v) => { f.trashed = v; },
      setName: (name) => { f.name = name; },
      moveTo: (to) => { f.folder = to.getId(); },
    };
  };
  const folder = (id) => ({
    getId: () => id,
    createFolder: (name) => folder(`FOLDER-${name}-${crypto.randomUUID().slice(0, 8)}`),
    createFile: (b) => {
      const fid = `FILE-${crypto.randomUUID()}`;
      state.files[fid] = { name: b.getName(), mime: b.getContentType(), data: b._buf.toString('base64'), trashed: false, folder: id };
      return file(fid);
    },
  });
  return {
    DriveApp: {
      createFolder: (name) => folder(`FOLDER-${name}`),
      getFolderById: (id) => folder(id),
      getFileById: (id) => file(id),
      // What the files take (spreadsheets counted as nothing, as on Google).
      getStorageUsed: () => Object.values(state.files).reduce((sum, f) => sum + Buffer.from(f.data, 'base64').length, 0),
      getStorageLimit: () => 15 * 1024 ** 3,
    },
    Drive: {
      Files: {
        create(meta, b) {
          const id = `DOC-${crypto.randomUUID()}`;
          state.files[id] = { name: meta.name, mime: meta.mimeType, data: Buffer.from(state.ocr[b.getName()] || '', 'utf8').toString('base64'), trashed: false };
          return { id };
        },
      },
    },
    DocumentApp: {
      openById: (id) => ({ getBody: () => ({ getText: () => Buffer.from(state.files[id].data, 'base64').toString('utf8') }) }),
    },
    UrlFetchApp: {
      fetch(url) {
        const key = Object.keys(state.fetch).find((k) => url.startsWith(k));
        if (!key) throw new Error('No network on this computer');
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify(state.fetch[key]) };
      },
    },
  };
}

// A stand-in mailbox: labels are names on each thread.
function gmailService(state) {
  const threads = () => (state.gmail ||= []);
  const label = (name) => ({ _name: name });
  const thread = (t) => ({
    getId: () => t.id,
    getMessages: () => t.messages.map((m) => ({
      getFrom: () => m.from,
      getAttachments: () => (m.attachments || []).map((a) => {
        const buf = Buffer.from(a.data, 'base64');
        return { getName: () => a.name, getContentType: () => a.mime, getSize: () => buf.length, getBytes: () => signed(buf) };
      }),
    })),
    removeLabel: (l) => { t.labels = t.labels.filter((n) => n !== l._name); },
    addLabel: (l) => { t.labels = [...new Set([...t.labels, l._name])]; },
  });
  return {
    getUserLabelByName: (name) => (threads().some((t) => t.labels.includes(name)) || (state.gmailLabels || []).includes(name)
      ? { ...label(name), getThreads: (start, max) => threads().filter((t) => t.labels.includes(name)).slice(start, start + max).map(thread) } : null),
    createLabel: (name) => {
      (state.gmailLabels ||= []).push(name);
      return label(name);
    },
    getThreadById: (id) => thread(threads().find((t) => t.id === id)),
  };
}

// The server's clock: the real one, or state.now (ms) when a test sets it.
function clockOf(state) {
  const Real = Date;
  return class ShopDate extends Real {
    constructor(...args) {
      if (args.length || state.now === undefined) super(...args);
      else super(state.now);
    }

    static now() {
      return state.now === undefined ? Real.now() : state.now;
    }
  };
}

// state.counts: when a test sets it ({}), the calls made to Google are
// counted there: spreadsheets opened (opens), ranges read (reads), cache
// lookups (cache) and Drive files read (files).
export function gasGlobals(state) {
  const tally = (what) => {
    if (state.counts) state.counts[what] = (state.counts[what] || 0) + 1;
  };
  return {
    Date: clockOf(state),
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in state.props ? state.props[k] : null),
        getProperties: () => ({ ...state.props }),
        setProperty: (k, v) => { state.props[k] = String(v); },
        setProperties: (values) => { for (const [k, v] of Object.entries(values)) state.props[k] = String(v); },
        deleteProperty: (k) => { delete state.props[k]; },
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    // A cache kept with the state (lost when the preview restarts, like
    // Google's, which also drops entries when it needs room).
    CacheService: {
      getScriptCache: () => {
        const store = (state.cache ||= {});
        return {
          getAll: (keys) => {
            tally('cache');
            return Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]));
          },
          putAll: (values) => { Object.assign(store, values); },
        };
      },
    },
    // Emails are kept, not sent. state.quota: a test's own daily limit (used
    // up as sent); state.badMail: addresses Gmail refuses.
    MailApp: {
      sendEmail: (mail) => {
        if ((state.badMail || []).includes(mail.to)) throw new Error(`Invalid email: ${mail.to}`);
        if (state.quota !== undefined) {
          if (state.quota <= 0) throw new Error('Service invoked too many times for one day: email.');
          state.quota--;
        }
        (state.mails ||= []).push({ ...mail, attachments: (mail.attachments || []).map((a) => a.getName()) });
      },
      getRemainingDailyQuota: () => state.quota ?? 100,
    },
    GmailApp: gmailService(state),
    // Triggers are kept by handler name; the log keeps what was written.
    ScriptApp: {
      getProjectTriggers: () => (state.triggers || []).map((name) => ({ getHandlerFunction: () => name })),
      newTrigger: (name) => ({ timeBased: () => ({ everyHours: () => ({ create: () => { (state.triggers ||= []).push(name); } }) }) }),
    },
    Logger: { log: (text) => { (state.log ||= []).push(String(text)); } },
    // The page the Apps Script address opens: its file name and title.
    HtmlService: {
      createHtmlOutputFromFile: (name) => {
        const out = { file: name, title: '', setTitle: (v) => { out.title = v; return out; }, addMetaTag: () => out };
        return out;
      },
    },
    SpreadsheetApp: {
      openById(id) {
        if (!state.books[id]) throw new Error(`No spreadsheet ${id}`);
        tally('opens');
        return makeSpreadsheet(id, state.books[id], tally);
      },
      create(name) {
        const id = `SS-${crypto.randomUUID()}`;
        state.books[id] = { name, sheets: {} };
        return makeSpreadsheet(id, state.books[id], tally);
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      newBlob: (data, mime = 'text/plain', name = '') => blob(data, mime, name),
      base64Decode: (text) => signed(Buffer.from(text, 'base64')),
      gzip: (b) => blob(signed(zlib.gzipSync(b._buf)), 'application/x-gzip', `${b.getName()}.gz`),
      ungzip: (b) => blob(signed(zlib.gunzipSync(b._buf)), 'application/octet-stream', ''),
      base64Encode: (bytes) => unsigned(bytes).toString('base64'),
      computeHmacSha256Signature: (value, key) => signed(crypto.createHmac('sha256', unsigned(key)).update(unsigned(value)).digest()),
      computeDigest: (alg, data) => signed(crypto.createHash(alg).update(typeof data === 'string' ? Buffer.from(data, 'utf8') : unsigned(data)).digest()),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(content) {
        const out = { getContent: () => content, setMimeType: () => out };
        return out;
      },
    },
    ...driveServices(state, tally),
    console,
  };
}

// Loads the server bundle into a sandbox that shares `state`.
export function loadServer(bundlePath, state) {
  const context = vm.createContext(gasGlobals(state));
  vm.runInContext(fs.readFileSync(bundlePath, 'utf8'), context, { filename: 'Code.js' });
  return {
    post: (body) => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).getContent()),
    get: (parameter = { health: '1' }) => {
      const out = context.doGet({ parameter });
      return out.getContent ? JSON.parse(out.getContent()) : { page: out.file, title: out.title };
    },
    // The app opened from the Apps Script address (google.script.run).
    run: (body) => JSON.parse(context.api(JSON.stringify(body))),
    job: () => context.jobHourly(),
    initialize: () => context.initialize(),
    selfTest: () => context.runSelfTest(),
  };
}
