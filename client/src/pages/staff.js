// Staff records: the basic record (with its staff number), work hours and
// days off, and the punch PIN. Identity, emergency contacts, family and
// salary appear only for people allowed to see them (the server never sends
// them otherwise). People's changes to their own contact details, waiting
// for a decision. And one staff member's page: who they are, then a tab
// for their details, attendance, leave, pay, reviews and records.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox, facts } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { pageAt } from '../core/pages.js';
import { keepInAddress } from '../core/router.js';
import { dateShort, money } from '../core/format.js';
import { dataUrl, shrinkPhoto, thumbOf, toBase64 } from '../ui/files.js';
import { openStoredFile } from '../ui/open-file.js';
import { idCardsPdf } from './staff-card.js';
import { mountRecords } from './staff-records.js';
import { staffLettersPage } from './letters.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { hoursText } from './attendance-common.js';
import { decideRequest } from './decide-common.js';
import { onArea } from '../core/live.js';

const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
const STATUS = { draft: ['hr.draft', 'warn'], active: ['users.active', 'ok'], left: ['hr.left', 'muted'] };
const EMERGENCY_ROWS = 2;

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDER = { female: 'hr.gender.female', male: 'hr.gender.male', other: 'hr.gender.other' };
const MARITAL = { single: 'hr.marital.single', married: 'hr.marital.married', other: 'hr.marital.other' };
const PAY_METHOD = { cash: 'hr.pay.cash', bkash: 'hr.pay.bkash', nagad: 'hr.pay.nagad', bank: 'hr.pay.bank' };
const BACKGROUND = { education: 'hr.bg.education', employment: 'hr.bg.employment', training: 'hr.bg.training', references: 'hr.bg.references' };
const choices = (map) => Object.keys(map).map((k) => ({ value: k, label: t(map[k]) }));
// A background list as lines "what | where | from | to | note", and back.
const bgText = (rows) => (rows || []).map((r) => [r.what, r.where, r.from, r.to, r.note].join(' | ').replace(/( \| )+$/, '')).join('\n');
const bgRows = (text) => String(text || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((c) => c[0] || c[1])
  .map(([what = '', where = '', from = '', to = '', note = '']) => ({ what, where, from, to, note }));

// The form's fields under their headings; a heading none of whose fields
// this person may see is left out. The later, less used groups are folded.
function fieldsFor(staff, users, shifts, lists) {
  const opts = (rows) => rows.map((r) => ({ value: r.id, label: r.name }));
  const choose = t('money.choose');
  const emergency = [];
  if (can('staff.emergency')) {
    for (let i = 0; i < EMERGENCY_ROWS; i++) {
      emergency.push(
        { name: `em_name_${i}`, label: t('hr.emergency_name', { n: i + 1 }) },
        { name: `em_relation_${i}`, label: t('hr.emergency_relation') },
        { name: `em_phone_${i}`, label: t('setup.phone'), inputmode: 'tel' },
      );
    }
  }
  if (can('staff.family')) emergency.push({ name: 'family', label: t('hr.family'), type: 'textarea', help: t('hr.family_help') });
  return [
    { section: t('hr.form.person'), fields: [
      { name: 'name', label: t('users.name'), required: true },
      { name: 'name_bn', label: t('cafe.name_bn') },
      { name: 'phone', label: t('setup.phone'), inputmode: 'tel' },
      { name: 'phone2', label: t('hr.phone2'), inputmode: 'tel' },
      { name: 'email', label: t('shop.email'), inputmode: 'email' },
    ] },
    { section: t('hr.form.job'), fields: [
      { name: 'designation_id', label: t('hr.designation'), type: 'select', placeholder: choose, options: opts(lists.designations), help: t('hr.designation_help') },
      { name: 'employment_type_id', label: t('hr.employment_type'), type: 'select', placeholder: choose, options: opts(lists.employment_types) },
      { name: 'supervisor_id', label: t('hr.supervisor'), type: 'select', placeholder: t('hr.no_supervisor'), options: opts(lists.staff.filter((x) => !staff || x.id !== staff.id)) },
      { name: 'joined_on', label: t('hr.joined_on'), type: 'date' },
      {
        name: 'status', label: t('users.status'), type: 'select', required: true, help: t('hr.status_help'),
        options: (staff && staff.status !== 'draft' ? ['active', 'left'] : ['draft', 'active']).map((k) => ({ value: k, label: t(STATUS[k][0]) })),
      },
      { name: 'left_on', label: t('hr.left_on'), type: 'date', help: t('hr.left_on_help') },
    ] },
    { section: t('hr.hours_label'), fields: [
      { name: 'work_start', label: t('hr.work_start'), type: 'time', help: t('hr.work_help') },
      { name: 'work_end', label: t('hr.work_end'), type: 'time' },
      ...WEEKDAYS.map((wd, day) => ({ name: `off_${day}`, label: t('hr.day_off', { day: t(wd) }), type: 'checkbox' })),
      ...shifts.map((s, i) => ({ name: `shift_${s.id}`, label: t('hr.may_choose', { shift: s.name }), type: 'checkbox', help: i ? '' : t('hr.shift_list_help') })),
    ] },
    { section: t('hr.form.sign_in'), fields: [
      {
        name: 'user_id', label: t('hr.sign_in'), type: 'select', placeholder: t('hr.no_sign_in'), help: t('hr.sign_in_help'),
        options: users.filter((u) => !u.linked || (staff && staff.user_id === u.id)).map((u) => ({ value: u.id, label: u.name })),
      },
      { name: 'pin', label: t(staff && staff.pin_set ? 'hr.new_pin' : 'hr.pin'), type: 'password', inputmode: 'numeric', autocomplete: 'new-password', help: t(staff && staff.pin_set ? 'hr.new_pin_help' : 'hr.pin_help') },
    ] },
    { section: t('hr.form.pay'), fields: can('salary.edit') ? [
      { name: 'salary', label: t('hr.salary'), inputmode: 'decimal', help: t('hr.salary_help') },
      { name: 'overtime_rate', label: t('hr.overtime_rate'), inputmode: 'decimal', help: t('hr.overtime_rate_help') },
      { name: 'pay_method', label: t('hr.pay_method'), type: 'select', placeholder: choose, options: choices(PAY_METHOD) },
      { name: 'pay_account', label: t('hr.pay_account'), help: t('hr.pay_account_help') },
    ] : [] },
    { group: t('hr.form.personal'), fields: [
      { name: 'father_name', label: t('hr.father') },
      { name: 'mother_name', label: t('hr.mother') },
      { name: 'gender', label: t('hr.gender'), type: 'select', placeholder: choose, options: choices(GENDER) },
      { name: 'blood_group', label: t('hr.blood_group'), type: 'select', placeholder: choose, options: BLOOD.map((b) => ({ value: b, label: b })) },
      { name: 'marital_status', label: t('hr.marital'), type: 'select', placeholder: choose, options: choices(MARITAL) },
      ...(can('staff.identity') ? [
        { name: 'birth_date', label: t('hr.birth_date'), type: 'date' },
        { name: 'nid', label: t('hr.nid') },
        { name: 'address', label: t('hr.address'), type: 'textarea' },
        { name: 'permanent_address', label: t('hr.permanent_address'), type: 'textarea' },
      ] : []),
    ] },
    { group: t('hr.form.emergency'), fields: emergency },
    { group: t('hr.form.skills'), fields: [
      { name: 'skills', label: t('hr.skills'), type: 'textarea' },
      { name: 'languages', label: t('hr.languages') },
      { name: 'computer_skills', label: t('hr.computer_skills') },
      ...Object.keys(BACKGROUND).map((k) => ({ name: `bg_${k}`, label: t(BACKGROUND[k]), type: 'textarea', help: t('hr.bg_help') })),
    ] },
  ].filter((part) => part.fields.length);
}

function valuesOf(staff) {
  if (!staff) return { status: 'draft', off_5: true };
  const values = { ...staff, salary: staff.salary ? String(staff.salary) : '', overtime_rate: staff.overtime_rate ? String(staff.overtime_rate) : '' };
  for (const k of Object.keys(BACKGROUND)) values[`bg_${k}`] = bgText((staff.background || {})[k]);
  for (const day of staff.days_off) values[`off_${day}`] = true;
  for (const id of staff.shift_ids) values[`shift_${id}`] = true;
  (staff.emergency || []).forEach((e, i) => {
    values[`em_name_${i}`] = e.name;
    values[`em_relation_${i}`] = e.relation;
    values[`em_phone_${i}`] = e.phone;
  });
  return values;
}

function openStaff(staff, users, shifts, lists, onSaved) {
  const dialog = formDialog(staff ? staff.name : t('hr.add_staff'), formView({
    submit: t('common.save'),
    values: valuesOf(staff),
    fields: fieldsFor(staff, users, shifts, lists),
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['staff.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => {
      const out = { ...v, id: staff ? staff.id : null, version: staff ? staff.version : null };
      out.days_off = WEEKDAYS.map((wd, day) => day).filter((day) => v[`off_${day}`]).map((day) => ({ day }));
      out.shift_ids = shifts.filter((s) => v[`shift_${s.id}`]).map((s) => ({ id: s.id }));
      out.emergency = [];
      for (let i = 0; i < EMERGENCY_ROWS; i++) {
        if (`em_name_${i}` in v) out.emergency.push({ name: v[`em_name_${i}`], relation: v[`em_relation_${i}`], phone: v[`em_phone_${i}`] });
      }
      for (const k of Object.keys(BACKGROUND)) out[k] = bgRows(v[`bg_${k}`]);
      for (const k of ['email', 'user_id', 'joined_on', 'left_on', 'work_start', 'work_end', 'pin', 'birth_date', 'salary', 'overtime_rate', 'gender', 'blood_group', 'marital_status',
        'designation_id', 'employment_type_id', 'supervisor_id', 'pay_method']) if (out[k] === '') out[k] = null;
      return out;
    },
    onSubmit: (v) => write('staff.save', v),
    onSaved: (reply) => {
      dialog.close();
      toast(t('setup.saved'));
      onSaved(reply.record_id);
    },
  });
}

// The ID cards of these people, as a PDF download.
async function downloadCards(ids) {
  if (!ids.length) return;
  toast(t('card.making'));
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await idCardsPdf(ids)], { type: 'application/pdf' }));
    a.download = ids.length === 1 ? 'id-card.pdf' : `id-cards-${ids.length}.pdf`;
    a.click();
  } catch (err) {
    toast(errorText(err), 'error');
  }
}

