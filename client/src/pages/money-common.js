// Pieces shared by the money pages: the state chip, the reasons an entry
// waits, and a one-line description of an entry.

import { html } from '../ui/html.js';
import { chip } from '../ui/feedback.js';
import { t } from '../core/i18n.js';
import { money } from '../core/format.js';
import { write } from '../core/api.js';
import { pageAt } from '../core/pages.js';
import { toast } from '../ui/toast.js';
import { confirmDialog } from '../ui/dialog.js';
import { KINDS } from '../../../shared/money/kinds.js';

export const ACCOUNT_KINDS = Object.freeze({
  drawer: 'setup.account.drawer', bkash: 'setup.account.bkash', bank: 'setup.account.bank', owner: 'setup.account.owner',
});

export function stateChip(e) {
  if (e.status === 'cancelled') return chip(t('money.state.cancelled'), 'muted');
  if (e.status === 'replaced') return chip(t('money.state.replaced'), 'muted');
  if (e.approval === 'waiting') return chip(t('money.state.waiting'), 'warn');
  // Final, but flagged for a shareholder who hasn't looked yet.
  if (e.flagged_at && !e.looked_at) return chip(t('money.state.to_check'), 'warn');
  return chip(t('money.state.final'), 'ok');
}

// Each reason an entry waits for a shareholder, as a sentence.
// Amounts in a reason (the limit, a short or over) are shown as money.
export function reasonTexts(reasons) {
  return (reasons || []).map((r) => {
    const params = { ...r.params };
    for (const key of ['limit', 'amount']) if (typeof params[key] === 'number') params[key] = money(params[key]);
    return t(r.code, params);
  });
}

export function kindLabel(kind) {
  return t(KINDS[kind].label);
}

// Who or what the entry is about: "Cash → bKash", "Milk · Cash", "Rahim · Cash".
export function details(e) {
  if (e.kind === 'daily_shift') {
    const so = e.details.short_over;
    return so === 0 ? t('shift.line_balanced') : t(so < 0 ? 'shift.line_short' : 'shift.line_over', { amount: money(Math.abs(so)) });
  }
  if (e.kind === 'transfer') return t('money.transfer_line', { from: e.account, to: e.to_account });
  return [e.category, e.party, e.account].filter(Boolean).join(' · ');
}

export function amountCell(e) {
  return html`<span class="amount">${money(e.amount)}</span>`;
}

// Something owed: Paid, Pending, Partly paid, or Overdue with the days late.
const OWED = { paid: ['pay.state.paid', 'ok'], pending: ['pay.state.pending', 'muted'], partial: ['pay.state.partial', 'warn'], overdue: ['pay.state.overdue', 'danger'] };
export const owedChip = (s) => (OWED[s.status] ? chip(t(OWED[s.status][0], { days: s.days_late, amount: money(s.left) }), OWED[s.status][1]) : '');

// Opens the money screen filled in.
// Empty values are left out.
export const payLink = (fields) => `#/money/new?${new URLSearchParams(Object.entries(fields).filter(([, v]) => v !== null && v !== undefined && v !== '')).toString()}`;

// To pay's small form (pay.js `open`), over the page the person is on.
export function payHere(spec, onDone) {
  return pageAt('/pay').then((page) => page.open(spec, onDone)).catch(() => toast(t('err.network'), 'error'));
}

// Saves a setup item; when its name is close to one that exists ("Utility"
// and "Utilities"), asks whether to save it anyway or use the existing one.
// Returns the reply, or {status: 'use', name} to use the existing one.
export async function saveUnlessSimilar(action, payload) {
  const reply = await write(action, payload);
  const similar = reply.status === 'rejected' && reply.error.fields && reply.error.fields.name && reply.error.fields.name.code === 'val.similar';
  if (!similar) return reply;
  const existing = reply.error.fields.name.params.name;
  const saveNew = await confirmDialog({
    title: t('setup.similar_title'),
    body: t('setup.similar_body', { name: payload.name, existing }),
    ok: t('setup.similar_save_new'),
  });
  return saveNew ? write(action, { ...payload, confirm_similar: true }) : { status: 'use', name: existing };
}
