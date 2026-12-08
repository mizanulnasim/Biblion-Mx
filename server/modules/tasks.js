// Tasks: one-off tasks and repeating tasks made each day by the hourly job
// (only on days someone is meant to work), given to a person (an owner, who
// has no staff record, by their sign-in), or to a role, a position or a
// team: one task anyone of it may do, or (each) a task for every person of
// it. People do their own tasks without a permission: start them, mark them
// done (or not done, with a reason) and comment, also offline. A task done
// that needs checking (set per task) is checked by someone more senior, who
// can send it back; a shareholder's own task is final. A task linked to a screen
// needs its record (an entry, a count …) before it can be done, unless a
// manager allows it without one, with a reason. Approved leave skips
// repeating tasks on those days and moves one-off tasks to the working day
// before the leave (flagged when there is none); so does a one-off task
// given for a day the person doesn't work.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { roleById } from '../../shared/schema/permissions.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays, datesBetween } from '../../shared/hr/plan.js';
import { TASK_LINKS, occursOn, taskFamily } from '../../shared/tasks/tasks.js';
import { INTAKE_KINDS } from '../../shared/intake/kinds.js';
import { REPORTS } from '../../shared/reports/reports.js';
import { setting } from '../kernel/settings.js';
import { planner } from './rota.js';
import { mayDecideFor, staffOfUser } from './staff.js';
import { storeFile } from './files.js';
import { alertOwners, notify, tell } from '../kernel/notify.js';
import { assertMonthOpen } from '../kernel/locks.js';
import { alreadyDecided } from '../kernel/decided.js';
import { typedPage } from '../kernel/paging.js';
import { FAMILIES } from '../../shared/lists/order.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
const today = (db) => dhakaDate(db.now.getTime());
const OPEN = ['open'];

function hhmmNow(db) {
  return new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(11, 16);
}

// Names by staff id and by user id (owners are named by their sign-in).
const names = (db) => new Map([...db.all('Users').map((u) => [u.id, u.display_name]), ...db.all('Staff').map((s) => [s.id, s.name])]);

// The role key of a user (owner, manager, staff), or ''.
function roleKey(user) {
  const role = user ? roleById(user.role_id) : null;
  return role ? role.key : '';
}

// A person tasks can be for: their staff record (owners have none) and
// their sign-in (people without one have none).
const personOf = (ctx) => ({ staff: staffOfUser(ctx.db, ctx.user.id), user: ctx.user });
const personOfStaff = (db, staff) => ({ staff, user: staff.user_id ? db.get('Users', staff.user_id) : null });

// Whether a person is one of those a task (or template) is given to.
function isFor(db, t, person) {
  const { staff, user } = person;
  if (t.user_id) return Boolean(user && user.id === t.user_id);
  if (t.staff_id) return Boolean(staff && t.staff_id === staff.id);
  if (t.role) return roleKey(user) === t.role;
  if (!staff) return false;
  if (t.position) return (staff.position || '').toLowerCase() === t.position.toLowerCase();
  const team = t.team_id ? db.get('Teams', t.team_id) : null;
  return Boolean(team && team.status === 'active' && team.member_ids.includes(staff.id));
}

// A task the app made about a private business paper (it carries the
// paper: a renewal, a letter to answer) is for the shareholders alone, even
// among those who see everyone's tasks: its title names the paper.
function ownersTask(ctx, t) {
  return ctx.level < 3 && (t.guide || []).some((id) => (INTAKE_KINDS[(ctx.db.get('Files', id) || {}).kind] || {}).owners);
}

// Who a task is for, as words: a team's name (a role or position is named
// on the screen).
const teamName = (db, t) => (t.team_id ? (db.get('Teams', t.team_id) || {}).name || '' : '');

function taskView(db, t, n) {
  const now = today(db);
  const late = t.status === 'open' && (t.due_date < now || (t.due_date === now && t.due_time && t.due_time < hhmmNow(db)));
  return {
    id: t.id, template_id: t.template_id, title: t.title, details: t.details, staff_id: t.staff_id, user_id: t.user_id,
    staff_name: n.get(t.staff_id) || n.get(t.user_id) || '',
    role: t.role, position: t.position, team: teamName(db, t), priority: t.priority || 'normal',
    due_date: t.due_date, due_time: t.due_time, link: t.link, status: t.status, overdue: late,
    record_id: t.record_id, override_reason: t.override_reason, move_flag: t.move_flag,
    checklist: t.checklist || [], evidence: t.evidence || {}, answers: t.answers || {}, files: t.files || [],
    note: t.note, done_at: t.done_at, check_note: t.check_note, skip_reason: t.skip_reason, moved_from: t.moved_from,
    comments: t.comments || [], version: t.version, needs_check: t.needs_check !== false, guide: t.guide || [],
    started_at: t.started_at, started_by: n.get(t.started_by) || '', done_by: n.get(t.done_by) || '', checked_by: n.get(t.checked_by) || '',
  };
}

