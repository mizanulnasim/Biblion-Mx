// Users, roles and permissions (rulebook 2): the password asked again,
// custom roles, grants and denies, usable money accounts, what staff see,
// and shareholders who are not staff.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { shop } from './shop.mjs';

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
