// Expense claims: a staff member's own (sent with a photo of the receipt,
// withdrawn while waiting) and, for those who enter expenses, the claims
// waiting for them (approve, or decline with a note) and the approved ones
// to pay, each opening the money screen filled in to pay it.

import { html, on, render } from '../ui/html.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { onArea } from '../core/live.js';
import { dateShort, money, today } from '../core/format.js';
import { shrinkPhoto, toBase64 } from '../ui/files.js';
import { openStoredFile } from '../ui/open-file.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { payHere } from './money-common.js';
import { decideRequest } from './decide-common.js';

const STATE = {
  waiting: ['claims.state.waiting', 'warn'], approved: ['claims.state.approved', 'ok'], paid: ['claims.state.paid', 'ok'],
  rejected: ['claims.state.rejected', 'danger'], withdrawn: ['claims.state.withdrawn', 'muted'],
};
const day = (d) => dateShort(`${d}T06:00:00Z`);

function claimLine(c, actions) {
  return html`<li class="check-item"><span class="pairs"><strong>${money(c.amount)}</strong><span><strong>${c.category}</strong> ${chip(t(STATE[c.status][0]), STATE[c.status][1])}</span></span>
    <span class="pairs muted"><span>${c.name ? t('claims.spent_by', { name: c.name, date: day(c.date) }) : t('claims.spent_on', { date: day(c.date) })}</span>${c.note ? html`<span>${t('claims.note', { note: c.note })}</span>` : ''}${c.decide_note ? html`<span>${t('claims.decide_note', { note: c.decide_note })}</span>` : ''}</span>
    <span class="check-actions">${c.file_id ? html`<button type="button" class="btn btn-small" data-act="receipt" data-file="${c.file_id}">${t('claims.receipt')}</button>` : ''}${actions}</span></li>`;
}

function myView(d) {
  return html`<section class="panel"><h2 class="section-title">${t('claims.new')}</h2><p class="help">${t('claims.new_help')}</p>
    ${formView({
    submit: t('claims.send'),
    values: { date: today() },
    fields: [
      { name: 'date', label: t('money.field.date'), type: 'date', required: true },
      { name: 'category_id', label: t('money.field.category'), type: 'select', required: true, placeholder: t('money.choose'), options: d.categories.map((c) => ({ value: c.id, label: c.name })) },
      { name: 'amount', label: t('money.field.amount'), inputmode: 'decimal', required: true },
      { name: 'note', label: t('money.field.note'), type: 'textarea' },
    ],
    extra: html`<div class="field"><label for="claim-photo">${t('claims.photo')}</label><input id="claim-photo" type="file" accept="image/*" data-role="photo"></div>`,
  })}</section>
  <section class="panel"><h2 class="section-title">${t('claims.mine')}</h2>
    ${d.items.length ? html`<ul class="waiting-list">${d.items.map((c) => claimLine(c, c.status === 'waiting' ? html`<button type="button" class="btn btn-small" data-act="withdraw" data-id="${c.id}">${t('claims.withdraw')}</button>` : ''))}</ul>` : emptyState(t('claims.none'))}</section>`;
}

function handleView(d) {
  const waiting = d.items.filter((c) => c.status === 'waiting');
  const toPay = d.items.filter((c) => c.status === 'approved');
  return html`<section class="panel"><h2 class="section-title">${t('claims.to_decide', { count: waiting.length })}</h2>
    ${waiting.length ? html`<ul class="waiting-list">${waiting.map((c) => claimLine(c, html`
      <button type="button" class="btn btn-small btn-primary" data-act="decide" data-id="${c.id}" data-decision="accept">${t('hr.accept')}</button>
      <button type="button" class="btn btn-small" data-act="decide" data-id="${c.id}" data-decision="reject">${t('hr.reject')}</button>`))}</ul>` : emptyState(t('claims.nothing'))}</section>
  <section class="panel"><h2 class="section-title">${t('claims.to_pay', { count: toPay.length })}</h2>
    ${toPay.length ? html`<ul class="waiting-list">${toPay.map((c) => claimLine(c, html`<button type="button" class="btn btn-small btn-primary" data-act="pay" data-id="${c.id}">${t('pay.pay_amount', { amount: money(c.amount) })}</button>`))}</ul>` : emptyState(t('claims.nothing'))}</section>`;
}

export const claimsPage = {
  path: '/claims',
  title: 'nav.claims',
  perm: 'self.staff|acc.expense',
  mount(el) {
    // What waits for the person comes before their own claims.
    render(el, html`<div data-slot="handle"></div><div data-slot="mine"></div>`);
    const loadMine = async () => {
      if (!can('self.staff')) return;
      const slot = el.querySelector('[data-slot="mine"]');
      try {
        render(slot, myView((await read('claims.mine')).data));
        bindForm(slot.querySelector('form.form'), {
          schema: ACTIONS['claims.send'].schema,
          busyLabel: t('common.saving'),
          mapValues: (v) => ({ date: v.date, category_id: v.category_id, amount: v.amount, note: v.note || null }),
          onSubmit: async (values) => {
            const file = slot.querySelector('[data-role="photo"]').files[0];
            const photo = file ? { name: 'receipt.jpg', mime: 'image/jpeg', data: toBase64((await shrinkPhoto(file)).bytes) } : {};
            return write('claims.send', { ...values, ...photo });
          },
          onSaved: () => {
            toast(t('claims.sent'));
            loadMine();
          },
        });
      } catch (err) {
        render(slot, errorBox(errorText(err), true));
      }
    };
    let handled = [];
    const loadHandle = async () => {
      if (!can('acc.expense')) return;
      const slot = el.querySelector('[data-slot="handle"]');
      try {
        const { data } = await read('claims.list');
        handled = data.items;
        render(slot, handleView(data));
      } catch (err) {
        render(slot, errorBox(errorText(err), true));
      }
    };
    const load = () => {
      loadMine();
      loadHandle();
    };
    load();
    const off = on(el, 'click', {
      receipt: (e, btn) => openStoredFile(btn.dataset.file),
      withdraw: (e, btn) => tapWrite(btn, () => write('claims.withdraw', { id: btn.dataset.id }), loadMine),
      decide: (e, btn) => decideRequest('claims.decide', btn, loadHandle),
      // Paid whole, by an expense in its category that names it.
      pay: (e, btn) => {
        const c = handled.find((x) => x.id === btn.dataset.id);
        payHere({ name: c.name, pay: { kind: 'expense', category_id: c.category_id, claim_id: c.id }, amount: c.amount, owed: c.amount, whole: true, note: t('claims.pay_note', { name: c.name }) }, loadHandle);
      },
    });
    const offArea = onArea('money', load);
    return () => {
      off();
      offArea();
    };
  },
};
