// Vendors and publishers: their terms and what the shop owes each. A row
// opens the statement; "Pay" opens the money screen with the kind chosen.
// Adding and editing are for people who set up books (shareholders).

import { keepInAddress } from '../core/router.js';
import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort, money } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { KINDS } from '../../../shared/money/kinds.js';
import { payHere } from './money-common.js';

const AREAS = { books: 'setup.area.books', cafe: 'setup.area.cafe', shared: 'setup.area.shared' };
const PAYS_ON = { sale: 'suppliers.pays_on_sale', delivery: 'suppliers.pays_on_delivery' };
const BILL = { paid: 'suppliers.bill.paid', part: 'suppliers.bill.part', open: 'suppliers.bill.open', overdue: 'suppliers.bill.overdue' };
const LINE_KINDS = { book_receive: 'suppliers.line.receive', book_returned: 'suppliers.line.returned', book_sale: 'suppliers.line.sale', book_customer_return: 'suppliers.line.customer_return' };

const SCHEDULE = { within: 'suppliers.sch.within', every_months: 'suppliers.sch.every_months', every_days: 'suppliers.sch.every_days', fixed: 'suppliers.sch.fixed' };
const MONTHS = ['date.mon.jan', 'date.mon.feb', 'date.mon.mar', 'date.mon.apr', 'date.mon.may', 'date.mon.jun', 'date.mon.jul', 'date.mon.aug', 'date.mon.sep', 'date.mon.oct', 'date.mon.nov', 'date.mon.dec'];
// The terms fields each schedule uses.
const SCHEDULE_FIELDS = { within: ['pay_days'], every_months: ['pay_every'], every_days: ['pay_days'], fixed: ['pay_months', 'pay_day_from', 'pay_day_to'] };

function fields(kind, categories) {
  const base = [
    { name: 'name', label: t('users.name'), required: true },
    { name: 'contact', label: t('suppliers.contact') },
    { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
    { name: 'email', label: t('shop.email'), inputmode: 'email', help: kind === 'publisher' ? t('suppliers.email_help') : '' },
    { name: 'address', label: t('hr.address'), type: 'textarea' },
  ];
  const vendor = kind === 'vendor' ? [
    { name: 'supplies', label: t('suppliers.supplies') },
    { name: 'category_id', label: t('money.field.category'), type: 'select', placeholder: '—', options: categories.map((c) => ({ value: c.id, label: c.name })), help: t('suppliers.category_help') },
    { name: 'area', label: t('setup.area'), type: 'select', required: true, options: ['books', 'cafe', 'shared'].map((v) => ({ value: v, label: t(AREAS[v]) })), help: t('suppliers.area_help') },
    { name: 'discount', label: t('suppliers.discount'), inputmode: 'decimal' },
    { name: 'delivery_service', label: t('suppliers.delivery_service'), type: 'checkbox', help: t('suppliers.delivery_service_help') },
  ] : [];
  const publisher = kind === 'publisher' ? [
    { name: 'commission', label: t('suppliers.commission'), inputmode: 'numeric', help: t('suppliers.commission_help') },
    { name: 'sell_discount', label: t('suppliers.sell_discount'), inputmode: 'numeric', help: t('suppliers.sell_discount_help') },
    { name: 'pays_on', label: t('suppliers.pays_on'), type: 'select', required: true, options: Object.keys(PAYS_ON).map((v) => ({ value: v, label: t(PAYS_ON[v]) })) },
  ] : [];
  const schedules = Object.keys(SCHEDULE).filter((k) => k !== 'within' || kind === 'vendor');
  return [
    ...base, ...vendor, ...publisher,
    { name: 'schedule', label: t('suppliers.schedule'), type: 'select', placeholder: t('suppliers.sch.none'), options: schedules.map((k) => ({ value: k, label: t(SCHEDULE[k]) })), help: t('suppliers.terms_help') },
    { name: 'pay_every', label: t('suppliers.pay_every'), inputmode: 'numeric' },
    { name: 'pay_days', label: t('suppliers.pay_days'), inputmode: 'numeric' },
    { name: 'pay_months', label: t('suppliers.pay_months'), type: 'checks', options: MONTHS.map((m, i) => ({ value: String(i + 1), label: t(m) })) },
    { name: 'pay_day_from', label: t('suppliers.pay_day_from'), inputmode: 'numeric' },
    { name: 'pay_day_to', label: t('suppliers.pay_day_to'), inputmode: 'numeric' },
    { name: 'credit_limit', label: t('suppliers.credit_limit'), inputmode: 'decimal', help: t('suppliers.credit_limit_help') },
    { name: 'terms', label: t('suppliers.terms_note'), type: 'textarea' },
    { name: 'opening_due', label: t('suppliers.opening_due'), inputmode: 'numeric', help: t('suppliers.opening_due_help') },
    { name: 'opening_since', label: t('suppliers.opening_since'), type: 'date' },
    { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }] },
  ];
}

