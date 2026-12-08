// The document library: every file the person may open, with a small
// picture, what it is, its date, number, amount and what it is filed on.
// Search by any of these or by a word read from the scan; a button for
// each type of document and "Sort by" (ui/types.js: the server filters and
// orders); filters for files not filed on anything yet, and files expiring soon. A file
// opens in a viewer (zoom and turn a photo; a PDF pages in the browser's
// own viewer) with download, print, email, its details, and removing it
// with a reason. Photos chosen together can be saved as one PDF.

import { html, on, render } from '../ui/html.js';
import { chip } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, whileBusy } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateShort, money } from '../core/format.js';
import { dataUrl, photosToPdf } from '../ui/files.js';
import { openStoredFile } from '../ui/open-file.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { INTAKE_GROUPS, INTAKE_KINDS } from '../../../shared/intake/kinds.js';
import { LIST_SORTS } from '../../../shared/lists/order.js';

const kindLabel = (k) => t((INTAKE_KINDS[k] || INTAKE_KINDS.other).label);
const groupOf = (f) => (INTAKE_KINDS[f.kind] || INTAKE_KINDS.other).group;
// The colour family of each type of document (the others have none).
const GROUP_FAMILY = { money: 'money', shop: 'stock', customers: 'events', staff: 'staff' };
const kindOptions = () => Object.keys(INTAKE_KINDS).map((k) => ({ value: k, label: kindLabel(k) }));

function picture(f) {
  if (f.thumb) return html`<img class="doc-thumb" src="${f.thumb}" alt="" loading="lazy">`;
  return html`<span class="doc-thumb doc-type" aria-hidden="true">${f.mime === 'application/pdf' ? 'PDF' : f.mime.startsWith('image/') ? 'IMG' : 'TXT'}</span>`;
}

