// Someone leaving: a resignation (by the person, or recorded for them) or a
// termination; accepting it sets the last day; handing over their tasks;
// the final settlement; and completing it. Also the letters (offer,
// appointment, experience, release) from the templates in Settings.
//
// Final settlement = what the shop still owes them (their pay account)
//   + unused leave paid out (all, none, or the days a shareholder chooses,
//     with a reason)
//   − notice short of the expected notice (for a resignation, if set,
//     unless a shareholder waives it for them, with a reason)
//   ± adjustments a shareholder adds, each with a reason
//   − the advance they still owe.
// Clearance (equipment, money, documents, keys and access, and tasks handed
// over) comes before the clearance certificate and the release letter.
// It is confirmed only once every payslip up to the last day is issued; the
// leave paid out and the notice cut then join their pay account, and the
// money is paid with the usual staff pay kinds.

import { hoursText } from '../kernel/i18n.js';
import { addMonths } from '../../shared/money/terms.js';
import { dueEffect } from '../../shared/money/kinds.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { LETTER_KINDS, fillLetter, letterDate, taka, unknownPlaceholders } from '../../shared/hr/letters.js';
import { periodKey, periodOf } from '../../shared/hr/pay.js';
import { addDays } from '../../shared/hr/plan.js';
import { saveSetting, setting, monthStarts } from '../kernel/settings.js';
import { checklist, defineChecklist } from '../kernel/steps.js';
import { balanceOf } from './leave.js';
import { payAccount } from './payroll.js';
import { joinedOn, mayDecideFor, staffOfUser } from './staff.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
const today = (db) => dhakaDate(db.now.getTime());
const DAY_MS = 86400000;
const OPEN = ['requested', 'accepted', 'settled'];
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

// Nothing is planned after the last day: tasks a repeating task made ahead
// are skipped, and shifts set for later days are taken off.
function dropTasksAfter(db, staffId, lastDay) {
  for (const t of db.all('Tasks').filter((x) => x.staff_id === staffId && x.template_id && x.status === 'open' && x.due_date > lastDay)) {
    db.update('Tasks', t, { status: 'skipped', skip_reason: 'left' });
  }
  for (const r of db.all('Rota').filter((x) => x.staff_id === staffId && x.date > lastDay && x.mode !== 'off')) {
    db.update('Rota', r, { mode: 'off', start: '', end: '', shift_id: '', source: 'left' });
  }
}

function openFor(db, staffId) {
  return db.all('Separations').find((x) => x.staff_id === staffId && OPEN.includes(x.status)) || null;
}

// Payslip months (accounting months) from the one after the latest issued
// (or the last day's month, if none was ever issued) to the last day's.
function missingPayslips(db, staff, lastDay) {
  if (!staff.salary) return [];
  const startDay = monthStarts(db);
  const issued = db.all('Payslips').filter((p) => p.staff_id === staff.id && p.status === 'issued').map((p) => p.month).sort();
  const lastMonth = periodKey(lastDay, startDay);
  const first = periodKey(joinedOn(staff), startDay);
  const next = (month) => periodKey(addDays(periodOf(month, startDay).to, 1), startDay);
  const out = [];
  for (let m = issued.length ? next(issued[issued.length - 1]) : lastMonth; m <= lastMonth; m = next(m)) out.push(m);
  return out.filter((month) => month >= first);
}

