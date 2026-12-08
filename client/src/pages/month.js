// Month closing: an accounting month's figures as v1 works them out
// (income, costs, salaries, profit, the loss carried and each share), what
// has to be done first, closing it (shareholders), and reopening the latest
// closed month with a reason. And Shareholders: each one's account with
// the business (the signed-in one's own first, with Take money out), their
// shares from a date, and loans with their yearly interest.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { count, dateShort, monthLabel, money, today } from '../core/format.js';
import { reportView } from '../ui/report.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { openStoredFile } from '../ui/open-file.js';
import { kindLabel, owedChip, payHere, payLink } from './money-common.js';
import { keepInAddress } from '../core/router.js';
import { onTick, skipField, tickButton, tickedBy } from '../ui/steps.js';
import { headed, tips } from '../ui/tip.js';

const day = (d) => dateShort(`${d}T06:00:00Z`);
const STEP = {
  ended: 'month.step.ended', days: 'month.step.days', salaries: 'month.step.salaries', vendors: 'steps.month.vendors', publishers: 'steps.month.publishers',
  cafe_stock: 'steps.month.cafe_stock', utilities: 'month.step.utilities', reports: 'steps.month.reports', data_check: 'month.step.data_check',
};
// Utility bills are ticked by hand when none was ever entered.
const stepLabel = (s) => (s.id === 'utilities' && s.manual ? 'steps.month.utilities' : STEP[s.id]);
const STATE_CHIP = { done: ['month.done', 'ok'], todo: ['month.todo', 'danger'], warn: ['steps.optional', 'warn'] };

// The month's checklist: what the app sees, and the reviews people tick.
function stepsView(data) {
  return html`<ol class="checklist">${data.steps.map((s) => html`<li class="check">${chip(t(STATE_CHIP[s.state][0]), STATE_CHIP[s.state][1])}
      <span>${t(stepLabel(s), { date: day(s.params.date || today()), count: s.params.count || 0 })}</span>
      ${s.manual ? html`${tickedBy(s)} ${tickButton('month', data.month, s)}` : ''}</li>`)}</ol>
    ${data.steps.some((s) => s.required && s.state === 'todo') ? html`<p class="help">${t('steps.left', { count: data.steps.filter((s) => s.required && s.state === 'todo').length })}</p>` : ''}
    <div class="form-actions"><button type="button" class="btn btn-primary" data-act="close" ${data.steps[0].state === 'done' ? '' : 'disabled'}>${t('month.close')}</button></div>`;
}

