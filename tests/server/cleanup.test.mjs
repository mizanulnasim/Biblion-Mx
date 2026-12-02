// The nightly clean-up on the real server bundle (rulebook 23.5): each
// rule clears what it should and leaves the rest; nothing goes without a
// recent backup; a rule switched off clears nothing; once a night, 500
// rows of a table at most; the activity log has the counts.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { setSettings, shop, unreadOf } from './shop.mjs';
import { BASE_COLUMNS, TABLES } from '../../server/store/tables.js';

// Dhaka time (UTC+6) as the server's clock. Rows are made at midday on
// Tuesday 3 March 2026; the clean-up runs that night at 03:30. (A date
// before the day the tests run: the shop's sign-ins, made on the real
// day, last 30 days from it.)
const NOON = '2026-03-03T12:00:00';
const NIGHT = '2026-03-04T03:30:00';
const DAY_MS = 86400000;
const at = (s, local) => { s.state.now = Date.parse(`${local}+06:00`); };
const ago = (days) => new Date(Date.parse(`${NOON}+06:00`) - days * DAY_MS).toISOString();
const dayAgo = (days) => ago(days).slice(0, 10);

function start() {
  const s = shop();
  at(s, NOON);
  return s;
}

// The night's hourly run; what the clean-up cleared.
function night(s, local = NIGHT) {
  at(s, local);
  return s.server.job().cleanup;
}

const columns = (table) => [...BASE_COLUMNS, ...TABLES[table].columns].map((c) => c.split(':'));

function sheetOf(s, table) {
  const book = s.state.books[s.state.props[`DB_ID_${TABLES[table].group}`]];
  if (!book.sheets[table]) book.sheets[table] = { name: table, cells: [columns(table).map(([name]) => name)], formats: [], rows: 1000, cols: 60 };
  return book.sheets[table];
}

// A table's rows as the sheet holds them.
function rows(s, table) {
  const [head, ...body] = sheetOf(s, table).cells;
  const types = Object.fromEntries(columns(table));
  return body.filter((r) => r && r.some((v) => v !== '' && v !== undefined)).map((r) => Object.fromEntries(head.map((name, i) => {
    const v = r[i] ?? '';
    if (types[name] === 'j') return [name, v === '' ? null : JSON.parse(v)];
    return [name, types[name] === 'b' ? v === '1' : v];
  })));
}
const ids = (s, table) => rows(s, table).map((r) => r.id);

const cell = (type, v) => (v === undefined || v === null ? '' : type === 'j' ? JSON.stringify(v) : type === 'b' ? (v ? '1' : '') : v);
const changed = (s, table) => { s.state.props[`TV_${table}`] = crypto.randomUUID(); };

// Rows written straight to a sheet, as if made `days` ago (30, unless the
// row says when).
function seed(s, table, list, days = 30) {
  const sheet = sheetOf(s, table);
  const types = Object.fromEntries(columns(table));
  for (const row of list) {
    const whole = { id: `${TABLES[table].prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`, created_at: ago(days), updated_at: ago(days), version: 1, ...row };
    sheet.cells.push(sheet.cells[0].map((name) => cell(types[name], whole[name])));
  }
  changed(s, table);
  return sheet.cells.slice(-list.length).map((r) => r[0]);
}

// A row's cells changed in the sheet.
function patch(s, table, id, fields) {
  const sheet = sheetOf(s, table);
  const types = Object.fromEntries(columns(table));
  const line = sheet.cells.find((r) => r && r[0] === id);
  for (const [name, v] of Object.entries(fields)) line[sheet.cells[0].indexOf(name)] = cell(types[name], v);
  changed(s, table);
}

const userId = (s, username) => rows(s, 'Users').find((u) => u.username === username).id;
const lastRun = (s) => s.call(s.owner, 'cleanup.last').data;

