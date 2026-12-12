// To pay: one list of what the shop owes that this person may pay (staff
// salaries and food allowance, vendors' bills, publishers, approved expense
// claims, shareholders' salary and profit), overdue first, with a "who"
// filter. Pay opens a small form over the page, filled in; it saves the
// same money entry the money screen would, so every rule and approval is
// the same. Other pages open the same form through `payPage.open`.

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox, staleNotice } from '../ui/feedback.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { queueItems, read } from '../core/api.js';
import { can, device, getState } from '../core/state.js';
import { keepInAddress } from '../core/router.js';
import { onArea } from '../core/live.js';
import { dateShort, money, monthLabel, num, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { KINDS } from '../../../shared/money/kinds.js';
import { kindLabel, payLink } from './money-common.js';
import { approvalNotice, fieldsFor, publisherHint, sendMoney } from './money-fields.js';

// Each kind of line: its name in the filter and who may pay it, in the
// order of Home's "What we owe".
const WHO = Object.freeze({
  vendor: { label: 'paynow.who.vendor', perm: 'acc.vendor.pay' },
  publisher: { label: 'paynow.who.publisher', perm: 'acc.publisher.pay' },
  salary: { label: 'paynow.who.salary', perm: 'acc.staffpay' },
  food: { label: 'paynow.who.food', perm: 'acc.staffpay' },
  advance: { label: 'paynow.who.advance', perm: 'acc.staffpay' },
  claim: { label: 'paynow.who.claim', perm: 'acc.expense' },
  refund: { label: 'paynow.who.refund', perm: 'events.manage' },
  shareholder: { label: 'paynow.who.shareholder', perm: 'acc.shareholders' },
});

// What an entry is fixed to by where Pay was tapped; the rest is the form's.
const FIXED = ['kind', 'party_id', 'period', 'category_id', 'claim_id', 'refund_id', 'advance_id'];
const FIRST = ['amount', 'account_id', 'date'];

// What a payment is for, in words.
function payingFor(pay) {
  return [kindLabel(pay.kind), pay.period ? monthLabel(pay.period) : '', pay.ref ? t('paynow.bill', { ref: pay.ref }) : ''].filter(Boolean).join(' · ');
}

// The account this person last paid from on this phone, if they still may use it.
function usualAccount(accounts) {
  const kept = device.get('paid_from');
  const mine = kept && kept.user === getState().meta.user.id && accounts.find((a) => a.id === kept.account);
  return mine ? mine.id : accounts.length === 1 ? accounts[0].id : '';
}

// The small pay form. spec: {name, pay: the entry's fixed fields and bill
// number, amount (what to fill in), owed (shown, when known), whole (the
// amount can't be changed), note}. onDone(reply) runs after it is saved or
// kept on this phone.
async function open(spec, onDone) {
  let boot;
  try {
    boot = (await read('money.boot')).data;
  } catch (err) {
    toast(errorText(err), 'error');
    return;
  }
  const kind = spec.pay.kind;
  const opId = crypto.randomUUID();
  const values = { ...spec.pay, date: today(), amount: spec.amount ? String(spec.amount) : '', account_id: spec.pay.account_id || usualAccount(boot.accounts), note: spec.note || '' };
  const fields = fieldsFor(kind, boot, { values }).filter((f) => !FIXED.includes(f.name))
    .sort((a, b) => (FIRST.indexOf(a.name) + 1 || 9) - (FIRST.indexOf(b.name) + 1 || 9));
  const dialog = formDialog(t('paynow.title'), html`
    <p class="notice"><span><strong>${spec.name}</strong><br>${payingFor(spec.pay)}${spec.owed ? html`<br>${t('paynow.owed_now', { amount: money(spec.owed) })}` : ''}</span></p>
    <div class="below-slot" aria-live="polite"></div>
    ${formView({
      fields,
      values,
      submit: t('paynow.pay'),
      extra: html`${FIXED.filter((name) => spec.pay[name]).map((name) => html`<input type="hidden" name="${name}" value="${spec.pay[name]}">`)}
        <div class="supplier-slot" aria-live="polite"></div><div class="approval-slot" aria-live="polite"></div>`,
    })}`);
  const form = dialog.querySelector('form.form');
  if (spec.whole) form.elements.amount.readOnly = true;
  const typed = () => Object.fromEntries([...form.elements].filter((x) => x.name).map((x) => [x.name, x.value]));
  // Money going out of an account whose balance this person sees: what it
  // would leave there, when that is below zero.
  const below = (v) => {
    const account = boot.accounts.find((a) => a.id === v.account_id);
    const after = account && account.balance !== null && KINDS[kind].cash === 'out' ? account.balance - num(v.amount) : 0;
    return after < 0 ? t('paynow.below_zero', { account: account.name, amount: money(after) }) : '';
  };
  const notes = () => {
    const v = typed();
    render(form.querySelector('.approval-slot'), approvalNotice(v, boot));
    render(dialog.querySelector('.below-slot'), below(v) ? html`<p class="notice notice-warn">${below(v)}</p>` : '');
  };
  notes();
  publisherHint(form, typed(), boot);
  form.addEventListener('input', (e) => {
    // A date typed by the person is kept; only a suggested one is updated.
    if (e.target.name === 'covers_up_to') e.target.dataset.suggested = '0';
    notes();
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'amount') publisherHint(form, typed(), boot);
  });
  bindForm(form, {
    schema: ACTIONS['money.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (raw) => Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== '')),
    onSubmit: async (payload) => {
      // Going below zero is allowed (owner's choice), once the person has seen it.
      if (below(payload) && !(await confirmDialog({ title: t('paynow.below_title'), body: below(payload), ok: t('paynow.pay_anyway') }))) return { status: 'closed' };
      const reply = await sendMoney(payload, opId);
      if (reply.status !== 'fix') return reply;
      // Turned into another kind of entry: that is the money screen's.
      dialog.close();
      location.hash = payLink({ ...payload, ...reply.fix });
      return { status: 'closed' };
    },
    onSaved: (reply) => {
      const paid = typed();
      if (paid.account_id) device.set('paid_from', { user: getState().meta.user.id, account: paid.account_id });
      dialog.close();
      toast(reply.status === 'queued' ? t('money.saved_on_phone') : reply.data.approval === 'waiting' ? t('paynow.waiting')
        : KINDS[kind].cash === 'out' ? t('paynow.paid', { amount: money(num(paid.amount)), name: spec.name }) : t('money.saved'));
      onDone(reply);
    },
  });
}

// A refund to send, by the way it was paid.
const REFUND_FOR = { bkash: 'paynow.for.refund.bkash', bank: 'paynow.for.refund.bank', shop: 'paynow.for.refund.shop' };

// What a line is for.
function forText(r) {
  if (r.who === 'salary') return t('paynow.for.salary', { month: monthLabel(r.month) });
  if (r.who === 'food') return t('paynow.for.food');
  if (r.who === 'advance') return t('paynow.for.advance');
  if (r.who === 'vendor') return r.bill ? t('paynow.for.bill', { ref: r.bill, date: dateShort(r.date) }) : t(r.opening ? 'paynow.for.before' : 'paynow.for.bill_of', { date: dateShort(r.date) });
  if (r.who === 'publisher') return t('paynow.for.publisher');
  if (r.who === 'claim') return t('paynow.for.claim', { category: r.category, date: dateShort(r.date) });
  if (r.who === 'refund') return t(REFUND_FOR[r.way], { event: r.event, to: r.to });
  return t(r.part === 'salary' ? 'paynow.for.owner_salary' : 'paynow.for.profit', { month: monthLabel(r.month) });
}

// An entry kept on this phone that pays this line.
const pays = (payload, pay) => Object.entries(pay).every(([key, value]) => !value || payload[key] === value);

function actionView(r, queued) {
  if (queued.some((payload) => pays(payload, r.pay))) return chip(t('paynow.on_phone'), 'warn');
  if (r.unissued) return html`<span class="muted">${t('paynow.no_payslip')}</span>${can('payroll.view') ? html` <a href="#/payroll?month=${r.month}">${t('nav.payroll')}</a>` : ''}`;
  return html`<button type="button" class="btn btn-small" data-act="pay" data-id="${r.id}">${t('paynow.pay')}</button>`;
}

function listView(rows, queued) {
  if (!rows.length) return emptyState(t('paynow.nothing'));
  return html`<div class="list-body"><table class="table pay-rows">
    <thead><tr><th scope="col">${t('paynow.col.who')}</th><th scope="col">${t('paynow.col.due')}</th><th scope="col">${t('paynow.col.owed')}</th><th scope="col"></th></tr></thead>
    <tbody>${rows.map((r) => html`<tr>
      <td data-label="${t('paynow.col.who')}"><span>${(r.who === 'salary' || r.who === 'food') && can('staff.view') ? html`<a href="#/staff/one?id=${r.pay.party_id}&tab=pay"><strong>${r.name}</strong></a>` : html`<strong>${r.name}</strong>`}<br><span class="muted">${forText(r)}</span></span></td>
      <td data-label="${t('paynow.col.due')}" class="nowrap${r.due_by ? '' : ' is-none'}"><span>${r.due_by ? dateShort(r.due_by) : '–'}${r.overdue ? html` ${chip(t('paynow.overdue'), 'danger')}` : ''}</span></td>
      <td data-label="${t('paynow.col.owed')}" class="num nowrap${r.unissued ? ' is-none' : ''}"><span>${r.unissued ? '–' : money(r.amount)}</span></td>
      <td><span class="check-actions">${actionView(r, queued)}</span></td></tr>`)}</tbody></table></div>`;
}

export const payPage = {
  path: '/pay',
  title: 'nav.pay',
  perm: 'acc.staffpay|acc.vendor.pay|acc.publisher.pay|acc.expense|acc.shareholders',
  open,
  mount(el, { query }) {
    const kinds = Object.keys(WHO).filter((who) => can(WHO[who].perm));
    // The kinds shown: those the address names, else all.
    let shown = (query.who || '').split(',').filter((who) => kinds.includes(who));
    let data = null;
    let queued = [];
    let cachedAt = null;
    render(el, html`<div data-slot="total" aria-live="polite"></div><div data-slot="who"></div><div data-slot="list" aria-busy="true"></div>`);
    const slot = (name) => el.querySelector(`[data-slot="${name}"]`);
    const tabView = (who, label) => {
      const lit = who ? shown.includes(who) : !shown.length;
      return html`<button type="button" class="tab-link ${lit ? 'is-current' : ''}" data-act="who" data-who="${who}" aria-pressed="${lit}">${label}</button>`;
    };
    const draw = () => {
      render(slot('who'), kinds.length > 1 ? html`<nav class="tabs" aria-label="${t('paynow.col.who')}">${tabView('', t('paynow.who.all'))}${kinds.map((who) => tabView(who, t(WHO[who].label)))}</nav>` : '');
      if (!data) return;
      render(slot('total'), data.total ? html`<p><strong>${data.overdue ? t('paynow.total_overdue', { total: money(data.total), overdue: money(data.overdue) }) : t('paynow.total', { total: money(data.total) })}</strong></p>` : '');
      render(slot('list'), html`${staleNotice(cachedAt)}${listView(data.rows.filter((r) => !shown.length || shown.includes(r.who)), queued)}`);
    };
    // Drawn again in place, so the person stays where they were on the list.
    const load = async () => {
      try {
        const [reply, items] = await Promise.all([read('pay.list'), queueItems()]);
        data = reply.data;
        queued = items.filter((i) => i.action === 'money.save').map((i) => i.payload);
        cachedAt = reply.cachedAt;
        draw();
      } catch (err) {
        render(slot('list'), errorBox(errorText(err), true));
      } finally {
        slot('list').removeAttribute('aria-busy');
      }
    };
    draw();
    load();
    const offClick = on(el, 'click', {
      who: (e, btn) => {
        shown = btn.dataset.who ? [btn.dataset.who] : [];
        keepInAddress('who', shown.join(','));
        draw();
      },
      pay: (e, btn) => {
        const r = data.rows.find((x) => x.id === btn.dataset.id);
        open({ name: r.name, pay: r.pay, amount: r.amount, owed: r.amount, whole: r.whole, note: r.who === 'claim' ? t('claims.pay_note', { name: r.name }) : '' }, load);
      },
    });
    const offArea = onArea('money', load);
    return () => {
      offClick();
      offArea();
    };
  },
};