export const monthClosingPage = {
  path: '/closing/month',
  title: 'nav.month_closing',
  perm: 'closing.month',
  mount(el, { query }) {
    let month = query.month || '';
    let data = null;
    async function load() {
      try {
        data = (await read('month.view', month ? { month } : {})).data;
        month = data.month;
        // The report itself is the shared monthly report.
        const report = (await read('reports.get', { report: 'monthly', month })).data.model;
        render(el, html`<div class="list-bar no-print">
            <label class="field-inline">${t('hr.month')} <input type="month" data-role="month" value="${month}" max="${data.current}"></label>
            <button type="button" class="btn" data-act="print">${t('pay.print')}</button>
          </div>
          <section class="panel no-print">
            ${data.closed ? html`<p>${chip(t('month.closed'), 'ok')} ${t('month.closed_on', { date: dateShort(data.closed_at) })}</p>
              ${data.files.length ? html`<p class="help">${t('month.files')}</p><div class="check-actions">${data.files.map((f) => html`<button type="button" class="btn btn-small" data-act="file" data-id="${f.id}">${f.name}</button>`)}</div>` : ''}
              <div class="form-actions"><button type="button" class="btn" data-act="reopen">${t('month.reopen')}</button></div>`
              : stepsView(data)}
          </section>
          ${reportView(report)}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const ask = (title, fields, action, done) => {
      const dialog = formDialog(title, formView({ submit: title, fields }));
      bindForm(dialog.querySelector('form.form'), {
        schema: ACTIONS[action].schema,
        busyLabel: t('common.saving'),
        mapValues: (v) => ({ ...v, month }),
        onSubmit: async (v) => {
          const reply = await write(action, v);
          // Closing the month from a task is what the task is done with.
          if (action === 'month.close' && query.task && reply.status === 'saved') await write('tasks.record', { id: query.task, record_id: reply.record_id });
          return reply;
        },
        onSaved: () => {
          dialog.close();
          toast(done);
          load();
        },
      });
    };
    const offClick = on(el, 'click', {
      // Printing is noted, so a report-printing task can be done with it.
      print: (e, btn) => {
        window.print();
        tapWrite(btn, () => write('reports.printed', { report: 'monthly', ref: month }), (reply) => query.task && write('tasks.record', { id: query.task, record_id: reply.record_id }));
      },
      file: (e, btn) => openStoredFile(btn.dataset.id),
      tick: (e, btn) => onTick(btn, load),
      close: () => ask(t('month.close'), [{ name: 'note', label: t('pay.note'), type: 'textarea' }, ...skipField(data.steps.filter((s) => s.required && s.state === 'todo').length)], 'month.close', t('month.closed_done')),
      reopen: () => ask(t('month.reopen'), [{ name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true }], 'month.reopen', t('month.reopened')),
    });
    const onMonth = (e) => {
      if (e.target.dataset.role !== 'month' || !e.target.value) return;
      month = e.target.value;
      load();
    };
    el.addEventListener('change', onMonth);
    const offArea = onArea('money', load);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
      el.removeEventListener('change', onMonth);
    };
  },
};

// ---- Shareholders ---------------------------------------------------------------

function sharesDialog(data, onDone) {
  const active = data.shareholders.filter((s) => s.status === 'active');
  const current = data.history[0] ? Object.fromEntries(data.history[0].shares.map((x) => [x.shareholder_id, String(x.percent)])) : {};
  const values = { from: today() };
  for (const s of active) values[`p_${s.id}`] = current[s.id] || '';
  const dialog = formDialog(t('sh.change_shares'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'from', label: t('sh.from'), type: 'date', required: true, help: t('sh.from_help') },
      ...active.map((s) => ({ name: `p_${s.id}`, label: t('sh.percent', { name: s.name }), inputmode: 'decimal' })),
      { name: 'note', label: t('pay.note'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['shareholders.shares.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ from: v.from, note: v.note, shares: active.filter((s) => v[`p_${s.id}`]).map((s) => ({ shareholder_id: s.id, percent: v[`p_${s.id}`] })) }),
    onSubmit: (v) => write('shareholders.shares.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

function loanDialog(loan, data, onDone) {
  const dialog = formDialog(loan ? loan.number : t('sh.add_loan'), formView({
    submit: t('common.save'),
    values: loan ? { ...loan, rate: String(loan.rate), opening: loan.opening ? String(loan.opening) : '' } : { opened: today(), direction: 'given', status: 'open' },
    fields: [
      { name: 'shareholder_id', label: t('money.field.shareholder'), type: 'select', required: true, placeholder: t('money.choose'), options: data.shareholders.map((s) => ({ value: s.id, label: s.name })) },
      { name: 'direction', label: t('sh.direction'), type: 'select', required: true, options: [{ value: 'given', label: t('sh.given') }, { value: 'taken', label: t('sh.taken') }] },
      { name: 'rate', label: t('sh.rate'), inputmode: 'decimal', help: t('sh.rate_help') },
      { name: 'opened', label: t('sh.opened'), type: 'date', required: true },
      { name: 'opening', label: t('sh.loan_opening'), inputmode: 'decimal', help: t('sh.loan_opening_help') },
      { name: 'note', label: t('pay.note'), type: 'textarea' },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'open', label: t('sh.open') }, { value: 'closed', label: t('sh.closed') }] },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['shareholders.loan.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, rate: v.rate || 0, opening: v.opening || 0, id: loan ? loan.id : null, version: loan ? loan.version : null }),
    onSubmit: (v) => write('shareholders.loan.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

// Loan entries naming no loan: each with its shareholder's loans to pick.
function unlinkedView(data) {
  return html`<section class="panel">${headed(t('sh.unlinked', { count: data.unlinked.length }), t('sh.unlinked_help'))}
    <ul class="punches">${data.unlinked.map((e) => {
    const loans = data.loans.filter((l) => l.shareholder_id === e.shareholder_id);
    return html`<li class="punch"><span><strong>${kindLabel(e.kind)} · ${money(e.amount)}</strong><br><span class="muted">${facts(t('sh.unlinked_line', { name: e.name, date: day(e.date) }))}</span></span>
      ${can('acc.loans') && loans.length ? html`<span class="field-inline"><select data-role="loan-for" data-id="${e.id}" aria-label="${t('money.field.loan')}">
        ${loans.map((l) => html`<option value="${l.id}">${t('sh.loan_number', { number: l.number })}</option>`)}</select>
        <button type="button" class="btn btn-small" data-act="link" data-id="${e.id}">${t('sh.link')}</button></span>` : html`<span class="muted">${t('sh.no_loan_for')}</span>`}</li>`;
  })}</ul></section>`;
}

// A shareholder's account with the business. What is owed is always said
// in words, by who owes whom, so no figure reads as a bare negative.
// A salary or a profit share not fully paid has Pay.
const PAID_BY = { salary: 'owner_salary', profit: 'profit_share' };
const ITEM = { opening: 'sh.item.opening', salary: 'sh.item.salary', interest: 'sh.item.interest', profit: 'sh.item.profit', buyout: 'sh.item.buyout', earlier: 'sh.item.earlier' };

// amount: what the business owes them (less than 0: they owe it).
function owesText(amount, name, you) {
  const p = { name, amount: money(Math.abs(amount)) };
  if (you) return amount < 0 ? t('sh.you_owe', p) : t('sh.owes_you', p);
  return amount < 0 ? t('sh.name_owes', p) : t('sh.owes_name', p);
}

// The account's lines, newest first: each thing owed (+) and each payment
// (−), dated, with what the business owes after it.
function linesView(r, payable) {
  if (!r.lines.length) return emptyState(t('sh.no_lines'));
  return html`<div class="list-body"><table class="table">
    <thead><tr><th scope="col">${t('money.field.date')}</th><th scope="col">${t('sh.line')}</th><th scope="col">${t('rep.col.amount')}</th><th scope="col">${t('sh.after')}</th></tr></thead>
    <tbody>${r.lines.slice().reverse().map((x) => html`<tr>
      <td data-label="${t('money.field.date')}" class="nowrap"><span>${x.date ? day(x.date) : '—'}</span></td>
      <td data-label="${t('sh.line')}"><span>${ITEM[x.kind] ? t(ITEM[x.kind]) : kindLabel(x.kind)}${x.month ? ` · ${monthLabel(x.month)}` : ''} ${x.state ? owedChip(x.state) : ''}
        ${payable && PAID_BY[x.kind] && x.state.left > 0 ? html`<button type="button" class="btn btn-small" data-act="pay" data-id="${r.id}" data-kind="${PAID_BY[x.kind]}" data-left="${x.state.left}">${t('suppliers.pay')}</button>` : ''}</span></td>
      <td data-label="${t('rep.col.amount')}" class="num"><span>${x.amount < 0 ? '−' : '+'} ${money(Math.abs(x.amount))}</span></td>
      <td data-label="${t('sh.after')}" class="num"><span>${x.balance < 0 ? t('sh.to_return', { amount: money(-x.balance) }) : money(x.balance)}</span></td>
    </tr>`)}</tbody></table></div>`;
}

// One account, opened under its row: the total in words, the person's own
// two buttons, then every line.
function accountView(r, { you, active }) {
  return html`<div class="sh-account">
    <p class="leave-left"><strong>${owesText(r.owed_to_them, r.name, you)}</strong></p>
    ${r.owes_business ? html`<p>${t('sh.against', { amount: money(r.owes_business) })} · ${t('sh.after_both', { line: owesText(r.settle, r.name, you) })}</p>` : ''}
    <p class="muted">${facts(t('sh.owed_parts', { salary: money(r.salary), profit: money(r.profit), interest: money(r.interest_earned), paid: money(r.salary_paid + r.profit_paid + r.withdrawn + r.dues_taken + r.deducted) }))}${r.opening_owed || r.opening_owes ? html`<br>${t('sh.opening_parts', { owed: money(r.opening_owed), owes: money(r.opening_owes) })}` : ''}</p>
    ${you && active ? html`<div class="form-actions"><button type="button" class="btn" data-act="take" data-id="${r.id}">${t('sh.take_out')}</button>
      ${can('acc.loans') ? html`<a class="btn" href="${payLink({ kind: 'loan_from_shareholder', party_id: r.id })}">${t('sh.put_in')}</a>` : ''}</div>` : ''}
    ${linesView(r, active)}</div>`;
}

// Every shareholder, the signed-in one's own account first and marked; a
// name opens that account under it. The row is the fold: its arrow at the
// end, as on every fold.
const FOLD = 'display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);width:100%;text-align:start';
function accountsView(data, who) {
  const active = new Set(data.shareholders.filter((s) => s.status === 'active').map((s) => s.id));
  const rows = data.statements.slice().sort((a, b) => (b.id === data.you) - (a.id === data.you));
  return html`<ul class="waiting-list">${rows.map((r) => html`<li class="check-item">
    <button type="button" class="link-btn" style="${FOLD}" data-act="who" data-id="${r.id}" aria-expanded="${r.id === who}"><strong>${r.name}</strong>
      ${r.id === data.you ? chip(t('sh.you'), 'ok') : ''}${r.profit_overdue ? chip(t('sh.profit_overdue', { amount: money(r.profit_overdue) }), 'danger') : ''}
      <span class="muted" style="margin-left:auto" aria-hidden="true">${r.id === who ? '▴' : '▾'}</span></button>
    ${r.id === who ? accountView(r, { you: r.id === data.you, active: active.has(r.id) }) : html`<span>${owesText(r.owed_to_them, r.name, r.id === data.you)}</span>`}
  </li>`)}</ul>`;
}

export const shareholdersPage = {
  path: '/shareholders',
  title: 'nav.shareholders',
  perm: 'acc.shareholders',
  mount(el, { query }) {
    let data = null;
    // The account open: the one in the address; else the person's own.
    let who = query.who;
    function draw() {
      render(el.querySelector('[data-role="accounts"]'), accountsView(data, who));
    }
    async function load() {
      try {
        data = (await read('shareholders.view')).data;
        if (who === undefined) who = data.you;
        const [loansAbout, loansHelp] = tips(t('sh.loans_help'));
        render(el, html`
          <section class="panel">${headed(t('sh.accounts'), t('sh.accounts_help'))}<div data-role="accounts"></div></section>
          <section class="panel"><div class="panel-head"><h2 class="section-title">${t('sh.shares')}</h2>
            ${can('closing.month') ? html`<button type="button" class="btn btn-small" data-act="shares">${t('sh.change_shares')}</button>` : ''}</div>
            ${data.history.length ? html`<ul class="punches">${data.history.map((h) => html`<li class="punch"><span><strong>${t('sh.from_date', { date: day(h.from) })}</strong>
              <span class="muted">${facts(h.shares.map((x) => `${x.name} ${count(x.percent)}%`).join(' · '))}</span></span></li>`)}</ul>` : emptyState(t('sh.no_shares'))}
            <nav class="links"><a href="#/shareholders/changes">${t('shc.title')}</a></nav></section>
          <section class="panel"><div class="panel-head"><h2 class="section-title">${t('sh.loans')}${loansAbout}</h2>
            ${can('acc.loans') ? html`<button type="button" class="btn btn-small" data-act="loan">${adds(t('sh.add_loan'), true)}</button>` : ''}</div>${loansHelp}
            ${data.loans.length ? html`<ul class="punches">${data.loans.map((l) => html`<li class="punch"><span><strong>${t('sh.loan_number', { number: l.number })} · ${l.name}</strong>
              <span class="pairs muted"><span>${t(l.direction === 'given' ? 'sh.given' : 'sh.taken')}</span><span>${t('sh.rate_line', { rate: l.rate })}</span><span>${t('sh.balance', { amount: money(l.balance) })}</span></span></span>
              ${l.status === 'open' ? '' : chip(t('sh.closed'), 'muted')}
              ${can('acc.loans') ? html`<button type="button" class="btn btn-small" data-act="loan" data-id="${l.id}">${t('common.edit')}</button>` : ''}</li>`)}</ul>` : emptyState(t('sh.no_loans'))}</section>
          ${data.unlinked.length ? unlinkedView(data) : ''}`);
        draw();
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', {
      // The account open stays in the address, so Back and a reload return to it.
      who: (e, btn) => {
        who = btn.dataset.id === who ? '' : btn.dataset.id;
        keepInAddress('who', who);
        draw();
      },
      // The owner-withdrawal kind in the small pay form, over the account.
      take: (e, btn) => {
        const r = data.statements.find((x) => x.id === btn.dataset.id);
        payHere({ name: r.name, pay: { kind: 'owner_withdrawal', party_id: r.id }, amount: 0, owed: Math.max(0, r.owed_to_them) }, load);
      },
      pay: (e, btn) => payHere({ name: data.statements.find((s) => s.id === btn.dataset.id).name, pay: { kind: btn.dataset.kind, party_id: btn.dataset.id }, amount: Number(btn.dataset.left), owed: Number(btn.dataset.left) }, load),
      shares: () => sharesDialog(data, load),
      loan: (e, btn) => loanDialog(btn.dataset.id ? data.loans.find((l) => l.id === btn.dataset.id) : null, data, load),
      link: (e, btn) => tapWrite(btn, () => write('shareholders.loan.link', { id: btn.dataset.id, loan_id: el.querySelector(`[data-role="loan-for"][data-id="${btn.dataset.id}"]`).value }), load),
    });
    const offArea = onArea('money', load);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
    };
  },
};
