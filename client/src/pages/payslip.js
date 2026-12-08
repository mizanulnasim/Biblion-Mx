// A payslip as a document (letterhead, figures, what was paid in the
// month), ready to print. Nobody sees anyone else's payslip without
// payroll.view.

import { html, on, render } from '../ui/html.js';
import { letterhead, signatures } from '../ui/letterhead.js';
import { errorBox, staleNotice } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { dateShort, money, monthLabel } from '../core/format.js';
import { kindLabel } from './money-common.js';
import { xlsx } from '../../../shared/lib/xlsx.js';
import { periodText, slipLines } from './slip-common.js';

function documentView(data) {
  const { staff, slip, entries } = data;
  return html`<article class="doc">
    ${letterhead()}
    <h2 class="doc-title">${t('pay.payslip')}</h2><p class="muted">${monthLabel(slip.month)} · ${periodText(slip)}</p>
    <p><strong>${staff.name}</strong>${staff.number ? ` · ${staff.number}` : ''}${staff.position ? ` · ${staff.position}` : ''}<br>
      <span class="muted">${t('pay.joined', { date: dateShort(`${staff.joined_on}T06:00:00Z`) })}</span></p>
    ${slip.status === 'cancelled' ? html`<p class="notice notice-warn">${t('pay.slip_cancelled', { reason: slip.cancel_reason })}</p>` : ''}
    ${slipLines(slip)}
    <h3 class="section-title">${t('pay.this_month')}</h3>
    ${entries.length ? html`<dl class="slip">${entries.map((e) => html`<dt>${kindLabel(e.kind)} <span class="muted">${dateShort(`${e.date}T06:00:00Z`)}</span></dt><dd>${money(e.amount)}</dd>`)}</dl>`
      : html`<p class="muted">${t('pay.nothing_paid')}</p>`}
    <p class="muted doc-foot">${t('pay.issued_on', { date: dateShort(slip.issued_at) })}</p>
    ${signatures([t('pay.sign_issued'), t('pay.sign_received')])}
  </article>`;
}

// The payslip as an Excel sheet: who, the month, each figure, what was paid.
function payslipBook({ staff, slip, entries }) {
  const b = (v) => ({ v, bold: true });
  const rows = [
    [b(t('pay.payslip')), `${monthLabel(slip.month)} · ${periodText(slip)}`],
    [staff.name, [staff.number, staff.position].filter(Boolean).join(' · ')],
    [],
    [t('pay.line.salary'), slip.salary],
    ...slip.parts.filter((p) => p.name).map((p) => [p.name, p.amount]),
    [t('pay.line.days'), t('pay.days_of', { days: slip.employed_days, of: slip.month_days })],
    [t('pay.line.base'), slip.base],
    ...(slip.unpaid_cut ? [[t('pay.line.cut', { days: slip.unpaid_leave_days + slip.unpaid_absent_days, divisor: slip.divisor }), -slip.unpaid_cut]] : []),
    ...(slip.overtime_pay ? [[t('pay.line.overtime', { hours: slip.overtime_hours, rate: slip.overtime_rate }), slip.overtime_pay]] : []),
    ...(slip.adjustments ? [[t('pay.line.adjustments'), slip.adjustments]] : []),
    [b(t('pay.line.net')), b(slip.net)],
    [],
    [b(t('pay.this_month'))],
    ...entries.map((e) => [`${kindLabel(e.kind)} ${e.date}`, e.amount]),
  ];
  return [{ name: slip.month, rows }];
}

export const payslipPage = {
  path: '/payslip',
  title: 'pay.payslip',
  perm: 'payroll.view|self.staff',
  mount(el, { query }) {
    read('payroll.payslip', { id: query.id }).then(({ data, cachedAt }) => {
      render(el, html`${staleNotice(cachedAt)}
        <div class="list-bar no-print"><button type="button" class="btn btn-primary" data-act="print">${t('pay.print')}</button>
          <button type="button" class="btn" data-act="excel">${t('rep.download')}</button></div>
        ${documentView(data)}`);
      slip = data;
    }).catch((err) => render(el, errorBox(errorText(err), true)));
    let slip = null;
    return on(el, 'click', {
      print: () => window.print(),
      excel: () => {
        if (!slip) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([xlsx(payslipBook(slip))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = `${t('pay.payslip')} ${slip.staff.name} ${slip.slip.month}.xlsx`;
        a.click();
      },
    });
  },
};
