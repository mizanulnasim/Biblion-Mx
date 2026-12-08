// Events & bookings: upcoming (soonest first) and earlier (newest first).
// Everyone sees when and what; those who run events also see who and how
// much, add and edit bookings, confirm one with its deposit, mark it done
// with the rest of the fee, or cancel it with any refund. Two bookings at
// the same time are flagged.

import { keepInAddress } from '../core/router.js';
import { html, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { count, dateShort, hours, money } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const STATUS = { booked: ['ev.status.booked', 'muted'], confirmed: ['ev.status.confirmed', 'ok'], done: ['ev.status.done', 'ok'], cancelled: ['ev.status.cancelled', 'muted'] };
const WHEN = { upcoming: 'ev.upcoming', earlier: 'ev.earlier' };

function editBooking(b, onSaved) {
  const values = b ? Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'number' ? (v ? String(v) : '') : v])) : { start: '17:00', end: '19:00' };
  const dialog = formDialog(b ? b.title : t('ev.add'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'title', label: t('ev.title'), required: true },
      { name: 'kind', label: t('ev.kind'), help: t('ev.kind_help') },
      { name: 'date', label: t('money.field.date'), type: 'date', required: true },
      { name: 'start', label: t('ev.start'), type: 'time', required: true },
      { name: 'end', label: t('ev.end'), type: 'time', required: true },
      { name: 'organiser', label: t('ev.organiser') },
      { name: 'phone', label: t('cust.mobile'), inputmode: 'tel', help: t('ev.phone_help') },
      { name: 'email', label: t('cust.email'), inputmode: 'email' },
      { name: 'people', label: t('ev.people'), inputmode: 'numeric' },
      { name: 'fee', label: t('ev.fee'), inputmode: 'decimal' },
      { name: 'deposit', label: t('ev.deposit'), inputmode: 'decimal' },
      { name: 'note', label: t('money.field.note'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['bookings.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const out = { ...v, id: b ? b.id : null, version: b ? b.version : null };
      for (const k of ['kind', 'organiser', 'phone', 'email', 'people', 'fee', 'deposit', 'note']) if (out[k] === '') out[k] = null;
      return out;
    },
    onSubmit: (v) => write('bookings.save', v),
    onSaved: (reply) => {
      dialog.close();
      toast(reply.data.clashes.length ? t('ev.saved_clash', { numbers: reply.data.clashes.join(', ') }) : t('setup.saved'), reply.data.clashes.length ? 'error' : undefined);
      onSaved();
    },
  });
}