function newTask(db, fields) {
  return db.insert('Tasks', {
    template_id: '', details: '', staff_id: '', user_id: '', role: '', position: '', team_id: '', priority: 'normal', due_time: '', link: '', status: 'open',
    checklist: [], evidence: {}, answers: {}, files: [], record_id: '', override_reason: '', needs_check: true, started_at: '', started_by: '', guide: [],
    note: '', done_at: '', done_by: '', checked_by: '', checked_at: '', check_note: '', skip_reason: '', moved_from: '', move_flag: '',
    comments: [], ...fields,
  });
}

// A task the app gives itself (for a role), that it also closes itself when
// the work is done elsewhere (an event payment checked, for example).
export function systemTask(db, fields) {
  return newTask(db, { ...fields, needs_check: false, created_by: 'SYSTEM' }).id;
}

// Closes such a task: done (by whoever did the work) or skipped (why).
export function closeSystemTask(db, id, { done, by = '', reason = '' }) {
  const t = id ? db.get('Tasks', id) : null;
  if (!t || t.status !== 'open') return;
  db.update('Tasks', t, done ? { status: 'done', done_at: db.nowIso, done_by: by } : { status: 'skipped', skip_reason: reason });
}

// The fields saying who a task is for. For `each`, a person's own copy.
const whoFields = (t, staffId = '') => (staffId ? { staff_id: staffId, user_id: '', role: '', position: '', team_id: '' }
  : { staff_id: t.staff_id || '', user_id: t.user_id || '', role: t.role || '', position: t.position || '', team_id: t.team_id || '' });

// Makes the tasks of active templates for today and the days ahead, once
// each: a person's on the days they are meant to work (and not after their
// last day); a shared one on the days anyone it is for does; with `each`,
// one for every one of them who works that day. Returns how many it made.
export function makeTasks(db) {
  const p = planner(db);
  const dates = datesBetween(today(db), addDays(today(db), setting(db, 'tasks.days_ahead')));
  const have = new Set(db.since('Tasks', today(db)).filter((t) => t.template_id).map((t) => `${t.template_id}|${t.due_date}|${t.each_of || ''}`));
  const active = db.all('Staff').filter((s) => s.status === 'active');
  const works = (staff, date) => p.plan(staff, date).kind === 'work' && !(staff.left_on && date > staff.left_on);
  let made = 0;
  const make = (tpl, date, staffId) => {
    newTask(db, {
      template_id: tpl.id, each_of: staffId, title: tpl.title, details: tpl.details, ...whoFields(tpl, staffId), priority: tpl.priority || 'normal',
      checklist: tpl.checklist || [], evidence: tpl.evidence || {}, needs_check: tpl.needs_check !== false, guide: tpl.guide || [],
      due_date: date, due_time: tpl.due_time, link: tpl.link, created_by: 'SYSTEM',
    });
    made++;
  };
  const openDays = setting(db, 'org.open_days').map(Number);
  for (const tpl of db.all('Task_Templates').filter((x) => x.status === 'active')) {
    // Owners have no roster: theirs are made on every day the task repeats.
    if (tpl.user_id || tpl.role === 'owner') {
      for (const date of dates) if (occursOn(tpl, date, openDays) && !have.has(`${tpl.id}|${date}|`)) make(tpl, date, '');
      continue;
    }
    const people = active.filter((s) => isFor(db, tpl, personOfStaff(db, s)));
    for (const date of dates) {
      if (!occursOn(tpl, date, openDays)) continue;
      const working = people.filter((s) => works(s, date));
      if (tpl.each && !tpl.staff_id) {
        for (const s of working) if (!have.has(`${tpl.id}|${date}|${s.id}`)) make(tpl, date, s.id);
      } else if (working.length && !have.has(`${tpl.id}|${date}|`)) make(tpl, date, '');
    }
  }
  return made;
}

// When leave is approved: repeating tasks on those days are skipped, and
// one-off tasks move to the person's last working day before the leave (not
// before today); with none, they stay and are flagged for a manager.
export function moveTasksForLeave(ctx, leave) {
  const { db } = ctx;
  const p = planner(db);
  const staff = db.get('Staff', leave.staff_id);
  const now = today(db);
  for (const t of db.live('Tasks')) {
    if (t.staff_id !== staff.id || !OPEN.includes(t.status) || t.due_date < leave.from || t.due_date > leave.to) continue;
    if (t.template_id) {
      db.update('Tasks', t, { status: 'skipped', skip_reason: 'leave' });
      continue;
    }
    const before = leave.from > now ? workingDayFor(db, staff, addDays(leave.from, -1), p) : '';
    if (!before) db.update('Tasks', t, { move_flag: 'no_day' });
    else {
      db.update('Tasks', t, { due_date: before, moved_from: t.moved_from || t.due_date, move_flag: '' });
      toldMoved(ctx, t, staff, t.due_date, before);
    }
  }
}

