// Tasks: my tasks (overdue, today, the days ahead, done this week), tasks
// waiting for my check, everyone's tasks for a date, giving a task (to a
// person or a role), and the repeating tasks. Doing a task works offline:
// it is kept on the phone and sent when online.

import { keepInAddress } from '../core/router.js';
import { html, on, render } from '../ui/html.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox, facts, staleNotice } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { queueItems, read, write } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { onArea } from '../core/live.js';
import { clock, dateShort, dateShortTime, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { TASK_LINKS, TASK_ROLES } from '../../../shared/tasks/tasks.js';
import { shrinkPhoto, toBase64 } from '../ui/files.js';
import { ROLE_ANYONE, openTask, shortDate, whenText, whoText } from './task-view.js';

const STATUS = {
  open: null,
  to_check: ['tasks.status.to_check', 'warn'],
  done: ['tasks.status.done', 'ok'],
  not_done: ['tasks.status.not_done', 'danger'],
  skipped: ['tasks.status.skipped', 'muted'],
};
const HISTORY = { done: 'tasks.history.done', given: 'tasks.history.given', team: 'tasks.history.team' };
const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
const isOwner = () => getState().meta.user.level >= 3;
// People with their own tasks: staff (by their record) and owners.
const hasOwn = () => can('self.staff') || isOwner();

const PRIORITY = { low: ['tasks.priority.low', 'muted'], normal: null, high: ['tasks.priority.high', 'warn'], urgent: ['tasks.priority.urgent', 'danger'] };

// Tasks marked done or started on this phone, not sent yet: id → action.
let unsent = new Map();
export async function loadUnsent() {
  unsent = new Map((await queueItems()).filter((i) => i.action === 'tasks.complete' || i.action === 'tasks.start').map((i) => [i.payload.id, i.action]));
}

// One task. mine: the person's own (they can do it); manage: managers'
// buttons to move, cancel or allow it without its record; check: buttons to
// check it; brief (Home): only its one main button, the rest being a tap
// on its name away.
export function taskItem(task, { mine = false, manage = false, who = false, check = false, brief = false } = {}) {
  const link = task.link ? TASK_LINKS[task.link] : null;
  // Done by saving on its own screen: that screen is the task's one main
  // button (no separate Done, unless a manager allowed it without).
  const screen = Boolean(link && task.status === 'open' && can(link.perm) && mine && !task.override_reason);
  const status = STATUS[task.status];
  const open = task.status === 'open';
  const evidence = task.evidence || {};
  // Waiting to send: the button it was done with is not offered again.
  const sent = unsent.get(task.id);
  return html`<li class="task ${task.overdue ? 'is-overdue' : ''}">
    <span><button type="button" class="link-btn" data-act="view" data-id="${task.id}"><strong>${task.title}</strong></button></span>
    <span class="task-state">${who || (mine && !task.staff_id) ? html`<span class="muted">${t('tasks.for_who', { who: whoText(task) })}</span>` : ''}<span class="muted">${t('tasks.due_when', { when: whenText(task) })}</span>
      ${task.moved_from ? html`<span class="muted">${t('tasks.moved_from', { date: shortDate(task.moved_from) })}</span>` : ''}
      ${status ? chip(t(status[0]), status[1]) : ''}
      ${open && task.started_at ? chip(t('tasks.in_progress', { name: task.started_by }), 'warn') : ''}
      ${open && sent ? chip(t('tasks.waiting_send'), 'warn') : ''}
      ${task.guide.length ? chip(t('tasks.has_guide'), 'muted') : ''}
      ${open && (evidence.before || evidence.after) ? chip(t('tasks.needs_photo'), 'muted') : ''}
      ${open && task.checklist.length ? chip(t('tasks.has_checklist'), 'muted') : ''}
      ${PRIORITY[task.priority] ? chip(t(PRIORITY[task.priority][0]), PRIORITY[task.priority][1]) : ''}
      ${task.overdue ? chip(t('tasks.overdue'), 'danger') : ''}
      ${task.move_flag === 'no_day' && open ? chip(t('tasks.no_earlier_day'), 'warn') : ''}</span>
    ${task.details ? facts(task.details) : ''}
    ${task.note ? html`<span class="muted">${t('hr.note', { note: task.note })}</span>` : ''}
    ${task.check_note ? html`<span class="muted">${t('tasks.check_note', { note: task.check_note })}</span>` : ''}
    ${link && open && !task.override_reason && !brief ? html`<span class="muted">${t('tasks.needs_record', { what: t(link.label) })}</span>` : ''}
    ${task.override_reason ? html`<span class="muted">${t('tasks.allowed_note', { note: task.override_reason })}</span>` : ''}
    ${task.skip_reason ? html`<span class="muted">${t('tasks.skip_note', { note: task.skip_reason === 'leave' ? t('tasks.skip_leave') : task.skip_reason === 'off' ? t('tasks.skip_off') : task.skip_reason })}</span>` : ''}
    ${task.comments.length ? html`<details class="comments"><summary>${t('tasks.comments', { count: task.comments.length })}</summary>
      <ul>${task.comments.map((c) => html`<li><strong>${c.name}</strong> <span class="muted">${dateShortTime(c.at)}</span><br>${c.text}</li>`)}</ul></details>` : ''}
    <span class="check-actions">
      ${check ? html`<button type="button" class="btn btn-small btn-primary" data-act="check" data-id="${task.id}">${t('tasks.check_it')}</button>` : ''}
      ${screen ? html`<a class="btn btn-small btn-primary" data-act="open-task" data-id="${task.id}" href="#${link.path}${link.path.includes('?') ? '&' : '?'}task=${task.id}">${t(link.label)}</a>` : ''}
      ${mine && open && !screen && sent !== 'tasks.complete' ? html`<button type="button" class="btn btn-small btn-primary" data-act="done" data-id="${task.id}">${t('tasks.done')}</button>` : ''}
      ${!brief && mine && open && !screen && !task.started_at && !sent ? html`<button type="button" class="btn btn-small" data-act="start" data-id="${task.id}">${t('tasks.start')}</button>` : ''}
      ${!brief && (mine || can('tasks.view_all')) ? html`<button type="button" class="btn btn-small" data-act="comment" data-id="${task.id}">${t('tasks.comment')}</button>` : ''}
      ${manage && open && link && !task.override_reason ? html`<button type="button" class="btn btn-small" data-act="allow" data-id="${task.id}">${t('tasks.allow')}</button>` : ''}
      ${manage && open ? html`<button type="button" class="btn btn-small" data-act="move" data-id="${task.id}">${t('tasks.move')}</button>` : ''}
      ${!brief && mine && open ? html`<button type="button" class="btn btn-small" data-act="not-done" data-id="${task.id}">${t('tasks.not_done')}</button>` : ''}
      ${manage && open ? html`<button type="button" class="btn btn-small btn-danger-quiet" data-act="cancel" data-id="${task.id}">${t('tasks.cancel')}</button>` : ''}
    </span>
  </li>`;
}

function textDialog({ title, label, action, payload, field, onDone, done }) {
  const dialog = formDialog(title, formView({ submit: title, fields: [{ name: field, label, type: 'textarea', required: true }] }));
  bindForm(dialog.querySelector('form.form'), {
    schema: { [field]: ACTIONS[action].schema[field] },
    busyLabel: t('common.saving'),
    onSubmit: (v) => write(action, { ...payload, [field]: v[field] }, { label: title }),
    onSaved: (reply) => {
      dialog.close();
      toast(reply.status === 'queued' ? t('tasks.queued') : done);
      onDone();
    },
  });
}

function doneToast(reply) {
  if (reply.status === 'queued') toast(t('tasks.queued'));
  else toast(t(reply.data.status === 'to_check' ? 'tasks.sent_for_check' : 'tasks.marked_done'));
}

// A photo field: each photo is made smaller and sent as soon as it is
// taken; up to PHOTOS_PER_SLOT, each removable until the task is done.
const PHOTOS_PER_SLOT = 5;

function photoField(slot, label, files, required) {
  return html`<div class="field" data-photos="${slot}"><label for="ph-${slot}">${label}${required ? '' : html` <span class="muted">${t('form.optional')}</span>`}</label>
    <ul class="photo-list">${files.map((f, i) => html`<li>${t('tasks.photo_n', { n: i + 1 })} <button type="button" class="btn btn-small" data-act="photo-remove" data-file="${f.file_id}">${t('tasks.remove')}</button></li>`)}</ul>
    ${files.length < PHOTOS_PER_SLOT ? html`<input id="ph-${slot}" type="file" accept="image/*" capture="environment" data-slot="${slot}" aria-describedby="ph-${slot}-state">` : ''}
    <p class="help" id="ph-${slot}-state"></p>
    <p class="field-error" id="f-${['before', 'after', 'receipt'].includes(slot) ? slot : `answers.${slot}`}-err"></p></div>`;
}

// Doing a task with a checklist, evidence or a linked record: the record it
// was done with (if not already tied), the receipt, the answers, the
// photos (sent when chosen), and the note.
async function doTask(task, onDone) {
  const files = task.files.slice();
  const of = (slot) => files.filter((f) => f.slot === slot);
  let records = { items: [], receipt: false };
  if (task.link) {
    try {
      records = (await read('tasks.records', { id: task.id })).data;
    } catch (err) {
      toast(errorText(err), 'error');
      return;
    }
  }
  const recordLabel = (r) => [dateShort(`${r.date}T06:00:00Z`), r.amount === null ? '' : money(r.amount), r.note].filter(Boolean).join(' · ');
  const fields = [];
  if (task.link && !task.record_id && !task.override_reason) {
    fields.push({
      name: 'record_id', label: t('tasks.record'), type: 'select', required: true, placeholder: t('money.choose'),
      options: records.items.map((r) => ({ value: r.id, label: recordLabel(r) })), help: records.items.length ? t('tasks.record_help') : t('tasks.record_none'),
    });
  }
  fields.push(...task.checklist.filter((c) => c.type !== 'photo').map((c) => ({
    name: `answers.${c.id}`, label: c.unit ? `${c.label} (${c.unit})` : c.label, required: c.required,
    ...(c.type === 'check' ? { type: 'checkbox' } : c.type === 'number' ? { inputmode: 'decimal' } : {}),
  })));
  fields.push({ name: 'note', label: t('tasks.note'), type: 'textarea', required: Boolean(task.evidence.note) });
  const slots = [
    ...(records.receipt ? [['receipt', t('tasks.receipt'), true]] : []),
    ...task.checklist.filter((c) => c.type === 'photo').map((c) => [c.id, c.label, c.required]),
    ...(task.evidence.before ? [['before', t('tasks.photo_before'), true]] : []),
    ...(task.evidence.after ? [['after', t('tasks.photo_after'), true]] : []),
  ];
  const photos = html`<div data-role="photos">${slots.map(([slot, label, req]) => photoField(slot, label, of(slot), req))}</div>`;
  const values = {};
  for (const c of task.checklist) values[`answers.${c.id}`] = c.type === 'check' ? task.answers[c.id] === 'yes' : task.answers[c.id] || '';
  const dialog = formDialog(task.title, formView({ submit: t('tasks.done'), values, fields, extra: photos }));
  const form = dialog.querySelector('form.form');
  const redrawSlot = (slot) => {
    const [, label, req] = slots.find((x) => x[0] === slot);
    form.querySelector(`[data-photos="${slot}"]`).outerHTML = photoField(slot, label, of(slot), req).text;
  };
  form.addEventListener('change', async (e) => {
    const input = e.target;
    if (!input.dataset.slot || !input.files[0]) return;
    const slot = input.dataset.slot;
    const state = form.querySelector(`#ph-${slot}-state`);
    state.textContent = t('tasks.photo_sending');
    try {
      const photo = await shrinkPhoto(input.files[0]);
      const reply = await write('tasks.attach', { id: task.id, slot, name: 'photo.jpg', mime: 'image/jpeg', data: toBase64(photo.bytes) }, { label: task.title });
      if (reply.status !== 'saved') {
        state.textContent = t(errorMessageId(reply.error ? reply.error.code : 'NETWORK'), reply.error ? reply.error.params : {});
        return;
      }
      files.push({ slot, file_id: reply.data.file_id });
      redrawSlot(slot);
    } catch (err) {
      state.textContent = errorText(err);
    }
  });
  form.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act="photo-remove"]');
    if (!btn) return;
    btn.disabled = true;
    const reply = await write('tasks.photo.remove', { id: task.id, file_id: btn.dataset.file }).catch(() => null);
    if (!reply || reply.status !== 'saved') {
      btn.disabled = false;
      return;
    }
    const gone = files.findIndex((f) => f.file_id === btn.dataset.file);
    const { slot } = files[gone];
    files.splice(gone, 1);
    redrawSlot(slot);
  });
  bindForm(form, {
    schema: { note: ACTIONS['tasks.complete'].schema.note },
    busyLabel: t('common.saving'),
    mapValues: (v) => ({
      id: task.id, note: v.note, record_id: v.record_id || null,
      answers: task.checklist.filter((c) => c.type !== 'photo').map((c) => ({ item: c.id, value: c.type === 'check' ? (v[`answers.${c.id}`] ? 'yes' : '') : v[`answers.${c.id}`] })),
    }),
    onSubmit: (v) => write('tasks.complete', v, { label: task.title }),
    onSaved: (reply) => {
      dialog.close();
      doneToast(reply);
      onDone();
    },
  });
}

