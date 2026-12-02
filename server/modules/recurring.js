// Recurring expenses (Setup: money): on each one's day of the month (the
// month's last day when it is shorter) the hourly job reminds everyone who
// may enter expenses, with the money screen filled in. A person saves it;
// once an expense of that category and amount is entered in the month, the
// reminder closes for all.

import { dhakaDate } from '../../shared/hr/attendance.js';
import { notify } from '../kernel/notify.js';
import { ctxFor } from './approvals.js';

// Apps Script has no URLSearchParams.
const query = (fields) => Object.entries(fields).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const lastDay = (date) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();

export function remindRecurring(db) {
  const today = dhakaDate(db.now.getTime());
  const month = today.slice(0, 7);
  const items = db.all('Recurring_Expenses').filter((r) => r.status === 'active');
  if (!items.length) return 0;
  const entered = (r) => db.all('Transactions').some((e) => e.status === 'active' && e.kind === 'expense' && e.category_id === r.category_id && e.amount === r.amount && e.date.startsWith(month));
  let changed = 0;
  // Close the month's reminders already entered.
  for (const n of db.all('Notifications').filter((x) => !x.done && x.key.startsWith('recurring:') && x.key.endsWith(`:${month}`))) {
    const r = db.get('Recurring_Expenses', n.key.split(':')[1]);
    if (!r || entered(r)) {
      db.update('Notifications', n, { done: { t: 'ntf.done', p: {} }, read_at: n.read_at || db.nowIso });
      changed++;
    }
  }
  const day = Number(today.slice(8, 10));
  const due = items.filter((r) => Math.min(r.day, lastDay(today)) <= day && !entered(r));
  if (!due.length) return changed;
  const people = db.all('Users').filter((u) => u.status === 'active' && ctxFor(db, u).can('acc.expense'));
  for (const r of due) {
    const link = `/money/new?${query({ kind: 'expense', category_id: r.category_id, account_id: r.account_id, amount: r.amount, note: r.name })}`;
    for (const u of people) {
      notify(db, u.id, { area: 'accounts', key: `recurring:${r.id}:${month}`, series: `recurring:${r.id}:`, text: { t: 'ntf.recurring_due', p: { name: r.name, amount: { m: r.amount } } }, link });
      changed++;
    }
  }
  return changed;
}
