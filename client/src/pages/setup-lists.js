// Setup pages drawn from the list descriptions in shared/lists/lists.js:
// one section per list, a table of its records and a form to add or edit
// one. A shareholder can delete a record nothing refers to; otherwise a
// record no longer used is made inactive. A record's picture (a partner's
// logo) is made small here before it is sent, and shown from its file.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox, rowsFind } from '../ui/feedback.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { getLang, localDigits, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dataUrl, toBase64 } from '../ui/files.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { LISTS, listFields } from '../../../shared/lists/lists.js';
import { tips } from '../ui/tip.js';

const STATUS_OPTIONS = () => [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }];
const nameOf = (r) => (getLang() === 'bn' && r.name_bn ? r.name_bn : r.name);

// A picture as it is sent: no larger than this box, and a PNG (see-through
// parts kept) unless that is too heavy, then a JPEG on white.
const PICTURE_BOX = [320, 200];
async function pictureData(file, max) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PICTURE_BOX[0] / bitmap.width, PICTURE_BOX[1] / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  const blobOf = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let blob = await blobOf('image/png');
  if (blob.size > max) {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--brand-paper');
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    blob = await blobOf('image/jpeg');
  }
  return toBase64(new Uint8Array(await blob.arrayBuffer()));
}

// Each stored picture drawn in `el` (img[data-file]), fetched and shown.
function showPictures(el) {
  for (const img of el.querySelectorAll('img[data-file]')) {
    read('files.get', { id: img.dataset.file }).then(({ data }) => {
      img.src = dataUrl(data.mime, data.data);
      img.hidden = false;
    }).catch(() => {});
  }
}
const pictureView = (id) => (id ? html`<img class="logo" data-file="${id}" alt="" hidden>` : '');

const CONTROL = {
  text: () => ({}),
  long: () => ({ type: 'textarea' }),
  bool: () => ({ type: 'checkbox' }),
  int: () => ({ inputmode: 'numeric' }),
  number: () => ({ inputmode: 'decimal' }),
  date: () => ({ type: 'date' }),
  picture: () => ({ type: 'file', accept: 'image/*' }),
  choice: (f) => ({ type: 'select', options: Object.keys(f.choices).map((value) => ({ value, label: t(f.choices[value]) })) }),
  ref: (f, data, value) => ({
    type: 'select', placeholder: '—',
    options: data.refs[f.ref].filter((r) => r.status === 'active' || r.id === value).map((r) => ({ value: r.id, label: nameOf(r) })),
  }),
};

function formFields(key, data, record) {
  const fields = Object.entries(listFields(key)).map(([name, f]) => ({
    name, label: t(f.label), required: Boolean(f.required), help: f.help ? t(f.help) : '', ...CONTROL[f.kind](f, data, record && record[name]),
  }));
  return [...fields, { name: 'status', label: t('users.status'), type: 'select', required: true, options: STATUS_OPTIONS() }];
}

function cell(f, value, data) {
  if (f.kind === 'bool') return value ? t('common.yes') : '';
  if (f.kind === 'picture') return pictureView(value);
  if (f.kind === 'choice') return value ? t(f.choices[value]) : '';
  if (f.kind === 'ref') return nameOf(data.refs[f.ref].find((r) => r.id === value) || { name: '' });
  if (f.kind === 'int' || f.kind === 'number') return localDigits(String(value ?? ''));
  return value ?? '';
}

function sectionView(key, data) {
  const list = LISTS[key];
  const fields = listFields(key);
  const columns = ['name', ...list.columns];
  const [about, help] = tips(t(list.help));
  return html`<section class="panel">
    <div class="panel-head">
      <h2 class="section-title">${t(list.title)}${about}</h2>
      <button type="button" class="btn btn-small" data-act="add" data-key="${key}">${adds(t(list.add), true)}</button>
    </div>
    ${help}
    <div class="list-body">${data.rows.length ? html`<table class="table">
      <thead><tr>${columns.map((c) => html`<th scope="col">${t(fields[c].label)}</th>`)}<th scope="col">${t('users.status')}</th></tr></thead>
      <tbody>${data.rows.map((r) => html`<tr data-act="edit" data-key="${key}" data-id="${r.id}" tabindex="0">
        <td data-label="${t(fields.name.label)}"><span>${nameOf(r)}</span></td>
        ${list.columns.map((c) => html`<td data-label="${t(fields[c].label)}"><span>${cell(fields[c], r[c], data)}</span></td>`)}
        <td data-label="${t('users.status')}" class="nowrap${r.status === 'active' ? ' is-none' : ''}">${r.status === 'active' ? chip(t('users.active'), 'ok') : chip(t('users.inactive'), 'muted')}</td>
      </tr>`)}</tbody>
    </table>` : emptyState(t('common.empty'))}</div>
  </section>`;
}

