// Setup → Backup: every backup run with its rows, size, checksum and
// result; back up now; what the nightly clean-up last cleared; storage;
// and, for owners with their password, downloading a backup, restoring
// one (or a downloaded file), and resetting parts (rulebook 23).

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox, latestOnly } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { fileBytes, toBase64 } from '../ui/files.js';
import { t, localDigits } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateShortTime, figure } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const KINDS = {
  incremental: 'bkp.kind.incremental', daily: 'bkp.kind.daily', weekly: 'bkp.kind.weekly', monthly: 'bkp.kind.monthly', before: 'bkp.kind.before',
  manual: 'bkp.kind.manual', restore_test: 'bkp.kind.restore_test', restore: 'bkp.kind.restore', reset: 'bkp.kind.reset',
};
const PARTS = { money: 'bkp.part.money', books: 'bkp.part.books', cafe: 'bkp.part.cafe', customers: 'bkp.part.customers', staff: 'bkp.part.staff', other: 'bkp.part.other' };
const GROUPS = { core: 'bkp.group.core', accounts: 'bkp.group.accounts', books: 'bkp.group.books', cafe: 'bkp.group.cafe', hr: 'bkp.group.hr', customers: 'bkp.group.customers' };
const SHEET_CELLS = 10000000;
// What the nightly clean-up cleared, by rule (server/modules/cleanup.js).
const CLEARED = {
  codes: 'clr.codes', signins: 'clr.signins', upload_text: 'clr.upload_text', notifications: 'clr.notifications', stock_counts: 'clr.stock_counts',
  night_checks: 'clr.night_checks', day_ticks: 'clr.day_ticks', exports: 'clr.exports', announcement_reads: 'clr.announcement_reads', applicants: 'clr.applicants',
};

function size(bytes) {
  if (bytes >= 1073741824) return t('bkp.gb', { n: localDigits(String(Math.round((bytes / 1073741824) * 10) / 10)) });
  if (bytes >= 1048576) return t('bkp.mb', { n: localDigits((bytes / 1048576).toFixed(1)) });
  return t('bkp.kb', { n: localDigits(Math.max(1, Math.round(bytes / 1024))) });
}
const pct = (part, whole) => (whole > 0 ? localDigits(String(Math.round((part / whole) * 1000) / 10)) : '–');

function storageView(s) {
  if (!s) return html`<p class="muted">${t('bkp.storage_none')}</p>`;
  return html`<p>${t('bkp.drive', { used: size(s.drive.used), limit: size(s.drive.limit), pct: pct(s.drive.used, s.drive.limit) })}</p>
    <div class="list-body"><table class="table"><thead><tr><th scope="col">${t('bkp.sheet')}</th><th scope="col" class="num">${t('bkp.cells')}</th><th scope="col" class="num">${t('bkp.of_limit')}</th></tr></thead>
    <tbody>${s.sheets.map((g) => html`<tr><td data-label="${t('bkp.sheet')}"><span>${t(GROUPS[g.group])}</span></td>
      <td data-label="${t('bkp.cells')}" class="num"><span>${figure(g.cells)}</span></td>
      <td data-label="${t('bkp.of_limit')}" class="num"><span>${pct(g.cells, SHEET_CELLS)}%</span></td></tr>`)}</tbody></table></div>
    <p class="help">${t('bkp.checked', { when: dateShortTime(s.at) })}</p>`;
}

// The clean-up's last run: when, and how many of each it cleared.
function clearedView(last) {
  if (!last) return html`<p class="muted">${t('clr.never')}</p>`;
  const rules = Object.keys(CLEARED).filter((k) => last.counts[k]);
  const what = rules.length ? html`<ul class="moves">${rules.map((k) => html`<li><span>${t(CLEARED[k], { count: last.counts[k] })}</span></li>`)}</ul>` : html`<p class="muted">${t('clr.nothing')}</p>`;
  return html`<p>${t('clr.last', { when: dateShortTime(last.at) })}</p>${last.no_backup ? html`<p class="notice">${t('clr.no_backup')}</p>` : what}`;
}

