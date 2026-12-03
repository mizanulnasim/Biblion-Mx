// Every email the app sends goes through here (owner's choice, 4 Dec 2026),
// so the day's allowance (Gmail's daily limit) is shared by rule and no
// email is lost without a word:
//   1 code         a sign-in code: at once or not at all, never kept;
//   2 event        registration received, ticket, cancellation, refund,
//                  event cancelled, hold ended;
//   3 operational  alerts, notifications, orders to publishers, files;
//   4 digest       the daily, weekly and month-end emails;
//   5 promotion    promotional emails.
// Each priority keeps part of the allowance back for those above it:
// promotions never use the last 20 of the day, operational emails and
// digests never the last 10; sign-in codes and event emails may use it all.
//
// queueMail() sends at once when the allowance allows; what can't go is
// kept in Mail_Outbox and sent by the hourly job, oldest first within its
// priority. mailNow() is for senders that keep their own list of what is
// still to send (promotions, the notifications email, sign-in codes): it
// says whether the email went and keeps nothing.
//
// An email with `ref` keeps no text: its writer (mailWriters[kind]) writes
// it again from the record when it is sent, so no page of HTML is put in a
// cell (cells hold 50,000 characters). Files go by their Drive id.

import { fileBytes, mailQuota, sendMail } from '../platform.js';

const PRIORITY = { code: 1, event: 2, operational: 3, digest: 4, promotion: 5 };
// How much of the day's allowance each priority leaves for those above it.
const KEEP_BACK = { 1: 0, 2: 0, 3: 10, 4: 10, 5: 20 };
const HOUR_MS = 3600000;
// An email that keeps failing is given up after this long (a ticket: not
// before its event starts; see give_up_at).
const GIVE_UP_HOURS = 24;
// The most plain text kept in a cell.
const CELL_MAX = 40000;
const ERROR_MAX = 200;

// Writers for emails kept by reference, by kind: {write(db, row) → the
// email ({to, subject, body, html, images}) or null when it is no longer
// wanted; told(db, row, state, error) after each try}.
export const mailWriters = {};

// How many emails of this kind may still go now.
export const mailRoom = (kind) => mailQuota() - KEEP_BACK[PRIORITY[kind]];

const errorOf = (err) => String((err && err.message) || err).slice(0, ERROR_MAX);

// Sends one email now. Returns '' when it went, 'allowance' when the day's
// allowance (less what is kept back) doesn't allow it, else why it failed.
function attempt(kind, mail) {
  if (mailRoom(kind) <= 0) return 'allowance';
  try {
    const files = (mail.files || []).map((f) => ({ name: f.name, mime: f.mime, bytes: f.bytes || fileBytes(f.drive_id) }));
    sendMail(mail.to, mail.subject, mail.body, files, { html: mail.html, images: mail.images });
    return '';
  } catch (err) {
    // The allowance ran out between asking and sending.
    return mailQuota() <= 0 ? 'allowance' : errorOf(err);
  }
}

// For senders with their own list: 'sent', 'later' (no allowance now) or
// 'failed' (this address or email can't be sent).
export function mailNow(kind, mail) {
  const why = attempt(kind, mail);
  return why === '' ? 'sent' : why === 'allowance' ? 'later' : 'failed';
}

const written = (db, kind, row) => (row.ref ? mailWriters[kind].write(db, row) : row);
const told = (db, kind, row, state, error = '') => {
  if (row.ref) mailWriters[kind].told(db, row, state, error);
};

// Sends an email, or keeps it for the hourly job. mail: {to, subject, body,
// files: [{name, mime, drive_id, bytes}]}, or {to, ref, data} for a kind
// with a writer. giveUpAt (ISO): when a failing email is given up, if later
// than a day from now. Returns 'sent' or 'waiting'.
export function queueMail(db, kind, mail, giveUpAt = '') {
  const first = written(db, kind, mail);
  if (!first) return 'sent';
  const why = attempt(kind, first);
  if (why === '') {
    told(db, kind, mail, 'sent');
    return 'sent';
  }
  const day = new Date(db.now.getTime() + GIVE_UP_HOURS * HOUR_MS).toISOString();
  db.insert('Mail_Outbox', {
    kind, priority: PRIORITY[kind], to: mail.to, subject: mail.ref ? '' : mail.subject, body: mail.ref ? '' : String(mail.body).slice(0, CELL_MAX), ref: mail.ref || '', data: mail.data || null,
    files: (mail.files || []).map((f) => ({ name: f.name, mime: f.mime, drive_id: f.drive_id })), status: 'waiting', tries: why === 'allowance' ? 0 : 1, last_error: why === 'allowance' ? '' : why,
    send_after: db.nowIso, give_up_at: giveUpAt > day ? giveUpAt : day, sent_at: '',
  });
  told(db, kind, mail, 'waiting', why === 'allowance' ? '' : why);
  return 'waiting';
}

// Hourly: what waits is sent, oldest first within its priority, while the
// allowance allows each priority. One that fails is tried again each hour
// until its time is up, then marked failed. Returns {sent, failed: [rows]}.
export function sendOutbox(db) {
  const waiting = db.all('Mail_Outbox').filter((m) => m.status === 'waiting' && m.send_after <= db.nowIso)
    .sort((a, b) => a.priority - b.priority || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  let sent = 0;
  const failed = [];
  // Once a priority finds no allowance, those below it are not tried.
  let blocked = Infinity;
  for (const row of waiting) {
    const mail = written(db, row.kind, row);
    if (!mail) {
      db.update('Mail_Outbox', row, { status: 'dropped' });
      continue;
    }
    const why = row.priority >= blocked ? 'allowance' : attempt(row.kind, mail);
    if (why === '') {
      db.update('Mail_Outbox', row, { status: 'sent', sent_at: db.nowIso, last_error: '' });
      told(db, row.kind, row, 'sent');
      sent++;
      continue;
    }
    if (why === 'allowance') blocked = Math.min(blocked, row.priority);
    const over = db.nowIso >= row.give_up_at;
    const error = why === 'allowance' ? row.last_error || 'allowance' : why;
    db.update('Mail_Outbox', row, { status: over ? 'failed' : 'waiting', tries: row.tries + (why === 'allowance' ? 0 : 1), last_error: error });
    if (over) {
      told(db, row.kind, row, 'failed', error);
      failed.push(row);
    } else if (why !== 'allowance') told(db, row.kind, row, 'waiting', why);
  }
  return { sent, failed };
}
