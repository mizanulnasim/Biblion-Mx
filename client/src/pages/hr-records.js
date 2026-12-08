// Assets & more (rulebook 16.9): incidents and customer complaints, and
// training sessions, each with the people they name; the assets list has
// its own page.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, facts } from '../ui/feedback.js';
import { mountList } from '../ui/list.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, formView } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateShort, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const KIND = { incident: 'hrr.kind.incident', complaint: 'hrr.kind.complaint' };
const SEVERITY = { low: ['hrr.severity.low', 'muted'], medium: ['hrr.severity.medium', 'warn'], high: ['hrr.severity.high', 'danger'] };
const STATUS = { open: 'hrr.status.open', closed: 'hrr.status.closed' };
const options = (map) => Object.keys(map).map((k) => ({ value: k, label: t(Array.isArray(map[k]) ? map[k][0] : map[k]) }));
const names = (people) => people.map((p) => p.name).join(', ');

let people = null;
// Everyone working now, and anyone already named on the record.
async function staffChoices(named = []) {
  people = people || (await read('staff.list', { status: 'active', limit: 100 })).data.items.map((s) => ({ value: s.id, label: s.name }));
  return [...people, ...named.filter((p) => !people.some((x) => x.value === p.id)).map((p) => ({ value: p.id, label: p.name }))];
}

async function incidentDialog(r, onDone) {
  const choices = await staffChoices(r ? r.staff : []);
  const dialog = formDialog(r ? r.title : t('hrr.add_incident'), formView({
    submit: t('common.save'),
    values: r ? { ...r, staff: r.staff.map((p) => p.id) } : { date: today(), kind: 'incident', severity: 'low', status: 'open' },
    fields: [
      { name: 'kind', label: t('hrr.kind'), type: 'select', required: true, options: options(KIND) },
      { name: 'date', label: t('rec.date'), type: 'date', required: true },
      { name: 'title', label: t('hrr.what'), required: true },
      { name: 'details', label: t('rec.details'), type: 'textarea' },
      { name: 'customer', label: t('hrr.customer'), help: t('hrr.customer_help') },
      { name: 'staff', label: t('hrr.people'), type: 'checks', options: choices },
      { name: 'severity', label: t('hrr.severity'), type: 'select', required: true, options: options(SEVERITY) },
      { name: 'actions', label: t('hrr.actions'), type: 'textarea' },
      { name: 'status', label: t('hrr.status'), type: 'select', options: options(STATUS) },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['incidents.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: r ? r.id : null, version: r ? r.version : null, staff: (v.staff || []).map((id) => ({ id })) }),
    onSubmit: (v) => write('incidents.save', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

async function trainingDialog(r, onDone) {
  const choices = await staffChoices(r ? r.attendees : []);
  const dialog = formDialog(r ? r.title : t('hrr.add_training'), formView({
    submit: t('common.save'),
    values: r ? { ...r, attendees: r.attendees.map((p) => p.id) } : { date: today() },
    fields: [
      { name: 'title', label: t('rec.title'), required: true },
      { name: 'date', label: t('rec.date'), type: 'date', required: true },
      { name: 'trainer', label: t('hrr.trainer') },
      { name: 'attendees', label: t('hrr.attendees'), type: 'checks', options: choices },
      { name: 'note', label: t('rec.details'), type: 'textarea' },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['trainings.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: r ? r.id : null, version: r ? r.version : null, attendees: (v.attendees || []).map((id) => ({ id })) }),
    onSubmit: (v) => write('trainings.save', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

export const hrRecordsPage = {
  path: '/hr-records',
  title: 'nav.hr_records',
  perm: 'staff.edit',
  mount(el) {
    people = null;
    render(el, html`<nav class="links"><a href="#/assets">${t('lists.assets')}</a></nav>
      <section class="panel"><div class="panel-head"><h2 class="section-title">${t('hrr.incidents')}</h2>
        <button type="button" class="btn btn-small" data-act="incident">${adds(t('hrr.add_incident'), true)}</button></div><div class="incidents"></div></section>
      <section class="panel"><div class="panel-head"><h2 class="section-title">${t('hrr.trainings')}</h2>
        <button type="button" class="btn btn-small" data-act="training">${adds(t('hrr.add_training'), true)}</button></div><div class="trainings"></div></section>`);
    const incidents = mountList(el.querySelector('.incidents'), {
      key: 'incidents',
      action: 'incidents.list',
      area: 'hr',
      searchLabel: t('hrr.search'),
      empty: t('hrr.none_incidents'),
      emptySearch: t('list.no_match'),
      filters: [
        { name: 'kind', label: t('hrr.all_kinds'), options: options(KIND) },
        { name: 'status', label: t('hrr.all_status'), options: options(STATUS) },
      ],
      columns: [
        { label: t('rec.date'), cell: (r) => dateShort(r.date), kind: 'nowrap' },
        { label: t('hrr.what'), cell: (r) => html`<strong>${r.title}</strong><span class="muted">${facts(`${t(KIND[r.kind])}${r.customer ? ` · ${t('hrr.from_customer', { name: r.customer })}` : ''}`)}</span>` },
        { label: t('hrr.people'), cell: (r) => names(r.staff) },
        { label: t('hrr.severity'), cell: (r) => html`${chip(t(SEVERITY[r.severity][0]), SEVERITY[r.severity][1])} ${r.status === 'closed' ? chip(t(STATUS.closed), 'muted') : ''}`, kind: 'nowrap' },
      ],
      onRow: (r) => incidentDialog(r, () => incidents.reload()),
    });
    const trainings = mountList(el.querySelector('.trainings'), {
      key: 'trainings',
      action: 'trainings.list',
      area: 'hr',
      searchLabel: t('hrr.search'),
      empty: t('hrr.none_trainings'),
      emptySearch: t('list.no_match'),
      columns: [
        { label: t('rec.date'), cell: (r) => dateShort(r.date), kind: 'nowrap' },
        { label: t('rec.title'), cell: (r) => html`<strong>${r.title}</strong>${r.trainer ? html`<br><span class="muted">${t('hrr.led_by', { name: r.trainer })}</span>` : ''}` },
        { label: t('hrr.attendees'), cell: (r) => names(r.attendees) },
      ],
      onRow: (r) => trainingDialog(r, () => trainings.reload()),
    });
    const offClick = on(el, 'click', {
      incident: () => incidentDialog(null, () => incidents.reload()),
      training: () => trainingDialog(null, () => trainings.reload()),
    });
    return () => {
      offClick();
      incidents.destroy();
      trainings.destroy();
    };
  },
};
