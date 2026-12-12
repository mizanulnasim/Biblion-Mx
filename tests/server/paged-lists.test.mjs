// Lists paged with a search over every entry (rulebook 20.4): leave
// applications, attendance corrections and earlier tasks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const P = { offset: 0, limit: 25 };

function team() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', joined_on: plus(today(), -400), days_off: [], ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff'), work_start: '10:00', work_end: '18:00' });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager') });
  return s;
}

test('every leave application, paged, searched and filtered by state', () => {
  const s = team();
  s.call(s.staff, 'leave.apply', { kind: 'unpaid', from: plus(today(), 10), to: plus(today(), 10), reason: 'Cousin\'s wedding' });
  s.call(s.staff, 'leave.apply', { kind: 'unpaid', from: plus(today(), 20), to: plus(today(), 20), reason: 'Exam' });
  assert.equal(s.call(s.staff, 'leave.list', P).error.code, 'FORBIDDEN');
  const all = s.call(s.manager, 'leave.list', P).data;
  assert.equal(all.total, 2);
  // Newest first by date.
  assert.equal(all.items[0].reason, 'Exam');
  // The kinds of leave come with the rows, so the list names each row's kind.
  assert.equal(all.types.find((k) => k.id === all.items[0].kind).built_in, true);
  assert.deepEqual(s.call(s.manager, 'leave.list', { ...P, q: 'wedding' }).data.items.map((l) => l.staff_name), ['Sumi']);
  assert.equal(s.call(s.manager, 'leave.list', { ...P, status: 'approved' }).data.total, 0);
});

test('every attendance correction, paged and searched', () => {
  const s = team();
  s.call(s.staff, 'attendance.fix', { date: plus(today(), -1), type: 'in', time: '10:00', reason: 'Phone was off' });
  assert.equal(s.call(s.staff, 'attendance.fixes', P).error.code, 'FORBIDDEN');
  const all = s.call(s.manager, 'attendance.fixes', P).data;
  assert.deepEqual([all.total, all.items[0].staff_name, all.items[0].status], [1, 'Sumi', 'waiting']);
  assert.equal(s.call(s.manager, 'attendance.fixes', { ...P, q: 'battery' }).data.total, 0);
});

test('earlier tasks: done, given by me, and teams\'', () => {
  const s = team();
  const id = s.call(s.manager, 'tasks.create', { title: 'Shelve new arrivals', staff_id: s.ids.sumi, due_date: today() }).data.record_id;
  s.call(s.staff, 'tasks.complete', { id });
  const given = s.call(s.manager, 'tasks.history', { ...P, which: 'given' }).data;
  assert.deepEqual(given.items.map((x) => x.title), ['Shelve new arrivals']);
  const done = s.call(s.staff, 'tasks.history', { ...P, which: 'done', q: 'shelve' }).data;
  assert.equal(done.total, 1);
  // Someone else's finished tasks only for those who see everyone's.
  assert.equal(s.call(s.owner, 'tasks.history', { ...P, which: 'given' }).data.total, 0);
  assert.equal(s.call(s.staff, 'tasks.history', { ...P, which: 'team' }).data.total, 0);
});

test('every stock change, sales included, paged, searched and by kind', () => {
  const s = shop();
  const pub = s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Dolna Prokash', commission: 25, sell_discount: 0, pays_on: 'delivery', status: 'active' }).data.record_id;
  const book = s.call(s.owner, 'books.save', { title: 'Nodir Gaan', publisher_id: pub, printed_price: 400, status: 'active' }).data.record_id;
  assert.equal(s.call(s.owner, 'books.adjust', { book_id: book, date: today(), kind: 'found', qty: 3, reason: 'Behind the shelf' }).data.status, 'saved');
  const all = s.call(s.staff, 'books.moves.all', P).data;
  assert.deepEqual(all.items.map((m) => [m.title, m.kind, m.qty]), [['Nodir Gaan', 'found', 3]]);
  assert.equal(s.call(s.staff, 'books.moves.all', { ...P, q: 'shelf' }).data.total, 1);
  assert.equal(s.call(s.staff, 'books.moves.all', { ...P, kind: 'sale' }).data.total, 0);
});

test('vendors and publishers by kind, A–Z, paged and searched; announcements paged', () => {
  const s = shop();
  for (const name of ['Dolna Prokash', 'Abirpur Press']) s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name, commission: 25, sell_discount: 0, pays_on: 'delivery', status: 'active' });
  const pubs = s.call(s.owner, 'suppliers.list', { ...P, kind: 'publisher' }).data;
  assert.deepEqual(pubs.items.map((x) => x.name), ['Abirpur Press', 'Dolna Prokash']);
  assert.equal(s.call(s.owner, 'suppliers.list', { ...P, kind: 'publisher', q: 'dolna' }).data.total, 1);
  assert.ok(s.call(s.owner, 'suppliers.list', { ...P, kind: 'vendor' }).data.items.every((x) => x.kind === 'vendor'));
  s.call(s.manager, 'docs.save', { kind: 'announcement', title: 'New café menu', body: 'From Saturday', audience: 'everyone', staff_ids: [], needs_ack: false, status: 'active' });
  const docs = s.call(s.manager, 'docs.manage', { ...P, kind: 'announcement', q: 'saturday' }).data;
  assert.deepEqual([docs.total, docs.items[0].title], [1, 'New café menu']);
});

test('an entry removed from the phone before sending is kept in the activity log with why', () => {
  const s = shop();
  assert.equal(s.call(s.staff, 'saved.removed', { reason: 'Typed twice by mistake', label: 'Order · Made Up', action: 'books.order.save', op_id: 'abc-123-456' }).data.status, 'saved');
  const log = s.call(s.owner, 'audit.list', { ...P, q: 'twice' }).data.items;
  assert.deepEqual(log.map((a) => [a.action, a.record_id, a.after.label]), [['saved.removed', 'abc-123-456', 'Order · Made Up']]);
});
