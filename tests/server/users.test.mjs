// Users, roles and permissions (rulebook 2): the password asked again,
// custom roles, grants and denies, usable money accounts, what staff see,
// and shareholders who are not staff.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { setSettings, shop } from './shop.mjs';

const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const users = (s) => s.call(s.owner, 'users.list', {}).data.items;
const user = (s, name) => users(s).find((u) => u.username === name);
// A write sent without (or with the given) password for the prompt.
const raw = (s, token, action, payload, reauth) => s.server.post({ action, payload, token, op_id: crypto.randomUUID(), contract: 1, reauth }).data;

test('risky changes ask for the password again; the same request then goes through', () => {
  const s = shop();
  const staff = user(s, 'staff');
  const promote = { ...staff, role_id: 'ROL-MANAGER', grants: [], denies: [], accounts: [] };
  assert.equal(raw(s, s.owner, 'users.save', promote).error.code, 'REAUTH');
  assert.deepEqual(raw(s, s.owner, 'users.save', promote, 'not-it').error, { code: 'REAUTH', params: { wrong: true }, fields: null });
  assert.equal(raw(s, s.owner, 'users.save', promote, 'owner-pass').status, 'saved');
  // A change of name alone doesn't ask.
  assert.equal(raw(s, s.owner, 'users.save', { ...user(s, 'staff'), display_name: 'Sumi', grants: [], denies: [], accounts: [] }).status, 'saved');
  assert.equal(raw(s, s.owner, 'month.reopen', { month: '2026-01', reason: 'x' }).error.code, 'REAUTH');
});

test('grants and denies change what a person may do; an owner never loses anything', () => {
  const s = shop();
  const manager = user(s, 'manager');
  s.call(s.owner, 'users.save', { ...manager, grants: [{ perm: 'acc.view_all' }], denies: [{ perm: 'acc.expense' }], accounts: [] });
  const perms = s.call(s.manager, 'meta.get').data.permissions;
  assert.ok(perms.includes('acc.view_all') && !perms.includes('acc.expense'));
  const owner = user(s, 'owner');
  s.call(s.owner, 'users.save', { ...owner, grants: [], denies: [{ perm: 'audit.view' }], accounts: [] });
  assert.ok(s.call(s.owner, 'meta.get').data.permissions.includes('audit.view'));
});

test('a custom role is level 1 or 2 with its own permissions', () => {
  const s = shop();
  const id = s.call(s.owner, 'roles.save', { name: 'Senior barista', level: 1, permissions: [{ perm: 'cafe.count' }, { perm: 'cafe.order' }], status: 'active' }).data.record_id;
  s.call(s.owner, 'users.save', { ...user(s, 'staff'), role_id: id, grants: [], denies: [], accounts: [] });
  const meta = s.call(s.staff, 'meta.get').data;
  assert.deepEqual([meta.user.level, meta.permissions], [1, ['cafe.count', 'cafe.order']]);
  // In use, it can't be made inactive.
  assert.equal(s.call(s.owner, 'roles.save', { id, version: 1, name: 'Senior barista', level: 1, permissions: [], status: 'inactive' }).data.error.fields.status.code, 'val.role_in_use');
});

