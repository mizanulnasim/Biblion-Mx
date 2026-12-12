// The shop's own events: upcoming and earlier, the participants (members
// and loyalty customers marked), and event types with the preparation tasks
// their events start with. A new event takes its type's tasks (changeable
// for this event) and can repeat each week or month. An event's co-hosts
// are picked from the saved partners, or a new partner is added there and
// then. One event's own page is shop-event.js; it borrows the event form
// from here.

import { keepInAddress } from '../core/router.js';
import { pageAt } from '../core/pages.js';
import { html, on, render } from '../ui/html.js';
import { adds, icon } from '../ui/icons.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, fieldView, formView, typed } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { ownWords, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { latinDigits } from '../../../shared/lib/digits.js';
import { count, dateShort, hours, money } from '../core/format.js';
import { ROLE, STATUS, publicLink } from './event-common.js';
import { tips } from '../ui/tip.js';

const TABS = { upcoming: 'ev.upcoming', earlier: 'ev.earlier', participants: 'sev.participants', types: 'sev.types' };
const num = (v) => (v === '' || v === undefined ? null : v);

// The preparation tasks, as rows: what, how many days before, for whom.
function tasksEditor(tasks) {
  const [about, help] = tips(t('sev.tasks_help'));
  return html`<fieldset class="tasks-editor"><legend>${t('sev.tasks')}${about}</legend>${help}
    ${tasks.map((x, i) => html`<div class="pair task-row">
      <input name="tasks.${i}.title" value="${x.title}" aria-label="${t('tasks.title')}" placeholder="${t('tasks.title')}">
      <input name="tasks.${i}.days_before" value="${x.days_before ?? 0}" inputmode="numeric" aria-label="${t('sev.days_before')}" title="${t('sev.days_before')}">
      <select name="tasks.${i}.role" aria-label="${t('sev.for')}">${Object.keys(ROLE).map((r) => html`<option value="${r}" ${r === x.role ? 'selected' : ''}>${t(ROLE[r])}</option>`)}</select>
      <button type="button" class="icon-btn" data-act="drop-task" data-i="${i}" aria-label="${t('books.remove_line')}">${icon('close')}</button></div>`)}
    <button type="button" class="btn btn-small" data-act="add-task">${t('sev.add_task')}</button></fieldset>`;
}
const tasksFrom = (v) => Object.keys(v).filter((k) => /^tasks\.\d+\.title$/.test(k)).map((k) => k.split('.')[1]).sort((a, b) => a - b)
  .map((i) => ({ title: v[`tasks.${i}.title`], days_before: Number(v[`tasks.${i}.days_before`]) || 0, role: v[`tasks.${i}.role`] })).filter((x) => x.title);

// A form whose task rows can be added and taken out (redrawn with what was typed).
function withTasks(dialog, tasks, redraw) {
  dialog.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act="add-task"], [data-act="drop-task"]');
    if (!act) return;
    const form = dialog.querySelector('form');
    const rows = tasksFrom(typed(form));
    if (act.dataset.act === 'add-task') rows.push({ title: ' ', days_before: 0, role: 'staff' });
    else rows.splice(Number(act.dataset.i), 1);
    tasks.splice(0, tasks.length, ...rows.map((x) => ({ ...x, title: x.title.trim() })));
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
    values = { ...values, ...typed(dialog.querySelector('form')) };
    draw();
  });
  draw();
}

// The one line for the events list is short enough for a card: its length is checked as typed.
const SAVE = ACTIONS['shop_events.save'].schema;

