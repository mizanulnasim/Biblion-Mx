// Users and roles, managed by owners only (rulebook 2.1–2.4).
// - A user has one role: Owner, Manager or Staff, or a custom role at level
//   1 or 2 with its own permissions.
// - Each person can be given extra permissions or have some taken away;
//   an owner never loses any, and the last active owner can't be disabled.
// - The money accounts a person may use can be set for them.
// - An owner's sign-in is linked to their shareholder record.
// - The password is asked again before making an owner, changing a role or
//   someone's permissions, resetting a password or disabling an owner.

import { AppError } from '../../shared/contract/errors.js';
import { accountOrder } from '../../shared/money/accounts.js';
import { saved } from '../../shared/contract/reply.js';
import { PERMISSIONS, allRoles, roleById } from '../../shared/schema/permissions.js';
import { page } from '../kernel/paging.js';
import { passwordFields } from './auth.js';
import { setting } from '../kernel/settings.js';

const fieldError = (field, code) => new AppError('VALIDATION', {}, { [field]: { code, params: {} } });
const levelOf = (roleId) => (roleById(roleId) || { level: 0 }).level;

function listItem(u) {
  return {
    id: u.id,
    display_name: u.display_name,
    username: u.username,
    role_id: u.role_id,
    status: u.status,
    // May change their own password (shareholders always may).
    own_password: levelOf(u.role_id) === 3 || (u.perm_grants || []).includes('me.password'),
    grants: (u.perm_grants || []).filter((p) => p !== 'me.password'),
    denies: u.perm_denies || [],
    accounts: u.accounts || [],
    shareholder_id: u.shareholder_id || '',
    must_change: Boolean(u.must_change),
    last_login_at: u.last_login_at,
    version: u.version,
  };
}

// What the list's search looks through (Search everything uses it too).
export const userText = (u) => `${u.display_name} ${u.username} ${u.status}`;

function list(ctx, query) {
  const result = page(ctx.db.all('Users'), query, userText);
  return { ...result, items: result.items.map(listItem) };
}

// What the user and role forms choose from.
function options(ctx) {
  const { db } = ctx;
  return {
    // A new sign-in starts with the shop's choice for changing its own password.
    own_password_start: setting(db, 'users.own_password'),
    roles: allRoles().map((r) => ({
      id: r.id, name: r.name, level: r.level, custom: Boolean(r.custom), status: r.status || 'active', permissions: r.permissions,
      version: r.custom ? (db.get('Roles', r.id) || {}).version : null,
    })),
    accounts: db.all('Money_Accounts').filter((a) => a.status === 'active').sort(accountOrder).map((a) => ({ id: a.id, name: a.name, kind: a.kind })),
    shareholders: db.all('Shareholders').filter((s) => s.status === 'active').map((s) => ({ id: s.id, name: s.name })),
  };
}

const activeOwners = (users) => users.filter((u) => u.status === 'active' && levelOf(u.role_id) === 3);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function save(ctx, input) {
  const { db } = ctx;
  const users = db.all('Users');
  if (users.some((u) => u.username === input.username && u.id !== input.id)) throw fieldError('username', 'val.taken');
  const role = roleById(input.role_id);
  if (!role || (role.custom && role.status !== 'active')) throw fieldError('role_id', 'val.not_found');
  const owner = role.level === 3;
  const grants = [...new Set((input.grants || []).map((g) => g.perm))].filter((p) => PERMISSIONS.includes(p) && p !== 'me.password');
  const denies = owner ? [] : [...new Set((input.denies || []).map((g) => g.perm))].filter((p) => PERMISSIONS.includes(p));
  const accounts = owner ? [] : [...new Set((input.accounts || []).map((a) => a.id))];
  for (const id of accounts) if (!db.get('Money_Accounts', id)) throw fieldError('accounts', 'val.not_found');
  if (input.shareholder_id && (!owner || !db.get('Shareholders', input.shareholder_id))) throw fieldError('shareholder_id', owner ? 'val.not_found' : 'val.owner_only');
  if (input.shareholder_id && users.some((u) => u.id !== input.id && u.shareholder_id === input.shareholder_id)) throw fieldError('shareholder_id', 'val.taken');
  // Passwords are set by owners; others change their own only when allowed.
  const fields = {
    display_name: input.display_name, username: input.username, role_id: input.role_id, status: input.status,
    perm_grants: input.own_password && !owner ? [...grants, 'me.password'] : grants, perm_denies: denies, accounts, shareholder_id: owner ? input.shareholder_id || '' : '',
  };
  if (!input.id) {
    if (!input.password) throw fieldError('password', 'val.required');
    if (owner) ctx.confirm();
    const row = db.insert('Users', { ...fields, settings: {}, failed_attempts: 0, ...passwordFields(input.password), must_change: true });
    return saved(row.id, listItem(row));
  }

  const current = users.find((u) => u.id === input.id);
  if (!current) throw new AppError('NOT_FOUND');
  if (!input.version) throw fieldError('version', 'val.required');
  if (current.id === ctx.user.id && (input.status !== 'active' || input.role_id !== current.role_id)) {
    throw fieldError(input.status !== 'active' ? 'status' : 'role_id', 'val.not_self');
  }
  const wasOwner = levelOf(current.role_id) === 3;
  if (wasOwner && (input.status !== 'active' || !owner) && activeOwners(users).length <= 1) throw fieldError('role_id', 'val.last_owner');
  const risky = input.role_id !== current.role_id || Boolean(input.password)
    || !sameSet(fields.perm_grants, current.perm_grants || []) || !sameSet(denies, current.perm_denies || [])
    || (wasOwner && input.status !== 'active');
  if (risky) ctx.confirm();
  const patch = input.password ? { ...fields, ...passwordFields(input.password), failed_attempts: 0, locked_until: '', must_change: true } : fields;
  const row = db.update('Users', current, patch, input.version);
  return saved(row.id, listItem(row));
}

// A custom role: level 1 or 2 and its permissions. Changing one asks for
// the password again.
function saveRole(ctx, input) {
  const { db } = ctx;
  const rows = db.all('Roles');
  const builtIn = allRoles().filter((r) => !r.custom);
  const taken = (name) => name.toLowerCase() === input.name.toLowerCase();
  if (rows.some((r) => r.id !== input.id && taken(r.name)) || builtIn.some((r) => input.name.toLowerCase() === r.id.slice(4).toLowerCase())) throw fieldError('name', 'val.taken');
  const fields = { name: input.name, level: input.level, permissions: [...new Set(input.permissions.map((p) => p.perm))].filter((p) => PERMISSIONS.includes(p)), status: input.status };
  if (input.status !== 'active' && input.id && db.all('Users').some((u) => u.role_id === input.id && u.status === 'active')) throw fieldError('status', 'val.role_in_use');
  ctx.confirm();
  if (!input.id) return saved(db.insert('Roles', fields).id);
  const row = db.get('Roles', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  db.update('Roles', row, fields, input.version);
  return saved(row.id);
}

export const USER_HANDLERS = {
  'users.list': list,
  'users.options': options,
  'users.save': save,
  'roles.save': saveRole,
};