function openRecord(key, record, data, onSaved) {
  const action = `list.${key}.save`;
  const values = record ? { ...record } : { status: 'active' };
  const remove = record && data.can_delete ? html`<button type="button" class="btn" data-act="remove">${t('lists.delete')}</button>` : '';
  const dialog = formDialog(record ? nameOf(record) : t(LISTS[key].add), formView({ fields: formFields(key, data, record), values, submit: t('common.save'), extra: remove }));
  const done = (message, row) => {
    dialog.close();
    toast(message);
    onSaved(row);
  };
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS[action].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: record ? record.id : null, version: record ? record.version : null }),
    onSubmit: async (values) => {
      const payload = { ...values };
      for (const [name, f] of Object.entries(listFields(key))) {
        if (f.kind !== 'picture') continue;
        const [file] = dialog.querySelector(`[name="${name}"]`).files;
        payload[name] = file ? await pictureData(file, f.max).catch(() => '') : null;
        if (payload[name] === '') return { status: 'rejected', error: { code: 'VALIDATION', fields: { [name]: { code: 'val.photo_only', params: {} } } } };
      }
      const reply = await write(action, payload);
      const similar = reply.status === 'rejected' && reply.error.fields && reply.error.fields.name && reply.error.fields.name.code === 'val.similar';
      if (!similar) return reply;
      const existing = reply.error.fields.name.params.name;
      const saveNew = await confirmDialog({ title: t('setup.similar_title'), body: t('setup.similar_body', { name: payload.name, existing }), ok: t('setup.similar_save_new') });
      if (!saveNew) {
        toast(t('setup.similar_use', { name: existing }));
        dialog.close();
        return { status: 'closed' };
      }
      return write(action, { ...payload, confirm_similar: true });
    },
    onSaved: (reply) => done(t('setup.saved'), reply.data),
  });
  const off = on(dialog, 'click', {
    remove: async (e, btn) => {
      const sure = await confirmDialog({ title: t('lists.delete_title'), body: t('lists.delete_body', { name: nameOf(record) }), ok: t('lists.delete'), tone: 'danger' });
      if (sure) tapWrite(btn, () => write(`list.${key}.remove`, { id: record.id, version: record.version }), () => done(t('lists.deleted')));
    },
  });
  dialog.addEventListener('close', off, { once: true });
}

function mountLists(el, page) {
  const keys = Object.keys(LISTS).filter((k) => LISTS[k].page === page);
  const data = {};
  render(el, html`<div class="setup-notice"></div>${keys.map((k) => html`<div data-list="${k}" aria-busy="true"></div>`)}`);
  const notice = el.querySelector('.setup-notice');
  const narrow = rowsFind(el);
  const load = async (key) => {
    const region = el.querySelector(`[data-list="${key}"]`);
    try {
      data[key] = (await read(`list.${key}`)).data;
      render(region, sectionView(key, data[key]));
      showPictures(region);
      narrow();
      region.removeAttribute('aria-busy');
    } catch (err) {
      render(notice, errorBox(errorText(err), true));
    }
  };
  // A designation names its department: after a change, reload the lists
  // that refer to the changed one too.
  const reload = (key) => {
    for (const k of keys) if (k === key || Object.values(LISTS[k].fields).some((f) => f.ref === key)) load(k);
  };
  const off = on(el, 'click', {
    add: (e, btn) => openRecord(btn.dataset.key, null, data[btn.dataset.key], () => reload(btn.dataset.key)),
    edit: (e, tr) => openRecord(tr.dataset.key, data[tr.dataset.key].rows.find((r) => r.id === tr.dataset.id), data[tr.dataset.key], () => reload(tr.dataset.key)),
  });
  const onKey = (e) => {
    if (e.key === 'Enter' && e.target.matches('tr[data-act="edit"]')) e.target.click();
  };
  el.addEventListener('keydown', onKey);
  keys.forEach(load);
  return () => {
    off();
    el.removeEventListener('keydown', onKey);
  };
}

export const setupHrPage = {
  path: '/setup/hr',
  title: 'nav.setup_hr',
  perm: 'setup.hr',
  mount: (el) => mountLists(el, 'hr'),
};

export const setupRecurringPage = {
  path: '/setup/recurring',
  title: 'lists.recurring',
  perm: 'acc.setup',
  mount: (el) => mountLists(el, 'money'),
};

export const setupTasksPage = {
  path: '/setup/tasks',
  title: 'nav.setup_tasks',
  perm: 'setup.tasks',
  mount: (el) => mountLists(el, 'tasks'),
};

export const setupCafeListsPage = {
  path: '/setup/cafe',
  title: 'nav.setup_cafe',
  perm: 'cafe.setup',
  mount: (el) => mountLists(el, 'cafe'),
};

// The partners events are held with. The event's form adds a new one with
// the same form (`add`: onSaved gets the saved record) and shows their
// logos the same way (`show`).
export const setupPartnersPage = {
  path: '/setup/partners',
  title: 'nav.setup_partners',
  perm: 'events.manage',
  add: (onSaved) => openRecord('event_partners', null, { refs: {} }, onSaved),
  logo: pictureView,
  show: showPictures,
  mount: (el) => mountLists(el, 'partners'),
};

export const vacanciesPage = {
  path: '/recruitment/vacancies',
  title: 'lists.vacancies',
  perm: 'recruitment.manage',
  mount: (el) => mountLists(el, 'recruitment'),
};

export const assetsPage = {
  path: '/assets',
  title: 'lists.assets',
  perm: 'staff.edit',
  mount: (el) => mountLists(el, 'assets'),
};
