// The money form's parts other screens use too: the fields for a kind, the
// note on what happens on saving, and the duplicate warning dialog.

import { html, on, render } from '../ui/html.js';
import { confirmDialog, formDialog } from '../ui/dialog.js';
import { facts } from '../ui/feedback.js';
import { bindForm, formView } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { can } from '../core/state.js';
import { read, write } from '../core/api.js';
import { count, dateShort, money, num, today } from '../core/format.js';
import { KINDS, KIND_GROUPS } from '../../../shared/money/kinds.js';
import { UTILITIES } from '../../../shared/money/utility.js';
import { decide } from '../../../shared/rules/approval.js';
import { details, kindLabel, reasonTexts } from './money-common.js';

// What a fix turns the entry into, by kind.
const FIX_LABELS = { transfer: 'dup.fix.transfer', vendor_purchase_paid: 'dup.fix.vendor', publisher_payment: 'dup.fix.publisher' };

function accountLabel(kind) {
  const cash = KINDS[kind].cash;
  if (cash === 'in') return t('money.field.into_account');
  if (cash === 'either') return t('money.field.account');
  return t('money.field.from_account');
}

// Books bought and paid on the spot are a delivery paid in full.
export const BOUGHT_WITH_CASH = 'bought_with_cash';

// links: also offer choices that open another form (the money screen only).
export function fieldsFor(kind, boot, { links = false, values = {} } = {}) {
  const k = KINDS[kind];
  const accounts = boot.accounts.map((a) => ({ value: a.id, label: a.name }));
  const fields = [
    {
      name: 'kind', label: t('money.what'), type: 'select', required: true, help: t(KINDS[kind].help),
      groups: KIND_GROUPS.map((g) => ({
        label: t(g.label),
        options: [...Object.keys(KINDS).filter((id) => KINDS[id].group === g.id && boot.kinds[id] !== 'none').map((id) => ({
          value: id,
          label: boot.kinds[id] === 'request' ? t('money.as_request', { kind: kindLabel(id) }) : kindLabel(id),
        })),
        // Books bought and paid on the spot are a delivery paid in full.
        ...(links && g.id === 'publishers' && can('books.receive') && can('acc.publisher.pay') ? [{ value: BOUGHT_WITH_CASH, label: t('money.kind.bought_with_cash') }] : [])],
      })).filter((g) => g.options.length),
    },
    { name: 'date', label: t('money.field.date'), type: 'date', required: true },
    { name: 'amount', label: t('money.field.amount'), inputmode: 'decimal', required: true },
  ];
  if (k.party === 'category') {
    fields.push({
      name: 'category_id', label: t('money.field.category'), type: 'select', required: true, placeholder: t('money.choose'),
      options: boot.categories.map((c) => ({ value: c.id, label: c.name })),
      help: can('acc.setup') ? '' : t('money.category_ask'),
    });
  }
  // An expense may be a utility bill, with its details.
  if (kind === 'expense' && links) {
    fields.push({ name: 'utility', label: t('util.utility'), type: 'select', placeholder: t('util.not_utility'), options: Object.entries(UTILITIES).map(([value, u]) => ({ value, label: t(u.label) })) });
    const u = UTILITIES[values.utility];
    if (u) {
      fields.push(
        { name: 'bill_month', label: t('util.month'), type: 'month', required: true },
        { name: 'units', label: u.unit ? t('util.units_in', { unit: u.unit }) : t('util.units'), inputmode: 'decimal' },
        { name: 'meter', label: t('util.meter'), inputmode: 'decimal' },
        { name: 'late_fee', label: t('util.late_fee'), inputmode: 'decimal', help: t('util.late_fee_help') },
        { name: 'due_date', label: t('util.due_date'), type: 'date' },
      );
    }
  }
  if (k.party === 'contact') {
    fields.push({
      name: 'party_id', label: t('money.field.contact'), type: 'select', required: true, placeholder: t('money.choose'),
      // Only a staff member's or shareholder's due is taken back from pay.
      options: boot.contacts.filter((c) => kind !== 'due_from_pay' || c.from_pay).map((c) => ({ value: c.id, label: t('money.contact_due', { name: c.name, due: money(c.due) }) })),
    });
  }
  if (k.party === 'shareholder') {
    fields.push({
      name: 'party_id', label: t('money.field.shareholder'), type: 'select', required: true, placeholder: t('money.choose'),
      options: boot.shareholders.map((s) => ({ value: s.id, label: s.advance ? t('money.advance_out', { name: s.name, advance: money(s.advance) }) : s.name })),
    });
  }
  if (k.party === 'staff') {
    // What the shop owes each person and what they owe back, to pay the right amount.
    fields.push({
      name: 'party_id', label: t('money.field.staff'), type: 'select', required: true, placeholder: t('money.choose'),
      options: boot.staff.map((s) => ({ value: s.id, label: t('money.staff_account', { name: s.name, owed: money(s.owed), advance: money(s.advance) }) })),
      help: boot.staff.length ? '' : t('money.no_staff'),
    });
  }
  if (k.period) {
    fields.push({ name: 'period', label: t('money.field.period'), type: 'month', required: true, help: t('money.period_help') });
  }
  if (k.party === 'vendor' || k.party === 'publisher') {
    fields.push({
      name: 'party_id', label: t(k.party === 'vendor' ? 'money.field.vendor' : 'money.field.publisher'), type: 'select', required: true, placeholder: t('money.choose'),
      options: boot.suppliers.filter((s) => s.kind === k.party).map((s) => ({
        value: s.id, label: s.owed === null ? s.name : t('money.supplier_owed', { name: s.name, owed: money(s.owed) }),
      })),
      help: boot.suppliers.some((s) => s.kind === k.party) ? '' : t('money.no_suppliers'),
    });
  }
  if (k.loan && boot.loans.length) {
    const names = new Map(boot.shareholders.map((s) => [s.id, s.name]));
    fields.push({
      name: 'loan_id', label: t('money.field.loan'), type: 'select', placeholder: t('money.no_loan'), help: t('money.loan_help'),
      options: boot.loans.map((l) => ({ value: l.id, label: `${l.number} · ${names.get(l.shareholder_id) || ''} · ${count(l.rate)}%` })),
    });
  }
  if (k.instalment) {
    fields.push({ name: 'instalment', label: t('money.field.instalment'), inputmode: 'decimal', help: t('money.instalment_help') });
  }
  if (k.covers) {
    fields.push({ name: 'covers_up_to', label: t('money.field.covers_up_to'), type: 'date', help: t('money.covers_help') });
  }
  if (k.sign) {
    fields.push({
      name: 'direction', label: t('money.field.adjust'), type: 'select', required: true, placeholder: t('money.choose'),
      options: [{ value: 'in', label: t('money.adjust.add') }, { value: 'out', label: t('money.adjust.cut') }],
    });
  }
  if (k.cash === 'either') {
    fields.push({
      name: 'direction', label: t('money.field.direction'), type: 'select', required: true, placeholder: t('money.choose'),
      options: [{ value: 'in', label: t('money.direction.in') }, { value: 'out', label: t('money.direction.out') }],
    });
  }
  if (k.cash !== 'none') {
    fields.push({ name: 'account_id', label: accountLabel(kind), type: 'select', required: true, placeholder: t('money.choose'), options: accounts });
  }
  if (k.cash === 'transfer') {
    fields.push({ name: 'to_account_id', label: t('money.field.to_account'), type: 'select', required: true, placeholder: t('money.choose'), options: accounts });
  }
  fields.push(
    { name: 'note', label: t('money.field.note'), type: 'textarea' },
    k.bill ? { name: 'ref', label: t('money.field.bill_no'), help: t('money.bill_help') }
      // A vendor payment or credit note pays the bill it names, else the oldest.
      : kind === 'vendor_payment' || kind === 'vendor_credit_note' ? { name: 'ref', label: t('money.field.pays_bill'), help: t('money.pays_bill_help') }
        : { name: 'ref', label: t('money.field.ref'), help: t('money.ref_help') },
  );
  return fields;
}

