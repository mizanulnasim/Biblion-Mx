// Leave: my balance and my leave, asking for leave (with the days it takes
// shown before sending), and, for managers, leave waiting for them, leave
// coming up, everyone's balance, recording leave for someone, and (for
// shareholders) adjusting a balance with a reason.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { chip, emptyState, errorBox, facts, staleNotice } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { getLang, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { dateShort, monthLabel, today } from '../core/format.js';
import { shrinkPhoto, toBase64 } from '../ui/files.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { decideRequest } from './decide-common.js';
import { leaveTypeName } from './leave-common.js';

const STATUS = { waiting: ['hr.fix.waiting', 'warn'], approved: ['hr.fix.approved', 'ok'], declined: ['hr.fix.declined', 'danger'], cancelled: ['leave.cancelled', 'muted'] };
const HALF = { first: 'leave.half.first', second: 'leave.half.second' };
// The kinds of leave (built in, and those shareholders added), from the server.
let types = [];
const kindName = (id) => {
  const type = types.find((x) => x.id === id);
  return type ? leaveTypeName(type) : id;
};
const shortDate = (date) => dateShort(`${date}T06:00:00Z`);
const days = (n) => t('leave.days', { count: n });

function span(l) {
  return l.from === l.to ? shortDate(l.from) : t('leave.span', { from: shortDate(l.from), to: shortDate(l.to) });
}

function leaveLine(l, { who = false, actions = '' } = {}) {
  return html`<li class="check-item">
    <span class="pairs">${who ? html`<strong>${l.staff_name}</strong>` : ''}<strong>${span(l)}</strong></span>
    <span class="pairs"><span>${kindName(l.kind)}</span>${l.half ? html`<span>${t(HALF[l.half])}</span>` : ''}<span>${days(l.days)}</span>${chip(t(STATUS[l.status][0]), STATUS[l.status][1])}</span>
    <span>“${l.reason}”</span>
    ${l.decide_note ? html`<span class="muted">${t('hr.note', { note: l.decide_note })}</span>` : ''}
    ${l.cancel_reason ? html`<span class="muted">${t('leave.cancel_note', { note: l.cancel_reason })}</span>` : ''}
    ${actions ? html`<span class="check-actions">${actions}</span>` : ''}
  </li>`;
}

function balanceView(b) {
  return html`<p class="leave-left"><strong>${t('leave.balance', { days: days(b.balance) })}</strong></p>
    <p class="muted">${facts(t('leave.balance_parts', { earned: days(b.earned), adjusted: days(b.adjusted), used: days(b.used), waiting: days(b.waiting) }))}</p>
    <p class="muted">${!b.earning_from ? t('leave.earning_after_probation') : b.earning_from > today() ? t('leave.earning_from', { date: shortDate(b.earning_from) }) : t('leave.earning_since', { date: shortDate(b.earning_from) })}</p>`;
}

// Days off owed for working a weekly day off: still owed, taken, or settled.
const OWED = { owed: 'leave.owed_open', given: 'leave.owed_given', settled: 'leave.owed_settled' };
function owedView(list = []) {
  if (!list.length) return '';
  const open = list.filter((o) => o.status === 'owed').length;
  return html`<h3 class="kind-group">${t('leave.owed_title', { count: open })}</h3>
    <dl class="details">${list.map((o) => html`<dt>${shortDate(o.date)}</dt><dd>${t(OWED[o.status], { reason: o.reason, date: o.off_date ? shortDate(o.off_date) : '', note: o.note })}</dd>`)}</dl>`;
}

function mineView(mine) {
  const now = today();
  return html`<section class="panel">
    <h2 class="section-title">${t('leave.mine')}</h2>
    ${balanceView(mine.balance)}
    ${owedView(mine.owed)}
    <div class="form-actions"><button type="button" class="btn btn-primary" data-act="apply">${t('leave.ask')}</button>
      <button type="button" class="btn" data-act="history" data-id="">${t('leave.history')}</button></div>
    ${mine.items.length ? html`<ul class="waiting-list">${mine.items.map((l) => leaveLine(l, {
      actions: l.status === 'waiting' || (l.status === 'approved' && l.from > now)
        ? html`<button type="button" class="btn btn-small" data-act="cancel" data-id="${l.id}">${t('leave.cancel')}</button>` : '',
    }))}</ul>` : emptyState(t('leave.none'))}
  </section>`;
}

