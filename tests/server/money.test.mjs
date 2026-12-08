// Money on the real server bundle: setup lists, saving, duplicate prompts,
// approvals, corrections, cancellations and balances.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, settingsOf, unreadOf } from './shop.mjs';

const expense = (ids, more = {}) => ({ kind: 'expense', date: '2026-11-20', amount: 500, account_id: ids.cash, category_id: ids.milk, ...more });

test('setup: one cash drawer, and similar category names are pointed out', () => {
  const { call, owner } = shop();
  const second = call(owner, 'setup.account.save', { name: 'Drawer 2', kind: 'drawer', status: 'active' }).data;
  assert.equal(second.error.fields.kind.code, 'val.one_drawer');
  const similar = call(owner, 'setup.category.save', { name: 'Milks', area: 'cafe', status: 'active' }).data;
  assert.deepEqual(similar.error.fields.name, { code: 'val.similar', params: { name: 'Milk' } });
  assert.equal(call(owner, 'setup.category.save', { name: 'Milks', area: 'cafe', status: 'active', confirm_similar: true }).data.status, 'saved');
  call(owner, 'setup.category.save', { name: 'Utilities', area: 'shared', status: 'active' });
  assert.deepEqual(call(owner, 'setup.category.save', { name: 'Utility', area: 'shared', status: 'active' }).data.error.fields.name.params, { name: 'Utilities' });
});

test('staff never reach the money screen', () => {
  const { call, staff, ids } = shop();
  assert.equal(call(staff, 'money.boot').error.code, 'FORBIDDEN');
  assert.equal(call(staff, 'money.save', expense(ids)).error.code, 'FORBIDDEN');
});

test('each kind checks its own fields', () => {
  const { call, owner, ids } = shop();
  const r = call(owner, 'money.save', { kind: 'transfer', date: '2026-11-20', amount: 10, account_id: ids.cash, to_account_id: ids.cash }).data;
  assert.deepEqual(r.error.fields, { to_account_id: { code: 'val.same_account', params: {} } });
  const r2 = call(owner, 'money.save', { kind: 'expense', date: '2026-02-30', amount: 0 }).data;
  assert.deepEqual(Object.keys(r2.error.fields).sort(), ['amount', 'date']);
  const r3 = call(owner, 'money.save', { kind: 'loan_repayment', date: '2026-11-20', amount: 10, account_id: ids.cash, party_id: ids.karim }).data;
  assert.deepEqual(r3.error.fields, { direction: { code: 'val.required', params: {} } });
});

test('a manager\'s entry within the rules is final; over the limit or in a ticked category it waits', () => {
  const { call, manager, ids } = shop();
  assert.equal(call(manager, 'money.save', expense(ids, { amount: 2000 })).data.data.approval, 'final');
  const big = call(manager, 'money.save', expense(ids, { amount: 2500, date: '2026-11-01' })).data.data;
  assert.equal(big.approval, 'waiting');
  assert.deepEqual(big.reasons.map((r) => r.code), ['approve.why.over_limit']);
  const rent = call(manager, 'money.save', expense(ids, { amount: 100, category_id: ids.rent })).data.data;
  assert.deepEqual(rent.reasons.map((r) => r.code), ['approve.why.category']);
});

test('a kind outside the manager\'s permissions is saved as a request; owner pay cannot be requested', () => {
  const { call, manager, ids } = shop();
  const income = call(manager, 'money.save', { kind: 'income', date: '2026-11-20', amount: 50, account_id: ids.cash }).data.data;
  assert.deepEqual(income.reasons.map((r) => r.code), ['approve.why.request']);
  assert.equal(call(manager, 'money.save', { kind: 'owner_salary', date: '2026-11-20', amount: 50, account_id: ids.cash, party_id: ids.karim }).data.error.code, 'FORBIDDEN');
});

test('S1: a duplicate asks for a reason; answered with the same op_id it saves once and waits', () => {
  const { call, manager, owner, ids } = shop();
  call(manager, 'money.save', expense(ids));
  const op = crypto.randomUUID();
  const first = call(manager, 'money.save', expense(ids, { date: '2026-11-22' }), op).data;
  assert.equal(first.status, 'needs_input');
  assert.equal(first.prompt.warnings[0].code, 'dup.twin');
  assert.equal(first.prompt.warnings[0].existing[0].category, 'Milk');
  const answered = call(manager, 'money.save', expense(ids, { date: '2026-11-22', reason: 'Two deliveries that week' }), op).data;
  assert.equal(answered.status, 'saved');
  assert.deepEqual(answered.data.reasons.map((r) => r.code), ['approve.why.duplicate']);
  const again = call(manager, 'money.save', expense(ids, { date: '2026-11-22', reason: 'Two deliveries that week' }), op).data;
  assert.deepEqual(again, answered);
  assert.equal(call(owner, 'money.list', { q: '2026-11-22' }).data.total, 1);
});

