// The activity log, read-only. Entries older than audit.archive_years are
// moved once a month into a compressed file on Drive, read back and
// checked before they leave the sheet; an archive can still be opened and
// searched here.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { page } from '../kernel/paging.js';
import { setting } from '../kernel/settings.js';
import { fileBytes, folderFor, getProp, gunzipText, gzipText, saveFile, setProp, sha256Hex, utf8Bytes } from '../platform.js';

// At most this many entries a month, so a run stays well within its time.
const ARCHIVE_MAX = 20000;

function shown(a) {
  return { id: a.id, at: a.created_at, user_name: a.user_name, action: a.action, table_name: a.table_name, record_id: a.record_id, before: a.before, after: a.after, reason: a.reason };
}

// An archive's entries, if its file is as it was written.
export function archived(fileId, checksum) {
  let file = null;
  try {
    file = JSON.parse(gunzipText(fileBytes(fileId)));
  } catch (err) {
    file = null;
  }
  if (!file || typeof file.data !== 'string' || sha256Hex(utf8Bytes(file.data)) !== checksum) throw new AppError('VALIDATION', {}, { archive: { code: 'val.archive_damaged', params: {} } });
  return JSON.parse(file.data).map((a, i) => ({ ...a, _row: i + 2 }));
}

function list(ctx, query) {
  let rows;
  if (query.archive) {
    const a = ctx.db.get('Audit_Archives', query.archive);
    if (!a) throw new AppError('NOT_FOUND');
    rows = archived(a.file_id, a.checksum);
  } else {
    rows = ctx.db.all('Audit_Log');
  }
  const result = page(rows, query, (a) => `${a.created_at.slice(0, 10)} ${a.user_name} ${a.action} ${a.table_name} ${a.record_id} ${a.reason}`);
  return { ...result, items: result.items.map(shown) };
}

function archives(ctx) {
  return ctx.db.all('Audit_Archives').sort((a, b) => (a.from < b.from ? 1 : -1)).map((a) => ({ id: a.id, from: a.from, to: a.to, rows: a.rows }));
}

// Entries of the log written to a checked file on Drive, read back, and
// listed; they leave the log after. Also for a closed year's activity
// (server/modules/year-archive.js).
export function saveActivity(db, entries) {
  const rows = entries.map(({ _row, ...a }) => a);
  const data = JSON.stringify(rows);
  const checksum = sha256Hex(utf8Bytes(data));
  const name = `activity-${rows[0].created_at.slice(0, 10)}-${rows[rows.length - 1].created_at.slice(0, 10)}.json.gz`;
  const fileId = saveFile(folderFor('Activity archive'), name, 'application/gzip', gzipText(JSON.stringify({ app: 'biblion', kind: 'activity', format: 1, checksum, data }), name));
  if (archived(fileId, checksum).length !== rows.length) throw new Error('The archive did not read back as written');
  // Listed first, so a stop before the entries leave loses nothing.
  return db.insert('Audit_Archives', { from: rows[0].created_at, to: rows[rows.length - 1].created_at, rows: rows.length, file_id: fileId, name, checksum });
}

// The hourly job: once a month, the oldest entries past the cut-off.
export function archiveAudit(db) {
  const month = new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 7);
  if (getProp('AUDIT_ARCHIVE_MONTH') === month) return 0;
  const cutoff = new Date(db.now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - setting(db, 'audit.archive_years'));
  const all = db.all('Audit_Log').slice().sort((a, b) => a._row - b._row);
  let count = 0;
  while (count < all.length && count < ARCHIVE_MAX && all[count].created_at < cutoff.toISOString()) count++;
  if (count) {
    saveActivity(db, all.slice(0, count));
    db.flush();
    db.dropFirst('Audit_Log', count);
  }
  // A full run comes back next hour for the rest.
  if (count < ARCHIVE_MAX) setProp('AUDIT_ARCHIVE_MONTH', month);
  return count;
}

// Kept in the activity log: an entry removed from a phone before it was
// sent, and why.
function removedOnPhone(ctx, { reason, label, action, op_id: opId }) {
  const row = ctx.db.insert('Audit_Log', {
    user_id: ctx.user.id, user_name: ctx.user.display_name, action: 'saved.removed', table_name: '', record_id: opId || '',
    before: null, after: { label: label || '', action: action || '' }, reason, op_id: '',
  });
  return saved(row.id);
}

export const AUDIT_HANDLERS = { 'audit.list': list, 'audit.archives': archives, 'saved.removed': removedOnPhone };
