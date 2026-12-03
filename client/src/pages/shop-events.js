// The shop's own events: upcoming and earlier, the participants (members
// and loyalty customers marked), and event types with the preparation tasks
// their events start with. A new event takes its type's tasks (changeable
// for this event) and can repeat each week or month. One event's page: its
// photo, publishing, the public link and its tasks; for those who run
// events, its registrations with their payments (verify bKash or bank, take
// payment at the counter, cancel with a refund) and who came, and its money:
// collected, waiting, refunded, what was spent on it and what it made or lost.

import { keepInAddress } from '../core/router.js';
import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite, whileBusy } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { ownWords, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { dateShort, dateShortTime, money } from '../core/format.js';
import { shrinkPhoto, toBase64 } from '../ui/files.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { openStoredFile } from '../ui/open-file.js';
import { ticketsPdf } from './event-tickets.js';
import { showQr } from './event-qr.js';
import { openEntry } from './money-entry.js';
import { details, payLink } from './money-common.js';

const STATUS = { draft: ['sev.status.draft', 'muted'], published: ['sev.status.published', 'ok'], done: ['sev.status.done', 'ok'], cancelled: ['sev.status.cancelled', 'muted'] };
const REG = { pending: ['sev.reg.pending', 'warn'], pay_at_shop: ['sev.reg.pay_at_shop', 'warn'], paid: ['sev.reg.paid', 'ok'], free: ['sev.reg.free', 'ok'], cancelled: ['sev.reg.cancelled', 'muted'], expired: ['sev.reg.expired', 'muted'], refund_due: ['sev.reg.refund_due', 'warn'] };
const METHOD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop', free: 'sev.free' };
const ROLE = { staff: 'sev.role.staff', manager: 'sev.role.manager' };
const TABS = { upcoming: 'ev.upcoming', earlier: 'ev.earlier', participants: 'sev.participants', types: 'sev.types' };
const publicLink = (id) => new URL(`events.html${id ? `#/e/${id}` : ''}`, location.href).href;
const num = (v) => (v === '' || v === undefined ? null : v);

// The preparation tasks, as rows: what, how many days before, for whom.
function tasksEditor(tasks) {
  return html`<fieldset class="tasks-editor"><legend>${t('sev.tasks')}</legend><p class="help">${t('sev.tasks_help')}</p>
    ${tasks.map((x, i) => html`<div class="pair task-row">
      <input name="tasks.${i}.title" value="${x.title}" aria-label="${t('tasks.title')}" placeholder="${t('tasks.title')}">
      <input name="tasks.${i}.days_before" value="${x.days_before ?? 0}" inputmode="numeric" aria-label="${t('sev.days_before')}" title="${t('sev.days_before')}">
      <select name="tasks.${i}.role" aria-label="${t('sev.for')}">${Object.keys(ROLE).map((r) => html`<option value="${r}" ${r === x.role ? 'selected' : ''}>${t(ROLE[r])}</option>`)}</select>
      <button type="button" class="icon-btn" data-act="drop-task" data-i="${i}" aria-label="${t('books.remove_line')}">×</button></div>`)}
    <button type="button" class="btn btn-small" data-act="add-task">${t('sev.add_task')}</button></fieldset>`;
}
const tasksFrom = (v) => Object.keys(v).filter((k) => /^tasks\.\d+\.title$/.test(k)).map((k) => k.split('.')[1]).sort((a, b) => a - b)
  .map((i) => ({ title: v[`tasks.${i}.title`], days_before: Number(v[`tasks.${i}.days_before`]) || 0, role: v[`tasks.${i}.role`] })).filter((x) => x.title);

// What is typed in a form's own fields (not its task rows).
const typedFields = (form) => Object.fromEntries([...form.elements].filter((x) => x.name && !x.name.startsWith('tasks.')).map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value]));

// A form whose task rows can be added and taken out (redrawn with what was typed).
function withTasks(dialog, tasks, redraw) {
  dialog.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act="add-task"], [data-act="drop-task"]');
    if (!act) return;
    const form = dialog.querySelector('form');
    const typed = tasksFrom(Object.fromEntries([...form.elements].filter((x) => x.name).map((x) => [x.name, x.value])));
    if (act.dataset.act === 'add-task') typed.push({ title: ' ', days_before: 0, role: 'staff' });
    else typed.splice(Number(act.dataset.i), 1);
    tasks.splice(0, tasks.length, ...typed.map((x) => ({ ...x, title: x.title.trim() })));
    redraw();
  });
}