function overviewView(o) {
  return html`
    ${o.waiting.length ? html`<section class="panel waiting"><h2 class="section-title">${t('leave.waiting', { count: o.waiting.length })}</h2>
      <ul class="waiting-list">${o.waiting.map((l) => leaveLine(l, { who: true, actions: html`
        <button type="button" class="btn btn-small btn-primary" data-act="decide" data-id="${l.id}" data-decision="accept">${t('hr.accept')}</button>
        <button type="button" class="btn btn-small" data-act="decide" data-id="${l.id}" data-decision="reject">${t('hr.reject')}</button>` }))}</ul></section>` : ''}
    <section class="panel"><div class="panel-head"><h2 class="section-title">${t('leave.upcoming')}</h2>
        <button type="button" class="btn btn-small" data-act="calendar">${t('leave.calendar')}</button></div>
      <div class="list-bar"><button type="button" class="btn btn-primary" data-act="record">${adds(t('leave.record'))}</button></div>
      ${o.upcoming.length ? html`<ul class="waiting-list">${o.upcoming.map((l) => leaveLine(l, { who: true, actions: html`
        <button type="button" class="btn btn-small" data-act="cancel" data-id="${l.id}">${t('leave.cancel')}</button>
        ${can('acc.approve') ? html`<button type="button" class="btn btn-small" data-act="override" data-id="${l.id}" data-decision="decline">${t('leave.override')}</button>` : ''}` }))}</ul>` : emptyState(t('leave.none_upcoming'))}
    </section>
    <section class="panel"><h2 class="section-title">${t('leave.balances')}</h2>
      <div class="list-body"><table class="table">
        <thead><tr><th scope="col">${t('users.name')}</th><th scope="col">${t('leave.left')}</th><th scope="col">${t('leave.earned')}</th><th scope="col">${t('leave.used')}</th><th scope="col">${t('leave.waiting_col')}</th>${can('leave.adjust') ? html`<th scope="col"></th>` : ''}</tr></thead>
        <tbody>${o.balances.map((b) => html`<tr>
          <td data-label="${t('users.name')}"><span>${nameLink(b.staff.id, b.staff.name)}</span></td>
          <td data-label="${t('leave.left')}" class="num"><span>${days(b.balance)}</span></td>
          <td data-label="${t('leave.earned')}" class="num"><span>${days(b.earned)}${b.adjusted ? ` (${b.adjusted > 0 ? '+' : ''}${days(b.adjusted)})` : ''}</span></td>
          <td data-label="${t('leave.used')}" class="num"><span>${days(b.used)}</span></td>
          <td data-label="${t('leave.waiting_col')}" class="num"><span>${days(b.waiting)}</span></td>
          ${can('leave.adjust') ? html`<td><span><button type="button" class="btn btn-small" data-act="adjust" data-id="${b.staff.id}">${t('leave.adjust')}</button></span></td>` : ''}
        </tr>`)}</tbody></table></div>
    </section>`;
}

