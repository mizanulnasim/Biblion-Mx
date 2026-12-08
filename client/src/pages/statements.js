// Match a statement (rulebook 6.14): choose the account, then the bank,
// bKash or Nagad statement: its CSV or Excel download (read here), a PDF
// or photos (read by Google on the server; Gemini only when that reading
// is unsure, and only with a yes asked each time). The person checks every
// line (money out has a minus), fixes, adds or removes lines, then matches
// them with the app: lines matched to an entry, lines only on the
// statement, entries only in the app. Missing lines are ticked and each
// said to be an expense, an income or a move to or from another account;
// "Add the ticked lines" saves each as its own entry, as the money screen
// does (the same checks, warnings and approvals). An uploaded statement
// opens here with its text read.

import { html, on, render } from '../ui/html.js';
import { adds, icon } from '../ui/icons.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { errorText, whileBusy } from '../ui/form.js';
import { isImage, shrinkPhoto, toBase64 } from '../ui/files.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { dateShort, money, num, today } from '../core/format.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { readRows, readStatement } from '../../../shared/money/statement.js';
import { readXlsx } from '../../../shared/lib/xlsx-read.js';
import { details, kindLabel, payLink } from './money-common.js';
import { sendMoney } from './money-fields.js';
import { headed, tips } from '../ui/tip.js';

const day = (d) => dateShort(`${d}T06:00:00Z`);
const lineText = (l) => html`${day(l.date)} · <strong>${money(l.amount)}</strong>${l.note ? ` · ${l.note}` : ''}${l.ref ? html` <code>${l.ref}</code>` : ''}`;
const entryText = (e) => html`${day(e.date)} · ${kindLabel(e.kind)} · <strong>${money(e.effect)}</strong> · ${details(e)} <code>${e.id}</code>`;
// A line as the person may edit it (the amount as typed).
const editable = (l) => ({ date: l.date, amount: String(l.amount), note: l.note || '', ref: l.ref || '', unsure: Boolean(l.unsure) });
// What a missing line can be, by which way the money went.
const WHAT = { out: ['expense', 'move_out', 'other'], in: ['income', 'move_in', 'other'] };
const WHAT_LABELS = { expense: 'stmt.what.expense', income: 'stmt.what.income', move_out: 'stmt.what.move_out', move_in: 'stmt.what.move_in', other: 'stmt.what.other' };
const keyOf = (l) => `${l.date}|${l.amount}|${l.note}|${l.ref}`;

// A file's lines: a CSV or Excel download read here; a PDF or photo sent
// to be read (`sent` kept for a Gemini reading, when one is offered).
async function readFile(file) {
  if (/\.xlsx$/i.test(file.name)) return { lines: readRows(await readXlsx(new Uint8Array(await file.arrayBuffer()))).lines };
  if (/\.(csv|txt)$/i.test(file.name) || file.type.startsWith('text/')) return { lines: readStatement(await file.text()).lines };
  const sent = isImage(file) ? { name: file.name.replace(/\.\w+$/, '.jpg'), mime: 'image/jpeg', data: toBase64((await shrinkPhoto(file)).bytes) }
    : { name: file.name, mime: file.type || 'application/pdf', data: toBase64(new Uint8Array(await file.arrayBuffer())) };
  const { data } = await read('statements.read', sent);
  return { lines: data.lines, ai: data.can_ai ? sent : null };
}

// "Read with Gemini?": asked each time; nothing is sent unless the person
// says yes. Resolves to whether they did.
function askGemini() {
  return new Promise((resolve) => {
    let yes = false;
    const dialog = formDialog(t('stmt.ai_title'), html`<p>${t('stmt.ai_body')}</p>
      <p class="notice notice-warn">${t('paper.ai.warning')}</p>
      <div class="form-actions"><button type="button" class="btn btn-primary" data-act="yes">${t('paper.ai.yes')}</button>
        <button type="button" class="btn" data-act="no">${t('stmt.ai_no')}</button></div>
      <p class="muted">${t('paper.ai.every_time')}</p>`);
    dialog.addEventListener('close', () => resolve(yes));
    on(dialog, 'click', {
      yes: () => {
        yes = true;
        dialog.close();
      },
      no: () => dialog.close(),
    });
  });
}

