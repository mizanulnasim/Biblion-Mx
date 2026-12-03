// Staff records. Everyone with staff.view sees the basic record; the private
// parts (identity, emergency contacts, family, salary) are sent and saved
// only with their own permission, so a reply never holds what the person
// may not see. The punch PIN is set here by staff.edit, or by the person
// themselves on My attendance, and is kept only as a hash. Each record gets
// a staff number. People may change their own phone, email and address; the
// change waits for someone who may decide for them.

import { addMonths } from '../../shared/money/terms.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { roleById } from '../../shared/schema/permissions.js';
import { page } from '../kernel/paging.js';
import { KDF_ITERATIONS, hashPassword, newSalt } from '../kernel/crypto.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { salaryOn } from '../../shared/hr/pay.js';
import { setting } from '../kernel/settings.js';
import { tell } from '../kernel/notify.js';
import { alreadyDecided } from '../kernel/decided.js';
import { logOpen } from '../kernel/opened.js';
import { checklist } from '../kernel/steps.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

// The profile's open parts (anyone who sees staff).
const PROFILE = [
  'father_name', 'mother_name', 'gender', 'blood_group', 'marital_status', 'phone2', 'photo_id', 'skills', 'languages', 'computer_skills',
  'department_id', 'designation_id', 'employment_type_id', 'supervisor_id',
];

// Which private parts each permission opens.
const PRIVATE = Object.freeze({
  'staff.identity': ['nid', 'birth_date', 'address', 'permanent_address'],
  'staff.emergency': ['emergency'],
  'staff.family': ['family'],
  'salary.view': ['salary', 'overtime_rate', 'pay_method', 'pay_account'],
});

function pinFields(pin) {
  const salt = newSalt();
  return { pin_hash: hashPassword(pin, salt, KDF_ITERATIONS), pin_salt: salt, pin_iter: KDF_ITERATIONS, pin_failed: 0, pin_locked_until: '' };
}

// The first day that counts for a person: when they joined, or else when
// their record was made.
export function joinedOn(s) {
  return s.joined_on || dhakaDate(Date.parse(s.created_at));
}

// The staff record linked to a sign-in, if any.
export function staffOfUser(db, userId) {
  return db.all('Staff').find((s) => s.user_id === userId && s.status === 'active') || null;
}

// Whether the signed-in person may decide something (a check, a correction,
// leave, a rota request) for `staff` with permission `perm`: never their
// own, and a manager's only as a shareholder.
export function mayDecideFor(ctx, staff, perm) {
  if (!ctx.can(perm) || staff.user_id === ctx.user.id) return false;
  return staffLevel(ctx.db, staff) < 2 || ctx.level === 3;
}

// Role level of the person a staff record belongs to (1 when they have no sign-in).
function staffLevel(db, staff) {
  const user = staff.user_id ? db.get('Users', staff.user_id) : null;
  const role = user ? roleById(user.role_id) : null;
  return role ? role.level : 1;
}

export function staffView(ctx, s, users) {
  const user = s.user_id ? users.get(s.user_id) : null;
  const out = {
    id: s.id, version: s.version, number: s.number, name: s.name, name_bn: s.name_bn, phone: s.phone, email: s.email, position: s.position,
    user_id: s.user_id, user_name: user ? user.display_name : '', joined_on: s.joined_on, left_on: s.left_on, status: s.status,
    work_start: s.work_start, work_end: s.work_end, days_off: s.days_off || [], shift_ids: s.shift_ids || [], pin_set: Boolean(s.pin_hash),
    ...Object.fromEntries(PROFILE.map((k) => [k, s[k] || ''])), background: s.background || EMPTY_BACKGROUND,
    probation: s.probation || [], confirmed_on: s.confirmed_on || '', probation_end: probationEnd(ctx.db, s), activation_note: s.activation_note || '',
  };
  for (const [perm, cols] of Object.entries(PRIVATE)) {
    if (ctx.can(perm)) for (const c of cols) out[c] = c === 'emergency' ? s[c] || [] : s[c];
  }
  return out;
}

