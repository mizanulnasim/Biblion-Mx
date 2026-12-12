// Someone leaving. Managers: everyone leaving, recording a resignation or a
// termination, and one person's leaving step by step (accept, hand over
// tasks, final settlement, pay, complete, letters). Staff: resigning, and
// where their leaving stands.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { onArea } from '../core/live.js';
import { dateShort, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { LETTER_LABEL } from './letters.js';
import { payHere } from './money-common.js';
import { headed } from '../ui/tip.js';

const STATUS = {
  requested: ['leaving.status.requested', 'warn'],
  accepted: ['leaving.status.accepted', 'warn'],
  settled: ['leaving.status.settled', 'ok'],
  completed: ['leaving.status.completed', 'muted'],
  withdrawn: ['leaving.status.withdrawn', 'muted'],
};
const KIND = {
  resignation: 'leaving.kind.resignation', termination: 'leaving.kind.termination', end_of_contract: 'leaving.kind.end_of_contract',
  retirement: 'leaving.kind.retirement', other: 'leaving.kind.other',
};
const shortDate = (date) => dateShort(`${date}T06:00:00Z`);
const statusChip = (s) => chip(t(STATUS[s][0]), STATUS[s][1]);
const isShareholder = () => getState().meta.user.level === 3;

function textDialog(title, field, label, action, payload, onDone, done) {
  const dialog = formDialog(title, formView({ submit: title, fields: [{ name: field, label, type: 'textarea', required: true }] }));
  bindForm(dialog.querySelector('form.form'), {
    schema: { [field]: ACTIONS[action].schema[field] },
    busyLabel: t('common.saving'),
    onSubmit: (v) => write(action, { ...payload, [field]: v[field] }),
    onSaved: () => {
      dialog.close();
      toast(done);
      onDone();
    },
  });
}

// Recording leaving for someone (staff: null), or resigning (staff given:
// not shown, the person themselves).
function submitDialog({ staff = null, noticeDays, onDone }) {
  const fields = [];
  if (staff) {
    fields.push(
      { name: 'staff_id', label: t('nav.staff'), type: 'select', required: true, placeholder: t('money.choose'), options: staff.map((s) => ({ value: s.id, label: s.name })) },
      { name: 'kind', label: t('leaving.kind'), type: 'select', required: true, options: Object.keys(KIND).map((k) => ({ value: k, label: t(KIND[k]) })) },
    );
  }
  fields.push(
    { name: 'notice_date', label: t('leaving.notice_date'), type: 'date', required: true },
    { name: 'last_day', label: t('leaving.last_day'), type: 'date', required: true, help: t('leaving.last_day_help', { days: noticeDays }) },
    { name: 'reason', label: t('hr.fix_reason'), type: 'textarea', required: true },
  );
  const dialog = formDialog(t(staff ? 'leaving.record' : 'leaving.resign'), formView({
    submit: t(staff ? 'common.save' : 'leaving.resign_send'),
    values: { notice_date: today(), kind: 'resignation' },
    fields,
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['separation.submit'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, kind: v.kind || 'resignation', staff_id: v.staff_id || null }),
    onSubmit: (v) => write('separation.submit', v),
    onSaved: (reply) => {
      dialog.close();
      toast(t(reply.data && reply.data.accepted ? 'leaving.recorded' : 'leaving.sent'));
      onDone();
    },
  });
}

export const leavingPage = {
  path: '/leaving',
  title: 'nav.leaving',
  perm: 'separation.manage',
  mount(el) {
    let staff = [];
    async function load() {
      try {
        const [{ data }, people] = await Promise.all([read('separation.list'), read('staff.list', { status: 'active', limit: 100 })]);
        staff = people.data.items;
        render(el, html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('nav.leaving')}</h2></div>
          <div class="list-bar"><button type="button" class="btn btn-primary" data-act="record">${adds(t('leaving.record'))}</button></div>
          ${data.items.length ? html`<ul class="waiting-list">${data.items.map((s) => html`<li class="check-item">
            <span class="pairs"><a href="#/leaving/one?id=${s.id}"><strong>${s.staff.name}</strong></a><span>${t(KIND[s.kind])}</span>${statusChip(s.status)}</span>
            <span class="muted">${t('leaving.last_day_on', { date: shortDate(s.last_day) })}</span></li>`)}</ul>` : emptyState(t('leaving.none'))}</section>`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', { record: () => submitDialog({ staff, noticeDays: 30, onDone: load }) });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return offClick;
  },
};

// Each open task and repeating task of the person, with where it goes: a
// person, a role, a team, held for the next person in their position, or
// cancelled with a reason. They can't be archived until all have gone.
function handoverView(d, staff, teams) {
  const choices = html`<option value="">${t('leaving.hand_choose')}</option>
    <optgroup label="${t('leaving.hand_people')}">${staff.filter((s) => s.id !== d.staff.id).map((s) => html`<option value="person:${s.id}">${s.name}</option>`)}</optgroup>
    <optgroup label="${t('leaving.hand_roles')}"><option value="role:staff">${t('leaving.hand_role_staff')}</option><option value="role:manager">${t('leaving.hand_role_manager')}</option></optgroup>
    ${teams.length ? html`<optgroup label="${t('leaving.hand_teams')}">${teams.map((x) => html`<option value="team:${x.id}">${x.name}</option>`)}</optgroup>` : ''}
    ${d.staff.position ? html`<option value="hold">${t('leaving.hand_hold', { position: d.staff.position })}</option>` : ''}
    <option value="cancel">${t('leaving.hand_cancel')}</option>`;
  return html`<section class="panel">${d.handover.length ? headed(t('leaving.handover'), t('leaving.handover_help')) : html`<h2 class="section-title">${t('leaving.handover')}</h2>`}
    ${d.handover.length ? html`<ul class="moves">${d.handover.map((x) => html`<li><span><strong>${x.title}</strong>
      <span class="muted">${x.kind === 'task' ? t('leaving.task_due', { date: shortDate(x.due_date) }) : t('leaving.repeating')}</span></span>
      <span class="hand-to"><select data-hand="${x.kind}:${x.id}" aria-label="${t('leaving.hand_choose')}">${choices}</select>
        <input type="text" data-reason="${x.kind}:${x.id}" placeholder="${t('leaving.hand_reason')}" aria-label="${t('leaving.hand_reason')}"></span></li>`)}</ul>
      <div class="form-actions"><button type="button" class="btn btn-primary" data-act="handover">${t('leaving.handover_go')}</button></div>`
    : html`<p>${t('leaving.handover_done')}</p>`}</section>`;
}

const CLEAR = {
  equipment: 'leaving.clear.equipment', money: 'leaving.clear.money', documents: 'leaving.clear.documents',
  keys: 'leaving.clear.keys', access: 'leaving.clear.access', tasks: 'leaving.clear.tasks',
};
const RETURN = { yes: 'leaving.exit.return_yes', maybe: 'leaving.exit.return_maybe', no: 'leaving.exit.return_no' };

// Clearance, ticked off (handing over tasks ticks itself), and the
// optional exit interview.
function clearanceView(d) {
  const x = d.exit_interview;
  return html`<section class="panel"><h2 class="section-title">${t('leaving.clearance')}</h2>
    <div class="checks">${d.clearance.map((step) => html`<label class="field-check"><input type="checkbox" data-act="clear-tick" data-step="${step.id}" ${step.state === 'done' ? 'checked' : ''}
      ${step.manual && d.status !== 'completed' ? '' : 'disabled'}> ${t(CLEAR[step.id])}${step.params.assets ? html` <span class="muted">(${step.params.assets})</span>` : ''}
      ${step.by ? html` <span class="muted">${step.by}</span>` : ''}</label>`)}</div>
    <h3 class="kind-group">${t('leaving.exit')}</h3>
    ${x ? html`<dl class="details"><dt>${t('rec.date')}</dt><dd>${shortDate(x.date)}</dd>${x.reasons ? html`<dt>${t('leaving.exit.reasons')}</dt><dd>${x.reasons}</dd>` : ''}
      ${x.liked ? html`<dt>${t('leaving.exit.liked')}</dt><dd>${x.liked}</dd>` : ''}${x.improve ? html`<dt>${t('leaving.exit.improve')}</dt><dd>${x.improve}</dd>` : ''}
      ${x.would_return ? html`<dt>${t('leaving.exit.would_return')}</dt><dd>${t(RETURN[x.would_return])}</dd>` : ''}</dl>` : html`<p class="muted">${t('leaving.exit_none')}</p>`}
    ${d.status !== 'completed' ? html`<button type="button" class="btn btn-small" data-act="exit-interview">${t(x ? 'leaving.exit_edit' : 'leaving.exit_add')}</button>` : ''}</section>`;
}

function exitDialog(d, onDone) {
  const dialog = formDialog(t('leaving.exit'), formView({
    submit: t('common.save'),
    values: d.exit_interview || { date: today() },
    fields: [
      { name: 'date', label: t('rec.date'), type: 'date', required: true },
      { name: 'reasons', label: t('leaving.exit.reasons'), type: 'textarea' },
      { name: 'liked', label: t('leaving.exit.liked'), type: 'textarea' },
      { name: 'improve', label: t('leaving.exit.improve'), type: 'textarea' },
      { name: 'would_return', label: t('leaving.exit.would_return'), type: 'select', placeholder: t('money.choose'), options: Object.keys(RETURN).map((k) => ({ value: k, label: t(RETURN[k]) })) },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['separation.exit_interview'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: d.id, would_return: v.would_return || null }),
    onSubmit: (v) => write('separation.exit_interview', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

const ADJUST_ROWS = 5;

// A shareholder's adjustments: something added or taken off, each with a reason.
function adjustDialog(d, onDone) {
  const values = {};
  const fields = [];
  for (let i = 0; i < ADJUST_ROWS; i++) {
    const a = d.adjustments[i] || {};
    Object.assign(values, { [`label_${i}`]: a.label || '', [`kind_${i}`]: a.kind || 'add', [`amount_${i}`]: a.amount ? String(a.amount) : '', [`reason_${i}`]: a.reason || '' });
    fields.push(
      { name: `label_${i}`, label: t('leaving.adj.label', { n: i + 1 }) },
      { name: `kind_${i}`, label: t('leaving.adj.kind'), type: 'select', options: [{ value: 'add', label: t('leaving.adj.add') }, { value: 'deduct', label: t('leaving.adj.deduct') }] },
      { name: `amount_${i}`, label: t('leaving.adj.amount'), inputmode: 'decimal' },
      { name: `reason_${i}`, label: t('hr.fix_reason') },
    );
  }
  const dialog = formDialog(t('leaving.adjust'), formView({ submit: t('common.save'), values, fields, extra: html`<p class="help">${t('leaving.adjust_help')}</p>` }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['separation.adjust'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({
      id: d.id,
      adjustments: Array.from({ length: ADJUST_ROWS }, (x, i) => i).filter((i) => v[`label_${i}`])
        .map((i) => ({ label: v[`label_${i}`], kind: v[`kind_${i}`], amount: v[`amount_${i}`], reason: v[`reason_${i}`] })),
    }),
    onSubmit: (v) => write('separation.adjust', v),
    onSaved: () => {
      dialog.close();
      onDone();
    },
  });
}

function settlementView(d, leaveDays) {
  const f = d.figures;
  const a = d.account;
  const settled = d.status === 'settled' || d.status === 'completed';
  return html`<section class="panel"><h2 class="section-title">${t('leaving.settlement')}</h2>
    ${f.missing_payslips && f.missing_payslips.length && !settled ? html`<p class="notice notice-warn"><a href="#/payroll?month=${f.missing_payslips[0]}">${t('leaving.issue_first', { months: f.missing_payslips.join(', ') })}</a></p>` : ''}
    <dl class="slip">
      <dt>${t('leaving.line.owed')}</dt><dd>${money(f.owed)}</dd>
      <dt>${t('leaving.line.leave', { days: f.leave_days, unused: f.unused_leave, rate: money(f.day_rate) })}</dt><dd>${money(f.leave_pay)}</dd>
      <dt>${t('leaving.line.notice', { given: f.notice_given, expected: f.notice_expected, short: f.notice_short })}
        ${f.notice_waived ? html`<br><span class="muted">${t('leaving.waived', { reason: f.notice_waived })}</span>` : ''}</dt><dd>− ${money(f.notice_cut)}</dd>
      ${(f.adjustments || []).map((x) => html`<dt>${x.label} <span class="muted">${x.reason}</span></dt><dd>${x.kind === 'add' ? '' : '− '}${money(x.amount)}</dd>`)}
      <dt>${t('leaving.line.advance')}</dt><dd>− ${money(f.advance)}</dd>
      ${f.dues ? html`<dt>${t('leaving.line.dues')}</dt><dd>− ${money(f.dues)}</dd>` : ''}
      <dt class="slip-total">${t('leaving.line.final')}</dt><dd class="slip-total">${money(f.final)}</dd>
    </dl>
    ${f.leave_reason ? html`<p class="muted">${t('leaving.leave_reason_was', { reason: f.leave_reason })}</p>` : ''}
    ${!settled && f.encash === 'ask' && f.unused_leave > 0 && isShareholder() ? html`<label class="field-inline">${t('leaving.leave_days')}
      <input type="number" min="0" max="${f.unused_leave}" step="0.5" value="${leaveDays ?? f.unused_leave}" data-role="leave-days"></label>` : ''}
    <div class="form-actions">
      ${d.status === 'accepted' && can('payroll.manage') ? html`<button type="button" class="btn btn-primary" data-act="confirm">${t('leaving.confirm')}</button>` : ''}
      ${d.status === 'settled' && can('payroll.manage') ? html`<button type="button" class="btn" data-act="reopen">${t('leaving.reopen')}</button>` : ''}
      ${d.status === 'accepted' && isShareholder() && f.notice_short ? html`<button type="button" class="btn" data-act="waive">${t(d.notice_waiver ? 'leaving.unwaive' : 'leaving.waive')}</button>` : ''}
      ${d.status === 'accepted' && isShareholder() ? html`<button type="button" class="btn" data-act="adjust">${t('leaving.adjust')}</button>` : ''}
      <a class="btn" href="#/leaving/statement?id=${d.id}">${t('leaving.statement')}</a>
      ${settled && can('acc.staffpay') && a.advance > 0 ? html`<button type="button" class="btn" data-act="pay" data-kind="staff_deduction">${t('leaving.take_advance', { amount: money(a.advance) })}</button>` : ''}
      ${settled && can('acc.staffpay') && a.owed > 0 && a.advance <= 0 ? html`<button type="button" class="btn btn-primary" data-act="pay" data-kind="salary_paid">${t('leaving.pay', { amount: money(a.owed) })}</button>` : ''}
    </div>
    ${settled ? html`<p class="muted">${t('leaving.account_now', { owed: money(a.owed), advance: money(a.advance) })}</p>` : ''}
  </section>`;
}

export const leavingOnePage = {
  path: '/leaving/one',
  title: 'nav.leaving',
  perm: 'separation.manage',
  mount(el, { query }) {
    let d = null;
    let leaveDays = null;
    let staff = [];
    let teams = [];
    async function load() {
      try {
        const [list, people] = await Promise.all([read('separation.list'), read('staff.list', { status: 'active', limit: 100 })]);
        staff = people.data.items;
        teams = list.data.teams;
        d = list.data.items.find((x) => x.id === query.id);
        if (!d) throw new Error('missing');
        if (can('payroll.view')) {
          const full = (await read('separation.settlement', { id: d.id, leave_days: leaveDays })).data;
          d = { ...d, figures: full.figures, account: full.account };
        }
        draw();
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    function draw() {
      const open = ['requested', 'accepted', 'settled'].includes(d.status);
      render(el, html`<section class="panel">
          <h2 class="section-title">${d.staff.name} · ${t(KIND[d.kind])} ${statusChip(d.status)}</h2>
          <p>${t('leaving.dates', { notice: shortDate(d.notice_date), last: shortDate(d.last_day) })}</p>
          <p>“${d.reason}”</p>
          <div class="form-actions">
            ${d.status === 'requested' ? html`<button type="button" class="btn btn-primary" data-act="accept">${t('leaving.accept')}</button>` : ''}
            ${(d.status === 'requested' || d.status === 'accepted') && d.last_day >= today() ? html`<button type="button" class="btn" data-act="withdraw">${t('leaving.withdraw')}</button>` : ''}
            ${(d.status === 'settled' || (d.status === 'accepted' && !d.staff.salary)) ? html`<button type="button" class="btn btn-primary" data-act="complete" ${d.last_day > today() ? 'disabled' : ''}>${t('leaving.complete')}</button>` : ''}
          </div>
          ${(d.status === 'settled' || (d.status === 'accepted' && !d.staff.salary)) && d.last_day > today() ? html`<p class="help">${t('leaving.complete_after', { date: shortDate(d.last_day) })}</p>` : ''}
        </section>
        ${open ? handoverView(d, staff, teams) : ''}
        ${d.figures && d.status !== 'requested' && d.status !== 'withdrawn' ? settlementView(d, leaveDays) : ''}
        ${d.status !== 'requested' && d.status !== 'withdrawn' ? clearanceView(d) : ''}
        <section class="panel"><h2 class="section-title">${t('leaving.letters')}</h2>
          <div class="form-actions">
            <button type="button" class="btn" data-act="letter" data-kind="experience" ${d.status === 'requested' || d.status === 'withdrawn' ? 'disabled' : ''}>${t('letters.kind.experience')}</button>
            <button type="button" class="btn" data-act="letter" data-kind="clearance" ${d.cleared ? '' : 'disabled'}>${t('letters.kind.clearance')}</button>
            <button type="button" class="btn" data-act="letter" data-kind="release" ${d.cleared ? '' : 'disabled'}>${t('letters.kind.release')}</button>
          </div>
          ${d.cleared ? '' : html`<p class="help">${t('leaving.after_clearance')}</p>`}
          ${d.letters.length ? html`<ul class="punches">${d.letters.map((l) => html`<li class="punch"><a href="#/letter?id=${l.id}">${t(LETTER_LABEL[l.kind])}</a></li>`)}</ul>` : ''}
        </section>`);
    }
    const act = (btn, action, payload, done, then = load) => tapWrite(btn, () => write(action, payload), (reply) => {
      toast(done);
      then(reply);
    });
    const offClick = on(el, 'click', {
      // The advance taken back from pay, or the final pay for the last month.
      pay: (e, btn) => {
        const back = btn.dataset.kind === 'staff_deduction';
        payHere({ name: d.staff.name, pay: back ? { kind: 'staff_deduction', party_id: d.staff.id } : { kind: 'salary_paid', party_id: d.staff.id, period: d.last_day.slice(0, 7) }, amount: back ? d.account.advance : d.account.owed, owed: back ? 0 : d.account.owed }, load);
      },
      accept: (e, btn) => act(btn, 'separation.accept', { id: d.id }, t('leaving.accepted')),
      withdraw: () => textDialog(t('leaving.withdraw'), 'reason', t('hr.fix_reason'), 'separation.withdraw', { id: d.id }, load, t('leaving.withdrawn')),
      complete: (e, btn) => act(btn, 'separation.complete', { id: d.id }, t('leaving.completed')),
      handover: (e, btn) => {
        const items = [...el.querySelectorAll('[data-hand]')].filter((sel) => sel.value).map((sel) => {
          const [to, target] = sel.value.split(':');
          const [kind, ref] = sel.dataset.hand.split(':');
          return {
            kind, ref, to, staff_id: to === 'person' ? target : null, role: to === 'role' ? target : null, team_id: to === 'team' ? target : null,
            reason: to === 'cancel' ? el.querySelector(`[data-reason="${sel.dataset.hand}"]`).value || null : null,
          };
        });
        if (items.length) act(btn, 'separation.handover', { id: d.id, items }, t('leaving.handed_over'));
      },
      confirm: (e, btn) => (d.figures.encash === 'ask' && d.figures.unused_leave > 0
        ? textDialog(t('leaving.confirm'), 'leave_reason', t('leaving.leave_reason', { days: leaveDays ?? d.figures.unused_leave }), 'separation.confirm', { id: d.id, leave_days: leaveDays }, load, t('leaving.confirmed'))
        : act(btn, 'separation.confirm', { id: d.id, leave_days: leaveDays }, t('leaving.confirmed'))),
      waive: (e, btn) => (d.notice_waiver ? act(btn, 'separation.waive', { id: d.id, undo: true }, t('setup.saved'))
        : textDialog(t('leaving.waive'), 'reason', t('hr.fix_reason'), 'separation.waive', { id: d.id }, load, t('setup.saved'))),
      adjust: () => adjustDialog(d, load),
      'exit-interview': () => exitDialog(d, load),
      'clear-tick': (e, box) => act(box, 'steps.tick', { list: 'clearance', ref: d.id, step: box.dataset.step, done: box.checked }, t('setup.saved')),
      reopen: () => textDialog(t('leaving.reopen'), 'reason', t('hr.fix_reason'), 'separation.reopen', { id: d.id }, load, t('leaving.reopened')),
      letter: (e, btn) => tapWrite(btn, () => write('letters.issue', { staff_id: d.staff.id, kind: btn.dataset.kind }), (reply) => {
        toast(t('letters.issued'), 'info', { next: true });
        location.hash = `#/letter?id=${reply.record_id}`;
      }),
    });
    const onDays = (e) => {
      if (e.target.dataset.role !== 'leave-days') return;
      leaveDays = Number(e.target.value);
      load();
    };
    el.addEventListener('change', onDays);
    const offArea = onArea('hr', load);
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      offClick();
      offArea();
      el.removeEventListener('change', onDays);
    };
  },
};

