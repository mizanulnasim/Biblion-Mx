// The document library (rulebook 15): one index of every stored file, each
// shown only to those who may see a record it is filed on (file-access.js).
// Search by party, number, amount or any word read from the scan; a file's
// details can be filled in; it can be emailed; removing needs a reason and
// sends the Drive copy to the bin (the index row stays). The hourly job
// reads the text of files that have none (12 a run, never sensitive ones)
// and reminds about staff papers that expire soon (business papers get a
// task instead: papers.js). Pinned papers come first; a paper replaced by
// a newer copy is listed with that copy, as an earlier one.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { typedPage } from '../kernel/paging.js';
import { setting } from '../kernel/settings.js';
import { notify } from '../kernel/notify.js';
import { logOpen } from '../kernel/opened.js';
import { readText, trashFile } from '../platform.js';
import { queueMail } from '../kernel/mail.js';
import { mayOpen, ownersOnly } from './file-access.js';
import { ctxFor } from './approvals.js';
import { hasGeminiKey } from '../kernel/gemini.js';
import { hasRenewalTasks, releaseEarlier } from './papers.js';
import { INTAKE_GROUPS, INTAKE_KINDS, filedAtOnce } from '../../shared/intake/kinds.js';

const READ_PER_RUN = 12;
const TEXT_KEPT = 20000;
const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// What a record a file is filed on is called, by its id's prefix.
const LABEL = {
  TRX: ['Transactions', (r) => [r.ref, r.note].filter(Boolean).join(' · ')],
  DLV: ['Deliveries', (r) => r.challan],
  STF: ['Staff', (r) => r.name],
  SUP: ['Suppliers', (r) => r.name],
  APL: ['Applicants', (r) => r.name],
  CUS: ['Customers', (r) => r.name],
  MAC: ['Money_Accounts', (r) => r.name],
  TSK: ['Tasks', (r) => r.title],
  SEV: ['Shop_Events', (r) => r.title],
  RQN: ['Requisitions', (r) => r.number],
  COR: ['Cafe_Orders', (r) => r.number],
  ECL: ['Expense_Claims', (r) => r.note],
};

function recordsOf(db, f) {
  return (f.record_ids || []).map((id) => {
    const [prefix] = id.split('-');
    const spec = LABEL[prefix];
    const row = spec ? db.get(spec[0], id) : null;
    // A money entry's party is a supplier: named too.
    const party = row && row.party_id ? db.get('Suppliers', row.party_id) : null;
    const label = row ? [spec[1](row), party && party.name].filter(Boolean).join(' · ') : '';
    // A money entry with nothing else to name it is named by its kind, in the reader's language.
    return { id, type: prefix.toLowerCase(), label, ...(!label && row && prefix === 'TRX' ? { kind: row.kind } : {}) };
  });
}

// One file as the library shows it. upload: its upload, if it came that
// way; copies: the earlier copies it took the place of, newest first.
function view(ctx, f, upload, copies = []) {
  const { db } = ctx;
  const toSort = Boolean(upload && upload.status === 'to_sort');
  return {
    id: f.id, version: f.version, name: f.name, mime: f.mime, size: f.size, title: f.title || '', doc_date: f.doc_date || '', doc_no: f.doc_no || '',
    // A file uploaded before it had its own kind: its upload's.
    kind: f.kind || (upload && !toSort && upload.kind) || 'other',
    amount: f.amount || 0, expires_on: f.expires_on || '', note: f.note || '', sensitive: Boolean(f.sensitive), thumb: f.thumb || '', created_at: f.created_at,
    uploaded_by: (db.get('Users', f.uploaded_by) || { display_name: '' }).display_name, records: recordsOf(db, f),
    party: f.party || '', period_from: f.period_from || '', reply_by: f.reply_by || '', original_at: f.original_at || '', pinned: Boolean(f.pinned),
    owners_only: ownersOnly(f), by_email: Boolean(f.mail_from),
    // Who sent it is for the shareholders only.
    mail_from: ctx.level >= 3 ? f.mail_from || '' : '',
    // Not yet told what it is: the rules' best guess, and its upload (where its kind is chosen).
    to_sort: toSort, guess: toSort ? upload.guess || '' : '', doc_id: upload ? upload.id : '',
    earlier: copies.map((c) => ({ id: c.id, name: c.name, doc_date: c.doc_date || '', expires_on: c.expires_on || '', created_at: c.created_at })),
  };
}

