// Café › Expiry & waste: what is left in batches that expire in the next
// days, and a month's waste by item (wasted and expired), each with what
// it cost at the item's latest price, the most costly first.

import { html, render } from '../ui/html.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { dateShort, money, monthLabel, today } from '../core/format.js';
import { itemName, qtyUnit } from './cafe-common.js';

const whenText = (x) => (x.in_days < 0 ? t('cafe.expired_on', { date: dateShort(x.expiry_date) }) : x.in_days === 0 ? t('cafe.expires_today') : t('cafe.expires_in', { days: x.in_days }));

function expiringView(list) {
  return html`<section class="panel"><h2 class="section-title">${t('cafe.expiring', { days: list.warn_days })}</h2>
    ${list.items.length ? html`<div class="list-body"><table class="table">
      <thead><tr><th scope="col">${t('cafe.item')}</th><th scope="col">${t('cafe.left')}</th><th scope="col">${t('cafe.expiry')}</th></tr></thead>
      <tbody>${list.items.map((x) => html`<tr><td data-label="${t('cafe.item')}"><span><strong>${itemName(x)}</strong></span></td>
        <td data-label="${t('cafe.left')}" class="num"><span>${qtyUnit(x.left, x.unit)}</span></td>
        <td data-label="${t('cafe.expiry')}"><span>${whenText(x)}</span></td></tr>`)}</tbody></table></div>` : emptyState(t('cafe.none_expiring'))}</section>`;
}

function wasteView(data) {
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('cafe.waste_of', { month: monthLabel(data.month) })}</h2>
      <label class="field-inline"><span class="sr-only">${t('hr.month')}</span><input type="month" data-role="month" value="${data.month}" max="${today().slice(0, 7)}"></label></div>
    ${data.items.length ? html`<div class="list-body"><table class="table">
      <thead><tr><th scope="col">${t('cafe.item')}</th><th scope="col">${t('cafe.wasted')}</th><th scope="col">${t('cafe.expired')}</th><th scope="col">${t('cafe.waste_cost')}</th><th scope="col">${t('cafe.waste_reason')}</th></tr></thead>
      <tbody>${data.items.map((x) => html`<tr><td data-label="${t('cafe.item')}"><span><strong>${itemName(x)}</strong></span></td>
        <td data-label="${t('cafe.wasted')}" class="num"><span>${x.wasted ? qtyUnit(x.wasted, x.unit) : '—'}</span></td>
        <td data-label="${t('cafe.expired')}" class="num"><span>${x.expired ? qtyUnit(x.expired, x.unit) : '—'}</span></td>
        <td data-label="${t('cafe.waste_cost')}" class="num"><span>${money(x.cost)}</span></td>
        <td data-label="${t('cafe.waste_reason')}"><span>${x.reasons || '—'}</span></td></tr>`)}</tbody></table></div>
      <p><strong>${t('cafe.waste_total', { total: money(data.total) })}</strong></p>` : emptyState(t('cafe.no_waste'))}</section>`;
}

export const cafeWastePage = {
  path: '/cafe/waste',
  title: 'nav.cafe_waste',
  perm: 'cafe.view',
  mount(el, { query }) {
    async function load(month) {
      el.setAttribute('aria-busy', 'true');
      try {
        const { data } = await read('cafe.waste', month ? { month } : {});
        render(el, html`${expiringView(data.expiring)}${wasteView(data)}`);
        el.querySelector('[data-role="month"]').addEventListener('change', (e) => {
          if (e.target.value) location.hash = `#/cafe/waste?month=${e.target.value}`;
        });
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      } finally {
        el.removeAttribute('aria-busy');
      }
    }
    render(el, html`<div aria-busy="true"></div>`);
    load(query.month);
  },
};
