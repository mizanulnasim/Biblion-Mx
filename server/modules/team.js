// Today's team: everyone on the staff list today by where they are
// (working, on a break, not in yet, absent, gone home, on leave or off,
// with minutes late), the day's closing checklist, today's tasks, and the
// tasks waiting for this person to check.

import { forViewer } from '../kernel/overtime.js';
import { board } from './attendance.js';
import { tasksDue, tasksToCheck } from './tasks.js';
import { isDayClosed } from './closing.js';
import { checklist } from '../kernel/steps.js';

function today(ctx) {
  const { db } = ctx;
  const { date, rows } = board(ctx, {});
  const steps = ctx.can('closing.day') ? checklist(db, 'day', date) : null;
  const names = new Map([...db.all('Users').map((u) => [u.id, u.display_name]), ...db.all('Staff').map((s) => [s.id, s.name])]);
  return {
    date,
    people: rows.map((r) => ({
      id: r.staff.id, name: r.staff.name, name_bn: r.staff.name_bn, state: r.state, plan: r.plan.kind,
      late_min: r.late_min, first_in: r.first_in, last_out: r.last_out, start: r.plan.start, end: r.plan.end,
    })),
    closing: steps ? { done: steps.filter((s) => s.state === 'done').length, total: steps.length, closed: isDayClosed(db, date) } : null,
    tasks: tasksDue(db, date),
    to_check: tasksToCheck(ctx).map((t) => ({ id: t.id, title: t.title, name: names.get(t.staff_id) || '' })),
  };
}

export const TEAM_HANDLERS = { 'team.today': (ctx) => forViewer(ctx, today(ctx)) };