const newestFirst = (a, b) => (a.created_at < b.created_at ? 1 : -1);

// One file for a person who may open it (an upload's result).
export function fileView(ctx, f) {
  const { db } = ctx;
  const copies = db.all('Files').filter((x) => x.status === 'replaced' && x.replaced_by === f.id).sort(newestFirst);
  return view(ctx, f, db.all('Intake_Docs').find((d) => d.file_id === f.id), copies);
}

// Every file the person may open, as the list shows it, pinned ones first
// and then the newest (`_top` is that order), with the words read from it
// (`_text`); and what the list's search looks through (Search everything
// uses both).
export function libraryFiles(ctx) {
  const { db } = ctx;
  const uploads = new Map(db.all('Intake_Docs').map((d) => [d.file_id, d]));
  const copies = new Map();
  for (const f of db.all('Files').filter((x) => x.status === 'replaced' && x.replaced_by)) copies.set(f.replaced_by, [...(copies.get(f.replaced_by) || []), f]);
  return db.all('Files').filter((f) => f.status === 'active' && mayOpen(ctx, f))
    .map((f) => ({
      ...view(ctx, f, uploads.get(f.id), (copies.get(f.id) || []).sort(newestFirst)),
      _row: f._row, _top: `${f.pinned ? 1 : 0}${f.created_at}`, _text: `${(uploads.get(f.id) || {}).text || ''} ${f.text || ''}`,
    }))
    .sort((a, b) => (a._top < b._top ? 1 : -1));
}
export const fileText = (f) => `${f.name} ${f.title} ${f.note} ${f.doc_no} ${f.party} ${f.original_at} ${f.amount || ''} ${f.records.map((r) => r.label).join(' ')} ${f.uploaded_by} ${f._text}`;

// A file's facts for the list's types and "Sort by" (shared/lists/order.js):
// its type is its kind's group; a file with no amount comes last by amount.
const fileFacts = (f) => ({ type: (INTAKE_KINDS[f.kind] || INTAKE_KINDS.other).group, at: f.created_at, amount: f.amount || '', person: f.uploaded_by, name: f.title || f.name });

// type: one of INTAKE_GROUPS; sort: one of LIST_SORTS.documents (newest
// first when not given). Only the files the person may open, in any order.
function list(ctx, query) {
  const { db } = ctx;
  const soon = addDays(today(db), setting(db, 'docs.expiry_warn_days'));
  let items = libraryFiles(ctx);
  if (query.kind) items = items.filter((f) => f.kind === query.kind);
  if (query.linked === 'no') items = items.filter((f) => !f.records.length);
  if (query.linked === 'expiring') items = items.filter((f) => f.expires_on && f.expires_on <= soon);
  if (query.linked === 'to_sort') items = items.filter((f) => f.to_sort);
  // The usual order: pinned first, then the newest.
  const result = typedPage(items, query, fileText, { of: fileFacts, order: Object.keys(INTAKE_GROUPS), usual: 'newest', keyOf: (f) => f._top });
  // can_ai: there is a Gemini key, so "Read with Gemini" can be offered.
  return { ...result, items: result.items.map(({ _row, _text, _top, ...f }) => f), can_ai: hasGeminiKey() };
}

function openable(ctx, id) {
  const f = ctx.db.get('Files', id);
  // Not there and not allowed look the same.
  if (!f || f.status !== 'active' || !mayOpen(ctx, f)) throw new AppError('NOT_FOUND');
  return f;
}

