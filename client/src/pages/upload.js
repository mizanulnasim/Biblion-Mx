// Save a paper (owner's choice, 8 Dec 2026): take a photo or choose files,
// drop them here (or anywhere on the app), or share them from another app
// on Android. Photos are made smaller, and several photos can go as one
// PDF. PDFs are at most 10 MB. Each one is sent at once and the app says
// what it did with it: an entry to check and confirm, a paper saved in the
// library, or one kept "to sort" because the rules could not tell.
// Without a connection a paper waits on this phone and sends itself later
// (the rules: offline/papers.js). A paper shared into the app is sent at
// once when it came after the person signed in here; one that came before
// (nobody was signed in, or someone else was) is shown and sent only when
// the person says so, so it never goes under the wrong name without a word.
// Also: the list of uploads.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { fileBytes, isImage, photosToPdf, shrinkPhoto, takeDropped, thumbOf, toBase64 } from '../ui/files.js';
import { t } from '../core/i18n.js';
import { ApiError, read, write } from '../core/api.js';
import { device, getState } from '../core/state.js';
import { idbStore } from '../offline/idb.js';
import { PAPER_CAPS, createPaperSender, expired, hasRoom, newPaper, sendsLater, sharedIn, waitingFor } from '../offline/papers.js';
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

const store = idbStore('papers');
const me = () => getState().meta.user.id;

// Why the server did not take a file, in words; `id`: the earlier upload
// of the very same file, when there is one to open.
function refusal(name, error) {
  const field = error.fields && error.fields.data;
  return { text: `${name}: ${field ? t(field.code, field.params) : t(errorMessageId(error.code), error.params)}`, id: field && field.params.id };
}

// One paper to the server. `opId`: a waiting paper's own id, so it is
// never saved twice.
async function upload({ name, mime, bytes, thumb }, opId) {
  return write('intake.upload', { name, mime, data: toBase64(bytes), thumb: thumb || null }, { opId });
}

const sender = createPaperSender({
  store,
  async send(paper) {
    try {
      return await upload({ ...paper, bytes: await fileBytes(paper.blob) }, paper.id);
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      return { status: 'failed', error: err };
    }
  },
  lock: (fn) => (navigator.locks ? navigator.locks.request('bm.papers', { ifAvailable: true }, (lock) => (lock ? fn() : null)) : fn()),
  now: Date.now,
});

// The open upload page: {show(), told(notes)}; null while another page is open.
let open = null;
// The waiting paper being sent now.
let sendingId = '';
let sendingNow = false;

// Sends this person's waiting papers, oldest first: when the page opens,
// when the app starts and when the connection is back (core/live.js).
// What was sent joins "Just uploaded"; with the page closed, a message says so.
async function sendWaiting() {
  for (const old of expired(await store.all(), me(), Date.now())) await store.remove(old.id);
  if (sendingNow || !navigator.onLine) return;
  sendingNow = true;
  let report = null;
  try {
    report = await sender.run(me(), (paper) => {
      sendingId = paper.id;
      if (open) open.show();
    });
  } finally {
    sendingNow = false;
    sendingId = '';
  }
  if (!report) return;
  recent = [...report.sent.map((s) => ({ id: s.id, out: s.out })).reverse(), ...recent].slice(0, KEPT);
  const notes = [...report.already, ...report.refused].map((r) => refusal(r.paper.name, r.error));
  if (open) {
    open.told(notes);
    return;
  }
  if (report.sent.length) toast(t('paper.waiting_sent', { count: report.sent.length }));
  for (const note of notes) toast(note.text, 'error');
}

// When a waiting or shared paper was chosen, as the lists say it.
const chosenAt = (paper) => dateShortTime(new Date(paper.created_at).toISOString());

// One paper waiting on this phone: its name, since when, and "Remove"
// (not while it is being sent).
function waitingRow(paper) {
  const going = paper.id === sendingId;
  return html`<li><div class="card-head paper">${picture(paper)}<div><strong>${paper.name}</strong>
    <p class="muted">${going ? t('saved.sending') : t('paper.waiting_since', { time: chosenAt(paper) })}</p>
    ${going ? '' : html`<div class="form-actions"><button type="button" class="btn btn-small" data-act="remove" data-id="${paper.id}">${t('saved.remove')}</button></div>`}</div></div></li>`;
}

// One paper shared into the app before this person signed in: sent only
// when they say so.
function sharedRow(paper) {
  return html`<li><div class="card-head paper">${picture(paper)}<div><strong>${paper.name}</strong>
    <p class="muted">${t('paper.shared_ask', { time: chosenAt(paper) })}</p>
    <div class="form-actions"><button type="button" class="btn btn-small btn-primary" data-act="take" data-id="${paper.id}">${t('paper.shared_send')}</button>
      <button type="button" class="btn btn-small" data-act="remove" data-id="${paper.id}">${t('saved.remove')}</button></div></div></div></li>`;
}

