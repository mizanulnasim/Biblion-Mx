// Save a paper (owner's choice, 8 Dec 2026): take a photo or choose files,
// drop them here (or anywhere on the app), or share them from another app
// on Android. Photos are made smaller, and several photos can go as one
// PDF. PDFs are at most 10 MB. Each one is sent at once and the app says
// what it did with it: an entry to check and confirm, a paper saved in the
// library, or one kept "to sort" because the rules could not tell.
// Also: the list of uploads.

import { html, on, render } from '../ui/html.js';
import { errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { fileBytes, isImage, photosToPdf, shrinkPhoto, takeDropped, takeSharedFiles, thumbOf, toBase64 } from '../ui/files.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateDoc, dateShortTime, money } from '../core/format.js';
import { INTAKE_KINDS, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '../../../shared/intake/kinds.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { intakeChip } from './upload-common.js';
import { kindLabel, paperFacts, picture } from './paper-common.js';

const ACCEPT = 'image/*,application/pdf,text/csv,.csv';
// How many of this visit's uploads the list keeps.
const KEPT = 20;

function typeOf(file) {
  if (file.type) return file.type;
  return /\.csv$/i.test(file.name) ? 'text/csv' : '';
}

// What can't be uploaded, and why; or '' when the file is fine.
function problem(file) {
  const type = typeOf(file);
  if (!isImage(file) && !UPLOAD_TYPES.includes(type)) return t('intake.bad_type');
  if (!isImage(file) && file.size > MAX_UPLOAD_BYTES) return t('intake.too_big', { mb: MAX_UPLOAD_BYTES / 1048576 });
  return '';
}

// The files to send: photos made smaller (or joined into one PDF), others as they are.
async function prepare(files, join) {
  const photos = files.filter(isImage);
  const out = [];
  if (join && photos.length > 1) {
    const shrunk = [];
    for (const f of photos) shrunk.push(await shrinkPhoto(f));
    out.push({ name: `${photos[0].name.replace(/\.[^.]+$/, '')}-${photos.length}.pdf`, mime: 'application/pdf', bytes: photosToPdf(shrunk), thumb: await thumbOf(photos[0]) });
  } else {
    for (const f of photos) out.push({ name: f.name.replace(/\.[^.]+$/, '.jpg'), mime: 'image/jpeg', bytes: (await shrinkPhoto(f)).bytes, thumb: await thumbOf(f) });
  }
  for (const f of files.filter((x) => !isImage(x))) out.push({ name: f.name, mime: typeOf(f), bytes: await fileBytes(f) });
  return out;
}

// This visit's uploads, newest first: [{id, out}] (out: what the server
// said became of it). Kept while the app stays open.
let recent = [];

// One upload in the "Just uploaded" list: what it is now, what was read
// from it, and what can be done next.
function uploaded({ id, out }) {
  const f = out.file;
  let title = t('paper.saved', { title: kindLabel(out.kind) });
  let lines = [];
  let actions = '';
  if (out.status === 'to_sort') {
    title = t('paper.saved_to_sort');
    lines = [`${t('paper.cannot_tell')}${out.guess ? ` ${t('paper.looks_like_line', { kind: kindLabel(out.guess) })}` : ''}`];
    actions = html`${out.can_ai ? html`<a class="btn btn-small" href="#/upload/doc?id=${id}&ai=1">${t('paper.read_ai')}</a>` : ''}
      <a class="btn btn-small" href="#/upload/doc?id=${id}">${t('paper.choose_kind')}</a>`;
  } else if (out.status === 'ready') {
    const entry = INTAKE_KINDS[out.kind].target !== 'file';
    title = out.amount ? t('paper.entry_amount', { kind: kindLabel(out.kind), amount: money(out.amount) }) : kindLabel(out.kind);
    lines = [t(entry ? 'paper.entry_line' : 'paper.needs_details')];
    actions = html`<a class="btn btn-small btn-primary" href="#/upload/doc?id=${id}">${t('paper.check_confirm')}</a>`;
  } else if (f) {
    title = t('paper.saved', { title: f.title || kindLabel(f.kind) });
    lines = [paperFacts(f, true).join(' · ')];
    if (out.reminders.length) lines.push(t('paper.reminders', { dates: out.reminders.map(dateDoc).join(t('paper.and')) }));
    if (out.task) lines.push(t('paper.task_made', { title: out.task.title, date: dateDoc(out.task.due_date) }));
    if (out.replaced) lines.push(t('paper.replaced_line'));
    actions = html`<a class="btn btn-small" href="#/documents?id=${f.id}&edit=1">${t('paper.change')}</a>`;
  } else if (out.status === 'confirmed' && INTAKE_KINDS[out.kind].owners) {
    lines = [t('paper.owners_line')];
  } else {
    title = kindLabel(out.kind);
    actions = html`<a class="btn btn-small" href="#/upload/doc?id=${id}">${t('intake.open')}</a>`;
  }
  return html`<li><div class="card-head paper">${picture(f || out)}<div><strong>${title}</strong>
    ${lines.map((line) => html`<p class="muted">${line}</p>`)}
    ${actions ? html`<div class="form-actions">${actions}</div>` : ''}</div></div></li>`;
}

export const uploadPage = {
  path: '/upload',
  title: 'nav.upload',
  perm: 'intake.upload',
  mount(el, { query }) {
    // Photos chosen together, waiting for "one paper or each its own".
    let waiting = [];
    let busy = '';
    const messages = [];

    function draw() {
      render(el, html`
        <section class="panel" data-role="zone"><h2 class="section-title">${t('nav.upload')}</h2>
          <p>${t('paper.intro')}</p>
          ${busy ? html`<p aria-busy="true">${busy}</p>` : waiting.length ? html`<p>${t('paper.photos_chosen', { count: waiting.filter(isImage).length })}</p>
          <div class="form-actions"><button type="button" class="btn btn-primary" data-act="join">${t('paper.join_one')}</button>
            <button type="button" class="btn" data-act="each">${t('paper.join_each')}</button></div>`
    : html`<div class="form-actions">
            <label class="btn btn-primary">${t('paper.take_photo')}<input type="file" accept="image/*" capture="environment" data-role="pick" class="sr-only"></label>
            <label class="btn">${t('paper.choose_files')}<input type="file" multiple accept="${ACCEPT}" data-role="pick" class="sr-only"></label></div>
          <p class="muted">${t('paper.types')}</p>`}
          ${messages.length ? html`<div class="alert" role="alert">${messages.map((m) => html`<p>${m.text} ${m.id ? html`<a href="#/upload/doc?id=${m.id}">${t('intake.open_earlier')}</a>` : ''}</p>`)}</div>` : ''}
        </section>
        ${recent.length ? html`<section class="panel"><h2 class="section-title">${t('paper.just_uploaded')}</h2><ul class="home-lines">${recent.map(uploaded)}</ul></section>` : ''}`);
    }

    // Sends the files one by one; each joins the list as its answer comes.
    // notes: what to say about files left out.
    async function send(files, join, notes = []) {
      waiting = [];
      messages.splice(0, messages.length, ...notes);
      const made = [];
      try {
        busy = t('intake.uploading');
        draw();
        const ready = await prepare(files, join);
        for (const [i, f] of ready.entries()) {
          busy = t('paper.saving', { n: i + 1, of: ready.length });
          draw();
          const reply = await write('intake.upload', { name: f.name, mime: f.mime, data: toBase64(f.bytes), thumb: f.thumb || null });
          if (reply.status === 'saved') {
            made.push({ id: reply.record_id, out: reply.data });
            recent = [made[made.length - 1], ...recent].slice(0, KEPT);
          } else {
            const field = reply.error.fields && reply.error.fields.data;
            messages.push({ text: `${f.name}: ${field ? t(field.code, field.params) : t(errorMessageId(reply.error.code), reply.error.params)}`, id: field && field.params.id });
          }
        }
      } catch (err) {
        messages.push({ text: errorText(err) });
      }
      busy = '';
      // From the money screen's bill photo: straight to its check screen.
      if (query.send && made.length === 1 && made[0].out.status === 'ready') location.hash = `#/upload/doc?id=${made[0].id}`;
      else draw();
    }

    // Files that can't be sent are named; several photos ask first whether
    // they are one paper.
    function add(list) {
      const files = [...list];
      const notes = files.filter(problem).map((f) => ({ text: `${f.name}: ${problem(f)}` }));
      const good = files.filter((f) => !problem(f));
      if (good.length && good.filter(isImage).length < 2) {
        send(good, false, notes);
        return;
      }
      waiting = good;
      messages.splice(0, messages.length, ...notes);
      draw();
    }

    // The list's rows as they are now (a kind chosen, details changed or an
    // entry confirmed on another screen since).
    async function refresh() {
      for (const { id } of recent) {
        const { data } = await read('intake.result', { id });
        recent = recent.map((r) => (r.id === id ? { id, out: data } : r));
      }
      draw();
    }

    const onPick = (e) => {
      if (e.target.dataset.role === 'pick' && e.target.files.length) add(e.target.files);
    };
    el.addEventListener('change', onPick);
    // Dropping on the box; dropping anywhere else on the app comes here too.
    const onOver = (e) => {
      if (e.target.closest('[data-role="zone"]')) e.preventDefault();
    };
    const onDrop = (e) => {
      if (!e.target.closest('[data-role="zone"]')) return;
      e.preventDefault();
      e.stopPropagation();
      add(e.dataTransfer.files);
    };
    el.addEventListener('dragover', onOver);
    el.addEventListener('drop', onDrop);
    const off = on(el, 'click', {
      join: () => send(waiting, true),
      each: () => send(waiting, false),
    });

    draw();
    if (recent.length) refresh().catch((err) => render(el, errorBox(errorText(err), true)));
    if (query.dropped) add(takeDropped());
    if (query.shared) takeSharedFiles().then(add).catch((err) => render(el, errorBox(errorText(err), true)));
    return () => {
      off();
      el.removeEventListener('change', onPick);
      el.removeEventListener('dragover', onOver);
      el.removeEventListener('drop', onDrop);
    };
  },
};


export const uploadsPage = {
  path: '/uploads',
  title: 'nav.uploads',
  perm: 'intake.upload',
  mount(el) {
    const list = mountList(el, {
      key: 'uploads',
      action: 'intake.list',
      area: 'intake',
      searchLabel: t('intake.search'),
      empty: t('intake.empty'),
      emptySearch: t('list.no_match'),
      initial: { status: 'open' },
      filters: [{ name: 'status', label: t('intake.all'), options: [{ value: 'open', label: t('intake.filter.open') }, { value: 'done', label: t('intake.filter.done') }, { value: 'set_aside', label: t('intake.filter.set_aside') }] }],
      tools: html`<a class="btn btn-primary" href="#/upload">${t('nav.upload')}</a>`,
      columns: [
        { label: t('intake.when'), cell: (d) => dateShortTime(d.created_at), kind: 'nowrap' },
        { label: t('intake.file'), cell: (d) => d.name },
        { label: t('intake.kind'), cell: (d) => (d.kind ? t(INTAKE_KINDS[d.kind].label) : '—') },
        { label: t('money.field.state'), cell: (d) => intakeChip(d.status), kind: 'nowrap' },
        { label: t('money.field.entered_by'), cell: (d) => d.uploaded_by || t('paper.by_email') },
      ],
      onRow: (d) => {
        location.hash = `#/upload/doc?id=${d.id}`;
      },
    });
    return () => list.destroy();
  },
};
