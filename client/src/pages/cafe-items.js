// Café items: stock (counted at every daily closing) and supplies (checked
// when ordering), with their ordering rules; and the checklist of common
// items to add in one go.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { dateShort } from '../core/format.js';
import { forecastLine, itemName } from './cafe-common.js';
import { headed } from '../ui/tip.js';

const KIND = { stock: 'cafe.kind.stock', supply: 'cafe.kind.supply' };

// start: values for a new item (a name bought on bills).
function editItem(item, vendors, onSaved, start = {}) {
  // Empty for a 0, so an unset level or price shows blank.
  const values = item ? Object.fromEntries(Object.entries(item).map(([k, v]) => [k, typeof v === 'number' ? (v ? String(v) : '') : v])) : { kind: 'stock', status: 'active', order_multiple: '1', cover_days: '7', lead_days: '1', daily: true, ...start };
  const dialog = formDialog(item ? itemName(item) : t('cafe.new_item'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'name_bn', label: t('cafe.name_bn') },
      { name: 'kind', label: t('cafe.kind'), type: 'select', required: true, options: Object.keys(KIND).map((k) => ({ value: k, label: t(KIND[k]) })), help: t('cafe.kind_help') },
      { name: 'unit', label: t('cafe.unit'), required: true, help: t('cafe.unit_help') },
      { name: 'vendor_id', label: t('money.field.vendor'), type: 'select', placeholder: t('money.choose'), options: vendors.map((v) => ({ value: v.id, label: v.name })) },
      { name: 'shelf_life_days', label: t('cafe.shelf_life'), inputmode: 'numeric', help: t('cafe.shelf_life_help') },
      { name: 'cover_days', label: t('cafe.cover_days'), inputmode: 'numeric', help: t('cafe.cover_days_help') },
      { name: 'lead_days', label: t('cafe.lead_days'), inputmode: 'numeric' },
      { name: 'min_order', label: t('cafe.min_order'), inputmode: 'numeric' },
      { name: 'order_multiple', label: t('cafe.order_multiple'), inputmode: 'numeric', help: t('cafe.order_multiple_help') },
      { name: 'aliases', label: t('books.aliases'), help: t('cafe.aliases_help') },
      { name: 'pieces_per', label: t('cafe.pieces_per'), inputmode: 'numeric', help: t('cafe.pieces_per_help') },
      { name: 'buy_unit', label: t('cafe.buy_unit'), help: t('cafe.buy_unit_help') },
      { name: 'category', label: t('money.field.category'), help: t('cafe.category_help') },
      { name: 'par_level', label: t('cafe.par_level'), inputmode: 'decimal', help: t('cafe.par_level_help') },
      { name: 'daily', label: t('cafe.daily'), type: 'checkbox', help: t('cafe.daily_help') },
      { name: 'sell_price', label: t('cafe.sell_price'), inputmode: 'decimal' },
      { name: 'loyverse_name', label: t('cafe.loyverse_name') },
      { name: 'sort', label: t('cafe.sort'), inputmode: 'numeric', help: t('cafe.sort_help') },
      { name: 'notes', label: t('books.notes'), type: 'textarea' },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }] },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['cafe.item.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const out = { ...v, id: item ? item.id : null, version: item ? item.version : null };
      for (const k of ['shelf_life_days', 'cover_days', 'lead_days', 'min_order', 'order_multiple', 'vendor_id', 'par_level', 'sell_price', 'sort', 'category', 'loyverse_name', 'notes', 'pieces_per', 'buy_unit']) if (out[k] === '') out[k] = null;
      return out;
    },
    onSubmit: (v) => write('cafe.item.save', v),
    onSaved: (reply) => {
      dialog.close();
      toast(t('setup.saved'));
      onSaved(reply.record_id);
    },
  });
}

function checklist(starter, items, onSaved) {
  const have = new Set(items.map((i) => i.name.toLowerCase()));
  const group = (kind) => html`<fieldset class="starter"><legend>${t(KIND[kind])}</legend>
    ${starter.filter((s) => s.kind === kind).map((s) => html`<label class="field-check"><input type="checkbox" name="${s.key}" ${have.has(s.name.toLowerCase()) ? 'disabled checked' : ''}>
      ${s.name} · ${s.name_bn} <span class="muted">(${s.unit})</span></label>`)}</fieldset>`;
  const dialog = formDialog(t('cafe.checklist'), html`<form class="form starter-form"><p class="help">${t('cafe.checklist_help')}</p>
    ${group('stock')}${group('supply')}
    <div class="form-actions"><button type="submit" class="btn btn-primary">${t('cafe.add_checked')}</button></div></form>`);
  const form = dialog.querySelector('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const keys = [...form.querySelectorAll('input:checked:not(:disabled)')].map((i) => ({ key: i.name }));
    tapWrite(form.querySelector('[type="submit"]'), () => write('cafe.starter.add', { keys }), (reply) => {
      dialog.close();
      toast(t('cafe.added', { count: reply.data.added }));
      onSaved();
    });
  });
}