const EMPTY_BACKGROUND = { education: [], employment: [], training: [], references: [] };

// When probation ends: from joining, by the setting's months and each
// extension; '' once decided (confirmed or not), or with no joining date.
export function probationEnd(db, s) {
  if (s.confirmed_on || !s.joined_on || (s.probation || []).some((p) => p.decision !== 'extend')) return '';
  const extra = (s.probation || []).reduce((n, p) => n + (p.months || 0), 0);
  return addMonths(s.joined_on, setting(db, 'leave.probation_months') + extra);
}

// What the list's search looks through (Search everything uses it too).
export const staffText = (s) => `${s.number} ${s.name} ${s.name_bn} ${s.phone} ${s.position}`;

function list(ctx, query) {
  const users = new Map(ctx.db.all('Users').map((u) => [u.id, u]));
  let rows = ctx.db.all('Staff');
  if (query.status) rows = rows.filter((s) => s.status === query.status);
  const items = rows.map((s) => ({ ...staffView(ctx, s, users), _row: s._row, created_at: s.created_at }));
  const result = page(items, query, staffText, (s) => s.name.toLowerCase(), true);
  const linked = new Set(ctx.db.all('Staff').filter((s) => s.user_id).map((s) => s.user_id));
  // Showing NID or family details is opening sensitive records: logged.
  const sensitive = ['staff.identity', 'staff.family'].filter((p) => ctx.can(p));
  if (sensitive.length && result.items.length) logOpen(ctx, 'Staff', result.items.length === 1 ? result.items[0].id : '', result.items.map((s) => s.name).join(', ').slice(0, 300));
  return {
    ...result,
    items: result.items.map(({ _row, created_at, ...s }) => s),
    // The shifts a person's own list can hold.
    shifts: ctx.db.all('Shifts').filter((s) => s.status === 'active').map((s) => ({ id: s.id, name: s.name })),
    // Choices for the record: designations (with their department), employment types, supervisors.
    lists: {
      designations: ctx.db.all('Designations').filter((d) => d.status === 'active').map((d) => ({ id: d.id, name: d.name })),
      employment_types: ctx.db.all('Employment_Types').filter((d) => d.status === 'active').map((d) => ({ id: d.id, name: d.name })),
      staff: ctx.db.all('Staff').filter((x) => x.status === 'active').map((x) => ({ id: x.id, name: x.name })),
    },
    // Sign-ins that are not yet linked to a staff record, to pick from.
    users: [...users.values()].filter((u) => u.status === 'active').map((u) => ({ id: u.id, name: u.display_name, linked: linked.has(u.id) })),
  };
}