// A year from 1 January 2026: a day of January closed, and what closes
// the month.
function closeJanuary(s, day = '2026-01-10') {
  s.call(s.owner, 'start.date.save', { start_date: '2026-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  assert.equal(s.call(s.owner, 'closing.day.close', { date: day, skip_reason: 'Test' }).data.status, 'saved');
  return () => assert.equal(s.call(s.owner, 'month.close', { month: '2026-01', skip_reason: 'Test' }).data.status, 'saved');
}

test('sign-in codes: used ones and those run out more than a day ago go', () => {
  const s = start();
  const user = userId(s, 'owner');
  const [used, old, fresh] = seed(s, 'Device_Codes', [
    { user_id: user, device_hash: 'a', code_hash: 'x', expires_at: ago(-1), tries: 0, used: true },
    { user_id: user, device_hash: 'b', code_hash: 'y', expires_at: ago(2), tries: 0, used: false },
    { user_id: user, device_hash: 'c', code_hash: 'z', expires_at: ago(0.1), tries: 0, used: false },
  ], 3);
  assert.equal(night(s), 2);
  assert.deepEqual(ids(s, 'Device_Codes'), [fresh]);
  assert.ok(!ids(s, 'Device_Codes').includes(used) && !ids(s, 'Device_Codes').includes(old));
  assert.deepEqual(lastRun(s).counts, { codes: 2 });
});

test('sign-ins and trusted devices: ended more than 30 days ago go; live ones stay', () => {
  const s = start();
  const user = userId(s, 'owner');
  const live = ids(s, 'Sessions');
  const session = { user_id: user, token_hash: 't', device: 'Phone', device_hash: 'd', last_used_at: '' };
  const [, , recent] = seed(s, 'Sessions', [
    { ...session, expires_at: ago(-5), revoked: true, updated_at: ago(40) },
    { ...session, expires_at: ago(31), revoked: false },
    { ...session, expires_at: ago(10), revoked: false },
  ], 60);
  const [, trusted] = seed(s, 'Trusted_Devices', [
    { user_id: user, device_hash: 'd', expires_at: ago(-5), revoked: true, updated_at: ago(45) },
    { user_id: user, device_hash: 'e', expires_at: ago(-5), revoked: false },
  ], 60);
  assert.equal(night(s), 3);
  assert.deepEqual(ids(s, 'Sessions'), [...live, recent]);
  assert.deepEqual(ids(s, 'Trusted_Devices'), [trusted]);
  // Everyone is still signed in.
  assert.equal(s.call(s.staff, 'notify.count').data.unread, 0);
});

test('uploaded papers: prepared entries go once the day is closed; an unconfirmed upload is never touched', () => {
  const s = start();
  closeJanuary(s);
  const doc = { file_id: 'FIL-NONE', kind: 'vendor_bill', guess: 'vendor_bill', text: 'Milk 10 x 90', proposal: { target: 'money', entry: { amount: 900 } }, ai_used: false, result: { records: [] }, discard_reason: '', confirmed_by: userId(s, 'manager'), uploaded_by: userId(s, 'manager') };
  const closedDay = '2026-01-10T06:00:00.000Z';
  const [confirmed, attached, discarded, openDay, waiting] = seed(s, 'Intake_Docs', [
    { ...doc, status: 'confirmed', confirmed_at: closedDay },
    { ...doc, status: 'attached', confirmed_at: closedDay },
    { ...doc, status: 'discarded', confirmed_by: '', confirmed_at: '', discard_reason: 'Blurred', updated_at: closedDay },
    { ...doc, status: 'confirmed', confirmed_at: '2026-02-20T06:00:00.000Z' },
    { ...doc, status: 'ready', confirmed_by: '', confirmed_at: '', updated_at: closedDay },
  ]);
  assert.equal(night(s), 3);
  const now = new Map(rows(s, 'Intake_Docs').map((d) => [d.id, d]));
  // The paper's text stays while the paper is kept: the library is searched by it.
  for (const id of [confirmed, attached]) assert.deepEqual([now.get(id).text, now.get(id).proposal, now.get(id).kind, now.get(id).confirmed_by], ['Milk 10 x 90', null, 'vendor_bill', doc.confirmed_by]);
  assert.deepEqual([now.get(discarded).text, now.get(discarded).proposal, now.get(discarded).discard_reason], ['', null, 'Blurred']);
  for (const id of [openDay, waiting]) assert.deepEqual([now.get(id).text, now.get(id).proposal.target], ['Milk 10 x 90', 'money']);
  // The log names what was emptied, without a copy of it.
  const logged = rows(s, 'Audit_Log').find((a) => a.record_id === discarded);
  assert.deepEqual([logged.action, logged.before, logged.after], ['job.cleanup', { text: '***', proposal: '***' }, { text: '', proposal: null }]);
});

test('a discarded upload whose text was cleared is read again when brought back', () => {
  const s = start();
  s.state.ocr['bill.jpg'] = 'Milk Vita\nGrand Total 1140';
  at(s, '2026-01-10T12:00:00');
  const id = s.call(s.owner, 'intake.upload', { name: 'bill.jpg', mime: 'image/jpeg', data: Buffer.from('jpeg bytes').toString('base64') }).data.record_id;
  s.call(s.owner, 'intake.kind', { id, kind: 'vendor_bill' });
  assert.equal(s.call(s.owner, 'intake.discard', { id, reason: 'Wrong paper' }).data.status, 'saved');
  closeJanuary(s);
  assert.equal(night(s, '2026-01-11T03:30:00'), 1);
  const cleared = s.call(s.owner, 'intake.get', { id }).data;
  assert.deepEqual([cleared.status, cleared.text, cleared.proposal], ['discarded', '', null]);
  assert.equal(s.call(s.owner, 'intake.bring_back', { id }).data.status, 'saved');
  const back = s.call(s.owner, 'intake.get', { id }).data;
  assert.deepEqual([back.status, back.text.includes('Grand Total'), back.proposal], ['needs_kind', true, null]);
});

test('notifications: read ones older than 90 days go; never an unread one or an open matter', () => {
  const s = start();
  const owner = userId(s, 'owner');
  // A manager's rent waits for a shareholder: the owner's notification of
  // it is read, and 100 days old.
  s.call(s.manager, 'money.save', { kind: 'expense', date: '2026-03-03', amount: 5000, account_id: s.ids.cash, category_id: s.ids.rent });
  const open = s.call(s.owner, 'notify.list', {}).data.items.find((n) => n.priority === 'high');
  s.call(s.owner, 'notify.read', { id: open.id });
  patch(s, 'Notifications', open.id, { created_at: ago(100), updated_at: ago(100), read_at: ago(99) });
  const note = { user_id: owner, area: 'core', priority: 'normal', key: '', text: { t: 'ntf.digest', p: { sales: 1, profit: 1 } }, link: '', done: null, hidden: false, emailed_at: '' };
  const [read, unread, closed, recent] = seed(s, 'Notifications', [
    { ...note, read_at: ago(99) },
    { ...note, read_at: '' },
    { ...note, key: 'approve:Leaves:LEV-GONE', read_at: ago(99), done: { t: 'ntf.done', p: {} } },
    { ...note, read_at: ago(20), created_at: ago(30), updated_at: ago(20) },
  ], 100);
  assert.equal(night(s), 2);
  const left = ids(s, 'Notifications');
  assert.ok(!left.includes(read) && !left.includes(closed));
  assert.ok(left.includes(unread) && left.includes(recent) && left.includes(open.id));
  assert.equal(rows(s, 'Notifications').find((n) => n.id === open.id).done, null);
});

test('stock-take counts: an applied one\'s go once its day is closed; an unapproved one\'s stay', () => {
  const s = start();
  closeJanuary(s);
  const take = { publisher_id: '', started_by: userId(s, 'owner'), applied_by: '', applied_at: '', result: null, cancel_reason: '', opening: false, sent_by: '', sent_back_reason: '' };
  const [applied, openDay, open] = seed(s, 'Stock_Takes', [
    { ...take, number: 'ST-0001', date: '2026-01-10', status: 'applied', applied_at: '2026-01-10T08:00:00.000Z', result: { counted: 2, changed: 1, more: 1, fewer: 0, waiting: 0 } },
    { ...take, number: 'ST-0002', date: '2026-02-20', status: 'applied', applied_at: '2026-02-20T08:00:00.000Z', result: { counted: 1, changed: 0, more: 0, fewer: 0, waiting: 0 } },
    { ...take, number: 'ST-0003', date: '2026-01-10', status: 'open' },
  ]);
  const count = (takeId, book) => ({ take_id: takeId, book_id: book, printed_price: 400, counted: 3, counted_by: take.started_by });
  const [, , kept1, kept2] = seed(s, 'Stock_Take_Counts', [count(applied, 'BOK-1'), count(applied, 'BOK-2'), count(openDay, 'BOK-1'), count(open, 'BOK-1')]);
  assert.equal(night(s), 2);
  assert.deepEqual(ids(s, 'Stock_Take_Counts'), [kept1, kept2]);
  // The finished stock-take still shows its result.
  assert.equal(s.call(s.owner, 'books.stocktake').data.recent.find((r) => r.number === 'ST-0001').result.counted, 2);
});

test('nightly check results: the last 60 days stay; 500 a night at most; once a night', () => {
  const s = start();
  const check = (days) => ({ date: dayAgo(days), items: [], ran_at: ago(days), by: 'SYSTEM', created_at: ago(days), updated_at: ago(days) });
  const [recent] = seed(s, 'Night_Checks', [check(30), check(61), ...Array.from({ length: 509 }, (_, i) => check(70 + i))]);
  assert.equal(night(s), 500);
  assert.deepEqual(lastRun(s).counts, { night_checks: 500 });
  // The night's own check is there too.
  assert.equal(rows(s, 'Night_Checks').length, 12);
  // Not again the same night, even with more to clear.
  assert.equal(night(s, '2026-03-04T04:30:00'), 0);
  assert.equal(rows(s, 'Night_Checks').length, 12);
  // The rest the next night.
  assert.equal(night(s, '2026-03-05T03:30:00'), 10);
  assert.ok(ids(s, 'Night_Checks').includes(recent));
  assert.equal(rows(s, 'Night_Checks').length, 3);
});

test('day checklist ticks: a closed day\'s go once its month is closed; the closing still shows them; other lists stay', () => {
  const s = start();
  s.call(s.owner, 'steps.tick', { list: 'day', ref: '2026-01-10', step: 'deliveries', done: true });
  s.call(s.owner, 'steps.tick', { list: 'day', ref: '2026-02-20', step: 'deliveries', done: true });
  const closeMonth = closeJanuary(s);
  s.call(s.owner, 'closing.day.close', { date: '2026-02-20', skip_reason: 'Test' });
  const [month, onboarding, unclosed] = seed(s, 'Checklist_Ticks', [
    { list: 'month', ref: '2026-01', step: 'reports', done: true },
    { list: 'onboarding', ref: 'ONB-1', step: 's1', done: true },
    { list: 'day', ref: '2026-01-11', step: 'deliveries', done: true },
  ]);
  // The month still open: nothing goes.
  assert.equal(night(s), 0);
  at(s, '2026-03-04T12:00:00');
  closeMonth();
  assert.equal(night(s, '2026-03-05T03:30:00'), 1);
  const left = rows(s, 'Checklist_Ticks');
  assert.deepEqual(left.filter((t) => t.list === 'day').map((t) => t.ref).sort(), ['2026-01-11', '2026-02-20']);
  assert.ok([month, onboarding, unclosed].every((id) => left.some((t) => t.id === id)));
  const shown = s.call(s.owner, 'closing.day', { date: '2026-01-10' }).data.steps.find((x) => x.id === 'deliveries');
  assert.deepEqual([shown.state, shown.by], ['done', 'Owner']);
});

test('decided rota requests and detail changes move out with the year archive; waiting ones stay live', () => {
  const s = start();
  s.call(s.owner, 'start.date.save', { start_date: '2025-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  const sumi = s.call(s.owner, 'staff.save', { reason: 'Test', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], name: 'Sumi', user_id: userId(s, 'staff'), joined_on: '2025-01-01', salary: 12000 }).data.record_id;
  const request = { kind: 'off', staff_id: sumi, other_date: '', partner_id: '', shift_id: '', reason: '', partner_at: '', decided_by: '', decided_at: '', decide_note: '', asked_by: userId(s, 'staff') };
  const [decided, waiting] = seed(s, 'Rota_Requests', [
    { ...request, date: '2025-05-05', status: 'approved', decided_by: userId(s, 'owner'), decided_at: '2025-05-04T06:00:00.000Z' },
    { ...request, date: '2025-05-06', status: 'waiting' },
  ], 300);
  const change = { staff_id: sumi, phone: '01700000001', email: '', address: '', before: { phone: '', email: '', address: '' }, decided_by: '', decided_at: '', decide_note: '' };
  const [approved, asked] = seed(s, 'Detail_Changes', [
    { ...change, status: 'approved', decided_by: userId(s, 'owner'), decided_at: '2025-05-04T06:00:00.000Z' },
    { ...change, status: 'waiting' },
  ], 300);
  for (let m = 1; m <= 12; m++) assert.equal(s.call(s.owner, 'month.close', { month: `2025-${String(m).padStart(2, '0')}`, skip_reason: 'Test' }).data.status, 'saved');
  assert.equal(s.server.job().year_archive, 1);
  assert.deepEqual(ids(s, 'Rota_Requests'), [waiting]);
  assert.deepEqual(ids(s, 'Detail_Changes'), [asked]);
  // The decided ones are still found (in the closed year), and can't be decided again.
  assert.equal(s.call(s.owner, 'rota.decide', { id: decided, decision: 'accept' }).data.error.fields.id.code, 'val.month_locked');
  assert.equal(s.call(s.owner, 'staff.details.decide', { id: approved, decision: 'accept' }).data.error.code, 'ALREADY_DECIDED');
  // The waiting ones are decided as before.
  assert.equal(s.call(s.owner, 'staff.details.waiting').data.items[0].id, asked);
  assert.equal(s.call(s.owner, 'staff.details.decide', { id: asked, decision: 'accept' }).data.status, 'saved');
});

test('downloaded customer lists: the files go after 30 days; the note of the download stays', () => {
  const s = start();
  const old = s.call(s.manager, 'customers.export', {}).data.data;
  const row = rows(s, 'Customer_Exports')[0];
  patch(s, 'Customer_Exports', row.id, { date: dayAgo(31), created_at: ago(31), updated_at: ago(31) });
  at(s, '2026-03-03T12:05:00');
  const fresh = s.call(s.manager, 'customers.export', {}).data.data;
  assert.equal(night(s), 1);
  const [first, second] = rows(s, 'Customer_Exports');
  assert.deepEqual([first.file_ids, first.by, first.date], [[], userId(s, 'manager'), dayAgo(31)]);
  assert.equal(second.file_ids.length, 2);
  const files = new Map(rows(s, 'Files').map((f) => [f.id, f]));
  for (const id of [old.pdf, old.xlsx]) {
    assert.equal(files.get(id).status, 'removed');
    assert.equal(s.state.files[files.get(id).drive_id].trashed, true);
    assert.equal(s.call(s.manager, 'files.get', { id }).error.code, 'NOT_FOUND');
  }
  assert.equal(s.state.files[files.get(fresh.pdf).drive_id].trashed, false);
  assert.equal(s.call(s.manager, 'files.get', { id: fresh.xlsx }).data.mime, files.get(fresh.xlsx).mime);
});

test('who read an announcement: cleared a year on, once withdrawn or replaced; never a procedure\'s', () => {
  const s = start();
  const doc = { title: 'Eid hours', body: 'Open till 10', audience: 'everyone', staff_ids: [], needs_ack: false, version_no: 1, show_until: '' };
  const [withdrawn, standing, procedure, lastYear] = seed(s, 'Docs', [
    { ...doc, kind: 'announcement', status: 'inactive', published_at: ago(400) },
    { ...doc, kind: 'announcement', status: 'active', version_no: 2, published_at: ago(400) },
    { ...doc, kind: 'sop', status: 'inactive', needs_ack: true, published_at: ago(400) },
    { ...doc, kind: 'announcement', status: 'inactive', published_at: ago(300) },
  ], 400);
  const read = (docId, version) => ({ doc_id: docId, user_id: userId(s, 'staff'), version_no: version, read_at: ago(390), acked_at: '' });
  const [, , current, ack, young] = seed(s, 'Doc_Reads', [read(withdrawn, 1), read(standing, 1), read(standing, 2), read(procedure, 1), read(lastYear, 1)], 390);
  assert.equal(night(s), 2);
  assert.deepEqual(ids(s, 'Doc_Reads'), [current, ack, young]);
  // The announcement still shown stays read for the person.
  assert.equal(s.call(s.staff, 'docs.mine').data.announcements.find((d) => d.id === standing).read, true);
});

test('applicants not hired: deleted with their papers two years on; never a hired one', () => {
  const s = start();
  const history = (stage, days) => [{ stage: 'new', at: ago(days + 30), by: 'Owner', note: '' }, { stage, at: ago(days), by: 'Owner', note: 'x' }];
  const person = { phone: '01700000002', position: 'Barista', source: '', notes: 'Interview notes', offer_salary: null, start_date: '', staff_id: '', interviews: [], references: [], cv_file_id: '', cv_ai: false, cv_suggest: null };
  const [gone, recent, hired, onboarded] = seed(s, 'Applicants', [
    { ...person, name: 'Not taken', stage: 'rejected', history: history('rejected', 800) },
    { ...person, name: 'Withdrew last year', stage: 'withdrawn', history: history('withdrawn', 400) },
    { ...person, name: 'Hired', stage: 'hired', staff_id: 'STF-1', history: history('hired', 800) },
    { ...person, name: 'Left during onboarding', stage: 'withdrawn', staff_id: 'STF-2', history: history('withdrawn', 800) },
  ], 830);
  s.state.files.cv1 = { name: 'cv.pdf', mime: 'application/pdf', data: '', trashed: false };
  s.state.files.cv2 = { name: 'cv2.pdf', mime: 'application/pdf', data: '', trashed: false };
  const file = { name: 'cv.pdf', mime: 'application/pdf', size: 1, sensitive: true, uploaded_by: userId(s, 'owner'), status: 'active' };
  const [cv, hiredCv] = seed(s, 'Files', [
    { ...file, drive_id: 'cv1', checksum: 'c1', record_ids: [gone] },
    { ...file, drive_id: 'cv2', checksum: 'c2', record_ids: [hired, 'STF-1'] },
  ], 830);
  assert.equal(night(s), 1);
  assert.deepEqual(ids(s, 'Applicants'), [recent, hired, onboarded]);
  const files = new Map(rows(s, 'Files').map((f) => [f.id, f]));
  assert.deepEqual([files.get(cv).status, s.state.files.cv1.trashed], ['removed', true]);
  assert.deepEqual([files.get(hiredCv).status, s.state.files.cv2.trashed], ['active', false]);
});

test('nothing is cleared without a backup from the last two days; shareholders are told', () => {
  const s = start();
  const code = (more) => ({ user_id: userId(s, 'owner'), device_hash: 'a', code_hash: 'x', expires_at: ago(5), tries: 0, used: true, ...more });
  const codes = seed(s, 'Device_Codes', [code()], 6);
  // Drive is full: the night's backup fails.
  const real = s.state.files;
  s.state.files = new Proxy(real, { set(t, k, v) { if (String(v.name).startsWith('biblion-')) throw new Error('Drive is full'); t[k] = v; return true; } });
  assert.equal(night(s), 0);
  assert.deepEqual(ids(s, 'Device_Codes'), codes);
  assert.equal(unreadOf(s, s.owner).filter((n) => n.text.t === 'ntf.cleanup_no_backup').length, 1);
  assert.deepEqual([lastRun(s).no_backup, lastRun(s).counts], [true, {}]);
  // The next night's backup works: the code goes. A row changed since
  // that backup waits for the next one.
  s.state.files = real;
  const later = seed(s, 'Device_Codes', [code({ updated_at: new Date(Date.parse('2026-03-05T03:30:00+06:00')).toISOString() })], 6);
  assert.equal(night(s, '2026-03-05T03:30:00'), 1);
  assert.deepEqual(ids(s, 'Device_Codes'), later);
  assert.equal(lastRun(s).no_backup, undefined);
});

test('a rule switched off clears nothing; the others go on; the activity log has the counts and nothing else', () => {
  const s = start();
  assert.equal(setSettings(s, 'backup', { 'cleanup.codes': false }).data.status, 'saved');
  const user = userId(s, 'owner');
  const codes = seed(s, 'Device_Codes', [{ user_id: user, device_hash: 'a', code_hash: 'x', expires_at: ago(5), tries: 0, used: true }], 6);
  seed(s, 'Sessions', [{ user_id: user, token_hash: 't', device: 'Phone', device_hash: 'd', last_used_at: '', expires_at: ago(40), revoked: false }], 70);
  seed(s, 'Night_Checks', [61, 62].map((d) => ({ date: dayAgo(d), items: [], ran_at: ago(d), by: 'SYSTEM' })), 61);
  assert.equal(night(s), 3);
  assert.deepEqual(ids(s, 'Device_Codes'), codes);
  const lines = rows(s, 'Audit_Log').filter((a) => a.action === 'job.cleanup');
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].user_name, lines[0].table_name, lines[0].record_id, lines[0].before, lines[0].after], ['Biblion', '', '', null, { signins: 1, night_checks: 2 }]);
  // The same on the Backup page, for those who manage backups.
  const last = lastRun(s);
  assert.deepEqual([last.counts, last.at], [{ signins: 1, night_checks: 2 }, new Date(Date.parse(`${NIGHT}+06:00`)).toISOString()]);
  assert.equal(s.call(s.manager, 'cleanup.last').error.code, 'FORBIDDEN');
  // Every rule has its switch in Setup → Backups, on to start.
  const switches = s.call(s.owner, 'settings.view').data.areas.backup.filter((i) => i.key.startsWith('cleanup.'));
  assert.equal(switches.length, 10);
  assert.deepEqual(switches.filter((i) => i.value !== true).map((i) => i.key), ['cleanup.codes']);
});
