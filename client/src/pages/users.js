// Users: who can sign in, their role and whether they are active; on top of
// the role, permissions given or taken away (grouped by area); the money
// accounts they may use; an owner's shareholder record; and custom roles.
// Risky changes ask for the password again (the server says when).

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { getState } from '../core/state.js';
import { dateShortTime } from '../core/format.js';
import { mountSessions } from '../ui/sessions.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { PERMISSION_AREAS, PERMISSION_INFO, PERMISSION_KINDS } from '../../../shared/schema/permissions.js';
import { tips } from '../ui/tip.js';

const STATUS = { active: ['users.active', 'ok'], inactive: ['users.inactive', 'muted'] };
const STATUS_OPTIONS = () => [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }];
const roleName = (r) => (r.custom ? r.name : t(r.name));
const permLabel = (p) => `${t(PERMISSION_INFO[p][2])} (${t(PERMISSION_KINDS[PERMISSION_INFO[p][1]])})`;
const byArea = (area) => Object.keys(PERMISSION_INFO).filter((p) => PERMISSION_INFO[p][0] === area && p !== 'me.password');

// Each permission as the role has it, given, or taken away.
function permissionsBlock(user, roles) {
  const role = roles.find((r) => r.id === (user ? user.role_id : 'ROL-STAFF')) || { permissions: [] };
  const state = (p) => (user && user.grants.includes(p) ? 'grant' : user && user.denies.includes(p) ? 'deny' : '');
  return html`<div class="perm-groups"><p class="help">${t('users.perms_help')}</p>
    ${Object.keys(PERMISSION_AREAS).map((area) => html`<details class="perm-area"><summary>${t(PERMISSION_AREAS[area])}</summary>
      ${byArea(area).map((p) => html`<div class="field field-inline"><label for="perm-${p}">${permLabel(p)}</label>
        <select id="perm-${p}" name="perm:${p}">
          <option value="" ${state(p) === '' ? 'selected' : ''}>${t(role.permissions.includes(p) ? 'users.perm_role_yes' : 'users.perm_role_no')}</option>
          <option value="grant" ${state(p) === 'grant' ? 'selected' : ''}>${t('users.perm_grant')}</option>
          <option value="deny" ${state(p) === 'deny' ? 'selected' : ''}>${t('users.perm_deny')}</option>
        </select></div>`)}</details>`)}</div>`;
}

function userForm(user, options) {
  const isSelf = user && user.id === getState().meta.user.id;
  const roles = options.roles.filter((r) => r.status === 'active' || (user && r.id === user.role_id));
  const fields = [
    { name: 'display_name', label: t('users.name'), required: true },
    { name: 'username', label: t('signin.username'), help: t('setup.username_help'), required: true },
    { name: 'role_id', label: t('users.role'), type: 'select', required: true, options: roles.map((r) => ({ value: r.id, label: roleName(r) })), help: isSelf ? t('users.self_help') : '' },
    { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() },
    { name: 'shareholder_id', label: t('users.shareholder'), type: 'select', placeholder: '—', options: options.shareholders.map((h) => ({ value: h.id, label: h.name })), help: t('users.shareholder_help') },
    { name: 'accounts', label: t('users.accounts'), type: 'checks', options: options.accounts.map((a) => ({ value: a.id, label: a.name })), help: t('users.accounts_help') },
    { name: 'own_password', label: t('users.own_password'), type: 'checkbox', help: t('users.own_password_help') },
    {
      name: 'password', label: user ? t('users.new_password') : t('signin.password'), type: 'password',
      help: user ? t('users.new_password_help') : t('users.temp_password_help'), autocomplete: 'new-password', required: !user,
    },
  ];
  return formView({
    fields,
    values: user || { role_id: 'ROL-STAFF', status: 'active', accounts: [], own_password: options.own_password_start },
    submit: t('common.save'),
    extra: permissionsBlock(user, options.roles),
  });
}

function openUser(user, options, onSaved) {
  const dialog = formDialog(user ? t('users.edit_title', { name: user.display_name }) : t('users.add'), userForm(user, options));
  const form = dialog.querySelector('form.form');
  // Owners have every permission and any account; others no shareholder.
  const showByLevel = () => {
    const role = options.roles.find((r) => r.id === form.elements.role_id.value);
    const owner = role && role.level === 3;
    form.elements.shareholder_id.closest('.field').hidden = !owner;
    form.querySelector('[id="f-accounts"]').closest('.field').hidden = owner;
    form.querySelector('.perm-groups').hidden = owner;
  };
  form.elements.role_id.addEventListener('change', showByLevel);
  showByLevel();
  // Owners see where this person is signed in and can sign them out.
  if (user && getState().meta.user.level === 3) {
    const box = document.createElement('section');
    box.className = 'signins';
    form.after(box);
    render(box, html`<h3 class="kind-group">${t('signins.theirs')}</h3><div></div>`);
    mountSessions(box.lastElementChild, user.id);
  }
  bindForm(form, {
    schema: ACTIONS['users.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const pick = (want) => Object.keys(v).filter((k) => k.startsWith('perm:') && v[k] === want).map((k) => ({ perm: k.slice(5) }));
      return {
        id: user ? user.id : null, version: user ? user.version : null, display_name: v.display_name, username: v.username, role_id: v.role_id, status: v.status,
        own_password: v.own_password, password: v.password || null, shareholder_id: v.shareholder_id || null,
        accounts: (v.accounts || []).map((id) => ({ id })), grants: pick('grant'), denies: pick('deny'),
      };
    },
    onSubmit: (values) => write('users.save', values),
    onSaved: () => {
      dialog.close();
      toast(t('users.saved'));
      onSaved();
    },
  });
}

