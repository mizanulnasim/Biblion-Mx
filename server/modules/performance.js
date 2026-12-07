// Performance reviews. A manager starts one for a person and a period; if
// set, the person first gives their own view; the manager scores each
// criterion (1–5) with notes and a summary, beside facts from attendance
// and tasks; sharing it keeps the facts as they were; the person reads it
// and acknowledges it with a comment. Nobody reviews themselves, and a
// manager's review is a shareholder's.

import { forViewer } from '../kernel/overtime.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { saveSetting, setting } from '../kernel/settings.js';
import { tell } from '../kernel/notify.js';
import { attendanceMonth } from './attendance.js';
import { mayDecideFor, staffOfUser } from './staff.js';

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });

// What happened in the period: days worked, late, absent and on leave, the
// hours short and over, the average break, and the person's tasks (those
// done by their day counted as on time).
function factsFor(db, staff, from, to) {
  const facts = {
    worked_days: 0, worked_min: 0, late_days: 0, absent_days: 0, leave_days: 0, short_min: 0, overtime_min: 0, avg_break_min: 0,
    tasks_done: 0, tasks_on_time: 0, tasks_not_done: 0, tasks_missed: 0,
  };
  let breaks = 0;
  for (let m = from.slice(0, 7); m <= to.slice(0, 7);) {
    for (const d of attendanceMonth(db, staff, { month: m }).days) {
      if (d.date < from || d.date > to) continue;
      if (['in', 'out', 'incomplete'].includes(d.state)) facts.worked_days++;
      facts.worked_min += d.worked_min;
      facts.short_min += d.short_min || 0;
      facts.overtime_min += d.overtime_min || 0;
      breaks += d.break_min || 0;
      if (d.late_min) facts.late_days++;
      if (d.state === 'absent') facts.absent_days++;
      if (d.state === 'leave') facts.leave_days++;
    }
    const next = new Date(`${m}-01T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    m = next.toISOString().slice(0, 7);
  }
  for (const t of db.all('Tasks')) {
    if (t.staff_id !== staff.id || t.due_date < from || t.due_date > to) continue;
    if (t.status === 'done' || t.status === 'to_check') {
      facts.tasks_done++;
      if (t.done_at && dhakaDate(Date.parse(t.done_at)) <= t.due_date) facts.tasks_on_time++;
    } else if (t.status === 'not_done') facts.tasks_not_done++;
    else if (t.status === 'open' && t.due_date < dhakaDate(db.now.getTime())) facts.tasks_missed++;
  }
  facts.avg_break_min = facts.worked_days ? Math.round(breaks / facts.worked_days) : 0;
  return facts;
}

function reviewView(db, r, { manager }) {
  const staff = db.get('Staff', r.staff_id);
  const shared = r.status === 'shared' || r.status === 'acknowledged';
  return {
    id: r.id, version: r.version, staff: { id: staff.id, name: staff.name, position: staff.position }, from: r.from, to: r.to, status: r.status,
    // The person sees the manager's scores only once shared.
    criteria: manager || shared ? r.criteria : [], summary: manager || shared ? r.summary : '',
    self: r.self, staff_comment: r.staff_comment,
    facts: r.facts || factsFor(db, staff, r.from, r.to), shared_at: r.shared_at, acked_at: r.acked_at,
  };
}

function managed(ctx, id) {
  const r = ctx.db.get('Reviews', id);
  if (!r) throw new AppError('NOT_FOUND');
  const staff = ctx.db.get('Staff', r.staff_id);
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayDecideFor(ctx, staff, 'performance.manage')) throw new AppError('FORBIDDEN');
  return r;
}

// The reviews on a person's Reviews page: their own once past the draft,
// and those of the people they review (Search everything looks in these).
export function reviewsSeen(ctx) {
  const { db } = ctx;
  const me = staffOfUser(db, ctx.user.id);
  return {
    mine: me ? db.all('Reviews').filter((r) => r.staff_id === me.id && r.status !== 'draft') : [],
    theirs: ctx.can('performance.manage') ? db.all('Reviews').filter((r) => mayDecideFor(ctx, db.get('Staff', r.staff_id), 'performance.manage')) : [],
  };
}

function list(ctx) {
  const { db } = ctx;
  const { mine: mineList, theirs } = reviewsSeen(ctx);
  const byNewest = (a, b) => (a.to < b.to ? 1 : -1);
  return {
    mine: mineList.sort(byNewest).map((r) => reviewView(db, r, { manager: false })),
    theirs: theirs.sort(byNewest).map((r) => reviewView(db, r, { manager: true })),
    criteria: setting(db, 'performance.criteria'),
    staff: ctx.can('performance.manage') ? db.all('Staff').filter((s) => s.status === 'active' && mayDecideFor(ctx, s, 'performance.manage')).map((s) => ({ id: s.id, name: s.name })) : [],
  };
}

const blank = (criteria) => criteria.map((name) => ({ name, score: null, note: '' }));

function start(ctx, input) {
  const { db } = ctx;
  const staff = db.get('Staff', input.staff_id);
  if (!staff || staff.status !== 'active') throw new AppError('NOT_FOUND');
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayDecideFor(ctx, staff, 'performance.manage')) throw new AppError('FORBIDDEN');
  if (input.to < input.from) throw fieldError('to', 'val.date_order');
  const criteria = setting(db, 'performance.criteria');
  const selfFirst = setting(db, 'performance.self_assessment') && Boolean(staff.user_id);
  const row = db.insert('Reviews', {
    staff_id: staff.id, from: input.from, to: input.to, status: selfFirst ? 'self' : 'draft', criteria: blank(criteria),
    self: selfFirst ? blank(criteria) : [], summary: '', facts: null, staff_comment: '', started_by: ctx.user.id, shared_by: '', shared_at: '', acked_at: '',
  });
  return saved(row.id);
}

// Scores line up with the review's criteria; a score is 1 to 5.
function scored(lines, input) {
  return lines.map((c, i) => ({ name: c.name, score: input[i] ? input[i].score : null, note: input[i] ? input[i].note || '' : '' }));
}

function selfView(ctx, { id, lines }) {
  const { db } = ctx;
  const r = db.get('Reviews', id);
  const me = staffOfUser(db, ctx.user.id);
  if (!r || !me || r.staff_id !== me.id) throw new AppError('NOT_FOUND');
  if (r.status !== 'self') throw new AppError('CONFLICT', { by: '' });
  db.update('Reviews', r, { self: scored(r.self, lines), status: 'draft' });
  return saved(r.id);
}

function score(ctx, { id, version, lines, summary, share }) {
  const { db } = ctx;
  const r = managed(ctx, id);
  if (r.status === 'shared' || r.status === 'acknowledged') throw new AppError('CONFLICT', { by: '' });
  if (share && r.status === 'self') throw new AppError('CONFLICT', { by: '' });
  const criteria = scored(r.criteria, lines);
  if (share) {
    const missing = criteria.findIndex((c) => !c.score);
    if (missing >= 0) throw fieldError(`lines.${missing}.score`, 'val.required');
  }
  const staff = db.get('Staff', r.staff_id);
  const fields = { criteria, summary: summary || '' };
  if (share) Object.assign(fields, { status: 'shared', facts: factsFor(db, staff, r.from, r.to), shared_by: ctx.user.id, shared_at: db.nowIso });
  db.update('Reviews', r, fields, version || undefined);
  if (share) tell(ctx, staff.user_id, 'hr', 'msg.review_shared', { from: { d: r.from }, to: { d: r.to } }, '/reviews');
  return saved(r.id);
}

function acknowledge(ctx, { id, comment }) {
  const { db } = ctx;
  const r = db.get('Reviews', id);
  const me = staffOfUser(db, ctx.user.id);
  if (!r || !me || r.staff_id !== me.id) throw new AppError('NOT_FOUND');
  if (r.status !== 'shared') throw new AppError('CONFLICT', { by: '' });
  db.update('Reviews', r, { status: 'acknowledged', staff_comment: comment || '', acked_at: db.nowIso });
  return saved(r.id);
}

// For Home: reviews waiting for the person (their own view, or to read).
export function reviewsWaiting(ctx) {
  const me = staffOfUser(ctx.db, ctx.user.id);
  if (!me) return 0;
  return ctx.db.all('Reviews').filter((r) => r.staff_id === me.id && (r.status === 'self' || r.status === 'shared')).length;
}

function readSettings(db) {
  return { criteria: setting(db, 'performance.criteria'), self_assessment: setting(db, 'performance.self_assessment') };
}

function saveSettings(ctx, input) {
  const names = input.criteria.map((c) => c.name).filter(Boolean);
  if (!names.length) throw fieldError('criteria', 'val.required');
  saveSetting(ctx.db, 'performance.criteria', names);
  saveSetting(ctx.db, 'performance.self_assessment', Boolean(input.self_assessment));
  return saved(null, readSettings(ctx.db));
}

// Improvement plans (goals with dates) and recognitions, kept with
// performance.manage and shown to the person; disciplinary records
// (warnings and actions) need performance.sensitive, and management notes
// are for shareholders only; neither is shown to anyone else, the person
// included. Nobody records about themselves.
const KIND_PERM = { plan: 'performance.manage', recognition: 'performance.manage', disciplinary: 'performance.sensitive', note: 'staff.view' };
const PRIVATE_KINDS = ['disciplinary', 'note'];
const mayKeep = (ctx, staff, kind) => mayDecideFor(ctx, staff, KIND_PERM[kind]) && (kind !== 'note' || ctx.level === 3);
// A kind of record about `staff` as this person (`me`: their staff record) sees it.
const kindSeen = (ctx, me, staff, kind) => (me && me.id === staff.id ? !PRIVATE_KINDS.includes(kind) : mayKeep(ctx, staff, kind));

// Whether a record is shown to this person (Search everything finds only these).
export function recordSeen(ctx) {
  const me = staffOfUser(ctx.db, ctx.user.id);
  return (r) => {
    const staff = ctx.db.get('Staff', r.staff_id);
    return Boolean(staff && KIND_PERM[r.kind]) && kindSeen(ctx, me, staff, r.kind);
  };
}

function recordView(db, r) {
  const by = db.get('Users', r.entered_by);
  return {
    id: r.id, version: r.version, kind: r.kind, date: r.date, title: r.title, details: r.details, goals: r.goals || [], action: r.action, status: r.status,
    by: by ? by.display_name : '',
  };
}

function records(ctx, { staff_id: staffId }) {
  const { db } = ctx;
  const me = staffOfUser(db, ctx.user.id);
  const staff = staffId ? db.get('Staff', staffId) : me;
  if (!staff) return { items: [], kinds: [] };
  const own = me && me.id === staff.id;
  const kinds = Object.keys(KIND_PERM).filter((k) => kindSeen(ctx, me, staff, k));
  const items = db.all('Staff_Records').filter((r) => r.staff_id === staff.id && kinds.includes(r.kind)).sort((a, b) => (a.date < b.date ? 1 : -1));
  return { items: items.map((r) => recordView(db, r)), kinds: own ? [] : kinds };
}

function saveRecord(ctx, input) {
  const { db } = ctx;
  const current = input.id ? db.get('Staff_Records', input.id) : null;
  if (input.id && !current) throw new AppError('NOT_FOUND');
  const kind = current ? current.kind : input.kind;
  const staff = db.get('Staff', current ? current.staff_id : input.staff_id);
  if (!staff) throw new AppError('NOT_FOUND');
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayKeep(ctx, staff, kind)) throw new AppError('FORBIDDEN');
  if (kind === 'plan' && !(input.goals || []).some((g) => g.goal)) throw fieldError('goals', 'val.required');
  if (kind === 'disciplinary' && !input.action) throw fieldError('action', 'val.required');
  const fields = {
    date: input.date, title: input.title, details: input.details || '',
    goals: kind === 'plan' ? input.goals.filter((g) => g.goal).map((g) => ({ goal: g.goal, by: g.by || '', done: Boolean(g.done) })) : [],
    action: kind === 'disciplinary' ? input.action : '', status: kind === 'plan' ? input.status || 'open' : '',
  };
  if (current) {
    db.update('Staff_Records', current, fields, input.version);
    return saved(current.id);
  }
  const row = db.insert('Staff_Records', { staff_id: staff.id, kind, ...fields, entered_by: ctx.user.id });
  if (!PRIVATE_KINDS.includes(kind)) tell(ctx, staff.user_id, 'hr', kind === 'plan' ? 'msg.plan_added' : 'msg.recognition_added', { title: input.title }, '/reviews');
  return saved(row.id);
}

export const PERFORMANCE_HANDLERS = {
  'staff_records.list': records,
  'staff_records.save': saveRecord,
  'reviews.list': (ctx, input) => forViewer(ctx, list(ctx, input)),
  'reviews.start': start,
  'reviews.self': (ctx, input) => forViewer(ctx, selfView(ctx, input)),
  'reviews.score': score,
  'reviews.ack': acknowledge,
  'settings.reviews': (ctx) => readSettings(ctx.db),
  'settings.reviews.save': saveSettings,
};
