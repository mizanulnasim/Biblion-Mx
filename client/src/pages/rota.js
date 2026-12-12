// The rota: a week at a time. Managers see everyone and set any day, or
// fill weeks ahead from a weekly pattern; staff see their own week and ask
// to choose a shift, swap a day with a colleague, move their day off or
// take a day off owed. Requests waiting on this person (to agree to, or to
// decide) and days off owed are listed above the week. Managers keep the
// list of shifts here too.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox, facts, staleNotice } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { getLang, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { clock, dateShort, hours, today } from '../core/format.js';
import { decideRequest } from './decide-common.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { planText } from './attendance-common.js';
import { headed, tips } from '../ui/tip.js';

const REQUEST_STATUS = { partner: ['rota.status.partner', 'warn'], waiting: ['rota.status.waiting', 'warn'], approved: ['rota.status.approved', 'ok'], declined: ['rota.status.declined', 'danger'], withdrawn: ['rota.status.withdrawn', 'muted'] };
const ASK = {
  shift: { title: 'rota.ask.shift', hint: 'rota.ask.shift_hint' },
  swap: { title: 'rota.ask.swap', hint: 'rota.ask.swap_hint' },
  dayoff: { title: 'rota.ask.dayoff', hint: 'rota.ask.dayoff_hint' },
  owed: { title: 'rota.ask.owed', hint: 'rota.ask.owed_hint' },
};
const KIND_TONE = { work: '', off: 'muted', leave: 'muted', holiday: 'muted' };
const shortDate = (date) => dateShort(`${date}T06:00:00Z`);
// A shift's or holiday's name in the reader's language.
const named = (x) => (getLang() === 'bn' && x.name_bn) || x.name;
const shiftLabel = (s) => `${named(s)} ${hours(s.start, s.end)}`;

// Short-rest warnings (never a block): [{side, date, hours}]; and notes for
// the manager deciding: [{code, params}].
function restNotes(rest, notes = []) {
  return html`${rest.map((w) => html`<p class="notice notice-warn">${t(w.side === 'before' ? 'rota.rest_before' : 'rota.rest_after', { hours: w.hours, date: shortDate(w.date) })}</p>`)}
    ${notes.map((n) => html`<p class="notice notice-warn">${n.code === 'rota.note.part_day' ? t('rota.note.part_day', { free: freeText(n.params.start, n.params.end), note: n.params.note })
      : t(NOTE[n.code], n.params)}</p>`)}`;
}
const NOTE = { 'rota.note.unavailable': 'rota.note.unavailable', 'rota.note.not_in_list': 'rota.note.not_in_list' };

// The part of a day someone is free: "only 3:00 – 11:00 pm", "not before 3:00 pm".
function freeText(start, end) {
  if (start && end) return t('rota.free_between', { hours: hours(start, end) });
  return start ? t('rota.free_from', { time: clock(start) }) : t('rota.free_until', { time: clock(end) });
}
const BLOCK = { 'val.shift_full': 'val.shift_full', 'val.shift_position': 'val.shift_position' };

// Shows what the form's current choice brings, as it changes: warnings,
// notes, and why it can't be had.
function watchRest(dialog, payload) {
  const form = dialog.querySelector('form.form');
  const slot = form.querySelector('.rest-notes');
  const check = async () => {
    const p = payload(form);
    if (!p.date || !p.value) {
      render(slot, '');
      return;
    }
    try {
      const d = (await read('rota.check', p)).data;
      render(slot, html`${d.blocks ? html`<p class="notice notice-danger">${t(BLOCK[d.blocks.code], d.blocks.params)}</p>` : ''}${restNotes(d.rest, d.notes)}`);
      // A shift on the weekly day off asks why: a day off is then owed.
      if (form.elements.reason) form.elements.reason.closest('.field').hidden = !d.day_off;
    } catch {
      render(slot, '');
    }
  };
  form.addEventListener('change', check);
  check();
}

function requestText(r) {
  if (r.kind === 'shift') return t('rota.req.shift', { name: r.staff_name, date: shortDate(r.date), shift: named({ name: r.shift, name_bn: r.shift_bn }) });
  if (r.kind === 'swap') return t('rota.req.swap', { name: r.staff_name, partner: r.partner_name, date: shortDate(r.date) });
  if (r.kind === 'owed') return t('rota.req.owed', { name: r.staff_name, date: shortDate(r.date) });
  return t('rota.req.dayoff', { name: r.staff_name, from: shortDate(r.date), to: shortDate(r.other_date) });
}