function editType(type, onSaved) {
  const tasks = type ? type.tasks.map((x) => ({ ...x })) : [];
  let values = type ? { ...type, price: type.price ? String(type.price) : '', capacity: type.capacity ? String(type.capacity) : '' } : { status: 'active' };
  const dialog = formDialog(type ? type.name : t('sev.add_type'), html`<div class="type-form"></div>`);
  const draw = () => {
    render(dialog.querySelector('.type-form'), formView({
      submit: t('common.save'), values,
      fields: [
        { name: 'name', label: t('users.name'), required: true, help: t('sev.type_help') },
        { name: 'name_bn', label: t('cafe.name_bn') },
        { name: 'description', label: t('sev.description'), type: 'textarea' },
        { name: 'price', label: t('sev.price'), inputmode: 'decimal' },
        { name: 'capacity', label: t('sev.capacity'), inputmode: 'numeric' },
        { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }] },
      ],
      extra: tasksEditor(tasks),
    }));
    bindForm(dialog.querySelector('form.form'), {
      schema: {}, busyLabel: t('common.saving'),
      mapValues: (v) => ({ id: type ? type.id : null, version: type ? type.version : null, name: v.name, name_bn: v.name_bn || null, description: v.description || null, price: num(v.price), capacity: num(v.capacity), status: v.status, tasks: tasksFrom(v) }),
      onSubmit: (v) => write('event_types.save', v),
      onSaved: () => {
        dialog.close();
        onSaved();
      },
    });
  };
  withTasks(dialog, tasks, () => {
    values = { ...values, ...typedFields(dialog.querySelector('form')) };
    draw();
  });
  draw();
}

// A new event (its type's tasks, a repeat) or an event's details.
function editEvent(event, types, onSaved) {
  const active = types.filter((x) => x.status === 'active' || (event && x.id === event.type_id));
  if (!active.length) return toast(t('sev.no_types'), 'error');
  let type = active.find((x) => x.id === (event ? event.type_id : active[0].id));
  const tasks = event ? [] : type.tasks.map((x) => ({ ...x }));
  let values = event ? { ...event, capacity: event.capacity ? String(event.capacity) : '', price: event.price ? String(event.price) : '', pay_methods: event.pay_choice || [] }
    : { type_id: type.id, description: type.description, price: type.price ? String(type.price) : '', capacity: type.capacity ? String(type.capacity) : '', start: '17:00', end: '19:00', listed: true, repeat_count: '4', colour: getState().meta.shop.colour };
  const dialog = formDialog(event ? event.title : t('sev.add'), html`<div class="event-form"></div>`);
  const draw = () => {
    render(dialog.querySelector('.event-form'), formView({
      submit: t('common.save'), values,
      fields: [
        { name: 'type_id', label: t('sev.type'), type: 'select', required: true, options: active.map((x) => ({ value: x.id, label: x.name })) },
        { name: 'title', label: t('ev.title'), required: true, help: t('sev.title_help') },
        { name: 'description', label: t('sev.description'), type: 'textarea' },
        { name: 'date', label: t('money.field.date'), type: 'date', required: true },
        { name: 'start', label: t('ev.start'), type: 'time', required: true },
        { name: 'end', label: t('ev.end'), type: 'time', required: true },
        { name: 'venue', label: t('sev.venue') },
        { group: t('sev.in_bangla'), help: t('sev.in_bangla_help'), fields: [{ name: 'title_bn', label: t('ev.title') }, { name: 'venue_bn', label: t('sev.venue') }, { name: 'description_bn', label: t('sev.description'), type: 'textarea' }] },
        { name: 'capacity', label: t('sev.capacity'), inputmode: 'numeric', required: true, help: t('sev.capacity_help') },
        { name: 'price', label: t('sev.price'), inputmode: 'decimal', help: t('sev.price_help') },
        { name: 'listed', label: t('sev.listed'), type: 'checkbox', help: t('sev.listed_help') },
        { name: 'colour', label: t('sev.colour'), type: 'color', help: t('sev.colour_help') },
        { name: 'pay_methods', label: t('sev.pay_ways'), type: 'checks', options: [{ value: 'bkash', label: t('sev.way.bkash') }, { value: 'bank', label: t('sev.way.bank') }], help: t('sev.pay_ways_help') },
        ...(event ? [] : [
          { name: 'publish', label: t('sev.publish_now'), type: 'checkbox' },
          { name: 'repeat_every', label: t('sev.repeat'), type: 'select', placeholder: t('sev.repeat_none'), options: [{ value: 'week', label: t('sev.repeat_week') }, { value: 'month', label: t('sev.repeat_month') }] },
          { name: 'repeat_count', label: t('sev.repeat_count'), inputmode: 'numeric', help: t('sev.repeat_help') },
        ]),
      ],
      extra: event ? '' : tasksEditor(tasks),
    }));
    const form = dialog.querySelector('form.form');
    // A type picked: its description, price, places and tasks.
    form.elements.type_id.addEventListener('change', () => {
      type = active.find((x) => x.id === form.elements.type_id.value);
      values = { ...typedFields(form), type_id: type.id, description: type.description, price: type.price ? String(type.price) : '', capacity: type.capacity ? String(type.capacity) : '' };
      tasks.splice(0, tasks.length, ...type.tasks.map((x) => ({ ...x })));
      draw();
    });
    bindForm(form, {
      schema: {}, busyLabel: t('common.saving'),
      mapValues: (v) => ({
        id: event ? event.id : null, version: event ? event.version : null, type_id: v.type_id, title: v.title, description: v.description || null, title_bn: v.title_bn || null, venue_bn: v.venue_bn || null, description_bn: v.description_bn || null, date: v.date, start: v.start, end: v.end,
        venue: v.venue || null, capacity: num(v.capacity), price: num(v.price), listed: Boolean(v.listed), colour: v.colour, pay_methods: (v.pay_methods || []).map((method) => ({ method })),
        ...(event ? {} : { publish: Boolean(v.publish), tasks: tasksFrom(v), no_tasks: !tasksFrom(v).length, repeat_every: v.repeat_every || null, repeat_count: v.repeat_every ? num(v.repeat_count) : null }),
      }),
      onSubmit: (v) => write('shop_events.save', v),
      onSaved: (reply) => {
        dialog.close();
        toast(reply.data && reply.data.ids && reply.data.ids.length > 1 ? t('sev.saved_many', { count: reply.data.ids.length }) : t('setup.saved'));
        onSaved(reply.record_id);
      },
    });
  };
  withTasks(dialog, tasks, () => {
    values = { ...values, ...typedFields(dialog.querySelector('form')) };
    draw();
  });
  draw();
  return null;
}

