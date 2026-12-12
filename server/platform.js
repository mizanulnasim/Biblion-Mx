// The only file that touches Google Apps Script services. Everything else
// goes through these functions, so the local preview can run the same bundle
// against tools/gas-shim.

/* global PropertiesService, LockService, SpreadsheetApp, Utilities, ContentService, MailApp, CacheService */

const props = () => PropertiesService.getScriptProperties();

export function getProp(key) {
  return props().getProperty(key);
}

export function setProp(key, value) {
  props().setProperty(key, String(value));
}

// Several properties in one call.
export function setProps(values) {
  props().setProperties(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])));
}

export function deleteProp(key) {
  props().deleteProperty(key);
}

// Every script property at once (one call).
export function allProps() {
  return props().getProperties();
}

// The script cache: values by key, kept up to `seconds`.
export function cacheGetAll(keys) {
  return CacheService.getScriptCache().getAll(keys);
}

export function cachePutAll(values, seconds) {
  CacheService.getScriptCache().putAll(values, seconds);
}

// Runs fn while holding the script lock, so writes never interleave.
export function withLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return null;
  try {
    return { value: fn() };
  } finally {
    lock.releaseLock();
  }
}

export function openSpreadsheet(id) {
  return SpreadsheetApp.openById(id);
}

export function createSpreadsheet(name) {
  return SpreadsheetApp.create(name);
}

export function uuid() {
  return Utilities.getUuid();
}

export function utf8Bytes(text) {
  return Utilities.newBlob(text).getBytes();
}

export function hmacSha256(valueBytes, keyBytes) {
  return Utilities.computeHmacSha256Signature(valueBytes, keyBytes);
}

export function sha256Bytes(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
}

// An email from the Google account the app runs on (free, within Gmail's
// daily limit).
// attachments: [{name, mime, bytes}].
// html (optional): the email as a page, its pictures (images: name → {bytes,
// mime, name}) shown by name inside it ("cid:name"); body is the plain text.
export function sendMail(to, subject, body, attachments = [], { html, images } = {}) {
  const blob = (a) => Utilities.newBlob(a.bytes, a.mime, a.name);
  MailApp.sendEmail({
    to, subject, body, attachments: attachments.map(blob),
    ...(html ? { htmlBody: html, inlineImages: Object.fromEntries(Object.entries(images || {}).map(([k, v]) => [k, blob(v)])) } : {}),
  });
}

// A PDF of an HTML page, made by Google.
export function htmlToPdf(html, name) {
  return Utilities.newBlob(html, 'text/html', `${name}.html`).getAs('application/pdf').getBytes();
}

/* global HtmlService */

// The app's page (App.html in the Apps Script project, made by the build).
export function appPage() {
  return HtmlService.createHtmlOutputFromFile('App').setTitle('Biblion').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

export function jsonOutput(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Files on Google Drive -------------------------------------------------

/* global DriveApp, Drive, DocumentApp, UrlFetchApp */

export function base64ToBytes(text) {
  return Utilities.base64Decode(text);
}

export function bytesToBase64(bytes) {
  return Utilities.base64Encode(bytes);
}

export function sha256Hex(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map((b) => ((b & 255) + 256).toString(16).slice(1)).join('');
}

// The folder for a path like "uploads/2026-11", made on first use under
// the app's root folder; ids are remembered in Script Properties.
export function folderFor(path) {
  const cached = getProp(`FOLDER:${path}`);
  if (cached) return cached;
  let parentId = getProp('FOLDER_ROOT');
  if (!parentId) {
    parentId = DriveApp.createFolder('Biblion files').getId();
    setProp('FOLDER_ROOT', parentId);
  }
  let walked = '';
  for (const part of path.split('/')) {
    walked = walked ? `${walked}/${part}` : part;
    const known = getProp(`FOLDER:${walked}`);
    parentId = known || DriveApp.getFolderById(parentId).createFolder(part).getId();
    if (!known) setProp(`FOLDER:${walked}`, parentId);
  }
  return parentId;
}

export function saveFile(folderId, name, mime, bytes) {
  return DriveApp.getFolderById(folderId).createFile(Utilities.newBlob(bytes, mime, name)).getId();
}

// A file's name and folder in Drive.
export function placeFile(id, name, folderId) {
  const f = DriveApp.getFileById(id);
  f.setName(name);
  f.moveTo(DriveApp.getFolderById(folderId));
}

// Into Drive's bin (kept there 30 days), or back out of it.
export function trashFile(id, trashed) {
  DriveApp.getFileById(id).setTrashed(trashed);
}

export function fileBytes(id) {
  return DriveApp.getFileById(id).getBlob().getBytes();
}

// The text in a file: as it is for text files; otherwise read by Google
// Drive (a temporary Google Doc made with text recognition, then deleted).
export function readText(id, mime) {
  return blobText(DriveApp.getFileById(id).getBlob(), mime);
}

// The text in a file sent with a request, kept nowhere (a statement read
// for matching).
export function readBytesText(bytes, mime, name) {
  return blobText(Utilities.newBlob(bytes, mime, name), mime);
}

function blobText(blob, mime) {
  if (mime.startsWith('text/')) return blob.getDataAsString();
  const doc = Drive.Files.create({ name: `read-${blob.getName()}`, mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'bn' });
  try {
    return DocumentApp.openById(doc.id).getBody().getText();
  } finally {
    DriveApp.getFileById(doc.id).setTrashed(true);
  }
}

// A JSON GET from a public service (web look-ups of a book); throws when
// it can't be reached or answers with an error.
export function getJson(url, headers = {}) {
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers });
  if (res.getResponseCode() !== 200) throw new Error(`HTTP ${res.getResponseCode()}`);
  return JSON.parse(res.getContentText() || 'null');
}