function save(ctx, input) {
  const { db } = ctx;
  const all = db.all('Staff');
  const current = input.id ? all.find((s) => s.id === input.id) : null;
  if (input.id && !current) throw new AppError('NOT_FOUND');
  if (current && !input.version) throw fieldError('version', 'val.required');
  if (input.user_id) {
    const user = db.get('Users', input.user_id);
    if (!user) throw fieldError('user_id', 'val.not_found');
    // Shareholders are not staff (rulebook 2.1): no staff record, punch card or staff pay.
    if ((roleById(user.role_id) || { level: 0 }).level === 3) throw fieldError('user_id', 'val.owner_not_staff');
    if (all.some((s) => s.user_id === input.user_id && s.id !== input.id)) throw fieldError('user_id', 'val.taken');
  }
  if ((input.work_start && !input.work_end) || (!input.work_start && input.work_end)) {
    throw fieldError(input.work_start ? 'work_end' : 'work_start', 'val.required');
  }
  if (input.work_start && input.work_end <= input.work_start) throw fieldError('work_end', 'val.time_after');
  if (input.status === 'left' && !input.left_on) throw fieldError('left_on', 'val.required');
  if (input.left_on && input.joined_on && input.left_on < input.joined_on) throw fieldError('left_on', 'val.date_order');
  // A draft becomes active only through Activate (its checks); a record
  // that counts somewhere never goes back to draft.
  if (input.status === 'draft' && current && current.status !== 'draft') throw fieldError('status', 'val.choice');
  // A draft is activated with Activate (below).
  if (input.status === 'active' && current && current.status === 'draft') throw fieldError('status', 'val.activate_first');
  const designation = input.designation_id ? db.get('Designations', input.designation_id) : null;
  if (input.designation_id && !designation) throw fieldError('designation_id', 'val.not_found');
  if (input.supervisor_id && (input.supervisor_id === input.id || !db.get('Staff', input.supervisor_id))) throw fieldError('supervisor_id', 'val.not_found');
  const patch = {
    name: input.name, name_bn: input.name_bn || '', phone: cleanPhone(input.phone), email: input.email || '',
    // The designation names the position (rotas and tasks go by it).
    position: designation ? designation.name : input.position || '',
    ...Object.fromEntries(PROFILE.map((k) => [k, input[k] || ''])), phone2: cleanPhone(input.phone2),
    department_id: designation ? designation.department_id : input.department_id || '',
    background: cleanBackground(input),
    user_id: input.user_id || '', joined_on: input.joined_on || '', left_on: input.left_on || '', status: input.status,
    work_start: input.work_start || '', work_end: input.work_end || '', days_off: [...new Set(input.days_off.map((d) => d.day))].sort(),
    shift_ids: [...new Set((input.shift_ids || []).map((x) => x.id))],
  };
  // Private parts change only with their permission; salary needs salary.edit.
  if (ctx.can('staff.identity')) Object.assign(patch, { nid: input.nid || '', birth_date: input.birth_date || '', address: input.address || '', permanent_address: input.permanent_address || '' });
  if (ctx.can('staff.emergency')) patch.emergency = input.emergency.filter((e) => e.name || e.phone);
  if (ctx.can('staff.family')) patch.family = input.family || '';
  if (ctx.can('salary.edit')) Object.assign(patch, { salary: input.salary || 0, overtime_rate: input.overtime_rate || 0, pay_method: input.pay_method || '', pay_account: input.pay_account || '' });
  if (input.pin) Object.assign(patch, pinFields(input.pin));
  // Registered straight away as active: the same checks as Activate.
  const activation = !current && input.status === 'active' ? activationCheck(ctx, { ...patch, emergency: patch.emergency || [] }, input.reason) : '';
  let row;
  if (!current) {
    row = newStaff(db, { ...patch, activation_note: activation });
  } else {
    row = db.update('Staff', current, patch, input.version);
  }
  if (ctx.can('salary.edit')) recordSalary(db, row, input.salary || 0, ctx.user.id);
  return saved(row.id);
}

const cleanPhone = (phone) => (phone || '').replace(/[^\d+]/g, '');

// Education, work before, training and references: rows with something in them.
function cleanBackground(input) {
  return Object.fromEntries(Object.keys(EMPTY_BACKGROUND).map((k) => [k, (input[k] || []).filter((r) => r.what || r.where)]));
}

// ---- Draft, activation and probation (rulebook 16.1) -------------------------

// What a registration still needs before it counts.
const NEEDED = ['father_name', 'mother_name', 'birth_date', 'gender', 'address', 'permanent_address', 'phone', 'designation_id', 'department_id', 'employment_type_id', 'joined_on', 'emergency', 'nid', 'photo_id'];

export function missingDetails(s) {
  return NEEDED.filter((k) => (k === 'emergency' ? !(s.emergency || []).some((e) => e.name && e.phone) : !s[k]));
}

// A draft becomes active; with items missing only by a shareholder, giving a reason.
function activate(ctx, { id, reason }) {
  const { db } = ctx;
  const s = db.get('Staff', id);
  if (!s) throw new AppError('NOT_FOUND');
  if (s.status !== 'draft') throw new AppError('CONFLICT', { by: '' });
  const note = [activationCheck(ctx, s, reason), onboardingCheck(ctx, s, reason)].find(Boolean) || '';
  finishRecruitment(ctx, s);
  return saved(db.update('Staff', s, { status: 'active', activation_note: note }).id);
}

