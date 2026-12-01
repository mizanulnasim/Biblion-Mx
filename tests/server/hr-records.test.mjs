// Assets, incidents and complaints, training sessions and management notes
// (rulebook 16.7, 16.9) on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

function team() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', joined_on: today(), days_off: [], ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff') });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager') });
  return s;
}

test('an asset held by someone shows on their record; only active staff can hold one', () => {
  const s = team();
  const saved = s.call(s.manager, 'list.assets.save', { name: 'Tablet 1', name_bn: '', serial: 'SN-001', condition: 'good', holder_id: s.ids.sumi, status: 'active' }).data;
  assert.equal(saved.status, 'saved', JSON.stringify(saved.error));
  const sumi = s.call(s.owner, 'staff.get', { id: s.ids.sumi }).data;
  assert.deepEqual(sumi.assets, [{ id: saved.record_id, name: 'Tablet 1', serial: 'SN-001' }]);
  assert.equal(s.call(s.staff, 'list.assets', {}).error.code, 'FORBIDDEN');
});

test('incidents and complaints name the people involved; training records who attended', () => {
  const s = team();
  const inc = s.call(s.manager, 'incidents.save', {
    date: today(), kind: 'complaint', title: 'Cold coffee served', customer: 'A walk-in customer', staff: [{ id: s.ids.sumi }, { id: s.ids.sumi }], severity: 'low', actions: 'Replaced it',
  }).data;
  assert.equal(inc.status, 'saved', JSON.stringify(inc.error));
  assert.equal(s.call(s.manager, 'incidents.save', { date: today(), kind: 'incident', title: 'x', staff: [{ id: 'STF-NOPE' }], severity: 'low' }).data.error.fields.staff.code, 'val.not_found');
  const listed = s.call(s.manager, 'incidents.list', { kind: 'complaint' }).data.items;
  assert.deepEqual([listed.length, listed[0].staff.map((p) => p.name), listed[0].status], [1, ['Sumi'], 'open']);
  const r = listed[0];
  s.call(s.manager, 'incidents.save', { ...r, staff: r.staff.map((p) => ({ id: p.id })), status: 'closed' });
  assert.equal(s.call(s.manager, 'incidents.list', { status: 'open' }).data.items.length, 0);
  s.call(s.manager, 'trainings.save', { date: today(), title: 'Coffee machine care', trainer: 'Supplier', attendees: [{ id: s.ids.sumi }] });
  assert.equal(s.call(s.manager, 'trainings.list', { q: 'coffee' }).data.items[0].attendees[0].name, 'Sumi');
  const sumi = s.call(s.manager, 'staff.get', { id: s.ids.sumi }).data;
  assert.deepEqual([sumi.incidents.length, sumi.trainings.length], [1, 1]);
  assert.equal(s.call(s.staff, 'incidents.list', {}).error.code, 'FORBIDDEN');
});

test('management notes are for shareholders only, never the person or managers', () => {
  const s = team();
  const note = { staff_id: s.ids.sumi, kind: 'note', date: today(), title: 'Talk about hours', details: 'Wants more shifts' };
  assert.equal((s.call(s.manager, 'staff_records.save', note).data.error || {}).code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'staff_records.save', note).data.status, 'saved');
  assert.ok(s.call(s.owner, 'staff_records.list', { staff_id: s.ids.sumi }).data.kinds.includes('note'));
  assert.equal(s.call(s.manager, 'staff_records.list', { staff_id: s.ids.sumi }).data.items.length, 0);
  assert.equal(s.call(s.staff, 'staff_records.list', {}).data.items.length, 0);
  assert.ok(!s.call(s.staff, 'people.waiting').data.notifications.some((n) => n.text.p && n.text.p.title === 'Talk about hours'));
});

test('the people overview: headcount, birthdays (no year), probation, drafts and papers expiring', () => {
  const s = team();
  const plus = (n) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const sumi = s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi');
  const birthday = `1995-${plus(5).slice(5)}`;
  s.call(s.owner, 'staff.save', { reason: 'Birth date', ...sumi, days_off: [], birth_date: birthday, pin: null });
  s.call(s.owner, 'staff.save', { reason: 'Being registered', name: 'Nila', status: 'draft', days_off: [] });
  const cats = s.call(s.owner, 'staff.doc_categories').data.items;
  const nid = cats.find((c) => c.has_expiry) || cats[0];
  s.call(s.owner, 'staff.doc.add', { staff_id: s.ids.sumi, category_id: nid.id, name: 'paper.jpg', mime: 'image/jpeg', data: Buffer.from('made-up').toString('base64'), expires_on: plus(3) });
  const d = s.call(s.manager, 'people.overview').data;
  assert.deepEqual([d.headcount.active, d.headcount.draft], [2, 1]);
  assert.deepEqual(d.birthdays.map((b) => [b.name, b.days]), [['Sumi', 5]]);
  assert.ok(!('birth_date' in d.birthdays[0]) && !d.birthdays[0].date.startsWith('1995'));
  assert.deepEqual(d.alerts.drafts.map((x) => x.name), ['Nila']);
  assert.deepEqual(d.alerts.expiring.map((x) => x.name), ['Sumi']);
  assert.ok(d.today);
  assert.equal(s.call(s.staff, 'people.overview').error.code, 'FORBIDDEN');
});