// Shifts outside opening hours waiting for a shareholder.
function outsideView(week) {
  if (!(week.outside || []).length) return '';
  return html`<section class="panel">${headed(t('rota.outside_title'), t('rota.outside_help'))}
    <ul class="waiting-list">${week.outside.map((r) => html`<li class="check-item"><span class="pairs"><strong>${r.name}</strong><span>${dateShort(r.date)}</span><span>${hours(r.start, r.end)}</span></span>
      <span class="check-actions"><button type="button" class="btn btn-small btn-primary" data-act="outside" data-id="${r.id}" data-decision="approve">${t('hr.accept')}</button>
        <button type="button" class="btn btn-small" data-act="outside" data-id="${r.id}" data-decision="decline">${t('hr.reject')}</button></span></li>`)}</ul></section>`;
}

// Days off still owed: a manager gives each back on a day or settles it;
// the person asks to take theirs.
function owedView(week) {
  if (!(week.owed || []).length) return '';
  return html`<section class="panel">${headed(t('rota.owed_title', { count: week.owed.length }), t('rota.owed_help'))}
    <dl class="details">${week.owed.map((o) => html`<dt style="align-self:center">${shortDate(o.date)}</dt><dd class="punch">
      <span>${t(o.staff_id === week.me ? 'rota.owed_mine' : 'rota.owed_line', { name: o.name, reason: o.reason })}</span>
      <span class="check-actions">${o.staff_id === week.me ? html`<button type="button" class="btn btn-small" data-act="take">${t('rota.ask.owed')}</button>` : html`
        <button type="button" class="btn btn-small" data-act="owed" data-id="${o.id}" data-how="date">${t('rota.owed_give')}</button>
        <button type="button" class="btn btn-small" data-act="owed" data-id="${o.id}" data-how="note">${t('rota.owed_settle')}</button>`}</span></dd>`)}</dl></section>`;
}

// Gives a day off owed back on a date, or settles it with a note.
function resolveOwed(o, how, onDone) {
  const field = how === 'date'
    ? { name: 'date', label: t('rota.owed_day'), type: 'date', required: true, help: t('rota.owed_day_help') }
    : { name: 'note', label: t('rota.owed_note'), type: 'textarea', required: true };
  const dialog = formDialog(t(how === 'date' ? 'rota.owed_give' : 'rota.owed_settle'), html`<dl class="details"><dt>${shortDate(o.date)}</dt><dd>${t('rota.owed_line', { name: o.name, reason: o.reason })}</dd></dl>
    ${formView({ submit: t('common.save'), values: { date: minDate(1) }, fields: [field] })}`);
  saveWith(dialog, 'rota.owed', {
    schema: ACTIONS['rota.owed'].schema,
    mapValues: (v) => ({ id: o.id, [how]: v[how] }),
    done: () => {
      toast(t('setup.saved'));
      onDone();
    },
  });
}

function requestsView(week) {
  if (!week.requests.length) return '';
  const mine = (r) => r.staff_id === week.me;
  return html`<section class="panel"><h2 class="section-title">${t('rota.requests')}</h2>
    <ul class="waiting-list">${week.requests.map((r) => html`<li class="check-item">
      <span><strong>${requestText(r)}</strong> ${chip(t(REQUEST_STATUS[r.status][0]), REQUEST_STATUS[r.status][1])}</span>
      ${r.reason ? html`<span>“${r.reason}”</span>` : ''}
      ${restNotes(r.rest, r.notes)}
      ${r.decide_note ? html`<span class="muted">${t('hr.note', { note: r.decide_note })}</span>` : ''}
      <span class="check-actions">
        ${r.status === 'partner' && r.partner_id === week.me ? html`
          <button type="button" class="btn btn-small btn-primary" data-act="answer" data-id="${r.id}" data-answer="accept">${t('rota.agree')}</button>
          <button type="button" class="btn btn-small" data-act="answer" data-id="${r.id}" data-answer="decline">${t('rota.disagree')}</button>` : ''}
        ${r.status === 'waiting' && !mine(r) && r.partner_id !== week.me && can('schedule.manage') ? html`
          <button type="button" class="btn btn-small btn-primary" data-act="decide" data-id="${r.id}" data-decision="accept">${t('hr.accept')}</button>
          <button type="button" class="btn btn-small" data-act="decide" data-id="${r.id}" data-decision="reject">${t('hr.reject')}</button>` : ''}
        ${mine(r) && (r.status === 'partner' || r.status === 'waiting') ? html`
          <button type="button" class="btn btn-small" data-act="withdraw" data-id="${r.id}">${t('hr.withdraw')}</button>` : ''}
      </span></li>`)}</ul></section>`;
}

