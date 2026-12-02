// The final settlement statement of someone leaving, on the letterhead:
// printed (or saved as PDF) and downloaded as Excel, at any time (until it
// is confirmed it shows the figures as they would be now).

import { html, on, render } from '../ui/html.js';
import { letterhead, signatures } from '../ui/letterhead.js';
import { errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { dateShort, money } from '../core/format.js';
import { xlsx } from '../../../shared/lib/xlsx.js';

// The statement's lines: [label, amount (negative: taken off), note].
function lines(f) {
  return [
    [t('leaving.line.owed'), f.owed, ''],
    [t('leaving.line.leave', { days: f.leave_days, unused: f.unused_leave, rate: money(f.day_rate) }), f.leave_pay, f.leave_reason || ''],
    [t('leaving.line.notice', { given: f.notice_given, expected: f.notice_expected, short: f.notice_short }), -f.notice_cut, f.notice_waived ? t('leaving.waived', { reason: f.notice_waived }) : ''],
    ...(f.adjustments || []).map((a) => [a.label, a.kind === 'add' ? a.amount : -a.amount, a.reason]),
    [t('leaving.line.advance'), -f.advance, ''],
    ...(f.dues ? [[t('leaving.line.dues'), -f.dues, '']] : []),
  ];
}

function book(d) {
  const b = (v) => ({ v, bold: true });
  const f = d.figures;
  return [{
    name: t('leaving.statement'),
    rows: [
      [b(t('leaving.statement')), d.staff.name],
      [t('leaving.dates', { notice: d.notice_date, last: d.last_day }), d.settlement ? t('leaving.status.settled') : t('leaving.not_confirmed')],
      [],
      ...lines(f).map(([label, amount, note]) => [label, amount, note]),
      [b(t('leaving.line.final')), b(f.final)],
    ],
  }];
}

export const settlementStatementPage = {
  path: '/leaving/statement',
  title: 'leaving.statement',
  perm: 'payroll.view',
  mount(el, { query }) {
    let d = null;
    read('separation.settlement', { id: query.id }).then(({ data }) => {
      d = data;
      const f = d.figures;
      render(el, html`<div class="list-bar no-print"><button type="button" class="btn btn-primary" data-act="print">${t('pay.print')}</button>
          <button type="button" class="btn" data-act="excel">${t('rep.download')}</button></div>
        <article class="doc">${letterhead()}
          <h2 class="doc-title">${t('leaving.statement')}</h2>
          <p><strong>${d.staff.name}</strong>${d.staff.position ? ` · ${d.staff.position}` : ''}<br>
            <span class="muted">${t('leaving.dates', { notice: dateShort(d.notice_date, true), last: dateShort(d.last_day, true) })}</span></p>
          ${d.settlement ? '' : html`<p class="notice notice-warn">${t('leaving.not_confirmed')}</p>`}
          <dl class="slip">${lines(f).map(([label, amount, note]) => html`<dt>${label}${note ? html`<br><span class="muted">${note}</span>` : ''}</dt>
            <dd>${amount < 0 ? `− ${money(-amount)}` : money(amount)}</dd>`)}
            <dt class="slip-total">${t('leaving.line.final')}</dt><dd class="slip-total">${money(f.final)}</dd></dl>
          ${signatures([t('pay.sign_issued'), t('pay.sign_received')])}
        </article>`);
    }).catch((err) => render(el, errorBox(errorText(err), true)));
    return on(el, 'click', {
      print: () => window.print(),
      excel: () => {
        if (!d) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([xlsx(book(d))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = `${t('leaving.statement')} ${d.staff.name}.xlsx`;
        a.click();
      },
    });
  },
};
