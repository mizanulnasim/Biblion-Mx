// Papers attached inside a form (rulebook 15, M90): a photo or file picked
// in a form is sent at once and kept "staged"; saving the form links it to
// the record made, and the hourly job clears staged files never linked
// after a day. A paper from the library, or one kept "not linked yet", is
// linked the same way (Documents: "Attach to a record").
//
// Records a paper can go on: money entries, deliveries and expense claims,
// each showing its paper. The person must be able to see the record and
// open the paper; a sensitive paper (staff papers, licences) stays where it was filed, and a
// shareholders' private paper stays theirs alone (file-access.js).

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { base64ToBytes, sha256Hex, trashFile } from '../platform.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { matcher } from '../../shared/lib/search.js';
import { maySeeRecord, mayOpen } from './file-access.js';
import { placeStored, storeFile } from './files.js';
import { staffOfUser } from './staff.js';

const DAY_MS = 86400000;
const CHOICES = 40;
const fieldError = (fields) => new AppError('VALIDATION', {}, fields);

// The records a paper can be attached to, by kind: the table, who may list
// them, the record's own rows the person sees, and how a row is named.
const RECORDS = {
  money: {
    table: 'Transactions', may: (ctx) => ctx.can('acc.entry'),
    rows: (ctx, rows) => rows.filter((r) => r.status === 'active' && (ctx.can('acc.view_all') || r.entered_by === ctx.user.id)),
    title: (db, r) => [(db.get('Suppliers', r.party_id) || {}).name, r.ref, r.note].filter(Boolean).join(' · '),
  },
  delivery: {
    table: 'Deliveries', may: (ctx) => ctx.can('books.view'),
    rows: (ctx, rows) => rows.filter((r) => r.status !== 'rejected'),
    title: (db, r) => [(db.get('Suppliers', r.publisher_id) || {}).name, r.challan].filter(Boolean).join(' · '),
  },
  claim: {
    table: 'Expense_Claims', may: () => true,
    rows: (ctx, rows) => {
      const me = staffOfUser(ctx.db, ctx.user.id);
      return rows.filter((r) => r.status !== 'withdrawn' && (ctx.can('acc.expense') || (me && r.staff_id === me.id)));
    },
    title: (db, r) => [(db.get('Staff', r.staff_id) || {}).name, r.note].filter(Boolean).join(' · '),
  },
};
const TABLE_OF = { TRX: 'Transactions', DLV: 'Deliveries', ECL: 'Expense_Claims' };

// A file picked in a form, kept until the form is saved. The same file
// already kept is not kept again: one the person may open is given back
// (same: true); anyone else is told it is there.
function stage(ctx, { name, mime, data, thumb }) {
  const { db } = ctx;
  const checksum = sha256Hex(base64ToBytes(data));
  const same = db.all('Files').find((f) => f.checksum === checksum && (f.status === 'active' || f.status === 'staged'));
  if (same && !mayOpen(ctx, same)) throw fieldError({ data: { code: 'val.file_exists', params: { id: '' } } });
  if (same) return saved(same.id, { name: same.title || same.name, same: true });
  const file = storeFile(ctx, { name, mime, data }, 'staged');
  const jpeg = thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb);
  db.update('Files', file, { status: 'staged', ...(jpeg ? { thumb } : {}) });
  return saved(file.id, { name, same: false });
}

// Links papers to a record the person sees: staged ones of their own, or
// library papers they may open and file (theirs, or as one who handles
// uploads). The record's own paper is the first, when it has none yet.
function link(ctx, { record_id: recordId, files: given }) {
  const { db } = ctx;
  const ids = given.map((x) => x.id);
  if (!ids.length) throw fieldError({ files: { code: 'val.required', params: {} } });
  const table = TABLE_OF[recordId.split('-')[0]];
  const record = table ? db.get(table, recordId) : null;
  if (!record || !maySeeRecord(ctx, recordId)) throw fieldError({ record_id: { code: 'val.not_found', params: {} } });
  const files = ids.map((id) => db.get('Files', id));
  files.forEach((f, i) => {
    const mine = f && f.uploaded_by === ctx.user.id;
    const ok = f && (f.status === 'staged' ? mine : f.status === 'active' && mayOpen(ctx, f) && (mine || ctx.can('intake.upload')));
    if (!ok) throw fieldError({ [`files.${i}.id`]: { code: 'val.not_found', params: {} } });
    if (f.sensitive) throw fieldError({ [`files.${i}.id`]: { code: 'val.file_sensitive', params: {} } });
  });
  for (const f of files.filter((x) => !x.record_ids.includes(recordId))) {
    const name = f.status === 'staged' ? placeStored(f, 'other', { date: record.date || dhakaDate(db.now.getTime()) }) : f.name;
    db.update('Files', f, { status: 'active', name, record_ids: [...f.record_ids, recordId] });
  }
  if (!record.file_id && files.length) db.update(table, record, { file_id: files[0].id });
  return saved(recordId, { linked: files.length });
}

// The records of a kind a paper can be attached to, newest first, found
// by any word of their name (40 at most); with file_id, the paper's name.
function choices(ctx, { kind, q, file_id: fileId }) {
  const { db } = ctx;
  const spec = RECORDS[kind];
  if (!spec.may(ctx)) throw new AppError('FORBIDDEN');
  const found = matcher(q) || (() => true);
  const paper = fileId ? db.get('Files', fileId) : null;
  return {
    paper: paper && paper.status === 'active' && mayOpen(ctx, paper) ? paper.title || paper.name : '',
    items: spec.rows(ctx, db.all(spec.table)).map((r) => ({ id: r.id, date: r.date, amount: r.amount ?? r.total_cost ?? 0, title: spec.title(db, r) }))
      .filter((r) => found(`${r.title} ${r.amount} ${r.date}`)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, CHOICES),
  };
}

// The hourly job: files staged more than a day ago and never linked go to
// Drive's bin (30 days); their index rows stay, as removed.
export function clearStaged(db) {
  const before = new Date(db.now.getTime() - DAY_MS).toISOString();
  const old = db.all('Files').filter((f) => f.status === 'staged' && f.created_at < before);
  for (const f of old) {
    try {
      trashFile(f.drive_id, true);
    } catch {
      // Already gone from Drive: the row is marked all the same.
    }
    db.update('Files', f, { status: 'removed' });
  }
  return old.length;
}

export const ATTACH_HANDLERS = {
  'files.stage': stage,
  'files.link': link,
  'files.choices': choices,
};
