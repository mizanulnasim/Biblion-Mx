// Notifications: for the person an event is about (never their own doing),
// on Home until read or dismissed; approvals worked out by the ladder and
// closed once decided; history, the bell and the hourly email.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, unreadOf } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const messages = (s, who) => unreadOf(s, who).filter((n) => n.text.t.startsWith('msg.'));
const approvals = (s, who) => s.call(who, 'notify.list', {}).data.items.filter((n) => n.text.t.startsWith('ntf.'));

function team() {
  const s = shop();
  // Midday: the nightly check (01:00–06:00) adds its own notification.
  s.state.now = Date.parse(`${today()}T12:00:00+06:00`);
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [], joined_on: plus(today(), -400), ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff'), salary: 12000 });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager') });
  return s;
}

test('a leave decision and a salary paid stay on Home until dismissed', () => {
  const s = team();
  const from = plus(today(), 20);
  const id = s.call(s.staff, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Exam' }).data.record_id;
  s.call(s.manager, 'leave.decide', { id, decision: 'reject', note: 'Stock-take that day' });
  const month = s.call(s.owner, 'payroll.month', {}).data.month;
  s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 });
  s.call(s.owner, 'money.save', { kind: 'salary_paid', date: today(), amount: 5000, account_id: s.ids.cash, party_id: s.ids.sumi, period: month });
  const mine = messages(s, s.staff);
  assert.deepEqual(mine.map((m) => m.text.t).sort(), ['msg.leave_declined', 'msg.payslip_issued', 'msg.salary_paid']);
  const declined = mine.find((m) => m.text.t === 'msg.leave_declined');
  assert.deepEqual(declined.text.p, { from: { d: from }, to: { d: from }, note: 'Stock-take that day' });
  // Only the person it is for may dismiss it.
  assert.equal(s.call(s.manager, 'notify.dismiss', { id: declined.id }).data.error.code, 'NOT_FOUND');
  s.call(s.staff, 'notify.dismiss', { id: declined.id });
  assert.deepEqual(messages(s, s.staff).map((m) => m.text.t).sort(), ['msg.payslip_issued', 'msg.salary_paid']);
});

test('an entry cancelled by someone else tells who entered it; cancelling your own tells nobody', () => {
  const s = team();
  const a = s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 500, account_id: s.ids.cash, category_id: s.ids.milk }).data.record_id;
  const b = s.call(s.owner, 'money.save', { kind: 'expense', date: today(), amount: 300, account_id: s.ids.cash, category_id: s.ids.milk }).data.record_id;
  s.call(s.owner, 'money.cancel', { id: a, reason: 'Wrong category' });
  s.call(s.owner, 'money.cancel', { id: b, reason: 'Typed twice' });
  assert.deepEqual(messages(s, s.manager).map((m) => m.text.p.reason), ['Wrong category']);
  assert.deepEqual(messages(s, s.owner), []);
});

test('a task given for a day off moves earlier, and the doer is told', () => {
  const s = team();
  const off = plus(today(), 3);
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: off, value: 'off' });
  s.call(s.manager, 'tasks.create', { title: 'Dust the shelves', staff_id: s.ids.sumi, due_date: off });
  const [m] = messages(s, s.staff);
  assert.equal(m.text.t, 'msg.task_moved');
  assert.deepEqual([m.text.p.from, m.text.p.to], [{ d: off }, { d: plus(off, -1) }]);
  // The manager gave it, so isn't told about their own doing.
  assert.deepEqual(messages(s, s.manager), []);
});