// bar: the buttons that move the week, at the head of its box.
function weekView(week, bar) {
  const holiday = new Map(week.holidays.map((h) => [h.date, named(h)]));
  const editable = (row) => can('schedule.manage') || row.staff.id === week.me;
  return html`<section class="panel">
    ${bar}
    ${week.rows.length ? html`<div class="list-body"><table class="table rota">
      <thead><tr><th scope="col">${t('users.name')}</th>${week.dates.map((d) => html`<th scope="col">${shortDate(d)}${holiday.has(d) ? html`<br><span class="muted">${holiday.get(d)}</span>` : ''}</th>`)}</tr></thead>
      <tbody>${week.rows.map((row) => html`<tr>
        <td data-label="${t('users.name')}"><span><strong>${row.staff.name}</strong></span></td>
        ${row.days.map((d) => html`<td data-label="${shortDate(d.date)}" class="rota-cell ${KIND_TONE[d.kind]}"><span>
          ${editable(row) ? html`<button type="button" class="rota-day" data-act="day" data-staff="${row.staff.id}" data-date="${d.date}">${facts(planText(d))}</button>` : facts(planText(d))}
        </span></td>`)}
      </tr>`)}</tbody></table></div>` : emptyState(t('hr.no_staff_yet'))}
  </section>`;
}

// The days the person can't work, to add or remove.
function unavailableView(data) {
  const [about, help] = tips(t('rota.unavailable_help'));
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('rota.unavailable')}${about}</h2>
      ${data.allowed ? html`<button type="button" class="btn btn-small" data-act="unadd">${adds(t('rota.add_unavailable'), true)}</button>` : ''}</div>
    ${help}
    ${data.items.length ? html`<ul class="punches">${data.items.map((u) => html`<li class="punch">
      <span><strong>${u.date ? shortDate(u.date) : t('rota.every', { day: t(WEEKDAY[u.weekday]) })}</strong>${u.start || u.end ? html` <span>${freeText(u.start, u.end)}</span>` : ''}${u.note ? html`<br><span class="muted">${u.note}</span>` : ''}</span>
      <button type="button" class="btn btn-small" data-act="unremove" data-id="${u.id}">${t('saved.remove')}</button></li>`)}</ul>` : emptyState(t('rota.no_unavailable'))}</section>`;
}
const WEEKDAY = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];

function addUnavailable(onDone) {
  const dialog = formDialog(t('rota.add_unavailable'), formView({
    submit: t('common.save'),
    values: { date: minDate(1) },
    fields: [
      { name: 'date', label: t('money.field.date'), type: 'date', required: true, help: t('rota.unavailable_date_help') },
      { name: 'weekday', label: t('rota.weekday'), type: 'select', placeholder: t('rota.not_weekly'), options: WEEKDAY.map((id, day) => ({ value: String(day), label: t(id) })) },
      { name: 'start', label: t('rota.free_start'), type: 'time', help: t('rota.free_help') },
      { name: 'end', label: t('rota.free_end'), type: 'time' },
      { name: 'note', label: t('hr.fix_reason') },
    ],
  }));
  saveWith(dialog, 'rota.unavailable.save', {
    schema: ACTIONS['rota.unavailable.save'].schema,
    mapValues: (v) => ({ ...(v.weekday ? { weekday: v.weekday } : { date: v.date }), start: v.start, end: v.end, note: v.note }),
    done: () => {
      toast(t('setup.saved'));
      onDone();
    },
  });
}

function shiftsView(shifts) {
  const [about, help] = tips(t('rota.shifts_help'));
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('rota.shifts')}${about}</h2>
      <button type="button" class="btn btn-small" data-act="shift">${adds(t('rota.add_shift'), true)}</button></div>
    ${help}
    ${shifts.length ? html`<ul class="punches">${shifts.map((s) => html`<li class="punch">
      <span class="pairs"><strong>${s.name}</strong><span>${hours(s.start, s.end)}</span></span>
      <button type="button" class="btn btn-small" data-act="shift" data-id="${s.id}">${t('common.edit')}</button></li>`)}</ul>` : emptyState(t('rota.no_shifts'))}</section>`;
}

