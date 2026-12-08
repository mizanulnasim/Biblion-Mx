// Papers attached inside a form (rulebook 15): the attach box a form
// shows (take a photo, choose a file, or pick one from the documents),
// whose papers are sent as they are picked and filed on the record when
// the form is saved; and this page, where a paper kept "not linked yet" is
// attached to a record later. Loaded only when a form shows the box.

import { html, on, render } from '../ui/html.js';
import { icon } from '../ui/icons.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { errorText, savedBack } from '../ui/form.js';
import { tips } from '../ui/tip.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { ApiError, read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort, money } from '../core/format.js';
import { fileBytes, isImage, shrinkPhoto, thumbOf, toBase64 } from '../ui/files.js';

// The records a paper can go on, and who may look for them.
const KINDS = [['money', 'attach.kind.money', 'acc.entry'], ['delivery', 'attach.kind.delivery', 'books.view'], ['claim', 'attach.kind.claim', '']];

// One file picked: a photo made smaller (as on Upload), anything else as it is.
async function staged(file) {
  const photo = isImage(file);
  const bytes = photo ? (await shrinkPhoto(file)).bytes : await fileBytes(file);
  const reply = await write('files.stage', {
    name: photo ? file.name.replace(/\.[^.]+$/, '.jpg') : file.name, mime: photo ? 'image/jpeg' : file.type || 'application/pdf',
    data: toBase64(bytes), thumb: photo ? await thumbOf(file) : null,
  });
  if (reply.status !== 'saved') throw new ApiError(reply.error.code, reply.error.params, reply.error.fields);
  return { id: reply.record_id, name: reply.data.name };
}

// Why a paper wasn't taken: what its field says (the same file already
// kept, too big), else what went wrong.
const whyNot = (err) => {
  const field = err.fields && Object.values(err.fields)[0];
  return field ? t(field.code, field.params) : errorText(err);
};

// A paper from the documents: the person's own search, one picked.
function fromLibrary(onPick) {
  const dialog = formDialog(t('attach.library'), html`<label class="search"><span class="sr-only">${t('docs.search')}</span><input type="search" data-role="q" placeholder="${t('docs.search')}"></label>
    <ul class="moves one-line" data-slot="rows" aria-busy="true"></ul>`);
  const rows = dialog.querySelector('[data-slot="rows"]');
  const load = async (q) => {
    try {
      const { data } = await read('files.list', { q, limit: 25 });
      // Private staff papers stay where they are filed.
      const papers = data.items.filter((f) => !f.sensitive);
      render(rows, papers.length ? papers.map((f) => html`<li><span>${f.title || f.name} · ${dateShort(f.doc_date || f.created_at.slice(0, 10))}</span>
        <button type="button" class="btn btn-small" data-act="pick" data-id="${f.id}" data-name="${f.title || f.name}">${t('attach.pick')}</button></li>`) : emptyState(t(q ? 'list.no_match' : 'common.empty')));
    } catch (err) {
      render(rows, errorBox(errorText(err)));
    } finally {
      rows.removeAttribute('aria-busy');
    }
  };
  let timer = 0;
  dialog.querySelector('[data-role="q"]').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => load(e.target.value), 300);
  });
  on(rows, 'click', {
    pick: (e, btn) => {
      dialog.close();
      onPick({ id: btn.dataset.id, name: btn.dataset.name });
    },
  });
  load('');
}