export const myLeavingPage = {
  path: '/me/leaving',
  title: 'nav.my_leaving',
  perm: 'self.staff',
  mount(el) {
    let data = null;
    async function load() {
      try {
        data = (await read('separation.mine')).data;
        const s = data.separation;
        const open = s && ['requested', 'accepted', 'settled'].includes(s.status);
        render(el, html`<section class="panel">
          ${s ? html`<p><strong>${t(KIND[s.kind])}</strong> ${statusChip(s.status)}</p>
            <p>${t('leaving.dates', { notice: shortDate(s.notice_date), last: shortDate(s.last_day) })}</p>` : html`<p>${t('leaving.resign_help', { days: data.notice_days })}</p>`}
          <div class="form-actions">
            ${!open ? html`<button type="button" class="btn btn-primary" data-act="resign">${t('leaving.resign')}</button>` : ''}
            ${open && s.status !== 'settled' && s.last_day >= today() ? html`<button type="button" class="btn" data-act="withdraw">${t('leaving.withdraw')}</button>` : ''}
          </div></section>`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const offClick = on(el, 'click', {
      resign: () => submitDialog({ noticeDays: data.notice_days, onDone: load }),
      withdraw: () => textDialog(t('leaving.withdraw'), 'reason', t('hr.fix_reason'), 'separation.withdraw', { id: data.separation.id }, load, t('leaving.withdrawn')),
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return offClick;
  },
};