test('the daily report counts expenses paid from the drawer before the day\'s shift is entered', () => {
  const { call, manager, owner, ids } = shop();
  call(manager, 'money.save', expense(ids, { amount: 650 }));
  const rows = call(owner, 'reports.get', { report: 'daily', date: '2026-11-20' }).data.model.blocks.flatMap((b) => b.rows || []);
  assert.equal(rows.find((r) => r.label && r.label.t === 'rep.expenses_drawer').value, 650);
});

test('searching money for an amount typed with a thousands comma or in Bangla digits finds it', () => {
  const { call, manager, owner, ids } = shop();
  call(manager, 'money.save', expense(ids, { amount: 3250 }));
  for (const q of ['3250', '3,250', '৩,২৫০']) assert.deepEqual(call(owner, 'money.list', { q }).data.items.map((e) => e.amount), [3250], q);
});

test('an expense and income of the same amount become one transfer, cancelling the other half', () => {
  const { call, owner, ids } = shop();
  const income = call(owner, 'money.save', { kind: 'income', date: '2026-11-20', amount: 500, account_id: ids.bkash }).data.record_id;
  const prompt = call(owner, 'money.save', expense(ids)).data.prompt;
  const fix = prompt.warnings.find((w) => w.code === 'dup.transfer_pair').fix;
  const transfer = call(owner, 'money.save', { ...fix, reason: 'Cash put into bKash' }).data;
  assert.equal(transfer.status, 'saved');
  const half = call(owner, 'money.get', { id: income }).data.entry;
  assert.equal(half.status, 'cancelled');
  assert.equal(half.replaced_by, transfer.record_id);
  const boot = call(owner, 'money.boot').data;
  assert.equal(boot.accounts.find((a) => a.id === ids.cash).balance, 500);
  assert.equal(boot.accounts.find((a) => a.id === ids.bkash).balance, 500);
});

test('approvals: a shareholder approves; nobody approves their own entry', () => {
  const { call, manager, owner, ids } = shop();
  const waiting = call(manager, 'money.save', expense(ids, { amount: 5000 })).data.record_id;
  assert.equal(call(manager, 'money.approve', { id: waiting }).error.code, 'FORBIDDEN');
  const home = call(owner, 'home.view').data;
  assert.deepEqual(home.waiting.entries.map((w) => w.id), [waiting]);
  assert.equal(call(owner, 'money.approve', { id: waiting }).data.status, 'saved');
  assert.equal(call(owner, 'home.view').data.waiting.entries.length, 0);
  // A manager's own request can't be approved by a shareholder who is also the person who entered it.
  const own = call(owner, 'money.save', expense(ids, { amount: 9000, date: '2026-10-01' })).data;
  assert.equal(own.data.approval, 'final');
});

test('corrections replace; the person who entered may change it only while it waits', () => {
  const { call, manager, owner, ids } = shop();
  const finalId = call(manager, 'money.save', expense(ids, { amount: 100 })).data.record_id;
  assert.equal(call(manager, 'money.cancel', { id: finalId, reason: 'mistake' }).data.error.code, 'FORBIDDEN');
  const waitId = call(manager, 'money.save', expense(ids, { amount: 3000, date: '2026-11-02' })).data.record_id;
  const fixed = call(manager, 'money.save', expense(ids, { amount: 300, date: '2026-11-02', replaces: waitId })).data;
  assert.equal(fixed.status, 'saved');
  const detail = call(owner, 'money.get', { id: fixed.record_id }).data;
  assert.equal(detail.history.length, 1);
  assert.equal(detail.history[0].status, 'replaced');
  // S7: correcting the old entry again fails clearly, and makes no second replacement.
  const twice = call(owner, 'money.save', expense(ids, { amount: 310, date: '2026-11-02', replaces: waitId })).data;
  assert.equal(twice.error.code, 'CONFLICT');
  assert.equal(twice.error.params.by, 'Manager');
});

test('cancelling needs a reason, keeps the row, and stops it counting', () => {
  const { call, owner, ids } = shop();
  const entry = call(owner, 'money.save', expense(ids, { amount: 200 })).data.record_id;
  assert.equal(call(owner, 'money.cancel', { id: entry, reason: '' }).data.error.fields.reason.code, 'val.required');
  assert.equal(call(owner, 'money.cancel', { id: entry, reason: 'Entered twice' }).data.status, 'saved');
  assert.equal(call(owner, 'money.boot').data.accounts.find((a) => a.id === ids.cash).balance, 1000);
  assert.equal(call(owner, 'money.list', { state: 'cancelled' }).data.total, 1);
  const log = call(owner, 'audit.list', { q: 'money.cancel' }).data.items[0];
  assert.equal(log.reason, 'Entered twice');
});