// A custom role: a name, level 1 (like staff) or 2 (like a manager), and
// its permissions by area.
function openRole(role, onSaved) {
  const has = (p) => Boolean(role && role.permissions.includes(p));
  const values = { name: role ? role.name : '', level: role ? String(role.level) : '1', status: role ? role.status : 'active' };
  for (const area of Object.keys(PERMISSION_AREAS)) values[`area_${area}`] = byArea(area).filter(has);
  const dialog = formDialog(role ? role.name : t('users.role_add'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'level', label: t('users.role_level'), type: 'select', required: true, options: [{ value: '1', label: t('users.level_1') }, { value: '2', label: t('users.level_2') }] },
      ...Object.keys(PERMISSION_AREAS).map((area) => ({ name: `area_${area}`, label: t(PERMISSION_AREAS[area]), type: 'checks', options: byArea(area).map((p) => ({ value: p, label: permLabel(p) })) })),
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['roles.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({
      id: role ? role.id : null, version: role ? role.version : null, name: v.name, level: Number(v.level), status: v.status,
      permissions: Object.keys(PERMISSION_AREAS).flatMap((area) => v[`area_${area}`] || []).map((perm) => ({ perm })),
    }),
    onSubmit: (v) => write('roles.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('users.saved'));
      onSaved();
    },
  });
}

const rolesView = (roles, [about, help] = tips(t('users.roles_help'))) => html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('users.roles')}${about}</h2>
    <button type="button" class="btn btn-small" data-act="role">${adds(t('users.role_add'), true)}</button></div>
  ${help}
  ${roles.some((r) => r.custom) ? html`<ul class="waiting-list">${roles.filter((r) => r.custom).map((r) => html`<li class="check-item">
    <span><strong>${r.name}</strong> ${chip(t(r.level === 2 ? 'users.level_2' : 'users.level_1'), 'muted')} ${r.status === 'active' ? '' : chip(t('users.inactive'), 'muted')}</span>
    <span class="muted">${t('users.role_perms', { count: r.permissions.length })}</span>
    <button type="button" class="btn btn-small" data-act="role" data-id="${r.id}">${t('common.edit')}</button></li>`)}</ul>` : emptyState(t('users.no_custom_roles'))}
</section>`;

export const usersPage = {
  path: '/users',
  title: 'nav.users',
  perm: 'users.manage',
  mount(el) {
    render(el, html`<div class="users-list"></div><div class="roles-slot"></div>`);
    let options = null;
    let list = null;
    const loadOptions = async () => {
      try {
        options = (await read('users.options')).data;
        render(el.querySelector('.roles-slot'), rolesView(options.roles));
      } catch (err) {
        render(el.querySelector('.roles-slot'), errorBox(errorText(err), true));
      }
    };
    const roleOf = (id) => (options ? options.roles.find((r) => r.id === id) : null);
    loadOptions().then(() => {
      list = mountList(el.querySelector('.users-list'), {
        key: 'users',
        action: 'users.list',
        area: 'core',
        searchLabel: t('users.search'),
        empty: t('users.empty'),
        emptySearch: t('list.no_match'),
        tools: html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${adds(t('users.add'))}</button>`,
        columns: [
          { label: t('users.name'), cell: (u) => u.display_name },
          { label: t('signin.username'), cell: (u) => u.username, kind: 'code' },
          { label: t('users.role'), cell: (u) => (roleOf(u.role_id) ? roleName(roleOf(u.role_id)) : ''), kind: 'nowrap' },
          { label: t('users.status'), cell: (u) => html`${chip(t(STATUS[u.status][0]), STATUS[u.status][1])} ${u.must_change ? chip(t('users.temp_password'), 'warn') : ''}`, kind: 'nowrap' },
          { label: t('users.last_sign_in'), cell: (u) => (u.last_login_at ? dateShortTime(u.last_login_at) : t('users.never')), kind: 'nowrap' },
        ],
        onRow: (user) => openUser(user, options, () => list.reload()),
        onTool: () => openUser(null, options, () => list.reload()),
      });
    });
    const off = on(el, 'click', {
      role: (e, btn) => openRole(btn.dataset.id ? roleOf(btn.dataset.id) : null, loadOptions),
    });
    return () => {
      off();
      if (list) list.destroy();
    };
  },
};
