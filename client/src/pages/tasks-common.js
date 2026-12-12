// A task as a list item, and doing it: the one line with its buttons (on
// Tasks and on Home), marking it done with its checklist, photos and
// record, starting it, saying why it could not be done, and commenting.
// Doing a task works offline: it is kept on the phone and sent when online.

import { html } from '../ui/html.js';
import { chip, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { queueItems, read, write } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { dateShort, dateShortTime, money } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { TASK_LINKS, taskFamily } from '../../../shared/tasks/tasks.js';
import { MARKED, mark } from '../ui/types.js';
import { shrinkPhoto, toBase64 } from '../ui/files.js';
import { openTask, shortDate, whenText, whoText } from './task-view.js';

export const STATUS = {
  open: null,
  to_check: ['tasks.status.to_check', 'warn'],
  done: ['tasks.status.done', 'ok'],
  not_done: ['tasks.status.not_done', 'danger'],
  skipped: ['tasks.status.skipped', 'muted'],
};
export const isOwner = () => getState().meta.user.level >= 3;
// People with their own tasks: staff (by their record) and owners.
export const hasOwn = () => can('self.staff') || isOwner();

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
  return html`<li class="task ${task.overdue ? 'is-overdue' : ''}" style="padding-left:32px">
    <span style="${MARKED};margin-left:-32px">${mark(taskFamily(task.link))}<button type="button" class="link-btn" data-act="view" data-id="${task.id}"><strong>${who || (mine && !task.staff_id) ? `${whoText(task)} · ` : ''}${task.title}</strong></button></span>
    <span class="task-state"><span class="muted">${whenText(task)}</span>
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

export function textDialog({ title, label, action, payload, field, onDone, done }) {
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
