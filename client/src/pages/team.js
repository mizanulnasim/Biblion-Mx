// Today's team: everyone grouped by where they are now, each with their
// hours and how late they came; the day's closing checklist; today's tasks;
// and the tasks waiting for this person to check. Redraws when people punch.

import { html, render } from '../ui/html.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { getLang, t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { count, dateShort, duration, hours } from '../core/format.js';
import { stateChip } from './attendance-common.js';

// Where people are, in the order a manager looks.
const GROUPS = [
  ['team.group.working', ['in', 'break', 'incomplete']],
  ['hr.state.not_in', ['not_in']],
  ['hr.state.absent', ['absent']],
  ['hr.state.out', ['out']],
  ['hr.state.leave', ['leave']],
  ['team.group.off', ['off', 'holiday']],
];

const nameOf = (p) => (getLang() === 'bn' && p.name_bn ? p.name_bn : p.name);

// The name opens the person's page, at their attendance, for those who may.
// shown: the state's chip, where the group's heading does not already say it.
function personView(p, shown) {
  return html`<li class="check-item">${can('staff.view') ? html`<a href="#/staff/one?id=${p.id}&tab=attendance"><strong>${nameOf(p)}</strong></a>` : html`<strong>${nameOf(p)}</strong>`}
    <span class="pairs">${p.start ? html`<span class="muted">${t('hr.hours_were', { hours: hours(p.start, p.end) })}</span>` : ''}
      <span>${shown ? stateChip(p.state) : ''} ${p.late_min ? chip(t('hr.late', { time: duration(p.late_min) }), 'warn') : ''}</span></span></li>`;
}

function view(d) {
  const groups = GROUPS.map(([id, states]) => [id, d.people.filter((p) => states.includes(p.state)), states]).filter(([, people]) => people.length);
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('team.people', { count: d.people.length })}</h2>
        <span class="muted">${dateShort(`${d.date}T06:00:00Z`)}</span></div>
      ${groups.length ? groups.map(([id, people, states]) => html`<h3 class="subhead">${t(id)} (${count(people.length)})</h3>
        <ul class="waiting-list">${people.map((p) => personView(p, states.length > 1))}</ul>`) : emptyState(t('team.none'))}</section>
    <section class="panel"><h2 class="section-title">${t('team.checklists')}</h2><ul class="waiting-list">
      ${d.closing ? html`<li class="check-item"><a href="#/closing">${t('team.closing', { done: d.closing.done, total: d.closing.total })}</a>
        ${d.closing.closed ? chip(t('team.closed'), 'ok') : chip(t('team.open'), 'warn')}</li>` : ''}
      <li class="check-item"><a href="#/tasks">${t('team.tasks', { open: d.tasks.open, total: d.tasks.total })}</a></li>
    </ul></section>
    ${d.to_check.length ? html`<section class="panel"><h2 class="section-title">${t('home.tasks_to_check', { count: d.to_check.length })}</h2>
      <ul class="waiting-list">${d.to_check.map((x) => html`<li class="check-item"><a href="#/tasks">${x.title}</a>${x.name ? html`<span class="muted">${t('team.done_by', { name: x.name })}</span>` : ''}</li>`)}</ul></section>` : ''}`;
}

export const teamPage = {
  path: '/team',
  title: 'nav.team',
  perm: 'attendance.view',
  mount(el) {
    const load = async () => {
      try {
        render(el, view((await read('team.today')).data));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    };
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return onArea('hr', load);
  },
};
