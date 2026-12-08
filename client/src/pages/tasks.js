// Tasks: my tasks (overdue, today, the days ahead, done this week), tasks
// waiting for my check, everyone's tasks for a date, giving a task (to a
// person or a role), and the repeating tasks. A button for each type of
// task and "Sort by" above them (ui/types.js); earlier tasks are paged by
// the server, which filters and orders them.

import { keepInAddress } from '../core/router.js';
import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox, staleNotice } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { clock, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { PRIORITIES, TASK_LINKS, TASK_ROLES, taskFamily } from '../../../shared/tasks/tasks.js';
import { LIST_SORTS } from '../../../shared/lists/order.js';
import { familyTypes, onTypes, typedRows } from '../ui/types.js';
import { ROLE_ANYONE, openTask, shortDate, whoText } from './task-view.js';
import { STATUS, hasOwn, isOwner, loadUnsent, taskActions, taskItem, textDialog } from './tasks-common.js';

const HISTORY = { done: 'tasks.history.done', given: 'tasks.history.given', team: 'tasks.history.team' };
const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];

// "Given to": a person, or anyone of a role. Sent as staff_id or role.
// lists: {staff, positions, teams} from the server.
// Only an owner gives a task to an owner.
const whoOptions = (lists) => [
  ...lists.staff.map((s) => ({ value: `staff:${s.id}`, label: s.name })),
  ...(isOwner() ? lists.owners.map((u) => ({ value: `user:${u.id}`, label: u.name })) : []),
  ...TASK_ROLES.filter((r) => r !== 'owner' || isOwner()).map((r) => ({ value: `role:${r}`, label: t(ROLE_ANYONE[r]) })),
  ...lists.positions.map((p) => ({ value: `position:${p}`, label: t('tasks.anyone_in', { group: p }) })),
  ...lists.teams.filter((x) => x.status === 'active').map((x) => ({ value: `team:${x.id}`, label: t('tasks.anyone_in', { group: x.name }) })),
];
const whoValue = (x) => {
  if (x.staff_id) return `staff:${x.staff_id}`;
  if (x.user_id) return `user:${x.user_id}`;
  if (x.role) return `role:${x.role}`;
  return x.position ? `position:${x.position}` : `team:${x.team_id}`;
};
const PRIORITY_LABEL = { low: 'tasks.priority.low', normal: 'tasks.priority.normal', high: 'tasks.priority.high', urgent: 'tasks.priority.urgent' };
const priorityField = () => ({ name: 'priority', label: t('tasks.priority'), type: 'select', options: Object.keys(PRIORITY_LABEL).map((p) => ({ value: p, label: t(PRIORITY_LABEL[p]) })) });
const WHO = { who: { type: 'text', required: true } };
function fromWho(who) {
  const at = who.indexOf(':');
  const kind = who.slice(0, at);
  const value = who.slice(at + 1);
  const pick = (k) => (kind === k ? value : null);
  return { staff_id: pick('staff'), user_id: pick('user'), role: pick('role'), position: pick('position'), team_id: pick('team') };
}