function runView(r, owner) {
  const result = r.result === 'ok' ? chip(t('bkp.ok'), 'ok') : chip(t('bkp.failed'), 'error');
  return html`<tr>
    <td data-label="${t('bkp.when')}"><span>${dateShortTime(r.at)}${r.by ? html`<br><span class="muted">${t('bkp.by', { name: r.by })}</span>` : ''}</span></td>
    <td data-label="${t('bkp.kind')}"><span>${t(KINDS[r.kind])}${r.kind === 'reset' ? html`<br><span class="muted">${r.note.split(', ').map((p) => t(PARTS[p])).join(', ')}</span>` : r.note ? html`<br><span class="muted">${r.note}</span>` : ''}</span></td>
    <td data-label="${t('bkp.rows')}" class="num"><span>${r.rows ? figure(r.rows) : '—'}</span></td>
    <td data-label="${t('bkp.size')}" class="num"><span>${r.bytes ? size(r.bytes) : '—'}</span></td>
    <td data-label="${t('bkp.result')}"><span>${result}${r.missing ? html` <span class="muted">${t('bkp.missing', { count: r.missing })}</span>` : ''}${r.checksum ? html`<br><span class="muted">${t('bkp.checksum')} <code title="${r.checksum}">${r.checksum.slice(0, 12)}</code></span>` : ''}</span></td>
    <td><span class="check-actions">${owner && r.kept ? html`<button type="button" class="btn btn-small" data-act="download" data-id="${r.id}">${t('bkp.download')}</button>
      <button type="button" class="btn btn-small" data-act="restore" data-id="${r.id}">${t('bkp.restore')}</button>` : ''}</span></td>
  </tr>`;
}

function pageView(data, years, cleared) {
  return html`<p class="intro">${t('bkp.intro')}</p>
    <div class="form-actions"><button type="button" class="btn btn-primary" data-act="now">${t('bkp.now')}</button>
      ${data.owner ? html`<button type="button" class="btn" data-act="from-file">${t('bkp.from_file')}</button>
      <button type="button" class="btn btn-danger-quiet" data-act="reset">${t('bkp.reset')}</button>` : ''}</div>
    <section class="panel"><h2 class="section-title">${t('bkp.runs')}</h2>
      ${data.runs.length ? html`<div class="list-body"><table class="table"><thead><tr>
        <th scope="col">${t('bkp.when')}</th><th scope="col">${t('bkp.kind')}</th><th scope="col" class="num">${t('bkp.rows')}</th>
        <th scope="col" class="num">${t('bkp.size')}</th><th scope="col">${t('bkp.result')}</th><th scope="col"><span class="sr-only">${t('bkp.file_actions')}</span></th>
      </tr></thead><tbody>${data.runs.map((r) => runView(r, data.owner))}</tbody></table></div>` : emptyState(t('bkp.none'))}
      <p class="help">${t('bkp.elsewhere')}</p>
    </section>
    <section class="panel"><h2 class="section-title">${t('bkp.years')}</h2>
      <p class="help">${t('bkp.years_help')}</p>
      ${years.length ? html`<ul class="moves">${years.map((y) => html`<li><span class="pairs"><strong>${localDigits(String(y.year))}</strong><span>${t('bkp.year_rows', { count: y.rows })}</span></span>
        <button type="button" class="btn btn-small" data-act="year" data-year="${y.year}">${t('bkp.year_excel')}</button></li>`)}</ul>` : emptyState(t('bkp.no_years'))}
    </section>
    <section class="panel"><h2 class="section-title">${t('clr.title')}</h2>
      ${clearedView(cleared)}
      <p class="help">${t('clr.help')}</p>
    </section>
    <section class="panel"><div class="panel-head"><h2 class="section-title">${t('bkp.storage')}</h2>
        <button type="button" class="btn btn-small" data-act="storage">${t('bkp.check_storage')}</button></div>
      <div data-slot="storage">${storageView(data.storage)}</div>
    </section>`;
}