export const statementsPage = {
  path: '/statements',
  title: 'nav.statements',
  perm: 'acc.view_all',
  mount(el, { query }) {
    let boot = null;
    let accountId = query.account || '';
    let lines = [];
    // The PDFs and photos whose reading was unsure, for Gemini.
    let unsure = [];
    let result = null;
    // Each missing line's choices (ticked, what it is, its category or other
    // account) and why it wasn't added, kept across a new match.
    const choices = new Map();
    const choiceOf = (l) => {
      if (!choices.has(keyOf(l))) choices.set(keyOf(l), { tick: false, what: l.amount < 0 ? 'expense' : 'income', with: '', error: '', op: crypto.randomUUID() });
      return choices.get(keyOf(l));
    };

    const lineRow = (l, i) => html`<tr data-i="${i}">
      <td data-label="${t('money.field.date')}"><input class="reason-input" type="date" data-k="date" value="${l.date}" aria-label="${t('money.field.date')}"></td>
      <td data-label="${t('money.field.details')}"><input class="reason-input" data-k="note" value="${l.note}" aria-label="${t('money.field.details')}"></td>
      <td data-label="${t('money.field.amount')}"><input class="reason-input" inputmode="decimal" data-k="amount" value="${l.amount}" aria-label="${t('money.field.amount')}">
        ${l.unsure ? chip(t('stmt.check_sign'), 'warn') : ''}</td>
      <td data-label="${t('money.field.ref')}"><input class="reason-input" data-k="ref" value="${l.ref}" aria-label="${t('money.field.ref')}"></td>
      <td><button type="button" class="icon-btn" data-act="remove" aria-label="${t('stmt.remove')}" title="${t('stmt.remove')}">${icon('close')}</button></td></tr>`;

    function linesView() {
      const [about, help] = tips(t('stmt.lines_help'));
      return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('stmt.lines', { count: lines.length })}${about}</h2>
          <button type="button" class="btn btn-small" data-act="new-line">${adds(t('stmt.new_line'), true)}</button></div>${help}
        ${unsure.length ? html`<div class="notice notice-warn"><p>${t('stmt.unsure')}</p>
          <button type="button" class="btn btn-small" data-act="gemini">${t('paper.read_ai')}</button></div>` : ''}
        ${lines.length ? html`<div class="list-body"><table class="table"><thead><tr><th>${t('money.field.date')}</th><th>${t('money.field.details')}</th>
          <th>${t('money.field.amount')}</th><th>${t('money.field.ref')}</th><th></th></tr></thead><tbody>${lines.map(lineRow)}</tbody></table></div>` : emptyState(t('stmt.no_lines_yet'))}
        <div class="form-actions"><button type="button" class="btn btn-primary" data-act="match">${t('stmt.match')}</button></div></section>`;
    }

    // A missing line: ticked to add, what it is, and its category or the other account.
    function missingRow(l, i) {
      const c = choiceOf(l);
      const others = boot.accounts.filter((a) => a.id !== accountId);
      const option = (value, label, chosen) => html`<option value="${value}" ${value === chosen ? 'selected' : ''}>${label}</option>`;
      const second = c.what === 'expense' ? boot.categories : c.what.startsWith('move') ? others : null;
      const kind = l.amount < 0 ? 'expense' : 'income';
      const label = second ? t(c.what === 'expense' ? 'money.field.category' : 'stmt.other_account') : '';
      return html`<tr data-i="${i}">
        <td data-label="${t('stmt.add')}"><input type="checkbox" data-c="tick" ${c.tick ? 'checked' : ''} aria-label="${t('stmt.add')}"></td>
        <td data-label="${t('stmt.line')}">${lineText(l)}${c.error ? html`<p class="field-error">${c.error}</p>` : ''}</td>
        <td data-label="${t('stmt.what')}"><select class="reason-input" data-c="what" aria-label="${t('stmt.what')}">${WHAT[l.amount < 0 ? 'out' : 'in'].map((w) => option(w, t(WHAT_LABELS[w]), c.what))}</select></td>
        <td ${label ? html`data-label="${label}"` : ''}>${second ? html`<select class="reason-input" data-c="with" aria-label="${label}">
          ${option('', t('money.choose'), c.with)}${second.map((x) => option(x.id, x.name, c.with))}</select>`
          : c.what === 'other' ? html`<a href="${payLink({ kind, date: l.date, amount: Math.abs(l.amount), account_id: accountId, note: l.note, ref: l.ref })}" target="_blank" rel="noopener noreferrer">${t('stmt.open_form')}</a>` : ''}</td></tr>`;
    }

    function resultView() {
      const r = result;
      return html`<section class="panel">${headed(t('stmt.missing', { count: r.missing.length }), t('stmt.missing_help'))}
          ${r.missing.length ? html`<div class="list-body"><table class="table" data-role="missing"><thead><tr><th></th><th>${t('stmt.line')}</th><th>${t('stmt.what')}</th><th></th></tr></thead>
            <tbody>${r.missing.map(missingRow)}</tbody></table></div>
            <div class="form-actions"><button type="button" class="btn btn-primary" data-act="add-ticked">${t('stmt.add_ticked')}</button></div>` : emptyState(t('stmt.none'))}</section>
        <section class="panel">${headed(t('stmt.extra', { count: r.extra.length }), t('stmt.extra_help'))}
          ${r.extra.length ? html`<ul class="waiting-list">${r.extra.map((e) => html`<li class="check-item"><span>${entryText(e)}</span></li>`)}</ul>` : emptyState(t('stmt.none'))}</section>
        <section class="panel"><h2 class="section-title">${t('stmt.matched', { count: r.matched.length })}</h2>
          ${r.matched.length ? html`<ul class="waiting-list">${r.matched.map((m) => html`<li class="check-item"><span>${lineText(m.line)}<br><span class="muted">${entryText(m.entry)}</span></span></li>`)}</ul>` : emptyState(t('stmt.none'))}</section>`;
    }

    function draw() {
      render(el.querySelector('[data-slot="lines"]'), linesView());
      render(el.querySelector('[data-slot="result"]'), result ? resultView() : '');
    }

    async function match() {
      const sent = lines.map((l) => ({ date: l.date, amount: num(l.amount), note: l.note.trim(), ref: l.ref.trim() }));
      const bad = sent.findIndex((l) => !/^\d{4}-\d{2}-\d{2}$/.test(l.date) || !l.amount);
      if (!sent.length || bad >= 0) {
        toast(t(sent.length ? 'stmt.line_wrong' : 'stmt.no_lines_yet', { n: bad + 1 }), 'error');
        return;
      }
      try {
        result = (await read('statements.match', { account_id: accountId, lines: sent })).data;
        draw();
      } catch (err) {
        toast(errorText(err), 'error');
      }
    }

    // The ticked lines, one after the other, each the entry the money
    // screen would save; then matched again, so the added ones show as matched.
    async function addTicked() {
      let added = 0;
      for (const l of result.missing) {
        const c = choiceOf(l);
        if (!c.tick) continue;
        c.error = '';
        const amount = Math.abs(l.amount);
        const base = { date: l.date, amount, note: l.note || undefined, ref: l.ref || undefined };
        const payload = c.what === 'expense' ? { ...base, kind: 'expense', account_id: accountId, category_id: c.with }
          : c.what === 'income' ? { ...base, kind: 'income', account_id: accountId }
            : c.what === 'move_out' ? { ...base, kind: 'transfer', account_id: accountId, to_account_id: c.with }
              : c.what === 'move_in' ? { ...base, kind: 'transfer', account_id: c.with, to_account_id: accountId } : null;
        if (!payload || ((c.what === 'expense' || c.what.startsWith('move')) && !c.with)) {
          c.error = t(payload ? 'stmt.choose_with' : 'stmt.use_form');
          continue;
        }
        try {
          const reply = await sendMoney(payload, c.op);
          if (reply.status === 'saved' || reply.status === 'queued') {
            choices.delete(keyOf(l));
            added++;
          } else if (reply.status === 'rejected') {
            const field = Object.values(reply.error.fields || {})[0];
            c.error = field ? t(field.code, field.params) : t(errorMessageId(reply.error.code), reply.error.params);
          } else c.error = t('stmt.not_added');
        } catch (err) {
          c.error = errorText(err);
        }
      }
      if (!added && ![...choices.values()].some((c) => c.error)) {
        toast(t('stmt.none_ticked'), 'error');
        return;
      }
      toast(t('stmt.added', { count: added }), added ? 'info' : 'error');
      await match();
    }

    async function readFiles(input) {
      const files = [...input.files];
      if (!files.length) return;
      const slot = el.querySelector('[data-slot="reading"]');
      render(slot, html`<p class="muted" aria-live="polite">${t('stmt.reading')}</p>`);
      lines = [];
      unsure = [];
      result = null;
      try {
        for (const [src, file] of files.entries()) {
          const got = await readFile(file);
          lines.push(...got.lines.map((l) => ({ ...editable(l), src })));
          if (got.ai) unsure.push({ src, sent: got.ai });
        }
        render(slot, lines.length ? '' : html`<p class="notice notice-warn">${t('stmt.no_lines')}</p>`);
      } catch (err) {
        render(slot, html`<p class="notice notice-warn">${err.code ? errorText(err) : t('stmt.cannot_read')}</p>`);
      }
      input.value = '';
      draw();
    }

    // Gemini, for each file whose reading was unsure: its lines take the
    // place of what was read from that file.
    async function readWithGemini(btn) {
      if (!(await askGemini())) return;
      await whileBusy(btn, t('paper.ai.reading'), async () => {
        for (const { src, sent } of unsure) {
          try {
            const { data } = await read('statements.read', { ...sent, consent: true });
            if (!data.ai_read) toast(t('stmt.ai_failed'), 'error');
            lines = [...lines.filter((l) => l.src !== src), ...data.lines.map((l) => ({ ...editable(l), src }))];
          } catch (err) {
            toast(errorText(err), 'error');
          }
        }
        unsure = [];
        result = null;
      });
      draw();
    }

    render(el, html`<div aria-busy="true"></div>`);
    // From an uploaded statement: its account chosen and its text read.
    Promise.all([read('money.boot'), query.doc ? read('intake.get', { id: query.doc }) : null]).then(([{ data }, doc]) => {
      boot = data;
      if (!boot.accounts.some((a) => a.id === accountId)) accountId = (boot.accounts[0] || {}).id || '';
      if (doc) lines = readStatement(doc.data.text).lines.map(editable);
      const [about, help] = tips(t('stmt.help'));
      render(el, html`<section class="panel"><h2 class="section-title">${t('stmt.statement')}${about}</h2>${help}
          <div class="field"><label for="stmt-account">${t('money.field.account')}</label>
            <select id="stmt-account" class="reason-input" data-role="account">${boot.accounts.map((a) => html`<option value="${a.id}" ${a.id === accountId ? 'selected' : ''}>${a.name}</option>`)}</select></div>
          <div class="field"><label for="stmt-file">${t('stmt.file')}</label>
            <input id="stmt-file" type="file" multiple accept=".csv,.xlsx,.pdf,.txt,text/csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/*" data-role="file"></div>
          <div data-slot="reading"></div></section>
        <div data-slot="lines"></div><div data-slot="result"></div>`);
      draw();
    }).catch((err) => render(el, errorBox(errorText(err), true)));

    const lineAt = (target) => lines[Number(target.closest('tr').dataset.i)];
    const onInput = (e) => {
      if (!e.target.dataset.k) return;
      const line = lineAt(e.target);
      line[e.target.dataset.k] = e.target.value;
      if (e.target.dataset.k === 'amount') line.unsure = false;
    };
    const onChange = (e) => {
      if (e.target.dataset.role === 'account') {
        accountId = e.target.value;
        result = null;
        draw();
      } else if (e.target.dataset.role === 'file') readFiles(e.target);
      else if (e.target.dataset.c) {
        const c = choiceOf(result.missing[Number(e.target.closest('tr').dataset.i)]);
        if (e.target.dataset.c === 'tick') c.tick = e.target.checked;
        else c[e.target.dataset.c] = e.target.value;
        if (e.target.dataset.c === 'what') {
          c.with = '';
          c.tick = true;
          draw();
        }
      }
    };
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    const off = on(el, 'click', {
      'new-line': () => {
        lines.push({ date: today(), amount: '', note: '', ref: '', unsure: false });
        draw();
      },
      remove: (e, btn) => {
        lines.splice(Number(btn.closest('tr').dataset.i), 1);
        draw();
      },
      gemini: (e, btn) => readWithGemini(btn),
      match: (e, btn) => whileBusy(btn, t('stmt.matching'), match),
      'add-ticked': (e, btn) => whileBusy(btn, t('common.saving'), addTicked),
    });
    return () => {
      off();
      el.removeEventListener('input', onInput);
      el.removeEventListener('change', onChange);
    };
  },
};
