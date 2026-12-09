// Business papers kept in the library (owner's choice, 8 Dec 2026): a
// paper's title and facts as the rules read them, a newer copy taking an
// earlier one's place (the earlier one is kept), a task for the
// shareholders when a letter asks for an answer by a day, and tasks 30 and
// 7 days before a paper runs out. Staff papers keep their own reminder
// (library.js) and get no task here.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { INTAKE_KINDS, filedAtOnce } from '../../shared/intake/kinds.js';
import { readPaper } from '../../shared/intake/papers.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays } from '../../shared/hr/plan.js';
import { setting } from '../kernel/settings.js';
import { dateText, text } from '../kernel/i18n.js';
import { alertOwners } from '../kernel/notify.js';
import { closeSystemTask, systemTask } from './tasks.js';
import { mayOpen } from './file-access.js';

const today = (db) => dhakaDate(db.now.getTime());
const lang = (db) => setting(db, 'lang');

// A paper's own name, where its words give one.
const NAMES = {
  trade_licence: 'paper.name.trade_licence', tin: 'paper.name.tin', bin: 'paper.name.bin', fire_licence: 'paper.name.fire_licence',
  vat_return: 'paper.name.vat_return', tax_return: 'paper.name.tax_return', rent_agreement: 'paper.name.rent_agreement',
  partnership_deed: 'paper.name.partnership_deed', agreement: 'paper.name.agreement', loan_sanction: 'paper.name.loan_sanction',
  insurance_policy: 'paper.name.insurance_policy', notice: 'paper.name.notice', warranty: 'paper.name.warranty', certificate: 'paper.name.certificate',
};
// Kinds whose title names the other party: "… with …", "… from …".
const WITH_PARTY = { deed: 'paper.title.with', insurance: 'paper.title.with', govt_letter: 'paper.title.from' };

const isDay = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : '');
const short = (value, max) => String(value || '').trim().slice(0, max);

// What goes on the Files row of a paper filed by itself: the rules' reading
// first; what Gemini read (when the person asked for it) fills the rest.
export function paperFacts(db, doc, kind, ai) {
  const def = INTAKE_KINDS[kind];
  const read = readPaper(doc.text, kind, { own: setting(db, 'shop.name'), today: today(db) });
  const got = ai || {};
  const party = read.party || short(got.party, 60);
  const name = NAMES[read.name] ? text(lang(db), NAMES[read.name]) : short(got.title, 80) || (def.owners ? text(lang(db), def.label) : '');
  return {
    title: name && party && WITH_PARTY[kind] ? text(lang(db), WITH_PARTY[kind], { name, party }) : name,
    // A title that is only the kind's name says nothing about which paper it is.
    named: Boolean(NAMES[read.name] || short(got.title, 80)),
    doc_date: read.date || isDay(got.date), doc_no: read.number || short(got.number, 60), party,
    expires_on: read.expires_on || isDay(got.expires_on), period_from: read.period_from, reply_by: read.reply_by || (def.owners ? isDay(got.reply_by) : ''),
  };
}

// The tasks the app made for a paper: each carries the paper (no other
// task can; a task's own guide files are uploaded for it).
const tasksOf = (db, file) => db.all('Tasks').filter((t) => (t.guide || []).includes(file.id));

// The task made for a letter's answer, as the upload's result names it.
export function replyTaskOf(db, file) {
  const task = file.reply_by ? tasksOf(db, file).find((t) => t.due_date === file.reply_by && t.status === 'open') : null;
  return task ? { title: task.title, due_date: task.due_date } : null;
}

// A letter to answer by a day: a task for the shareholders, due that day.
// A task shows only near its day, so the shareholders are told at once too.
export function replyTask(db, file) {
  if (!file.reply_by || file.reply_by < today(db)) return;
  const date = dateText(lang(db), file.reply_by);
  systemTask(db, {
    title: text(lang(db), 'paper.task.reply', { title: file.title }), details: text(lang(db), 'paper.task.reply_details', { date }),
    role: 'owner', due_date: file.reply_by, guide: [file.id],
  });
  alertOwners(db, { key: `paper-reply:${file.id}:${file.reply_by}`, id: 'ntf.paper_reply', params: { title: file.title, date: { d: file.reply_by } }, link: `/documents?id=${file.id}` });
}

