// Lists with types and "Sort by" (owner's choice, 8 Dec 2026): the server
// filters by type and orders, only among what the person may see, and
// refuses a type or an order that is not one of the list's.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const P = { offset: 0, limit: 25 };
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
// The server's clock moved on a second, so that no two rows are made at once.
const later = (s) => { s.state.now = (s.state.now || Date.now()) + 1000; };

function withMoney() {
  const s = shop();
  const save = (token, fields) => {
    later(s);
    return s.call(token, 'money.save', { date: today(), account_id: s.ids.cash, ...fields }).data.record_id;
  };
  s.ids.big = save(s.owner, { kind: 'expense', amount: 900, category_id: s.ids.milk, note: 'Big' });
  s.ids.small = save(s.manager, { kind: 'expense', amount: 40, category_id: s.ids.milk, note: 'Small' });
  s.ids.income = save(s.manager, { kind: 'income', amount: 300, note: 'Middle' });
  s.ids.share = save(s.owner, { kind: 'owner_withdrawal', amount: 500, party_id: s.ids.karim });
  return s;
}

test('money: by type, with a count of each type present; the order asked for', () => {
  const s = withMoney();
  const all = s.call(s.owner, 'money.list', P).data;
  assert.deepEqual(all.types, [{ id: 'money', count: 3 }, { id: 'shareholders', count: 1 }]);
  assert.equal(all.all, 4);
  const one = s.call(s.owner, 'money.list', { ...P, type: 'shareholders' }).data;
  assert.deepEqual(one.items.map((e) => e.id), [s.ids.share]);
  // The counts are of every type, whichever is shown.
  assert.deepEqual([one.total, one.all, one.types.length], [1, 4, 2]);
  assert.deepEqual(s.call(s.owner, 'money.list', { ...P, sort: 'largest' }).data.items.map((e) => e.amount), [900, 500, 300, 40]);
  assert.deepEqual(s.call(s.owner, 'money.list', { ...P, sort: 'smallest', type: 'money' }).data.items.map((e) => e.amount), [40, 300, 900]);
  assert.deepEqual(s.call(s.owner, 'money.list', { ...P, sort: 'waiting' }).data.items.map((e) => e.id), [s.ids.big, s.ids.small, s.ids.income, s.ids.share]);
  assert.equal(s.call(s.owner, 'money.list', { ...P, sort: 'person' }).data.items[0].entered_by_name, s.call(s.owner, 'money.get', { id: s.ids.small }).data.entry.entered_by_name);
  // Newest first by name is the list's own order.
  assert.deepEqual(s.call(s.owner, 'money.list', { ...P, sort: 'newest' }).data.items.map((e) => e.id), all.items.map((e) => e.id));
  // Counts follow the search.
  assert.deepEqual(s.call(s.owner, 'money.list', { ...P, q: 'Big' }).data.types, [{ id: 'money', count: 1 }]);
});

test('money: a type or an order that is not the list\'s is refused; sorting shows nobody more than they may see', () => {
  const s = withMoney();
  assert.equal(s.call(s.owner, 'money.list', { ...P, type: 'everything' }).error.code, 'VALIDATION');
  assert.equal(s.call(s.owner, 'money.list', { ...P, sort: 'amount; drop' }).error.code, 'VALIDATION');
  assert.equal(s.call(s.owner, 'money.list', { ...P, sort: 'due' }).error.code, 'VALIDATION');
  // A manager sees only their own entries, in any order and under any type.
  const mine = s.call(s.manager, 'money.list', { ...P, sort: 'largest' }).data;
  assert.deepEqual(mine.items.map((e) => e.amount), [300, 40]);
  assert.deepEqual(mine.types, [{ id: 'money', count: 2 }]);
  assert.equal(s.call(s.manager, 'money.list', { ...P, type: 'shareholders' }).data.total, 0);
  assert.equal(s.call(s.staff, 'money.list', { ...P, sort: 'largest' }).error.code, 'FORBIDDEN');
});

test('customers: members, loyalty and the others, counted; A to Z, or the newest first', () => {
  const s = shop();
  const add = (name, mobile) => {
    later(s);
    return s.call(s.manager, 'customers.save', { name, mobile }).data.record_id;
  };
  const zara = add('Zara', '01811000001');
  const arif = add('arif', '01811000002');
  add('Mita', '01811000003');
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: zara, number: 5 });
  s.call(s.manager, 'loyalty.free', { customer_id: zara });
  s.call(s.manager, 'loyalty.free', { customer_id: arif });
  const all = s.call(s.manager, 'customers.list', P).data;
  assert.deepEqual(all.items.map((c) => c.name), ['arif', 'Mita', 'Zara']);
  // A member with a free drink shows under both.
  assert.deepEqual(all.types, [{ id: 'members', count: 1 }, { id: 'loyalty', count: 2 }, { id: 'others', count: 1 }]);
  assert.equal(all.all, 3);
  assert.deepEqual(s.call(s.manager, 'customers.list', { ...P, type: 'loyalty' }).data.items.map((c) => c.name), ['arif', 'Zara']);
  assert.deepEqual(s.call(s.manager, 'customers.list', { ...P, type: 'others' }).data.items.map((c) => c.name), ['Mita']);
  assert.deepEqual(s.call(s.manager, 'customers.list', { ...P, sort: 'newest' }).data.items.map((c) => c.name), ['Mita', 'arif', 'Zara']);
  assert.deepEqual(s.call(s.manager, 'customers.list', { ...P, sort: 'type' }).data.items.map((c) => c.name), ['Zara', 'arif', 'Mita']);
  assert.equal(s.call(s.manager, 'customers.list', { ...P, type: 'all' }).error.code, 'VALIDATION');
  assert.equal(s.call(s.manager, 'customers.list', { ...P, sort: 'largest' }).error.code, 'VALIDATION');
  assert.equal(s.call(s.staff, 'customers.list', { ...P, sort: 'newest' }).error.code, 'FORBIDDEN');
});