// Confirm (deposit), done (the rest) or cancel (reason, refund): the money
// goes to or from an account.
function step(b, action, onDone) {
  read('money.boot').then(({ data }) => {
    const account = { name: 'account_id', label: t('money.field.account'), type: 'select', placeholder: t('money.choose'), options: data.accounts.map((a) => ({ value: a.id, label: a.name })) };
    const fields = {
      'bookings.confirm': [{ ...account, help: t('ev.confirm_help', { amount: money(b.deposit) }) }],
      'bookings.done': [{ ...account, help: t('ev.done_help', { amount: money(b.fee - (b.status === 'confirmed' ? b.deposit : 0)) }) }],
      'bookings.cancel': [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true }, { name: 'refund', label: t('ev.refund'), inputmode: 'decimal', help: t('ev.refund_help') }, account],
    }[action];
    const title = t({ 'bookings.confirm': 'ev.confirm', 'bookings.done': 'ev.done', 'bookings.cancel': 'ev.cancel' }[action]);
    const dialog = formDialog(`${title} · ${b.title}`, formView({ submit: title, fields }));
    bindForm(dialog.querySelector('form.form'), {
      schema: ACTIONS[action].schema,
      busyLabel: t('common.saving'),
      mapValues: (v) => ({ ...v, id: b.id, account_id: v.account_id || null, ...(action === 'bookings.cancel' ? { refund: v.refund || null } : {}) }),
      onSubmit: (v) => write(action, v),
      onSaved: () => {
        dialog.close();
        toast(t('setup.saved'));
        onDone();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

function openBooking(b, onChanged) {
  const manage = can('events.manage');
  const open = b.status === 'booked' || b.status === 'confirmed';
  const dialog = formDialog(b.title, html`
    <p>${chip(t(STATUS[b.status][0]), STATUS[b.status][1])} ${b.clashes.length ? chip(t('ev.clash', { numbers: b.clashes.join(', ') }), 'warn') : ''}</p>
    <dl class="details">
      <dt>${t('money.field.date')}</dt><dd>${dateShort(b.date)}, ${hours(b.start, b.end)}</dd>
      ${b.kind ? html`<dt>${t('ev.kind')}</dt><dd>${b.kind}</dd>` : ''}
      ${b.people ? html`<dt>${t('ev.people')}</dt><dd>${b.people}</dd>` : ''}
      ${b.customer || b.organiser ? html`<dt>${t('ev.organiser')}</dt><dd class="pairs"><span>${b.customer ? html`<a href="#/customer?id=${b.customer_id}">${b.customer}</a>` : b.organiser}</span>${b.phone ? html`<span>${b.phone}</span>` : ''}</dd>` : ''}
      ${b.fee !== undefined ? html`<dt>${t('ev.fee')}</dt><dd>${money(b.fee)} (${t('ev.deposit')}: ${money(b.deposit)})</dd>
        <dt>${t('ev.received')}</dt><dd>${money(b.received)}</dd>
        ${b.refund ? html`<dt>${t('ev.refunded')}</dt><dd>${money(b.refund)}</dd>` : ''}
        <dt>${t('ev.still_due')}</dt><dd>${money(b.due)}</dd>` : ''}
      ${b.note ? html`<dt>${t('money.field.note')}</dt><dd>${b.note}</dd>` : ''}
      ${b.cancel_reason ? html`<dt>${t('books.reason')}</dt><dd>${b.cancel_reason}</dd>` : ''}
    </dl>
    ${manage && open ? html`<div class="form-actions">
      <button type="button" class="btn" data-act="edit">${t('common.edit')}</button>
      ${b.status === 'booked' ? html`<button type="button" class="btn" data-act="confirm">${t('ev.confirm')}</button>` : ''}
      <button type="button" class="btn btn-primary" data-act="done">${t('ev.done')}</button>
      <button type="button" class="btn btn-danger-quiet" data-act="cancel">${t('ev.cancel')}</button></div>` : ''}`);
  dialog.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    dialog.close();
    if (act.dataset.act === 'edit') editBooking(b, onChanged);
    else step(b, `bookings.${act.dataset.act}`, onChanged);
  });
}

export const eventsPage = {
  path: '/events',
  title: 'nav.events',
  mount(el, { query }) {
    let when = WHEN[query.when] ? query.when : 'upcoming';
    let list = null;
    const bar = () => html`<nav class="tabs">${Object.keys(WHEN).map((k) => html`<button type="button" class="tab-link ${k === when ? 'is-current' : ''}" data-when="${k}" aria-pressed="${k === when}">${t(WHEN[k])}</button>`)}</nav>`;
    render(el, html`<div class="tab-slot">${bar()}</div><div class="list-slot"></div>`);
    function mount() {
      if (list) list.destroy();
      list = mountList(el.querySelector('.list-slot'), {
        key: `events-${when}`,
        action: 'bookings.list',
        area: 'core',
        fixed: { when },
        searchLabel: t('ev.search'),
        empty: t(when === 'upcoming' ? 'ev.none_upcoming' : 'ev.none_earlier'),
        emptySearch: t('list.no_match'),
        tools: can('events.manage') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${adds(t('ev.add'))}</button>` : '',
        columns: [
          { label: t('money.field.date'), cell: (b) => html`${dateShort(b.date)}<br><span class="muted">${hours(b.start, b.end)}</span>`, kind: 'nowrap' },
          { label: t('ev.title'), cell: (b) => html`<strong>${b.title}</strong>${b.kind ? html`<br><span class="muted">${b.kind}</span>` : ''}` },
          { label: t('ev.people'), cell: (b) => (b.people ? count(b.people) : ''), kind: 'num' },
          { label: t('money.field.state'), cell: (b) => html`${chip(t(STATUS[b.status][0]), STATUS[b.status][1])} ${b.clashes.length ? chip(t('ev.clash', { numbers: b.clashes.join(', ') }), 'warn') : ''}` },
        ],
        onRow: (b) => openBooking(b, () => list.reload()),
        onTool: () => editBooking(null, () => list.reload()),
      });
    }
    mount();
    const onClick = (e) => {
      const btn = e.target.closest('[data-when]');
      if (!btn) return;
      when = btn.dataset.when;
      keepInAddress('when', when);
      render(el.querySelector('.tab-slot'), bar());
      mount();
    };
    el.querySelector('.tab-slot').addEventListener('click', onClick);
    return () => {
      el.querySelector('.tab-slot').removeEventListener('click', onClick);
      list.destroy();
    };
  },
};