test('what waits for someone notifies only those the ladder allows, and closes once decided', () => {
  const s = team();
  const from = plus(today(), 20);
  // The staff member's leave goes to a manager or a shareholder.
  const id = s.call(s.staff, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Exam' }).data.record_id;
  assert.deepEqual(approvals(s, s.manager).map((n) => [n.text.t, n.text.p.name, n.done]), [['ntf.leave_waiting', 'Sumi', null]]);
  assert.equal(approvals(s, s.owner).length, 1);
  assert.equal(approvals(s, s.staff).length, 0);
  assert.equal(s.call(s.owner, 'notify.count').data.unread, 1);
  // Looking twice makes no second one.
  assert.equal(approvals(s, s.owner).length, 1);
  // The manager decides: it leaves the owner's list too, saying who.
  s.call(s.manager, 'leave.decide', { id, decision: 'accept' });
  const [closed] = approvals(s, s.owner);
  assert.deepEqual([closed.done, closed.read], [{ t: 'ntf.done_by', p: { name: 'Manager' } }, true]);
  assert.equal(s.call(s.owner, 'notify.count').data.unread, 0);
  // A manager's own leave goes to a shareholder only.
  s.call(s.manager, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Wedding' });
  assert.equal(approvals(s, s.manager).filter((n) => !n.done).length, 0);
  assert.equal(approvals(s, s.owner).filter((n) => !n.done).length, 1);
});

test('history filters by part and word; mark all read; email once an hour while unread', () => {
  const s = team();
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk });
  const from = plus(today(), 20);
  s.call(s.staff, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Exam' });
  const list = (payload) => s.call(s.owner, 'notify.list', payload).data.items.map((n) => n.text.t);
  assert.deepEqual(list({ area: 'accounts' }), ['ntf.money_waiting']);
  assert.deepEqual(list({ q: 'sumi leave' }), ['ntf.leave_waiting']);
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  s.server.job();
  const mails = s.state.mails.filter((m) => /notification/.test(m.subject));
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject, /2 new notifications/);
  assert.match(mails[0].body, /Manager's Expense of Tk 5,000 waits for you/);
  s.server.job();
  assert.equal(s.state.mails.filter((m) => /notification/.test(m.subject)).length, 1);
  s.call(s.owner, 'notify.read', {});
  assert.deepEqual(list({ unread: true }), []);
});

test('a final entry flagged for a shareholder waits for a look; whoever flagged it is told', () => {
  const s = team();
  const id = s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 300, account_id: s.ids.cash, category_id: s.ids.milk }).data.record_id;
  assert.equal(s.call(s.manager, 'money.get', { id }).data.can.flag, true);
  s.call(s.manager, 'money.flag', { id, reason: 'Milk price jumped' });
  assert.ok(s.call(s.owner, 'home.view').data.waiting.entries.some((e) => e.id === id && e.flag_reason === 'Milk price jumped'));
  assert.ok(approvals(s, s.owner).some((n) => n.text.t === 'ntf.money_flagged' && !n.done));
  s.call(s.owner, 'money.flag.look', { id });
  assert.ok(messages(s, s.manager).some((m) => m.text.t === 'msg.flag_looked'));
  // A second look says who looked and when.
  const again = s.call(s.owner, 'money.flag.look', { id }).data.error;
  assert.deepEqual([again.code, again.params.name], ['ALREADY_DECIDED', 'Owner']);
});

test('an entry waiting longer than the set days is reminded to shareholders once a day', () => {
  const s = team();
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk });
  s.server.job();
  const count = () => s.call(s.owner, 'notify.list', {}).data.items.filter((n) => n.text.t === 'ntf.money_still_waiting').length;
  assert.equal(count(), 0);
  // Two days later.
  for (const row of Object.values(s.state.books).find((b) => b.sheets.Transactions).sheets.Transactions.cells.slice(1)) {
    const header = Object.values(s.state.books).find((b) => b.sheets.Transactions).sheets.Transactions.cells[0];
    row[header.indexOf('created_at')] = new Date(Date.now() - 2 * 86400000).toISOString();
  }
  s.state.cache = {};
  s.server.job();
  s.server.job();
  assert.equal(count(), 1);
});

test('a reminder raised again while unread replaces the one there; once read, the next day brings one new line', () => {
  const s = team();
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk });
  const sheet = () => Object.values(s.state.books).find((b) => b.sheets.Transactions).sheets.Transactions.cells;
  const at = sheet()[0].indexOf('created_at');
  for (const row of sheet().slice(1)) row[at] = new Date(s.state.now - 2 * DAY).toISOString();
  s.state.cache = {};
  const reminders = () => s.call(s.owner, 'notify.list', {}).data.items.filter((n) => n.text.t === 'ntf.money_still_waiting');
  s.server.job();
  const [first] = reminders();
  assert.equal(first.text.p.days, 2);
  // Five more days of the hourly job, never read: still one line, with today's count and time.
  for (let day = 1; day <= 5; day++) {
    s.state.now += DAY;
    s.server.job();
  }
  const [still, ...more] = reminders();
  assert.deepEqual([more.length, still.id, still.text.p.days, still.read], [0, first.id, 7, false]);
  assert.ok(still.at > first.at);
  // Read: nothing more that day; the next day's reminder is a new line.
  s.call(s.owner, 'notify.read', { id: still.id });
  s.server.job();
  assert.equal(reminders().length, 1);
  s.state.now += DAY;
  s.server.job();
  assert.deepEqual(reminders().map((n) => [n.text.p.days, n.read]), [[8, false], [7, true]]);
  // What waits for approval is one line too, however often it is looked at.
  assert.equal(approvals(s, s.owner).filter((n) => n.text.t === 'ntf.money_waiting').length, 1);
});

