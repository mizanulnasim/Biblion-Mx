// Papers forwarded by email (owner's choice, 8 Dec 2026). Off until the
// shareholders turn it on in Setup. The hourly job reads the threads that
// carry the chosen label in the shop's own Gmail, and takes each attachment
// of a kind the app accepts through the same path as an upload: an entry is
// prepared for someone to confirm, a paper is filed, one the rules can't
// tell waits to be sorted. The sender's address is kept on the file (shown
// to the shareholders only). A thread read whole loses the label and gets
// "<label> filed", so nothing is read twice; a file that came before is
// passed over.
//
// Free Gmail and Apps Script limits: a few threads and ten attachments a
// run, within a minute; the rest waits for the next hour.

import { AppError } from '../../shared/contract/errors.js';
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '../../shared/intake/kinds.js';
import { bytesToBase64, getProp, labelledMail, relabelMail, setProp } from '../platform.js';
import { setting } from '../kernel/settings.js';
import { takeIn } from './intake.js';

const MAX_THREADS = 5;
const MAX_FILES = 10;
const BUDGET_MS = 60000;
// Threads whose papers this run took: relabelled at the start of the next
// run, once their rows are known to be saved ({threads, doc}).
const PENDING = 'MAIL_PAPERS_PENDING';

const filedLabel = (label) => `${label} filed`;
const addressOf = (from) => (/<([^>]+)>/.exec(from) || [null, from])[1].trim().slice(0, 120);

// The last run's threads: marked as filed when its uploads were saved (a
// run whose save failed leaves them labelled, to be read again).
function finishLast(db, label) {
  const pending = JSON.parse(getProp(PENDING) || 'null');
  if (!pending) return;
  if (db.get('Intake_Docs', pending.doc)) for (const id of pending.threads) relabelMail(id, label, filedLabel(label));
  setProp(PENDING, '');
}

export function papersByMail(db) {
  if (!setting(db, 'intake.mail')) return 0;
  const label = setting(db, 'intake.mail_label');
  finishLast(db, label);
  // The uploader is "by email": no person's name, a shareholder's reach.
  const ctx = { db, user: { id: 'EMAIL', display_name: '' }, level: 3, can: () => true };
  const started = Date.now();
  const threads = [];
  let lastDoc = '';
  let taken = 0;
  for (const thread of labelledMail(label, MAX_THREADS)) {
    let whole = true;
    let took = false;
    for (const a of thread.files) {
      if (taken >= MAX_FILES || Date.now() - started > BUDGET_MS) {
        whole = false;
        break;
      }
      if (!UPLOAD_TYPES.includes(a.mime) || a.size > MAX_UPLOAD_BYTES) continue;
      try {
        lastDoc = takeIn(ctx, { name: a.name.slice(0, 120) || 'paper', mime: a.mime, data: bytesToBase64(a.bytes()) }, addressOf(a.from));
        took = true;
        taken++;
      } catch (err) {
        // The same file came before: passed over.
        if (!(err instanceof AppError)) throw err;
      }
    }
    if (!whole) break;
    if (took) threads.push(thread.id);
    else relabelMail(thread.id, label, filedLabel(label));
  }
  if (threads.length) setProp(PENDING, JSON.stringify({ threads, doc: lastDoc }));
  return taken;
}