// What will happen on saving: final, or waiting and why.
export function approvalNotice(values, boot) {
  const amount = num(values.amount);
  if (!values.kind || !(amount > 0)) return '';
  const category = boot.categories.find((c) => c.id === values.category_id);
  const d = decide(boot.actor, { kind: values.kind, amount, category_needs_shareholder: Boolean(category && category.needs_shareholder) }, boot.approval);
  if (d.final) return html`<p class="approval approval-final">${t('money.will_be_final')}</p>`;
  return html`<div class="approval approval-wait"><strong>${t('money.will_wait')}</strong>
    <ul class="reasons">${reasonTexts(d.reasons).map((r) => html`<li>${r}</li>`)}</ul></div>`;
}

// Resolves {reason}, {fix}, {attach: record id} or null when closed.
// With `attach` (an uploaded document), each earlier entry offers to file
// the document on it instead of saving a new entry.
export function duplicateDialog(prompt, { attach = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (value) => {
      answered = true;
      resolve(value);
      dialog.close();
    };
    const dialog = formDialog(t('dup.title'), html`
      <ul class="warnings-list">${prompt.warnings.map((w, i) => html`<li class="warning">
        <p>${t(w.code, w.params)}</p>
        ${w.existing.length ? html`<ul class="existing">${w.existing.map((e) => html`<li>
          <span class="pairs"><span>${dateShort(e.date)}</span><span>${kindLabel(e.kind)}</span><strong>${money(e.amount)}</strong>${facts(details(e))}</span>
          <span class="muted">${t('money.by_name', { name: e.entered_by_name })} <code>${e.id}</code></span>
          ${attach ? html`<button type="button" class="btn btn-small" data-act="attach" data-id="${e.id}">${t('intake.attach_here')}</button>` : ''}</li>`)}</ul>` : ''}
        ${(w.claims || []).map((c) => html`<button type="button" class="btn btn-small" data-act="claim" data-id="${c.id}">${t('dup.pay_claim', { name: c.name, amount: money(c.amount) })}</button>`)}
        ${(w.uploads || []).map((id) => html`<a class="btn btn-small" href="#/upload/doc?id=${id}" target="_blank" rel="noopener noreferrer">${t('dup.open_upload')}</a>`)}
        ${w.fix ? html`<button type="button" class="btn" data-act="fix" data-i="${i}">${t(FIX_LABELS[w.fix.kind])}</button>` : ''}
      </li>`)}</ul>
      ${formView({
        submit: t('dup.save_anyway'),
        fields: [{ name: 'reason', label: t('dup.reason'), type: 'textarea', required: true, help: t('dup.reason_help') }],
      })}`);
    dialog.addEventListener('close', () => {
      if (!answered) resolve(null);
    });
    on(dialog, 'click', {
      fix: (e, btn) => answer({ fix: prompt.warnings[Number(btn.dataset.i)].fix }),
      attach: (e, btn) => answer({ attach: btn.dataset.id }),
      claim: (e, btn) => answer({ claim: btn.dataset.id }),
    });
    bindForm(dialog.querySelector('form.form'), {
      schema: { reason: { type: 'text', required: true, max: 500 } },
      onSubmit: async ({ reason }) => {
        answer({ reason: reason.trim() });
        return { status: 'saved' };
      },
    });
  });
}

