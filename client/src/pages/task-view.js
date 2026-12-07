// One task in full: its facts (who does it, when it is due, its state and
// what finishing it needs), what to do (with its pictures), the
// checklist answers, the photos sent for each slot, the note, comments and
// who started, did and checked it. The checker decides here, having seen
// everything; someone who manages tasks adds or removes the pictures
// showing what to do while it is open.

import { html, on, render } from '../ui/html.js';
import { chip, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { clock, dateShort, dateShortTime, today } from '../core/format.js';
import { dataUrl, shrinkPhoto, toBase64 } from '../ui/files.js';
import { openStoredFile } from '../ui/open-file.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { TASK_LINKS } from '../../../shared/tasks/tasks.js';
import { decideRequest } from './decide-common.js';

const GUIDES = 3;
const STATE = { open: 'tasks.status.open', to_check: 'tasks.status.to_check', done: 'tasks.status.done', not_done: 'tasks.status.not_done', skipped: 'tasks.status.skipped' };
// "Anyone who is a …", for a task given to a role.
export const ROLE_ANYONE = { owner: 'tasks.anyone_owner', manager: 'tasks.anyone_manager', staff: 'tasks.anyone_staff' };
export const shortDate = (date) => dateShort(`${date}T06:00:00Z`);

export function whenText(task) {
  const day = task.due_date === today() ? t('tasks.today') : shortDate(task.due_date);
  return task.due_time ? t('tasks.due_at', { day, time: clock(task.due_time) }) : day;
}

export const whoText = (task) => {
  if (task.staff_name) return task.staff_name;
  if (task.role) return t(ROLE_ANYONE[task.role]);
  return t('tasks.anyone_in', { group: task.position || task.team });
};

// What finishing the task takes: its screen's record, photos, a note, the
// checklist and a manager's check.
function needsOf(task) {
  const link = task.link && !task.override_reason ? TASK_LINKS[task.link] : null;
  return [
    link ? t('tasks.needs_record', { what: t(link.label) }) : '',
    task.evidence.before ? t('tasks.evidence_before') : '',
    task.evidence.after ? t('tasks.evidence_after') : '',
    task.evidence.note ? t('tasks.evidence_note') : '',
    ...task.checklist.map((c) => c.label),
    task.needs_check ? t('tasks.needs_check') : '',
  ].filter(Boolean);
}

function factsView(task) {
  const needs = needsOf(task);
  const state = task.status === 'open' && task.started_at ? t('tasks.in_progress', { name: task.started_by }) : t(STATE[task.status]);
  return html`<dl class="details">
    <dt>${t('tasks.who')}</dt><dd>${whoText(task)}</dd>
    <dt>${t('tasks.due_date')}</dt><dd>${whenText(task)}</dd>
    <dt>${t('money.field.state')}</dt><dd>${state}</dd>
    ${needs.length ? html`<dt>${t('tasks.needs')}</dt><dd>${facts(needs.join(' · '))}</dd>` : ''}
  </dl>`;
}
const SLOT_LABEL = { before: 'tasks.photo_before', after: 'tasks.photo_after', receipt: 'tasks.receipt' };

// A small picture of a stored photo, loaded when shown; tapping opens it.
const thumb = (fileId) => html`<button type="button" class="thumb" data-act="open-file" data-file="${fileId}" aria-label="${t('tasks.open_photo')}"><img alt="" data-file="${fileId}"></button>`;

async function loadThumbs(root) {
  for (const img of root.querySelectorAll('img[data-file]:not([src])')) {
    try {
      const { data } = await read('files.get', { id: img.dataset.file });
      if (data.mime.startsWith('image/')) img.src = dataUrl(data.mime, data.data);
      else img.replaceWith(document.createTextNode(data.name));
    } catch (err) {
      img.replaceWith(document.createTextNode(t('tasks.photo_unavailable')));
    }
  }
}

function answerText(c, value) {
  if (c.type === 'check') return value === 'yes' ? t('common.yes') : t('set.no');
  return value === undefined || value === '' ? '—' : `${value}${c.unit ? ` ${c.unit}` : ''}`;
}

function photosBySlot(task) {
  const label = (slot) => (SLOT_LABEL[slot] ? t(SLOT_LABEL[slot]) : (task.checklist.find((c) => c.id === slot) || { label: slot }).label);
  const slots = [...new Set(task.files.map((f) => f.slot))];
  return slots.map((slot) => html`<div class="photo-slot"><span class="muted">${label(slot)}</span>
    <div class="thumbs">${task.files.filter((f) => f.slot === slot).map((f) => thumb(f.file_id))}</div></div>`);
}

function view(task, { check, manage }) {
  const open = task.status === 'open';
  const people = [
    task.started_by ? t('tasks.started_by', { name: task.started_by, time: dateShortTime(task.started_at) }) : '',
    task.done_by ? t('tasks.done_by', { name: task.done_by, time: dateShortTime(task.done_at) }) : '',
    task.checked_by ? t('tasks.checked_by', { name: task.checked_by }) : '',
  ].filter(Boolean);
  return html`<div class="task-view">
    ${factsView(task)}
    ${task.details ? html`<p>${facts(task.details)}</p>` : ''}
    ${task.guide.length || (manage && open) ? html`<div class="photo-slot"><span class="muted">${t('tasks.guide')}</span>
      <div class="thumbs">${task.guide.map((id) => html`<span class="guide">${thumb(id)}${manage && open ? html`<button type="button" class="btn btn-small" data-act="guide-remove" data-file="${id}">${t('tasks.remove')}</button>` : ''}</span>`)}</div>
      ${manage && open && task.guide.length < GUIDES ? html`<label class="btn btn-small">${t('tasks.guide_add')}<input type="file" class="visually-hidden" data-role="guide" accept="image/*,application/pdf"></label>` : ''}</div>` : ''}
    ${task.checklist.filter((c) => c.type !== 'photo').length && !open ? html`<dl class="details">${task.checklist.filter((c) => c.type !== 'photo').map((c) => html`<dt>${c.label}</dt><dd>${answerText(c, task.answers[c.id])}</dd>`)}</dl>` : ''}
    ${task.files.length ? photosBySlot(task) : ''}
    ${task.note ? html`<p>${t('hr.note', { note: task.note })}</p>` : ''}
    ${task.record_id ? html`<p class="muted">${t('tasks.done_with', { id: task.record_id })}</p>` : ''}
    ${people.length ? html`<p class="muted">${facts(people.join(' · '))}</p>` : ''}
    ${task.comments.length ? html`<ul class="comments">${task.comments.map((c) => html`<li><strong>${c.name}</strong> <span class="muted">${dateShortTime(c.at)}</span><br>${c.text}</li>`)}</ul>` : ''}
    ${check ? html`<div class="form-actions">
      <button type="button" class="btn btn-primary" data-act="verify" data-id="${task.id}" data-decision="accept">${t('hr.accept')}</button>
      <button type="button" class="btn" data-act="verify" data-id="${task.id}" data-decision="reject">${t('tasks.send_back')}</button></div>` : ''}
  </div>`;
}

// check: the person may check it now; manage: may change its pictures.
export function openTask(task, { check = false, onDone }) {
  const manage = can('tasks.manage');
  const dialog = formDialog(html`${task.title} ${task.status === 'to_check' ? chip(t('tasks.status.to_check'), 'warn') : ''}`, html`<div data-slot="task"></div>`);
  const slot = dialog.querySelector('[data-slot="task"]');
  let current = task;
  const draw = () => {
    render(slot, view(current, { check, manage }));
    loadThumbs(slot);
  };
  draw();
  const refresh = async () => {
    onDone();
    dialog.close();
  };
  const off = on(dialog, 'click', {
    'open-file': (e, btn) => openStoredFile(btn.dataset.file),
    verify: (e, btn) => decideRequest('tasks.verify', btn, refresh),
    'guide-remove': (e, btn) => tapWrite(btn, () => write('tasks.guide.remove', { id: current.id, file_id: btn.dataset.file }), () => {
      current = { ...current, guide: current.guide.filter((id) => id !== btn.dataset.file) };
      draw();
    }),
  });
  dialog.addEventListener('change', async (e) => {
    if (e.target.dataset.role !== 'guide' || !e.target.files[0]) return;
    const file = e.target.files[0];
    try {
      const body = file.type.startsWith('image/') ? await shrinkPhoto(file) : { bytes: new Uint8Array(await file.arrayBuffer()) };
      const reply = await write('tasks.guide.add', { id: current.id, name: file.type.startsWith('image/') ? 'guide.jpg' : file.name, mime: file.type.startsWith('image/') ? 'image/jpeg' : file.type, data: toBase64(body.bytes) });
      if (reply.status === 'saved') {
        current = { ...current, guide: [...current.guide, reply.data.file_id] };
        draw();
      } else toast(t(errorMessageId(reply.error.code), reply.error.params), 'error');
    } catch (err) {
      toast(t('err.server'), 'error');
    }
  });
  dialog.addEventListener('close', off, { once: true });
}