test('a muted part makes no notifications, but what waits for the person still arrives', () => {
  const s = team();
  assert.equal(s.call(s.staff, 'me.notify', { email: null, enabled: false, muted: ['hr'], remind_hours: 24 }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'me.notify', { email: null, enabled: false, muted: ['hr'], remind_hours: 24 }).data.status, 'saved');
  const from = plus(today(), 20);
  const id = s.call(s.staff, 'leave.apply', { kind: 'unpaid', from, to: from, reason: 'Exam' }).data.record_id;
  assert.equal(approvals(s, s.manager).length, 1);
  s.call(s.manager, 'leave.decide', { id, decision: 'reject', note: 'Busy' });
  assert.deepEqual(messages(s, s.staff), []);
  assert.equal(s.call(s.staff, 'me.notify', { email: null, enabled: false, muted: ['nope'], remind_hours: 24 }).data.error.fields.muted.code, 'val.choice');
});

test('a task is reminded the chosen hours before it is due; a late one tells the doer and the giver', () => {
  const s = team();
  // Midday, so "an hour ago" is still today whenever the test runs.
  const noon = Date.parse(`${today()}T12:00:00+06:00`);
  s.state.now = noon;
  const local = (ms) => new Date(ms + 6 * 3600000).toISOString();
  const soon = local(noon + 3 * 3600000);
  const id = s.call(s.manager, 'tasks.create', { title: 'Dust the shelves', staff_id: s.ids.sumi, due_date: soon.slice(0, 10), due_time: soon.slice(11, 16) }).data.record_id;
  const told = (who, key) => messages(s, who).filter((m) => m.text.t === key);
  // Two hours ahead is too early to be reminded.
  s.call(s.staff, 'me.notify', { email: null, enabled: false, remind_hours: 2 });
  s.server.job();
  assert.equal(told(s.staff, 'msg.task_due').length, 0);
  s.call(s.staff, 'me.notify', { email: null, enabled: false, muted: [], remind_hours: 24 });
  s.server.job();
  s.server.job();
  assert.deepEqual(told(s.staff, 'msg.task_due').map((m) => m.text.p.title), ['Dust the shelves']);
  // The time is kept as stored; whoever shows it writes "3:00 pm".
  assert.equal(told(s.staff, 'msg.task_due')[0].text.p.time, '15:00');
  // Done: the reminder closes.
  s.call(s.staff, 'tasks.complete', { id });
  s.server.job();
  assert.equal(s.call(s.staff, 'notify.list', {}).data.items.find((n) => n.text.t === 'msg.task_due').done.t, 'ntf.done');
  // Late: the doer and the manager who gave it.
  const late = local(noon - 3600000);
  s.call(s.manager, 'tasks.create', { title: 'Wipe the counter', staff_id: s.ids.sumi, due_date: late.slice(0, 10), due_time: late.slice(11, 16) });
  s.server.job();
  assert.deepEqual(told(s.staff, 'msg.task_late').map((m) => m.text.p.title), ['Wipe the counter']);
  assert.deepEqual(told(s.manager, 'msg.task_late_given').map((m) => m.text.p.title), ['Wipe the counter']);
});

test('a task allowed without its record alerts shareholders, urgently and by email to the alert address', () => {
  const s = team();
  s.call(s.owner, 'settings.shop.save', { ...Object.fromEntries(s.call(s.owner, 'settings.view').data.areas.shop.map((i) => [i.key, i.value === '' ? null : i.value])), 'notify.owner_email': 'alerts@example.com' });
  const id = s.call(s.manager, 'tasks.create', { title: 'Count the café', staff_id: s.ids.sumi, due_date: today(), link: 'page:cafe_count' }).data.record_id;
  s.call(s.manager, 'tasks.allow', { id, reason: 'The scale was broken' });
  const [alert] = s.call(s.owner, 'notify.list', {}).data.items.filter((n) => n.text.t === 'ntf.task_override');
  assert.deepEqual([alert.priority, alert.area, alert.text.p.reason], ['urgent', 'core', 'The scale was broken']);
  const mail = s.state.mails.find((m) => m.to === 'alerts@example.com');
  assert.match(mail.body, /Manager allowed “Count the café” to be done without its record/);
});

test('Home parts hidden and the punch buttons are kept with the person', () => {
  const s = team();
  const meta = s.call(s.staff, 'me.settings', { 'home.hidden': ['start', 'waiting'], 'attendance.home_controls': false }).data.data;
  assert.deepEqual([meta.settings['home.hidden'], meta.settings['attendance.home_controls'], meta.settings.lang], [['waiting', 'start'], false, 'en']);
});

test('the day\'s email limit spent: the hourly run still finishes, and the emails wait', () => {
  const s = team();
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk });
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  s.state.quota = 0;
  const before = s.state.mails.length;
  const results = s.server.job();
  assert.equal(s.state.mails.length, before);
  assert.ok(!Object.values(results).includes('failed'));
  // The next day they go.
  s.state.quota = 100;
  s.server.job();
  assert.equal(s.state.mails.filter((m) => /notification/.test(m.subject)).length, 1);
});
