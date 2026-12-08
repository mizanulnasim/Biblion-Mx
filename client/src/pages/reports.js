// Reports: choose one (only those this person may see; the icon beside
// the choice is that of the part of the app it reports on) and what it is for;
// it shows on the letterhead, prints (or saves as PDF from the print
// dialog), downloads as Excel and is emailed as PDF (and Excel) to an
// address typed or picked. Opened from a report-printing task, the print
// is what the task is done with.

import { html, on, render } from '../ui/html.js';
import { errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { bindForm, errorText, formView, tapWrite } from '../ui/form.js';
import { reportView, workbook } from '../ui/report.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { REPORTS, REPORT_GROUPS } from '../../../shared/reports/reports.js';
import { xlsx } from '../../../shared/lib/xlsx.js';
import { mark } from '../ui/types.js';
import { ACTIONS } from '../../../shared/contract/actions.js';

const TITLES = {
  daily: 'rep.title.daily', monthly: 'month.report', shareholders: 'rep.title.shareholders', salary: 'rep.title.salary',
  loans: 'rep.title.loans', dues: 'rep.title.dues', all_money: 'rep.title.all_money', books_monthly: 'rep.title.books_monthly',
  publisher_statement: 'rep.title.publisher_statement', tracker: 'rep.title.tracker', vendors: 'rep.title.vendors', vendor_tracker: 'rep.title.vendor_tracker', vendor_purchases: 'rep.title.vendor_purchases', payroll: 'rep.title.payroll', utilities: 'rep.title.utilities', events_result: 'rep.title.events_result',
  vendor_statement: 'rep.title.vendor_statement', payables: 'rep.title.payables',
  book_stock: 'rep.title.book_stock', book_selling: 'rep.title.book_selling', book_discrepancies: 'rep.title.book_discrepancies', book_movements: 'rep.title.book_movements', book_low: 'rep.title.book_low', requisitions: 'rep.title.requisitions',
  hr_attendance: 'rep.title.hr_attendance', hr_hours: 'rep.title.hr_hours', hr_leave: 'rep.title.hr_leave', hr_weekly: 'rep.title.hr_weekly', hr_schedule: 'rep.title.hr_schedule',
  hr_tasks: 'rep.title.hr_tasks', hr_performance: 'rep.title.hr_performance', hr_staff: 'rep.title.hr_staff', hr_employment: 'rep.title.hr_employment',
};
// The part of the app a report is about.
const PARTS = [['staff', /^(hr_|salary|payroll)/], ['stock', /^(book|publisher)/], ['buying', /^(vendor|requisitions)/], ['olive', /^shareholders/], ['events', /^events/]];
const partOf = (id) => (PARTS.find(([, ids]) => ids.test(id)) || ['money'])[0];
// The heading each group of reports is chosen under.
const GROUPS = { money: 'sub.money', buying: 'nav.suppliers', books: 'sub.books', events: 'sub.events', staff: 'nav.staff' };
const HR_KEYS = ['who', 'department_id', 'designation_id', 'staff_id'];
const WHO = { current: 'rep.hr.current', former: 'rep.hr.former', all: 'rep.hr.all' };
// What each kind of report is asked for, as query keys.
const KEYS = { date: ['date'], month: ['month'], range: ['from', 'to'], publisher: ['party_id', 'from', 'to'], vendor: ['party_id', 'from', 'to'], hr_date: ['date', ...HR_KEYS], hr_range: ['from', 'to', ...HR_KEYS] };

// Narrowing an HR report: current or former staff, a department, a designation.
function hrView(input, hr) {
  const pick = (key, label, list) => html`<label class="field-inline">${t(label)} <select data-key="${key}"><option value="">${t('rep.hr.any')}</option>
    ${list.map((x) => html`<option value="${x.id}" ${x.id === input[key] ? 'selected' : ''}>${x.name}</option>`)}</select></label>`;
  return html`<label class="field-inline">${t('rep.hr.who')} <select data-key="who">${Object.entries(WHO).map(([v, l]) => html`<option value="${v}" ${v === input.who ? 'selected' : ''}>${t(l)}</option>`)}</select></label>
    ${pick('department_id', 'rep.hr.department_col', hr.departments)}${pick('designation_id', 'rep.hr.designation_col', hr.designations)}${pick('staff_id', 'rep.hr.person_col', hr.staff)}`;
}

function inputsView(report, input, choices, hr) {
  const kind = REPORTS[report].input;
  if (kind === 'hr_date') return html`<label class="field-inline">${t('rep.date')} <input type="date" data-key="date" value="${input.date}"></label>${hrView(input, hr)}`;
  if (kind === 'hr_range') {
    return html`<label class="field-inline">${t('rep.from')} <input type="date" data-key="from" value="${input.from}"></label>
      <label class="field-inline">${t('rep.to')} <input type="date" data-key="to" value="${input.to}"></label>${hrView(input, hr)}`;
  }
  const range = html`<label class="field-inline">${t('rep.from')} <input type="date" data-key="from" value="${input.from}"></label>
    <label class="field-inline">${t('rep.to')} <input type="date" data-key="to" value="${input.to}"></label>`;
  if (kind === 'publisher' || kind === 'vendor') {
    return html`<label class="field-inline">${t('rep.party')} <select data-key="party_id">${choices.map((c) => html`<option value="${c.id}" ${c.id === input.party_id ? 'selected' : ''}>${c.name}</option>`)}</select></label>${range}`;
  }
  if (kind === 'date') return html`<label class="field-inline">${t('rep.date')} <input type="date" data-key="date" value="${input.date}"></label>`;
  if (kind === 'month') return html`<label class="field-inline">${t('hr.month')} <input type="month" data-key="month" value="${input.month}"></label>`;
  return range;
}

// "Email": to an address typed, or picked from the vendors', publishers'
// and users' (offered as the person types); the PDF always, the Excel
// when ticked. One that can't go now waits in the outbox.
function emailDialog(report, { input: asked, addresses }) {
  const dialog = formDialog(t('rep.email_title'), formView({
    submit: t('docs.send'),
    fields: [
      { name: 'address', label: t('docs.to'), type: 'email', required: true, autocomplete: 'email' },
      { name: 'excel', label: t('rep.email_excel'), type: 'checkbox' },
      { name: 'message', label: t('docs.message'), type: 'textarea' },
    ],
  }));
  const form = dialog.querySelector('form.form');
  form.elements.address.setAttribute('list', 'rep-addresses');
  render(form.appendChild(document.createElement('div')), html`<datalist id="rep-addresses">${addresses.map((x) => html`<option value="${x.email}">${x.name}</option>`)}</datalist>`);
  bindForm(form, {
    schema: ACTIONS['reports.email'].schema, busyLabel: t('rep.email_sending'),
    mapValues: (v) => ({ ...Object.fromEntries(Object.entries(asked).filter(([, x]) => x)), report, address: v.address.trim(), excel: v.excel, message: v.message || null }),
    onSubmit: (v) => write('reports.email', v),
    onSaved: (reply) => {
      dialog.close();
      toast(reply.data.mail === 'sent' ? t('docs.sent') : t('rep.email_waiting'));
    },
  });
}

export const reportsPage = {
  path: '/reports',
  title: 'nav.reports',
  perm: 'acc.view_all|payroll.view|closing.month|acc.shareholders|books.view|books.requisition|reports.view',
  mount(el, { query }) {
    const mine = Object.keys(REPORTS).filter((id) => can(REPORTS[id].perm));
    const report = mine.includes(query.report) ? query.report : mine[0];
    let data = null;
    // Opens the same page with changed query keys (the task stays).
    const go = (changes) => {
      const next = new URLSearchParams({ ...query, ...changes });
      location.hash = `#/reports?${next}`;
    };
    async function load() {
      const asked = Object.fromEntries(KEYS[REPORTS[report].input].filter((k) => query[k]).map((k) => [k, query[k]]));
      try {
        data = (await read('reports.get', { report, ...asked })).data;
        render(el, html`<div class="list-bar no-print">
            <label class="field-inline">${mark(partOf(report), '', true)} ${t('rep.choose')} <select data-role="report">${REPORT_GROUPS.map((g) => [g, mine.filter((id) => REPORTS[id].group === g)]).map(([g, ids]) => (ids.length ? html`<optgroup label="${t(GROUPS[g])}">
              ${ids.map((id) => html`<option value="${id}" ${id === report ? 'selected' : ''}>${t(TITLES[id])}</option>`)}</optgroup>` : ''))}</select></label>
            ${inputsView(report, data.input, data.choices, data.hr)}
            <span class="list-bar" style="margin:0 0 0 auto"><button type="button" class="btn" data-act="print">${t('pay.print')}</button>
              <button type="button" class="btn" data-act="excel">${t('rep.download')}</button>
              <button type="button" class="btn" data-act="email">${t('docs.email')}</button></span>
          </div>
          ${query.task ? html`<p class="notice no-print">${t('rep.task_note')}</p>` : ''}
          ${reportView(data.model)}`);
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }
    const onChange = (e) => {
      if (e.target.dataset.role === 'report') {
        const keep = { ...query };
        for (const k of ['date', 'month', 'from', 'to', 'party_id', ...HR_KEYS]) delete keep[k];
        location.hash = `#/reports?${new URLSearchParams({ ...keep, report: e.target.value })}`;
      } else if (e.target.dataset.key && (e.target.value || HR_KEYS.includes(e.target.dataset.key))) {
        go({ report, [e.target.dataset.key]: e.target.value });
      }
    };
    el.addEventListener('change', onChange);
    const off = on(el, 'click', {
      // Printing is noted, so a report-printing task can be done with it.
      print: (e, btn) => {
        window.print();
        const ref = Object.values(data.input).join(' – ');
        tapWrite(btn, () => write('reports.printed', { report, ref }), (reply) => query.task && write('tasks.record', { id: query.task, record_id: reply.record_id }));
      },
      email: () => emailDialog(report, data),
      excel: () => {
        const bytes = xlsx(workbook(data.model));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = `${t(TITLES[report])} ${Object.values(data.input).join(' ')}.xlsx`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      },
    });
    if (!report) return off;
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      el.removeEventListener('change', onChange);
    };
  },
};