// Asks for leave (staffId: recording it for someone). The days it takes and
// what's left are shown as the dates are picked.
function applyDialog({ staff = null, onDone }) {
  const fields = [
    { name: 'kind', label: t('leave.kind'), type: 'select', required: true, options: types.filter((x) => x.status === 'active').map((x) => ({ value: x.id, label: leaveTypeName(x) })) },
    { name: 'from', label: t('leave.from'), type: 'date', required: true },
    { name: 'to', label: t('leave.to'), type: 'date', required: true },
    { name: 'half', label: t('leave.half'), type: 'select', placeholder: t('leave.half.whole'), options: Object.keys(HALF).map((k) => ({ value: k, label: t(HALF[k]) })), help: t('leave.half_help') },
    { name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true },
    { name: 'paper', label: t('leave.paper'), type: 'file', help: t('leave.paper_help') },
  ];
  if (staff) fields.unshift({ name: 'staff_id', label: t('nav.staff'), type: 'select', required: true, placeholder: t('money.choose'), options: staff.map((s) => ({ value: s.staff.id, label: s.staff.name })) });
  const dialog = formDialog(t(staff ? 'leave.record' : 'leave.ask'), formView({
    submit: t(staff ? 'common.save' : 'hr.send_fix'),
    values: { kind: 'paid', from: today(), to: today() },
    fields,
    extra: html`<p class="notice" data-role="preview" hidden></p>`,
  }));
  const form = dialog.querySelector('form.form');
  const slot = form.querySelector('[data-role="preview"]');
  // A half day: only for one date, and a kind that allows it.
  const halfField = form.elements.half.closest('.field');
  form.elements.paper.setAttribute('accept', 'image/*,application/pdf');
  const showHalf = () => {
    const type = types.find((x) => x.id === form.elements.kind.value);
    halfField.hidden = !(type && type.half_days && form.elements.from.value && form.elements.from.value === form.elements.to.value);
    form.elements.paper.required = Boolean(type && type.needs_paper);
    if (halfField.hidden) form.elements.half.value = '';
  };
  async function preview() {
    showHalf();
    const v = { staff_id: form.elements.staff_id ? form.elements.staff_id.value || null : null, from: form.elements.from.value, to: form.elements.to.value, half: form.elements.half.value || null };
    if (!v.from || !v.to || v.to < v.from || (staff && !v.staff_id)) {
      slot.hidden = true;
      return;
    }
    try {
      const { data } = await read('leave.preview', v);
      slot.textContent = t('leave.preview', { days: days(data.days), left: days(data.balance.balance) });
      slot.hidden = false;
    } catch (err) {
      slot.hidden = true;
    }
  }
  form.addEventListener('change', preview);
  preview();
  bindForm(form, {
    schema: ACTIONS['leave.apply'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, paper: undefined, staff_id: v.staff_id || null, half: v.half || null }),
    onSubmit: async (v) => {
      // The paper, a photo made smaller or a PDF, goes with it.
      const file = form.elements.paper.files[0];
      if (!file) return write('leave.apply', v);
      const image = file.type.startsWith('image/');
      const bytes = image ? (await shrinkPhoto(file)).bytes : new Uint8Array(await file.arrayBuffer());
      return write('leave.apply', { ...v, paper_name: image ? file.name.replace(/\.[^.]+$/, '.jpg') : file.name, paper_mime: image ? 'image/jpeg' : file.type, paper_data: toBase64(bytes) });
    },
    onSaved: (reply) => {
      dialog.close();
      toast(t(reply.data && reply.data.final ? 'leave.recorded' : 'hr.fix_sent'));
      onDone();
    },
  });
}