// Shows only the terms fields the chosen schedule uses.
function showTerms(form) {
  const used = SCHEDULE_FIELDS[form.elements.schedule.value] || [];
  for (const name of ['pay_every', 'pay_days', 'pay_months', 'pay_day_from', 'pay_day_to']) {
    const field = form.querySelector(`[id="f-${name}"]`) || form.elements[name];
    const box = field && (field.closest ? field.closest('.field') : null);
    if (box) box.hidden = !used.includes(name);
  }
}

function edit(kind, supplier, categories, onSaved) {
  const text = (n) => (n ? String(n) : '');
  const values = supplier
    ? {
      ...supplier, commission: String(supplier.commission), sell_discount: String(supplier.sell_discount), opening_due: String(supplier.opening_due),
      pay_every: text(supplier.pay_every), pay_days: text(supplier.pay_days), pay_day_from: text(supplier.pay_day_from), pay_day_to: text(supplier.pay_day_to),
      credit_limit: text(supplier.credit_limit), discount: text(supplier.discount), pay_months: supplier.pay_months.map(String),
    }
    : { status: 'active', pays_on: 'sale', area: 'shared', pay_months: [] };
  const dialog = formDialog(supplier ? supplier.name : t(kind === 'vendor' ? 'suppliers.add_vendor' : 'suppliers.add_publisher'), formView({ fields: fields(kind, categories), values, submit: t('common.save') }));
  const form = dialog.querySelector('form.form');
  showTerms(form);
  form.addEventListener('change', (e) => {
    if (e.target.name === 'schedule') showTerms(form);
  });
  bindForm(form, {
    schema: ACTIONS['setup.supplier.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const out = { ...v, kind, id: supplier ? supplier.id : null, version: supplier ? supplier.version : null, pay_months: (v.pay_months || []).map((m) => ({ month: m })) };
      for (const k of ['commission', 'sell_discount', 'opening_due', 'pay_every', 'pay_days', 'pay_day_from', 'pay_day_to', 'credit_limit', 'discount', 'category_id', 'email', 'opening_since', 'schedule']) if (out[k] === '') out[k] = null;
      return out;
    },
    onSubmit: (v) => write('setup.supplier.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onSaved();
    },
  });
}

function lineText(l) {
  if (LINE_KINDS[l.kind]) return t(LINE_KINDS[l.kind], { title: l.book, qty: l.qty });
  return t(KINDS[l.kind].label);
}

function statement(supplier) {
  const dialog = formDialog(supplier.name, html`<div class="statement" aria-busy="true"></div>`);
  const body = dialog.querySelector('.statement');
  read('supplier.statement', { id: supplier.id }).then(({ data }) => {
    render(body, html`
      <p><strong>${t('suppliers.owed_now', { owed: money(data.supplier.owed) })}</strong></p>
      ${data.opening_due ? html`<p class="muted">${t('suppliers.opening_line', { amount: money(data.opening_due) })}</p>` : ''}
      ${data.bills.length ? html`<h3 class="section-title">${t('suppliers.bills')}</h3><ul class="waiting-list">${data.bills.slice().reverse().map((b) => html`<li class="check-item">
        <span class="pairs">${b.ref ? html`<code>${b.ref}</code>` : ''}<span>${dateShort(b.date)}</span><strong>${money(b.amount)}</strong>${b.due_by ? html`<span class="muted">${t('suppliers.due_by', { date: dateShort(b.due_by) })}</span>` : ''}</span>
        ${chip(t(BILL[b.overdue ? 'overdue' : b.status], { amount: money(b.left) }), b.overdue ? 'danger' : b.status === 'paid' ? 'ok' : 'warn')}</li>`)}</ul>` : ''}
      ${data.lines.length ? html`<div class="list-body"><table class="table">
        <thead><tr><th scope="col">${t('money.field.date')}</th><th scope="col">${t('money.what')}</th><th scope="col">${t('money.field.amount')}</th><th scope="col">${t('suppliers.owed')}</th></tr></thead>
        <tbody>${data.lines.map((l) => html`<tr>
          <td data-label="${t('money.field.date')}" class="nowrap"><span>${dateShort(l.date)}</span></td>
          <td data-label="${t('money.what')}"><span>${lineText(l)}${l.ref ? html` <code>${l.ref}</code>` : ''}${l.covers_up_to ? html`<br><span class="muted">${t('suppliers.covers', { date: dateShort(l.covers_up_to) })}</span>` : ''}</span></td>
          <td data-label="${t('money.field.amount')}" class="num nowrap"><span>${money(l.amount)}</span></td>
          <td data-label="${t('suppliers.owed')}" class="num nowrap"><span>${money(l.owed)}</span></td></tr>`)}</tbody>
      </table></div>` : emptyState(t('common.empty'))}`);
  }).catch((err) => render(body, errorBox(errorText(err), true))).finally(() => body.removeAttribute('aria-busy'));
}