export const staffPage = {
  path: '/staff',
  title: 'nav.staff',
  perm: 'staff.view',
  mount(el) {
    let users = [];
    let shifts = [];
    let lists = { designations: [], employment_types: [], staff: [] };
    let items = [];
    const columns = [
      { label: t('hr.number'), cell: (s) => s.number, kind: 'nowrap' },
      { label: t('users.name'), cell: (s) => html`<strong>${s.name}</strong>${s.position ? html`<br><span class="muted">${s.position}</span>` : ''}` },
      { label: t('hr.sign_in'), cell: (s) => s.user_name },
      { label: t('hr.hours_label'), cell: (s) => hoursText(s), kind: 'nowrap' },
      { label: t('hr.pin'), cell: (s) => (s.pin_set ? chip(t('hr.pin_set'), 'ok') : chip(t('hr.pin_missing'), 'muted')), kind: 'nowrap' },
      { label: t('users.status'), cell: (s) => chip(t(STATUS[s.status][0]), STATUS[s.status][1]), kind: 'nowrap', filter: 'status' },
    ];
    if (can('salary.view')) columns.splice(3, 0, { label: t('hr.salary'), cell: (s) => (s.salary ? money(s.salary) : ''), kind: 'num' });
    const list = mountList(el, {
      key: 'staff',
      action: 'staff.list',
      area: 'hr',
      searchLabel: t('hr.search'),
      empty: t('hr.no_staff_yet'),
      emptySearch: t('list.no_match'),
      filters: [{ name: 'status', label: t('hr.all_staff'), options: [{ value: 'active', label: t('users.active') }, { value: 'left', label: t('hr.left') }] }],
      initial: { status: 'active' },
      onData: (data) => {
        users = data.users;
        shifts = data.shifts;
        lists = data.lists;
        items = data.items;
      },
      tools: html`<button type="button" class="btn" data-act="tool" data-tool="cards" title="${t('card.print_all_title')}" aria-label="${t('card.print_all_title')}">${t('card.print_all')}</button>
        ${can('staff.edit') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${adds(t('hr.add_staff'))}</button>` : ''}`,
      columns,
      onRow: (staff) => {
        location.hash = `#/staff/one?id=${staff.id}`;
      },
      onTool: (tool) => (tool === 'cards' ? downloadCards(items.filter((x) => x.status === 'active').map((x) => x.id))
        : openStaff(null, users, shifts, lists, (id) => {
          location.hash = `#/staff/one?id=${id}`;
        })),
    });
    return () => list.destroy();
  },
};