// The settlement as it would be now. leaveDays: the days of unused leave to
// pay out when the setting is 'ask' (default: all of them).
function settlementFor(db, sep, leaveDays) {
  const staff = db.get('Staff', sep.staff_id);
  const account = payAccount(db, staff);
  const unused = Math.max(0, balanceOf(db, staff).balance);
  const encash = setting(db, 'separation.leave_encash');
  const days = encash === 'never' ? 0 : encash === 'always' ? unused : Math.min(unused, leaveDays ?? unused);
  const startDay = monthStarts(db);
  const monthDays = periodOf(periodKey(sep.last_day, startDay), startDay).days;
  const rate = (staff.salary || 0) / (setting(db, 'payroll.unpaid_divisor') === 'fixed_30' ? 30 : monthDays);
  const expected = setting(db, 'separation.notice_days');
  const given = daysBetween(sep.notice_date, sep.last_day);
  const short = sep.kind === 'resignation' && setting(db, 'separation.notice_deduct') ? Math.max(0, expected - given) : 0;
  const waiver = sep.notice_waiver || null;
  const leavePay = Math.round(days * rate);
  const noticeCut = waiver ? 0 : Math.round(short * rate);
  const adjustments = sep.adjustments || [];
  const adjustTotal = adjustments.reduce((t, a) => t + (a.kind === 'add' ? a.amount : -a.amount), 0);
  // What they still owe on due (rulebook 16.11: "less advances and dues").
  const entries = db.all('Transactions').filter((e) => e.status === 'active');
  const dues = Math.round(db.all('Due_Contacts').filter((c) => c.staff_id === staff.id)
    .reduce((t, c) => t + entries.reduce((u, e) => u + dueEffect(e, c.id), c.opening_due || 0), 0));
  return {
    owed: account.owed, advance: account.advance, unused_leave: unused, encash, leave_days: days, day_rate: Math.round(rate),
    leave_pay: leavePay, notice_expected: expected, notice_given: given, notice_short: short, notice_cut: noticeCut,
    notice_waived: waiver ? waiver.reason : '', adjustments, adjust_total: adjustTotal,
    dues, final: account.owed + leavePay - noticeCut + adjustTotal - account.advance - dues,
    missing_payslips: missingPayslips(db, staff, sep.last_day),
  };
}

function view(db, sep) {
  const staff = db.get('Staff', sep.staff_id);
  return {
    id: sep.id, version: sep.version, staff: { id: staff.id, name: staff.name, position: staff.position, salary: staff.salary || 0, joined_on: joinedOn(staff) },
    kind: sep.kind, notice_date: sep.notice_date, last_day: sep.last_day, reason: sep.reason, status: sep.status,
    settlement: sep.settlement, handover: OPEN.includes(sep.status) ? toHandOver(db, staff.id) : [],
    notice_waiver: sep.notice_waiver || null, adjustments: sep.adjustments || [], exit_interview: sep.exit_interview || null,
    clearance: checklist(db, 'clearance', sep.id), cleared: cleared(db, sep),
    letters: db.all('Letters').filter((l) => l.staff_id === staff.id).map((l) => ({ id: l.id, kind: l.kind, issued_at: l.issued_at })),
  };
}

// The person resigns (asked), or a manager records a resignation or a
// termination for someone (accepted at once when they may decide it).
function submit(ctx, input) {
  const { db } = ctx;
  const own = staffOfUser(db, ctx.user.id);
  const staff = input.staff_id ? db.get('Staff', input.staff_id) : own;
  if (!staff || staff.status !== 'active') throw new AppError(input.staff_id ? 'NOT_FOUND' : 'NO_STAFF');
  const forSelf = Boolean(own && own.id === staff.id);
  if (!forSelf && !ctx.can('separation.manage')) throw new AppError('FORBIDDEN');
  if (forSelf && input.kind !== 'resignation') throw fieldError('kind', 'val.choice');
  if (openFor(db, staff.id)) throw new AppError('OVERLAP');
  const noticeDate = input.notice_date || today(db);
  if (input.last_day < noticeDate) throw fieldError('last_day', 'val.date_order');
  const accept = !forSelf && mayDecideFor(ctx, staff, 'separation.manage');
  const row = db.insert('Separations', {
    staff_id: staff.id, kind: input.kind, notice_date: noticeDate, last_day: input.last_day, reason: input.reason,
    status: accept ? 'accepted' : 'requested', settlement: null, accepted_by: accept ? ctx.user.id : '', accepted_at: accept ? db.nowIso : '',
    settled_by: '', settled_at: '', completed_by: '', completed_at: '', asked_by: ctx.user.id,
  });
  if (accept) {
    db.update('Staff', staff, { left_on: input.last_day });
    dropTasksAfter(db, staff.id, input.last_day);
  }
  return saved(row.id, { accepted: accept });
}

