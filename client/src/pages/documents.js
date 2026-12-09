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
import { bindForm, errorText, formView, tapWrite, whileBusy } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateDoc, dateShort, money } from '../core/format.js';
import { dataUrl, photosToPdf } from '../ui/files.js';
import { openStoredFile } from '../ui/open-file.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { INTAKE_GROUPS, INTAKE_KINDS, filedAtOnce } from '../../../shared/intake/kinds.js';
import { LIST_SORTS } from '../../../shared/lists/order.js';
import { GROUP_FAMILY, groupOf, kindLabel, paperFacts, picture } from './paper-common.js';
import { adds, tiny } from '../ui/icons.js';
import { kindLabel as moneyKindLabel } from './money-common.js';

// What a paper is filed on is called: a money entry with no other name, by its kind.
const recordLabel = (r) => r.label || (r.kind ? moneyKindLabel(r.kind) : '');
// A group's own icon, where its colour's is another's.
const GROUP_ICON = { customers: 'users', legal: 'lock', other: 'log' };
// A type's short name on its tab, where its own is long (the whole of it
// is the tab's title).
const GROUP_TAB = { legal: 'docs.tab.legal' };
// Only shareholders may open it: a padlock, then the words.
const ownersChip = () => chip(html`${tiny('lock')} ${t('paper.owners_only')}`, 'muted');
// The kinds under their groups' headings, as where a kind is chosen on upload.
const kindGroups = () => Object.keys(INTAKE_GROUPS).map((g) => ({ label: t(INTAKE_GROUPS[g]), options: Object.keys(INTAKE_KINDS).filter((k) => INTAKE_KINDS[k].group === g).map((k) => ({ value: k, label: kindLabel(k) })) }));

