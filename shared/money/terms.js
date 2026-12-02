// When a vendor or publisher is to be paid (rulebook 9.3), from the day the
// amount owed counts from:
//   within        N days after it (a vendor's "pay within")
//   every_months  N months after it
//   every_days    N days after it
//   fixed         at the next payment window: chosen months, from one day
//                 of the month to another (Dyu: March, June, September and
//                 December, the 5th to the 10th); due by the window's end
// No schedule: no due date. A supplier set up before schedules had only
// "every N months".

const pad = (n) => String(n).padStart(2, '0');
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export const SCHEDULES = Object.freeze(['within', 'every_months', 'every_days', 'fixed']);

export function scheduleOf(s) {
  return s.schedule || (s.pay_every ? 'every_months' : '');
}

function addDays(date, n) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

// The same day N months later (a day the month doesn't have: its last day).
export function addMonths(date, months) {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth() + 1;
  return `${ty}-${pad(tm)}-${pad(Math.min(d, lastDay(ty, tm)))}`;
}

// The end of the first payment window that starts after `from`.
function nextWindow(s, from) {
  const months = (s.pay_months || []).map(Number).filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  if (!months.length) return '';
  const start = Number(s.pay_day_from) || 1;
  const end = Math.max(start, Number(s.pay_day_to) || start);
  const year = Number(from.slice(0, 4));
  for (const y of [year, year + 1]) {
    for (const m of months) {
      const opens = `${y}-${pad(m)}-${pad(Math.min(start, lastDay(y, m)))}`;
      if (opens > from) return `${y}-${pad(m)}-${pad(Math.min(end, lastDay(y, m)))}`;
    }
  }
  return '';
}

export function dueDate(s, from) {
  if (!from) return '';
  const schedule = scheduleOf(s);
  if (schedule === 'every_months' && s.pay_every) return addMonths(from, s.pay_every);
  if ((schedule === 'every_days' || schedule === 'within') && s.pay_days) return addDays(from, s.pay_days);
  if (schedule === 'fixed') return nextWindow(s, from);
  return '';
}