// One upload in the "Just uploaded" list: what it is now, what was read
// from it, and what can be done next.
function uploaded({ id, out }) {
  const f = out.file;
  let title = t('paper.saved', { title: kindLabel(out.kind) });
  let lines = [];
  let actions = '';
  if (out.status === 'to_sort') {
    title = t('paper.saved_to_sort');
    lines = [...(f ? [f.name] : []), `${t('paper.cannot_tell')}${out.guess ? ` ${t('paper.looks_like_line', { kind: kindLabel(out.guess) })}` : ''}`];
    actions = html`${out.can_ai ? html`<a class="btn btn-small" href="#/upload/doc?id=${id}&ai=1">${t('paper.read_ai')}</a>` : ''}
      <a class="btn btn-small" href="#/upload/doc?id=${id}">${t('paper.choose_kind')}</a>`;
  } else if (out.status === 'ready') {
    const entry = INTAKE_KINDS[out.kind].target !== 'file';
    title = out.amount ? t('paper.entry_amount', { kind: kindLabel(out.kind), amount: money(out.amount) }) : kindLabel(out.kind);
    lines = [t(entry ? 'paper.entry_line' : 'paper.needs_details')];
    actions = html`<a class="btn btn-small btn-primary" href="#/upload/doc?id=${id}">${t('paper.check_confirm')}</a>`;
  } else if (f) {
    title = t('paper.saved', { title: f.title || kindLabel(f.kind) });
    lines = [paperFacts(f, true).join(' · ')].filter(Boolean);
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
  sendWaiting,
  mount(el, { query }) {
    // Photos chosen together, waiting for "one paper or each its own".
    let chosen = [];
    // The shared papers the files in hand came from: deleted from the
    // phone's store once those files are sent or kept as waiting papers.
    let source = [];
    let busy = '';
    const messages = [];
    // This person's papers waiting on this phone, and the shared papers
    // that came before they signed in.
    let queued = [];
    let offered = [];
    let gone = false;

    function draw() {
      render(el, html`
        ${queued.length || !navigator.onLine ? html`<p class="notice notice-warn">${navigator.onLine ? '' : `${t('paper.no_internet')} `}${queued.length ? t('paper.waiting', { count: queued.length }) : t('paper.offline_keeps')}</p>` : ''}
        <section class="panel" data-role="zone"><h2 class="section-title">${t('nav.upload')}</h2>
          <p>${t('paper.intro')}</p>
          ${busy ? html`<p aria-busy="true">${busy}</p>` : chosen.length ? html`<p>${t('paper.photos_chosen', { count: chosen.filter(isImage).length })}</p>
          <div class="form-actions"><button type="button" class="btn btn-primary" data-act="join">${t('paper.join_one')}</button>
            <button type="button" class="btn" data-act="each">${t('paper.join_each')}</button></div>`
    : html`<div class="form-actions">
            <label class="btn btn-primary">${t('paper.take_photo')}<input type="file" accept="image/*" capture="environment" data-role="pick" class="sr-only"></label>
            <label class="btn">${t('paper.choose_files')}<input type="file" multiple accept="${ACCEPT}" data-role="pick" class="sr-only"></label></div>
          <p class="muted">${t('paper.types')}</p>
          ${/Android/.test(navigator.userAgent) ? html`<p class="muted">${t('paper.share_help')}</p>` : ''}`}
          ${messages.length ? html`<div class="alert" role="alert">${messages.map((m) => html`<p>${m.text} ${m.id ? html`<a href="#/upload/doc?id=${m.id}">${t('intake.open_earlier')}</a>` : ''}</p>`)}</div>` : ''}
        </section>
        ${offered.length ? html`<section class="panel"><h2 class="section-title">${t('paper.shared_title')}</h2><ul class="home-lines">${offered.map(sharedRow)}</ul></section>` : ''}
        ${queued.length ? html`<section class="panel"><h2 class="section-title">${t('paper.waiting_title')}</h2><ul class="home-lines">${queued.map(waitingRow)}</ul></section>` : ''}
        ${recent.length ? html`<section class="panel"><h2 class="section-title">${t('paper.just_uploaded')}</h2><ul class="home-lines">${recent.map(uploaded)}</ul></section>` : ''}`);
    }

    // The lists of waiting and shared papers as the phone's store has
    // them now, drawn.
    async function show() {
      const items = await store.all();
      if (gone) return;
      queued = waitingFor(items, me());
      offered = sharedIn(items).filter((p) => p.created_at < (device.get('since') || 0));
      draw();
    }

    // A paper that can't go now is kept on this phone to send itself
    // later; one too big, or one more than the phone keeps, is named instead.
    async function keep(f) {
      const size = f.bytes.length;
      const items = await store.all();
      if (size > MAX_UPLOAD_BYTES || !hasRoom(items, me(), size)) {
        messages.push({ text: `${f.name}: ${size > MAX_UPLOAD_BYTES ? t('intake.too_big', { mb: MAX_UPLOAD_BYTES / 1048576 }) : t('paper.full', { count: PAPER_CAPS.count, mb: PAPER_CAPS.bytes / 1048576 })}` });
        return;
      }
      // One after another in time, so they are sent in the order chosen.
      const last = Math.max(0, ...items.map((p) => p.created_at));
      await store.put(newPaper({ id: crypto.randomUUID(), owner: me(), name: f.name, mime: f.mime, blob: new Blob([f.bytes], { type: f.mime }), thumb: f.thumb || '', now: Math.max(Date.now(), last + 1) }));
    }

    // Sends the files one by one; each joins the list as its answer comes.
    // Without a connection (or when the server can't answer now) they are
    // kept on this phone instead. notes: what to say about files left out.
    async function send(files, join, notes = []) {
      chosen = [];
      const from = source;
      source = [];
      messages.splice(0, messages.length, ...notes);
      const made = [];
      try {
        busy = t('intake.uploading');
        draw();
        const ready = await prepare(files, join);
        let later = !navigator.onLine;
        for (const [i, f] of ready.entries()) {
          if (!later) {
            busy = t('paper.saving', { n: i + 1, of: ready.length });
            draw();
            try {
              const reply = await upload(f);
              if (reply.status === 'saved') {
                made.push({ id: reply.record_id, out: reply.data });
                recent = [made[made.length - 1], ...recent].slice(0, KEPT);
              } else {
                messages.push(refusal(f.name, reply.error));
              }
            } catch (err) {
              if (!(err instanceof ApiError && sendsLater(err.code))) throw err;
              later = true;
            }
          }
          if (later) await keep(f);
        }
        for (const id of from) await store.remove(id);
      } catch (err) {
        messages.push({ text: errorText(err) });
      }
      busy = '';
      // From the money screen's bill photo: straight to its check screen.
      if (query.send && made.length === 1 && made[0].out.status === 'ready') location.hash = `#/upload/doc?id=${made[0].id}`;
      else await show();
    }

    // Files that can't be sent are named; several photos ask first whether
    // they are one paper. said: what there is to say already.
    function add(list, said = []) {
      const files = [...list];
      const notes = [...said, ...files.filter(problem).map((f) => ({ text: `${f.name}: ${problem(f)}` }))];
      const good = files.filter((f) => !problem(f));
      if (good.length && good.filter(isImage).length < 2) {
        send(good, false, notes);
        return;
      }
      chosen = good;
      messages.splice(0, messages.length, ...notes);
      draw();
    }

    // Shared papers go the way of chosen files, as the signed-in person's.
    function take(papers, said) {
      if (busy || !papers.length) return;
      source = papers.map((p) => p.id);
      add(papers.map((p) => new File([p.blob], p.name, { type: p.mime })), said);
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
      join: () => send(chosen, true),
      each: () => send(chosen, false),
      take: (e, button) => take(offered.filter((p) => p.id === button.dataset.id)),
      // A waiting or shared paper is deleted from this phone, unsent.
      async remove(e, button) {
        const paper = [...queued, ...offered].find((p) => p.id === button.dataset.id);
        if (!paper || !await confirmDialog({ title: t('paper.remove_title'), body: t('paper.remove_body', { name: paper.name }), ok: t('saved.remove'), tone: 'danger' })) return;
        if (paper.id !== sendingId) await store.remove(paper.id);
        await show();
      },
    });
    // Back online: the notice goes, and core/live.js sends what waits.
    const onLine = () => show();
    window.addEventListener('online', onLine);
    window.addEventListener('offline', onLine);
    const failed = (err) => render(el, errorBox(errorText(err), true));

    open = {
      show,
      told(notes) {
        messages.push(...notes);
        show();
      },
    };
    // Shared files the service worker could not take.
    const left = query.left ? [{ text: t('paper.shared_left', { count: Number(query.left) || 1, mb: MAX_UPLOAD_BYTES / 1048576 }) }] : [];
    messages.push(...left);
    draw();
    if (recent.length) refresh().catch(failed);
    if (query.dropped) add(takeDropped());
    // Waiting papers are sent, and what was shared since this person
    // signed in goes with the files in hand.
    (async () => {
      await show();
      const fresh = sharedIn(await store.all()).filter((p) => p.created_at >= (device.get('since') || 0));
      if (!query.dropped) take(fresh, left);
      await sendWaiting();
    })().catch(failed);
    return () => {
      gone = true;
      open = null;
      window.removeEventListener('online', onLine);
      window.removeEventListener('offline', onLine);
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
      empty: t('common.empty'),
      emptySearch: t('list.no_match'),
      initial: { status: 'open' },
      filters: [{ name: 'status', label: t('intake.all'), options: [{ value: 'open', label: t('intake.filter.open') }, { value: 'done', label: t('intake.filter.done') }, { value: 'set_aside', label: t('intake.filter.set_aside') }] }],
      tools: html`<a class="btn btn-primary" href="#/upload">${adds(t('nav.upload'))}</a>`,
      columns: [
        { label: t('intake.when'), cell: (d) => dateShortTime(d.created_at), kind: 'nowrap' },
        { label: t('intake.file'), cell: (d) => d.name },
        { label: t('intake.kind'), cell: (d) => (d.kind ? t(INTAKE_KINDS[d.kind].label) : '') },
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