// The hourly recheck: a person's open task now on a day they don't work
// (the rota changed, a holiday was added, leave approved) moves to their
// nearest earlier working day, and both they and the giver are told; with
// none it is flagged. A repeating task's copy on such a day is skipped.
// Returns how many changed.
export function recheckTasks(db) {
  const ctx = { db, user: { id: 'SYSTEM' } };
  const p = planner(db);
  const now = today(db);
  let changed = 0;
  for (const t of db.live('Tasks')) {
    if (t.status !== 'open' || !t.staff_id || t.due_date < now || t.move_flag) continue;
    const staff = db.get('Staff', t.staff_id);
    if (!staff || staff.status !== 'active' || p.plan(staff, t.due_date).kind === 'work') continue;
    changed++;
    if (t.template_id) {
      db.update('Tasks', t, { status: 'skipped', skip_reason: 'off' });
      continue;
    }
    const day = workingDayFor(db, staff, addDays(t.due_date, -1), p);
    if (!day) db.update('Tasks', t, { move_flag: 'no_day' });
    else {
      db.update('Tasks', t, { due_date: day, moved_from: t.moved_from || t.due_date });
      toldMoved(ctx, t, staff, t.due_date, day);
    }
  }
  return changed;
}

// The hourly job: each person a task is for is reminded the hours before it
// is due that they chose (tasks.remind_hours; 0 for never). Once it is late
// (within the last week, so an old backlog doesn't flood anyone) they and
// whoever gave it are told. Both close once it isn't open.
export function remindTasks(db) {
  const now = db.now.getTime();
  const notes = db.all('Notifications').filter((n) => !n.done && /^task_(due|late):/.test(n.key));
  for (const n of notes) {
    const t = db.get('Tasks', n.key.split(':')[1]);
    if (!t || t.status !== 'open') db.update('Notifications', n, { done: { t: 'ntf.done', p: {} }, read_at: n.read_at || db.nowIso });
  }
  const people = db.all('Users').filter((u) => u.status === 'active').map((user) => ({ user, staff: staffOfUser(db, user.id) }));
  let sent = 0;
  const weekAgo = addDays(today(db), -7);
  for (const t of db.live('Tasks').filter((x) => x.status === 'open' && x.due_date >= weekAgo)) {
    const due = Date.parse(`${t.due_date}T${t.due_time || '23:59'}:00+06:00`);
    const doers = people.filter((p) => isFor(db, t, p)).map((p) => p.user);
    const when = { date: { d: t.due_date }, time: t.due_time };
    const say = (user, kind, id) => {
      // Only a reminder newly made counts: a job that made nothing tells no
      // screen to look again.
      if (notify(db, user.id, { area: 'tasks', key: `task_${kind}:${t.id}`, text: { t: id, p: { title: t.title, ...when } }, link: '/tasks' })) sent++;
    };
    if (now > due) {
      for (const user of doers) say(user, 'late', 'msg.task_late');
      const giver = db.get('Users', t.created_by);
      if (giver && giver.status === 'active' && !doers.includes(giver)) say(giver, 'late', 'msg.task_late_given');
      continue;
    }
    for (const user of doers) {
      const hours = setting(db, 'tasks.remind_hours', user);
      if (hours && now >= due - hours * 3600000) say(user, 'due', t.due_time ? 'msg.task_due' : 'msg.task_due_day');
    }
  }
  return sent;
}

// The doer and the giver are told when a task moves to an earlier day.
function toldMoved(ctx, t, staff, from, to) {
  const params = { title: t.title, from: { d: from }, to: { d: to } };
  tell(ctx, staff.user_id, 'tasks', 'msg.task_moved', params, '/tasks');
  if (t.created_by !== staff.user_id) tell(ctx, t.created_by, 'tasks', 'msg.task_moved_given', { ...params, name: staff.name }, '/tasks');
}

// A task the signed-in person may do: theirs, or open and given to them
// with others (their role, position or team).
function ownTask(ctx, id) {
  const t = ctx.db.get('Tasks', id);
  const me = personOf(ctx);
  if (!t || !isFor(ctx.db, t, me)) throw new AppError('NOT_FOUND');
  return { t, me };
}

// Whose a shared task becomes when someone starts or does it.
const takenBy = (me) => (me.staff ? { staff_id: me.staff.id, user_id: '' } : { staff_id: '', user_id: me.user.id });

// The person's own tasks (and their role's open ones): overdue, today, the
// days ahead, and the last week done.
function mine(ctx) {
  const { db } = ctx;
  const me = personOf(ctx);
  if (!me.staff && ctx.level < 3) throw new AppError('NO_STAFF');
  const now = today(db);
  const ahead = addDays(now, setting(db, 'tasks.days_ahead'));
  const week = addDays(now, -7);
  const n = names(db);
  const items = db.since('Tasks', week).filter((t) => isFor(db, t, me)
    && ((t.status === 'open' && t.due_date <= ahead) || (t.status !== 'open' && t.due_date >= week)))
    .sort((a, b) => (a.due_date + a.due_time < b.due_date + b.due_time ? -1 : 1));
  return { today: now, items: items.map((t) => taskView(db, t, n)), to_check: ctx.can('tasks.verify') ? toCheck(ctx).length : 0 };
}

function toCheck(ctx) {
  const { db } = ctx;
  return db.live('Tasks').filter((t) => t.status === 'to_check' && mayDecideFor(ctx, db.get('Staff', t.staff_id), 'tasks.verify'));
}