function editDetails(f, onDone) {
  const dialog = formDialog(t('docs.details'), formView({
    submit: t('common.save'), values: { ...f, amount: f.amount ? String(f.amount) : '' },
    fields: [
      { name: 'kind', label: t('docs.kind'), type: 'select', groups: kindGroups() },
      { name: 'title', label: t('intake.file.title') },
      { name: 'doc_date', label: t('intake.file.date'), type: 'date' },
      { name: 'doc_no', label: t('intake.file.number') },
      { name: 'party', label: t('paper.field.party') },
      { name: 'amount', label: t('money.field.amount'), inputmode: 'decimal' },
      { name: 'expires_on', label: t('intake.file.expires'), type: 'date', help: t('paper.field.expires_help') },
      { name: 'original_at', label: t('paper.field.original'), help: t('paper.field.original_help') },
      { name: 'pinned', label: t('paper.field.pinned'), type: 'checkbox' },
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

// Pinned, when it runs out, and who may open it.
function paperChips(f) {
  return html`${f.pinned ? chip(t('paper.pinned'), 'warn') : ''}${f.expires_on ? chip(t('docs.expires', { date: dateDoc(f.expires_on) }), 'warn') : ''}${f.owners_only ? ownersChip() : ''}`;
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
  // A paper on no record yet can be attached to one (not a private staff paper).
  const attachable = !f.records.length && can('intake.upload') && !f.sensitive && !f.to_sort;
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
        <dt>${t('docs.kind')}</dt><dd>${f.to_sort ? t('paper.to_sort') : kindLabel(f.kind)}${f.owners_only ? html` ${ownersChip()}` : f.sensitive ? html` ${chip(t('docs.sensitive'), 'warn')}` : ''}</dd>
        ${f.doc_date ? html`<dt>${t('intake.file.date')}</dt><dd>${dateShort(f.doc_date)}</dd>` : ''}
        ${f.doc_no ? html`<dt>${t('intake.file.number')}</dt><dd>${f.doc_no}</dd>` : ''}
        ${f.amount ? html`<dt>${t('money.field.amount')}</dt><dd>${money(f.amount)}</dd>` : ''}
        ${f.party ? html`<dt>${t('paper.field.party')}</dt><dd>${f.party}</dd>` : ''}
        ${f.period_from ? html`<dt>${t('paper.field.period_from')}</dt><dd>${dateDoc(f.period_from)}</dd>` : ''}
        ${f.expires_on ? html`<dt>${t('intake.file.expires')}</dt><dd>${dateDoc(f.expires_on)}</dd>` : ''}
        ${f.reply_by ? html`<dt>${t('paper.field.reply_by')}</dt><dd>${dateDoc(f.reply_by)}</dd>` : ''}
        ${f.original_at ? html`<dt>${t('paper.field.original')}</dt><dd>${f.original_at}</dd>` : ''}
        ${f.records.length || !filedAtOnce(f.kind) || attachable ? html`<dt>${t('docs.filed_on')}</dt><dd>${f.records.length ? f.records.map((r) => html`<code>${r.id}</code> ${recordLabel(r)} `)
          : html`${t('docs.not_linked')}${attachable ? html` · <a href="#/attach?id=${f.id}">${t('nav.attach')}</a>` : ''}`}</dd>` : ''}
        <dt>${t('docs.uploaded')}</dt><dd>${f.by_email ? t('paper.by_email_from', { from: f.mail_from || '—' }) : f.uploaded_by} · ${dateShort(f.created_at)}</dd>
        ${f.note ? html`<dt>${t('money.field.note')}</dt><dd>${f.note}</dd>` : ''}
      </dl>
      ${f.earlier.length ? html`<h3 class="kind-group">${t('paper.earlier')}</h3><ul class="moves">${f.earlier.map((c) => html`<li>
        <span>${t('paper.earlier_line', { date: dateDoc(c.doc_date || c.created_at.slice(0, 10)) })}${c.expires_on ? ` · ${t('docs.expires', { date: dateDoc(c.expires_on) })}` : ''}</span>
        <span class="form-actions"><button type="button" class="btn btn-small" data-act="open-copy" data-id="${c.id}">${t('intake.open')}</button>
          <button type="button" class="btn btn-small" data-act="not-same" data-id="${c.id}">${t('paper.not_same')}</button></span></li>`)}</ul>` : ''}
      <div class="form-actions">
        <a class="btn" href="${url}" download="${f.name}">${t('docs.download')}</a>
        <button type="button" class="btn" data-act="print">${t('pay.print')}</button>
        <button type="button" class="btn" data-act="email">${t('docs.email')}</button>
        ${f.to_sort ? html`<a class="btn" href="#/upload/doc?id=${f.doc_id}">${t('paper.choose_kind')}</a>` : html`<button type="button" class="btn" data-act="details">${t('docs.details')}</button>`}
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
    'open-copy': (e, btn) => openStoredFile(btn.dataset.id),
    'not-same': (e, btn) => tapWrite(btn, () => write('files.not_same', { id: btn.dataset.id }), done),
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
    // Whether "Read with Gemini" can be offered (there is a key).
    let canAi = false;
    // A link to one file (a reminder) opens it once.
    let wanted = query.id;
    const list = mountList(el, {
      key: 'documents', action: 'files.list', area: 'intake', searchLabel: t('docs.search'), empty: t('docs.none'), emptySearch: t('list.no_match'),
      types: Object.keys(INTAKE_GROUPS).map((id) => ({ id, label: t(GROUP_TAB[id] || INTAKE_GROUPS[id]), title: GROUP_TAB[id] ? t(INTAKE_GROUPS[id]) : '', family: GROUP_FAMILY[id], icon: GROUP_ICON[id] })),
      typeOf: groupOf,
      sorts: LIST_SORTS.documents,
      filters: [
        { name: 'linked', label: t('docs.all_files'), options: [{ value: 'to_sort', label: t('paper.to_sort') }, { value: 'no', label: t('docs.not_linked') }, { value: 'expiring', label: t('docs.expiring') }] },
      ],
      tools: html`<button type="button" class="btn" data-act="tool" data-tool="pdf">${t('docs.one_pdf')}</button><a class="btn btn-primary" href="#/upload">${adds(t('nav.upload'))}</a>`,
      onData: (data) => {
        items = data.items;
        canAi = data.can_ai;
        const f = wanted && items.find((x) => x.id === wanted);
        wanted = '';
        // "Change" on a paper just saved opens its details at once.
        if (f && query.edit && !f.to_sort) editDetails(f, () => list.reload());
        else if (f) viewer(f, () => list.reload());
      },
      columns: [
        { label: '', cell: (f) => picture(f, true) },
        { label: t('docs.what'), cell: (f) => html`<strong>${f.title || f.name}</strong><span class="pairs muted">${paperFacts(f, false).map((x) => html`<span>${x}</span>`)}${f.records.length ? html`<span>${t('docs.filed_on_line', { what: f.records.map((r) => recordLabel(r) || r.id).join(', ') })}</span>`
            : f.to_sort || filedAtOnce(f.kind) ? '' : html`<span>${chip(t('docs.not_linked'), 'muted')}</span>`}</span>
          <span class="pairs">${paperChips(f)}</span>
          ${f.to_sort ? html`<span class="form-actions">${canAi ? html`<button type="button" class="btn btn-small" data-act="tool" data-tool="gemini:${f.doc_id}">${t('paper.read_ai')}</button>` : ''}
            <button type="button" class="btn btn-small" data-act="tool" data-tool="kind:${f.doc_id}">${t('paper.choose_kind')}</button></span>` : ''}` },
        { label: t('intake.file.date'), cell: (f) => (f.doc_date ? dateShort(f.doc_date) : ''), kind: 'nowrap' },
        { label: t('money.field.amount'), cell: (f) => (f.amount ? money(f.amount) : ''), kind: 'num' },
        { label: t('docs.uploaded'), cell: (f) => html`${f.by_email ? t('paper.by_email') : f.uploaded_by}<br><span class="muted">${dateShort(f.created_at)}</span>`, kind: 'nowrap' },
      ],
      onRow: (f) => viewer(f, () => list.reload()),
      // A row's own buttons open its upload, where its kind is chosen
      // ("kind:<upload>") or Gemini is asked for ("gemini:<upload>");
      // anything else is the bar's PDF button.
      onTool: (tool) => {
        const [what, id] = tool.split(':');
        if (!id) photosAsPdf(items);
        else location.hash = `#/upload/doc?id=${id}${what === 'gemini' ? '&ai=1' : ''}`;
      },
    });
    return () => list.destroy();
  },
};