function saveWith(dialog, action, { schema, mapValues, done }) {
  bindForm(dialog.querySelector('form.form'), {
    schema,
    busyLabel: t('common.saving'),
    mapValues,
    onSubmit: (v) => write(action, v),
    onSaved: (reply) => {
      dialog.close();
      done(reply);
    },
  });
}

// A manager sets a day: usual hours, a day off, or a shift.
function setDay(week, staffId, date, onDone) {
  const row = week.rows.find((r) => r.staff.id === staffId);
  const day = row.days.find((d) => d.date === date);
  const current = day.set ? (day.kind === 'off' ? 'off' : (week.shifts.find((s) => s.name === day.shift) || {}).id || 'usual') : 'usual';
  const dialog = formDialog(t('rota.set_title', { name: row.staff.name, date: shortDate(date) }), formView({
    submit: t('common.save'),
    values: { value: current },
    extra: html`<div class="rest-notes" aria-live="polite"></div>`,
    fields: [{
      name: 'value', label: t('rota.day'), type: 'select', required: true,
      options: [
        { value: 'usual', label: t('rota.usual', { hours: row.staff.work_start ? hours(row.staff.work_start, row.staff.work_end) : t('hr.no_hours') }) },
        { value: 'off', label: t('hr.state.off') },
        ...week.shifts.map((s) => ({ value: s.id, label: shiftLabel(s) })),
      ],
    // Shown, and needed, only on the weekly day off (the server checks it).
    }, { name: 'reason', label: t('rota.owed_reason'), type: 'textarea', required: true, help: t('rota.owed_reason_help') }],
  }));
  watchRest(dialog, (form) => ({ staff_id: staffId, date, value: form.elements.value.value }));
  saveWith(dialog, 'rota.set', {
    schema: ACTIONS['rota.set'].schema,
    mapValues: (v) => ({ ...v, staff_id: staffId, date }),
    done: () => {
      toast(t('setup.saved'));
      onDone();
    },
  });
}

// A person's week set once, filling the rota up to 62 days: for each
// weekday (from Saturday) a shift, a day off, their usual hours, or left
// as it is. Days left alone are listed after, with why.
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
const SKIPPED = { leave: 'rota.skip.leave', holiday: 'rota.skip.holiday', set: 'rota.skip.set', unavailable: 'rota.skip.unavailable', full: 'rota.skip.full' };
function fillPattern(week, onDone) {
  const first = week.rows[0].staff;
  const usualWeek = (staff) => Object.fromEntries(WEEK_ORDER.map((d) => [`d${d}`, staff.days_off.includes(d) ? 'off' : 'usual']));
  const choices = [
    { value: '', label: t('rota.leave_as_is') }, { value: 'usual', label: t('rota.usual_short') }, { value: 'off', label: t('hr.state.off') },
    ...week.shifts.map((s) => ({ value: s.id, label: shiftLabel(s) })),
  ];
  const dialog = formDialog(t('rota.pattern'), formView({
    submit: t('common.save'),
    values: { staff_id: first.id, from: minDate(1), to: minDate(28), ...usualWeek(first) },
    fields: [
      { name: 'staff_id', label: t('users.name'), type: 'select', required: true, options: week.rows.map((r) => ({ value: r.staff.id, label: r.staff.name })) },
      { name: 'from', label: t('rota.pattern_from'), type: 'date', required: true },
      { name: 'to', label: t('rota.pattern_to'), type: 'date', required: true, help: t('rota.pattern_to_help') },
      ...WEEK_ORDER.map((d) => ({ name: `d${d}`, label: t(WEEKDAY[d]), type: 'select', required: true, options: choices })),
      { name: 'overwrite', label: t('rota.pattern_overwrite'), type: 'checkbox', help: t('rota.pattern_overwrite_help') },
    ],
  }));
  const form = dialog.querySelector('form.form');
  // Another person: their own usual week to start from.
  form.elements.staff_id.addEventListener('change', () => {
    const staff = week.rows.find((r) => r.staff.id === form.elements.staff_id.value).staff;
    for (const [name, value] of Object.entries(usualWeek(staff))) form.elements[name].value = value;
  });
  saveWith(dialog, 'rota.pattern', {
    schema: ACTIONS['rota.pattern'].schema,
    mapValues: (v) => ({ staff_id: v.staff_id, from: v.from, to: v.to, overwrite: Boolean(v.overwrite), days: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ value: v[`d${d}`] })) }),
    done: (reply) => {
      const r = reply.data;
      toast(t('rota.pattern_done', { count: r.filled }));
      if (r.skipped.length || r.short) {
        formDialog(t('rota.pattern'), html`${r.short ? html`<p class="notice notice-warn">${t('rota.pattern_short', { count: r.short })}</p>` : ''}
          ${r.skipped.length ? html`<h3 class="kind-group">${t('rota.pattern_skipped', { count: r.skipped.length })}</h3>
          <dl class="details">${r.skipped.map((x) => html`<dt>${shortDate(x.date)}</dt><dd>${t(SKIPPED[x.why])}</dd>`)}</dl>` : ''}`);
      }
      onDone();
    },
  });
}