// Everyone's tasks for a date (or one person's), for managers.
function list(ctx, input) {
  const { db } = ctx;
  const date = input.date || today(db);
  const n = names(db);
  const items = db.since('Tasks', date).filter((t) => (input.staff_id ? t.staff_id === input.staff_id : true)
    && (t.due_date === date || (t.status === 'open' && t.due_date < date)) && !ownersTask(ctx, t))
    .sort((a, b) => ((n.get(a.staff_id) || a.role) + a.due_time < (n.get(b.staff_id) || b.role) + b.due_time ? -1 : 1));
  return {
    date,
    items: items.map((t) => taskView(db, t, n)),
    to_check: ctx.can('tasks.verify') ? toCheck(ctx).map((t) => taskView(db, t, n)) : [],
    ...pickLists(db),
  };
}

// What the earlier tasks' search looks through (Search everything uses it
// too): `n` is names().
export const taskText = (db, n = names(db)) => (t) => `${t.title} ${n.get(t.staff_id) || n.get(t.user_id) || ''} ${teamName(db, t)} ${t.due_date} ${t.status}`;

// Tasks a page at a time, newest first, searched (rulebook 20.4): which =
// done (finished; one's own unless one sees everyone's), given (by me) or
// team (given to a team: one's own teams unless one sees everyone's).
function history(ctx, query) {
  const { db } = ctx;
  const n = names(db);
  const all = ctx.can('tasks.view_all');
  const me = staffOfUser(db, ctx.user.id);
  const mine = (t) => (me && t.staff_id === me.id) || t.user_id === ctx.user.id;
  const myTeams = new Set(db.all('Teams').filter((x) => me && (x.member_ids || []).includes(me.id)).map((x) => x.id));
  const keep = {
    done: (t) => t.status !== 'open' && (all || mine(t)),
    given: (t) => t.created_by === ctx.user.id,
    team: (t) => t.team_id && (all || myTeams.has(t.team_id)),
  }[query.which];
  // type: a family (taskFamily); sort: one of LIST_SORTS.task_history.
  const of = (t) => ({ type: taskFamily(t.link), person: n.get(t.staff_id) || n.get(t.user_id) || teamName(db, t), name: t.title });
  const result = typedPage(db.all('Tasks').filter((t) => keep(t) && !ownersTask(ctx, t)), query, taskText(db, n), { of, order: FAMILIES, usual: 'newest', keyOf: (t) => `${t.due_date} ${t.due_time || ''}` });
  return { ...result, items: result.items.map((t) => taskView(db, t, n)) };
}

function checkLink(link) {
  if (link && !TASK_LINKS[link]) throw fieldError('link', 'val.choice');
}

function activeStaff(db, id) {
  const staff = db.get('Staff', id);
  if (!staff || staff.status !== 'active') throw fieldError('staff_id', 'val.not_found');
  return staff;
}

// Whether a task done waits to be checked: as given, else the setting.
const needsCheck = (db, input) => (input.needs_check === null || input.needs_check === undefined ? setting(db, 'tasks.check_default') : input.needs_check);

// The checklist (each item with an id) and the evidence asked for.
function doing(input) {
  return {
    checklist: (input.checklist || []).map((c, i) => ({
      id: `c${i + 1}`, label: c.label, type: c.type, required: Boolean(c.required), min: c.min ?? null, max: c.max ?? null, unit: c.unit || '',
    })),
    evidence: { before: Boolean(input.evidence_before), after: Boolean(input.evidence_after), note: Boolean(input.evidence_note) },
  };
}

// What is still missing before a task can be done: [{field, code, params}].
function missing(t, answers, note) {
  const out = [];
  const hasFile = (slot) => (t.files || []).some((f) => f.slot === slot);
  for (const c of t.checklist || []) {
    const v = answers[c.id];
    const empty = c.type === 'photo' ? !hasFile(c.id) : c.type === 'check' ? v !== 'yes' : v === undefined || v === '';
    if (c.required && empty) out.push({ field: `answers.${c.id}`, code: 'val.required', params: {} });
    if (c.type === 'number' && !empty) {
      const n = Number(v);
      if (!Number.isFinite(n)) out.push({ field: `answers.${c.id}`, code: 'val.not_number', params: {} });
      else if ((c.min !== null && n < c.min) || (c.max !== null && n > c.max)) out.push({ field: `answers.${c.id}`, code: 'val.between', params: { min: c.min ?? '', max: c.max ?? '' } });
    }
  }
  const ev = t.evidence || {};
  if (ev.before && !hasFile('before')) out.push({ field: 'before', code: 'val.photo_needed', params: {} });
  if (ev.after && !hasFile('after')) out.push({ field: 'after', code: 'val.photo_needed', params: {} });
  if (ev.note && !note) out.push({ field: 'note', code: 'val.required', params: {} });
  return out;
}

// A photo for a task the person may do: before, after, a receipt, or a
// checklist item's; up to PHOTOS_PER_SLOT in each, any of them removable
// until the task is done.
const PHOTOS_PER_SLOT = 5;

