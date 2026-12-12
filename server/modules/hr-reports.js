// The HR reports (rulebook 16, M106), built like the other reports as one
// model the screen, print and Excel all show: daily attendance; hours,
// time short and overtime; leave balances and taken; weekly days off and
// exchanges; schedules; tasks; performance reviews; the staff list; and
// employment (joins, leavers, headcount). Each can be narrowed to a
// department, a designation, and current or former staff, and its title
// says which.

import { attendanceMonth } from './attendance.js';
import { balanceOf } from './leave.js';
import { leaveTypes } from './leave-types.js';
import { planner } from './rota.js';
import { joinedOn } from './staff.js';
import { addDays } from '../../shared/hr/plan.js';

const t = (id, p = {}) => ({ t: id, p });
const n = (count) => ({ n: count });
const d = (date) => ({ d: date });
const s = (text) => ({ s: text || '' });
const section = (title) => ({ kind: 'section', title: t(title) });
const table = (columns, rows, total = null) => ({ kind: 'table', columns: columns.map(([l, type]) => ({ label: t(l), type: type || 'text' })), rows, total });
const kv = (rows) => ({ kind: 'kv', rows: rows.map(([l, value, total]) => ({ label: t(l), value, total: Boolean(total) })) });
// Minutes as "7 h 18 min" (or "18 min"); none as a dash.
const hours = (min) => (!min ? s('–') : min >= 60 ? t('date.duration', { h: Math.floor(min / 60), m: min % 60 }) : t('date.minutes', { m: min }));
const named = (db, table_, id) => (id && db.get(table_, id) ? db.get(table_, id).name : '');
const STATE = {
  in: 'hr.state.in', out: 'hr.state.out', break: 'hr.state.break', absent: 'hr.state.absent', not_in: 'hr.state.not_in',
  incomplete: 'hr.state.incomplete', off: 'hr.state.off', leave: 'hr.state.leave', holiday: 'hr.state.holiday',
};
const BUILT_IN = { paid: 'leave.kind.paid', unpaid: 'leave.kind.unpaid' };
const WHO = { current: 'rep.hr.current', former: 'rep.hr.former', all: 'rep.hr.all' };
const LEAVE_STATUS = { waiting: 'hr.fix.waiting', approved: 'hr.fix.approved', declined: 'hr.fix.declined', cancelled: 'leave.cancelled' };
const LEFT = { resignation: 'leaving.kind.resignation', termination: 'leaving.kind.termination', end_of_contract: 'leaving.kind.end_of_contract', retirement: 'leaving.kind.retirement', other: 'leaving.kind.other' };
const TASK_DONE = new Set(['done', 'to_check']);