function managed(ctx, id) {
  const { db } = ctx;
  const sep = db.get('Separations', id);
  if (!sep) throw new AppError('NOT_FOUND');
  const staff = db.get('Staff', sep.staff_id);
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayDecideFor(ctx, staff, 'separation.manage')) throw new AppError('FORBIDDEN');
  return { sep, staff };
}

// Accepting sets the last day; their pay from then on counts days to it.
function accept(ctx, { id, last_day: lastDay }) {
  const { db } = ctx;
  const { sep, staff } = managed(ctx, id);
  if (sep.status !== 'requested') throw new AppError('CONFLICT', { by: '' });
  const day = lastDay || sep.last_day;
  if (day < sep.notice_date) throw fieldError('last_day', 'val.date_order');
  db.update('Separations', sep, { status: 'accepted', last_day: day, accepted_by: ctx.user.id, accepted_at: db.nowIso });
  db.update('Staff', staff, { left_on: day });
  dropTasksAfter(db, staff.id, day);
  return saved(sep.id);
}

function withdraw(ctx, { id, reason }) {
  const { db } = ctx;
  const sep = db.get('Separations', id);
  if (!sep) throw new AppError('NOT_FOUND');
  const staff = db.get('Staff', sep.staff_id);
  const own = staff.user_id === ctx.user.id;
  if (!own && !mayDecideFor(ctx, staff, 'separation.manage')) throw new AppError('FORBIDDEN');
  if (!['requested', 'accepted'].includes(sep.status) || sep.last_day < today(db)) throw new AppError('CONFLICT', { by: '' });
  db.setReason(reason);
  db.update('Separations', sep, { status: 'withdrawn' });
  db.update('Staff', staff, { left_on: '' });
  return saved(sep.id);
}

// The person's open tasks and active repeating tasks, each to be placed.
function toHandOver(db, staffId) {
  return [
    ...db.all('Tasks').filter((x) => x.staff_id === staffId && x.status === 'open').map((x) => ({ kind: 'task', id: x.id, title: x.title, due_date: x.due_date })),
    ...db.all('Task_Templates').filter((x) => x.staff_id === staffId && x.status === 'active').map((x) => ({ kind: 'template', id: x.id, title: x.title, repeat: x.repeat })),
  ];
}

const NOBODY = { staff_id: '', user_id: '', role: '', position: '', team_id: '' };

// Each task goes to a person, a role or a team; is held for the next
// person who joins in the same position (given to them when their record
// is activated); or is cancelled with a reason (a repeating one ended).
function handover(ctx, { id, items }) {
  const { db } = ctx;
  const { sep, staff } = managed(ctx, id);
  if (!OPEN.includes(sep.status)) throw new AppError('CONFLICT', { by: '' });
  const mine = new Map(toHandOver(db, staff.id).map((x) => [`${x.kind}:${x.id}`, x]));
  items.forEach((item, i) => {
    const key = `${item.kind}:${item.ref}`;
    if (!mine.has(key)) throw fieldError(`items.${i}.ref`, 'val.not_found');
    const table = item.kind === 'task' ? 'Tasks' : 'Task_Templates';
    const row = db.get(table, item.ref);
    let patch;
    if (item.to === 'person') {
      const to = item.staff_id ? db.get('Staff', item.staff_id) : null;
      if (!to || to.status !== 'active' || to.id === staff.id) throw fieldError(`items.${i}.staff_id`, 'val.not_found');
      patch = { ...NOBODY, staff_id: to.id };
    } else if (item.to === 'role') {
      if (!item.role) throw fieldError(`items.${i}.role`, 'val.required');
      patch = { ...NOBODY, role: item.role };
    } else if (item.to === 'team') {
      const team = item.team_id ? db.get('Teams', item.team_id) : null;
      if (!team || team.status !== 'active') throw fieldError(`items.${i}.team_id`, 'val.not_found');
      patch = { ...NOBODY, team_id: team.id };
    } else if (item.to === 'hold') {
      if (!staff.position) throw fieldError(`items.${i}.to`, 'val.no_position');
      patch = { ...NOBODY, position: staff.position, status: 'held' };
    } else {
      if (!item.reason) throw fieldError(`items.${i}.reason`, 'val.required');
      db.setReason(item.reason);
      patch = item.kind === 'task' ? { status: 'skipped', skip_reason: item.reason } : { status: 'ended' };
    }
    db.update(table, row, patch);
  });
  return saved(sep.id, { left: toHandOver(db, staff.id).length });
}

