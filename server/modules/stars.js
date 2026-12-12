// Biblion Stars: managers and staff ranked together each calendar month
// (shared/hr/stars.js for the points). The current month is worked out on
// the Stars page, and every hour for Home; a month is kept as it stood once
// it ends, and a shareholder then decides what its winner gets:
// recognition, a bonus on their payslip (a salary adjustment, through the
// usual approvals) or a gift noted by hand.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { rankStars, starPoints } from '../../shared/hr/stars.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { periodKey } from '../../shared/hr/pay.js';
import { roleById } from '../../shared/schema/permissions.js';
import { setting, monthStarts } from '../kernel/settings.js';
import { attendanceMonth } from './attendance.js';
import { record } from './money.js';
import { staffOfUser } from './staff.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
const prevMonth = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
};

const weights = (db) => ({
  task: setting(db, 'stars.task'), on_time: setting(db, 'stars.on_time'), day_on_time: setting(db, 'stars.day_on_time'),
  day_late: setting(db, 'stars.day_late'), absent: setting(db, 'stars.absent'), review: setting(db, 'stars.review'),
});

// Who takes part: active staff records (shareholders have none); a
// manager's sign-in marks them as one.
function people(db) {
  const users = new Map(db.all('Users').map((u) => [u.id, u]));
  return db.all('Staff').filter((s) => s.status === 'active').map((s) => {
    const user = users.get(s.user_id);
    return { staff: s, level: user ? roleById(user.role_id).level : 1 };
  });
}

// The month's board, best first: points, their parts, badges, tier.
function monthBoard(db, month) {
  const w = weights(db);
  // A task done in a month is live, or in the archive of that year or the
  // one before (a year is archived after it ends): older years aren't read.
  const tasks = db.since('Tasks', `${Number(month.slice(0, 4)) - 1}-01-01`).filter((x) => x.status === 'done' && (x.done_at ? dhakaDate(Date.parse(x.done_at)) : '').slice(0, 7) === month);
  const reviews = db.all('Reviews').filter((r) => (r.status === 'shared' || r.status === 'acknowledged') && r.to.slice(0, 7) === month);
  return rankStars(people(db).map(({ staff, level }) => {
    const mine = tasks.filter((x) => x.staff_id === staff.id).map((x) => ({ done_on: dhakaDate(Date.parse(x.done_at)), due_date: x.due_date }));
    const days = attendanceMonth(db, staff, { month }).days.map((d) => ({ state: d.state, late_min: d.late_min }));
    const scores = reviews.filter((r) => r.staff_id === staff.id).map((r) => {
      const scored = r.criteria.filter((c) => c.score);
      return scored.length ? scored.reduce((s, c) => s + c.score, 0) / scored.length : 0;
    }).filter(Boolean);
    return { staff_id: staff.id, name: staff.name, position: staff.position || '', manager: level === 2, ...starPoints({ tasks: mine, days, reviews: scores }, w) };
  }));
}

// Keeps the current month's board (hourly, for Home) and the month just
// ended as it stood (once).
export function starsJob(db) {
  const month = today(db).slice(0, 7);
  const keep = (m, final) => {
    const row = db.all('Stars_Months').find((x) => x.month === m);
    const board = monthBoard(db, m);
    const values = { board, final, winner_id: final && board[0] && board[0].total ? board[0].staff_id : '', updated_at_hour: db.nowIso.slice(0, 13) };
    if (!row) db.insert('Stars_Months', { month: m, decision: '', amount: 0, note: '', decided_by: '', decided_at: '', entry_id: '', ...values });
    else if (!row.final) db.update('Stars_Months', row, values);
  };
  const ended = prevMonth(month);
  if (!db.all('Stars_Months').some((x) => x.month === ended && x.final)) keep(ended, true);
  const live = db.all('Stars_Months').find((x) => x.month === month);
  if (!live || live.updated_at_hour !== db.nowIso.slice(0, 13)) keep(month, false);
  return 1;
}

// For Home: this month's top three and the person's own place.
export function starsHome(ctx) {
  const { db } = ctx;
  const row = db.all('Stars_Months').find((x) => x.month === today(db).slice(0, 7));
  if (!row) return null;
  const me = staffOfUser(db, ctx.user.id);
  const mine = me ? row.board.find((r) => r.staff_id === me.id) : null;
  const short = (r) => ({ name: r.name, total: r.total, tier: r.tier, rank: r.rank });
  return { month: row.month, top: row.board.filter((r) => r.total > 0).slice(0, 3).map(short), me: mine ? short(mine) : null };
}

// The Stars page: a month's board (the current one live), the months kept
// with their winners, and whether the person may decide a winner's reward.
function board(ctx, { month }) {
  const { db } = ctx;
  const current = today(db).slice(0, 7);
  const m = month || current;
  const kept = db.all('Stars_Months').find((x) => x.month === m && x.final);
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const months = db.all('Stars_Months').filter((x) => x.final).sort((a, b) => (a.month < b.month ? 1 : -1)).map((x) => ({
    month: x.month, winner: (x.board.find((r) => r.staff_id === x.winner_id) || { name: '' }).name, decision: x.decision,
    amount: x.amount, note: x.note, decided_by: users.get(x.decided_by) || '',
  }));
  return {
    month: m, live: !kept, board: kept ? kept.board : monthBoard(db, m), months,
    can_decide: ctx.can('acc.approve') && Boolean(kept && kept.winner_id && !kept.decision),
    weights: weights(db),
  };
}

// A shareholder decides what a month's winner gets.
function decide(ctx, input) {
  const { db } = ctx;
  const row = db.all('Stars_Months').find((x) => x.month === input.month && x.final);
  if (!row || !row.winner_id) throw new AppError('NOT_FOUND');
  if (row.decision) throw new AppError('CONFLICT', { by: '' });
  if (input.decision === 'bonus' && !(input.amount > 0)) throw fieldError({ amount: { code: 'val.required', params: {} } });
  if (input.decision === 'gift' && !input.note) throw fieldError({ note: { code: 'val.required', params: {} } });
  let entry = '';
  if (input.decision === 'bonus') {
    const winner = row.board.find((r) => r.staff_id === row.winner_id);
    entry = record(ctx, {
      kind: 'salary_adjustment', date: today(db), amount: input.amount, account_id: '', to_account_id: '', category_id: '', party_id: row.winner_id,
      direction: 'in', note: `Biblion Star ${row.month}: ${winner.name}`, ref: '', covers_up_to: '', period: periodKey(today(db), monthStarts(db)),
    }, {}, { checkDuplicates: false }).record_id;
  }
  db.update('Stars_Months', row, {
    decision: input.decision, amount: input.decision === 'bonus' ? input.amount : 0, note: input.note || '', decided_by: ctx.user.id, decided_at: db.nowIso, entry_id: entry,
  });
  return saved(row.id, { entry_id: entry });
}

export const STARS_HANDLERS = {
  'stars.board': board,
  'stars.decide': decide,
};