function attach(ctx, input) {
  const { db } = ctx;
  const { t } = ownTask(ctx, input.id);
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  const slots = ['before', 'after', 'receipt', ...(t.checklist || []).filter((c) => c.type === 'photo').map((c) => c.id)];
  if (!slots.includes(input.slot)) throw fieldError('slot', 'val.choice');
  if ((t.files || []).filter((f) => f.slot === input.slot).length >= PHOTOS_PER_SLOT) throw fieldError('slot', 'val.max', { max: PHOTOS_PER_SLOT });
  const file = storeFile(ctx, input, 'tasks', [t.id]);
  db.update('Tasks', t, { files: [...(t.files || []), { slot: input.slot, file_id: file.id }] });
  return saved(t.id, { file_id: file.id });
}

function removePhoto(ctx, { id, file_id: fileId }) {
  const { db } = ctx;
  const { t } = ownTask(ctx, id);
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  if (!(t.files || []).some((f) => f.file_id === fileId)) throw new AppError('NOT_FOUND');
  db.update('Tasks', t, { files: t.files.filter((f) => f.file_id !== fileId) });
  db.update('Files', db.get('Files', fileId), { status: 'removed' });
  return saved(t.id);
}

// Pictures or files showing what to do, on a task or a repeating task (its
// tasks get a copy of the list), added by someone who manages tasks.
const GUIDES = 3;

function guideRow(db, input) {
  const table = input.template_id ? 'Task_Templates' : 'Tasks';
  const row = db.get(table, input.template_id || input.id);
  if (!row) throw new AppError('NOT_FOUND');
  return { table, row };
}

// A repeating task's open tasks follow its pictures.
function setGuide(db, table, row, guide) {
  db.update(table, row, { guide });
  if (table !== 'Task_Templates') return;
  for (const t of db.live('Tasks').filter((x) => x.template_id === row.id && x.status === 'open')) db.update('Tasks', t, { guide });
}

function addGuide(ctx, input) {
  const { db } = ctx;
  const { table, row } = guideRow(db, input);
  if ((row.guide || []).length >= GUIDES) throw fieldError('data', 'val.max', { max: GUIDES });
  const file = storeFile(ctx, input, 'tasks', [row.id]);
  setGuide(db, table, row, [...(row.guide || []), file.id]);
  return saved(row.id, { file_id: file.id });
}

function removeGuide(ctx, input) {
  const { db } = ctx;
  const { table, row } = guideRow(db, input);
  if (!(row.guide || []).includes(input.file_id)) throw new AppError('NOT_FOUND');
  setGuide(db, table, row, row.guide.filter((f) => f !== input.file_id));
  return saved(row.id);
}

// A person, a role, a position or a team: exactly one.
// Only an owner gives a task to an owner (by their sign-in, or the role).
function assignee(ctx, input) {
  const { db } = ctx;
  const given = ['staff_id', 'user_id', 'role', 'position', 'team_id'].filter((k) => input[k]);
  if (given.length !== 1) throw fieldError('staff_id', 'val.required');
  if (input.staff_id) activeStaff(db, input.staff_id);
  if (input.user_id || input.role === 'owner') {
    if (ctx.level < 3) throw fieldError(input.user_id ? 'user_id' : 'role', 'val.owner_only');
    const user = input.user_id ? db.get('Users', input.user_id) : null;
    if (input.user_id && (!user || user.status !== 'active' || roleKey(user) !== 'owner')) throw fieldError('user_id', 'val.not_found');
  }
  if (input.team_id) {
    const team = db.get('Teams', input.team_id);
    if (!team || team.status !== 'active') throw fieldError('team_id', 'val.not_found');
  }
  return whoFields(input);
}

// The working day for a person's task due on `date`: that day, or the
// nearest earlier one from today (none: '').
function workingDayFor(db, staff, date, p = planner(db)) {
  let day = date;
  while (day >= today(db) && p.plan(staff, day).kind !== 'work') day = addDays(day, -1);
  return day >= today(db) ? day : '';
}

// A person's task given for a day they don't work (off, leave, a closed
// holiday) moves to the nearest earlier working day; with none it stays,
// flagged.
export function createTask(ctx, input) {
  const { db } = ctx;
  const who = assignee(ctx, input);
  // A copy each: one task for every person it is for.
  if (input.each && !who.staff_id) {
    const people = db.all('Staff').filter((s) => s.status === 'active' && isFor(db, who, personOfStaff(db, s)));
    if (!people.length) throw fieldError('staff_id', 'val.nobody');
    const ids = people.map((s) => createTask(ctx, { ...input, ...whoFields(who, s.id), each: false }).record_id);
    return saved(ids[0], { count: ids.length });
  }
  checkLink(input.link);
  if (input.due_date < today(db)) throw fieldError('due_date', 'val.not_past');
  assertMonthOpen(db, input.due_date, 'due_date');
  let due = { due_date: input.due_date, moved_from: '', move_flag: '' };
  if (who.staff_id) {
    const day = workingDayFor(db, db.get('Staff', who.staff_id), input.due_date);
    if (!day) due = { ...due, move_flag: 'no_day' };
    else if (day !== input.due_date) due = { due_date: day, moved_from: input.due_date, move_flag: '' };
  }
  const row = newTask(db, {
    title: input.title, details: input.details || '', ...who, ...due, priority: input.priority || 'normal', due_time: input.due_time || '', link: input.link || '',
    ...doing(input), needs_check: needsCheck(db, input), created_by: ctx.user.id,
  });
  if (row.moved_from) toldMoved(ctx, row, db.get('Staff', row.staff_id), row.moved_from, row.due_date);
  return saved(row.id, { due_date: row.due_date, moved_from: row.moved_from, move_flag: row.move_flag });
}