const same = (a, b) => {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
  return Boolean(norm(a)) && norm(a) === norm(b);
};

// A newly filed paper takes the place of an earlier one of its kind with
// the same number (or, for papers that are renewed, the same title): the
// earlier one is kept as an earlier copy, and its open tasks are done.
// Returns how many it replaced.
export function replaceEarlier(db, file, named) {
  const def = INTAKE_KINDS[file.kind];
  const earlier = db.all('Files').filter((f) => f.id !== file.id && f.status === 'active' && f.kind === file.kind && f.checksum !== file.checksum
    && (same(f.doc_no, file.doc_no) || (def.renews && named && same(f.title, file.title))));
  for (const old of earlier) {
    for (const older of db.all('Files').filter((f) => f.replaced_by === old.id)) db.update('Files', older, { replaced_by: file.id });
    for (const task of tasksOf(db, old)) closeSystemTask(db, task.id, { done: true, by: 'SYSTEM' });
    db.update('Files', old, { status: 'replaced', replaced_by: file.id });
  }
  return earlier.length;
}

// A paper that goes (removed, or no longer this kind): the newest of its
// earlier copies is the paper again, and the tasks made for it are closed.
export function releaseEarlier(db, file) {
  const copies = db.all('Files').filter((f) => f.status === 'replaced' && f.replaced_by === file.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  copies.forEach((f, i) => db.update('Files', f, i === 0 ? { status: 'active', replaced_by: '' } : { replaced_by: copies[0].id }));
  for (const task of tasksOf(db, file)) closeSystemTask(db, task.id, { done: false, reason: text(lang(db), 'paper.task.gone') });
}

// "Not the same paper": an earlier copy is its own paper again.
function notSame(ctx, { id }) {
  const { db } = ctx;
  const copy = db.get('Files', id);
  const current = copy && copy.status === 'replaced' && copy.replaced_by ? db.get('Files', copy.replaced_by) : null;
  // Not there and not allowed look the same.
  if (!current || !mayOpen(ctx, current)) throw new AppError('NOT_FOUND');
  if (current.uploaded_by !== ctx.user.id && !ctx.can('intake.upload')) throw new AppError('FORBIDDEN');
  return saved(db.update('Files', copy, { status: 'active', replaced_by: '' }).id);
}

// ---- Renewal reminders (the hourly job) ----------------------------------------

const MARKS = [30, 7];

// Papers reminded by a task: the library's own, not a staff member's, their
// leave's or an applicant's.
export function hasRenewalTasks(file) {
  const def = INTAKE_KINDS[file.kind];
  return Boolean(def && def.target === 'file' && (filedAtOnce(file.kind) || def.link === 'supplier' || def.link === 'account'));
}

// The days the reminders will be made, still to come.
export function reminderDays(db, file) {
  if (!file.expires_on || !hasRenewalTasks(file)) return [];
  return MARKS.map((n) => addDays(file.expires_on, -n)).filter((d) => d > today(db));
}

// A task for the shareholders 30 days and 7 days before a paper runs out,
// to do from that day on (it stays on their list until done; a newer copy
// saved in the paper's place does it). Each is made once (the paper
// remembers which), and only for a paper still current: not one replaced
// by a newer copy, or removed. A paper that comes with less than 30 days
// left gets the one reminder that is due.
export function remindRenewals(db) {
  const now = today(db);
  let made = 0;
  for (const f of db.all('Files').filter((x) => x.status === 'active' && x.expires_on && x.expires_on >= now && hasRenewalTasks(x))) {
    const reached = MARKS.filter((n) => addDays(f.expires_on, -n) <= now).map((n) => `${n}:${f.expires_on}`);
    const done = f.reminders || [];
    if (!reached.some((mark) => !done.includes(mark))) continue;
    systemTask(db, {
      title: text(lang(db), 'paper.task.expires', { title: f.title || text(lang(db), INTAKE_KINDS[f.kind].label), date: dateText(lang(db), f.expires_on) }),
      details: text(lang(db), 'paper.task.expires_details'), role: 'owner', due_date: now, guide: [f.id],
    });
    db.update('Files', f, { reminders: [...new Set([...done, ...reached])] });
    made++;
  }
  return made;
}

export const PAPER_HANDLERS = { 'files.not_same': notSame };