// The attach box, drawn in `slot`: {link(recordId)} files what was picked
// on the record saved (nothing to do when nothing was picked). A picked
// paper is sent at once, so the box needs a connection.
function box(slot) {
  let papers = [];
  let sending = 0;
  const [about, words] = tips(t('attach.help'));
  const draw = (error = '') => render(slot, html`<div class="field"><div><span class="field-name">${t('attach.papers')} <span class="optional">${t('form.optional')}</span></span>${about}</div>${words}
    ${papers.length ? html`<ul class="moves one-line">${papers.map((p, i) => html`<li><span>${p.name}</span><button type="button" class="icon-btn" data-act="drop" data-i="${i}" aria-label="${t('attach.drop', { name: p.name })}">${icon('close')}</button></li>`)}</ul>` : ''}
    ${sending ? html`<p class="muted" aria-live="polite">${t('attach.sending')}</p>` : ''}
    <div class="form-actions">
      <label class="btn btn-small">${t('attach.photo')}<input type="file" accept="image/*" capture="environment" data-role="pick" hidden></label>
      <label class="btn btn-small">${t('attach.file')}<input type="file" accept="image/*,application/pdf" multiple data-role="pick" hidden></label>
      <button type="button" class="btn btn-small" data-act="library">${t('attach.library')}</button></div>
    ${error ? html`<p class="field-error">${error}</p>` : ''}</div>`);
  slot.addEventListener('change', async (e) => {
    if (e.target.dataset.role !== 'pick' || !e.target.files.length) return;
    const files = [...e.target.files];
    sending += files.length;
    draw();
    let error = '';
    for (const file of files) {
      try {
        const paper = await staged(file);
        if (!papers.some((p) => p.id === paper.id)) papers.push(paper);
      } catch (err) {
        error = whyNot(err);
      }
      sending--;
    }
    draw(error);
  });
  on(slot, 'click', {
    drop: (e, btn) => {
      papers.splice(Number(btn.dataset.i), 1);
      draw();
    },
    library: () => fromLibrary((paper) => {
      if (!papers.some((p) => p.id === paper.id)) papers.push(paper);
      draw();
    }),
  });
  draw();
  return {
    async link(recordId) {
      if (!papers.length) return;
      try {
        await write('files.link', { record_id: recordId, files: papers.map((p) => ({ id: p.id })) });
        papers = [];
      } catch (err) {
        toast(t('attach.not_linked', { error: whyNot(err) }), 'error');
      }
    },
  };
}

export const attachPage = {
  path: '/attach',
  title: 'nav.attach',
  perm: 'intake.upload',
  box,
  // A paper not linked yet (?id=, from Documents), attached to a record
  // found by kind and any word of its name.
  mount(el, { query }) {
    const kinds = KINDS.filter(([, , perm]) => !perm || can(perm));
    let kind = kinds[0][0];
    let q = '';
    let timer = 0;
    render(el, html`<section class="panel"><h2 class="section-title">${t('nav.attach')}</h2>
      <p class="muted" data-slot="paper"></p>
      <div class="list-bar"><label class="field-inline"><span class="sr-only">${t('attach.kind')}</span><select data-role="kind">${kinds.map(([id, label]) => html`<option value="${id}">${t(label)}</option>`)}</select></label>
        <label class="search"><span class="sr-only">${t('attach.find')}</span><input type="search" data-role="q" placeholder="${t('attach.find')}"></label></div>
      <ul class="moves one-line" data-slot="rows" aria-busy="true"></ul></section>`);
    const rows = el.querySelector('[data-slot="rows"]');
    const load = async () => {
      try {
        const { data } = await read('files.choices', { kind, q, file_id: query.id });
        render(el.querySelector('[data-slot="paper"]'), data.paper ? t('attach.paper', { name: data.paper }) : '');
        render(rows, data.items.length ? data.items.map((r) => html`<li><span>${dateShort(r.date)} · ${money(r.amount)}${r.title ? ` · ${r.title}` : ''}</span>
          <button type="button" class="btn btn-small" data-act="link" data-id="${r.id}">${t('attach.here')}</button></li>`) : emptyState(t(q ? 'list.no_match' : 'common.empty')));
      } catch (err) {
        render(rows, errorBox(errorText(err), true));
      } finally {
        rows.removeAttribute('aria-busy');
      }
    };
    el.addEventListener('change', (e) => {
      if (e.target.dataset.role !== 'kind') return;
      kind = e.target.value;
      load();
    });
    el.addEventListener('input', (e) => {
      if (e.target.dataset.role !== 'q') return;
      q = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(load, 300);
    });
    const off = on(rows, 'click', {
      link: async (e, btn) => {
        btn.disabled = true;
        try {
          await write('files.link', { record_id: btn.dataset.id, files: [{ id: query.id }] });
          savedBack(t('attach.done'), `/documents?id=${query.id}`);
        } catch (err) {
          btn.disabled = false;
          toast(whyNot(err), 'error');
        }
      },
    });
    load();
    return () => {
      off();
      clearTimeout(timer);
    };
  },
};