// A date this many days back or ahead is asked about before saving.
const FAR_PAST_DAYS = 30;
const FAR_AHEAD_DAYS = 1;

// Sends a money entry as the money screen does, from any form: a date far
// back or ahead (rulebook 6.2) is asked about first, and a duplicate
// warning is answered (a reason, or the claim it pays) with the same op id,
// so it is saved once. Resolves to the write's reply; {status: 'closed'}
// when the person stops; {status: 'fix', fix} when they chose to turn the
// entry into another one.
export async function sendMoney(payload, opId) {
  const days = Math.round((Date.parse(`${payload.date}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86400000);
  if ((days < -FAR_PAST_DAYS || days > FAR_AHEAD_DAYS) && !(await confirmDialog({
    title: t('dup.title'), body: t(days < 0 ? 'warn.date_past' : 'warn.date_ahead', { days: Math.abs(days) }), ok: t('dup.save_anyway'),
  }))) return { status: 'closed' };
  const label = `${kindLabel(payload.kind)} · ${money(num(payload.amount))}`;
  let body = payload;
  for (;;) {
    const reply = await write('money.save', body, { opId, label });
    if (reply.status !== 'needs_input') return reply;
    const answer = await duplicateDialog(reply.prompt);
    if (!answer) return { status: 'closed' };
    if (answer.fix) return { status: 'fix', fix: answer.fix };
    // Guard G: this pays an approved claim.
    body = answer.claim ? { ...payload, claim_id: answer.claim } : { ...payload, reason: answer.reason };
  }
}

// For a publisher payment: what is owed, what earlier payments settled,
// and the latest sales day this payment settles, shown in the form's
// .supplier-slot. An empty "settles up to" field, or one still holding a
// suggestion, is filled in; resolves to the day filled in, else ''.
let hintSeq = 0;
export async function publisherHint(form, values, boot) {
  const slot = form.querySelector('.supplier-slot');
  const mine = ++hintSeq;
  if (!KINDS[values.kind].covers || !values.party_id || boot.suppliers.every((s) => s.owed === null)) {
    render(slot, '');
    return '';
  }
  try {
    const { data } = await read('publisher.suggest', { id: values.party_id, amount: num(values.amount) });
    if (mine !== hintSeq || !form.isConnected) return '';
    render(slot, html`<p class="approval">${t('money.publisher_hint', { owed: money(data.owed) })}
      ${data.settled_to ? html`<br>${t('money.settled_to', { date: dateShort(data.settled_to) })}` : ''}
      ${data.suggest ? html`<br>${t('money.suggest_covers', { date: dateShort(data.suggest) })}` : ''}</p>`);
    const covers = form.elements.covers_up_to;
    if (!covers || !data.suggest || (covers.value && covers.dataset.suggested !== '1')) return '';
    covers.value = data.suggest;
    covers.dataset.suggested = '1';
    return data.suggest;
  } catch (err) {
    render(slot, '');
    return '';
  }
}