const minDate = (n) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// The person asks: a shift for a coming day, a swap, or moving a day off.
function askChange(week, kind, date, onDone) {
  const fields = [{ name: 'date', label: t(kind === 'dayoff' ? 'rota.dayoff_from' : 'money.field.date'), type: 'date', required: true }];
  if (kind === 'shift') fields.push({ name: 'shift_id', label: t('rota.shift'), type: 'select', required: true, placeholder: t('money.choose'), options: week.shifts.map((s) => ({ value: s.id, label: shiftLabel(s) })), help: t('rota.shift_help', { days: week.rules.advance_days }) });
  if (kind === 'swap') fields.push({ name: 'partner_id', label: t('rota.partner'), type: 'select', required: true, placeholder: t('money.choose'), options: week.colleagues.map((c) => ({ value: c.id, label: c.name })), help: t('rota.swap_help') });
  if (kind === 'dayoff') fields.push({ name: 'other_date', label: t('rota.dayoff_to'), type: 'date', required: true, help: t('rota.dayoff_help', { days: week.rules.min_notice_days }) });
  if (kind === 'owed') fields[0] = { ...fields[0], label: t('rota.owed_take'), help: t('rota.owed_take_help', { days: week.rules.min_notice_days }) };
  fields.push({ name: 'reason', label: t('hr.fix_reason'), type: 'textarea' });
  const dialog = formDialog(t(ASK[kind].title), formView({
    submit: t('hr.send_fix'), values: { date: date || minDate(1) }, fields,
    extra: kind === 'shift' ? html`<div class="rest-notes" aria-live="polite"></div>` : '',
  }));
  if (kind === 'shift') watchRest(dialog, (form) => ({ date: form.elements.date.value, value: form.elements.shift_id.value }));
  saveWith(dialog, 'rota.request', {
    schema: ACTIONS['rota.request'].schema,
    mapValues: (v) => ({ kind, reason: v.reason, date: v.date, shift_id: v.shift_id || null, partner_id: v.partner_id || null, other_date: v.other_date || null }),
    done: (reply) => {
      toast(t('rota.sent'));
      onDone();
    },
  });
}

function pickChange(week, date, onDone) {
  const kinds = ['dayoff', 'swap'];
  if (week.rules.self_select && week.shifts.length) kinds.unshift('shift');
  if ((week.owed || []).some((o) => o.staff_id === week.me)) kinds.push('owed');
  const dialog = formDialog(t('rota.ask_title'), html`<div class="kind-grid">${kinds.map((k) => html`
    <button type="button" class="btn kind-btn" data-kind="${k}"><strong>${t(ASK[k].title)}</strong><span class="muted">${t(ASK[k].hint)}</span></button>`)}</div>`);
  dialog.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-kind]');
    if (!btn) return;
    dialog.close();
    askChange(week, btn.dataset.kind, date, onDone);
  });
}