export const shopEventsPage = {
  path: '/shop-events',
  title: 'nav.shop_events',
  mount(el, { query }) {
    const tabs = Object.keys(TABS).filter((k) => (k === 'participants' ? can('customers.view') : k === 'types' ? can('events.manage') : true));
    let tab = tabs.includes(query.tab) ? query.tab : 'upcoming';
    let types = [];
    let list = null;
    const bar = () => html`<nav class="tabs">${tabs.map((k) => html`<button type="button" class="tab ${k === tab ? 'is-active' : ''}" data-tab="${k}" aria-pressed="${k === tab}">${t(TABS[k])}</button>`)}</nav>`;
    render(el, html`<div class="tab-slot">${bar()}</div><div class="body-slot"></div>`);
    const slot = el.querySelector('.body-slot');
    async function loadTypes() {
      if (can('events.manage')) types = (await read('event_types.list')).data.items;
    }
    function drawTypes() {
      render(slot, html`<div class="list-bar"><button type="button" class="btn btn-primary" data-act="add-type">${t('sev.add_type')}</button></div>
        ${types.length ? html`<ul class="moves">${types.map((x) => html`<li><button type="button" class="link-btn" data-act="edit-type" data-id="${x.id}"><strong>${x.name}</strong></button>
          <span class="muted">${t('sev.type_line', { count: x.tasks.length })}${x.status === 'active' ? '' : ` · ${t('users.inactive')}`}</span></li>`)}</ul>` : emptyState(t('sev.no_types'))}`);
    }
    function mount() {
      if (list) list.destroy();
      list = null;
      if (tab === 'types') return loadTypes().then(drawTypes).catch((err) => render(slot, errorBox(errorText(err), true)));
      if (tab === 'participants') {
        list = mountList(slot, {
          key: 'participants', action: 'participants.list', area: 'core', searchLabel: t('cust.search'), empty: t('sev.no_participants'), emptySearch: t('list.no_match'),
          filters: [{ name: 'group', label: t('cust.tab.all'), options: [{ value: 'members', label: t('cust.tab.members') }, { value: 'loyalty', label: t('cust.tab.loyalty') }] }],
          columns: [
            { label: t('users.name'), cell: (p) => html`<strong>${p.name}</strong><br><span class="muted">${p.phone}</span>` },
            { label: t('sev.groups'), cell: (p) => html`${p.member ? chip(t('cust.tab.members'), 'ok') : ''} ${p.loyalty ? chip(t('cust.tab.loyalty'), 'ok') : ''}` },
            { label: t('sev.events_count'), cell: (p) => p.events, kind: 'num' },
            { label: t('sev.last'), cell: (p) => (p.last ? html`${dateShort(p.last)}<br><span class="muted">${p.last_title}</span>` : '') },
          ],
          onRow: (p) => {
            location.hash = `#/customer?id=${p.customer_id}`;
          },
        });
        return null;
      }
      list = mountList(slot, {
        key: `shop-events-${tab}`, action: 'shop_events.list', area: 'core', fixed: { when: tab }, searchLabel: t('sev.search'),
        empty: t(tab === 'upcoming' ? 'sev.none_upcoming' : 'ev.none_earlier'), emptySearch: t('list.no_match'),
        tools: html`<a class="btn" href="${publicLink()}" target="_blank" rel="noopener noreferrer">${t('sev.public_page')}</a>
          <button type="button" class="btn" data-act="tool" data-tool="qr">${t('qr.button')}</button>
          ${can('events.manage') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${t('sev.add')}</button>` : ''}`,
        columns: [
          { label: t('money.field.date'), cell: (e) => html`${dateShort(e.date)}<br><span class="muted">${e.start}–${e.end}</span>`, kind: 'nowrap' },
          { label: t('ev.title'), cell: (e) => html`<strong>${e.title}</strong><br><span class="muted">${e.type}</span>` },
          { label: t('sev.price'), cell: (e) => (e.price ? money(e.price) : t('sev.free')), kind: 'nowrap' },
          { label: t('sev.places'), cell: (e) => (e.capacity ? t('sev.taken_of', { taken: e.taken, capacity: e.capacity }) : e.taken), kind: 'nowrap' },
          { label: t('money.field.state'), cell: (e) => chip(t(STATUS[e.status][0]), STATUS[e.status][1]) },
        ],
        onRow: (e) => {
          location.hash = `#/shop-event?id=${e.id}`;
        },
        onTool: (tool) => (tool === 'qr' ? showQr({ link: publicLink(), all: true }) : loadTypes().then(() => editEvent(null, types, (id) => {
          location.hash = `#/shop-event?id=${id}`;
        })).catch((err) => toast(errorText(err), 'error'))),
      });
      return null;
    }
    mount();
    const off = on(el, 'click', {
      'add-type': () => editType(null, () => loadTypes().then(drawTypes)),
      'edit-type': (e, btn) => editType(types.find((x) => x.id === btn.dataset.id), () => loadTypes().then(drawTypes)),
    });
    const onTab = (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      tab = btn.dataset.tab;
      keepInAddress('tab', tab);
      render(el.querySelector('.tab-slot'), bar());
      mount();
    };
    el.querySelector('.tab-slot').addEventListener('click', onTab);
    return () => {
      off();
      el.querySelector('.tab-slot').removeEventListener('click', onTab);
      if (list) list.destroy();
    };
  },
};