// A file's details: what it is, its own date, number and amount, who it is
// from, when it expires, where the original is kept, whether it is pinned
// to the top, a title and a note. By who uploaded it, or anyone who handles
// uploads. A paper still to sort gets its kind where kinds are chosen.
function update(ctx, input) {
  const { db } = ctx;
  const f = openable(ctx, input.id);
  if (f.uploaded_by !== ctx.user.id && !ctx.can('intake.upload')) throw new AppError('FORBIDDEN');
  if (db.all('Intake_Docs').some((d) => d.file_id === f.id && d.status === 'to_sort')) throw new AppError('CONFLICT', { by: '' });
  const kind = input.kind || '';
  const values = {
    kind, title: input.title || '', doc_date: input.doc_date || '', doc_no: input.doc_no || '', amount: input.amount || 0,
    expires_on: input.expires_on || '', note: input.note || '', party: input.party || '', original_at: input.original_at || '', pinned: Boolean(input.pinned),
    // A paper on no record is as private as its kind; one on a record stays as it was filed.
    sensitive: filedAtOnce(kind) ? Boolean(INTAKE_KINDS[kind].sensitive) : Boolean(f.sensitive),
  };
  return saved(db.update('Files', f, values, input.version).id);
}

// The index row stays; the Drive copy goes to the bin (30 days).
function remove(ctx, { id, reason }) {
  const { db } = ctx;
  const f = openable(ctx, id);
  if (f.uploaded_by !== ctx.user.id && ctx.level < 2) throw new AppError('FORBIDDEN');
  db.setReason(reason);
  trashFile(f.drive_id, true);
  releaseEarlier(db, f);
  return saved(db.update('Files', f, { status: 'removed', note: [f.note, `Removed: ${reason}`].filter(Boolean).join('\n') }).id);
}

function email(ctx, { id, to, message }) {
  const f = openable(ctx, id);
  if (f.sensitive) logOpen(ctx, 'Files', f.id, `${f.name} → ${to}`);
  const shop = setting(ctx.db, 'shop.name');
  // With the day's email allowance spent it waits in the outbox.
  const mail = queueMail(ctx.db, 'operational', { to, subject: `${shop}: ${f.title || f.name}`, body: `${message || ''}\n\n${shop}\n`.trimStart(), files: [{ name: f.name, mime: f.mime, drive_id: f.drive_id }] });
  return saved(f.id, { mail });
}

// ---- The hourly job --------------------------------------------------------------

// Text read for files that have none (an upload's is read when it comes),
// a few each run; never a sensitive file.
export function readFilesText(db) {
  if (!setting(db, 'files.read_text')) return 0;
  const uploads = new Set(db.all('Intake_Docs').map((d) => d.file_id));
  const todo = db.all('Files').filter((f) => f.status === 'active' && !f.sensitive && !f.text_read && !uploads.has(f.id) && /^(image\/|application\/pdf|text\/)/.test(f.mime))
    .slice(0, READ_PER_RUN);
  for (const f of todo) {
    let text = '';
    try {
      text = readText(f.drive_id, f.mime).slice(0, TEXT_KEPT);
    } catch {
      // Not readable: marked as tried, so it isn't tried every hour.
    }
    db.update('Files', f, { text, text_read: true });
  }
  return todo.length;
}

// A reminder, once, to each person who may open a file that expires soon
// (a business paper's reminder is a task for the shareholders instead).
export function remindExpiring(db) {
  const soon = addDays(today(db), setting(db, 'docs.expiry_warn_days'));
  const files = db.all('Files').filter((f) => f.status === 'active' && f.expires_on && f.expires_on <= soon && !hasRenewalTasks(f));
  if (!files.length) return 0;
  const people = db.all('Users').filter((u) => u.status === 'active').map((u) => ctxFor(db, u)).filter((c) => c.level >= 2);
  let sent = 0;
  for (const f of files) {
    for (const c of people.filter((p) => mayOpen(p, f))) {
      notify(db, c.user.id, { area: 'core', key: `expiry:${f.id}:${f.expires_on}`, text: { t: 'ntf.file_expiring', p: { name: f.title || f.name, date: { d: f.expires_on } } }, link: `/documents?id=${f.id}` });
      sent++;
    }
  }
  return sent;
}

export const LIBRARY_HANDLERS = {
  'files.list': list,
  'files.update': update,
  'files.remove': remove,
  'files.email': email,
};