// A shareholder's changes to a settlement not yet confirmed.
function shareholderEdit(ctx, id) {
  const { sep } = managed(ctx, id);
  if (ctx.level < 3) throw new AppError('FORBIDDEN');
  if (sep.status !== 'accepted') throw new AppError('CONFLICT', { by: '' });
  return sep;
}

function waiveNotice(ctx, { id, reason, undo }) {
  const sep = shareholderEdit(ctx, id);
  if (!undo && !reason) throw fieldError('reason', 'val.required');
  ctx.db.setReason(reason || '');
  ctx.db.update('Separations', sep, { notice_waiver: undo ? null : { reason, by: ctx.user.id, at: ctx.db.nowIso } });
  return saved(sep.id);
}

function adjust(ctx, { id, adjustments }) {
  const sep = shareholderEdit(ctx, id);
  adjustments.forEach((a, i) => {
    if (!a.reason) throw fieldError(`adjustments.${i}.reason`, 'val.required');
  });
  ctx.db.update('Separations', sep, { adjustments: adjustments.map((a) => ({ label: a.label, kind: a.kind, amount: a.amount, reason: a.reason, by: ctx.user.id })) });
  return saved(sep.id);
}

// The exit interview: optional, any time before the leaving is archived.
function exitInterview(ctx, input) {
  const { sep } = managed(ctx, input.id);
  if (!OPEN.includes(sep.status)) throw new AppError('CONFLICT', { by: '' });
  ctx.db.update('Separations', sep, {
    exit_interview: { date: input.date, reasons: input.reasons || '', liked: input.liked || '', improve: input.improve || '', would_return: input.would_return || '', by: ctx.user.id },
  });
  return saved(sep.id);
}

// Clearance: equipment (with the assets they hold), money, documents, keys
// and access, ticked by hand; tasks handed over, ticked by itself.
const CLEARANCE = ['equipment', 'money', 'documents', 'keys', 'access'];

defineChecklist('clearance', {
  perm: 'separation.manage',
  steps(db, ref) {
    const sep = db.get('Separations', ref);
    if (!sep) return [];
    const assets = db.all('Assets').filter((a) => a.status === 'active' && a.holder_id === sep.staff_id).map((a) => a.name);
    return [
      ...CLEARANCE.map((id) => ({ id, label: '', manual: true, params: id === 'equipment' ? { assets: assets.join(', ') } : {} })),
      { id: 'tasks', label: '', state: toHandOver(db, sep.staff_id).length ? 'todo' : 'done' },
    ];
  },
  locked: (db, ref) => !OPEN.includes((db.get('Separations', ref) || {}).status),
});

const cleared = (db, sep) => checklist(db, 'clearance', sep.id).every((step) => step.state === 'done');

function settlement(ctx, { id, leave_days: leaveDays }) {
  const { db } = ctx;
  const sep = db.get('Separations', id);
  if (!sep) throw new AppError('NOT_FOUND');
  return { ...view(db, sep), figures: sep.settlement || settlementFor(db, sep, leaveDays), account: payAccount(db, db.get('Staff', sep.staff_id)) };
}