test('balances: accounts, dues and shareholder loans', () => {
  const { call, owner, ids } = shop();
  call(owner, 'money.save', { kind: 'due_taken', date: '2026-11-20', amount: 200, party_id: ids.rahim });
  call(owner, 'money.save', { kind: 'due_collected', date: '2026-11-21', amount: 100, account_id: ids.cash, party_id: ids.rahim });
  call(owner, 'money.save', { kind: 'loan_to_shareholder', date: '2026-11-21', amount: 400, account_id: ids.cash, party_id: ids.karim });
  const boot = call(owner, 'money.boot').data;
  assert.equal(boot.contacts.find((c) => c.id === ids.rahim).due, 400);
  assert.equal(boot.shareholders.find((s) => s.id === ids.karim).loan, 400);
  assert.equal(boot.accounts.find((a) => a.id === ids.cash).balance, 1000 + 100 - 400);
});

test('managers see only their own entries and no balances', () => {
  const { call, manager, owner, ids } = shop();
  call(owner, 'money.save', expense(ids, { amount: 111 }));
  call(manager, 'money.save', expense(ids, { amount: 222, date: '2026-11-10' }));
  const list = call(manager, 'money.list').data;
  assert.deepEqual(list.items.map((i) => i.amount), [222]);
  assert.equal(call(manager, 'money.boot').data.accounts[0].balance, null);
});

test('approval settings change the rules', () => {
  const { call, manager, owner, ids } = shop();
  assert.equal(call(owner, 'settings.approvals.save', { ...settingsOf({ call, owner }, 'approvals'), 'approve.money_limit': 100, 'approve.rule.expense': 'shareholder' }).data.status, 'saved');
  assert.equal(call(manager, 'settings.approvals.save', { 'approve.money_limit': 100 }).error.code, 'FORBIDDEN');
  const r = call(manager, 'money.save', expense(ids, { amount: 150 })).data.data;
  assert.deepEqual(r.reasons.map((x) => x.code), ['approve.why.over_limit', 'approve.why.kind_rule']);
});

test('a recurring expense reminds on its day with the money screen filled in, until the month\'s one is entered', () => {
  const s = shop();
  const day = Number(new Date(Date.now() + 6 * 3600000).toISOString().slice(8, 10));
  const id = s.call(s.owner, 'list.recurring_expenses.save', { name: 'Internet bill', category_id: s.ids.milk, account_id: s.ids.cash, amount: 1500, day, status: 'active' }).data.record_id;
  assert.ok(id);
  s.server.job();
  const reminder = () => s.call(s.manager, 'notify.list', {}).data.items.find((n) => n.text.t === 'ntf.recurring_due');
  assert.equal(reminder().text.p.name, 'Internet bill');
  assert.match(reminder().link, /kind=expense&category_id=.+&amount=1500/);
  assert.equal(reminder().done, null);
  s.call(s.manager, 'money.save', { kind: 'expense', date: new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10), amount: 1500, account_id: s.ids.cash, category_id: s.ids.milk });
  s.server.job();
  assert.equal(reminder().done.t, 'ntf.done');
  // Its category can't be deleted while the recurring expense names it.
  const used = (table, id) => {
    const row = s.call(s.owner, 'setup.money').data.categories.find((x) => x.id === id);
    return s.call(s.owner, 'setup.item.remove', { table, id, version: row.version }).data.error;
  };
  // The month's expense and the recurring expense.
  assert.deepEqual(used('Expense_Categories', s.ids.milk), { code: 'IN_USE', params: { count: 2 }, fields: null });
});