// The buttons on a task, shared with Home.
export function taskActions(findTask, onDone) {
  return {
    view: (e, btn) => openTask(findTask(btn.dataset.id), { onDone }),
    check: (e, btn) => openTask(findTask(btn.dataset.id), { check: true, onDone }),
    // A task with its own screen starts when that screen is opened from it.
    'open-task': (e, btn) => {
      const task = findTask(btn.dataset.id);
      if (!task.started_at && !unsent.has(task.id)) tapWrite(btn, () => write('tasks.start', { id: task.id }, { label: task.title }));
    },
    start: (e, btn) => {
      const task = findTask(btn.dataset.id);
      tapWrite(btn, () => write('tasks.start', { id: task.id }, { label: task.title }), (reply) => {
        toast(reply.status === 'queued' ? t('tasks.queued') : t('tasks.started'));
        return onDone();
      });
    },
    done: (e, btn) => {
      const task = findTask(btn.dataset.id);
      const ev = task.evidence || {};
      if (task.link || task.checklist.length || ev.before || ev.after || ev.note) {
        doTask(task, onDone);
        return;
      }
      tapWrite(btn, () => write('tasks.complete', { id: task.id }, { label: task.title }), (reply) => {
        doneToast(reply);
        return onDone();
      });
    },
    'not-done': (e, btn) => textDialog({
      title: t('tasks.not_done'), label: t('tasks.why_not'), action: 'tasks.not_done', payload: { id: btn.dataset.id }, field: 'reason',
      onDone, done: t('tasks.marked_not_done'),
    }),
    comment: (e, btn) => textDialog({
      title: t('tasks.comment'), label: t('tasks.comment_text'), action: 'tasks.comment', payload: { id: btn.dataset.id }, field: 'text',
      onDone, done: t('tasks.commented'),
    }),
  };
}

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
    submit: t('tasks.give'),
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
    const bar = () => html`<nav class="tabs">${Object.keys(HISTORY).map((k) => html`<button type="button" class="tab ${k === which ? 'is-active' : ''}" data-which="${k}" aria-pressed="${k === which}">${t(HISTORY[k])}</button>`)}</nav>`;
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
        empty: t('tasks.none_history'),
        emptySearch: t('list.no_match'),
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
    async function load() {
      try {
        const [m, a] = await Promise.all([
          hasOwn() ? read('tasks.mine') : null,
          can('tasks.view_all') ? read('tasks.list', { date }).then((r) => r.data) : null,
          loadUnsent(),
        ]);
        mine = m;
        all = a;
        const own = mine ? mine.data.items : [];
        render(el, html`${mine ? staleNotice(mine.cachedAt) : ''}
          ${all && all.to_check.length ? section(t('tasks.to_check', { count: all.to_check.length }), all.to_check, { who: true, check: true }) : ''}
          ${mine ? section(t('tasks.mine'), own.filter((x) => x.status === 'open'), { mine: true }, t('tasks.none_open')) : ''}
          ${all ? section(shown ? t(shown[0], { count: all.items.filter(shown[1]).length }) : t('tasks.everyone', { date: shortDate(date) }), shown ? all.items.filter(shown[1]) : all.items, { who: true, manage: can('tasks.manage') }, t('tasks.none_day'), html`<div class="list-bar">
            ${shown ? html`<a href="#/tasks">${t('home.see_all', { count: all.items.length })}</a>` : ''}
            <label class="field-inline">${t('money.field.date')} <input type="date" data-role="date" value="${date}"></label>
            ${can('tasks.create') ? html`<button type="button" class="btn btn-primary" data-act="give">${t('tasks.give')}</button>` : ''}</div>`) : ''}
          ${mine ? section(t('tasks.recent'), own.filter((x) => x.status !== 'open'), {}, t('tasks.none_recent')) : ''}`);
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
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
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
  return html`<section class="panel"><h2 class="section-title">${t('tasks.teams')}</h2>
    ${data.teams.length ? html`<ul class="punches">${data.teams.map((x) => html`<li class="punch">
      <span><strong>${x.name}</strong> <span class="muted">${x.members.map((id) => names.get(id) || '').filter(Boolean).join(', ')}</span></span>
      ${x.status === 'active' ? '' : chip(t('users.inactive'), 'muted')}
      <button type="button" class="btn btn-small" data-act="team" data-id="${x.id}">${t('common.edit')}</button></li>`)}</ul>` : emptyState(t('tasks.no_teams'))}
    <div class="form-actions"><button type="button" class="btn" data-act="team">${t('tasks.add_team')}</button></div></section>`;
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
        render(el, html`<div class="list-bar"><button type="button" class="btn btn-primary" data-act="add">${t('tasks.add_repeating')}</button></div>
          <section class="panel">${data.items.length ? html`<ul class="punches">${data.items.map((x) => html`<li class="punch">
            <span><strong>${x.title}</strong> <span class="muted pairs"><span>${t('tasks.for_who', { who: whoText(x) })}</span><span>${repeatText(x)}</span>${x.due_time ? html`<span>${t('tasks.by_time', { time: clock(x.due_time) })}</span>` : ''}</span></span>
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