// An event's own payment details, as its form names them.
const PAY_DETAILS = ['bkash_number', 'bank_name', 'bank_account_name', 'bank_account_no', 'bank_branch', 'bank_routing', 'bank_name_bn', 'bank_account_name_bn', 'bank_branch_bn', 'pay_note', 'pay_note_bn'];
// How customers pay for a priced event: each way with its own details under it.
const payFields = () => ({
  section: t('tkt.l.payment'),
  fields: [
    {
      name: 'pay_methods', label: t('sev.pay_ways'), type: 'checks', required: true, help: t('sev.pay_ways_help'),
      options: [
        { value: 'bkash', label: t('sev.way.bkash'), fields: [{ name: 'bkash_number', label: t('set.events.bkash_number'), inputmode: 'tel', required: true }] },
        {
          value: 'bank', label: t('sev.way.bank'),
          fields: [
            { name: 'bank_name', label: t('set.events.bank_name'), required: true }, { name: 'bank_account_name', label: t('set.events.bank_account_name'), required: true },
            { name: 'bank_account_no', label: t('set.events.bank_account_no'), required: true }, { name: 'bank_branch', label: t('set.events.bank_branch') },
            { name: 'bank_routing', label: t('set.events.bank_routing') }, { name: 'bank_name_bn', label: t('set.events.bank_name_bn') },
            { name: 'bank_account_name_bn', label: t('set.events.bank_account_name_bn') }, { name: 'bank_branch_bn', label: t('set.events.bank_branch_bn') },
          ],
        },
        { value: 'shop', label: t('sev.way.shop') },
      ],
    },
    { name: 'pay_note', label: t('sev.pay_note'), help: t('sev.pay_note_help') },
    { name: 'pay_note_bn', label: t('sev.pay_note_bn') },
  ],
});

// How an event introduces its co-hosts.
const INTRO = { with: 'sev.intro.with', association: 'sev.intro.association', hosted: 'sev.intro.hosted', own: 'sev.intro.own' };

// An event's co-hosts: those chosen (a tap takes one out), the saved
// partners to pick from, a new partner, and how they are introduced.
// lists: the Setup page of partners, for their logos.
function cohostsEditor(hosts, partners, values, lists) {
  const chosen = hosts.map((id) => partners.find((p) => p.id === id)).filter(Boolean);
  const free = partners.filter((p) => p.status === 'active' && !hosts.includes(p.id));
  const [about, help] = tips(t('sev.cohosts_help'));
  return html`<fieldset class="panel"><legend class="section-title">${t('sev.cohosts')}${about}</legend>${help}
    ${chosen.length ? html`<p class="links">${chosen.map((p) => html`<button type="button" class="btn btn-small" data-act="drop-host" data-id="${p.id}" aria-label="${t('sev.cohost_drop', { name: ownWords(p, 'name') })}">${lists.logo(p.logo)} ${ownWords(p, 'name')} ×</button>`)}</p>` : ''}
    <div class="form-actions">${free.length ? html`<span class="filter"><select name="host_pick" aria-label="${t('sev.cohost_pick')}"><option value="">${t('sev.cohost_pick')}</option>${free.map((p) => html`<option value="${p.id}">${ownWords(p, 'name')}</option>`)}</select></span>` : ''}
      <button type="button" class="btn" data-act="new-host">${adds(t('sev.cohost_new'))}</button></div>
    ${chosen.length ? html`${fieldView({ name: 'cohost_intro', label: t('sev.cohost_intro'), type: 'select', required: true, options: Object.keys(INTRO).map((k) => ({ value: k, label: t(INTRO[k], { shop: ownWords(getState().meta.shop, 'name') }) })) }, values.cohost_intro)}
      ${values.cohost_intro === 'own' ? html`<div class="pair">${fieldView({ name: 'cohost_words', label: t('sev.cohost_words'), required: true, help: t('sev.cohost_words_help') }, values.cohost_words)}
        ${fieldView({ name: 'cohost_words_bn', label: t('sev.cohost_words_bn'), required: true }, values.cohost_words_bn)}</div>` : ''}` : ''}</fieldset>`;
}