// The records a linked task can be done with: made after the task, of the
// kind the task opens, newest first.
function candidates(db, t) {
  const spec = TASK_LINKS[t.link].record;
  return db.all(spec.table).filter((r) => r.created_at >= t.created_at && spec.counts(r)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

// Whether a record already has its receipt or bill filed on it.
const hasReceipt = (db, id) => db.all('Files').some((f) => f.status === 'active' && (f.record_ids || []).includes(id))
  || Boolean((db.get('Transactions', id) || {}).file_id);

// Ties a linked task to the record it was done with (saved from the task,
// or picked from those made since).
function tie(db, t, recordId) {
  if (!candidates(db, t).some((r) => r.id === recordId)) throw fieldError('record_id', 'val.not_found');
  db.update('Tasks', t, { record_id: recordId });
}

function linkRecord(ctx, { id, record_id: recordId }) {
  const { t } = ownTask(ctx, id);
  if (t.status !== 'open' || !t.link) throw new AppError('CONFLICT', { by: '' });
  tie(ctx.db, t, recordId);
  return saved(t.id);
}

// The records a linked task can be done with, to pick from.
function taskRecords(ctx, { id }) {
  const { db } = ctx;
  const { t } = ownTask(ctx, id);
  if (!t.link) return { items: [], receipt: false };
  return {
    receipt: Boolean(TASK_LINKS[t.link].receipt),
    items: candidates(db, t).map((r) => ({ id: r.id, date: r.date, amount: r.amount ?? null, kind: r.kind || '', note: r.note || '', has_receipt: hasReceipt(db, r.id) })),
  };
}

// A report was printed (or saved as PDF), by someone who may see it.
function reportPrinted(ctx, { report, ref }) {
  if (!ctx.can(REPORTS[report].perm)) throw new AppError('FORBIDDEN');
  const row = ctx.db.insert('Report_Prints', { report, ref: ref || '', printed_by: ctx.user.id });
  return saved(row.id);
}

function complete(ctx, { id, note, answers: list, record_id: recordId }) {
  const { db } = ctx;
  const { t, me } = ownTask(ctx, id);
  assertMonthOpen(db, t.due_date, 'id');
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  const answers = {};
  for (const a of list || []) answers[a.item] = a.value ?? '';
  const gaps = missing(t, answers, note);
  if (gaps.length) throw new AppError('VALIDATION', {}, Object.fromEntries(gaps.map((g) => [g.field, { code: g.code, params: g.params }])));
  // A linked task is done with its record (and, for payments and bills, the
  // receipt), unless a manager allowed it without.
  if (recordId && t.link) tie(db, t, recordId);
  const tied = db.get('Tasks', t.id).record_id;
  if (t.link && !tied && !t.override_reason) throw new AppError('TASK_RECORD');
  if (tied && TASK_LINKS[t.link].receipt) {
    const photo = (t.files || []).find((f) => f.slot === 'receipt');
    if (!photo && !hasReceipt(db, tied)) throw fieldError('receipt', 'val.photo_needed');
    if (photo) {
      const file = db.get('Files', photo.file_id);
      db.update('Files', file, { record_ids: [...new Set([...(file.record_ids || []), tied])] });
    }
  }
  // Checked by someone more senior when it needs checking; a shareholder's
  // own is final.
  const owner = roleKey(ctx.user) === 'owner';
  const status = owner || t.needs_check === false ? 'done' : 'to_check';
  db.update('Tasks', db.get('Tasks', t.id), { ...takenBy(me), status, answers, note: note || '', done_at: db.nowIso, done_by: ctx.user.id });
  // An owner's task is done at once: the owner who gave it is told.
  if (owner) tell(ctx, t.created_by, 'tasks', 'msg.task_done', { title: t.title, name: ctx.user.display_name }, '/tasks');
  return saved(t.id, { status });
}

function notDone(ctx, { id, reason }) {
  const { db } = ctx;
  const { t, me } = ownTask(ctx, id);
  assertMonthOpen(db, t.due_date, 'id');
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  db.setReason(reason);
  db.update('Tasks', t, { ...takenBy(me), status: 'not_done', note: reason, done_at: db.nowIso, done_by: ctx.user.id });
  return saved(t.id);
}

// Starting a task shows it in progress; a shared one becomes the person's,
// so nobody else starts it.
function start(ctx, { id }) {
  const { db } = ctx;
  const { t, me } = ownTask(ctx, id);
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  if (t.started_by && t.started_by !== ctx.user.id) throw new AppError('CONFLICT', { by: t.started_by });
  const shared = !t.staff_id && !t.user_id;
  db.update('Tasks', t, { ...(shared ? takenBy(me) : {}), started_at: db.nowIso, started_by: ctx.user.id });
  return saved(t.id);
}

// Whether the person may see a task: theirs, given by them, or anyone's
// with tasks.view_all.
export function maySeeTask(ctx, t) {
  return !ownersTask(ctx, t) && Boolean(isFor(ctx.db, t, personOf(ctx)) || t.created_by === ctx.user.id || ctx.can('tasks.view_all'));
}

function comment(ctx, { id, text }) {
  const { db } = ctx;
  const t = db.get('Tasks', id);
  if (!t) throw new AppError('NOT_FOUND');
  if (!maySeeTask(ctx, t)) throw new AppError('NOT_FOUND');
  const comments = [...(t.comments || []), { by: ctx.user.id, name: ctx.user.display_name, at: db.nowIso, text }];
  db.update('Tasks', t, { comments });
  return saved(t.id);
}

// A check: accepted (done), or sent back with a note (open again).
function verify(ctx, { id, decision, note }) {
  const { db } = ctx;
  const t = db.get('Tasks', id);
  if (!t) throw new AppError('NOT_FOUND');
  assertMonthOpen(db, t.due_date, 'id');
  if (t.status !== 'to_check') throw alreadyDecided(ctx, t, 'checked_by', 'checked_at');
  const staff = db.get('Staff', t.staff_id);
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayDecideFor(ctx, staff, 'tasks.verify')) throw new AppError('FORBIDDEN');
  if (decision === 'reject' && !note) throw fieldError('note', 'val.required');
  if (note) db.setReason(note);
  db.update('Tasks', t, {
    status: decision === 'accept' ? 'done' : 'open', checked_by: ctx.user.id, checked_at: db.nowIso, check_note: note || '',
  });
  if (decision !== 'accept') tell(ctx, staff.user_id, 'tasks', 'msg.task_sent_back', { title: t.title, note }, '/tasks');
  return saved(t.id);
}

// A linked task may be done without its record: allowed by someone who may
// decide for the person (for a role's task, someone more senior than it).
function allow(ctx, { id, reason }) {
  const { db } = ctx;
  const t = db.get('Tasks', id);
  if (!t) throw new AppError('NOT_FOUND');
  if (t.status !== 'open' || !t.link) throw new AppError('CONFLICT', { by: '' });
  if (t.staff_id) {
    const staff = db.get('Staff', t.staff_id);
    if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
    if (!mayDecideFor(ctx, staff, 'tasks.manage')) throw new AppError('FORBIDDEN');
  } else if (t.role) {
    const level = (key) => (key ? roleById(`ROL-${key.toUpperCase()}`).level : 0);
    if (level(roleKey(ctx.user)) <= level(t.role)) throw new AppError('FORBIDDEN');
  } else {
    // A position's or team's task: not by one of those it is for.
    if (!ctx.can('tasks.manage') || isFor(db, t, personOf(ctx))) throw new AppError('FORBIDDEN');
  }
  db.setReason(reason);
  db.update('Tasks', t, { override_reason: reason });
  // Shareholders are alerted when someone else allows it.
  if (ctx.level < 3) alertOwners(db, { key: `override:${t.id}`, id: 'ntf.task_override', params: { title: t.title, name: ctx.user.display_name, reason }, link: '/tasks' });
  return saved(t.id);
}

function reassign(ctx, { id, staff_id: staffId, due_date: dueDate }) {
  const { db } = ctx;
  const t = db.get('Tasks', id);
  if (!t) throw new AppError('NOT_FOUND');
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  activeStaff(db, staffId);
  db.update('Tasks', t, { ...whoFields(t, staffId), due_date: dueDate || t.due_date, move_flag: '' });
  return saved(t.id);
}

function cancel(ctx, { id, reason }) {
  const { db } = ctx;
  const t = db.get('Tasks', id);
  if (!t) throw new AppError('NOT_FOUND');
  if (t.status !== 'open') throw new AppError('CONFLICT', { by: '' });
  db.setReason(reason);
  db.update('Tasks', t, { status: 'skipped', skip_reason: reason });
  return saved(t.id);
}

// ---- Repeating tasks --------------------------------------------------------

function templates(ctx) {
  const { db } = ctx;
  const n = names(db);
  return {
    items: db.all('Task_Templates').sort((a, b) => a.title.localeCompare(b.title)).map((t) => ({
      id: t.id, version: t.version, title: t.title, details: t.details, staff_id: t.staff_id, user_id: t.user_id,
      staff_name: n.get(t.staff_id) || n.get(t.user_id) || '', role: t.role, needs_check: t.needs_check !== false, guide: t.guide || [],
      position: t.position, team_id: t.team_id, team: teamName(db, t), each: t.each, priority: t.priority || 'normal',
      checklist: t.checklist || [], evidence: t.evidence || {},
      repeat: t.repeat, every: t.every, days: t.days || [], day_of_month: t.day_of_month, dates: t.dates || [], due_time: t.due_time, link: t.link,
      start_date: t.start_date, end_date: t.end_date, status: t.status,
    })),
    ...pickLists(db),
  };
}

function saveTemplate(ctx, input) {
  const { db } = ctx;
  const who = assignee(ctx, input);
  checkLink(input.link);
  const days = [...new Set(input.days.map((d) => d.day))].sort();
  const dates = [...new Set((input.dates || []).map((d) => d.date))].sort();
  const weekly = ['weekly', 'fortnightly', 'every_n_weeks'].includes(input.repeat);
  const monthly = input.repeat === 'monthly' || input.repeat === 'every_n_months';
  const every = ['every_n_days', 'every_n_weeks', 'every_n_months'].includes(input.repeat);
  if (weekly && !days.length) throw fieldError('days', 'val.required');
  if (monthly && !input.day_of_month) throw fieldError('day_of_month', 'val.required');
  if (every && !input.every) throw fieldError('every', 'val.required');
  if (input.repeat === 'dates' && !dates.length) throw fieldError('dates', 'val.required');
  if (input.end_date && input.end_date < input.start_date) throw fieldError('end_date', 'val.date_order');
  const fields = {
    title: input.title, details: input.details || '', ...who, each: Boolean(input.each) && !who.staff_id && !who.user_id, priority: input.priority || 'normal', ...doing(input),
    needs_check: needsCheck(db, input),
    repeat: input.repeat, every: every ? input.every : null, days: weekly ? days : [], day_of_month: monthly ? input.day_of_month : null,
    dates: input.repeat === 'dates' ? dates : [], due_time: input.due_time || '', link: input.link || '',
    start_date: input.start_date, end_date: input.end_date || '', status: input.status,
  };
  let id = input.id;
  if (!id) id = db.insert('Task_Templates', fields).id;
  else {
    const row = db.get('Task_Templates', id);
    if (!row) throw new AppError('NOT_FOUND');
    db.update('Task_Templates', row, fields, input.version);
    // Open tasks not yet due follow the change of person or role; a paused
    // or ended template's future tasks are skipped.
    for (const t of db.live('Tasks').filter((x) => x.template_id === id && x.status === 'open' && x.due_date >= today(db))) {
      if (input.status !== 'active') db.update('Tasks', t, { status: 'skipped', skip_reason: input.status });
      else if (!t.each_of && ['staff_id', 'user_id', 'role', 'position', 'team_id'].some((k) => t[k] !== who[k])) db.update('Tasks', t, who);
    }
  }
  makeTasks(db);
  return saved(id);
}

// What the forms pick from: people, positions in use, and teams.
function pickLists(db) {
  const active = db.all('Staff').filter((s) => s.status === 'active');
  return {
    staff: active.map((s) => ({ id: s.id, name: s.name })),
    check_default: setting(db, 'tasks.check_default'),
    owners: db.all('Users').filter((u) => u.status === 'active' && roleKey(u) === 'owner').map((u) => ({ id: u.id, name: u.display_name })),
    positions: [...new Set(active.map((s) => s.position).filter(Boolean))].sort(),
    teams: db.all('Teams').map((t) => ({ id: t.id, version: t.version, name: t.name, members: t.member_ids, status: t.status })),
  };
}

function saveTeam(ctx, input) {
  const { db } = ctx;
  const members = [...new Set(input.members.map((m) => m.id))];
  for (const id of members) activeStaff(db, id);
  const fields = { name: input.name, member_ids: members, status: input.status };
  if (!input.id) return saved(db.insert('Teams', fields).id);
  const row = db.get('Teams', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  db.update('Teams', row, fields, input.version);
  return saved(row.id);
}

// For Home and day closing.
export function tasksDue(db, date) {
  const rows = db.since('Tasks', date);
  const due = rows.filter((t) => t.due_date === date && t.status !== 'skipped');
  return { total: due.length, open: due.filter((t) => t.status === 'open').length, overdue: rows.filter((t) => t.status === 'open' && t.due_date < date).length };
}

export function tasksToCheck(ctx) {
  return ctx.can('tasks.verify') ? toCheck(ctx) : [];
}

export const TASK_HANDLERS = {
  'tasks.history': history,
  'tasks.mine': mine,
  'tasks.list': list,
  'tasks.create': createTask,
  'tasks.complete': complete,
  'tasks.attach': attach,
  'tasks.photo.remove': removePhoto,
  'tasks.guide.add': addGuide,
  'tasks.guide.remove': removeGuide,
  'tasks.start': start,
  'tasks.record': linkRecord,
  'reports.printed': reportPrinted,
  'tasks.records': taskRecords,
  'tasks.not_done': notDone,
  'tasks.comment': comment,
  'tasks.verify': verify,
  'tasks.allow': allow,
  'tasks.reassign': reassign,
  'tasks.cancel': cancel,
  'tasks.templates': templates,
  'tasks.template.save': saveTemplate,
  'tasks.team.save': saveTeam,
};