// A change's fields, before → after, where they differ.
const CHANGE_FIELDS = [['phone', 'setup.phone'], ['email', 'shop.email'], ['address', 'hr.address']];
function changeLines(c) {
  return CHANGE_FIELDS.filter(([k]) => c[k] !== c.before[k]).map(([k, label]) => html`<span>${t(label)}: <span class="muted">${c.before[k] || '—'}</span> → <strong>${c[k] || '—'}</strong></span>`);
}

export const staffChangesPage = {
  path: '/staff/changes',
  title: 'nav.staff_changes',
  perm: 'staff.edit',
  mount(el) {
    async function load() {
      try {
        const { items } = (await read('staff.details.waiting')).data;
        render(el, html`<section class="panel"><p class="help">${t('hr.changes_help')}</p>
          ${items.length ? html`<ul class="waiting-list">${items.map((c) => html`<li class="check-item">
            <span><strong>${c.staff_name}</strong></span>${changeLines(c)}
            <span class="check-actions">
              <button type="button" class="btn btn-small btn-primary" data-act="decide" data-id="${c.id}" data-decision="accept">${t('hr.accept')}</button>
              <button type="button" class="btn btn-small" data-act="decide" data-id="${c.id}" data-decision="reject">${t('hr.reject')}</button>
            </span></li>`)}</ul>` : emptyState(t('hr.no_changes'))}</section>`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', { decide: (e, btn) => decideRequest('staff.details.decide', btn, load) });
    const offArea = onArea('hr', load);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
    };
  },
};

// ---- One staff member's page: who they are, then a tab for each side of them ----------

const MISSING = {
  father_name: 'hr.father', mother_name: 'hr.mother', birth_date: 'hr.birth_date', gender: 'hr.gender', address: 'hr.address', permanent_address: 'hr.permanent_address',
  phone: 'setup.phone', designation_id: 'hr.designation', department_id: 'hr.department', employment_type_id: 'hr.employment_type', joined_on: 'hr.joined_on',
  emergency: 'hr.emergency', nid: 'hr.nid', photo_id: 'hr.photo',
};
const DECISION = { confirm: 'hr.prob.confirm', extend: 'hr.prob.extend', not_confirmed: 'hr.prob.not_confirmed' };
// A probation decision already made, said in full: what, and by whom.
const DECIDED = { confirm: 'hr.prob.did.confirm', extend: 'hr.prob.did.extend', not_confirmed: 'hr.prob.did.not_confirmed' };

const row = (label, value) => (value ? html`<dt>${t(label)}</dt><dd>${value}</dd>` : '');

// The top of the page: photo, name, job and status, and what can be done
// with the record in one row (the rest folds under "More").
function headView(s, photoUrl) {
  const edit = can('staff.edit');
  return html`<section class="panel staff-head">
      <div class="staff-photo">${photoUrl ? html`<img src="${photoUrl}" alt="${s.name}">` : html`<span>${t('hr.no_photo')}</span>`}</div>
      <div><h2 class="section-title">${s.name} ${chip(t(STATUS[s.status][0]), STATUS[s.status][1])}</h2>
        <p class="muted">${facts([s.number && t('me.staff_number', { number: s.number }), (s.designation || s.position) && `${t('hr.designation')}: ${s.designation || s.position}`, s.department && `${t('hr.department')}: ${s.department}`].filter(Boolean).join(' · '))}</p>
        <div class="check-actions">
          ${edit && s.status === 'draft' ? html`<button type="button" class="btn btn-primary" data-act="activate">${t('hr.activate')}</button>` : ''}
          ${edit ? html`<button type="button" class="btn btn-small" data-act="edit">${t('common.edit')}</button>` : ''}
          <button type="button" class="btn btn-small" data-act="card">${t('card.download')}</button>
          ${edit ? html`<label class="btn btn-small">${t(s.photo_id ? 'hr.change_photo' : 'hr.add_photo')}<input type="file" accept="image/*" data-role="photo" hidden></label>` : ''}
          <a class="btn btn-small" href="#/staff/file?id=${s.id}">${t('hr.print_file')}</a>
        </div></div></section>
    ${s.status === 'draft' && s.missing.length ? html`<p class="notice notice-warn">${t('hr.missing', { items: s.missing.map((k) => t(MISSING[k])).join(', ') })}</p>` : ''}
    ${s.status === 'draft' && s.docs_missing.length ? html`<p class="notice notice-warn">${t('hr.docs_missing', { items: s.docs_missing.join(', ') })}</p>` : ''}`;
}

function detailsView(s) {
  return html`${s.probation_end ? html`<section class="panel"><h2 class="section-title">${t('hr.probation')}</h2><p>${t('hr.probation_ends', { date: dateShort(s.probation_end) })}</p>
      ${can('staff.edit') ? html`<div class="form-actions">${Object.keys(DECISION).map((d) => html`<button type="button" class="btn ${d === 'confirm' ? 'btn-primary' : ''}" data-act="probation" data-decision="${d}">${t(DECISION[d])}</button>`)}</div>` : ''}</section>` : ''}
    <section class="panel"><dl class="details">
      ${row('cafe.name_bn', s.name_bn)}${row('hr.father', s.father_name)}${row('hr.mother', s.mother_name)}${row('hr.gender', s.gender && t(GENDER[s.gender]))}
      ${row('hr.blood_group', s.blood_group)}${row('hr.marital', s.marital_status && t(MARITAL[s.marital_status]))}${row('hr.birth_date', s.birth_date && dateShort(s.birth_date))}
      ${row('setup.phone', s.phone)}${row('hr.phone2', s.phone2)}${row('shop.email', s.email)}${row('hr.address', s.address)}${row('hr.permanent_address', s.permanent_address)}
      ${row('hr.nid', s.nid)}${row('hr.pay_method', s.pay_method && `${t(PAY_METHOD[s.pay_method])}${s.pay_account ? ` · ${s.pay_account}` : ''}`)}${row('hr.employment_type', s.employment_type)}${row('hr.supervisor', s.supervisor)}${row('hr.joined_on', s.joined_on && dateShort(s.joined_on))}
      ${row('hr.confirmed_on', s.confirmed_on && dateShort(s.confirmed_on))}${row('hr.skills', s.skills)}${row('hr.languages', s.languages)}${row('hr.computer_skills', s.computer_skills)}
      ${s.activation_note ? row('hr.activation_note', s.activation_note) : ''}</dl>
      ${Object.keys(BACKGROUND).filter((k) => (s.background[k] || []).length).map((k) => html`<h3 class="kind-group">${t(BACKGROUND[k])}</h3>
        <ul class="moves">${s.background[k].map((r) => html`<li><span class="pairs"><strong>${r.what}</strong>${r.where ? html`<span>${r.where}</span>` : ''}</span><span class="muted">${[r.from, r.to].filter(Boolean).join('–')} ${r.note}</span></li>`)}</ul>`)}
      ${s.probation.length ? html`<h3 class="kind-group">${t('hr.probation')}</h3><dl class="details">${s.probation.map((p) => html`<dt>${dateShort(p.on)}</dt>
        <dd>${t(DECIDED[p.decision], { by: p.by, months: p.months })}${p.reason ? html`<br><span class="muted">${p.reason}</span>` : ''}</dd>`)}</dl>` : ''}</section>`;
}

// What is kept about the person: documents on file, letters, what they
// hold and what was recorded about them, plans and records.
function recordsView(s) {
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('hr.documents')}</h2>
      ${can('staff.edit') ? html`<button type="button" class="btn btn-small" data-act="add-doc">${adds(t('hr.add_document'), true)}</button>` : ''}</div>
      ${s.documents.length ? html`<ul class="moves">${s.documents.map((d) => html`<li><span><button type="button" class="link-btn" data-act="open-doc" data-id="${d.id}"><strong>${d.category}</strong></button>
        ${d.current ? '' : chip(t('hr.earlier_version'), 'muted')} ${d.sensitive ? chip(t('docs.sensitive'), 'warn') : ''}</span>
        <span class="muted">${d.doc_date ? t('hr.doc_dated', { date: dateShort(d.doc_date) }) : t('hr.doc_added', { date: dateShort(d.created_at) })}${d.expires_on ? ` · ${t('docs.expires', { date: dateShort(d.expires_on) })}` : ''}</span></li>`)}</ul>`
    : emptyState(t('hr.no_documents'))}</section>
    <div data-role="letters"></div>
    ${s.assets.length || s.incidents.length || s.trainings.length ? html`<section class="panel"><h2 class="section-title">${t('hr.held_and_done')}</h2><dl class="details">
      ${s.assets.map((a) => html`<dt>${t('hr.holds')}</dt><dd>${a.name}${a.serial ? html` <span class="muted">${t('hr.serial_no', { serial: a.serial })}</span>` : ''}</dd>`)}
      ${s.incidents.map((r) => html`<dt>${dateShort(r.date)}</dt><dd>${t(r.kind === 'complaint' ? 'hr.was.complaint' : 'hr.was.incident', { title: r.title })}</dd>`)}
      ${s.trainings.map((r) => html`<dt>${dateShort(r.date)}</dt><dd>${t('hr.was.training', { title: r.title })}</dd>`)}</dl></section>` : ''}
    <div data-role="records"></div>`;
}

// Another page's part shown here: its code loads when it is first asked
// for. run(page) draws it and returns the way to take it away.
function lazily(el, path, run) {
  let off = null;
  let gone = false;
  render(el, html`<div aria-busy="true"></div>`);
  pageAt(path).then((page) => {
    if (!gone) off = run(page) || null;
  }).catch(() => {
    if (!gone) render(el, errorBox(t('err.network'), true));
  });
  return () => {
    gone = true;
    if (off) off();
  };
}

// The page's own tabs: [name, label, who sees it, how it is drawn]. Each
// is the view its own page already has for one person, read with the same
// action, so each shows only to those that view is for (the server sends
// nothing else). A tab's figures are read when it is opened.
const TABS = [
  ['details', 'hr.details', 'staff.view', (box, s) => render(box, detailsView(s))],
  ['attendance', 'nav.attendance', 'attendance.view', (box, s, query) => lazily(box, '/attendance', (page) => page.person(box, { id: s.id, month: query.month }, false))],
  ['leave', 'nav.leave', 'leave.approve', (box, s) => lazily(box, '/leave', (page) => page.person(box, s.id))],
  ['pay', 'tab.pay', 'payroll.view', (box, s) => lazily(box, '/me/pay', (page) => page.show(box, s.id))],
  ['reviews', 'nav.reviews', 'performance.manage', (box, s) => lazily(box, '/reviews', (page) => page.person(box, s.id))],
  ['records', 'hr.tab_records', 'staff.view', (box, s) => {
    render(box, recordsView(s));
    const offLetters = staffLettersPage.mount(box.querySelector('[data-role="letters"]'), { query: { id: s.id } });
    const offRecords = mountRecords(box.querySelector('[data-role="records"]'), s.id);
    return () => {
      offLetters();
      offRecords();
    };
  }],
];

function addDocument(s, categories, onDone) {
  const dialog = formDialog(t('hr.add_document'), formView({
    submit: t('common.save'),
    fields: [
      { name: 'category_id', label: t('intake.file.category'), type: 'select', required: true, placeholder: t('money.choose'), options: categories.map((c) => ({ value: c.id, label: c.name })) },
      { name: 'file', label: t('hr.file'), type: 'file', required: true },
      { name: 'doc_date', label: t('intake.file.date'), type: 'date' },
      { name: 'expires_on', label: t('intake.file.expires'), type: 'date' },
      { name: 'note', label: t('money.field.note') },
    ],
  }));
  const form = dialog.querySelector('form.form');
  form.elements.file.setAttribute('accept', 'image/*,application/pdf');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const file = form.elements.file.files[0];
    if (!file || !form.elements.category_id.value) return;
    whileBusy(form.querySelector('[type="submit"]'), t('common.saving'), async () => {
      try {
        const image = file.type.startsWith('image/');
        const bytes = image ? (await shrinkPhoto(file)).bytes : new Uint8Array(await file.arrayBuffer());
        const reply = await write('staff.doc.add', {
          staff_id: s.id, category_id: form.elements.category_id.value, name: image ? file.name.replace(/\.[^.]+$/, '.jpg') : file.name, mime: image ? 'image/jpeg' : file.type,
          data: toBase64(bytes), doc_date: form.elements.doc_date.value || null, expires_on: form.elements.expires_on.value || null, note: form.elements.note.value || null,
        });
        if (reply.status !== 'saved') {
          const first = Object.values(reply.error.fields || {})[0];
          form.querySelector('.form-error').textContent = first ? t(first.code, first.params) : t('err.server');
          return;
        }
        dialog.close();
        onDone();
      } catch (err) {
        form.querySelector('.form-error').textContent = errorText(err);
      }
    });
  });
}

function probationStep(s, decision, onDone) {
  const fields = [
    ...(decision === 'extend' ? [{ name: 'months', label: t('hr.prob.months'), inputmode: 'numeric', required: true }] : []),
    ...(decision === 'confirm' ? [{ name: 'on', label: t('hr.prob.on'), type: 'date', help: t('hr.prob.on_help') }] : []),
    { name: 'reason', label: t('books.reason'), type: 'textarea', required: decision !== 'confirm', help: decision === 'not_confirmed' ? t('hr.prob.not_help') : '' },
  ];
  const dialog = formDialog(t(DECISION[decision]), formView({ submit: t(DECISION[decision]), fields, values: { on: s.probation_end } }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['staff.probation'].schema, busyLabel: t('common.saving'),
    mapValues: (v) => ({ id: s.id, decision, months: v.months ? Number(v.months) : null, reason: v.reason || null, on: v.on || null }),
    onSubmit: (v) => write('staff.probation', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

export const staffOnePage = {
  path: '/staff/one',
  title: 'nav.staff_one',
  perm: 'staff.view',
  mount(el, { query }) {
    let s = null;
    let photoUrl = '';
    let choicesOf = null;
    const tabs = TABS.filter((x) => can(x[2]));
    let tab = tabs.some((x) => x[0] === query.tab) ? query.tab : 'details';
    let offTab = () => {};
    function showTab() {
      offTab();
      for (const btn of el.querySelectorAll('[data-tab]')) {
        btn.classList.toggle('is-current', btn.dataset.tab === tab);
        btn.setAttribute('aria-pressed', String(btn.dataset.tab === tab));
      }
      offTab = tabs.find((x) => x[0] === tab)[3](el.querySelector('[data-role="tab-body"]'), s, query) || (() => {});
    }
    async function load() {
      try {
        s = (await read('staff.get', { id: query.id })).data;
        if (s.photo_id && !photoUrl) {
          const { data } = await read('files.get', { id: s.photo_id });
          photoUrl = dataUrl(data.mime, data.data);
        }
        render(el, html`${headView(s, photoUrl)}
          <nav class="tabs" aria-label="${s.name}">${tabs.map(([name, label]) => html`<button type="button" class="tab-link" data-act="tab" data-tab="${name}">${t(label)}</button>`)}</nav>
          <div data-role="tab-body"></div>`);
        showTab();
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    // The edit form's choices come with the staff list.
    const listData = async () => {
      choicesOf = choicesOf || (await read('staff.list', { limit: 25 })).data;
      return choicesOf;
    };
    const onChange = async (e) => {
      if (e.target.dataset.role !== 'photo' || !e.target.files[0]) return;
      const file = e.target.files[0];
      try {
        const shrunk = await shrinkPhoto(file);
        await write('staff.photo', { id: s.id, name: 'photo.jpg', mime: 'image/jpeg', data: toBase64(shrunk.bytes), thumb: await thumbOf(file) });
        photoUrl = '';
        load();
      } catch (err) {
        toast(errorText(err), 'error');
      }
    };
    el.addEventListener('change', onChange);
    const off = on(el, 'click', {
      edit: async () => {
        const d = await listData();
        openStaff(s, d.users, d.shifts, d.lists, load);
      },
      card: (e, btn) => whileBusy(btn, t('card.making'), () => downloadCards([s.id])),
      activate: (e, btn) => {
        if (!s.missing.length && !s.docs_missing.length) return tapWrite(btn, () => write('staff.activate', { id: s.id }), load);
        const dialog = formDialog(t('hr.activate'), formView({ submit: t('hr.activate'), fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true, help: t('hr.activate_help') }] }));
        bindForm(dialog.querySelector('form.form'), {
          schema: ACTIONS['staff.activate'].schema, busyLabel: t('common.saving'),
          mapValues: (v) => ({ id: s.id, reason: v.reason }),
          onSubmit: (v) => write('staff.activate', v),
          onSaved: () => {
            dialog.close();
            load();
          },
        });
        return null;
      },
      probation: (e, btn) => probationStep(s, btn.dataset.decision, load),
      'add-doc': async () => addDocument(s, (await read('staff.doc_categories')).data.items, load),
      'open-doc': (e, btn) => openStoredFile(btn.dataset.id),
      // The tab stays in the address, so Back and a reload return to it.
      tab: (e, btn) => {
        tab = btn.dataset.tab;
        keepInAddress('tab', tab);
        showTab();
      },
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      offTab();
      el.removeEventListener('change', onChange);
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  },
};

// A person's attendance by its own address: their page at that tab; for
// someone who may not open staff pages, the month alone.
export const staffAttendancePage = {
  path: '/attendance/person',
  title: 'nav.attendance',
  perm: 'attendance.view',
  mount: (el, { query }) => (can('staff.view') ? staffOnePage.mount(el, { query: { tab: 'attendance', ...query } }) : lazily(el, '/attendance', (page) => page.person(el, query, true))),
};
