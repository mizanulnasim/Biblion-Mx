// Customers & cards (managers and shareholders): a button each for
// members, loyalty and the others, with counts, and "Sort by" (ui/types.js);
// search by any detail; members by card state; adding a customer or a member. And one customer's page: details,
// the membership card (add, renew, cancel), free drinks (record, cancel),
// the card history, and what they ordered and booked.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite, whileBusy } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { CUSTOMER_TYPES, LIST_SORTS } from '../../../shared/lists/order.js';
import { openStoredFile } from '../ui/open-file.js';

const STATES = { active: ['cust.state.active', 'ok'], ending: ['cust.state.ending', 'warn'], expired: ['cust.state.expired', 'muted'] };
// Each type's name, colour family and icon: a member as customers are,
// with a card; loyalty (free drinks) as the café is.
const TYPES = { members: ['cust.tab.members', 'events', 'badge'], loyalty: ['cust.tab.loyalty', 'stock', 'cup'], others: ['cust.tab.others', 'other', 'users'] };
const cardText = (m) => html`<span class="pairs"><span>${t('cust.card_no', { number: m.number })}</span><span>${t('cust.until', { date: dateShort(m.expires_on) })} ${chip(t(STATES[m.state][0]), STATES[m.state][1])}</span></span>`;

// A membership card's own fields: its paper number, the day given and the
// purchase it is given for (members.min_purchase at least).
const cardFields = (min) => [
  { name: 'number', label: t('cust.number'), inputmode: 'numeric', required: true, help: t('cust.number_help') },
  { name: 'issued_on', label: t('cust.issued_on'), type: 'date', required: true },
  { name: 'purchase', label: t('cust.purchase'), inputmode: 'decimal', required: true, help: t('cust.purchase_help', { min: money(min) }) },
];

// Gives the card. Under the minimum purchase a shareholder is asked and may
// give it anyway; anyone else is told at the field.
async function giveCard(payload, min) {
  const reply = await write('members.add', payload);
  const under = reply.status === 'rejected' && reply.error.fields && reply.error.fields.purchase;
  if (!under || under.code !== 'val.below_min_purchase') return reply;
  const ok = await confirmDialog({ title: t('cust.below_min_title'), body: t('cust.below_min_body', { amount: money(payload.purchase), min: money(min) }), ok: t('cust.give_anyway') });
  return ok ? write('members.add', { ...payload, below_min: true }) : { status: 'cancelled' };
}