// The checklist and evidence fields of the give and repeating-task forms.
const CHECK_ROWS = 5;
const CHECK_TYPES = { check: 'tasks.check.check', number: 'tasks.check.number', text: 'tasks.check.text', photo: 'tasks.check.photo' };
function doingFields() {
  const rows = [];
  for (let i = 0; i < CHECK_ROWS; i++) {
    rows.push(
      { name: `c_label_${i}`, label: t('tasks.check_item', { n: i + 1 }), help: i ? '' : t('tasks.checklist_help') },
      { name: `c_type_${i}`, label: t('tasks.check_type'), type: 'select', options: Object.keys(CHECK_TYPES).map((k) => ({ value: k, label: t(CHECK_TYPES[k]) })) },
      { name: `c_req_${i}`, label: t('tasks.check_required'), type: 'checkbox' },
    );
  }
  return [
    ...rows,
    { name: 'needs_check', label: t('tasks.needs_check'), type: 'checkbox', help: t('tasks.needs_check_help') },
    { name: 'evidence_before', label: t('tasks.evidence_before'), type: 'checkbox' },
    { name: 'evidence_after', label: t('tasks.evidence_after'), type: 'checkbox' },
    { name: 'evidence_note', label: t('tasks.evidence_note'), type: 'checkbox' },
  ];
}
// checkDefault: whether a new task needs checking (the setting).
function doingValues(x, checkDefault) {
  const values = {
    evidence_before: Boolean(x && x.evidence.before), evidence_after: Boolean(x && x.evidence.after), evidence_note: Boolean(x && x.evidence.note),
    needs_check: x ? x.needs_check : checkDefault,
  };
  for (let i = 0; i < CHECK_ROWS; i++) values[`c_type_${i}`] = 'check';
  (x ? x.checklist : []).forEach((c, i) => {
    values[`c_label_${i}`] = c.label;
    values[`c_type_${i}`] = c.type;
    values[`c_req_${i}`] = c.required;
  });
  return values;
}
function doingPayload(v) {
  const checklist = [];
  for (let i = 0; i < CHECK_ROWS; i++) if (v[`c_label_${i}`]) checklist.push({ label: v[`c_label_${i}`], type: v[`c_type_${i}`], required: v[`c_req_${i}`] });
  return { checklist, evidence_before: v.evidence_before, evidence_after: v.evidence_after, evidence_note: v.evidence_note, needs_check: v.needs_check };
}

const linkOptions = () => [{ value: '', label: t('tasks.link.none') }, ...Object.keys(TASK_LINKS).map((k) => ({ value: k, label: t(TASK_LINKS[k].label) }))];