function confirm(ctx, { id, leave_days: leaveDays, leave_reason: leaveReason }) {
  const { db } = ctx;
  const sep = db.get('Separations', id);
  if (!sep) throw new AppError('NOT_FOUND');
  const staff = db.get('Staff', sep.staff_id);
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (sep.status !== 'accepted') throw new AppError('CONFLICT', { by: '' });
  const figures = settlementFor(db, sep, leaveDays);
  if (figures.missing_payslips.length) throw new AppError('PAYSLIPS_MISSING', { months: figures.missing_payslips.join(', ') });
  // Unused leave decided case by case: a shareholder, with a reason on the statement.
  if (figures.encash === 'ask' && figures.unused_leave > 0) {
    if (ctx.level < 3) throw new AppError('FORBIDDEN');
    if (!leaveReason) throw fieldError('leave_reason', 'val.required');
    figures.leave_reason = leaveReason;
  }
  db.update('Separations', sep, { status: 'settled', settlement: figures, settled_by: ctx.user.id, settled_at: db.nowIso });
  return saved(sep.id, figures);
}

function reopen(ctx, { id, reason }) {
  const { db } = ctx;
  const sep = db.get('Separations', id);
  if (!sep) throw new AppError('NOT_FOUND');
  if (sep.status !== 'settled') throw new AppError('CONFLICT', { by: '' });
  db.setReason(reason);
  db.update('Separations', sep, { status: 'accepted', settlement: null, settled_by: '', settled_at: '' });
  return saved(sep.id);
}

// After the last day: the person is marked as left and can't sign in.
// Anything still open of theirs is skipped.
function complete(ctx, { id }) {
  const { db } = ctx;
  const { sep, staff } = managed(ctx, id);
  if (!(sep.status === 'settled' || (sep.status === 'accepted' && !staff.salary))) throw new AppError('CONFLICT', { by: '' });
  if (sep.last_day > today(db)) throw fieldError('last_day', 'val.not_yet', { date: sep.last_day });
  const left = toHandOver(db, staff.id).length;
  if (left) throw fieldError('handover', 'val.handover_left', { count: left });
  db.update('Separations', sep, { status: 'completed', completed_by: ctx.user.id, completed_at: db.nowIso });
  db.update('Staff', staff, { status: 'left', left_on: sep.last_day });
  const user = staff.user_id ? db.get('Users', staff.user_id) : null;
  if (user && user.status === 'active') db.update('Users', user, { status: 'inactive' });
  return saved(sep.id);
}

// Finished ones stay listed for four months after the last day, for their
// certificates (Search everything finds the listed ones).
export function separationsListed(db) {
  const from = addMonths(today(db), -4);
  return db.all('Separations').filter((x) => OPEN.includes(x.status) || x.last_day >= from);
}

function list(ctx) {
  const { db } = ctx;
  return {
    items: separationsListed(db)
      .sort((a, b) => (a.last_day < b.last_day ? 1 : -1)).map((x) => view(db, x)),
    // Where tasks can be handed over to, besides people.
    teams: db.all('Teams').filter((x) => x.status === 'active').map((x) => ({ id: x.id, name: x.name })),
  };
}