// The documents needed at onboarding: missing ones, like missing details,
// only a shareholder may go past, with a reason.
function onboardingCheck(ctx, s, reason) {
  const o = ctx.db.all('Onboarding').find((x) => x.staff_id === s.id && x.status === 'open');
  const left = o ? checklist(ctx.db, 'onboarding', o.id).filter((step) => step.required && step.state === 'todo').map((step) => step.label) : [];
  if (!left.length) return '';
  if (ctx.level < 3 || !reason) {
    throw new AppError('VALIDATION', {}, { missing: { code: ctx.level < 3 ? 'val.onboarding_docs' : 'val.missing_reason', params: { items: left.join(', ') } } });
  }
  ctx.db.setReason(reason);
  return reason;
}

// Activating a new person's record ends their onboarding, hires them and
// hands them the tasks held for their position.
function finishRecruitment(ctx, s) {
  const { db } = ctx;
  const o = db.all('Onboarding').find((x) => x.staff_id === s.id && x.status === 'open');
  if (o) db.update('Onboarding', o, { status: 'done', done_at: db.nowIso });
  // Tasks held for this position since someone left go to the new person.
  if (s.position) {
    const mine = { staff_id: s.id, user_id: '', role: '', position: '', team_id: '' };
    for (const t of db.all('Tasks').filter((x) => x.status === 'held' && x.position === s.position)) db.update('Tasks', t, { ...mine, status: 'open' });
    for (const t of db.all('Task_Templates').filter((x) => x.status === 'held' && x.position === s.position)) db.update('Task_Templates', t, { ...mine, status: 'active' });
  }
  const a = db.all('Applicants').find((x) => x.staff_id === s.id && x.stage === 'onboarding');
  if (a) db.update('Applicants', a, { stage: 'hired', history: [...(a.history || []), { stage: 'hired', at: db.nowIso, by: ctx.user.display_name, note: '' }] });
}

// Items missing: only a shareholder may go ahead, with a reason (kept).
function activationCheck(ctx, s, reason) {
  const missing = missingDetails(s);
  if (!missing.length) return '';
  if (ctx.level < 3 || !reason) {
    throw new AppError('VALIDATION', {}, { missing: { code: ctx.level < 3 ? 'val.missing_details' : 'val.missing_reason', params: { items: missing.join(',') } } });
  }
  ctx.db.setReason(reason);
  return reason;
}

const PROBATION_MSG = { confirm: 'msg.probation_confirm', extend: 'msg.probation_extend', not_confirmed: 'msg.probation_not_confirmed' };

// Confirm, extend by months, or not confirmed (which starts a termination
// under Leaving). Kept on the record with who and when.
function decideProbation(ctx, { id, decision, months, reason, on }) {
  const { db } = ctx;
  const s = db.get('Staff', id);
  if (!s) throw new AppError('NOT_FOUND');
  if (s.status !== 'active' || !probationEnd(db, s)) throw new AppError('CONFLICT', { by: '' });
  if (!mayDecideFor(ctx, s, 'staff.edit')) throw new AppError('FORBIDDEN');
  if (decision !== 'confirm' && !reason) throw fieldError('reason', 'val.required');
  if (decision === 'extend' && !months) throw fieldError('months', 'val.required');
  if (reason) db.setReason(reason);
  const today = dhakaDate(db.now.getTime());
  // A confirmation may be dated back to when probation ended (decided late).
  const day = decision === 'confirm' && on ? on : today;
  if (day > today || day < (s.joined_on || day)) throw fieldError('on', 'val.date_order');
  const entry = { on: day, decision, months: decision === 'extend' ? months : 0, reason: reason || '', by: ctx.user.id };
  db.update('Staff', s, { probation: [...(s.probation || []), entry], confirmed_on: decision === 'confirm' ? day : s.confirmed_on || '' });
  tell(ctx, s.user_id, 'hr', PROBATION_MSG[decision], { months: months || 0 }, '/me');
  // Not confirmed: a termination under Leaving, its last day the end of probation (or today).
  if (decision === 'not_confirmed') {
    const end = probationEnd(db, s) || today;
    const lastDay = end > today ? end : today;
    // Accepted at once by someone who manages leaving (as separation.submit does).
    const accept = ctx.can('separation.manage');
    const sep = db.insert('Separations', {
      staff_id: s.id, kind: 'termination', notice_date: today, last_day: lastDay, reason, status: accept ? 'accepted' : 'requested', settlement: null,
      accepted_by: accept ? ctx.user.id : '', accepted_at: accept ? db.nowIso : '', settled_by: '', settled_at: '', completed_by: '', completed_at: '', asked_by: ctx.user.id,
    });
    if (accept) db.update('Staff', db.get('Staff', s.id), { left_on: lastDay });
    return saved(s.id, { decision, separation_id: sep.id });
  }
  return saved(s.id, { decision });
}