function editDetails(f, onDone) {
  const dialog = formDialog(t('docs.details'), formView({
    submit: t('common.save'), values: { ...f, amount: f.amount ? String(f.amount) : '' },
    fields: [
      { name: 'kind', label: t('docs.kind'), type: 'select', options: kindOptions() },
      { name: 'title', label: t('intake.file.title') },
      { name: 'doc_date', label: t('intake.file.date'), type: 'date' },
      { name: 'doc_no', label: t('intake.file.number') },
      { name: 'amount', label: t('money.field.amount'), inputmode: 'decimal' },
      { name: 'expires_on', label: t('intake.file.expires'), type: 'date' },
      { name: 'note', label: t('money.field.note'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['files.update'].schema, busyLabel: t('common.saving'),
    mapValues: (v) => Object.fromEntries(Object.entries({ ...v, id: f.id, version: f.version }).map(([k, x]) => [k, x === '' ? null : x])),
    onSubmit: (v) => write('files.update', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

function reasonOrEmail(f, kind, onDone) {
  const email = kind === 'email';
  const action = email ? 'files.email' : 'files.remove';
  const dialog = formDialog(t(email ? 'docs.email' : 'docs.remove'), formView({
    submit: t(email ? 'docs.send' : 'docs.remove'),
    fields: email ? [{ name: 'to', label: t('docs.to'), type: 'email', required: true }, { name: 'message', label: t('docs.message'), type: 'textarea' }]
      : [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true, help: t('docs.remove_help') }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS[action].schema, busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: f.id, message: email ? v.message || null : undefined }),
    onSubmit: (v) => write(action, v),
    onSaved: () => {
      dialog.close();
      toast(t(email ? 'docs.sent' : 'docs.removed'));
      onDone();
    },
  });
}

// The viewer: the file itself, its details and what can be done with it.
function viewer(f, onChanged) {
  const dialog = formDialog(f.title || f.name, html`<div class="doc-viewer" aria-busy="true"></div>`);
  dialog.classList.add('dialog-wide');
  const slot = dialog.querySelector('.doc-viewer');
  let url = '';
  let zoom = 1;
  let turn = 0;
  const apply = () => {
    const img = slot.querySelector('.doc-image');
    if (img) img.style.transform = `rotate(${turn}deg) scale(${zoom})`;
  };
  read('files.get', { id: f.id }).then(({ data }) => {
    url = dataUrl(data.mime, data.data);
    const image = data.mime.startsWith('image/');
    render(slot, html`
      ${image ? html`<div class="form-actions doc-tools"><button type="button" class="btn btn-small" data-act="zoom-out" aria-label="${t('docs.zoom_out')}">−</button>
        <button type="button" class="btn btn-small" data-act="zoom-in" aria-label="${t('docs.zoom_in')}">+</button>
        <button type="button" class="btn btn-small" data-act="turn">${t('docs.turn')}</button></div>
        <div class="doc-stage"><img class="doc-image" src="${url}" alt="${f.name}"></div>`
    : data.mime === 'application/pdf' ? html`<iframe class="scan-pdf" src="${url}" title="${f.name}"></iframe>` : html`<p>${f.name}</p>`}
      <dl class="details">
        <dt>${t('docs.kind')}</dt><dd>${kindLabel(f.kind)}${f.sensitive ? html` ${chip(t('docs.sensitive'), 'warn')}` : ''}</dd>
        ${f.doc_date ? html`<dt>${t('intake.file.date')}</dt><dd>${dateShort(f.doc_date)}</dd>` : ''}
        ${f.doc_no ? html`<dt>${t('intake.file.number')}</dt><dd>${f.doc_no}</dd>` : ''}
        ${f.amount ? html`<dt>${t('money.field.amount')}</dt><dd>${money(f.amount)}</dd>` : ''}
        ${f.expires_on ? html`<dt>${t('intake.file.expires')}</dt><dd>${dateShort(f.expires_on)}</dd>` : ''}
        <dt>${t('docs.filed_on')}</dt><dd>${f.records.length ? f.records.map((r) => html`<code>${r.id}</code> ${r.label} `) : t('docs.not_linked')}</dd>
        <dt>${t('docs.uploaded')}</dt><dd>${f.uploaded_by} · ${dateShort(f.created_at)}</dd>
        ${f.note ? html`<dt>${t('money.field.note')}</dt><dd>${f.note}</dd>` : ''}
      </dl>
      <div class="form-actions">
        <a class="btn" href="${url}" download="${f.name}">${t('docs.download')}</a>
        <button type="button" class="btn" data-act="print">${t('pay.print')}</button>
        <button type="button" class="btn" data-act="email">${t('docs.email')}</button>
        <button type="button" class="btn" data-act="details">${t('docs.details')}</button>
        <button type="button" class="btn btn-danger-quiet" data-act="remove">${t('docs.remove')}</button></div>`);
    slot.removeAttribute('aria-busy');
  }).catch((err) => render(slot, html`<p class="form-error">${errorText(err)}</p>`));
  const done = () => {
    dialog.close();
    onChanged();
  };
  on(slot, 'click', {
    'zoom-in': () => {
      zoom = Math.min(4, zoom * 1.25);
      apply();
    },
    'zoom-out': () => {
      zoom = Math.max(0.5, zoom / 1.25);
      apply();
    },
    turn: () => {
      turn = (turn + 90) % 360;
      apply();
    },
    // Opened in a tab, where the browser prints it.
    print: () => openStoredFile(f.id),
    email: () => reasonOrEmail(f, 'email', () => {}),
    details: () => editDetails(f, done),
    remove: () => reasonOrEmail(f, 'remove', done),
  });
  dialog.addEventListener('close', () => url && URL.revokeObjectURL(url), { once: true });
}

// Photos on this page, chosen, saved as one PDF.
function photosAsPdf(items) {
  const photos = items.filter((f) => f.mime === 'image/jpeg');
  const dialog = formDialog(t('docs.one_pdf'), formView({
    submit: t('docs.make_pdf'),
    fields: [{ name: 'ids', label: t('docs.choose_photos'), type: 'checks', options: photos.map((f) => ({ value: f.id, label: f.title || f.name })) }],
  }));
  const form = dialog.querySelector('form.form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const ids = [...form.querySelectorAll('input[name="ids"]:checked')].map((x) => x.value);
    if (!ids.length) return;
    whileBusy(form.querySelector('[type="submit"]'), t('common.busy'), async () => {
      try {
        const pages = [];
        for (const id of ids) {
          const { data } = await read('files.get', { id });
          const bytes = Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: data.mime }));
          pages.push({ bytes, width: bitmap.width, height: bitmap.height });
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([photosToPdf(pages)], { type: 'application/pdf' }));
        a.download = `documents-${ids.length}.pdf`;
        a.click();
        dialog.close();
      } catch (err) {
        toast(errorText(err), 'error');
      }
    });
  });
}

export const documentsPage = {
  path: '/documents',
  title: 'nav.documents',
  mount(el, { query }) {
    let items = [];
    // A link to one file (a reminder) opens it once.
    let wanted = query.id;
    const list = mountList(el, {
      key: 'documents', action: 'files.list', area: 'intake', searchLabel: t('docs.search'), empty: t('docs.none'), emptySearch: t('list.no_match'),
      types: Object.keys(INTAKE_GROUPS).map((id) => ({ id, label: t(INTAKE_GROUPS[id]), family: GROUP_FAMILY[id] })),
      typeOf: groupOf,
      sorts: LIST_SORTS.documents,
      filters: [
        { name: 'linked', label: t('docs.all_files'), options: [{ value: 'no', label: t('docs.not_linked') }, { value: 'expiring', label: t('docs.expiring') }] },
      ],
      tools: html`<button type="button" class="btn" data-act="tool" data-tool="pdf">${t('docs.one_pdf')}</button>`,
      onData: (data) => {
        items = data.items;
        const f = wanted && items.find((x) => x.id === wanted);
        wanted = '';
        if (f) viewer(f, () => list.reload());
      },
      columns: [
        { label: '', cell: (f) => picture(f) },
        { label: t('docs.what'), cell: (f) => html`<strong>${f.title || f.name}</strong><span class="pairs muted">${f.records.length ? html`<span>${kindLabel(f.kind)}</span><span>${t('docs.filed_on_line', { what: f.records.map((r) => r.label || r.id).join(', ') })}</span>`
            : html`<span>${kindLabel(f.kind)} ${chip(t('docs.not_linked'), 'muted')}</span>`}</span>` },
        { label: t('intake.file.date'), cell: (f) => html`${f.doc_date ? dateShort(f.doc_date) : ''}${f.doc_no ? html`<br><span class="muted">${t('docs.number', { number: f.doc_no })}</span>` : ''}`, kind: 'nowrap' },
        { label: t('money.field.amount'), cell: (f) => (f.amount ? money(f.amount) : ''), kind: 'num' },
        { label: t('docs.uploaded'), cell: (f) => html`${f.uploaded_by}<br><span class="muted">${dateShort(f.created_at)}</span>${f.expires_on ? html`<br>${chip(t('docs.expires', { date: dateShort(f.expires_on) }), 'warn')}` : ''}`, kind: 'nowrap' },
      ],
      onRow: (f) => viewer(f, () => list.reload()),
      onTool: () => photosAsPdf(items),
    });
    return () => list.destroy();
  },
};
