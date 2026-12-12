// Attendance and rota rules from the designation and Setup: required hours
// and flexibility, shifts outside opening hours, choosing tomorrow's shift
// after punching out, and a correction pending.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings } from './shop.mjs';

const SHOP = { lat: 23.7808, lng: 90.4106 };
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function team() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const lists = s.call(s.owner, 'staff.list', {}).data.lists;
  s.ids.barista = lists.designations.find((d) => d.name === 'Barista').id;
  s.ids.late = s.call(s.manager, 'rota.shift.save', { name: 'Late', start: '15:00', end: '23:00', status: 'active' }).data.record_id;
  s.ids.prep = s.call(s.manager, 'rota.shift.save', { name: 'Opening prep', start: '08:00', end: '16:00', status: 'active' }).data.record_id;
  s.ids.sumi = s.call(s.owner, 'staff.save', {
    reason: 'Test', status: 'active', name: 'Sumi', user_id: userId('staff'), designation_id: s.ids.barista, work_start: '10:00', work_end: '18:00', days_off: [],
    joined_on: plus(today(), -30), shift_ids: [{ id: s.ids.late }],
  }).data.record_id;
  setSettings(s, 'attendance', { 'gps.lat': SHOP.lat, 'gps.lng': SHOP.lng, 'attendance.shop_open': '00:00', 'attendance.shop_close': '23:59' });
  return s;
}

const punch = (s, type) => s.call(s.staff, 'attendance.punch', { type, device_ts: new Date().toISOString(), lat: SHOP.lat, lng: SHOP.lng, accuracy: 10 }).data;

test('punching out asks for tomorrow\'s shift while it is still to choose; managers are told after 23:30 who hasn\'t chosen', () => {
  const s = team();
  punch(s, 'in');
  const out = punch(s, 'out');
  assert.deepEqual([out.data.choose_tomorrow.date, out.data.choose_tomorrow.shifts.map((x) => x.name)], [plus(today(), 1), ['Late']]);
  // The reminder: from 00:00 (as set here) the job tells managers.
  setSettings(s, 'leave', { 'selection.reminder_time': '00:00' });
  assert.equal(s.server.job().shift_choices, 1);
  assert.ok(s.call(s.manager, 'notify.list', {}).data.items.some((n) => n.text.t === 'ntf.choices_missing'));
  // Chosen (waiting for a manager): no longer asked, no longer missing.
  s.call(s.staff, 'rota.request', { kind: 'shift', date: plus(today(), 1), shift_id: s.ids.late });
  assert.equal(s.server.job().shift_choices, 0);
});

test('a shift outside opening hours waits for a shareholder when Setup says so, and counts only once approved', () => {
  const s = team();
  setSettings(s, 'attendance', { 'attendance.shop_open': '11:00', 'attendance.shop_close': '23:00', 'hours.outside_hours_approval': 'owner' });
  const day = plus(today(), 2);
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: day, value: s.ids.prep });
  const plan = (who) => s.call(who, 'rota.week', { from: day }).data.rows.find((r) => r.staff.id === s.ids.sumi).days[0];
  // Not yet: the usual hours still count.
  assert.equal(plan(s.manager).start, '10:00');
  const waiting = s.call(s.owner, 'rota.week', { from: day }).data.outside;
  assert.equal(waiting.length, 1);
  const refused = s.call(s.manager, 'rota.outside.decide', { id: waiting[0].id, decision: 'approve' });
  assert.equal((refused.error || refused.data.error).code, 'FORBIDDEN');
  s.call(s.owner, 'rota.outside.decide', { id: waiting[0].id, decision: 'approve' });
  assert.equal(plan(s.manager).start, '08:00');
  // A shift inside opening hours needs nothing.
  s.call(s.manager, 'rota.set', { staff_id: s.ids.sumi, date: plus(today(), 3), value: s.ids.late });
  assert.equal(s.call(s.owner, 'rota.week', { from: day }).data.outside.length, 0);
});

test('a correction still waiting shows on the day', () => {
  const s = team();
  s.call(s.staff, 'attendance.fix', { date: plus(today(), -1), type: 'in', time: '10:00', reason: 'Phone was off' });
  const days = s.call(s.staff, 'attendance.mine', { month: plus(today(), -1).slice(0, 7) }).data.days;
  assert.equal(days.find((d) => d.date === plus(today(), -1)).correction_pending, true);
});