function cancelDialog(id, onDone) {
  const dialog = formDialog(t('leave.cancel'), formView({
    submit: t('leave.cancel'),
    fields: [{ name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['leave.cancel'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id }),
    onSubmit: (v) => write('leave.cancel', v),
    onSaved: () => {
      dialog.close();
      toast(t('leave.cancelled_toast'));
      onDone();
    },
  });
}

// opening: from Getting started, so the reason is the opening balance's.
function adjustDialog(person, onDone, opening) {
  const dialog = formDialog(t('leave.adjust_title', { name: person.staff.name }), formView({
    submit: t('common.save'),
    values: { reason: opening ? t('leave.opening_reason') : '' },
    fields: [
      { name: 'days', label: t('leave.adjust_days'), inputmode: 'decimal', required: true, help: t('leave.adjust_help') },
      { name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['leave.adjust'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, staff_id: person.staff.id }),
    onSubmit: (v) => write('leave.adjust', v),
    onSaved: () => {
      dialog.close();
      toast(t('setup.saved'));
      onDone();
    },
  });
}

// A shareholder changes a decision already made, with a reason.
function overrideDialog(id, decision, onDone) {
  const dialog = formDialog(t('leave.override'), formView({
    submit: t('leave.override'), fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true, help: t('leave.override_help') }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['leave.override'].schema, busyLabel: t('common.saving'),
    mapValues: (v) => ({ id, decision, reason: v.reason }),
    onSubmit: (v) => write('leave.override', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

// Who is on leave each day of a month.
async function calendarDialog(month) {
  const dialog = formDialog(t('leave.calendar'), html`<div class="leave-cal" aria-busy="true"></div>`);
  const slot = dialog.querySelector('.leave-cal');
  const draw = async (m) => {
    const { data } = await read('leave.calendar', { month: m });
    const first = new Date(`${data.month}-01T00:00:00Z`);
    const dates = [];
    for (let d = first; d.toISOString().slice(0, 7) === data.month; d = new Date(d.getTime() + 86400000)) dates.push(d.toISOString().slice(0, 10));
    const shift = (n) => {
      const d = new Date(first);
      d.setUTCMonth(d.getUTCMonth() + n);
      return d.toISOString().slice(0, 7);
    };
    render(slot, html`<div class="form-actions"><button type="button" class="btn btn-small" data-month="${shift(-1)}">‹</button>
        <strong>${monthLabel(data.month)}</strong><button type="button" class="btn btn-small" data-month="${shift(1)}">›</button></div>
      <ul class="moves">${dates.map((date) => {
    const away = data.items.filter((l) => l.from <= date && l.to >= date);
    const holiday = data.holidays.find((h) => h.date === date);
    return away.length || holiday ? html`<li><span><strong>${shortDate(date)}</strong>${holiday ? html` ${chip((getLang() === 'bn' && holiday.name_bn) || holiday.name, 'muted')}` : ''}</span>
        <span>${away.map((l) => html`${l.staff_name}${l.half ? ` (${t(HALF[l.half])})` : ''}${l.waiting ? html` ${chip(t('hr.fix.waiting'), 'warn')}` : ''} `)}</span></li>` : '';
  })}</ul>${data.items.length ? '' : emptyState(t('leave.cal_none'))}`);
    slot.removeAttribute('aria-busy');
  };
  slot.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-month]');
    if (btn) draw(btn.dataset.month).catch((err) => toast(errorText(err), 'error'));
  });
  draw(month).catch((err) => render(slot, errorBox(errorText(err), true)));
}

// One person's whole leave record: the balance, month by month, every
// application and adjustment.
function recordView(data) {
  return html`${balanceView(data.balance)}
    ${owedView(data.owed)}
    ${data.leaves.length ? html`<ul class="waiting-list">${data.leaves.map((l) => html`${leaveLine(l)}${l.overrides.map((o) => html`<li class="muted">${t('leave.overridden', { by: o.by, reason: o.reason })}</li>`)}`)}</ul>` : ''}
    ${data.adjustments.length ? html`<h3 class="kind-group">${t('leave.adjustments')}</h3><dl class="details">${data.adjustments.map((a) => html`<dt>${shortDate(a.date)}</dt><dd>${t(a.days < 0 ? 'leave.adjust_less' : 'leave.adjust_more', { days: days(Math.abs(a.days)), reason: a.reason })}</dd>`)}</dl>` : ''}
    <div class="list-body"><table class="table"><thead><tr><th scope="col">${t('leave.month')}</th><th scope="col">${t('leave.earned')}</th><th scope="col">${t('leave.used')}</th>
      <th scope="col">${t('leave.adjusted')}</th><th scope="col">${t('leave.left')}</th></tr></thead>
      <tbody>${data.months.map((m) => html`<tr><td data-label="${t('leave.month')}"><span>${monthLabel(m.month)}</span></td>
        <td data-label="${t('leave.earned')}" class="num"><span>${days(m.earned)}</span></td><td data-label="${t('leave.used')}" class="num"><span>${days(m.used)}</span></td>
        <td data-label="${t('leave.adjusted')}" class="num"><span>${m.adjusted ? days(m.adjusted) : ''}</span></td><td data-label="${t('leave.left')}" class="num"><span>${days(m.balance)}</span></td></tr>`)}</tbody></table></div>`;
}

async function historyDialog(staffId) {
  const dialog = formDialog(t('leave.history'), html`<div class="leave-history" aria-busy="true"></div>`);
  const slot = dialog.querySelector('.leave-history');
  try {
    const { data } = await read('leave.record', { staff_id: staffId || null });
    types = data.types;
    render(slot, html`<h3 class="kind-group">${data.staff.name}</h3>${recordView(data)}`);
    slot.removeAttribute('aria-busy');
  } catch (err) {
    render(slot, errorBox(errorText(err), true));
  }
}

// The Leave tab of a staff member's page (staff.js): the same record.
function person(el, staffId) {
  async function load() {
    try {
      const { data } = await read('leave.record', { staff_id: staffId });
      types = data.types;
      render(el, html`<section class="panel">${recordView(data)}</section>`);
    } catch (err) {
      render(el, errorBox(errorText(err), true));
    }
  }
  render(el, html`<div aria-busy="true"></div>`);
  load();
  return onArea('hr', load);
}

// A person's name: for those who may open staff pages, a link to the Leave
// tab of theirs; else their leave record over this page.
const nameLink = (id, name) => (can('staff.view') ? html`<a href="#/staff/one?id=${id}&tab=leave"><strong>${name}</strong></a>`
  : html`<button type="button" class="link-btn" data-act="history" data-id="${id}"><strong>${name}</strong></button>`);

export const leavePage = {
  path: '/leave',
  title: 'nav.leave',
  perm: 'leave.approve|self.staff',
  person,
  mount(page, { query }) {
    let el = page;
    let overview = null;
    async function load() {
      try {
        const [mine, over] = await Promise.all([
          can('self.staff') ? read('leave.mine') : null,
          can('leave.approve') ? read('leave.overview').then((r) => r.data) : null,
        ]);
        overview = over;
        types = (over || mine.data).types;
        render(el, html`${mine ? staleNotice(mine.cachedAt) : ''}
          ${overview ? overviewView(overview) : ''}
          ${mine ? mineView(mine.data) : ''}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', {
      apply: () => applyDialog({ onDone: load }),
      record: () => applyDialog({ staff: overview.balances, onDone: load }),
      cancel: (e, btn) => cancelDialog(btn.dataset.id, load),
      decide: (e, btn) => decideRequest('leave.decide', btn, load),
      adjust: (e, btn) => adjustDialog(overview.balances.find((b) => b.staff.id === btn.dataset.id), load, Boolean(query.opening)),
      override: (e, btn) => overrideDialog(btn.dataset.id, btn.dataset.decision, load),
      calendar: () => calendarDialog(today().slice(0, 7)),
      history: (e, btn) => historyDialog(btn.dataset.id),
    });
    const offArea = onArea('hr', load);
    // Every application, paged and searched (managers), below the rest.
    render(page, html`<div class="leave-main"><div aria-busy="true"></div></div>
      ${can('leave.approve') ? html`<section class="panel"><h2 class="section-title">${t('leave.all')}</h2><div class="leave-all"></div></section>` : ''}`);
    el = page.querySelector('.leave-main');
    const all = can('leave.approve') ? mountList(page.querySelector('.leave-all'), {
      key: 'leave-all',
      action: 'leave.list',
      area: 'hr',
      searchLabel: t('leave.search'),
      empty: t('leave.none'),
      emptySearch: t('list.no_match'),
      onData: (data) => {
        types = data.types;
      },
      filters: [{ name: 'status', label: t('leave.any_state'), options: Object.keys(STATUS).map((k) => ({ value: k, label: t(STATUS[k][0]) })) }],
      columns: [
        { label: t('leave.when'), cell: (l) => span(l), kind: 'nowrap' },
        { label: t('users.name'), cell: (l) => l.staff_name },
        { label: t('leave.kind'), cell: (l) => html`${kindName(l.kind)}${l.half ? ` · ${t(HALF[l.half])}` : ''}` },
        { label: t('leave.days_col'), cell: (l) => days(l.days), kind: 'num' },
        { label: t('users.status'), cell: (l) => chip(t(STATUS[l.status][0]), STATUS[l.status][1]) },
      ],
      onRow: (l) => {
        if (can('staff.view')) location.hash = `#/staff/one?id=${l.staff_id}&tab=leave`;
        else historyDialog(l.staff_id);
      },
    }) : null;
    load();
    return () => {
      offClick();
      offArea();
      if (all) all.destroy();
    };
  },
};
