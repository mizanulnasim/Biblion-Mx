// Applicants and onboarding on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

const b64 = (text) => Buffer.from(text).toString('base64');

test('an applicant moves through the stages; a shareholder approves; onboarding makes a draft record, and activating it hires them', () => {
  const s = shop();
  const id = s.call(s.manager, 'applicants.save', { name: 'Nadia', phone: '01811-000000', position: 'Café assistant', source: 'Facebook post', expected_salary: 12000 }).data.record_id;
  assert.equal(s.call(s.staff, 'applicants.list', {}).error.code, 'FORBIDDEN');
  const move = (fields, who = s.manager) => s.call(who, 'applicants.stage', { id, ...fields }).data;
  assert.equal(move({ stage: 'onboarding' }).error.code, 'CONFLICT');
  move({ stage: 'screening' });
  // Stages can be skipped forward, never back.
  move({ stage: 'reference_check' });
  assert.equal(move({ stage: 'interview' }).error.code, 'CONFLICT');
  s.call(s.manager, 'applicants.interview', { id, at: today(), mode: 'in_person', interviewers: 'Manager', skills: 4, communication: 5, attitude: 4, recommendation: 'hire' });
  s.call(s.manager, 'applicants.reference', { id, referee: 'Former employer', outcome: 'positive' });
  move({ stage: 'selected' });
  // Approving is a shareholder's, and waits for them on Home.
  assert.ok(s.call(s.owner, 'notify.list', {}).data.items.some((n) => n.text.t === 'ntf.applicant_approve'));
  assert.equal((move({ stage: 'approved', offer_salary: 11000, start_date: today() }).error || {}).code, 'FORBIDDEN');
  assert.equal(move({ stage: 'approved', offer_salary: 11000 }, s.owner).error.fields.start_date.code, 'val.required');
  move({ stage: 'approved', offer_salary: 11000, start_date: today(), note: 'Accepted on the phone' }, s.owner);
  const started = move({ stage: 'onboarding' });
  const staffId = started.data.staff_id;
  const staff = s.call(s.owner, 'staff.get', { id: staffId }).data;
  assert.deepEqual([staff.name, staff.position, staff.salary, staff.joined_on, staff.phone, staff.status], ['Nadia', 'Café assistant', 11000, today(), '01811000000', 'draft']);
  const a = s.call(s.manager, 'applicants.list', {}).data.items[0];
  assert.deepEqual(a.history.map((h) => h.stage), ['new', 'screening', 'reference_check', 'selected', 'approved', 'onboarding']);
  assert.deepEqual([a.interviews[0].recommendation, a.interviews[0].by, a.references[0].outcome], ['hire', 'Manager', 'positive']);

  // The checklist: the steps from Settings, and the documents needed at onboarding.
  const ob = s.call(s.manager, 'onboarding.list').data.items[0];
  assert.equal(ob.staff.name, 'Nadia');
  const docs = ob.steps.filter((x) => x.doc);
  assert.equal(ob.steps.length - docs.length, 7);
  assert.ok(docs.length > 0 && docs.every((x) => x.state === 'todo' && x.required));
  assert.deepEqual(ob.facts, { sign_in: false, pin: false });
  const tick = (step) => s.call(s.manager, 'steps.tick', { list: 'onboarding', ref: ob.id, step, done: true }).data;
  tick('0');
  assert.equal(s.call(s.manager, 'onboarding.list').data.items[0].steps[0].by, 'Manager');
  // A needed document added to the staff file ticks itself.
  const first = s.call(s.owner, 'staff.doc_categories').data.items.find((c) => c.name === docs[0].label);
  s.call(s.manager, 'staff.doc.add', { staff_id: staffId, category_id: first.id, name: 'paper.jpg', mime: 'image/jpeg', data: b64('made-up paper') });
  assert.equal(s.call(s.manager, 'onboarding.list').data.items[0].steps.find((x) => x.id === docs[0].id).state, 'done');
  assert.equal(s.call(s.owner, 'staff.get', { id: staffId }).data.docs_missing.length, docs.length - 1);
  // Activating with documents missing: only a shareholder, with a reason; it hires them.
  assert.equal(s.call(s.owner, 'staff.activate', { id: staffId }).data.error.fields.missing.code, 'val.missing_reason');
  assert.equal(s.call(s.owner, 'staff.activate', { id: staffId, reason: 'Papers come next week' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'applicants.list', { stage: 'hired' }).data.items[0].history.at(-1).by, 'Owner');
  assert.equal(s.call(s.manager, 'applicants.list', { stage: 'open' }).data.items.length, 0);
  assert.equal(s.call(s.manager, 'onboarding.list').data.items.length, 0);
});

test('withdrawing during onboarding ends the draft record; a vacancy names the job', () => {
  const s = shop();
  const vacancy = s.call(s.owner, 'list.vacancies.save', { name: 'Barista', name_bn: '', openings: 2, status: 'active' }).data;
  assert.equal(vacancy.status, 'saved', JSON.stringify(vacancy.error));
  const id = s.call(s.manager, 'applicants.save', { name: 'Ayon', vacancy_id: vacancy.record_id }).data.record_id;
  const listed = s.call(s.manager, 'applicants.list', {}).data;
  assert.deepEqual([listed.items[0].position, listed.items[0].vacancy, listed.vacancies.length], ['Barista', 'Barista', 1]);
  assert.equal(s.call(s.manager, 'applicants.save', { name: 'Nobody' }).data.error.fields.position.code, 'val.required');
  s.call(s.manager, 'applicants.stage', { id, stage: 'selected' });
  s.call(s.owner, 'applicants.stage', { id, stage: 'approved', offer_salary: 10000, start_date: today() });
  const staffId = s.call(s.manager, 'applicants.stage', { id, stage: 'onboarding' }).data.data.staff_id;
  assert.equal(s.call(s.manager, 'applicants.stage', { id, stage: 'rejected', note: 'x' }).data.error.code, 'CONFLICT');
  s.call(s.manager, 'applicants.stage', { id, stage: 'withdrawn', note: 'Took another job' });
  assert.equal(s.call(s.owner, 'staff.get', { id: staffId }).data.status, 'left');
  assert.equal(s.call(s.manager, 'onboarding.list').data.items.length, 0);
});

test('a CV is kept as a sensitive paper and read for suggestions; Gemini only when ticked', () => {
  const s = shop();
  const id = s.call(s.manager, 'applicants.save', { name: 'Mitu', position: 'Bookseller' }).data.record_id;
  s.state.ocr['cv.pdf'] = 'Mitu Akter\nmitu.cv@example.com\nMobile: 01712-345678\nBA, Dhaka University';
  const reply = s.call(s.manager, 'applicants.cv', { id, name: 'cv.pdf', mime: 'application/pdf', data: b64('made-up cv') }).data;
  assert.equal(reply.status, 'saved', JSON.stringify(reply.error));
  assert.deepEqual(reply.data.suggest, { email: 'mitu.cv@example.com', phone: '01712345678' });
  const a = s.call(s.manager, 'applicants.list', {}).data.items[0];
  assert.equal(a.cv_ai, false);
  assert.ok(a.cv_file_id);
  // Once they join, the CV counts as their CV paper.
  s.call(s.manager, 'applicants.stage', { id, stage: 'selected' });
  s.call(s.owner, 'applicants.stage', { id, stage: 'approved', offer_salary: 10000, start_date: today() });
  const staffId = s.call(s.manager, 'applicants.stage', { id, stage: 'onboarding' }).data.data.staff_id;
  const staff = s.call(s.owner, 'staff.get', { id: staffId }).data;
  assert.ok(!staff.docs_missing.includes('CV'));
  assert.ok(staff.documents.some((d) => d.category === 'CV'));
  assert.equal(s.call(s.manager, 'applicants.cv', { id, name: 'cv.txt', mime: 'text/plain', data: b64('x') }).data.error.fields.data.code, 'val.cv_type');
});

test('turning someone down needs a note', () => {
  const s = shop();
  const id = s.call(s.manager, 'applicants.save', { name: 'Tanvir', position: 'Bookseller' }).data.record_id;
  assert.equal(s.call(s.manager, 'applicants.stage', { id, stage: 'rejected' }).data.error.fields.note.code, 'val.required');
  assert.equal(s.call(s.manager, 'applicants.stage', { id, stage: 'rejected', note: 'Needs weekends off' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'applicants.list', { stage: 'rejected' }).data.items.length, 1);
});