// A new event (its type's tasks, a repeat; its payment details start from
// Setup's) or an event's details. setup: the types, the saved partners and
// Setup's payment details (event_types.list).
async function editEvent(event, setup, onSaved) {
  const pay = event ? event.pay : setup.pay;
  const partners = [...setup.partners];
  const hosts = event ? [...event.cohost_ids] : [];
  const lists = await pageAt('/setup/partners');
  const active = setup.items.filter((x) => x.status === 'active' || (event && x.id === event.type_id));
  if (!active.length) return toast(t('sev.no_types'), 'error');
  let type = active.find((x) => x.id === (event ? event.type_id : active[0].id));
  const tasks = event ? [] : type.tasks.map((x) => ({ ...x }));
  let values = event ? { ...event, ...pay, capacity: event.capacity ? String(event.capacity) : '', price: event.price ? String(event.price) : '', pay_methods: pay.ways }
    : { ...pay, pay_methods: [pay.bkash_number && 'bkash', pay.bank_account_no && 'bank'].filter(Boolean), type_id: type.id, description: type.description, price: type.price ? String(type.price) : '', capacity: type.capacity ? String(type.capacity) : '', start: '17:00', end: '19:00', listed: true, repeat_count: '4', colour: getState().meta.shop.colour, cohost_intro: 'with' };
  const dialog = formDialog(event ? event.title : t('sev.add'), html`<div class="event-form"></div>`);
  const draw = () => {
    render(dialog.querySelector('.event-form'), formView({
      submit: t('common.save'), values,
      fields: [
        { name: 'type_id', label: t('sev.type'), type: 'select', required: true, options: active.map((x) => ({ value: x.id, label: x.name })) },
        { name: 'title', label: t('ev.title'), required: true, help: t('sev.title_help') },
        { name: 'description', label: t('sev.description'), type: 'textarea' },
        { name: 'blurb', label: t('sev.blurb'), help: t('sev.blurb_help') },
        { name: 'date', label: t('money.field.date'), type: 'date', required: true },
        { name: 'start', label: t('ev.start'), type: 'time', required: true },
        { name: 'end', label: t('ev.end'), type: 'time', required: true },
        { name: 'venue', label: t('sev.venue') },
        { group: t('sev.in_bangla'), help: t('sev.in_bangla_help'), fields: [{ name: 'title_bn', label: t('ev.title') }, { name: 'venue_bn', label: t('sev.venue') }, { name: 'description_bn', label: t('sev.description'), type: 'textarea' }, { name: 'blurb_bn', label: t('sev.blurb') }] },
        { name: 'capacity', label: t('sev.capacity'), inputmode: 'numeric', required: true, help: t('sev.capacity_help') },
        { name: 'price', label: t('sev.price'), inputmode: 'decimal', help: t('sev.price_help') },
        { name: 'listed', label: t('sev.listed'), type: 'checkbox', help: t('sev.listed_help') },
        { name: 'colour', label: t('sev.colour'), type: 'color', help: t('sev.colour_help') },
        payFields(),
        ...(event ? [] : [
          { name: 'publish', label: t('sev.publish_now'), type: 'checkbox' },
          { name: 'repeat_every', label: t('sev.repeat'), type: 'select', placeholder: t('sev.repeat_none'), options: [{ value: 'week', label: t('sev.repeat_week') }, { value: 'month', label: t('sev.repeat_month') }] },
          { name: 'repeat_count', label: t('sev.repeat_count'), inputmode: 'numeric', help: t('sev.repeat_help') },
        ]),
      ],
      extra: html`${cohostsEditor(hosts, partners, values, lists)}${event ? '' : tasksEditor(tasks)}`,
    }));
    const form = dialog.querySelector('form.form');
    lists.show(form);
    // How to pay is asked only for an event with a price.
    const priced = () => {
      form.querySelector('fieldset.panel').hidden = !(Number(latinDigits(form.elements.price.value)) > 0);
    };
    form.elements.price.addEventListener('input', priced);
    priced();
    // A type picked: its description, price, places and tasks.
    form.elements.type_id.addEventListener('change', () => {
      type = active.find((x) => x.id === form.elements.type_id.value);
      values = { ...typed(form), type_id: type.id, description: type.description, price: type.price ? String(type.price) : '', capacity: type.capacity ? String(type.capacity) : '' };
      tasks.splice(0, tasks.length, ...type.tasks.map((x) => ({ ...x })));
      draw();
    });
    bindForm(form, {
      schema: { blurb: SAVE.blurb, blurb_bn: SAVE.blurb_bn }, busyLabel: t('common.saving'),
      mapValues: (v) => ({
        id: event ? event.id : null, version: event ? event.version : null, type_id: v.type_id, title: v.title, description: v.description || null, title_bn: v.title_bn || null, venue_bn: v.venue_bn || null, description_bn: v.description_bn || null,
        blurb: v.blurb || null, blurb_bn: v.blurb_bn || null, date: v.date, start: v.start, end: v.end,
        venue: v.venue || null, capacity: num(v.capacity), price: num(v.price), listed: Boolean(v.listed), colour: v.colour, pay_methods: v.pay_methods.map((method) => ({ method })),
        ...Object.fromEntries(PAY_DETAILS.map((name) => [name, v[name] || null])),
        cohosts: hosts.map((id) => ({ id })), cohost_intro: v.cohost_intro || null, cohost_words: v.cohost_words || null, cohost_words_bn: v.cohost_words_bn || null,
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
  const redraw = () => {
    values = { ...values, ...typed(dialog.querySelector('form')) };
    draw();
  };
  withTasks(dialog, tasks, redraw);
  // Co-hosts: one picked, one taken out, a new partner (kept in Setup's
  // list too), or another way to introduce them.
  dialog.addEventListener('change', (e) => {
    if (e.target.name === 'host_pick' && e.target.value) hosts.push(e.target.value);
    if (e.target.name === 'host_pick' || e.target.name === 'cohost_intro') redraw();
  });
  dialog.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act="drop-host"], [data-act="new-host"]');
    if (!act) return;
    if (act.dataset.act === 'new-host') {
      lists.add((p) => {
        partners.push(p);
        hosts.push(p.id);
        redraw();
      });
    } else {
      hosts.splice(hosts.indexOf(act.dataset.id), 1);
      redraw();
    }
  });
  draw();
  return null;
}

export const shopEventsPage = {
  path: '/shop-events',
  title: 'nav.shop_events',
  // The event form, for the event's own page.
  edit: editEvent,
  mount(el, { query }) {
    const tabs = Object.keys(TABS).filter((k) => (k === 'participants' ? can('customers.view') : k === 'types' ? can('events.manage') : true));
    let tab = tabs.includes(query.tab) ? query.tab : 'upcoming';
    let setup = { items: [] };
    let list = null;
    const bar = () => html`<nav class="tabs">${tabs.map((k) => html`<button type="button" class="tab-link ${k === tab ? 'is-current' : ''}" data-tab="${k}" aria-pressed="${k === tab}">${t(TABS[k])}</button>`)}</nav>`;
    render(el, html`<div class="tab-slot">${bar()}</div><div class="body-slot"></div>`);
    const slot = el.querySelector('.body-slot');
    async function loadTypes() {
      if (can('events.manage')) setup = (await read('event_types.list')).data;
    }
    function drawTypes() {
      render(slot, html`<div class="list-bar"><button type="button" class="btn btn-primary" data-act="add-type">${adds(t('sev.add_type'))}</button></div>
        ${setup.items.length ? html`<ul class="moves">${setup.items.map((x) => html`<li><button type="button" class="link-btn" data-act="edit-type" data-id="${x.id}"><strong>${x.name}</strong></button>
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
            { label: t('sev.events_count'), cell: (p) => count(p.events), kind: 'num' },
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
          <a class="btn" href="#/event-print">${t('qr.button')}</a>
          ${can('events.manage') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${adds(t('sev.add'))}</button>` : ''}`,
        columns: [
          { label: t('money.field.date'), cell: (e) => html`${dateShort(e.date)}<br><span class="muted">${hours(e.start, e.end)}</span>`, kind: 'nowrap' },
          { label: t('ev.title'), cell: (e) => html`<strong>${e.title}</strong><br><span class="muted">${e.type}</span>` },
          { label: t('sev.price'), cell: (e) => (e.price ? money(e.price) : t('sev.free')), kind: 'nowrap' },
          { label: t('sev.places'), cell: (e) => (e.capacity ? t('sev.taken_of', { taken: e.taken, capacity: e.capacity }) : e.taken), kind: 'nowrap' },
          { label: t('money.field.state'), cell: (e) => chip(t(STATUS[e.status][0]), STATUS[e.status][1]) },
        ],
        onRow: (e) => {
          location.hash = `#/shop-event?id=${e.id}`;
        },
        onTool: () => loadTypes().then(() => editEvent(null, setup, (id) => {
          location.hash = `#/shop-event?id=${id}`;
        })).catch((err) => toast(errorText(err), 'error')),
      });
      return null;
    }
    mount();
    const off = on(el, 'click', {
      'add-type': () => editType(null, () => loadTypes().then(drawTypes)),
      'edit-type': (e, btn) => editType(setup.items.find((x) => x.id === btn.dataset.id), () => loadTypes().then(drawTypes)),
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
