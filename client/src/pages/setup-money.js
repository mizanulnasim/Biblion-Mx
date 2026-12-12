// Setup → Money: money accounts, expense categories, due contacts and
// shareholders. Nothing here is deleted; a record no longer used is made
// inactive, so old entries still show its name.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox, latestOnly, rowsFind } from '../ui/feedback.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { money } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { ACCOUNT_KINDS, saveUnlessSimilar } from './money-common.js';
import { tips } from '../ui/tip.js';

const STATUS_OPTIONS = () => [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }];
const AREAS = { books: 'setup.area.books', cafe: 'setup.area.cafe', shared: 'setup.area.shared' };
const options = (map) => Object.keys(map).map((value) => ({ value, label: t(map[value]) }));

// Each section: the list key in setup.money, its save action, fields and columns.
const SECTIONS = [
  {
    key: 'accounts', action: 'setup.account.save', title: 'setup.accounts', add: 'setup.add_account', help: 'setup.accounts_help',
    fields: (data) => [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'kind', label: t('setup.account_kind'), type: 'select', required: true, options: options(ACCOUNT_KINDS), help: t('setup.account_kind_help') },
      { name: 'opening', label: t('setup.opening'), inputmode: 'numeric', help: t('setup.opening_help') },
      {
        name: 'shareholder_id', label: t('setup.holder'), type: 'select', placeholder: '—', help: t('setup.holder_help'),
        options: data.shareholders.filter((h) => h.status === 'active').map((h) => ({ value: h.id, label: h.name })),
      },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() },
    ],
    defaults: { kind: 'bank', status: 'active' },
    columns: () => [
      { label: t('users.name'), cell: (r) => r.name },
      { label: t('setup.account_kind'), cell: (r, data) => (r.shareholder_id ? `${t(ACCOUNT_KINDS[r.kind])}: ${(data.shareholders.find((h) => h.id === r.shareholder_id) || {}).name || ''}` : t(ACCOUNT_KINDS[r.kind])) },
      { label: t('setup.opening'), cell: (r) => money(r.opening || 0), kind: 'nowrap num' },
    ],
  },
  {
    key: 'categories', action: 'setup.category.save', title: 'setup.categories', add: 'setup.add_category', help: 'setup.categories_help',
    fields: () => [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'area', label: t('setup.area'), type: 'select', required: true, options: options(AREAS), help: t('setup.area_help') },
      { name: 'needs_shareholder', label: t('setup.needs_shareholder'), type: 'checkbox', help: t('setup.needs_shareholder_help') },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() },
    ],
    defaults: { area: 'shared', status: 'active' },
    columns: () => [
      { label: t('users.name'), cell: (r) => r.name },
      { label: t('setup.area'), cell: (r) => t(AREAS[r.area]) },
      { label: t('setup.needs_shareholder_short'), cell: (r) => (r.needs_shareholder ? t('common.yes') : '') },
    ],
  },
  {
    key: 'contacts', action: 'setup.contact.save', title: 'setup.contacts', add: 'setup.add_contact', help: 'setup.contacts_help',
    fields: (data) => [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
      { name: 'opening_due', label: t('setup.opening_due'), inputmode: 'numeric', help: t('setup.opening_due_help') },
      { name: 'staff_id', label: t('setup.contact_staff'), type: 'select', placeholder: '—', options: data.staff.map((x) => ({ value: x.id, label: x.name })), help: t('setup.contact_staff_help') },
      { name: 'shareholder_id', label: t('setup.contact_shareholder'), type: 'select', placeholder: '—', options: data.shareholders.filter((h) => h.status === 'active').map((h) => ({ value: h.id, label: h.name })) },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() },
    ],
    defaults: { status: 'active' },
    columns: () => [
      { label: t('users.name'), cell: (r) => r.name },
      { label: t('setup.phone'), cell: (r) => r.phone, kind: 'nowrap' },
      { label: t('setup.opening_due'), cell: (r) => money(r.opening_due || 0), kind: 'nowrap num' },
    ],
  },
  {
    key: 'shareholders', action: 'setup.shareholder.save', title: 'setup.shareholders', add: 'setup.add_shareholder', help: 'setup.shareholders_help',
    fields: () => [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
      { name: 'salary', label: t('sh.salary'), inputmode: 'decimal', help: t('sh.salary_help') },
      { name: 'salary_from', label: t('sh.salary_from'), type: 'date', help: t('sh.salary_from_help') },
      { name: 'opening_owed', label: t('sh.opening_owed'), inputmode: 'decimal', help: t('sh.opening_owed_help') },
      { name: 'opening_owes', label: t('sh.opening_owes'), inputmode: 'decimal', help: t('sh.opening_owes_help') },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() },
    ],
    defaults: { status: 'active' },
    columns: () => [
      { label: t('users.name'), cell: (r) => r.name },
      { label: t('setup.phone'), cell: (r) => r.phone, kind: 'nowrap' },
      { label: t('sh.salary'), cell: (r) => money(r.salary || 0), kind: 'nowrap num' },
    ],
  },
];

