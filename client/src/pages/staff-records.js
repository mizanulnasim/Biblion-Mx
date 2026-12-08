// Improvement plans, recognitions and disciplinary records (rulebook 16.7):
// a panel on a staff member's page for those who keep them, and the
// person's own plans and recognitions on their Reviews page.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateShort, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const KIND = {
  plan: ['rec.kind.plan', 'rec.add.plan', 'warn'],
  recognition: ['rec.kind.recognition', 'rec.add.recognition', 'ok'],
  disciplinary: ['rec.kind.disciplinary', 'rec.add.disciplinary', 'danger'],
  note: ['rec.kind.note', 'rec.add.note', 'muted'],
};
const PRIVATE_HELP = { disciplinary: 'rec.sensitive_help', note: 'rec.note_help' };
const ACTION = {
  verbal_warning: 'rec.action.verbal_warning', written_warning: 'rec.action.written_warning', final_warning: 'rec.action.final_warning',
  suspension: 'rec.action.suspension', other: 'rec.action.other',
};
const GOALS = 5;

function itemView(r, editable) {
  return html`<li><span>${chip(t(KIND[r.kind][0]), KIND[r.kind][2])} <strong>${r.title}</strong>
      ${r.action ? html` · ${t(ACTION[r.action])}` : ''}${r.status === 'closed' ? html` ${chip(t('rec.closed'), 'muted')}` : ''}
      ${r.details ? html`<br><span class="muted">${r.details}</span>` : ''}
      ${r.goals.length ? html`<ul class="goal-list">${r.goals.map((g) => html`<li>${g.done ? '✓' : '○'} ${g.goal}${g.by ? html` <span class="muted">${t('rec.by_date', { date: dateShort(g.by) })}</span>` : ''}</li>`)}</ul>` : ''}</span>
    <span class="muted">${t('rec.written', { date: dateShort(r.date), by: r.by })}
      ${editable ? html` <button type="button" class="btn btn-small" data-act="rec-edit" data-id="${r.id}">${t('common.edit')}</button>` : ''}</span></li>`;
}

function recordDialog(staffId, kind, r, onDone) {
  const fields = [
    { name: 'date', label: t('rec.date'), type: 'date', required: true },
    { name: 'title', label: t('rec.title'), required: true },
    { name: 'details', label: t('rec.details'), type: 'textarea' },
  ];
  const values = { date: r ? r.date : today(), title: r ? r.title : '', details: r ? r.details : '', action: r ? r.action : '', status: r ? r.status : 'open' };
  if (kind === 'plan') {
    for (let i = 0; i < GOALS; i++) {
      const g = (r && r.goals[i]) || {};
      fields.push({ name: `goal_${i}`, label: t('rec.goal', { n: i + 1 }) }, { name: `by_${i}`, label: t('rec.goal_by'), type: 'date' }, { name: `done_${i}`, label: t('rec.goal_done'), type: 'checkbox' });
      Object.assign(values, { [`goal_${i}`]: g.goal || '', [`by_${i}`]: g.by || '', [`done_${i}`]: Boolean(g.done) });
    }
    fields.push({ name: 'status', label: t('rec.status'), type: 'select', options: [{ value: 'open', label: t('rec.open') }, { value: 'closed', label: t('rec.closed') }] });
  }
  if (kind === 'disciplinary') {
    fields.push({ name: 'action', label: t('rec.action'), type: 'select', required: true, placeholder: t('money.choose'), options: Object.keys(ACTION).map((a) => ({ value: a, label: t(ACTION[a]) })) });
  }
  const dialog = formDialog(t(r ? KIND[kind][0] : KIND[kind][1]), formView({
    submit: t('common.save'), values, fields, extra: PRIVATE_HELP[kind] ? html`<p class="help">${t(PRIVATE_HELP[kind])}</p>` : '',
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['staff_records.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const goals = [];
      for (let i = 0; i < GOALS; i++) if (v[`goal_${i}`]) goals.push({ goal: v[`goal_${i}`], by: v[`by_${i}`] || null, done: Boolean(v[`done_${i}`]) });
      return {
        id: r ? r.id : null, version: r ? r.version : null, staff_id: staffId, kind, date: v.date, title: v.title, details: v.details,
        goals, action: v.action || null, status: kind === 'plan' ? v.status : null,
      };
    },
    onSubmit: (v) => write('staff_records.save', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

// holder: the element to fill; staffId: whose records (none: my own).
export function mountRecords(holder, staffId) {
  let data = null;
  async function load() {
    try {
      data = (await read('staff_records.list', { staff_id: staffId || null })).data;
      if (!data.kinds.length && !data.items.length) return render(holder, '');
      return render(holder, html`<section class="panel"><h2 class="section-title">${t(staffId ? 'rec.title_staff' : 'rec.title_mine')}</h2>
        ${data.kinds.length ? html`<div class="form-actions">${data.kinds.map((k) => html`<button type="button" class="btn btn-small" data-act="rec-add" data-kind="${k}">${adds(t(KIND[k][1]), true)}</button>`)}</div>` : ''}
        ${data.items.length ? html`<ul class="moves">${data.items.map((r) => itemView(r, data.kinds.includes(r.kind)))}</ul>` : emptyState(t('rec.none'))}</section>`);
    } catch (err) {
      return render(holder, errorBox(errorText(err), true));
    }
  }
  const off = on(holder, 'click', {
    'rec-add': (e, btn) => recordDialog(staffId, btn.dataset.kind, null, load),
    'rec-edit': (e, btn) => {
      const r = data.items.find((x) => x.id === btn.dataset.id);
      recordDialog(staffId, r.kind, r, load);
    },
  });
  load();
  return off;
}