test('an expense claim: sent with its receipt, approved by the ladder, paid through an expense; guard G links a matching expense', () => {
  const s = shop();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id, joined_on: '2026-01-01' });
  const date = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  // The receipt picked in the form is kept first, and filed on the claim once it is sent.
  const receipt = s.call(s.staff, 'files.stage', { name: 'receipt.jpg', mime: 'image/jpeg', data: Buffer.from('jpeg').toString('base64') }).data.record_id;
  const sent = s.call(s.staff, 'claims.send', { date, category_id: s.ids.milk, amount: 340, note: 'Milk for the café' }).data;
  const id = sent.record_id;
  assert.equal(s.call(s.staff, 'files.link', { record_id: id, files: [{ id: receipt }] }).data.status, 'saved');
  const mine = () => s.call(s.staff, 'claims.mine').data.items[0];
  assert.equal(mine().file_id, receipt);
  // Waiting for a manager: the staff member can't decide their own.
  assert.ok(s.call(s.manager, 'notify.list', {}).data.items.some((n) => n.text.t === 'ntf.claim_waiting'));
  assert.equal(s.call(s.manager, 'claims.decide', { id, decision: 'reject' }).data.error.fields.note.code, 'val.required');
  s.call(s.manager, 'claims.decide', { id, decision: 'accept' });
  assert.equal(mine().status, 'approved');
  // An expense of the same amount: guard G offers the claim.
  const pay = { kind: 'expense', date, amount: 340, account_id: s.ids.cash, category_id: s.ids.milk };
  const ask = s.call(s.manager, 'money.save', pay).data;
  assert.deepEqual(ask.prompt.warnings.find((w) => w.code === 'dup.claim_open').claims.map((c) => c.id), [id]);
  assert.equal(s.call(s.manager, 'money.save', { ...pay, amount: 300, claim_id: id }).data.error.fields.amount.code, 'val.claim_amount');
  const paid = s.call(s.manager, 'money.save', { ...pay, claim_id: id, reason: 'Paying the claim' }).data;
  assert.equal(paid.status, 'saved');
  assert.deepEqual([mine().status, mine().entry_id], ['paid', paid.record_id]);
  assert.ok(unreadOf(s, s.staff).some((n) => n.text.t === 'msg.claim_paid'));
  // Paying it again is refused; another expense of the amount is warned.
  assert.equal(s.call(s.manager, 'money.save', { ...pay, claim_id: id }).data.error.fields.claim_id.code, 'val.claim_not_open');
  assert.ok(s.call(s.manager, 'money.save', { ...pay, category_id: s.ids.milk, date }).data.prompt.warnings.some((w) => w.code === 'dup.claim_paid'));
});

test('a statement matched against an account: matched, on the statement only, in the app only', () => {
  const s = shop();
  const date = (d) => `2026-11-${d}`;
  s.call(s.owner, 'start.date.save', { start_date: '2026-11-01' });
  s.call(s.owner, 'money.save', { kind: 'expense', date: date('02'), amount: 400, account_id: s.ids.cash, category_id: s.ids.milk });
  s.call(s.owner, 'money.save', { kind: 'income', date: date('05'), amount: 900, account_id: s.ids.cash, note: 'Hall hire' });
  const r = s.call(s.owner, 'statements.match', { account_id: s.ids.cash, lines: [{ date: date('03'), amount: -400, note: 'Milk', ref: '' }, { date: date('04'), amount: -60, note: 'Fee', ref: '' }] }).data;
  assert.deepEqual([r.matched.length, r.missing.map((l) => l.note), r.extra.map((e) => e.amount)], [1, ['Fee'], []]);
  // The income on the 5th is after the statement's last date, so not listed.
  assert.equal(s.call(s.manager, 'statements.match', { account_id: s.ids.cash, lines: [] }).error.code, 'FORBIDDEN');
});

test('an amount far from the usual for its category is warned, and saved with a reason', () => {
  const { call, owner, ids } = shop();
  for (const amount of [900, 950, 1000]) call(owner, 'money.save', expense(ids, { amount, note: `Milk ${amount}` }));
  const far = call(owner, 'money.save', expense(ids, { amount: 9000 })).data;
  assert.equal(far.status, 'needs_input');
  assert.deepEqual(far.prompt.warnings.map((w) => [w.code, w.params]), [['warn.amount', { amount: 9000, usual: 950 }]]);
  // Near the usual: no warning.
  assert.equal(call(owner, 'money.save', expense(ids, { amount: 1200 })).data.status, 'saved');
  assert.equal(call(owner, 'money.save', expense(ids, { amount: 9000, reason: 'A month of milk at once' })).data.status, 'saved');
});

test('the accounts come in one order on the money screen and in Setup: drawer, mobile money, bank, held by a person', () => {
  const { call, owner } = shop();
  call(owner, 'setup.account.save', { name: 'Agrani Bank', kind: 'bank', opening: 0, status: 'active' });
  const kinds = (action) => call(owner, action).data.accounts.map((a) => a.kind);
  const order = ['drawer', 'bkash', 'bank', 'owner'];
  for (const action of ['money.boot', 'setup.money']) {
    const places = kinds(action).map((k) => order.indexOf(k));
    assert.ok(places.includes(0) && places.includes(1) && places.includes(2), action);
    assert.deepEqual(places, [...places].sort((a, b) => a - b), action);
  }
});
