// The staff record in full: the profile, draft and activation, probation
// decisions (earned leave from confirmation), documents with versions, the
// photo, and the blood group carried from recruiting.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, warningsOf } from './shop.mjs';

const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const err = (r) => r.error || r.data.error;

function hr() {
  const s = shop();
  const lists = s.call(s.owner, 'staff.list', {}).data.lists;
  s.ids.barista = lists.designations.find((d) => d.name === 'Barista').id;
  s.ids.fulltime = lists.employment_types.find((d) => d.name === 'Full-time').id;
  return s;
}

const full = (s) => ({
  name: 'Mitu Akter', name_bn: 'মিতু আক্তার', father_name: 'Abdul Karim', mother_name: 'Rokeya Begum', gender: 'female', blood_group: 'B+', marital_status: 'single',
  birth_date: '2000-05-01', address: 'Mirpur 10', permanent_address: 'Tangail', phone: '01711000009', designation_id: s.ids.barista, employment_type_id: s.ids.fulltime,
  joined_on: plus(today(), -10), emergency: [{ name: 'Abdul Karim', relation: 'Father', phone: '01711000010' }], nid: '1990000000001', days_off: [],
  education: [{ what: 'HSC', where: 'Tangail College', from: '2016', to: '2018' }],
});

test('a draft counts nowhere until activated; what is missing is listed, and only a shareholder may activate without it, with a reason', () => {
  const s = hr();
  const id = s.call(s.manager, 'staff.save', { name: 'Mitu', status: 'draft', days_off: [] }).data.record_id;
  const draft = s.call(s.manager, 'staff.get', { id }).data;
  assert.equal(draft.status, 'draft');
  assert.ok(['father_name', 'nid', 'photo_id', 'emergency'].every((k) => draft.missing.includes(k)));
  assert.equal(err(s.call(s.manager, 'staff.activate', { id })).fields.missing.code, 'val.missing_details');
  // A manager can't register someone straight away as active with details missing.
  assert.equal(err(s.call(s.manager, 'staff.save', { name: 'Rumi', status: 'active', days_off: [] })).fields.missing.code, 'val.missing_details');
  assert.equal(err(s.call(s.owner, 'staff.activate', { id })).fields.missing.code, 'val.missing_reason');
  assert.equal(s.call(s.owner, 'staff.activate', { id, reason: 'Papers come next week' }).data.status, 'saved');
  const active = s.call(s.manager, 'staff.get', { id }).data;
  assert.deepEqual([active.status, active.activation_note], ['active', 'Papers come next week']);
});

test('the full profile: the designation names the position and brings its department; permanent address is private', () => {
  const s = hr();
  // Identity details (NID, birth date, addresses) are entered by someone allowed: the owner.
  const id = s.call(s.owner, 'staff.save', { ...full(s), status: 'draft' }).data.record_id;
  s.call(s.manager, 'staff.photo', { id, name: 'mitu.jpg', mime: 'image/jpeg', data: b64('jpeg') });
  assert.deepEqual(s.call(s.manager, 'staff.get', { id }).data.missing, []);
  assert.equal(s.call(s.manager, 'staff.activate', { id }).data.status, 'saved');
  const asManager = s.call(s.manager, 'staff.get', { id }).data;
  assert.deepEqual([asManager.position, asManager.designation, asManager.department, asManager.blood_group, asManager.background.education[0].where],
    ['Barista', 'Barista', 'Café', 'B+', 'Tangail College']);
  // Identity parts only for those who see them (the owner does; a manager doesn't).
  assert.equal(asManager.permanent_address, undefined);
  assert.equal(s.call(s.owner, 'staff.get', { id }).data.permanent_address, 'Tangail');
});

