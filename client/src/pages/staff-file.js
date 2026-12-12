// A staff member's file to print, or save as one PDF from the print
// dialog (rulebook 16.1): their details on the letterhead, then each
// current document that is a picture on a page of its own. Papers kept as
// PDF can't be placed inside, so they are listed to print separately.
// Only what the viewer may see is here: the server leaves out the rest.

import { html, on, render } from '../ui/html.js';
import { letterhead } from '../ui/letterhead.js';
import { errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { dateShort } from '../core/format.js';
import { dataUrl } from '../ui/files.js';

const row = (label, value) => (value ? html`<dt>${t(label)}</dt><dd>${value}</dd>` : '');

function fileView(s, pictures, others) {
  return html`<div class="list-bar no-print"><button type="button" class="btn btn-primary" data-act="print">${t('pay.print')}</button></div>
    <article class="doc">${letterhead()}
      <h2 class="doc-title">${t('hr.staff_file')}</h2>
      <p><strong>${s.name}</strong>${s.number ? ` · ${t('me.staff_number', { number: s.number })}` : ''}${s.designation || s.position ? ` · ${s.designation || s.position}` : ''}${s.department ? ` · ${s.department}` : ''}</p>
      <dl class="details">
        ${row('cafe.name_bn', s.name_bn)}${row('hr.father', s.father_name)}${row('hr.mother', s.mother_name)}${row('hr.blood_group', s.blood_group)}
        ${row('hr.birth_date', s.birth_date && dateShort(s.birth_date, true))}${row('setup.phone', s.phone)}${row('hr.phone2', s.phone2)}${row('shop.email', s.email)}
        ${row('hr.address', s.address)}${row('hr.permanent_address', s.permanent_address)}${row('hr.nid', s.nid)}
        ${row('hr.employment_type', s.employment_type)}${row('hr.supervisor', s.supervisor)}${row('hr.joined_on', s.joined_on && dateShort(s.joined_on, true))}
        ${row('hr.confirmed_on', s.confirmed_on && dateShort(s.confirmed_on, true))}${row('ppl.left_on', s.left_on && dateShort(s.left_on, true))}
        ${row('hr.skills', s.skills)}${row('hr.languages', s.languages)}${row('hr.computer_skills', s.computer_skills)}
      </dl>
      <h3 class="section-title">${t('hr.documents')}</h3>
      <ul class="moves">${s.documents.filter((d) => d.current).map((d) => html`<li><span>${d.category}</span><span class="muted">${d.doc_date ? t('hr.doc_dated', { date: dateShort(d.doc_date, true) }) : ''}</span></li>`)}</ul>
      ${others.length ? html`<p class="help">${t('hr.file_pdfs', { names: others.map((d) => d.category).join(', ') })}</p>` : ''}
    </article>
    ${pictures.map((p) => html`<article class="doc print-page"><h3 class="section-title">${p.category}</h3><img class="file-page" src="${p.url}" alt="${p.category}"></article>`)}`;
}

export const staffFilePage = {
  path: '/staff/file',
  title: 'hr.staff_file',
  perm: 'staff.view',
  mount(el, { query }) {
    render(el, html`<div aria-busy="true"></div>`);
    const urls = [];
    (async () => {
      try {
        const s = (await read('staff.get', { id: query.id })).data;
        const current = s.documents.filter((d) => d.current);
        const pictures = [];
        for (const d of current.filter((x) => x.mime.startsWith('image/'))) {
          const { data } = await read('files.get', { id: d.id });
          const url = dataUrl(data.mime, data.data);
          urls.push(url);
          pictures.push({ category: d.category, url });
        }
        render(el, fileView(s, pictures, current.filter((x) => !x.mime.startsWith('image/'))));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    })();
    const off = on(el, 'click', { print: () => window.print() });
    return () => {
      off();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  },
};