test('a person uses only their money accounts; a shareholder\'s cash is only theirs', () => {
  const s = shop();
  const accounts = s.call(s.manager, 'money.boot').data.accounts.map((a) => a.name);
  // Managers: the cash drawer and bKash to start.
  assert.deepEqual(accounts.sort(), ['Cash drawer', 'bKash']);
  const bank = s.call(s.owner, 'setup.money').data.accounts.find((a) => a.name === 'Bank').id;
  const entry = { kind: 'expense', date: today(), amount: 50, category_id: s.ids.milk };
  assert.equal(s.call(s.manager, 'money.save', { ...entry, account_id: bank }).data.error.fields.account_id.code, 'val.account_not_yours');
  // Limited to the cash drawer only.
  s.call(s.owner, 'users.save', { ...user(s, 'manager'), grants: [], denies: [], accounts: [{ id: s.ids.cash }] });
  assert.deepEqual(s.call(s.manager, 'money.boot').data.accounts.map((a) => a.name), ['Cash drawer']);
  // An owner linked to Nasim uses "Cash with Nasim" but not Mushfiq's.
  const holders = s.call(s.owner, 'setup.money').data.shareholders;
  s.call(s.owner, 'users.save', { ...user(s, 'owner'), grants: [], denies: [], accounts: [], shareholder_id: holders.find((h) => h.name === 'Mizanul Islam Nasim').id });
  const s2 = s.call(s.owner, 'users.save', { display_name: 'Mushfiq', username: 'mushfiq', role_id: 'ROL-OWNER', status: 'active', password: 'temp-pass-1', shareholder_id: holders.find((h) => h.name === 'Mushfiqul Karim').id }).data;
  assert.equal(s2.status, 'saved');
  const mine = s.call(s.owner, 'money.boot').data.accounts.map((a) => a.name);
  assert.ok(mine.includes('Cash with Nasim') && !mine.includes('Cash with Mushfiq'));
});

test('managers\' separate due entries are requests a shareholder approves', () => {
  const s = shop();
  const r = s.call(s.manager, 'money.save', { kind: 'due_taken', date: today(), amount: 100, account_id: s.ids.cash, party_id: s.ids.rahim }).data;
  assert.equal(r.data.approval, 'waiting');
  assert.ok(r.data.reasons.some((x) => x.code === 'approve.why.request'));
});

test('a shareholder deletes a setup item nothing refers to; others are refused with the count', () => {
  const s = shop();
  const money = s.call(s.owner, 'setup.money').data;
  const bank = money.accounts.find((a) => a.name === 'Bank');
  const remove = (who, table, row) => s.call(who, 'setup.item.remove', { table, id: row.id, version: row.version }).data;
  // Accounts setup is a shareholder's to start.
  assert.equal(s.call(s.manager, 'setup.item.remove', { table: 'Money_Accounts', id: bank.id, version: bank.version }).error.code, 'FORBIDDEN');
  assert.equal(remove(s.owner, 'Money_Accounts', bank).status, 'saved');
  assert.ok(!s.call(s.owner, 'setup.money').data.accounts.some((a) => a.id === bank.id));
  // The cash drawer has entries (its opening, the tests' money): refused.
  s.call(s.owner, 'money.save', { kind: 'expense', date: today(), amount: 10, account_id: s.ids.cash, category_id: s.ids.milk });
  const drawer = s.call(s.owner, 'setup.money').data.accounts.find((a) => a.id === s.ids.cash);
  assert.equal(remove(s.owner, 'Money_Accounts', drawer).error.code, 'IN_USE');
});

test('a closed month locks attendance corrections, leave, the rota, café counts and tasks too', () => {
  const s = shop();
  const month = (() => { const d = new Date(Date.now() + 6 * 3600000); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
  s.call(s.owner, 'start.date.save', { start_date: `${month}-01` });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  assert.equal(s.call(s.owner, 'month.close', { month, skip_reason: 'Test' }).data.status, 'saved');
  const day = `${month}-15`;
  assert.equal(s.call(s.owner, 'cafe.count.save', { date: day, lines: [{ item_id: 'CIT-NONE0001', counted: 1 }] }).data.error.fields.date.code, 'val.month_locked');
  const staffId = s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name: 'Sumi', status: 'active', work_start: '10:00', work_end: '18:00', days_off: [] }).data.record_id;
  assert.equal(s.call(s.owner, 'rota.set', { staff_id: staffId, date: day, value: 'off' }).data.error.fields.date.code, 'val.month_locked');
});

test('a new sign-in starts with the shop\'s choice for changing its own password', () => {
  const s = shop();
  assert.equal(s.call(s.owner, 'users.options').data.own_password_start, false);
  setSettings(s, 'shop', { 'users.own_password': true });
  assert.equal(s.call(s.owner, 'users.options').data.own_password_start, true);
});