// Money for a registration: into an account (verify, paid at the counter),
// or a refund on cancelling.
function moneyStep(action, reg, onDone) {
  read('money.boot').then(({ data }) => {
    const account = { name: 'account_id', label: t('money.field.account'), type: 'select', required: action !== 'registrations.cancel', placeholder: t('money.choose'), options: data.accounts.map((a) => ({ value: a.id, label: a.name })) };
    const fields = {
      'registrations.paid': [{ ...account, help: reg.method === 'shop' ? t('sev.paid_help', { amount: money(reg.amount) }) : t('sev.verify_help', { amount: money(reg.amount), txn: reg.txn_id }) }],
      'registrations.refund': [{ ...account, help: t('sev.refund_help', { amount: money(reg.amount), to: reg.payer || reg.phone }) }],
      'registrations.cancel': [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true },
        { name: 'refund', label: t('ev.refund'), inputmode: 'decimal', help: reg.status === 'paid' ? t('sev.refund_rule', { max: money(reg.amount) }) : t('sev.refund_none') }, account],
    }[action];
    const title = t({ 'registrations.paid': reg.method === 'shop' ? 'sev.take_payment' : 'sev.verify', 'registrations.refund': 'sev.send_refund', 'registrations.cancel': 'sev.cancel_reg' }[action]);
    const dialog = formDialog(`${title} · ${reg.name}`, formView({ submit: title, fields }));
    bindForm(dialog.querySelector('form.form'), {
      schema: ACTIONS[action].schema, busyLabel: t('common.saving'),
      mapValues: (v) => ({ ...v, id: reg.id, account_id: v.account_id || null, ...(action === 'registrations.cancel' ? { refund: v.refund || null } : {}) }),
      onSubmit: (v) => write(action, v),
      onSaved: () => {
        dialog.close();
        toast(t('setup.saved'));
        onDone();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

// At the counter: a place is booked only with its money (owner's rule):
// cash taken now into an account, or bKash or bank with the transaction ID.
function addRegistration(ev, onDone) {
  read('money.boot').then(({ data }) => {
    const dialog = formDialog(t('sev.add_reg'), formView({
      submit: t('common.save'), values: { seats: '1', method: 'shop' },
      fields: [
        { name: 'name', label: t('users.name'), required: true },
        { name: 'phone', label: t('cust.mobile'), required: true, inputmode: 'tel' },
        { name: 'email', label: t('cust.email'), inputmode: 'email' },
        { name: 'seats', label: t('sev.seats'), inputmode: 'numeric' },
        ...(ev.price ? [
          { name: 'method', label: t('sev.how_pay'), type: 'select', required: true, options: ['shop', 'bkash', 'bank'].map((m) => ({ value: m, label: t(METHOD[m]) })) },
          { name: 'account_id', label: t('money.field.account'), type: 'select', placeholder: t('money.choose'), help: t('sev.cash_help'), options: data.accounts.map((x) => ({ value: x.id, label: x.name })) },
          { name: 'txn_id', label: t('sev.txn'), help: t('sev.txn_help') },
        ] : []),
      ],
    }));
    bindForm(dialog.querySelector('form.form'), {
      schema: {}, busyLabel: t('common.saving'),
      mapValues: (v) => ({ event_id: ev.id, name: v.name, phone: v.phone, email: v.email || null, seats: num(v.seats), method: v.method || null, txn_id: v.txn_id || null, account_id: v.account_id || null }),
      onSubmit: (v) => write('registrations.add', v),
      onSaved: () => {
        dialog.close();
        onDone();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

// Printed tickets for these registrations, as a PDF download.
async function downloadTickets(e, regs) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await ticketsPdf(e, regs)], { type: 'application/pdf' }));
    a.download = regs.length === 1 ? `ticket-${regs[0].code}.pdf` : `tickets-${e.number || e.id}.pdf`;
    a.click();
  } catch (err) {
    toast(errorText(err), 'error');
  }
}

// How many places are registered and confirmed, and from its day how many came.
const placesLine = (e) => t(e.came_open ? 'sev.places_came' : 'sev.places_line', e.places);

function aboutView(e) {
  const manage = can('events.manage');
  const open = e.status === 'draft' || e.status === 'published';
  return html`
    <section class="panel"><div class="panel-head"><h2 class="section-title">${e.title}</h2>${chip(t(STATUS[e.status][0]), STATUS[e.status][1])}</div>
      <p class="muted">${e.type} · ${dateShort(e.date)}, ${e.start}–${e.end}${e.venue ? ` · ${e.venue}` : ''} · ${e.price ? money(e.price) : t('sev.free')}
        · ${e.capacity ? t('sev.taken_of', { taken: e.taken, capacity: e.capacity }) : t('sev.taken', { count: e.taken })}</p>
      <p>${placesLine(e)}</p>
      ${e.description ? html`<p>${e.description}</p>` : ''}
      ${e.pay_methods ? html`<p class="help">${e.public_open ? '' : html`<strong>${t('sev.public_off')}</strong> `}${e.price ? t('sev.pay_methods', { methods: e.pay_methods.map((m) => t(METHOD[m])).join(', ') }) : ''}
        ${e.price && !e.pay_methods.includes('bank') ? t('sev.bank_missing') : ''}${e.price && !e.pay_methods.includes('bkash') ? ` ${t('sev.bkash_missing')}` : ''}</p>` : ''}
      ${e.status === 'published' && e.listed ? html`<p><a href="${publicLink(e.id)}" target="_blank" rel="noopener noreferrer">${t('sev.public_link')}</a>
        <button type="button" class="btn btn-small" data-act="copy-link">${t('sev.copy_link')}</button>
        <button type="button" class="btn btn-small" data-act="qr">${t('qr.button')}</button></p>` : ''}
      ${manage && open ? html`<div class="form-actions">
        <button type="button" class="btn" data-act="edit">${t('common.edit')}</button>
        <label class="btn">${t(e.photo ? 'sev.change_photo' : 'sev.add_photo')}<input type="file" accept="image/*" data-role="photo" hidden></label>
        ${e.status === 'draft' ? html`<button type="button" class="btn btn-primary" data-act="status" data-status="published">${t('sev.publish')}</button>`
    : html`<button type="button" class="btn" data-act="status" data-status="draft">${t('sev.unpublish')}</button>
          <button type="button" class="btn" data-act="status" data-status="done">${t('sev.mark_done')}</button>`}
        <button type="button" class="btn btn-danger-quiet" data-act="cancel-event">${t('sev.cancel_event')}</button></div>` : ''}</section>
    <section class="panel"><h2 class="section-title">${t('sev.tasks')}</h2>
      ${e.tasks.length ? html`<ul class="moves">${e.tasks.map((x) => html`<li><span><a href="#/tasks">${x.title}</a></span>
        <span class="muted">${dateShort(x.due_date)} · ${ROLE[x.who] ? t(ROLE[x.who]) : x.who} ${chip(t(x.status === 'done' ? 'sev.task_done' : 'sev.task_open'), x.status === 'done' ? 'ok' : 'muted')}</span></li>`)}</ul>` : emptyState(t('sev.no_tasks'))}</section>`;
}

// The registrations with their payments; from the event's day, a tick for
// each confirmed one that came.
function regsView(e) {
  const open = e.status === 'draft' || e.status === 'published';
  const confirmed = (r) => r.status === 'paid' || r.status === 'free';
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('sev.registrations')}</h2>
        <span class="form-actions">${e.registrations.some((r) => r.status !== 'cancelled' && r.status !== 'expired') ? html`<button type="button" class="btn btn-small" data-act="tickets">${t('tkt.print_all')}</button>` : ''}
          ${e.registrations.length ? html`<button type="button" class="btn btn-small" data-act="download" data-kind="pdf">${t('cust.pdf')}</button>
          <button type="button" class="btn btn-small" data-act="download" data-kind="xlsx">${t('rep.download')}</button>` : ''}
        ${e.came_open && e.registrations.some((r) => confirmed(r) && !r.came) ? html`<button type="button" class="btn btn-small" data-act="all-came">${t('sev.all_came')}</button>` : ''}
        ${open ? html`<button type="button" class="btn btn-small" data-act="add-reg">${t('sev.add_reg')}</button>` : ''}</span></div>
      <p>${placesLine(e)}</p>
      ${e.registrations.length ? html`<div class="list-body"><table class="table"><thead><tr>
          <th scope="col">${t('users.name')}</th><th scope="col">${t('sev.seats')}</th><th scope="col">${t('sev.how_pay')}</th><th scope="col">${t('money.field.amount')}</th><th scope="col">${t('money.field.state')}</th><th scope="col"></th></tr></thead>
        <tbody>${e.registrations.map((r) => html`<tr data-reg="${r.id}">
          <td data-label="${t('users.name')}"><span><strong>${r.name}</strong> <code>${r.code}</code>${r.emailed_at ? html` ${chip(t('sev.emailed'), 'muted')}` : ''}<br><span class="muted">${r.phone}${r.email ? ` · ${r.email}` : ''}</span></span></td>
          <td data-label="${t('sev.seats')}" class="num"><span>${r.seats}</span></td>
          <td data-label="${t('sev.how_pay')}"><span>${t(METHOD[r.method])}${r.txn_id ? html`<br><code>${r.txn_id}</code>` : ''}</span></td>
          <td data-label="${t('money.field.amount')}" class="num nowrap"><span>${r.amount ? money(r.amount) : ''}</span></td>
          <td data-label="${t('money.field.state')}"><span>${chip(t(REG[r.status][0]), REG[r.status][1])}${r.status === 'pending' && r.hold_until ? html`<br><span class="muted">${t('sev.held_until', { time: dateShortTime(r.hold_until) })}</span>` : ''}
            ${e.came_open && confirmed(r) ? html`<label class="field-check came-tick"><input type="checkbox" data-role="came" data-id="${r.id}" ${r.came ? 'checked' : ''}> ${t('sev.came')}</label>` : ''}</span></td>
          <td><span class="check-actions">${['pending', 'pay_at_shop', 'expired'].includes(r.status) ? html`<button type="button" class="btn btn-small" data-act="paid" data-id="${r.id}">${t(r.status === 'pay_at_shop' ? 'sev.take_payment' : 'sev.verify')}</button>` : ''}
            ${r.status === 'refund_due' ? html`<button type="button" class="btn btn-small btn-primary" data-act="refund" data-id="${r.id}">${t('sev.send_refund')}</button>` : ''}
            ${!['cancelled', 'expired', 'refund_due'].includes(r.status) ? html`<button type="button" class="btn btn-small" data-act="ticket" data-id="${r.id}">${t('tkt.print')}</button>
              <button type="button" class="btn btn-small btn-danger-quiet" data-act="cancel-reg" data-id="${r.id}">${t('sev.cancel_reg')}</button>` : ''}</span></td></tr>`)}</tbody></table></div>`
    : emptyState(t('sev.no_registrations'))}</section>`;
}

// The event's money: collected (by way of paying), waiting, refunded, what
// was spent on it (the entries marked "For event") and what it made or lost.
const WAY = { shop: 'sev.money.cash', bkash: 'sev.method.bkash', bank: 'sev.money.bank' };
const entryLine = (x) => html`<li><span><button type="button" class="link-btn" data-act="entry" data-id="${x.id}">${dateShort(x.date)} · ${[details(x), x.note].filter(Boolean).join(' · ')}</button>
  <br><span class="muted">${t('money.by_name', { name: x.entered_by_name })}</span></span><span class="amount">${money(x.amount)}</span></li>`;
const line = (label, value, sub = '') => html`<dt>${label}</dt><dd><span class="amount">${value}</span>${sub ? html`<br><span class="muted">${sub}</span>` : ''}</dd>`;

function moneyView(e, m) {
  const ways = Object.keys(WAY).filter((w) => m.collected[w]).map((w) => `${t(WAY[w])} ${money(m.collected[w])}`).join(' · ');
  const some = (x) => t('sev.money.count_amount', { count: x.count, amount: money(x.amount) });
  return html`<section class="panel"><h2 class="section-title">${t('sev.money.title', { title: e.title })}</h2>
      <dl class="details">
        ${line(t('sev.money.collected'), money(m.collected_total), ways)}
        ${line(t('sev.money.waiting'), m.waiting.count ? some(m.waiting) : t('sev.money.none'))}
        ${line(t('sev.money.refunded'), money(m.refunded))}
        ${m.to_refund.count ? line(t('sev.money.to_refund'), some(m.to_refund)) : ''}
        ${m.free ? line(t('sev.money.free'), m.free) : ''}
        ${m.other.length ? line(t('sev.money.other'), money(m.other_total)) : ''}
        ${line(t(m.all ? 'sev.money.spent' : 'sev.money.spent_mine'), money(m.spent))}
      </dl>
      ${m.all ? html`<p class="${m.result < 0 ? 'alert' : 'approval approval-final'}"><strong>${t(m.result < 0 ? 'sev.money.lost' : 'sev.money.made', { amount: money(Math.abs(m.result)) })}</strong></p>`
    : html`<p class="help">${t('sev.money.partial')}</p>`}
      <p>${placesLine(e)}</p></section>
    <section class="panel"><div class="panel-head"><h2 class="section-title">${t('sev.money.spent')}</h2>
        ${m.can_add ? html`<a class="btn btn-primary" href="${payLink({ kind: 'expense', event_id: e.id })}">${t('sev.money.add_cost')}</a>` : ''}</div>
      ${m.costs.length ? html`<ul class="moves">${m.costs.map(entryLine)}</ul>` : emptyState(t('sev.money.no_costs'))}
      ${m.other.length ? html`<h3 class="section-title">${t('sev.money.other')}</h3><ul class="moves">${m.other.map(entryLine)}</ul>` : ''}
      ${m.all ? html`<p><a href="#/reports?report=events_result">${t('rep.title.events_result')}</a></p>` : ''}</section>`;
}

const VIEWS = { about: 'sev.tab.about', regs: 'sev.registrations', money: 'sev.tab.money' };

export const shopEventPage = {
  path: '/shop-event',
  title: 'nav.shop_event',
  mount(el, { query }) {
    let e = null;
    let m = null;
    // Those who run events get its registrations and its money, each on its own tab.
    const views = can('events.manage') ? Object.keys(VIEWS) : [];
    // From Search or a payment to check: the registration to show, once.
    let wanted = query.reg;
    let view = wanted ? 'regs' : views.includes(query.tab) ? query.tab : 'about';
    async function load() {
      try {
        e = (await read('shop_events.get', { id: query.id })).data;
        m = view === 'money' ? (await read('shop_events.money', { id: query.id })).data : null;
        render(el, html`${views.length ? html`<nav class="tabs">${views.map((k) => html`<button type="button" class="tab ${k === view ? 'is-active' : ''}" data-act="view" data-view="${k}" aria-pressed="${k === view}">${t(VIEWS[k])}</button>`)}</nav>` : ''}
          ${view === 'money' ? moneyView(e, m) : view === 'regs' ? regsView(e) : aboutView(e)}`);
        const row = wanted && el.querySelector(`[data-reg="${wanted}"]`);
        wanted = '';
        if (row) row.scrollIntoView({ block: 'center' });
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const reg = (btn) => e.registrations.find((r) => r.id === btn.dataset.id);
    const onChange = async (ev) => {
      // A tick: this registration came (or didn't).
      if (ev.target.dataset.role === 'came') {
        try {
          await write('registrations.came', { id: ev.target.dataset.id, came: ev.target.checked });
        } catch (err) {
          toast(errorText(err), 'error');
        }
        return load();
      }
      if (ev.target.dataset.role !== 'photo' || !ev.target.files[0]) return null;
      try {
        const photo = await shrinkPhoto(ev.target.files[0]);
        await write('shop_events.photo', { id: e.id, name: 'event.jpg', mime: 'image/jpeg', data: toBase64(photo.bytes) });
        toast(t('sev.photo_saved'));
        load();
      } catch (err) {
        toast(errorText(err), 'error');
      }
      return null;
    };
    el.addEventListener('change', onChange);
    const off = on(el, 'click', {
      view: (ev, btn) => {
        view = btn.dataset.view;
        keepInAddress('tab', view);
        load();
      },
      'all-came': (ev, btn) => tapWrite(btn, () => write('registrations.came', { event_id: e.id, came: true }), load),
      entry: (ev, btn) => openEntry(btn.dataset.id, load),
      edit: () => read('event_types.list').then(({ data }) => editEvent(e, data.items, load)),
      status: (ev, btn) => tapWrite(btn, () => write('shop_events.status', { id: e.id, status: btn.dataset.status, reason: null }), () => {
        toast(t('setup.saved'));
        load();
      }),
      'cancel-event': () => {
        const dialog = formDialog(t('sev.cancel_event'), formView({ submit: t('sev.cancel_event'), fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true, help: t('sev.cancel_help') }] }));
        bindForm(dialog.querySelector('form.form'), {
          schema: ACTIONS['shop_events.status'].schema, busyLabel: t('common.saving'),
          mapValues: (v) => ({ id: e.id, status: 'cancelled', reason: v.reason }),
          onSubmit: (v) => write('shop_events.status', v),
          onSaved: () => {
            dialog.close();
            load();
          },
        });
      },
      qr: () => showQr({ link: publicLink(e.id), title: ownWords(e, 'title'), type: ownWords(e, 'type'), date: e.date, start: e.start, end: e.end, venue: ownWords(e, 'venue'), photo_id: e.photo_id, colour: e.colour }, e.public_open === false),
      'copy-link': async () => {
        await navigator.clipboard.writeText(publicLink(e.id));
        toast(t('sev.link_copied'));
      },
      'add-reg': () => addRegistration(e, load),
      // Made and kept on the server (sensitive), then opened.
      download: (ev, btn) => openStoredFile(write('shop_events.export', { id: e.id }).then((reply) => reply.data[btn.dataset.kind])),
      paid: (ev, btn) => moneyStep('registrations.paid', reg(btn), load),
      'cancel-reg': (ev, btn) => moneyStep('registrations.cancel', reg(btn), load),
      refund: (ev, btn) => moneyStep('registrations.refund', reg(btn), load),
      tickets: (ev, btn) => whileBusy(btn, t('tkt.making'), () => downloadTickets(e, e.registrations.filter((r) => r.status !== 'cancelled' && r.status !== 'expired'))),
      ticket: (ev, btn) => whileBusy(btn, t('tkt.making'), () => downloadTickets(e, [reg(btn)])),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      el.removeEventListener('change', onChange);
    };
  },
};