// Restore: from a kept backup (id) or a downloaded file. The reason, the
// typed word and then the password; afterwards everyone signs in again.
function restoreDialog(id) {
  const dialog = formDialog(t('bkp.restore_title'), formView({
    submit: t('bkp.restore'),
    fields: [
      ...(id ? [] : [{ name: 'file', label: t('bkp.file'), type: 'file', required: true }]),
      { name: 'reason', label: t('bkp.reason'), type: 'textarea', required: true },
      { name: 'confirm', label: t('bkp.type_word', { word: 'RESTORE' }), required: true, autocomplete: 'off' },
    ],
    extra: html`<p class="notice notice-warn">${t('bkp.restore_warn')}</p>`,
  }));
  const form = dialog.querySelector('form.form');
  if (!id) form.elements.file.setAttribute('accept', '.gz,application/gzip');
  bindForm(form, {
    schema: ACTIONS['backup.restore'].schema,
    busyLabel: t('bkp.restoring'),
    mapValues: (v) => ({ reason: v.reason, confirm: v.confirm, ...(id ? { id } : {}) }),
    onSubmit: async (v) => write('backup.restore', id ? v : { ...v, file: toBase64(await fileBytes(form.elements.file.files[0])) }),
    onSaved: () => {
      dialog.close();
      toast(t('bkp.restored'));
      // Every sign-in ended with the restore: this one too.
      setTimeout(() => location.reload(), 1500);
    },
  });
}

function resetDialog(onSaved) {
  const dialog = formDialog(t('bkp.reset_title'), formView({
    submit: t('bkp.reset'),
    fields: [
      { name: 'parts', label: t('bkp.parts'), type: 'checks', required: true, options: Object.keys(PARTS).map((p) => ({ value: p, label: t(PARTS[p]) })), help: t('bkp.parts_help') },
      { name: 'lists', label: t('bkp.lists'), type: 'checkbox', help: t('bkp.lists_help') },
      { name: 'confirm', label: t('bkp.type_word', { word: 'RESET' }), required: true, autocomplete: 'off' },
    ],
    extra: html`<p class="notice notice-warn">${t('bkp.reset_warn')}</p>`,
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['backup.reset'].schema,
    busyLabel: t('bkp.resetting'),
    mapValues: (v) => ({ parts: (v.parts || []).map((part) => ({ part })), lists: Boolean(v.lists), confirm: v.confirm }),
    onSubmit: (v) => write('backup.reset', v),
    onSaved: () => {
      dialog.close();
      toast(t('bkp.reset_done'));
      onSaved();
    },
  });
}

function saveBase64(name, base64, type) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
}

async function download(id) {
  const reply = await write('backup.download', { id });
  if (reply.status === 'saved') saveBase64(reply.data.name, reply.data.data, 'application/gzip');
}

export const backupPage = {
  path: '/backup',
  title: 'nav.backup',
  perm: 'backup.manage',
  mount(el) {
    const region = latestOnly(el);
    const load = () => region(
      () => Promise.all([read('backup.view'), read('archive.years'), read('cleanup.last')]),
      ([view, years, cleared]) => render(el, pageView(view.data, years.data, cleared.data)),
      (err) => render(el, errorBox(errorText(err), true)),
    );
    const busy = (btn, label, work) => whileBusy(btn, label, async () => {
      try {
        await work();
      } catch (err) {
        toast(errorText(err), 'error');
      }
    });
    const off = on(el, 'click', {
      now: (e, btn) => busy(btn, t('bkp.working'), async () => {
        const reply = await write('backup.now');
        if (reply.status === 'saved') {
          toast(t('bkp.done', { rows: figure(reply.data.rows) }));
          load();
        }
      }),
      storage: (e, btn) => busy(btn, t('bkp.working'), async () => {
        const reply = await write('backup.storage');
        if (reply.status === 'saved') render(el.querySelector('[data-slot="storage"]'), storageView(reply.data));
      }),
      download: (e, btn) => busy(btn, t('bkp.working'), () => download(btn.dataset.id)),
      year: (e, btn) => busy(btn, t('bkp.working'), async () => {
        const { data } = await read('archive.download', { year: Number(btn.dataset.year) });
        saveBase64(data.name, data.data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      }),
      restore: (e, btn) => restoreDialog(btn.dataset.id),
      'from-file': () => restoreDialog(''),
      reset: () => resetDialog(load),
    });
    load();
    return off;
  },
};
