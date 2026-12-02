// Pay staff and vendor bills: what is owed, each amount a button that opens
// the money screen filled in. Staff: this month's salary and food allowance,
// what was paid this month, the salary's status, and what the shop owes them
// overall (or how far they are paid ahead). Vendors: what each is owed.

import { html, render } from '../ui/html.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { money } from '../core/format.js';
import { monthName, periodText } from './payslip.js';
import { owedChip, payLink } from './money-common.js';

function staffView(d) {
  if (!d.rows.length) return emptyState(t('pay.nobody'));
  return html`<p class="help">${periodText(d)}</p><div class="list-body"><table class="table">
    <thead><tr><th scope="col">${t('users.name')}</th><th scope="col">${t('paynow.this_month')}</th><th scope="col">${t('paynow.paid_month')}</th><th scope="col">${t('paynow.overall')}</th><th scope="col"></th></tr></thead>
    <tbody>${d.rows.map((r) => html`<tr>
      <td data-label="${t('users.name')}"><span><strong>${r.staff.name}</strong> ${owedChip(r.state)}</span></td>
      <td data-label="${t('paynow.this_month')}" class="num"><span>${t('paynow.salary_food', { salary: money(r.salary), food: money(r.food) })}</span></td>
      <td data-label="${t('paynow.paid_month')}" class="num"><span>${money(r.paid)}</span></td>
      <td data-label="${t('paynow.overall')}" class="num"><span>${r.owed < 0 ? t('paynow.ahead', { amount: money(-r.owed) }) : t('paynow.owed', { amount: money(r.owed) })}</span></td>
      <td><span class="check-actions">
        ${r.to_pay ? html`<a class="btn btn-small btn-primary" href="${payLink({ kind: 'salary_paid', party_id: r.staff.id, amount: r.to_pay, period: d.month })}">${t('pay.pay_amount', { amount: money(r.to_pay) })}</a>` : ''}
        ${r.food_owed ? html`<a class="btn btn-small" href="${payLink({ kind: 'food_paid', party_id: r.staff.id, amount: r.food_owed })}">${t('paynow.pay_food', { amount: money(r.food_owed) })}</a>` : ''}
      </span></td></tr>`)}</tbody></table></div>`;
}

function vendorsView(d) {
  if (!d.items.length) return emptyState(t('paynow.no_bills'));
  return html`<ul class="waiting-list">${d.items.map((v) => html`<li class="check-item"><strong>${v.name}</strong>
    <a class="btn btn-small btn-primary" href="${payLink({ kind: 'vendor_payment', party_id: v.id, amount: v.owed })}">${t('pay.pay_amount', { amount: money(v.owed) })}</a></li>`)}</ul>`;
}

export const payPage = {
  path: '/pay',
  title: 'nav.pay',
  perm: 'acc.staffpay|acc.vendor.pay',
  mount(el) {
    const load = async () => {
      try {
        const [staff, vendors] = await Promise.all([
          can('acc.staffpay') ? read('pay.staff').then((r) => r.data) : null,
          can('acc.vendor.pay') ? read('pay.vendors').then((r) => r.data) : null,
        ]);
        render(el, html`
          ${staff ? html`<section class="panel"><h2 class="section-title">${t('paynow.staff', { month: monthName(staff.month) })}</h2>${staffView(staff)}</section>` : ''}
          ${vendors ? html`<section class="panel"><h2 class="section-title">${t('paynow.vendors')}</h2>${vendorsView(vendors)}</section>` : ''}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    };
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return onArea('money', load);
  },
};
