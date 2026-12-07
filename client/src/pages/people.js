// People overview (headcount, who is in today, probation dates, leave,
// birthdays, alerts) and Former employees (everyone who left; each opens
// their whole record: history and documents).

import { html, render } from '../ui/html.js';
import { emptyState, errorBox, facts } from '../ui/feedback.js';
import { mountList } from '../ui/list.js';
import { errorText } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { onArea } from '../core/live.js';
import { dateShort } from '../core/format.js';

// Where people are today, as Today's team groups them.
const GROUPS = [
  ['team.group.working', ['in', 'break', 'incomplete']], ['hr.state.not_in', ['not_in']], ['hr.state.absent', ['absent']],
  ['hr.state.out', ['out']], ['hr.state.leave', ['leave']], ['team.group.off', ['off', 'holiday']],
];
const person = (id, name) => html`<a href="#/staff/one?id=${id}">${name}</a>`;
const stat = (label, value, href) => html`<li><a class="tile stat" href="#${href}"><span class="tile-text">${label}</span><span class="stat-value">${value}</span></a></li>`;
const panel = (title, body) => html`<section class="panel"><h2 class="section-title">${t(title)}</h2>${body}</section>`;

function overviewView(d) {
  const h = d.headcount;
  const a = d.alerts;
  const alerts = [
    ...a.drafts.map((s) => html`<li>${person(s.id, s.name)}: ${t('ppl.alert.draft')}</li>`),
    ...a.expiring.map((f) => html`<li>${person(f.staff_id, f.name)}: ${t('ppl.alert.expiring', { title: f.title, date: dateShort(f.expires_on, true) })}</li>`),
    ...a.notice.map((s) => html`<li>${person(s.id, s.name)}: ${t('ppl.alert.notice', { date: dateShort(s.last_day, true) })}</li>`),
    ...(a.onboarding ? [html`<li><a href="#/recruitment">${t('ppl.alert.onboarding', { count: a.onboarding })}</a></li>`] : []),
    ...(a.incidents ? [html`<li><a href="#/hr-records">${t('ppl.alert.incidents', { count: a.incidents })}</a></li>`] : []),
  ];
  // On a computer the boxes sit two by two.
  return html`
    <div class="pair"><section class="panel"><h2 class="section-title">${t('ppl.headcount')}</h2>
      <ul class="tiles">${stat(t('ppl.working_here'), h.active, '/staff')}${h.draft ? stat(t('ppl.drafts'), h.draft, '/staff') : ''}
        ${h.notice ? stat(t('ppl.serving_notice'), h.notice, '/leaving') : ''}</ul>
      ${h.by_department.length > 1 ? html`<p class="muted">${facts(h.by_department.map((x) => `${x.name || t('ppl.no_department')} ${x.count}`).join(' · '))}</p>` : ''}</section>
    ${d.today ? html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('ppl.today')}</h2><a href="#/team">${t('ppl.see_team')}</a></div>
      <p>${facts(GROUPS.map(([label, states]) => [label, states.reduce((n, k) => n + (d.today[k] || 0), 0)]).filter(([, n]) => n).map(([label, n]) => `${t(label)} ${n}`).join(' · ') || t('ppl.nobody_today'))}</p></section>` : ''}</div>
    <div class="pair">${panel('ppl.alerts', alerts.length ? html`<ul class="moves">${alerts}</ul>` : emptyState(t('ppl.no_alerts')))}
    ${panel('ppl.leave', d.leave.length ? html`<ul class="moves">${d.leave.map((l) => html`<li><span class="pairs"><strong>${l.name}</strong>${l.now ? html`<span class="muted">${t('ppl.on_leave_now')}</span>` : ''}</span><span class="muted">${dateShort(l.from, true)}${l.to !== l.from ? ` – ${dateShort(l.to, true)}` : ''}</span></li>`)}</ul>`
    : emptyState(t('ppl.no_leave')))}</div>
    <div class="pair">${panel('ppl.probations', d.probations.length ? html`<ul class="moves">${d.probations.map((p) => html`<li><span>${person(p.id, p.name)}</span><span class="muted">${t('ppl.probation_ends', { date: dateShort(p.end, true) })}</span></li>`)}</ul>`
    : emptyState(t('ppl.no_probations')))}
    ${panel('ppl.birthdays', d.birthdays.length ? html`<ul class="moves">${d.birthdays.map((b) => html`<li><span><strong>${b.name}</strong></span><span class="muted">${b.days ? dateShort(b.date) : t('ppl.today_birthday')}</span></li>`)}</ul>`
    : emptyState(t('ppl.no_birthdays')))}</div>`;
}

export const peopleOverviewPage = {
  path: '/people',
  title: 'nav.people',
  perm: 'staff.view',
  mount(el) {
    async function load() {
      try {
        render(el, overviewView((await read('people.overview')).data));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return onArea('hr', load);
  },
};

export const formerStaffPage = {
  path: '/staff/former',
  title: 'nav.former_staff',
  perm: 'staff.view',
  mount(el) {
    const list = mountList(el, {
      key: 'former',
      action: 'staff.list',
      area: 'hr',
      fixed: { status: 'left' },
      searchLabel: t('hr.search'),
      empty: t('ppl.no_former'),
      emptySearch: t('list.no_match'),
      columns: [
        { label: t('hr.number'), cell: (s) => s.number || '—', kind: 'nowrap' },
        { label: t('users.name'), cell: (s) => html`<strong>${s.name}</strong>${s.position ? html`<br><span class="muted">${s.position}</span>` : ''}` },
        { label: t('hr.joined_on'), cell: (s) => (s.joined_on ? dateShort(s.joined_on, true) : '—'), kind: 'nowrap' },
        { label: t('ppl.left_on'), cell: (s) => (s.left_on ? dateShort(s.left_on, true) : '—'), kind: 'nowrap' },
      ],
      onRow: (s) => {
        location.hash = `#/staff/one?id=${s.id}`;
      },
    });
    return () => list.destroy();
  },
};