test('notifications: a count of each part, one part alone, unread or urgent first; only one\'s own', () => {
  const s = shop();
  // A manager's request makes a notification for the owner; a task one for the manager.
  const approvals = Object.fromEntries(s.call(s.owner, 'settings.view').data.areas.approvals.map((i) => [i.key, i.value]));
  s.call(s.owner, 'settings.approvals.save', { ...approvals, 'approve.rule.expense': 'shareholder' });
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 50, account_id: s.ids.cash, category_id: s.ids.milk });
  const list = (input = {}) => s.call(s.owner, 'notify.list', input).data;
  const all = list();
  assert.ok(all.types.some((x) => x.id === 'accounts' && x.count >= 1));
  assert.equal(all.all, all.types.reduce((n, x) => n + x.count, 0));
  const accounts = list({ area: 'accounts' });
  assert.ok(accounts.items.length && accounts.items.every((n) => n.area === 'accounts'));
  // The counts are of every part, whichever is shown.
  assert.deepEqual(accounts.types, all.types);
  s.call(s.owner, 'notify.read', { id: all.items[0].id });
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 60, account_id: s.ids.cash, category_id: s.ids.milk });
  const unread = list({ sort: 'unread' }).items;
  assert.equal(unread[unread.length - 1].read, true);
  assert.equal(unread[0].read, false);
  assert.equal(list({ sort: 'urgent' }).items[0].priority, 'high');
  assert.equal(s.call(s.owner, 'notify.list', { sort: 'largest' }).error.code, 'VALIDATION');
  assert.equal(s.call(s.owner, 'notify.list', { area: 'everything' }).error.code, 'VALIDATION');
  // The staff member's list holds none of the owner's.
  assert.equal(s.call(s.staff, 'notify.list', { sort: 'urgent' }).data.items.length, 0);
});

test('what waits on the Dashboard carries its type, who asked and when; an amount only where its words say one', () => {
  const s = shop();
  const approvals = Object.fromEntries(s.call(s.owner, 'settings.view').data.areas.approvals.map((i) => [i.key, i.value]));
  s.call(s.owner, 'settings.approvals.save', { ...approvals, 'approve.rule.expense': 'shareholder' });
  s.call(s.manager, 'money.save', { kind: 'expense', date: today(), amount: 75, account_id: s.ids.cash, category_id: s.ids.milk });
  const waiting = s.call(s.owner, 'dashboard.get').data.waiting;
  const entry = waiting.find((w) => w.text.t === 'ntf.money_waiting');
  assert.deepEqual([entry.type, entry.amount, entry.urgent, entry.person], ['money', 75, 0, entry.text.p.name]);
  assert.ok(entry.at);
  assert.equal('key' in entry, false);
  for (const w of waiting) assert.equal('amount' in w, Object.values(w.text.p).some((v) => v && typeof v === 'object' && 'm' in v));
  // The Dashboard is for those who see all the money.
  assert.equal(s.call(s.manager, 'dashboard.get').error.code, 'FORBIDDEN');
});

test('earlier tasks: by type and in the order asked for', () => {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const staff = s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', joined_on: '2025-01-01', days_off: [], name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id }).data.record_id;
  s.call(s.manager, 'tasks.create', { title: 'Wipe the tables', staff_id: staff, due_date: today() });
  s.call(s.manager, 'tasks.create', { title: 'Count the café stock', staff_id: staff, due_date: today(), link: 'page:cafe_count' });
  const given = s.call(s.manager, 'tasks.history', { ...P, which: 'given' }).data;
  assert.deepEqual(given.types, [{ id: 'tasks', count: 1 }, { id: 'stock', count: 1 }]);
  assert.deepEqual(s.call(s.manager, 'tasks.history', { ...P, which: 'given', type: 'stock' }).data.items.map((x) => x.title), ['Count the café stock']);
  assert.deepEqual(s.call(s.manager, 'tasks.history', { ...P, which: 'given', sort: 'name' }).data.items.map((x) => x.title), ['Count the café stock', 'Wipe the tables']);
  assert.equal(s.call(s.manager, 'tasks.history', { ...P, which: 'given', sort: 'largest' }).error.code, 'VALIDATION');
  assert.equal(s.call(s.manager, 'tasks.history', { ...P, which: 'given', type: 'members' }).error.code, 'VALIDATION');
});
