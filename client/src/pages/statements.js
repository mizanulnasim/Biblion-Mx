// Match a statement: choose the account, then a bank, bKash or Nagad
// statement as a CSV file (or its text pasted). Three lists: lines matched
// to an entry, lines only on the statement (each with "Add" opening the
// money screen filled in), and entries only in the app.

import { html, on, render } from '../ui/html.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { dateShort, money } from '../core/format.js';
import { readStatement } from '../../../shared/money/statement.js';
import { details, kindLabel, payLink } from './money-common.js';

const day = (d) => dateShort(`${d}T06:00:00Z`);
const lineText = (l) => html`${day(l.date)} · <strong>${money(l.amount)}</strong>${l.note ? ` · ${l.note}` : ''}${l.ref ? html` <code>${l.ref}</code>` : ''}`;
const entryText = (e) => html`${day(e.date)} · ${kindLabel(e.kind)} · <strong>${money(e.effect)}</strong> · ${details(e)} <code>${e.id}</code>`;

function resultView(r, accountId) {
  const add = (l) => payLink({ kind: l.amount > 0 ? 'income' : 'expense', date: l.date, amount: Math.abs(l.amount), account_id: accountId, note: l.note, ref: l.ref });
  return html`<section class="panel"><h2 class="section-title">${t('stmt.missing', { count: r.missing.length })}</h2><p class="help">${t('stmt.missing_help')}</p>
      ${r.missing.length ? html`<ul class="waiting-list">${r.missing.map((l) => html`<li class="check-item"><span>${lineText(l)}</span>
        <a class="btn btn-small btn-primary" href="${add(l)}" target="_blank" rel="noopener noreferrer">${t('stmt.add')}</a></li>`)}</ul>` : emptyState(t('stmt.none'))}</section>
    <section class="panel"><h2 class="section-title">${t('stmt.extra', { count: r.extra.length })}</h2><p class="help">${t('stmt.extra_help')}</p>
      ${r.extra.length ? html`<ul class="waiting-list">${r.extra.map((e) => html`<li class="check-item"><span>${entryText(e)}</span></li>`)}</ul>` : emptyState(t('stmt.none'))}</section>
    <section class="panel"><h2 class="section-title">${t('stmt.matched', { count: r.matched.length })}</h2>
      ${r.matched.length ? html`<ul class="waiting-list">${r.matched.map((m) => html`<li class="check-item"><span>${lineText(m.line)}<br><span class="muted">${entryText(m.entry)}</span></span></li>`)}</ul>` : emptyState(t('stmt.none'))}</section>`;
}

export const statementsPage = {
  path: '/statements',
  title: 'nav.statements',
  perm: 'acc.view_all',
  mount(el, { query }) {
    render(el, html`<div aria-busy="true"></div>`);
    // From an uploaded statement: its account chosen and its text filled in.
    Promise.all([read('money.boot'), query.doc ? read('intake.get', { id: query.doc }) : null]).then(([{ data }, doc]) => {
      render(el, html`<section class="panel"><p class="help">${t('stmt.help')}</p>
        <div class="field"><label for="stmt-account">${t('money.field.account')}</label>
          <select id="stmt-account" data-role="account">${data.accounts.map((a) => html`<option value="${a.id}" ${a.id === query.account ? 'selected' : ''}>${a.name}</option>`)}</select></div>
        <div class="field"><label for="stmt-file">${t('stmt.file')}</label><input id="stmt-file" type="file" accept=".csv,text/csv,text/plain" data-role="file"></div>
        <div class="field"><label for="stmt-text">${t('stmt.paste')}</label><textarea id="stmt-text" data-role="text" rows="4">${doc ? doc.data.text : ''}</textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-primary" data-act="match">${t('stmt.match')}</button></div></section>
        <div data-slot="result"></div>`);
    }).catch((err) => render(el, errorBox(errorText(err), true)));
    return on(el, 'click', {
      match: (e, btn) => whileBusy(btn, t('stmt.matching'), async () => {
        const file = el.querySelector('[data-role="file"]').files[0];
        const text = file ? await file.text() : el.querySelector('[data-role="text"]').value;
        const { lines, columns } = readStatement(text);
        if (!columns || !lines.length) {
          toast(t(columns ? 'stmt.no_lines' : 'stmt.no_columns'), 'error');
          return;
        }
        const accountId = el.querySelector('[data-role="account"]').value;
        try {
          render(el.querySelector('[data-slot="result"]'), resultView((await read('statements.match', { account_id: accountId, lines })).data, accountId));
        } catch (err) {
          toast(errorText(err), 'error');
        }
      }),
    });
  },
};
