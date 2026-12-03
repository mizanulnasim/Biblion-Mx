// Someone leaving, the final settlement, and letters, on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysIn = (date) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();

function team() {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const add = (fields) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', joined_on: plus(today(), -200), days_off: [], ...fields }).data.record_id;
  s.ids.sumi = add({ name: 'Sumi', user_id: userId('staff'), position: 'Café assistant', salary: 12000, work_start: '10:00', work_end: '18:00' });
  s.ids.rafi = add({ name: 'Rafi', user_id: userId('manager'), salary: 20000 });
  // Probation confirmed when it ended (leave counts from then).
  for (const id of [s.ids.sumi, s.ids.rafi]) s.call(s.owner, 'staff.probation', { id, decision: 'confirm', on: plus(today(), -110) });
  // Calendar months here (the accounting month has its own tests).
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'fixed_30', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  return s;
}

test('a resignation: asked, accepted, tasks handed over, settled, completed', () => {
  const s = team();
  // Notice today, last day yesterday: in the past, so it can be completed.
  const last = plus(today(), -1);
  const asked = s.call(s.staff, 'separation.submit', { kind: 'resignation', notice_date: plus(last, -10), last_day: last, reason: 'Moving to Chattogram' }).data;
  assert.equal(asked.data.accepted, false);
  assert.equal(s.call(s.staff, 'separation.submit', { kind: 'resignation', last_day: last, reason: 'x' }).data.error.code, 'OVERLAP');
  assert.equal(s.call(s.staff, 'separation.submit', { kind: 'termination', staff_id: s.ids.rafi, last_day: last, reason: 'x' }).data.error.code, 'FORBIDDEN');
  const id = asked.record_id;
  assert.equal(s.call(s.manager, 'separation.accept', { id }).data.status, 'saved');
  // Each task is placed: one to Rafi, one held for the next café assistant, one cancelled.
  s.call(s.manager, 'tasks.create', { title: 'Order cups', staff_id: s.ids.sumi, due_date: today() });
  s.call(s.manager, 'tasks.create', { title: 'Count napkins', staff_id: s.ids.sumi, due_date: today() });
  s.call(s.manager, 'tasks.template.save', { title: 'Wipe tables', staff_id: s.ids.sumi, repeat: 'daily', start_date: today(), status: 'active' });
  const hand = s.call(s.manager, 'separation.list').data.items.find((x) => x.id === id).handover;
  assert.equal(hand.length, 3);
  const item = (title) => hand.find((x) => x.title === title);
  const ref = (x) => ({ kind: x.kind, ref: x.id });
  assert.equal(s.call(s.manager, 'separation.handover', { id, items: [{ ...ref(item('Order cups')), to: 'cancel' }] }).data.error.fields['items.0.reason'].code, 'val.required');
  const placed = s.call(s.manager, 'separation.handover', { id, items: [{ ...ref(item('Order cups')), to: 'person', staff_id: s.ids.rafi }, { ...ref(item('Wipe tables')), to: 'hold' }] }).data;
  assert.equal(placed.data.left, 1);
  // Settlement: payslips must be issued first.
  const draft = s.call(s.owner, 'separation.settlement', { id }).data.figures;
  assert.ok(draft.missing_payslips.length >= 1);
  assert.equal(s.call(s.owner, 'separation.confirm', { id }).data.error.code, 'PAYSLIPS_MISSING');
  for (const month of draft.missing_payslips) s.call(s.owner, 'payroll.issue', { staff_id: s.ids.sumi, month, unpaid_absent_days: 0 });
  // 10 days' notice of 30 expected: 20 days cut at 12000/30 a day; unused leave paid at the same rate.
  const figures = s.call(s.owner, 'separation.settlement', { id, leave_days: 2 }).data.figures;
  assert.deepEqual([figures.notice_short, figures.notice_cut, figures.leave_days, figures.leave_pay], [20, 8000, 2, 800]);
  // A shareholder waives the notice cut and adds an adjustment, each with a reason; a manager can't.
  assert.equal((s.call(s.manager, 'separation.waive', { id, reason: 'Family emergency' }).data.error || {}).code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'separation.waive', { id }).data.error.fields.reason.code, 'val.required');
  s.call(s.owner, 'separation.waive', { id, reason: 'Family emergency' });
  assert.equal(s.call(s.owner, 'separation.adjust', { id, adjustments: [{ label: 'Uniform not returned', kind: 'deduct', amount: 500 }] }).data.error.fields['adjustments.0.reason'].code, 'val.required');
  s.call(s.owner, 'separation.adjust', { id, adjustments: [{ label: 'Uniform not returned', kind: 'deduct', amount: 500, reason: 'Kept the apron' }] });
  const waived = s.call(s.owner, 'separation.settlement', { id, leave_days: 2 }).data.figures;
  assert.deepEqual([waived.notice_cut, waived.notice_waived, waived.adjust_total], [0, 'Family emergency', -500]);
  s.call(s.owner, 'separation.waive', { id, undo: true });
  // Unused leave is decided by a shareholder, with a reason kept on the statement.
  assert.equal(s.call(s.owner, 'separation.confirm', { id, leave_days: 2 }).data.error.fields.leave_reason.code, 'val.required');
  assert.equal(s.call(s.owner, 'separation.confirm', { id, leave_days: 2, leave_reason: 'Two days owed from the busy season' }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'separation.settlement', { id }).data.figures.leave_reason, 'Two days owed from the busy season');
  const account = s.call(s.owner, 'payroll.month', { month: last.slice(0, 7) }).data.rows.find((r) => r.staff.name === 'Sumi').account;
  assert.equal(account.settlement, 800 - 8000 - 500);
  assert.equal(account.owed, figures.owed - 7700);
  // The final pay is one amount for what is owed, by the settlement's own rule:
  // confirmed, it is paid though the month it names has no payslip of its own.
  const final = (staffId) => s.call(s.owner, 'money.save', { kind: 'salary_paid', date: today(), amount: 100, account_id: s.ids.cash, party_id: staffId, period: plus(today(), -150).slice(0, 7) }).data;
  assert.equal(final(s.ids.rafi).error.fields.period.code, 'val.payslip_first');
  assert.equal(final(s.ids.sumi).status, 'saved');
  // Clearance before the clearance certificate and the release letter; handing over ticks itself.
  assert.equal(s.call(s.manager, 'letters.issue', { staff_id: s.ids.sumi, kind: 'release' }).data.error.fields.kind.code, 'val.not_cleared');
  const tick = (step) => s.call(s.manager, 'steps.tick', { list: 'clearance', ref: id, step, done: true }).data;
  for (const step of ['equipment', 'money', 'documents', 'keys', 'access']) tick(step);
  assert.equal(s.call(s.manager, 'separation.list').data.items.find((x) => x.id === id).cleared, false);
  s.call(s.manager, 'separation.exit_interview', { id, date: today(), reasons: 'Moving city', would_return: 'yes' });
  // Not archived until every task has gone somewhere.
  assert.equal(s.call(s.manager, 'separation.complete', { id }).data.error.fields.handover.params.count, 1);
  s.call(s.manager, 'separation.handover', { id, items: [{ ...ref(item('Count napkins')), to: 'cancel', reason: 'Not needed any more' }] });
  const done = s.call(s.manager, 'separation.list').data.items.find((x) => x.id === id);
  assert.deepEqual([done.cleared, done.exit_interview.would_return], [true, 'yes']);
  assert.equal(s.call(s.manager, 'letters.issue', { staff_id: s.ids.sumi, kind: 'clearance' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'letters.issue', { staff_id: s.ids.sumi, kind: 'release' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'separation.complete', { id }).data.status, 'saved');
  assert.equal(s.call(s.staff, 'meta.get').error.code, 'AUTH_REQUIRED');
  // The next café assistant gets the held repeating task once their record is activated.
  const nila = s.call(s.owner, 'staff.save', { reason: 'New café assistant', name: 'Nila', position: 'Café assistant', status: 'draft', days_off: [] }).data.record_id;
  assert.ok(!s.call(s.manager, 'tasks.templates', {}).data.items.some((x) => x.title === 'Wipe tables' && x.staff_id === nila));
  s.call(s.owner, 'staff.activate', { id: nila, reason: 'Details come later' });
  const wipe = s.call(s.manager, 'tasks.templates', {}).data.items.find((x) => x.title === 'Wipe tables');
  assert.deepEqual([wipe.staff_id, wipe.status], [nila, 'active']);
  const sumi = s.call(s.owner, 'staff.list', { status: 'left' }).data.items.find((x) => x.name === 'Sumi');
  assert.equal(sumi.left_on, last);
});

test('a manager\'s leaving is for a shareholder; the last day pays only the days to it', () => {
  const s = team();
  const last = `${today().slice(0, 7)}-10`;
  const asked = s.call(s.manager, 'separation.submit', { kind: 'resignation', notice_date: plus(last, -30), last_day: last, reason: 'Studies' }).data;
  assert.equal(s.call(s.manager, 'separation.accept', { id: asked.record_id }).data.error.code, 'OWN_ENTRY');
  assert.equal(s.call(s.owner, 'separation.accept', { id: asked.record_id }).data.status, 'saved');
  const row = s.call(s.owner, 'payroll.month', { month: last.slice(0, 7) }).data.rows.find((r) => r.staff.name === 'Rafi');
  assert.equal(row.slip.employed_days, 10);
  assert.equal(row.slip.base, Math.round((20000 * 10) / 30));
  assert.equal(s.call(s.owner, 'separation.settlement', { id: asked.record_id }).data.figures.notice_short, 0);
  assert.ok(daysIn(last) >= 28);
});

test('tasks a repeating task made ahead are dropped after the last day; more kinds of leaving', () => {
  const s = team();
  s.call(s.manager, 'tasks.template.save', { title: 'Wipe tables', staff_id: s.ids.sumi, repeat: 'daily', start_date: today(), status: 'active' });
  s.server.job();
  const tomorrow = () => s.call(s.owner, 'tasks.list', { staff_id: s.ids.sumi, date: plus(today(), 1) }).data.items.filter((x) => x.status === 'open' && x.due_date === plus(today(), 1));
  assert.equal(tomorrow().length, 1);
  const ended = s.call(s.owner, 'separation.submit', { staff_id: s.ids.sumi, kind: 'end_of_contract', last_day: today(), reason: 'Contract ends' }).data;
  assert.equal(ended.status, 'saved', JSON.stringify(ended.error));
  assert.equal(tomorrow().length, 0);
  // Notice not served is cut for resignations only.
  assert.equal(s.call(s.owner, 'separation.settlement', { id: ended.record_id }).data.figures.notice_short, 0);
});

test('a withdrawn resignation clears the last day', () => {
  const s = team();
  const asked = s.call(s.owner, 'separation.submit', { staff_id: s.ids.sumi, kind: 'termination', last_day: plus(today(), 20), reason: 'Shop closing the café' }).data;
  assert.equal(asked.data.accepted, true);
  assert.equal(s.call(s.owner, 'separation.complete', { id: asked.record_id }).data.error.code, 'CONFLICT');
  assert.equal(s.call(s.staff, 'separation.withdraw', { id: asked.record_id, reason: 'Kept on' }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'staff.list', {}).data.items.find((x) => x.name === 'Sumi').left_on, '');
});

test('letters are filled from the record and kept as issued; templates refuse unknown placeholders', () => {
  const s = team();
  const id = s.call(s.manager, 'letters.issue', { staff_id: s.ids.sumi, kind: 'offer' }).data.record_id;
  const letter = s.call(s.staff, 'letters.get', { id }).data;
  assert.equal(letter.title, 'Offer of employment');
  assert.ok(letter.paragraphs.some((p) => p.includes('Café assistant') && p.includes('Tk 12,000')));
  assert.ok(letter.paragraphs.some((p) => p.includes('10:00 am – 6:00 pm')));
  assert.equal(s.call(s.manager, 'letters.issue', { staff_id: s.ids.sumi, kind: 'release' }).data.error.fields.kind.code, 'val.no_last_day');
  const settings = s.call(s.owner, 'settings.letters').data;
  const bad = s.call(s.owner, 'settings.letters.save', { ...settings, offer: 'Offer\n\nDear {{nmae}}' }).data;
  assert.deepEqual([bad.error.fields.offer.code, bad.error.fields.offer.params.names], ['val.placeholder', 'nmae']);
  s.call(s.owner, 'settings.letters.save', { ...settings, offer: 'Offer\n\nDear {{name}}, welcome.' });
  // The letter already issued keeps its words.
  assert.equal(s.call(s.staff, 'letters.get', { id }).data.title, 'Offer of employment');
  assert.equal(s.call(s.manager, 'letters.list', { staff_id: s.ids.sumi }).data.items.length, 1);
});

test('the shop\'s details for the letterhead: set by a shareholder, sent to everyone', () => {
  const s = team();
  // The first setup fills in Biblion's own details (rulebook S3).
  assert.deepEqual(s.call(s.staff, 'meta.get').data.shop, {
    name: 'Biblion', tagline: 'Bookstore café and cultural space', address: 'House# 1/2, Block# A (Ja), Avenue# 5, Section# 6, Mirpur, Dhaka 1216',
    // In Bangla too, for what is printed in Bangla (no Bangla address to start with).
    name_bn: 'বিবলিওন', tagline_bn: 'বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র', address_bn: '',
    phone: '+880 1339-697905', email: 'biblion.bacc@gmail.com', colour: '#5b8b77',
  });
  assert.equal(s.call(s.manager, 'settings.shop.save', { 'shop.name': 'x' }).error.code, 'FORBIDDEN');
  setSettings(s, 'shop', { 'shop.address': 'House 1, Road 2, Dhaka', 'shop.phone': '01700000000', 'shop.email': 'shop@example.com' });
  assert.equal(s.call(s.staff, 'meta.get').data.shop.address, 'House 1, Road 2, Dhaka');
});

test('people who left stay on the leaving list for four months', () => {
  const s = team();
  const add = (name) => s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name, status: 'active', joined_on: plus(today(), -400), days_off: [] }).data.record_id;
  const leave = (staffId, last) => {
    const id = s.call(s.owner, 'separation.submit', { staff_id: staffId, kind: 'other', notice_date: plus(last, -30), last_day: last, reason: 'Moved away' }).data.record_id;
    assert.equal(s.call(s.owner, 'separation.complete', { id }).data.status, 'saved');
  };
  leave(add('Long gone'), plus(today(), -150));
  leave(add('Recently left'), plus(today(), -60));
  assert.deepEqual(s.call(s.manager, 'separation.list').data.items.map((x) => x.staff.name), ['Recently left']);
});
