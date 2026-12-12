// The money screen's helpers on the real server bundle: the person's usual
// choices and last entry (smart defaults), several expenses saved one by
// one, a statement's PDF or photo read for matching (Gemini only with a yes
// given with the call), and a report emailed. Made-up shop and people.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const b64 = (text) => Buffer.from(text).toString('base64');
const day = (n) => `2026-11-${String(n).padStart(2, '0')}`;

test('the money form gets each person\'s own last entry of a kind and the account and vendor they use most', () => {
  const s = shop();
  const dairy = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }).data.record_id;
  const save = (token, fields) => s.call(token, 'money.save', { date: day(20), ...fields }).data;
  save(s.manager, { kind: 'expense', amount: 900, account_id: s.ids.bkash, category_id: s.ids.milk, note: 'Milk for the week' });
  save(s.manager, { kind: 'expense', amount: 950, account_id: s.ids.bkash, category_id: s.ids.milk, reason: 'Again' });
  save(s.manager, { kind: 'expense', amount: 300, account_id: s.ids.cash, category_id: s.ids.rent, reason: 'Small part' });
  save(s.manager, { kind: 'vendor_purchase_paid', amount: 400, account_id: s.ids.cash, party_id: dairy, ref: 'MV-1' });
  // The owner's own entries are not the manager's habits.
  save(s.owner, { kind: 'expense', amount: 5000, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Owner' });
  const { habits } = s.call(s.manager, 'money.boot').data;
  assert.deepEqual(habits.last.expense, { category_id: s.ids.rent, amount: 300, account_id: s.ids.cash, utility: '' });
  assert.deepEqual(habits.last.vendor_purchase_paid, { amount: 400, account_id: s.ids.cash, party_id: dairy, utility: '' });
  // Expenses: bKash twice, the drawer once; Milk's always bKash, Rent's the drawer.
  assert.deepEqual([habits.usual.expense.account_id, habits.usual[`expense|${s.ids.milk}`].account_id, habits.usual[`expense|${s.ids.rent}`].account_id], [s.ids.bkash, s.ids.bkash, s.ids.cash]);
  assert.equal(habits.usual.vendor_purchase_paid.party_id, dairy);
  assert.equal(s.call(s.owner, 'money.boot').data.habits.last.expense.amount, 5000);
});

test('several expenses: each line is its own entry with the usual checks, a bad line refused alone', () => {
  const s = shop();
  const lines = [
    { kind: 'expense', date: day(21), amount: 120, account_id: s.ids.cash, category_id: s.ids.milk, note: 'Milk' },
    { kind: 'expense', date: day(21), amount: 80, account_id: s.ids.cash },
    { kind: 'expense', date: day(21), amount: 3000, account_id: s.ids.cash, category_id: s.ids.rent },
  ];
  const replies = lines.map((l) => s.call(s.manager, 'money.save', l).data);
  assert.deepEqual(replies.map((r) => r.status), ['saved', 'rejected', 'saved']);
  assert.equal(replies[1].error.fields.category_id.code, 'val.required');
  // Rent always waits for a shareholder, as from the money screen.
  assert.deepEqual([replies[0].data.approval, replies[2].data.approval], ['final', 'waiting']);
});

test('a statement\'s PDF or photo is read into lines and nothing is kept; Gemini only with a yes, logged', () => {
  const s = shop();
  const files = () => Object.keys(s.state.files).filter((id) => !s.state.files[id].trashed).length;
  const before = files();
  s.state.ocr['bkash.jpg'] = 'bKash statement\nOpening balance 10,000.00\n04/11/2026 Send money DA1234ABCD 1,500.00 8,500.00\n05/11/2026 Cash in 2,000.00 10,500.00';
  const read = (payload, token = s.owner) => s.call(token, 'statements.read', { name: 'bkash.jpg', mime: 'image/jpeg', data: b64('photo'), ...payload });
  const { data } = read({});
  assert.deepEqual(data.lines.map((l) => [l.date, l.amount, l.ref, l.unsure]), [['2026-11-04', -1500, 'DA1234ABCD', false], ['2026-11-05', 2000, '', false]]);
  assert.equal(data.can_ai, false);
  assert.equal(files(), before);
  assert.equal(read({}, s.staff).error.code, 'FORBIDDEN');
  // A reading that finds nothing offers Gemini, when there is a key and the setting allows it.
  s.state.ocr['faded.pdf'] = 'smudged';
  const faded = (payload) => s.call(s.owner, 'statements.read', { name: 'faded.pdf', mime: 'application/pdf', data: b64('pdf'), ...payload });
  assert.equal(faded({}).data.can_ai, false);
  assert.equal(faded({ consent: true }).error.code, 'CONFLICT');
  setSettings(s, 'reading', { 'intake.gemini_key': 'made-up-key' });
  assert.equal(faded({}).data.can_ai, true);
  s.state.fetch['https://generativelanguage.googleapis.com/v1beta/models/'] = {
    candidates: [{ content: { parts: [{ text: JSON.stringify({ lines: [{ date: '2026-11-06', amount: -250, details: 'Fee', ref: '' }, { date: 'soon', amount: 5 }] }) }] } }],
  };
  const ai = faded({ consent: true }).data;
  assert.deepEqual([ai.ai_read, ai.lines], [true, [{ date: '2026-11-06', amount: -250, note: 'Fee', ref: '', unsure: false }]]);
  const log = s.call(s.owner, 'audit.list', { offset: 0, limit: 100 }).data.items;
  assert.ok(log.some((a) => a.action === 'gemini' && a.reason === 'faded.pdf'));
  setSettings(s, 'reading', { 'intake.ai': 'never' });
  assert.equal(faded({}).data.can_ai, false);
});

test('a report is emailed as PDF (and Excel) to an address typed or picked, by those who may see it, and logged', () => {
  const s = shop();
  s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', email: 'orders@shishirmilk.example', status: 'active' });
  s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'No Mail Ltd', status: 'active' });
  const got = s.call(s.owner, 'reports.get', { report: 'all_money', from: day(1), to: day(30) }).data;
  assert.deepEqual(got.addresses.map((a) => a.name), ['Shishir Milk']);
  const send = (token, fields) => s.call(token, 'reports.email', { report: 'all_money', from: day(1), to: day(30), address: 'orders@shishirmilk.example', ...fields });
  const sent = send(s.owner, { excel: true, message: 'For your records.' }).data;
  assert.deepEqual([sent.status, sent.data.mail], ['saved', 'sent']);
  const mail = s.state.mails.at(-1);
  assert.equal(mail.to, 'orders@shishirmilk.example');
  assert.deepEqual(Array.from(mail.attachments, (n) => n.slice(-4)), ['.pdf', 'xlsx']);
  assert.ok(mail.body.startsWith('For your records.'));
  assert.equal(send(s.owner, {}).data.status, 'saved');
  assert.deepEqual(Array.from(s.state.mails.at(-1).attachments, (n) => n.slice(-4)), ['.pdf']);
  // Only those who see the report may send it.
  assert.equal(send(s.staff, {}).data.error.code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'reports.email', { report: 'all_money', address: 'not an address' }).data.error.fields.address.code, 'val.email');
  const log = s.call(s.owner, 'audit.list', { offset: 0, limit: 100 }).data.items;
  assert.ok(log.some((a) => a.action === 'reports.email' && a.reason.endsWith('→ orders@shishirmilk.example')));
  // No allowance left today: it waits in the outbox.
  s.state.quota = 0;
  assert.equal(send(s.owner, {}).data.data.mail, 'waiting');
});