// The people a report is about: current (working), former (left), or both;
// of a department and a designation when asked; by name.
function people(db, f) {
  const wanted = { current: ['active'], former: ['left'], all: ['active', 'left'] }[f.who || 'current'];
  return db.all('Staff')
    .filter((x) => wanted.includes(x.status))
    .filter((x) => !f.department_id || x.department_id === f.department_id)
    .filter((x) => !f.designation_id || x.designation_id === f.designation_id)
    .filter((x) => !f.staff_id || x.id === f.staff_id)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The lines under the title saying what the report covers.
function sub(db, f, when) {
  const narrowed = [
    t(WHO[f.who || 'current']),
    f.department_id ? t('rep.hr.department', { name: named(db, 'Departments', f.department_id) }) : null,
    f.designation_id ? t('rep.hr.designation', { name: named(db, 'Designations', f.designation_id) }) : null,
    f.staff_id ? t('rep.hr.person', { name: named(db, 'Staff', f.staff_id) }) : null,
  ].filter(Boolean);
  return [when, ...narrowed];
}
const range = (f) => t('rep.range', { from: d(f.from), to: d(f.to) });
const who = (x) => s(x.number ? `${x.name} (${x.number})` : x.name);

function attendanceDay(db, f) {
  const rows = people(db, f).filter((x) => joinedOn(x) <= f.date).map((x) => {
    const [day] = attendanceMonth(db, x, { from: f.date, to: f.date }).days;
    if (!day) return null;
    const plan = day.plan || {};
    const planned = plan.kind === 'work' && plan.start ? { h: [plan.start, plan.end] } : t(STATE[plan.kind] || 'hr.state.off');
    const time = (iso) => (iso ? { ti: new Date(Date.parse(iso) + 6 * 3600000).toISOString().slice(11, 16) } : s('–'));
    return [who(x), planned, time(day.first_in), time(day.last_out), hours(day.worked_min), hours(day.late_min), t(STATE[day.state] || 'hr.state.off')];
  }).filter(Boolean);
  return {
    title: 'rep.title.hr_attendance', sub: sub(db, f, t('rep.on_day', { date: d(f.date) })),
    blocks: [table([['users.name'], ['rep.hr.plan'], ['rep.hr.in'], ['rep.hr.out'], ['rep.hr.worked'], ['rep.hr.late'], ['money.field.state']], rows)],
  };
}

// f.overtime: the column shows for shareholders only.
function hoursReport(db, f) {
  const rows = people(db, f).filter((x) => joinedOn(x) <= f.to).map((x) => {
    const m = attendanceMonth(db, x, { from: f.from < joinedOn(x) ? joinedOn(x) : f.from, to: f.to }).totals;
    return [who(x), hours(m.worked_min), hours(m.short_min), ...(f.overtime ? [hours(m.overtime_min)] : []), n(m.late_days), n(m.absent_days), n(m.leave_days)];
  });
  return {
    title: 'rep.title.hr_hours', sub: sub(db, f, range(f)),
    blocks: [table([['users.name'], ['rep.hr.worked'], ['rep.hr.short'], ...(f.overtime ? [['rep.hr.overtime']] : []), ['rep.hr.late_days', 'number'], ['rep.hr.absent_days', 'number'], ['rep.hr.leave_days', 'number']], rows)],
  };
}

function leaveReport(db, f) {
  const list = people(db, f);
  const ids = new Set(list.map((x) => x.id));
  const names = new Map(list.map((x) => [x.id, x]));
  const types = new Map(leaveTypes(db).map((x) => [x.id, x.built_in ? t(BUILT_IN[x.id]) : s(x.name)]));
  const balances = list.map((x) => {
    const b = balanceOf(db, x);
    return [who(x), n(b.earned), n(b.adjusted), n(b.used), n(b.waiting), n(b.balance)];
  });
  const taken = db.all('Leaves').filter((l) => ids.has(l.staff_id) && l.from <= f.to && l.to >= f.from)
    .sort((a, b) => (a.from < b.from ? -1 : 1))
    .map((l) => [who(names.get(l.staff_id)), types.get(l.kind) || s(l.kind), d(l.from), d(l.to), n(l.days), t(LEAVE_STATUS[l.status] || 'hr.fix.waiting')]);
  return {
    title: 'rep.title.hr_leave', sub: sub(db, f, range(f)),
    blocks: [
      section('rep.hr.balances'),
      table([['users.name'], ['rep.hr.earned', 'number'], ['rep.hr.adjusted', 'number'], ['rep.hr.used', 'number'], ['rep.hr.waiting', 'number'], ['rep.hr.balance', 'number']], balances),
      section('rep.hr.taken'),
      table([['users.name'], ['rep.hr.leave_type'], ['rep.from'], ['rep.to'], ['rep.hr.days', 'number'], ['money.field.state']], taken),
    ],
  };
}

const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
const EXCHANGE = { swap: 'rep.hr.swap', dayoff: 'rep.hr.dayoff' };

function weeklyReport(db, f) {
  const list = people(db, f);
  const ids = new Set(list.map((x) => x.id));
  const names = new Map(db.all('Staff').map((x) => [x.id, x]));
  // Up to three usual days off, by name.
  const DAYS = [null, 'rep.hr.day_one', 'rep.hr.day_two', 'rep.hr.day_three'];
  const daysText = (list_) => {
    const days = list_.slice(0, 3).map((w) => t(WEEKDAYS[Number(w && typeof w === 'object' ? w.day : w)]));
    return days.length ? t(DAYS[days.length], { a: days[0], b: days[1], c: days[2] }) : t('rep.hr.no_days_off');
  };
  const offs = list.map((x) => [who(x), daysText(x.days_off || [])]);
  const exchanges = db.since('Rota_Requests', f.from).filter((r) => ids.has(r.staff_id) && EXCHANGE[r.kind] && r.status === 'approved' && r.date >= f.from && r.date <= f.to)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((r) => [who(names.get(r.staff_id)), t(EXCHANGE[r.kind]), d(r.date), r.other_date ? d(r.other_date) : s('–'), r.partner_id && names.get(r.partner_id) ? s(names.get(r.partner_id).name) : s('–')]);
  return {
    title: 'rep.title.hr_weekly', sub: sub(db, f, range(f)),
    blocks: [
      section('rep.hr.usual_off'),
      table([['users.name'], ['rep.hr.days_off']], offs.map(([a, b]) => [a, b])),
      section('rep.hr.exchanges'),
      table([['users.name'], ['rep.hr.kind'], ['rep.hr.date'], ['rep.hr.other_date'], ['rep.hr.with']], exchanges),
    ],
  };
}

function scheduleReport(db, f) {
  const p = planner(db);
  const dates = [];
  for (let day = f.from; day <= f.to && dates.length < 31; day = addDays(day, 1)) dates.push(day);
  const rows = [];
  for (const x of people(db, f)) {
    for (const date of dates.filter((day) => day >= joinedOn(x) && (!x.left_on || day <= x.left_on))) {
      const plan = p.plan(x, date);
      rows.push([who(x), d(date), plan.kind === 'work' ? { h: [plan.start, plan.end], half: Boolean(plan.half_leave) } : t(STATE[plan.kind] || 'hr.state.off')]);
    }
  }
  return {
    title: 'rep.title.hr_schedule', sub: sub(db, f, range(f)),
    blocks: [...(dates.length === 31 && dates[30] < f.to ? [{ kind: 'note', text: t('rep.hr.first_31') }] : []), table([['users.name'], ['rep.hr.date'], ['rep.hr.plan']], rows)],
  };
}

function tasksReport(db, f) {
  const tasks = db.all('Tasks').filter((x) => x.due_date >= f.from && x.due_date <= f.to);
  const rows = people(db, f).map((x) => {
    const mine = tasks.filter((k) => k.staff_id === x.id || (k.done_by && k.done_by === x.user_id));
    const done = mine.filter((k) => TASK_DONE.has(k.status));
    const onTime = done.filter((k) => k.done_at && dhakaDate(Date.parse(k.done_at)) <= k.due_date);
    return [who(x), n(mine.length), n(done.length), n(onTime.length), n(mine.filter((k) => k.status === 'not_done').length), n(mine.filter((k) => k.status === 'open').length)];
  });
  return {
    title: 'rep.title.hr_tasks', sub: sub(db, f, range(f)),
    blocks: [table([['users.name'], ['rep.hr.given', 'number'], ['rep.hr.done', 'number'], ['rep.hr.on_time', 'number'], ['rep.hr.not_done', 'number'], ['rep.hr.open', 'number']], rows)],
  };
}

const REVIEW_STATUS = { self: 'reviews.status.self', draft: 'reviews.status.draft', shared: 'reviews.status.shared', acknowledged: 'reviews.status.acknowledged' };

function performanceReport(db, f) {
  const list = people(db, f);
  const ids = new Set(list.map((x) => x.id));
  const names = new Map(list.map((x) => [x.id, x]));
  const rows = db.all('Reviews').filter((r) => ids.has(r.staff_id) && r.to >= f.from && r.from <= f.to)
    .sort((a, b) => (a.from < b.from ? -1 : 1))
    .map((r) => {
      const scores = (r.criteria || []).map((c) => c.score).filter((v) => typeof v === 'number');
      const average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
      return [who(names.get(r.staff_id)), d(r.from), d(r.to), average === null ? s('–') : n(average), t(REVIEW_STATUS[r.status] || 'reviews.status.draft')];
    });
  return {
    title: 'rep.title.hr_performance', sub: sub(db, f, range(f)),
    blocks: [table([['users.name'], ['rep.from'], ['rep.to'], ['rep.hr.score', 'number'], ['money.field.state']], rows)],
  };
}

function staffList(db, f) {
  const rows = people(db, f).map((x) => [s(x.number), s(x.name), s(named(db, 'Designations', x.designation_id) || x.position), s(named(db, 'Departments', x.department_id)),
    s(named(db, 'Employment_Types', x.employment_type_id)), d(joinedOn(x)), x.left_on ? d(x.left_on) : s('–'), s(x.phone)]);
  return {
    title: 'rep.title.hr_staff', sub: sub(db, f, t('rep.as_of', { date: d(f.date) })),
    blocks: [table([['rep.hr.number'], ['users.name'], ['rep.hr.designation_col'], ['rep.hr.department_col'], ['rep.hr.type'], ['rep.hr.joined'], ['rep.hr.left'], ['cust.mobile']], rows)],
  };
}

function employmentReport(db, f) {
  const list = people(db, { ...f, who: 'all' });
  // On the books at the end of a day, so start + joined − left = end.
  const working = (on) => list.filter((x) => joinedOn(x) && joinedOn(x) <= on && (!x.left_on || x.left_on > on)).length;
  const joined = list.filter((x) => joinedOn(x) >= f.from && joinedOn(x) <= f.to);
  const left = list.filter((x) => x.left_on && x.left_on >= f.from && x.left_on <= f.to);
  const kinds = new Map(db.all('Separations').map((x) => [x.staff_id, x.kind]));
  return {
    title: 'rep.title.hr_employment', sub: sub(db, { ...f, who: 'all' }, range(f)),
    blocks: [
      kv([['rep.hr.headcount_start', n(working(addDays(f.from, -1)))], ['rep.hr.joined_count', n(joined.length)], ['rep.hr.left_count', n(left.length)], ['rep.hr.headcount_end', n(working(f.to)), true]]),
      section('rep.hr.joiners'),
      table([['users.name'], ['rep.hr.designation_col'], ['rep.hr.joined']], joined.map((x) => [who(x), s(named(db, 'Designations', x.designation_id) || x.position), d(joinedOn(x))])),
      section('rep.hr.leavers'),
      table([['users.name'], ['rep.hr.designation_col'], ['rep.hr.left'], ['rep.hr.why']], left.map((x) => [who(x), s(named(db, 'Designations', x.designation_id) || x.position), d(x.left_on), LEFT[kinds.get(x.id)] ? t(LEFT[kinds.get(x.id)]) : s('–')])),
    ],
  };
}

export const HR_BUILD = {
  hr_attendance: attendanceDay,
  hr_hours: hoursReport,
  hr_leave: leaveReport,
  hr_weekly: weeklyReport,
  hr_schedule: scheduleReport,
  hr_tasks: tasksReport,
  hr_performance: performanceReport,
  hr_staff: staffList,
  hr_employment: employmentReport,
};

// The choices for narrowing: departments, designations and people.
export function hrChoices(db) {
  const list = (tbl) => db.all(tbl).filter((x) => x.status !== 'inactive').map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name));
  const staff = db.all('Staff').filter((x) => x.status === 'active' || x.status === 'left').map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name));
  return { departments: list('Departments'), designations: list('Designations'), staff };
}
