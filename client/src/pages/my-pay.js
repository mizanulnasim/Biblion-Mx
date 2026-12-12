// My pay: the person's own pay account and payslips, each salary payment
// with its receipt, and the advances they asked for (asking for one here).
// The same view is the Pay tab of a staff member's page, for those who see
// everyone's pay (payroll.view): the server sends nobody else's without it.

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox, facts, staleNotice } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { openStoredFile } from '../ui/open-file.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { dateShort, money, monthLabel as monthName } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const day = (date) => dateShort(`${date}T06:00:00Z`);

// Food allowance by week (Saturday to Friday), newest first, each paid,
// partly paid or not, and the day it is paid up to.
function foodWeeksView(weeks, upTo) {
  const earning = weeks.filter((w) => w.earned);
  if (!earning.length) return '';
  const state = (w) => (w.paid >= w.earned ? chip(t('pay.state.paid'), 'ok') : w.paid ? chip(t('pay.state.partial', { amount: money(w.earned - w.paid) }), 'warn') : chip(t('pay.state.pending'), 'muted'));
  return html`<h3 class="subhead">${t('pay.food_weeks')}</h3>
    ${upTo ? html`<p class="muted">${t('pay.food_paid_up_to', { date: day(upTo) })}</p>` : ''}
    <dl class="slip">${earning.slice().reverse().map((w) => html`<dt>${t('pay.period', { from: day(w.from), to: day(w.to) })}</dt><dd>${money(w.earned)} ${state(w)}</dd>`)}</dl>`;
}

// Each salary payment, by its day, with its receipt.
function paymentsView(payments = []) {
  if (!payments.length) return '';
  return html`<h3 class="kind-group">${t('pay.payments')}</h3>
    <dl class="details">${payments.map((p) => html`<dt style="align-self:center">${day(p.date)}</dt><dd class="punch" style="flex-wrap:nowrap">
      <span>${t('pay.payment_line', { amount: money(p.amount), month: monthName(p.month) })}</span>
      ${p.receipt ? html`<button type="button" class="btn btn-small" data-act="receipt" data-id="${p.receipt}">${t('pay.receipt_open')}</button>` : ''}</dd>`)}</dl>`;
}

// The advances asked for, by the day asked, each in a sentence.
const ADVANCE = { waiting: 'pay.adv.waiting', approved: 'pay.adv.approved', declined: 'pay.adv.declined', paid: 'pay.adv.paid' };
function advancesView(list = []) {
  if (!list.length) return '';
  return html`<h3 class="kind-group">${t('pay.advances_asked')}</h3>
    <dl class="details">${list.map((a) => html`<dt>${dateShort(a.created_at)}</dt><dd>${t(ADVANCE[a.status], { amount: money(a.amount), note: a.decide_note })}</dd>`)}</dl>`;
}

function askAdvance(onDone) {
  const dialog = formDialog(t('pay.ask_advance'), formView({
    submit: t('hr.send_fix'),
    fields: [
      { name: 'amount', label: t('money.field.amount'), inputmode: 'decimal', required: true },
      { name: 'instalment', label: t('money.field.instalment'), inputmode: 'decimal', help: t('pay.ask_instalment_help') },
      { name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['advance.ask'].schema,
    busyLabel: t('common.saving'),
    onSubmit: (v) => write('advance.ask', v),
    onSaved: () => {
      dialog.close();
      toast(t('rota.sent'));
      onDone();
    },
  });
}

// own: the person's own account, worded to them.
function accountView(data, own) {
  const a = data.account;
  const late = (o) => ({ month: monthName(o.month), amount: money(o.left), date: day(o.due_by) });
  return html`<section class="panel">
      <h2 class="section-title">${t(own ? 'pay.my_account' : 'pay.account')}</h2>
      ${data.overdue.map((o) => html`<p class="notice notice-warn">${own ? t('pay.overdue_mine', late(o)) : t('pay.overdue_theirs', late(o))}</p>`)}
      <p class="leave-left"><strong>${own ? t('pay.owed_to_you', { amount: money(a.owed) }) : t('pay.owed_to_name', { name: data.staff.name, amount: money(a.owed) })}</strong></p>
      ${a.advance ? html`<p>${own ? t('pay.advance_to_return', { amount: money(a.advance) }) : t('pay.advance_left', { amount: money(a.advance) })}</p>` : ''}
      <p class="muted">${facts(t('pay.account_parts', { payslips: money(a.payslips), food: money(a.food_earned), salary: money(a.salary_paid), food_paid: money(a.food_paid), deductions: money(a.deductions) }))}</p>
      ${own ? html`<div class="form-actions"><button type="button" class="btn" data-act="ask">${t('pay.ask_advance')}</button></div>` : ''}
      ${advancesView(data.advances)}
      ${paymentsView(data.payments)}
      ${foodWeeksView(a.food_weeks, a.food_paid_up_to)}
    </section>
    <section class="panel"><h2 class="section-title">${t(own ? 'pay.my_payslips' : 'pay.payslip_list')}</h2>
      ${data.payslips.length ? html`<ul class="punches">${data.payslips.map((s) => html`<li class="punch">
        <span class="pairs"><strong>${monthName(s.month)}</strong><span>${t('pay.net')}: ${money(s.net)}</span></span>
        <a class="btn btn-small" href="#/payslip?id=${s.id}">${t('pay.view_slip')}</a></li>`)}</ul>` : emptyState(t('pay.no_payslips'))}
    </section>`;
}

// staffId: whose account (none: the signed-in person's own).
function show(el, staffId = '') {
  async function load() {
    try {
      const { data, cachedAt } = await read('payroll.mine', staffId ? { staff_id: staffId } : {});
      render(el, html`${staleNotice(cachedAt)}${accountView(data, !staffId)}`);
    } catch (err) {
      render(el, errorBox(errorText(err), true));
    }
  }
  const offClick = on(el, 'click', {
    ask: () => askAdvance(load),
    receipt: (e, btn) => openStoredFile(btn.dataset.id),
  });
  const offArea = onArea('hr', load);
  const offMoney = onArea('money', load);
  render(el, html`<div aria-busy="true"></div>`);
  load();
  return () => {
    offClick();
    offArea();
    offMoney();
  };
}

export const myPayPage = {
  path: '/me/pay',
  title: 'nav.my_pay',
  perm: 'self.staff',
  show,
  mount: (el) => show(el),
};