function mine(ctx) {
  const { db } = ctx;
  const me = staffOfUser(db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  const sep = db.all('Separations').filter((s) => s.staff_id === me.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  return { notice_days: setting(db, 'separation.notice_days'), separation: sep ? view(db, sep) : null };
}

// ---- Letters ------------------------------------------------------------------

function letterValues(db, staff) {
  const hours = staff.work_start ? hoursText('en', staff.work_start, staff.work_end) : '';
  return {
    today: letterDate(today(db)), staff_no: staff.number || '', name: staff.name, name_bn: staff.name_bn, position: staff.position, phone: staff.phone, address: staff.address,
    joined_on: letterDate(joinedOn(staff)), left_on: letterDate(staff.left_on), salary: staff.salary ? taka(staff.salary) : '', hours,
    conduct: setting(db, 'letters.experience_conduct'), shop_address: setting(db, 'shop.address'),
  };
}

// Offer and appointment letters need staff.edit; experience and release
// letters need separation.manage and a last day.
function issueLetter(ctx, { staff_id: staffId, kind }) {
  const { db } = ctx;
  const staff = db.get('Staff', staffId);
  if (!staff) throw new AppError('NOT_FOUND');
  const leaving = ['experience', 'release', 'clearance'].includes(kind);
  if (!ctx.can(leaving ? 'separation.manage' : 'staff.edit')) throw new AppError('FORBIDDEN');
  if (leaving && !staff.left_on) throw fieldError('kind', 'val.no_last_day');
  // The clearance certificate and the release letter: once clearance is complete.
  if (kind === 'release' || kind === 'clearance') {
    const sep = db.all('Separations').filter((x) => x.staff_id === staff.id && x.status !== 'withdrawn').sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    if (!sep || !cleared(db, sep)) throw fieldError('kind', 'val.not_cleared');
  }
  const { title, paragraphs } = fillLetter(setting(db, `letters.${kind}`), letterValues(db, staff));
  const row = db.insert('Letters', { staff_id: staff.id, kind, title, paragraphs, issued_by: ctx.user.id, issued_at: db.nowIso });
  return saved(row.id);
}

function getLetter(ctx, { id }) {
  const { db } = ctx;
  const l = db.get('Letters', id);
  if (!l) throw new AppError('NOT_FOUND');
  const staff = db.get('Staff', l.staff_id);
  if (staff.user_id !== ctx.user.id && !ctx.can('staff.view')) throw new AppError('FORBIDDEN');
  return { id: l.id, kind: l.kind, title: l.title, paragraphs: l.paragraphs, issued_at: l.issued_at, staff_name: staff.name };
}

function letters(ctx, { staff_id: staffId }) {
  const { db } = ctx;
  const staff = db.get('Staff', staffId);
  if (!staff) throw new AppError('NOT_FOUND');
  return {
    staff: { id: staff.id, name: staff.name, left_on: staff.left_on },
    items: db.all('Letters').filter((l) => l.staff_id === staff.id).sort((a, b) => (a.issued_at < b.issued_at ? 1 : -1))
      .map((l) => ({ id: l.id, kind: l.kind, title: l.title, issued_at: l.issued_at })),
  };
}

const LETTER_SETTINGS = Object.freeze({
  offer: 'letters.offer', appointment: 'letters.appointment', experience: 'letters.experience', release: 'letters.release', clearance: 'letters.clearance',
  conduct: 'letters.experience_conduct',
});

function letterSettings(db) {
  const out = {};
  for (const [name, key] of Object.entries(LETTER_SETTINGS)) out[name] = setting(db, key);
  return out;
}

function saveLetterSettings(ctx, input) {
  for (const kind of LETTER_KINDS) {
    const unknown = unknownPlaceholders(input[kind]);
    if (unknown.length) throw fieldError(kind, 'val.placeholder', { names: unknown.join(', ') });
  }
  for (const [name, key] of Object.entries(LETTER_SETTINGS)) saveSetting(ctx.db, key, input[name] || '');
  return saved(null, letterSettings(ctx.db));
}

export const SEPARATION_HANDLERS = {
  'separation.list': list,
  'separation.mine': mine,
  'separation.submit': submit,
  'separation.accept': accept,
  'separation.withdraw': withdraw,
  'separation.handover': handover,
  'separation.waive': waiveNotice,
  'separation.adjust': adjust,
  'separation.exit_interview': exitInterview,
  'separation.settlement': settlement,
  'separation.confirm': confirm,
  'separation.reopen': reopen,
  'separation.complete': complete,
  'letters.list': letters,
  'letters.issue': issueLetter,
  'letters.get': getLetter,
  'settings.letters': (ctx) => letterSettings(ctx.db),
  'settings.letters.save': saveLetterSettings,
};