export const suppliersPage = {
  path: '/suppliers',
  title: 'nav.suppliers',
  perm: 'acc.view_all',
  mount(el, { query }) {
    let rows = [];
    let categories = [];
    let kind = query.kind === 'vendor' ? 'vendor' : 'publisher';
    let list = null;
    const bar = () => html`<nav class="tabs">${['publisher', 'vendor'].map((k) => html`<button type="button" class="tab-link ${k === kind ? 'is-current' : ''}" data-kind-tab="${k}" aria-pressed="${k === kind}">${t(k === 'vendor' ? 'suppliers.vendors' : 'suppliers.publishers')}</button>`)}</nav>`;
    render(el, html`<p class="intro">${t('suppliers.intro')}</p><div class="tab-slot">${bar()}</div><div class="list-slot"></div>`);
    function mount() {
      if (list) list.destroy();
      list = mountList(el.querySelector('.list-slot'), {
        key: `suppliers-${kind}`,
        action: 'suppliers.list',
        area: 'money',
        fixed: { kind },
        searchLabel: t('suppliers.search'),
        empty: t('common.empty'),
        emptySearch: t('list.no_match'),
        tools: can('setup.books') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${adds(t(kind === 'vendor' ? 'suppliers.add_vendor' : 'suppliers.add_publisher'))}</button>` : '',
        onData: (reply) => {
          rows = reply.items;
          categories = reply.categories;
        },
        columns: [
          { label: t('users.name'), cell: (s) => html`<strong>${s.name}</strong> ${s.status === 'active' ? '' : chip(t('users.inactive'), 'muted')}` },
          { label: t('suppliers.terms'), cell: (s) => (kind === 'publisher' ? facts(t('suppliers.terms_line', { commission: s.commission, discount: s.sell_discount, pays: t(PAYS_ON[s.pays_on]) })) : s.phone) },
          { label: t('suppliers.owed'), cell: (s) => html`<span class="${s.owed < 0 ? 'muted' : ''}">${money(s.owed)}</span>`, kind: 'num nowrap' },
          {
            label: '',
            cell: (s) => html`<span class="check-actions"><button type="button" class="btn btn-small" data-act="pay" data-id="${s.id}">${t('suppliers.pay')}</button>
              ${can('setup.books') ? html`<button type="button" class="btn btn-small" data-act="edit" data-id="${s.id}">${t('books.edit')}</button>` : ''}</span>`,
            kind: 'nowrap',
          },
        ],
        onRow: (s) => statement(rows.find((x) => x.id === s.id)),
        onTool: () => edit(kind, null, categories, () => list.reload()),
      });
    }
    mount();
    const off = on(el, 'click', {
      pay: (e, btn) => {
        const s = rows.find((x) => x.id === btn.dataset.id);
        payHere({ name: s.name, pay: { kind: s.kind === 'vendor' ? 'vendor_payment' : 'publisher_payment', party_id: s.id }, amount: Math.max(0, s.owed), owed: Math.max(0, s.owed) }, () => list.reload());
      },
      edit: (e, btn) => {
        const s = rows.find((x) => x.id === btn.dataset.id);
        edit(s.kind, s, categories, () => list.reload());
      },
    });
    const onTab = (e) => {
      const btn = e.target.closest('[data-kind-tab]');
      if (!btn) return;
      kind = btn.dataset.kindTab;
      keepInAddress('kind', kind);
      render(el.querySelector('.tab-slot'), bar());
      mount();
    };
    el.querySelector('.tab-slot').addEventListener('click', onTab);
    return () => {
      off();
      list.destroy();
    };
  },
};