// A JSON POST to another service (the optional Gemini reading).
export function postJson(url, body) {
  const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
  return { status: res.getResponseCode(), body: JSON.parse(res.getContentText() || 'null') };
}

// ---- Papers forwarded by email (server/modules/mail-intake.js) ----

/* global GmailApp */

// Some of the threads carrying a label in the shop's own Gmail, each with
// its attachments (pictures set inside the message's text are left out):
// [{id, files: [{from, name, mime, size, bytes()}]}]. None when there is
// no such label.
export function labelledMail(label, max) {
  const found = GmailApp.getUserLabelByName(label);
  if (!found) return [];
  return found.getThreads(0, max).map((thread) => ({
    id: thread.getId(),
    files: thread.getMessages().flatMap((m) => m.getAttachments({ includeInlineImages: false }).map((a) => ({
      from: m.getFrom(), name: a.getName(), mime: a.getContentType(), size: a.getSize(), bytes: () => a.getBytes(),
    }))),
  }));
}

// Takes one label off a thread and puts another on (made when it is new).
export function relabelMail(threadId, from, to) {
  const thread = GmailApp.getThreadById(threadId);
  const old = GmailApp.getUserLabelByName(from);
  if (old) thread.removeLabel(old);
  thread.addLabel(GmailApp.getUserLabelByName(to) || GmailApp.createLabel(to));
}

// ---- Deploying (server/kernel/deploy.js) ----

const HOURLY = 'jobHourly';

export function hasHourlyTrigger() {
  return ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === HOURLY);
}

export function addHourlyTrigger() {
  ScriptApp.newTrigger(HOURLY).timeBased().everyHours(1).create();
}

// This build of the server code (set by the build): what is remembered
// from one build is never used by another.
export function buildId() {
  return BIBLION_BUILD;
}

export function mailQuota() {
  return MailApp.getRemainingDailyQuota();
}

// The deployer reads it in the script editor's execution log.
export function report(text) {
  Logger.log(text);
}

// ---- Backups and storage (server/modules/backup.js) ----

// Every sheet of a spreadsheet (or those named) as its values: {name: rows}.
export function sheetGrids(id, only) {
  const out = {};
  for (const sheet of openSpreadsheet(id).getSheets()) {
    if (only && !only.includes(sheet.getName())) continue;
    const rows = sheet.getLastRow();
    const cols = sheet.getLastColumn();
    out[sheet.getName()] = rows && cols ? sheet.getRange(1, 1, rows, cols).getValues() : [];
  }
  return out;
}

// A new spreadsheet holding these sheets: {name: {values, formats}}, the
// formats one per column; the grid grows to fit first.
export function spreadsheetOf(name, sheets) {
  const book = createSpreadsheet(name);
  for (const [sheetName, { values, formats }] of Object.entries(sheets)) {
    const sheet = book.insertSheet(sheetName);
    if (!values.length) continue;
    const rows = sheet.getMaxRows();
    const cols = sheet.getMaxColumns();
    if (values.length > rows) sheet.insertRowsAfter(rows, values.length - rows);
    if (formats.length > cols) sheet.insertColumnsAfter(cols, formats.length - cols);
    const range = sheet.getRange(1, 1, values.length, formats.length);
    range.setNumberFormats(values.map(() => formats));
    range.setValues(values);
  }
  return book.getId();
}

export function gzipText(text, name) {
  return Utilities.gzip(Utilities.newBlob(text, 'application/json', name)).getBytes();
}

export function gunzipText(bytes) {
  return Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip')).getDataAsString();
}

// A Drive file: 'ok', 'trashed' or 'missing'.
export function fileState(id) {
  try {
    return DriveApp.getFileById(id).isTrashed() ? 'trashed' : 'ok';
  } catch (err) {
    return 'missing';
  }
}

// What the Google account's Drive holds, against its limit (bytes).
export function driveUsage() {
  return { used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() };
}

// Each sheet's grid and how much of it is used.
export function sheetSizes(id) {
  return openSpreadsheet(id).getSheets().map((s) => ({ name: s.getName(), rows: s.getMaxRows(), cols: s.getMaxColumns(), used_rows: s.getLastRow(), used_cols: s.getLastColumn() }));
}

// Trims each sheet's grid to what is used (one spare row; the data layer
// grows it again when needed). Returns the cells freed.
export function trimSheets(id) {
  let freed = 0;
  for (const s of openSpreadsheet(id).getSheets()) {
    const rows = s.getMaxRows();
    const cols = s.getMaxColumns();
    const keepRows = Math.max(s.getLastRow(), 1) + 1;
    const keepCols = Math.max(s.getLastColumn(), 1);
    if (rows > keepRows) s.deleteRows(keepRows + 1, rows - keepRows);
    if (cols > keepCols) s.deleteColumns(keepCols + 1, cols - keepCols);
    freed += rows * cols - Math.min(rows, keepRows) * Math.min(cols, keepCols);
  }
  return freed;
}