export const cafeItemsPage = {
  path: '/cafe/items',
  title: 'nav.cafe_items',
  perm: 'cafe.view',
  mount(el) {
    let data = null;
    let vendors = [];
    let unlisted = [];
    async function load() {
      try {
        [data, vendors, unlisted] = await Promise.all([
          read('cafe.items').then((r) => r.data),
          read('money.boot').then((r) => r.data.suppliers.filter((s) => s.kind === 'vendor')).catch(() => []),
          can('cafe.setup') ? read('cafe.unlisted').then((r) => r.data.items) : [],
        ]);
        draw();
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    function section(kind) {
      const rows = data.items.filter((i) => i.kind === kind);
      const vendorName = (id) => (vendors.find((v) => v.id === id) || {}).name || '';
      return html`<section class="panel"><h2 class="section-title">${t(KIND[kind])}</h2>
        ${rows.length ? html`<div class="list-body"><table class="table">
          <thead><tr><th scope="col" width="46%">${t('users.name')}</th><th scope="col" width="15%">${t('cafe.unit')}</th><th scope="col" width="15%">${t('money.field.vendor')}</th><th scope="col" width="14%">${t('cafe.shelf_life')}</th><th scope="col">${t('users.status')}</th></tr></thead>
          <tbody>${rows.map((i) => html`<tr data-act="${can('cafe.setup') ? 'edit' : ''}" data-id="${i.id}" tabindex="0">
            <td data-label="${t('users.name')}"><span><strong>${itemName(i)}</strong>${i.name_bn && itemName(i) !== i.name_bn ? html` <span class="muted">${i.name_bn}</span>` : ''}
              ${i.forecast ? html`<small class="muted">${forecastLine(i.forecast, i.unit)}</small>` : ''}</span></td>
            <td data-label="${t('cafe.unit')}"><span>${i.pieces_per > 1 ? t('cafe.bought_as', { buy_unit: i.buy_unit, count: i.pieces_per, unit: i.unit }) : i.unit}${i.category ? html`<br><span class="muted">${i.category}</span>` : ''}${i.kind === 'stock' && !i.daily ? html` ${chip(t('cafe.not_daily'), 'muted')}` : ''}</span></td>
            <td data-label="${t('money.field.vendor')}"><span>${vendorName(i.vendor_id)}</span></td>
            <td data-label="${t('cafe.shelf_life')}" class="nowrap"><span>${i.shelf_life_days ? t('cafe.days', { count: i.shelf_life_days }) : ''}</span></td>
            <td data-label="${t('users.status')}" class="nowrap${i.status === 'active' ? ' is-none' : ''}"><span>${i.status === 'active' ? chip(t('users.active'), 'ok') : chip(t('users.inactive'), 'muted')}</span></td>
          </tr>`)}</tbody></table></div>` : emptyState(t('common.empty'))}</section>`;
    }
    function draw() {
      render(el, html`${can('cafe.setup') ? html`<div class="list-bar">
          <button type="button" class="btn" data-act="checklist">${t('cafe.checklist')}</button>
          <button type="button" class="btn btn-primary" data-act="add">${adds(t('cafe.new_item'))}</button></div>` : ''}
        ${unlistedView()}${section('stock')}${section('supply')}`);
    }
    // Names typed on bills that are no item: make one, or link to one.
    function unlistedView() {
      if (!unlisted.length) return '';
      return html`<section class="panel">${headed(t('cafe.unlisted'), t('cafe.unlisted_help'))}
        <ul class="waiting-list">${unlisted.map((u, i) => html`<li class="unlisted-row"><span><strong>${u.name}</strong>
          <span class="muted">${facts(t('cafe.unlisted_line', { bills: u.bills, qty: u.qty, unit: u.unit, date: dateShort(u.last) }))}</span></span>
          <span class="form-actions"><button type="button" class="btn btn-small" data-act="make" data-i="${i}">${t('cafe.make_item')}</button>
          <select data-role="link" data-i="${i}" aria-label="${t('cafe.link_to')}"><option value="">${t('cafe.link_to')}</option>
            ${data.items.filter((x) => x.status === 'active').map((x) => html`<option value="${x.id}">${itemName(x)}</option>`)}</select></span></li>`)}</ul></section>`;
    }
    const link = async (name, itemId) => {
      try {
        const reply = await write('cafe.unlisted.link', { name, item_id: itemId });
        if (reply.status === 'saved') toast(t('cafe.linked', { count: reply.data.linked }));
      } catch (err) {
        toast(errorText(err), 'error');
      }
      load();
    };
    const onChange = (e) => {
      if (e.target.dataset.role === 'link' && e.target.value) link(unlisted[Number(e.target.dataset.i)].name, e.target.value);
    };
    el.addEventListener('change', onChange);
    const off = on(el, 'click', {
      add: () => editItem(null, vendors, load),
      make: (e, btn) => {
        const u = unlisted[Number(btn.dataset.i)];
        editItem(null, vendors, (id) => link(u.name, id), { name: u.name, unit: u.unit });
      },
      checklist: () => checklist(data.starter, data.items, load),
      edit: (e, tr) => editItem(data.items.find((i) => i.id === tr.dataset.id), vendors, load),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      el.removeEventListener('change', onChange);
    };
  },
};
