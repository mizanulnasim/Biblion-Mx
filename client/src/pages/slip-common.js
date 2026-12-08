// A payslip's figures, shared by the payslip document and Payroll (kept
// apart so that neither page's own code loads with the other).

import { html } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { dateShort, money } from '../core/format.js';

// An accounting month by its dates.
export const periodText = (s) => t('pay.period', { from: dateShort(`${s.period_from}T06:00:00Z`), to: dateShort(`${s.period_to}T06:00:00Z`) });

// The figures of a payslip (draft or issued), as label and amount lines.
export function slipLines(s) {
  const cut = s.unpaid_leave_days + s.unpaid_absent_days;
  const named = s.parts.filter((p) => p.name);
  return html`<dl class="slip">
    <dt>${t('pay.line.salary')}</dt><dd>${money(s.salary)}</dd>
    ${named.map((p) => html`<dt class="muted">${p.name}</dt><dd class="muted">${money(p.amount)}</dd>`)}
    <dt>${t('pay.line.days')}</dt><dd>${t('pay.days_of', { days: s.employed_days, of: s.month_days })}</dd>
    <dt>${t('pay.line.base')}</dt><dd>${money(s.base)}</dd>
    ${s.leave_days ? html`<dt>${t('pay.line.unpaid_leave')}</dt><dd>${t('pay.leave_cut', { leave: s.leave_days, cut: s.unpaid_leave_days })}</dd>` : ''}
    ${s.absent_days ? html`<dt>${t('pay.line.absent')}</dt><dd>${t('pay.absent_cut', { absent: s.absent_days, cut: s.unpaid_absent_days || 0 })}</dd>` : ''}
    ${cut ? html`<dt>${t('pay.line.cut', { days: cut, divisor: s.divisor })}</dt><dd>− ${money(s.unpaid_cut)}</dd>` : ''}
    ${s.overtime_pay ? html`<dt>${t('pay.line.overtime', { hours: s.overtime_hours, rate: money(s.overtime_rate) })}</dt><dd>+ ${money(s.overtime_pay)}</dd>` : ''}
    ${s.adjustments ? html`<dt>${t('pay.line.adjustments')}</dt><dd>${s.adjustments > 0 ? '+' : '−'} ${money(Math.abs(s.adjustments))}</dd>` : ''}
    <dt class="slip-total">${t('pay.line.net')}</dt><dd class="slip-total">${money(s.net)}</dd>
  </dl>
  ${s.note ? html`<p class="muted">${t('hr.note', { note: s.note })}</p>` : ''}`;
}