test('probation: extended, then confirmed from a date (leave counts from then), or not confirmed, which starts a termination; Home reminds', () => {
  const s = hr();
  const id = s.call(s.owner, 'staff.save', { ...full(s), joined_on: plus(today(), -88), status: 'active', reason: 'Test' }).data.record_id;
  assert.equal(s.call(s.owner, 'staff.get', { id }).data.probation_end, plus(today(), -88).replace(/^(\d{4})-(\d\d)/, (m, y, mo) => {
    const d = new Date(Date.UTC(Number(y), Number(mo) - 1 + 3, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }));
  assert.ok(warningsOf(s, s.manager, 'home.probation').some((w) => w.link.endsWith(id)));
  assert.equal(err(s.call(s.manager, 'staff.probation', { id, decision: 'extend' })).fields.reason.code, 'val.required');
  s.call(s.manager, 'staff.probation', { id, decision: 'extend', months: 1, reason: 'More time on the coffee bar' });
  assert.equal(warningsOf(s, s.manager, 'home.probation').some((w) => w.link.endsWith(id)), false);
  assert.equal(s.call(s.owner, 'leave.overview').data.balances.find((b) => b.staff.id === id).earned, 0);
  s.call(s.manager, 'staff.probation', { id, decision: 'confirm', on: plus(today(), -40) });
  const rec = s.call(s.owner, 'staff.get', { id }).data;
  assert.deepEqual([rec.confirmed_on, rec.probation_end, rec.probation.map((p) => p.decision)], [plus(today(), -40), '', ['extend', 'confirm']]);
  assert.ok(s.call(s.owner, 'leave.overview').data.balances.find((b) => b.staff.id === id).earned > 0);
  // Not confirmed: a termination under Leaving.
  const other = s.call(s.owner, 'staff.save', { ...full(s), name: 'Rumi', phone: '01711000011', joined_on: plus(today(), -95), status: 'active', reason: 'Test' }).data.record_id;
  const no = s.call(s.owner, 'staff.probation', { id: other, decision: 'not_confirmed', reason: 'Often late' }).data;
  const sep = s.call(s.owner, 'separation.list').data.items.find((x) => x.id === no.data.separation_id);
  assert.deepEqual([sep.kind, sep.status], ['termination', 'accepted']);
});

test('documents by category: a new one keeps the earlier as a version; a sensitive category only for those allowed', () => {
  const s = hr();
  const id = s.call(s.owner, 'staff.save', { ...full(s), status: 'active', reason: 'Test' }).data.record_id;
  const cats = s.call(s.manager, 'staff.doc_categories').data.items;
  const cert = cats.find((c) => c.name.startsWith('Educational')) || cats.find((c) => c.name === 'CV');
  const nid = cats.find((c) => c.name === 'NID (front)');
  const add = (category, text) => s.call(s.manager, 'staff.doc.add', { staff_id: id, category_id: category.id, name: 'paper.jpg', mime: 'image/jpeg', data: b64(text) }).data;
  add(cert, 'first');
  add(cert, 'second');
  add(nid, 'nid');
  const docs = s.call(s.owner, 'staff.get', { id }).data.documents;
  assert.deepEqual(docs.filter((d) => d.category === cert.name).map((d) => d.current), [true, false]);
  assert.equal(docs.some((d) => d.category === nid.name && d.sensitive), true);
  // Staff can't open anyone's record.
  assert.equal(s.call(s.staff, 'staff.get', { id }).error.code, 'FORBIDDEN');
});

test('the blood group is asked when recruiting and carried onto the staff record when hired, with a staff number', () => {
  const s = hr();
  const id = s.call(s.manager, 'applicants.save', { name: 'Rumi', phone: '01811000000', email: 'rumi@example.com', blood_group: 'O+', position: 'Barista' }).data.record_id;
  const move = (fields) => s.call(s.manager, 'applicants.stage', { id, ...fields }).data;
  move({ stage: 'selected' });
  s.call(s.owner, 'applicants.stage', { id, stage: 'approved', offer_salary: 11000, start_date: today() });
  const hired = move({ stage: 'onboarding' });
  const staff = s.call(s.owner, 'staff.get', { id: hired.data.staff_id }).data;
  assert.deepEqual([staff.blood_group, staff.email], ['O+', 'rumi@example.com']);
  assert.match(staff.number, /^BIB\d{4}$/);
});