function editShift(shift, onDone) {
  const dialog = formDialog(shift ? shift.name : t('rota.add_shift'), formView({
    submit: t('common.save'),
    values: shift ? { ...shift, places: shift.places ? String(shift.places) : '', positions: shift.positions.join(', ') } : { status: 'active' },
    fields: [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'name_bn', label: t('cafe.name_bn') },
      { name: 'start', label: t('hr.work_start'), type: 'time', required: true },
      { name: 'end', label: t('hr.work_end'), type: 'time', required: true },
      { name: 'places', label: t('rota.places'), inputmode: 'numeric', help: t('rota.places_help') },
      { name: 'positions', label: t('rota.positions'), help: t('rota.positions_help') },
      { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }] },
    ],
  }));
  saveWith(dialog, 'rota.shift.save', {
    schema: ACTIONS['rota.shift.save'].schema,
    mapValues: (v) => ({ ...v, places: v.places || null, id: shift ? shift.id : null, version: shift ? shift.version : null }),
    done: () => {
      toast(t('setup.saved'));
      onDone();
    },
  });
}

const startOfWeek = (date) => {
  // Weeks start on Saturday in Bangladesh.
  const d = new Date(`${date}T00:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 1) % 7) * 86400000).toISOString().slice(0, 10);
};

export const rotaPage = {
  path: '/rota',
  title: 'nav.rota',
  perm: 'schedule.view|self.staff',
  mount(el, { query }) {
    let from = startOfWeek(query.from || today());
    let week = null;
    async function load() {
      try {
        const [reply, away] = await Promise.all([
          read('rota.week', { from }),
          can('self.staff') ? read('rota.unavailable').then((r) => r.data) : null,
        ]);
        week = reply.data;
        render(el, html`${staleNotice(reply.cachedAt)}
          ${outsideView(week)}${requestsView(week)}${owedView(week)}
          ${weekView(week, html`<div class="panel-head">
            <button type="button" class="btn btn-small" data-act="move" data-by="-7">${t('rota.previous')}</button>
            <button type="button" class="btn btn-small" data-act="move" data-by="0">${t('rota.this_week')}</button>
            <button type="button" class="btn btn-small" data-act="move" data-by="7">${t('rota.next')}</button>
            ${week.me ? html`<button type="button" class="btn btn-small btn-primary" data-act="ask">${t('rota.ask_title')}</button>` : ''}
            ${can('schedule.manage') && week.rows.length ? html`<button type="button" class="btn btn-small" data-act="pattern">${t('rota.pattern')}</button>` : ''}
          </div>`)}
          ${away ? unavailableView(away) : ''}
          ${can('schedule.manage') ? shiftsView(week.shifts) : ''}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', {
      move: (e, btn) => {
        const by = Number(btn.dataset.by);
        from = by ? new Date(Date.parse(`${from}T00:00:00Z`) + by * 86400000).toISOString().slice(0, 10) : startOfWeek(today());
        load();
      },
      day: (e, btn) => {
        if (can('schedule.manage')) setDay(week, btn.dataset.staff, btn.dataset.date, load);
        else pickChange(week, btn.dataset.date, load);
      },
      ask: () => pickChange(week, null, load),
      take: () => askChange(week, 'owed', null, load),
      owed: (e, btn) => resolveOwed(week.owed.find((o) => o.id === btn.dataset.id), btn.dataset.how, load),
      pattern: () => fillPattern(week, load),
      shift: (e, btn) => editShift(btn.dataset.id ? week.shifts.find((s) => s.id === btn.dataset.id) : null, load),
      answer: (e, btn) => tapWrite(btn, () => write('rota.answer', { id: btn.dataset.id, answer: btn.dataset.answer }), () => {
        toast(t(btn.dataset.answer === 'accept' ? 'rota.agreed' : 'rota.disagreed'));
        load();
      }),
      decide: (e, btn) => decideRequest('rota.decide', btn, load),
      outside: (e, btn) => tapWrite(btn, () => write('rota.outside.decide', { id: btn.dataset.id, decision: btn.dataset.decision }), load),
      unadd: () => addUnavailable(load),
      unremove: (e, btn) => tapWrite(btn, () => write('rota.unavailable.remove', { id: btn.dataset.id }), load),
      withdraw: (e, btn) => tapWrite(btn, () => write('rota.withdraw', { id: btn.dataset.id }), load),
    });
    const offArea = onArea('hr', load);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
    };
  },
};
