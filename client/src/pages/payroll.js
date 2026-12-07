// Payroll: an accounting month's payslips for everyone employed in it (a
// draft until a shareholder issues it, choosing the unpaid days to cut),
// what has been paid for the month, what is left and whether it is
// overdue; each person's salary history (in parts, from dates); and each
// pay account, with buttons that open the money screen ready to pay
// (the advance instalment due suggested as a deduction).

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { dateShort, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { monthName, periodText, slipLines } from './payslip.js';
import { owedChip, payHere } from './money-common.js';
import { decideRequest } from './decide-common.js';


function slipDialog(row, month, onDone) {
  const s = row.slip;
  const issuing = !row.issued && can('payroll.manage');
  const actions = html`<div class="form-actions">
    ${row.issued ? html`<a class="btn" href="#/payslip?id=${s.id}">${t('pay.view_slip')}</a>` : ''}
    ${row.issued && can('acc.staffpay') && row.to_pay ? html`<button type="button" class="btn btn-primary" data-role="pay">${t('pay.pay_amount', { amount: money(row.to_pay) })}</button>` : ''}
    ${row.issued && can('payroll.manage') ? html`<button type="button" class="btn" data-role="cancel">${t('pay.cancel_slip')}</button>` : ''}
  </div>`;
  const body = html`${slipLines(s)}
    ${row.paid ? html`<p class="muted">${t('pay.paid_for_month', { amount: money(row.paid) })}</p>` : ''}
    ${issuing ? formView({
      submit: t('pay.issue'),
      values: { unpaid_absent_days: '0', unpaid_leave_days: String(s.leave_days), overtime_hours: String(s.overtime_hours) },
      fields: [
        ...(s.leave_days ? [{ name: 'unpaid_leave_days', label: t('pay.unpaid_leave'), inputmode: 'decimal', required: true, help: t('pay.unpaid_leave_help', { count: s.leave_days }) }] : []),
        { name: 'unpaid_absent_days', label: t('pay.unpaid_absent'), inputmode: 'numeric', required: true, help: t('pay.unpaid_absent_help', { count: s.absent_days }) },
        ...(s.overtime_rate ? [{ name: 'overtime_hours', label: t('pay.overtime_hours'), inputmode: 'decimal', required: true, help: t('pay.overtime_hours_help', { hours: s.overtime_hours, rate: money(s.overtime_rate) }) }] : []),
        { name: 'note', label: t('pay.note'), type: 'textarea' },
      ],
    }) : actions}`;
  const dialog = formDialog(t('pay.slip_title', { name: row.staff.name, month: monthName(month) }), body);
  if (issuing) {
    bindForm(dialog.querySelector('form.form'), {
      schema: ACTIONS['payroll.issue'].schema,
      busyLabel: t('common.saving'),
      mapValues: (v) => ({ ...v, unpaid_leave_days: v.unpaid_leave_days ?? 0, overtime_hours: v.overtime_hours ?? 0, staff_id: row.staff.id, month }),
      onSubmit: (v) => write('payroll.issue', v),
      onSaved: () => {
        dialog.close();
        toast(t('pay.issued'));
        onDone();
      },
    });
  }
  const pay = dialog.querySelector('[data-role="pay"]');
  if (pay) {
    pay.addEventListener('click', () => {
      dialog.close();
      payHere({ name: row.staff.name, pay: { kind: 'salary_paid', party_id: row.staff.id, period: month }, amount: row.to_pay, owed: row.to_pay }, onDone);
    });
  }
  const cancel = dialog.querySelector('[data-role="cancel"]');
  if (cancel) {
    cancel.addEventListener('click', () => {
      dialog.close();
      cancelSlip(s.id, onDone);
    });
  }
}

function cancelSlip(id, onDone) {
  const dialog = formDialog(t('pay.cancel_slip'), formView({
    submit: t('pay.cancel_slip'),
    fields: [{ name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true, help: t('pay.cancel_help') }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['payroll.cancel'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id }),
    onSubmit: (v) => write('payroll.cancel', v),
    onSaved: () => {
      dialog.close();
      toast(t('pay.cancelled'));
      onDone();
    },
  });
}

function openingDialog(row, onDone) {
  const a = row.account;
  const dialog = formDialog(t('pay.opening_title', { name: row.staff.name }), formView({
    submit: t('common.save'),
    values: { owed: String(a.opening_owed), advance: String(a.opening_advance) },
    fields: [
      { name: 'owed', label: t('pay.opening_owed'), inputmode: 'decimal', help: t('pay.opening_help') },
      { name: 'advance', label: t('pay.opening_advance'), inputmode: 'decimal' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['payroll.opening.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ staff_id: row.staff.id, owed: v.owed || 0, advance: v.advance || 0 }),
    onSubmit: (v) => write('payroll.opening.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

// A person's salary history, newest first, and a form for a change in parts.
const SALARY_PARTS = 5;
function salaryDialog(row, onDone) {
  const dialog = formDialog(t('pay.salary_title', { name: row.staff.name }), html`<div aria-busy="true"></div>`);
  const body = dialog.querySelector('[aria-busy]');
  read('salary.history', { staff_id: row.staff.id }).then(({ data }) => {
    const latest = data.changes[0];
    // The new salary starts as a copy of the latest one.
    const values = { from: today(), food_rate: latest && latest.food_rate !== null ? String(latest.food_rate) : '' };
    (latest ? latest.parts : []).forEach((p, i) => {
      values[`part_name_${i}`] = p.name;
      values[`part_amount_${i}`] = String(p.amount);
    });
    const parts = [];
    for (let i = 0; i < SALARY_PARTS; i++) {
      parts.push({ name: `part_name_${i}`, label: t('pay.part_name', { n: i + 1 }), placeholder: i ? '' : t('pay.part_name_example') },
        { name: `part_amount_${i}`, label: t('pay.part_amount'), inputmode: 'decimal' });
    }
    render(body, html`${data.changes.length ? html`<dl class="slip">${data.changes.map((c) => html`<dt>${t('pay.salary_from', { date: dateShort(`${c.from}T06:00:00Z`) })}
        ${c.parts.filter((p) => p.name).length ? html`<span class="muted pairs">${c.parts.map((p) => html`<span>${p.name || t('pay.line.salary')} ${money(p.amount)}</span>`)}</span>` : ''}
        ${c.food_rate !== null ? html`<span class="muted">${t('pay.own_food_rate', { amount: money(c.food_rate) })}</span>` : ''}</dt><dd>${money(c.total)}</dd>`)}</dl>`
      : emptyState(t('pay.no_salary_yet'))}
      ${data.waiting.length ? html`<h3 class="subhead">${t('pay.salary_waiting')}</h3><ul class="waiting-list">${data.waiting.map((c) => html`<li class="check-item">
        <span class="pairs"><span>${t('pay.salary_from', { date: dateShort(`${c.from}T06:00:00Z`) })}</span><strong>${money(c.total)}</strong>${c.note ? html`<span>${c.note}</span>` : ''}</span>
        ${can('acc.approve') ? html`<span class="check-actions"><button type="button" class="btn btn-small btn-primary" data-act="decide" data-id="${c.id}" data-decision="accept">${t('hr.accept')}</button>
          <button type="button" class="btn btn-small" data-act="decide" data-id="${c.id}" data-decision="reject">${t('hr.reject')}</button></span>` : ''}</li>`)}</ul>` : ''}
      ${can('salary.edit') ? html`<h3 class="subhead">${t('pay.salary_change')}</h3>${formView({
        submit: t('common.save'),
        values,
        fields: [
          { name: 'from', label: t('pay.salary_change_from'), type: 'date', required: true, help: t('pay.salary_change_help') }, ...parts,
          { name: 'food_rate', label: t('pay.food_rate'), inputmode: 'decimal', help: t('pay.food_rate_help') },
          { name: 'note', label: t('pay.note'), type: 'textarea' },
        ],
      })}` : ''}`);
    body.removeAttribute('aria-busy');
    const form = body.querySelector('form.form');
    if (!form) return;
    bindForm(form, {
      schema: ACTIONS['salary.change'].schema,
      busyLabel: t('common.saving'),
      mapValues: (v) => {
        const list = [];
        for (let i = 0; i < SALARY_PARTS; i++) if (v[`part_amount_${i}`]) list.push({ name: v[`part_name_${i}`] || '', amount: v[`part_amount_${i}`] });
        return { staff_id: row.staff.id, from: v.from, parts: list, food_rate: v.food_rate === '' ? null : v.food_rate, note: v.note };
      },
      onSubmit: (v) => write('salary.change', v),
      onSaved: (reply) => {
        dialog.close();
        toast(t(reply.data && reply.data.status === 'waiting' ? 'pay.salary_sent' : 'setup.saved'));
        onDone();
      },
    });
  }).catch((err) => render(body, errorBox(errorText(err), true)));
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act="decide"]');
    if (btn) decideRequest('salary.decide', btn, () => {
      dialog.close();
      onDone();
    });
  });
}

// A person's name: a link to the Pay tab of their page for those who may
// open it. (Its own data-act: the row's payslip doesn't open with it.)
const personName = (staff) => (can('staff.view') ? html`<a href="#/staff/one?id=${staff.id}&tab=pay" data-act="person"><strong>${staff.name}</strong></a>` : html`<strong>${staff.name}</strong>`);

function monthTable(data) {
  if (!data.rows.length) return emptyState(t('pay.nobody'));
  return html`<div class="list-body"><table class="table">
    <thead><tr><th scope="col">${t('users.name')}</th><th scope="col">${t('hr.salary')}</th><th scope="col">${t('pay.days')}</th><th scope="col">${t('pay.unpaid_days')}</th><th scope="col">${t('pay.net')}</th><th scope="col">${t('pay.paid')}</th><th scope="col">${t('pay.to_pay')}</th></tr></thead>
    <tbody>${data.rows.map((r) => html`<tr data-act="slip" data-id="${r.staff.id}" tabindex="0">
      <td data-label="${t('users.name')}"><span>${personName(r.staff)} ${r.issued ? chip(t('pay.issued_chip'), 'ok') : chip(t('pay.draft'), 'muted')}
        ${owedChip(r.state)} ${r.overdue && !r.issued ? chip(t('pay.overdue_not_issued'), 'danger') : ''}</span></td>
      <td data-label="${t('hr.salary')}" class="num"><span>${money(r.slip.salary)}</span></td>
      <td data-label="${t('pay.days')}" class="num"><span>${t('pay.days_of', { days: r.slip.employed_days, of: r.slip.month_days })}</span></td>
      <td data-label="${t('pay.unpaid_days')}" class="num"><span>${t('pay.unpaid_summary', { leave: r.slip.unpaid_leave_days, absent: r.slip.absent_days })}</span></td>
      <td data-label="${t('pay.net')}" class="num"><span><strong>${money(r.slip.net)}</strong></span></td>
      <td data-label="${t('pay.paid')}" class="num"><span>${money(r.paid)}</span></td>
      <td data-label="${t('pay.to_pay')}" class="num"><span>${r.issued || r.overdue ? money(r.to_pay) : '—'}</span></td>
    </tr>`)}</tbody></table></div>`;
}

function accountsTable(data) {
  return html`<div class="list-body"><table class="table">
    <thead><tr><th scope="col">${t('users.name')}</th><th scope="col">${t('pay.owed')}</th><th scope="col">${t('pay.advance')}</th><th scope="col">${t('pay.food_earned')}</th><th scope="col"></th></tr></thead>
    <tbody>${data.rows.map((r) => html`<tr>
      <td data-label="${t('users.name')}"><span>${personName(r.staff)}</span></td>
      <td data-label="${t('pay.owed')}" class="num"><span>${money(r.account.owed)}</span></td>
      <td data-label="${t('pay.advance')}" class="num"><span>${money(r.account.advance)}</span></td>
      <td data-label="${t('pay.food_earned')}" class="num"><span>${money(r.account.food_earned - r.account.food_paid)}</span></td>
      <td><span class="check-actions">
        ${can('acc.staffpay') ? html`<button type="button" class="btn btn-small" data-act="pay" data-kind="food_paid" data-id="${r.staff.id}">${t('pay.pay_food')}</button>
          <button type="button" class="btn btn-small" data-act="pay" data-kind="staff_advance" data-id="${r.staff.id}">${t('pay.give_advance')}</button>
          ${r.account.instalment_due ? html`<button type="button" class="btn btn-small" data-act="pay" data-kind="staff_deduction" data-id="${r.staff.id}">${t('pay.deduct_instalment', { amount: money(r.account.instalment_due) })}</button>` : ''}` : ''}
        ${can('salary.view') ? html`<button type="button" class="btn btn-small" data-act="salary" data-id="${r.staff.id}">${t('pay.salary_history')}</button>` : ''}
        ${can('payroll.manage') ? html`<button type="button" class="btn btn-small" data-act="opening" data-id="${r.staff.id}">${t('pay.opening')}</button>` : ''}
      </span></td>
    </tr>`)}</tbody></table></div>`;
}

export const payrollPage = {
  path: '/payroll',
  title: 'nav.payroll',
  perm: 'payroll.view',
  mount(el, { query }) {
    let month = query.month || '';
    let data = null;
    async function load() {
      try {
        data = (await read('payroll.month', month ? { month } : {})).data;
        month = data.month;
        render(el, html`<div class="list-bar"><label class="field-inline">${t('hr.month')} <input type="month" data-role="month" value="${month}" max="${data.current}"></label></div>
          <section class="panel"><h2 class="section-title">${t('pay.payslips', { month: monthName(month) })}</h2>
            <p class="help pairs"><span>${periodText(data)}</span><span>${t('pay.due_by', { date: dateShort(`${data.due_by}T06:00:00Z`) })}</span><span>${t('pay.payslips_help')}</span></p>${monthTable(data)}</section>
          <section class="panel"><h2 class="section-title">${t('pay.accounts')}</h2><p class="help">${t('pay.accounts_help')}</p>${data.rows.length ? accountsTable(data) : emptyState(t('pay.nobody'))}</section>`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const byStaff = (id) => data.rows.find((r) => r.staff.id === id);
    const offClick = on(el, 'click', {
      slip: (e, tr) => slipDialog(byStaff(tr.dataset.id), month, load),
      // Food allowance (what is owed filled in), an advance, or the month's instalment.
      pay: (e, btn) => {
        const r = byStaff(btn.dataset.id);
        const kind = btn.dataset.kind;
        const food = Math.max(0, r.account.food_earned - r.account.food_paid);
        payHere({ name: r.staff.name, pay: { kind, party_id: r.staff.id }, amount: kind === 'food_paid' ? food : kind === 'staff_deduction' ? r.account.instalment_due : 0, owed: kind === 'food_paid' ? food : 0 }, load);
      },
      opening: (e, btn) => openingDialog(byStaff(btn.dataset.id), load),
      salary: (e, btn) => salaryDialog(byStaff(btn.dataset.id), load),
    });
    const onMonth = (e) => {
      if (e.target.dataset.role !== 'month' || !e.target.value) return;
      month = e.target.value;
      load();
    };
    el.addEventListener('change', onMonth);
    const offArea = onArea('hr', load);
    const offMoney = onArea('money', load);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
      offMoney();
      el.removeEventListener('change', onMonth);
    };
  },
};