function sectionView(section, rows, data) {
  const columns = [...section.columns(), { label: t('users.status'), cell: (r) => (r.status === 'active' ? chip(t('users.active'), 'ok') : chip(t('users.inactive'), 'muted')), kind: (r) => `nowrap${r.status === 'active' ? ' is-none' : ''}` }];
  const [about, help] = tips(t(section.help));
  return html`<section class="panel">
    <div class="panel-head">
      <h2 class="section-title">${t(section.title)}${about}</h2>
      <button type="button" class="btn btn-small" data-act="add" data-key="${section.key}">${adds(t(section.add), true)}</button>
    </div>
    ${help}
    <div class="list-body">${rows.length ? html`<table class="table">
      <thead><tr>${columns.map((c) => html`<th scope="col">${c.label}</th>`)}</tr></thead>
      <tbody>${rows.map((r) => html`<tr data-act="edit" data-key="${section.key}" data-id="${r.id}" tabindex="0">
        ${columns.map((c) => html`<td data-label="${c.label}" class="${typeof c.kind === 'function' ? c.kind(r) : c.kind || ''}"><span>${c.cell(r, data)}</span></td>`)}</tr>`)}</tbody>
    </table>` : emptyState(t('common.empty'))}</div>
  </section>`;
}

// The table each section's records are in, for deleting one.
const TABLES = { accounts: 'Money_Accounts', categories: 'Expense_Categories', contacts: 'Due_Contacts', shareholders: 'Shareholders' };

function openRecord(section, record, data, onSaved) {
  const values = record ? { ...record } : { ...section.defaults };
  const remove = record && data.can_delete ? html`<button type="button" class="btn" data-act="remove">${t('lists.delete')}</button>` : '';
  const dialog = formDialog(record ? record.name : t(section.add), formView({ fields: section.fields(data), values, submit: t('common.save'), extra: remove }));
  // A shareholder deletes a record nothing refers to.
  const off = on(dialog, 'click', {
    remove: async (e, btn) => {
      if (!await confirmDialog({ title: t('lists.delete_title'), body: t('lists.delete_body', { name: record.name }), ok: t('lists.delete'), tone: 'danger' })) return;
      tapWrite(btn, () => write('setup.item.remove', { table: TABLES[section.key], id: record.id, version: record.version }), () => {
        dialog.close();
        toast(t('lists.deleted'));
        onSaved();
      });
    },
  });
  dialog.addEventListener('close', off, { once: true });
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS[section.action].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const out = { ...v, id: record ? record.id : null, version: record ? record.version : null };
      for (const key of ['shareholder_id', 'staff_id', 'salary_from']) if (key in out && !out[key]) out[key] = null;
      for (const key of ['opening', 'opening_due', 'salary', 'opening_owed', 'opening_owes']) if (key in out && out[key] === '') out[key] = null;
      return out;
    },
    onSubmit: async (payload) => {
      const reply = await saveUnlessSimilar(section.action, payload);
      if (reply.status !== 'use') return reply;
      toast(t('setup.similar_use', { name: reply.name }));
      dialog.close();
      return { status: 'closed' };
    },
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onSaved();
    },
  });
}

export const setupMoneyPage = {
  path: '/setup/money',
  title: 'nav.setup_money',
  perm: 'acc.setup',
  mount(el) {
    let data = null;
    render(el, html`<div class="setup-notice"></div><div class="setup-body" aria-busy="true"></div>`);
    const body = el.querySelector('.setup-body');
    const notice = el.querySelector('.setup-notice');
    const narrow = rowsFind(el);
    const load = latestOnly(body);
    const reload = () => load(
      () => read('setup.money'),
      (reply) => {
        data = reply.data;
        render(notice, '');
        render(body, SECTIONS.map((s) => sectionView(s, data[s.key], data)));
        narrow();
      },
      (err) => render(notice, errorBox(errorText(err), true)),
    );
    const section = (btn) => SECTIONS.find((s) => s.key === btn.dataset.key);
    // Only this page's own sections: the lists below handle their own.
    const off = on(body, 'click', {
      add: (e, btn) => openRecord(section(btn), null, data, reload),
      edit: (e, tr) => openRecord(section(tr), data[tr.dataset.key].find((r) => r.id === tr.dataset.id), data, reload),
    });
    const onKey = (e) => {
      if (e.key === 'Enter' && e.target.matches('tr[data-act="edit"]')) e.target.click();
    };
    body.addEventListener('keydown', onKey);
    reload();
    return () => {
      off();
      body.removeEventListener('keydown', onKey);
    };
  },
};