// A customer's details; with `member`, a new customer's membership card too.
function editCustomer(customer, onSaved, member = false) {
  const start = member ? read('members.next').then((r) => r.data) : Promise.resolve(null);
  start.then((next) => {
    const dialog = formDialog(customer ? customer.name : t(member ? 'cust.add_member' : 'cust.add'), formView({
      submit: t('common.save'),
      values: customer ? { ...customer } : { number: next ? String(next.number) : '', issued_on: today() },
      fields: [
        { name: 'name', label: t('users.name'), required: true },
        { name: 'mobile', label: t('cust.mobile'), inputmode: 'tel', required: true },
        { name: 'email', label: t('cust.email'), inputmode: 'email' },
        { name: 'different_person', label: t('cust.different_person'), type: 'checkbox', help: t('cust.different_person_help') },
        ...(member ? cardFields(next.min_purchase) : []),
        { name: 'note', label: t('money.field.note'), type: 'textarea' },
      ],
    }));
    let saving = null;
    bindForm(dialog.querySelector('form.form'), {
      schema: ACTIONS['customers.save'].schema,
      busyLabel: t('common.saving'),
      mapValues: (v) => ({ ...v, id: customer ? customer.id : null, version: customer ? customer.version : null, mobile: v.mobile || null, email: v.email || null, note: v.note || null, different_person: v.different_person || null }),
      onSubmit: async ({ number, issued_on: issuedOn, purchase, ...v }) => {
        // Saved once: a card refused (under the minimum) is tried again on the same customer.
        const reply = (member && saving) || await write('customers.save', v);
        if (!member || reply.status !== 'saved') return reply;
        saving = reply;
        return giveCard({ customer_id: reply.record_id, number, issued_on: issuedOn, purchase }, next.min_purchase);
      },
      onSaved: () => {
        dialog.close();
        toast(t('setup.saved'));
        onSaved();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

export const customersPage = {
  path: '/customers',
  title: 'nav.customers',
  perm: 'customers.view',
  mount(el) {
    // The whole list as a file, under it; the bar above keeps to finding and adding.
    render(el, html`<div class="list-slot"></div>
      <div class="form-actions"><button type="button" class="btn btn-small" data-act="file" data-as="pdf">${t('cust.pdf')}</button>
        <button type="button" class="btn btn-small" data-act="file" data-as="xlsx">${t('rep.download')}</button></div>`);
    const list = mountList(el.querySelector('.list-slot'), {
      key: 'customers',
      action: 'customers.list',
      area: 'core',
      types: CUSTOMER_TYPES.map((id) => ({ id, label: t(TYPES[id][0]), family: TYPES[id][1], icon: TYPES[id][2] })),
      typeOf: (x) => (x.member ? 'members' : x.loyalty.free ? 'loyalty' : 'others'),
      sorts: LIST_SORTS.customers,
      searchLabel: t('cust.search'),
      empty: t('cust.empty'),
      emptySearch: t('list.no_match'),
      filters: [{ name: 'state', label: t('cust.all_states'), options: Object.keys(STATES).map((k) => ({ value: k, label: t(STATES[k][0]) })) }],
      // The two "New" buttons side by side, equal (owner's choice, 9 Dec 2026).
      tools: html`${can('customers.manage') ? html`<div class="form-actions" style="margin:0 0 0 auto"><button type="button" class="btn" data-act="tool" data-tool="add">${adds(t('cust.add'))}</button>
        <button type="button" class="btn" data-act="tool" data-tool="member">${adds(t('cust.add_member'))}</button></div>` : ''}`,
      columns: [
        { label: t('users.name'), cell: (c) => html`<strong>${c.name}</strong>${c.mobile ? html`<br><span class="muted">${c.mobile}</span>` : ''}` },
        { label: t('cust.member'), cell: (c) => (c.member ? cardText(c.member) : '') },
        { label: t('cust.loyalty'), cell: (c) => (c.loyalty.free ? t('cust.free_line', { count: c.loyalty.free, date: dateShort(c.loyalty.last) }) : ''), kind: 'nowrap' },
      ],
      onRow: (c) => {
        location.hash = `#/customer?id=${c.id}`;
      },
      onTool: (name) => editCustomer(null, () => list.reload(), name === 'member'),
    });
    const off = on(el, 'click', {
      // Made and kept on the server (sensitive), then opened.
      file: (e, btn) => openStoredFile(write('customers.export', {}).then((reply) => reply.data[btn.dataset.as])),
    });
    return () => {
      off();
      list.destroy();
    };
  },
};

// Asks for a reason, then sends it.
function withReason(title, action, id, onDone) {
  const dialog = formDialog(title, formView({ submit: title, fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true }] }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS[action].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ id, reason: v.reason }),
    onSubmit: (v) => write(action, v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

const HISTORY = {
  issued: (h) => t('cust.h.issued', { number: h.number }),
  renewed: (h) => t('cust.h.renewed', { number: h.number, date: dateShort(h.to) }),
  card_cancelled: (h) => t('cust.h.card_cancelled', { number: h.number, reason: h.reason }),
  free_drink: () => t('cust.h.free_drink'),
  free_cancelled: (h) => t('cust.h.free_cancelled', { reason: h.reason, name: h.by }),
};

function customerView(c) {
  const manage = can('customers.manage');
  const m = c.member;
  return html`
    <section class="panel"><div class="panel-head"><h2 class="section-title">${c.name}</h2>
      ${manage ? html`<button type="button" class="btn btn-small" data-act="edit">${t('common.edit')}</button>` : ''}</div>
      <dl class="details">
        ${c.mobile ? html`<dt>${t('cust.mobile')}</dt><dd><a href="tel:${c.mobile}">${c.mobile}</a></dd>` : ''}
        ${c.email ? html`<dt>${t('cust.email')}</dt><dd>${c.email}</dd>` : ''}
        ${c.note ? html`<dt>${t('money.field.note')}</dt><dd>${c.note}</dd>` : ''}
      </dl></section>
    <section class="panel"><h2 class="section-title">${t('cust.member')}</h2>
      ${m ? html`<p>${cardText(m)}</p>` : emptyState(t('cust.no_card'))}
      ${c.offers ? html`<p class="muted">${t('cust.offers', { books: c.offers.books, food: c.offers.food, drinks: c.offers.drinks })}</p>` : ''}
      ${manage ? html`<div class="form-actions">${m ? html`<button type="button" class="btn" data-act="renew">${t('cust.renew')}</button>
        <button type="button" class="btn btn-danger-quiet" data-act="cancel-card">${t('cust.cancel_card')}</button>`
    : html`<button type="button" class="btn" data-act="add-card">${t('cust.add_card')}</button>`}</div>` : ''}</section>
    <section class="panel"><h2 class="section-title">${t('cust.loyalty')}</h2>
      <p class="pairs"><span>${t('cust.loyalty_line', { count: c.loyalty.free, bought: c.loyalty.bought })}</span>${c.loyalty.last ? html`<span>${t('cust.last', { date: dateShort(c.loyalty.last) })}</span>` : ''}</p>
      ${manage ? html`<button type="button" class="btn" data-act="free">${t('cust.record_free')}</button>` : ''}</section>
    <section class="panel"><h2 class="section-title">${t('cust.history')}</h2>
      ${c.history.length ? html`<ul class="moves">${c.history.map((h) => html`<li><span>${dateShort(h.date)} · ${HISTORY[h.what](h)}</span>
        ${manage && h.can_cancel ? html`<button type="button" class="btn btn-small btn-danger-quiet" data-act="cancel-free" data-id="${h.id}">${t('cust.cancel_free')}</button>` : ''}</li>`)}</ul>` : emptyState(t('common.empty'))}</section>
    ${c.orders.length || c.bookings.length ? html`<section class="panel"><h2 class="section-title">${t('cust.orders_bookings')}</h2><ul class="moves">
      ${c.orders.map((o) => html`<li><span>${dateShort(o.date)} · ${o.title} × ${o.qty}</span><span class="muted">${o.number}</span></li>`)}
      ${c.bookings.map((b) => html`<li><span>${dateShort(b.date)} · ${b.title}</span><span class="muted">${b.number}</span></li>`)}</ul></section>` : ''}`;
}

export const customerPage = {
  path: '/customer',
  title: 'nav.customer',
  perm: 'customers.view',
  mount(el, { query }) {
    let c = null;
    async function load() {
      try {
        c = (await read('customers.get', { id: query.id })).data;
        render(el, customerView(c));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    // A free drink; a second the same day asks first.
    async function free(confirm = false) {
      try {
        const reply = await write('loyalty.free', { customer_id: c.id, confirm_same_day: confirm || null });
        if (reply.status === 'saved') {
          toast(t('cust.free_saved'));
          return load();
        }
        const ask = reply.error.fields && reply.error.fields.confirm_same_day;
        if (ask && await confirmDialog({ title: t('cust.record_free'), body: t(ask.code), ok: t('cust.record_free') })) return free(true);
        return null;
      } catch (err) {
        return toast(errorText(err), 'error');
      }
    }
    const off = on(el, 'click', {
      edit: () => editCustomer(c, load),
      'add-card': () => read('members.next').then(({ data }) => {
        const dialog = formDialog(t('cust.add_card'), formView({
          submit: t('common.save'),
          values: { number: String(data.number), issued_on: today() },
          fields: cardFields(data.min_purchase),
        }));
        bindForm(dialog.querySelector('form.form'), {
          schema: ACTIONS['members.add'].schema,
          busyLabel: t('common.saving'),
          mapValues: (v) => ({ ...v, customer_id: c.id }),
          onSubmit: (v) => giveCard(v, data.min_purchase),
          onSaved: () => {
            dialog.close();
            load();
          },
        });
      }),
      renew: async (e, btn) => {
        if (!(await confirmDialog({ title: t('cust.renew'), body: t('cust.renew_body'), ok: t('cust.renew') }))) return;
        tapWrite(btn, () => write('members.renew', { id: c.member.id }), (reply) => {
          toast(t('cust.renewed', { date: dateShort(reply.data.expires_on) }));
          load();
        });
      },
      'cancel-card': () => withReason(t('cust.cancel_card'), 'members.cancel', c.member.id, load),
      free: (e, btn) => whileBusy(btn, t('common.saving'), () => free()),
      'cancel-free': (e, btn) => withReason(t('cust.cancel_free'), 'loyalty.cancel', btn.dataset.id, load),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return off;
  },
};
