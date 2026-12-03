// People overview (rulebook 16.10): headcount by department, who is in
// today, probation dates, leave now and soon, birthdays (day and month
// only) and alerts (drafts with details missing, papers expiring, open
// onboarding, serious incidents still open, people serving notice).

import { dhakaDate } from '../../shared/hr/attendance.js';
import { setting } from '../kernel/settings.js';
import { board } from './attendance.js';
import { probationEnd } from './staff.js';

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const AHEAD = 30;

// Days from today to the next time this month-day comes round (0: today).
function daysTo(today, monthDay) {
  const year = Number(today.slice(0, 4));
  for (const y of [year, year + 1]) {
    const date = `${y}-${monthDay}`;
    if (!Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && date >= today) return { date, days: Math.round((Date.parse(date) - Date.parse(today)) / 86400000) };
  }
  return null;
}

function overview(ctx) {
  const { db } = ctx;
  const today = dhakaDate(db.now.getTime());
  const soon = addDays(today, AHEAD);
  const active = db.all('Staff').filter((s) => s.status === 'active');
  const names = new Map(db.all('Staff').map((s) => [s.id, s.name]));
  const departments = new Map(db.all('Departments').map((d) => [d.id, d.name]));
  const byDept = {};
  for (const s of active) {
    const key = departments.get(s.department_id) || '';
    byDept[key] = (byDept[key] || 0) + 1;
  }
  const todayBoard = ctx.can('attendance.view') ? board(ctx, {}).rows : null;
  const counts = {};
  for (const r of todayBoard || []) counts[r.state] = (counts[r.state] || 0) + 1;
  const leaveTypes = new Map(db.all('Leave_Types').map((t) => [t.id, t.name]));
  const notice = db.all('Separations').filter((x) => (x.status === 'accepted' || x.status === 'settled') && x.last_day >= today);
  const warnDays = setting(db, 'docs.expiry_warn_days');
  const staffIds = new Set(db.all('Staff').filter((s) => s.status !== 'left').map((s) => s.id));
  return {
    date: today,
    headcount: {
      active: active.length, draft: db.all('Staff').filter((s) => s.status === 'draft').length, notice: notice.length,
      by_department: Object.entries(byDept).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    },
    today: todayBoard ? counts : null,
    probations: active.map((s) => ({ id: s.id, name: s.name, end: probationEnd(db, s) })).filter((p) => p.end && p.end <= soon).sort((a, b) => (a.end < b.end ? -1 : 1)),
    leave: db.all('Leaves').filter((l) => l.status === 'approved' && l.to >= today && l.from <= soon && names.has(l.staff_id))
      .sort((a, b) => (a.from < b.from ? -1 : 1))
      .map((l) => ({ id: l.id, name: names.get(l.staff_id), from: l.from, to: l.to, kind: l.kind, kind_name: leaveTypes.get(l.kind) || '', now: l.from <= today })),
    birthdays: active.filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.birth_date || '')).map((s) => ({ id: s.id, name: s.name, next: daysTo(today, s.birth_date.slice(5)) }))
      .filter((b) => b.next && b.next.days <= AHEAD).sort((a, b) => a.next.days - b.next.days)
      .map((b) => ({ id: b.id, name: b.name, date: b.next.date, days: b.next.days })),
    alerts: {
      drafts: db.all('Staff').filter((s) => s.status === 'draft').map((s) => ({ id: s.id, name: s.name })),
      expiring: db.all('Files').filter((f) => f.status === 'active' && f.expires_on && f.expires_on <= addDays(today, warnDays) && (f.record_ids || []).some((id) => staffIds.has(id)))
        .map((f) => ({ name: names.get(f.record_ids.find((id) => staffIds.has(id))), title: f.title || f.name, expires_on: f.expires_on, staff_id: f.record_ids.find((id) => staffIds.has(id)) })),
      onboarding: db.all('Onboarding').filter((o) => o.status === 'open').length,
      incidents: db.all('Incidents').filter((r) => r.status === 'open' && r.severity === 'high').length,
      notice: notice.map((x) => ({ id: x.staff_id, name: names.get(x.staff_id), last_day: x.last_day })),
    },
  };
}

export const PEOPLE_HANDLERS = { 'people.overview': overview };