function giveTask(lists, onDone) {
  const dialog = formDialog(t('tasks.give'), formView({
    submit: t('common.save'),
    values: { due_date: today(), priority: 'normal', ...doingValues(null, lists.check_default) },
    fields: [
      { name: 'title', label: t('tasks.title'), required: true },
      { name: 'details', label: t('tasks.details'), type: 'textarea' },
      { name: 'who', label: t('tasks.who'), type: 'select', required: true, placeholder: t('money.choose'), options: whoOptions(lists) },
      { name: 'each', label: t('tasks.each'), type: 'checkbox', help: t('tasks.each_help') },
      priorityField(),
      { name: 'due_date', label: t('tasks.due_date'), type: 'date', required: true },
      { name: 'due_time', label: t('tasks.due_time'), type: 'time' },
      { name: 'link', label: t('tasks.link'), type: 'select', options: linkOptions(), help: t('tasks.link_help') },
      ...doingFields(),
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: { ...ACTIONS['tasks.create'].schema, ...WHO },
    busyLabel: t('common.saving'),
    mapValues: (v) => ({
      title: v.title, details: v.details, who: v.who, ...fromWho(v.who), each: v.each, priority: v.priority, due_date: v.due_date,
      due_time: v.due_time || null, link: v.link || null, ...doingPayload(v),
    }),
    onSubmit: ({ who, ...v }) => write('tasks.create', v),
    onSaved: () => {
      dialog.close();
      toast(t('tasks.given'));
      onDone();
    },
  });
}

function moveTask(task, staff, onDone) {
  const dialog = formDialog(t('tasks.move'), formView({
    submit: t('common.save'),
    values: { staff_id: task.staff_id, due_date: task.due_date },
    fields: [
      { name: 'staff_id', label: t('tasks.who'), type: 'select', required: true, options: staff.map((s) => ({ value: s.id, label: s.name })) },
      { name: 'due_date', label: t('tasks.due_date'), type: 'date', required: true },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['tasks.reassign'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: task.id }),
    onSubmit: (v) => write('tasks.reassign', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

// A task's facts for the type tabs and "Sort by" (ui/types.js): its
// type is what it opens; overdue ones are the most urgent, then by priority.
const taskFacts = (x) => ({
  type: taskFamily(x.link), urgent: (x.overdue ? PRIORITIES.length : 0) + PRIORITIES.indexOf(x.priority),
  due: `${x.due_date} ${x.due_time || ''}`, person: x.staff_name || x.team || x.role,
});

// tools: the box's own date and buttons, beside its heading.
function section(title, items, opts, empty, tools = '') {
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${title}</h2>${tools}</div>
    ${items.length ? html`<ul class="waiting-list">${items.map((x) => taskItem(x, opts))}</ul>` : emptyState(empty)}</section>`;
}

export const tasksPage = {
  path: '/tasks',
  title: 'nav.tasks',
  perm: 'tasks.view_all|self.staff',
  mount(page, { query }) {
    let date = query.date || today();
    let mine = null;
    let all = null;
    // Earlier tasks, paged and searched: done, given by me, and teams'.
    let which = HISTORY[query.which] ? query.which : 'done';
    let history = null;
    // Opened from the + menu: the give-a-task form opens once the lists are here.
    let giving = query.give === '1' && can('tasks.create');
    // From Home's counts: only the shop's open tasks of today, or the overdue ones.
    const SHOWN = {
      open: ['home.shop_tasks_open', (x) => x.status === 'open' && x.due_date === date],
      overdue: ['home.shop_tasks_overdue', (x) => x.status === 'open' && x.due_date < date],
    };
    const shown = SHOWN[query.show];
    // From Search: the task to open once the lists are here.
    let wanted = query.task;
    const bar = () => html`<nav class="tabs">${Object.keys(HISTORY).map((k) => html`<button type="button" class="tab-link ${k === which ? 'is-current' : ''}" data-which="${k}" aria-pressed="${k === which}">${t(HISTORY[k])}</button>`)}</nav>`;
    render(page, html`<div class="tasks-main"></div>
      <section class="panel"><h2 class="section-title">${t('tasks.history')}</h2><div class="tab-slot">${bar()}</div><div class="history-slot"></div></section>`);
    const el = page.querySelector('.tasks-main');
    const mountHistory = () => {
      if (history) history.destroy();
      history = mountList(page.querySelector('.history-slot'), {
        key: `tasks-${which}`,
        action: 'tasks.history',
        area: 'hr',
        fixed: { which },
        searchLabel: t('tasks.search'),
        empty: t('common.empty'),
        emptySearch: t('list.no_match'),
        types: familyTypes(),
        typeOf: (x) => taskFamily(x.link),
        sorts: LIST_SORTS.task_history,
        columns: [
          { label: t('money.field.date'), cell: (x) => shortDate(x.due_date), kind: 'nowrap' },
          { label: t('tasks.title'), cell: (x) => x.title },
          { label: t('users.name'), cell: (x) => x.staff_name || x.team || '', kind: 'nowrap' },
          { label: t('users.status'), cell: (x) => (STATUS[x.status] ? chip(t(STATUS[x.status][0]), STATUS[x.status][1]) : '') },
        ],
        onRow: (x) => openTask(x, { onDone: () => history.reload() }),
      });
    };
    mountHistory();
    const onTab = (e) => {
      const btn = e.target.closest('[data-which]');
      if (!btn) return;
      which = btn.dataset.which;
      keepInAddress('which', which);
      render(page.querySelector('.tab-slot'), bar());
      mountHistory();
    };
    page.querySelector('.tab-slot').addEventListener('click', onTab);
    // One bar for every box: the types of all the tasks here, and the order.
    function draw() {
      const own = mine ? mine.data.items : [];
      const every = [...new Map([...own, ...(all ? [...all.to_check, ...all.items] : [])].map((x) => [x.id, x])).values()];
      const { bar: typeBar, pick } = typedRows('tasks', every, { types: familyTypes(), sorts: LIST_SORTS.tasks, of: taskFacts });
      const toCheck = all ? pick(all.to_check) : [];
      render(el, html`${mine ? staleNotice(mine.cachedAt) : ''}${typeBar}
        ${toCheck.length ? section(t('tasks.to_check', { count: all.to_check.length }), toCheck, { who: true, check: true }) : ''}
        ${mine ? section(t('tasks.mine'), pick(own.filter((x) => x.status === 'open')), { mine: true }, t('tasks.none_open')) : ''}
        ${all ? section(shown ? t(shown[0], { count: all.items.filter(shown[1]).length }) : t('tasks.everyone', { date: shortDate(date) }), pick(shown ? all.items.filter(shown[1]) : all.items), { who: true, manage: can('tasks.manage') }, t('tasks.none_day'), html`<div class="list-bar">
          ${shown ? html`<a href="#/tasks">${t('home.see_all', { count: all.items.length })}</a>` : ''}
          <label class="field-inline">${t('money.field.date')} <input type="date" data-role="date" value="${date}"></label>
          ${can('tasks.create') ? html`<button type="button" class="btn btn-primary" data-act="give">${adds(t('tasks.give'))}</button>` : ''}</div>`) : ''}
        ${mine ? section(t('tasks.recent'), pick(own.filter((x) => x.status !== 'open')), {}, t('tasks.none_recent')) : ''}`);
    }
    async function load() {
      try {
        const [m, a] = await Promise.all([
          hasOwn() ? read('tasks.mine') : null,
          can('tasks.view_all') ? read('tasks.list', { date }).then((r) => r.data) : null,
          loadUnsent(),
        ]);
        mine = m;
        all = a;
        draw();
        const asked = wanted && find(wanted);
        wanted = '';
        if (asked) openTask(asked, { onDone: load });
        if (giving && all) {
          giving = false;
          keepInAddress('give', '');
          giveTask(all, load);
        }
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const find = (id) => [...(mine ? mine.data.items : []), ...(all ? [...all.items, ...all.to_check] : [])].find((x) => x.id === id);
    const offClick = on(el, 'click', {
      ...taskActions(find, load),
      give: () => giveTask(all, load),
      allow: (e, btn) => textDialog({
        title: t('tasks.allow'), label: t('tasks.allow_reason'), action: 'tasks.allow', payload: { id: btn.dataset.id }, field: 'reason',
        onDone: load, done: t('tasks.allowed'),
      }),
      move: (e, btn) => moveTask(find(btn.dataset.id), all.staff, load),
      cancel: (e, btn) => textDialog({
        title: t('tasks.cancel'), label: t('hr.fix_reason'), action: 'tasks.cancel', payload: { id: btn.dataset.id }, field: 'reason',
        onDone: load, done: t('tasks.cancelled'),
      }),
    });
    const onDate = (e) => {
      if (e.target.dataset.role !== 'date' || !e.target.value) return;
      date = e.target.value;
      load();
    };
    el.addEventListener('change', onDate);
    const offArea = onArea('hr', load);
    const offTypes = onTypes(el, draw);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
      offTypes();
      el.removeEventListener('change', onDate);
      history.destroy();
    };
  },
};

function repeatText(tpl) {
  const days = tpl.days.map((d) => t(WEEKDAYS[d])).join(', ');
  switch (tpl.repeat) {
    case 'daily': return t('tasks.repeat.daily');
    case 'weekdays': return t('tasks.repeat.weekdays');
    case 'every_n_weeks': return t('tasks.repeat.every_n_weeks_on', { n: tpl.every, days });
    case 'every_n_days': return t('tasks.repeat.every_n_days_on', { n: tpl.every });
    case 'weekly': return t('tasks.repeat.weekly_on', { days });
    case 'fortnightly': return t('tasks.repeat.fortnightly_on', { days });
    case 'monthly': return t('tasks.repeat.monthly_on', { day: tpl.day_of_month });
    case 'every_n_months': return t('tasks.repeat.every_n_months_on', { n: tpl.every, day: tpl.day_of_month });
    case 'monthly_last': return t('tasks.repeat.monthly_last');
    default: return t('tasks.repeat.dates_on', { count: tpl.dates.length });
  }
}
const REPEAT_OPTIONS = ['daily', 'weekdays', 'every_n_days', 'weekly', 'fortnightly', 'every_n_weeks', 'monthly', 'every_n_months', 'monthly_last', 'dates'];
const REPEAT_LABEL = {
  daily: 'tasks.repeat.daily', weekdays: 'tasks.repeat.weekdays', every_n_days: 'tasks.repeat.every_n_days', weekly: 'tasks.repeat.weekly',
  fortnightly: 'tasks.repeat.fortnightly', every_n_weeks: 'tasks.repeat.every_n_weeks',
  monthly: 'tasks.repeat.monthly', every_n_months: 'tasks.repeat.every_n_months', monthly_last: 'tasks.repeat.monthly_last', dates: 'tasks.repeat.dates',
};

const TEMPLATE_STATUS = { active: ['users.active', 'ok'], paused: ['tasks.paused', 'warn'], ended: ['tasks.ended', 'muted'] };

function editTemplate(tpl, lists, onDone) {
  const values = tpl ? { ...tpl, who: whoValue(tpl), day_of_month: tpl.day_of_month ? String(tpl.day_of_month) : '', every: tpl.every ? String(tpl.every) : '', dates: tpl.dates.join(', ') }
    : { repeat: 'daily', start_date: today(), status: 'active', priority: 'normal' };
  Object.assign(values, doingValues(tpl, lists.check_default));
  if (tpl) for (const d of tpl.days) values[`day_${d}`] = true;
  const dialog = formDialog(tpl ? tpl.title : t('tasks.add_repeating'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'title', label: t('tasks.title'), required: true },
      { name: 'details', label: t('tasks.details'), type: 'textarea' },
      { name: 'who', label: t('tasks.who'), type: 'select', required: true, placeholder: t('money.choose'), options: whoOptions(lists) },
      { name: 'each', label: t('tasks.each'), type: 'checkbox', help: t('tasks.each_help') },
      priorityField(),
      { name: 'repeat', label: t('tasks.repeat'), type: 'select', required: true, options: REPEAT_OPTIONS.map((r) => ({ value: r, label: t(REPEAT_LABEL[r]) })) },
      { name: 'every', label: t('tasks.every'), inputmode: 'numeric' },
      { name: 'dates', label: t('tasks.dates'), help: t('tasks.dates_help') },
      ...WEEKDAYS.map((wd, day) => ({ name: `day_${day}`, label: t(wd), type: 'checkbox' })),
      { name: 'day_of_month', label: t('tasks.day_of_month'), inputmode: 'numeric', help: t('tasks.day_of_month_help') },
      { name: 'due_time', label: t('tasks.due_time'), type: 'time' },
      { name: 'link', label: t('tasks.link'), type: 'select', options: linkOptions(), help: t('tasks.link_help') },
      ...doingFields(),
      { name: 'start_date', label: t('tasks.start_date'), type: 'date', required: true },
      { name: 'end_date', label: t('tasks.end_date'), type: 'date' },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: Object.keys(TEMPLATE_STATUS).map((k) => ({ value: k, label: t(TEMPLATE_STATUS[k][0]) })), help: t('tasks.status_help') },
    ],
  }));
  const form = dialog.querySelector('form.form');
  // Only the fields of the chosen repeat are shown.
  const showRepeat = () => {
    const repeat = form.elements.repeat.value;
    const show = (name, on) => { form.elements[name].closest('.field').hidden = !on; };
    for (let d = 0; d < 7; d++) show(`day_${d}`, ['weekly', 'fortnightly', 'every_n_weeks'].includes(repeat));
    show('day_of_month', repeat === 'monthly' || repeat === 'every_n_months');
    show('every', ['every_n_days', 'every_n_weeks', 'every_n_months'].includes(repeat));
    show('dates', repeat === 'dates');
  };
  form.elements.repeat.addEventListener('change', showRepeat);
  showRepeat();
  bindForm(form, {
    schema: { ...ACTIONS['tasks.template.save'].schema, ...WHO },
    busyLabel: t('common.saving'),
    mapValues: (v) => ({
      id: tpl ? tpl.id : null, version: tpl ? tpl.version : null, title: v.title, details: v.details, ...fromWho(v.who), who: v.who, each: v.each,
      priority: v.priority, repeat: v.repeat, every: v.every || null,
      days: WEEKDAYS.map((wd, day) => day).filter((day) => v[`day_${day}`]).map((day) => ({ day })),
      dates: (v.dates || '').split(/[,\s]+/).filter(Boolean).map((date) => ({ date })),
      day_of_month: v.day_of_month || null, due_time: v.due_time || null, link: v.link || null, ...doingPayload(v),
      start_date: v.start_date, end_date: v.end_date || null, status: v.status,
    }),
    onSubmit: ({ who, ...v }) => write('tasks.template.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

// Teams: named groups of people tasks can be given to.
function teamsView(data) {
  const names = new Map(data.staff.map((s) => [s.id, s.name]));
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('tasks.teams')}</h2>
    <button type="button" class="btn btn-small" data-act="team">${adds(t('tasks.add_team'), true)}</button></div>
    ${data.teams.length ? html`<ul class="punches">${data.teams.map((x) => html`<li class="punch">
      <span><strong>${x.name}</strong> <span class="muted">${x.members.map((id) => names.get(id) || '').filter(Boolean).join(', ')}</span></span>
      ${x.status === 'active' ? '' : chip(t('users.inactive'), 'muted')}
      <button type="button" class="btn btn-small" data-act="team" data-id="${x.id}">${t('common.edit')}</button></li>`)}</ul>` : emptyState(t('tasks.no_teams'))}</section>`;
}

function editTeam(team, staff, onDone) {
  const values = team ? { name: team.name, status: team.status } : { status: 'active' };
  if (team) for (const id of team.members) values[`m_${id}`] = true;
  const dialog = formDialog(team ? team.name : t('tasks.add_team'), formView({
    submit: t('common.save'),
    values,
    fields: [
      { name: 'name', label: t('users.name'), required: true },
      ...staff.map((s) => ({ name: `m_${s.id}`, label: s.name, type: 'checkbox' })),
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }] },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['tasks.team.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ id: team ? team.id : null, version: team ? team.version : null, name: v.name, status: v.status, members: staff.filter((s) => v[`m_${s.id}`]).map((s) => ({ id: s.id })) }),
    onSubmit: (v) => write('tasks.team.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

export const repeatingTasksPage = {
  path: '/tasks/repeating',
  title: 'nav.tasks_repeating',
  perm: 'tasks.manage',
  mount(el) {
    let data = null;
    async function load() {
      try {
        data = (await read('tasks.templates')).data;
        render(el, html`<div class="list-bar"><button type="button" class="btn btn-primary" data-act="add">${adds(t('tasks.add_repeating'))}</button></div>
          <section class="panel">${data.items.length ? html`<ul class="punches">${data.items.map((x) => html`<li class="punch">
            <span><strong>${x.title}</strong> <span class="muted pairs"><span>${whoText(x)}</span><span>${repeatText(x)}</span>${x.due_time ? html`<span>${clock(x.due_time)}</span>` : ''}</span></span>
            ${chip(t(TEMPLATE_STATUS[x.status][0]), TEMPLATE_STATUS[x.status][1])}
            <button type="button" class="btn btn-small" data-act="edit" data-id="${x.id}">${t('common.edit')}</button></li>`)}</ul>` : emptyState(t('tasks.no_repeating'))}</section>
          ${teamsView(data)}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', {
      add: () => editTemplate(null, data, load),
      edit: (e, btn) => editTemplate(data.items.find((x) => x.id === btn.dataset.id), data, load),
      team: (e, btn) => editTeam(btn.dataset.id ? data.teams.find((x) => x.id === btn.dataset.id) : null, data.staff, load),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return offClick;
  },
};
