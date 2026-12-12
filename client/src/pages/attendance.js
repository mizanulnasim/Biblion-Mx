// The attendance board: everyone's day, the checks and corrections waiting
// for this person; and one person's month, shown on their page.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { keepInAddress } from '../core/router.js';
import { clock, dateShort, timeOf, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { FIX_STATUS, TYPE, dayFacts, fixesView, flagsText, hoursText, monthView, openFix, planText, stateChip, thisMonth } from './attendance-common.js';

// bar: the date picker, at the head of the day's box.
function boardView(board, bar) {
  const counts = {};
  for (const r of board.rows) counts[r.state] = (counts[r.state] || 0) + 1;
  return html`<section class="panel">
    ${bar}
    <p class="month-totals">${facts(t('hr.board_counts', { in: (counts.in || 0) + (counts.out || 0), absent: counts.absent || 0, incomplete: counts.incomplete || 0 }))}</p>
    ${board.rows.length ? html`<div class="list-body"><table class="table">
      <thead><tr><th scope="col">${t('users.name')}</th><th scope="col">${t('users.status')}</th><th scope="col">${t('hr.day')}</th><th scope="col">${t('hr.hours_label')}</th></tr></thead>
      <tbody>${board.rows.map((r) => html`<tr data-act="person" data-id="${r.staff.id}" tabindex="0">
        <td data-label="${t('users.name')}"><span><strong>${r.staff.name}</strong></span></td>
        <td data-label="${t('users.status')}" class="nowrap"><span>${stateChip(r.state)} ${r.waiting ? chip(t('hr.punch.check'), 'warn') : ''}</span></td>
        <td data-label="${t('hr.day')}"><span>${dayFacts(r) || '—'}</span></td>
        <td data-label="${t('hr.hours_label')}" class="nowrap"><span class="muted">${planText(r.plan)}</span></td>
      </tr>`)}</tbody></table></div>` : emptyState(t('hr.no_staff_yet'))}
  </section>`;
}

function checksView(checks) {
  if (!checks.punches.length && !checks.fixes.length) return '';
  return html`<section class="panel waiting">
    <h2 class="section-title">${t('hr.checks_waiting', { count: checks.punches.length + checks.fixes.length })}</h2>
    <ul class="waiting-list">
      ${checks.punches.map((p) => html`<li class="check-item">
        <span class="pairs"><strong>${p.staff_name}</strong><strong>${t('hr.punch_line', { type: t(TYPE[p.type]), time: timeOf(p.at) })}</strong><span class="muted">${dateShort(p.at)}</span></span>
        <span class="muted">${facts(`${flagsText(p.flags)}${p.distance_m ? ` · ${t('hr.metres_away', { distance: p.distance_m })}` : ''}`)}</span>
        ${p.reason ? html`<span>“${p.reason}”</span>` : ''}
        <span class="check-actions">
          <button type="button" class="btn btn-small btn-primary" data-act="decide" data-kind="punch" data-id="${p.id}" data-decision="accept">${t('hr.accept')}</button>
          <button type="button" class="btn btn-small" data-act="decide" data-kind="punch" data-id="${p.id}" data-decision="reject">${t('hr.reject')}</button>
        </span></li>`)}
      ${checks.fixes.map((f) => html`<li class="check-item">
        <span class="pairs"><strong>${f.staff_name}</strong><strong>${t('hr.fix_line', { type: t(TYPE[f.type]), time: clock(f.time) })}</strong><span class="muted">${dateShort(`${f.date}T06:00:00Z`)}</span></span>
        ${f.replaces_at ? html`<span class="muted">${t('hr.fix_replaces', { time: timeOf(f.replaces_at) })}</span>` : ''}
        <span>“${f.reason}”</span>
        <span class="check-actions">
          <button type="button" class="btn btn-small btn-primary" data-act="decide" data-kind="fix" data-id="${f.id}" data-decision="accept">${t('hr.accept')}</button>
          <button type="button" class="btn btn-small" data-act="decide" data-kind="fix" data-id="${f.id}" data-decision="reject">${t('hr.reject')}</button>
        </span></li>`)}
    </ul></section>`;
}

// Accepting is one tap; rejecting asks for a note the person will see.
function decide(btn, onDone) {
  const payload = { kind: btn.dataset.kind, id: btn.dataset.id, decision: btn.dataset.decision };
  if (payload.decision === 'accept') {
    tapWrite(btn, () => write('attendance.decide', payload), () => {
      toast(t('hr.accepted'));
      onDone();
    });
    return;
  }
  const dialog = formDialog(t('hr.reject'), formView({
    submit: t('hr.reject'),
    fields: [{ name: 'note', label: t('hr.reject_note'), type: 'textarea', required: true }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: { note: { ...ACTIONS['attendance.decide'].schema.note, required: true } },
    busyLabel: t('common.saving'),
    onSubmit: (v) => write('attendance.decide', { ...payload, note: v.note }),
    onSaved: () => {
      dialog.close();
      toast(t('hr.rejected'));
      onDone();
    },
  });
}

// One person's month, where their page shows it (staff.js: the Attendance
// tab, or alone for someone who may not open staff pages). query: {id,
// month}; named: with the person's name above it.
function person(el, query, named) {
  let month = query.month || thisMonth();
  let data = null;
  async function load() {
    try {
      data = (await read('attendance.staff', { staff_id: query.id, month })).data;
      render(el, html`<section class="panel">
          <div class="panel-head"><h2 class="section-title">${named ? data.staff.name : t('nav.attendance')}</h2>
            <label class="field-inline"><span class="sr-only">${t('hr.month')}</span><input type="month" data-role="month" value="${month}" max="${thisMonth()}"></label></div>
          <p class="muted">${t('hr.usual_hours', { hours: hoursText(data.staff) })}</p>
          ${monthView(data, { fixLabel: can('attendance.manage') ? adds(t('hr.add_punch'), true) : '' })}
        </section>
        ${fixesView(data.fixes, { canWithdraw: false })}`);
    } catch (err) {
      render(el, errorBox(errorText(err), true));
    }
  }
  const offClick = on(el, 'click', {
    fix: (e, btn) => openFix({ date: btn.dataset.date, day: data.days.find((d) => d.date === btn.dataset.date), staffId: data.staff.id, onSaved: load }),
  });
  const onMonth = (e) => {
    if (e.target.dataset.role !== 'month' || !e.target.value) return;
    month = e.target.value;
    keepInAddress('month', month);
    load();
  };
  el.addEventListener('change', onMonth);
  const offArea = onArea('hr', load);
  render(el, html`<div aria-busy="true"></div>`);
  load();
  return () => {
    offClick();
    offArea();
    el.removeEventListener('change', onMonth);
  };
}

// A person's month: the Attendance tab of their page for those who may
// open it, else the month alone.
const monthOf = (id, month = '') => `#${can('staff.view') ? `/staff/one?id=${id}&tab=attendance` : `/attendance/person?id=${id}`}${month ? `&month=${month}` : ''}`;

export const attendancePage = {
  path: '/attendance',
  title: 'nav.attendance',
  perm: 'attendance.view',
  person,
  mount(page, { query }) {
    let date = query.date || today();
    // Every correction, paged and searched, below the day's board.
    render(page, html`<div class="attendance-main"></div>
      ${can('attendance.manage') ? html`<section class="panel"><h2 class="section-title">${t('hr.fixes_all')}</h2><div class="fixes-all"></div></section>` : ''}`);
    const el = page.querySelector('.attendance-main');
    const all = can('attendance.manage') ? mountList(page.querySelector('.fixes-all'), {
      key: 'fixes-all',
      action: 'attendance.fixes',
      area: 'hr',
      searchLabel: t('hr.fixes_search'),
      empty: t('hr.fixes_none'),
      emptySearch: t('list.no_match'),
      filters: [{ name: 'status', label: t('leave.any_state'), options: Object.keys(FIX_STATUS).map((k) => ({ value: k, label: t(FIX_STATUS[k][0]) })) }],
      columns: [
        { label: t('money.field.date'), cell: (f) => dateShort(f.date), kind: 'nowrap' },
        { label: t('users.name'), cell: (f) => f.staff_name },
        { label: t('hr.fix_what'), cell: (f) => `${t(TYPE[f.type])} ${clock(f.time)}` },
        { label: t('hr.fix_reason'), cell: (f) => f.reason },
        { label: t('users.status'), cell: (f) => chip(t(FIX_STATUS[f.status][0]), FIX_STATUS[f.status][1]) },
      ],
      onRow: (f) => { location.hash = monthOf(f.staff_id, f.date.slice(0, 7)); },
    }) : null;
    async function load() {
      try {
        const [board, checks] = await Promise.all([
          read('attendance.board', { date }).then((r) => r.data),
          can('attendance.manage') ? read('attendance.checks').then((r) => r.data) : { punches: [], fixes: [] },
        ]);
        render(el, html`${checksView(checks)}
          ${boardView(board, html`<div class="panel-head"><h2 class="section-title">${t('nav.attendance')}</h2>
            <label class="field-inline"><span class="sr-only">${t('money.field.date')}</span><input type="date" data-role="date" value="${date}" max="${today()}"></label></div>`)}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', {
      person: (e, tr) => { location.hash = monthOf(tr.dataset.id); },
      decide: (e, btn) => decide(btn, load),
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
      if (all) all.destroy();
    };
  },
};