// Probation ending within a week (or already past), for those who decide it.
export function probationsDue(ctx) {
  const { db } = ctx;
  if (!ctx.can('staff.edit')) return [];
  const soon = new Date(db.now.getTime() + 6 * 3600000 + 7 * 86400000).toISOString().slice(0, 10);
  return db.all('Staff').filter((s) => s.status === 'active').map((s) => ({ s, end: probationEnd(db, s) }))
    .filter((x) => x.end && x.end <= soon && mayDecideFor(ctx, x.s, 'staff.edit')).map((x) => ({ id: x.s.id, name: x.s.name, end: x.end }));
}

// The person's own second phone, skills, languages and computer skills:
// saved at once (and logged, as every change is).
function ownExtras(ctx, input) {
  const me = staffOfUser(ctx.db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  return saved(ctx.db.update('Staff', me, { phone2: cleanPhone(input.phone2), skills: input.skills || '', languages: input.languages || '', computer_skills: input.computer_skills || '' }).id);
}

// A new staff record with its staff number (also made by hiring an applicant).
export function newStaff(db, fields) {
  const base = {
    name_bn: '', phone: '', email: '', position: '', user_id: '', joined_on: '', left_on: '', work_start: '', work_end: '', days_off: [], shift_ids: [],
    nid: '', birth_date: '', address: '', permanent_address: '', emergency: [], family: '', salary: 0, overtime_rate: 0,
    pin_hash: '', pin_salt: '', pin_iter: 0, pin_failed: 0, pin_locked_until: '', probation: [], confirmed_on: '', activation_note: '',
  };
  return db.insert('Staff', { ...base, ...fields, number: nextNumber(db) });
}

// The next staff number: the prefix and one more than the highest given.
function nextNumber(db) {
  const prefix = setting(db, 'staff.number_prefix');
  const used = db.all('Staff').map((s) => Number(String(s.number || '').replace(/\D/g, '')) || 0);
  return `${prefix}${String(Math.max(0, ...used) + 1).padStart(setting(db, 'staff.number_digits'), '0')}`;
}

// ---- The person's own contact details ----------------------------------------

const DETAILS = ['phone', 'email', 'address'];

function changeView(c, names) {
  return { id: c.id, staff_id: c.staff_id, staff_name: names ? names.get(c.staff_id) || '' : '', phone: c.phone, email: c.email, address: c.address, before: c.before, status: c.status, decide_note: c.decide_note, created_at: c.created_at };
}

function myDetails(ctx) {
  const { db } = ctx;
  const me = staffOfUser(db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  const waiting = db.live('Detail_Changes').find((c) => c.staff_id === me.id && c.status === 'waiting');
  const last = db.all('Detail_Changes').filter((c) => c.staff_id === me.id && c.status === 'rejected').sort((a, b) => (a.decided_at < b.decided_at ? 1 : -1))[0];
  return {
    allowed: setting(db, 'staff.self_edit', ctx.user), number: me.number, phone: me.phone, email: me.email, address: me.address,
    phone2: me.phone2 || '', skills: me.skills || '', languages: me.languages || '', computer_skills: me.computer_skills || '',
    waiting: waiting ? changeView(waiting) : null, rejected: last && !waiting ? changeView(last) : null,
  };
}

// A new change replaces one still waiting.
function askDetails(ctx, input) {
  const { db } = ctx;
  if (!setting(db, 'staff.self_edit', ctx.user)) throw new AppError('FORBIDDEN');
  const me = staffOfUser(db, ctx.user.id);
  if (!me) throw new AppError('NO_STAFF');
  const next = { phone: cleanPhone(input.phone), email: input.email || '', address: input.address || '' };
  if (DETAILS.every((k) => next[k] === (me[k] || ''))) throw fieldError('phone', 'val.unchanged');
  for (const c of db.live('Detail_Changes').filter((x) => x.staff_id === me.id && x.status === 'waiting')) db.update('Detail_Changes', c, { status: 'withdrawn' });
  const row = db.insert('Detail_Changes', {
    staff_id: me.id, ...next, before: { phone: me.phone || '', email: me.email || '', address: me.address || '' }, status: 'waiting', decided_by: '', decided_at: '', decide_note: '',
  });
  return saved(row.id);
}

function decideDetails(ctx, { id, decision, note }) {
  const { db } = ctx;
  const c = db.get('Detail_Changes', id);
  if (!c) throw new AppError('NOT_FOUND');
  if (c.status !== 'waiting') throw alreadyDecided(ctx, c);
  const staff = db.get('Staff', c.staff_id);
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayDecideFor(ctx, staff, 'staff.edit')) throw new AppError('FORBIDDEN');
  if (decision === 'reject' && !note) throw fieldError('note', 'val.required');
  if (note) db.setReason(note);
  if (decision === 'accept') db.update('Staff', staff, { phone: c.phone, email: c.email, address: c.address });
  db.update('Detail_Changes', c, { status: decision === 'accept' ? 'approved' : 'rejected', decided_by: ctx.user.id, decided_at: db.nowIso, decide_note: note || '' });
  tell(ctx, staff.user_id, 'hr', decision === 'accept' ? 'msg.details_approved' : 'msg.details_rejected', { note: note || '' }, '/me');
  return saved(c.id);
}

// Changes waiting for this person to decide.
export function detailsWaiting(ctx) {
  const { db } = ctx;
  if (!ctx.can('staff.edit')) return [];
  return db.live('Detail_Changes').filter((c) => c.status === 'waiting' && mayDecideFor(ctx, db.get('Staff', c.staff_id), 'staff.edit'));
}

function waitingChanges(ctx) {
  const names = new Map(ctx.db.all('Staff').map((s) => [s.id, s.name]));
  return { items: detailsWaiting(ctx).map((c) => changeView(c, names)) };
}

// A salary set on the staff screen (one amount, no parts named) goes into
// the salary history: from joining when it is the first, else from today.
function recordSalary(db, staff, amount, actor) {
  const changes = db.all('Salary_Changes').filter((c) => c.staff_id === staff.id);
  const now = dhakaDate(db.now.getTime());
  if (!amount || (changes.length && salaryOn(changes, now) === amount)) return;
  const from = changes.length ? now : joinedOn(staff);
  const fields = { parts: [{ name: '', amount }], total: amount, food_rate: null, note: '', entered_by: actor };
  const same = changes.find((c) => c.from === from);
  if (same) db.update('Salary_Changes', same, fields);
  else db.insert('Salary_Changes', { staff_id: staff.id, from, ...fields });
}

// The person's own PIN, for punching on a shop device.
export function setOwnPin(ctx, pin) {
  const mine = staffOfUser(ctx.db, ctx.user.id);
  if (!mine) throw new AppError('NO_STAFF');
  ctx.db.update('Staff', mine, pinFields(pin));
  return mine;
}

function ownPin(ctx, { pin }) {
  return saved(setOwnPin(ctx, pin).id);
}

export const STAFF_HANDLERS = {
  'staff.list': list,
  'staff.save': save,
  'attendance.pin': ownPin,
  'staff.my_details': myDetails,
  'staff.my_details.save': askDetails,
  'staff.details.waiting': waitingChanges,
  'staff.details.decide': decideDetails,
  'staff.activate': activate,
  'staff.probation': decideProbation,
  'staff.my_extras': ownExtras,
};
