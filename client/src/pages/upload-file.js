// The check screen's form for a paper kept in the document library: what
// it is filed on (a staff member with the document's category, their
// leave, an applicant, a supplier or an account), the paper's own date,
// number and amount, when it expires, a title and a note. A quotation can
// become a task for the shareholders.

import { html, render } from '../ui/html.js';
import { bindForm, formView } from '../ui/form.js';
import { t, getLang } from '../core/i18n.js';
import { write } from '../core/api.js';
import { dateShort, today } from '../core/format.js';
import { INTAKE_KINDS } from '../../../shared/intake/kinds.js';

const option = (x) => ({ value: x.id, label: x.name });

function fieldsFor(kind, c, values) {
  const link = INTAKE_KINDS[kind].link;
  const choose = t('money.choose');
  const staff = { name: 'staff_id', label: t('intake.file.staff'), type: 'select', required: true, placeholder: choose, options: c.staff.map(option) };
  const out = [];
  if (link === 'staff') out.push(staff);
  if (kind === 'staff_doc') {
    out.push({ name: 'category_id', label: t('intake.file.category'), type: 'select', required: true, placeholder: choose, options: c.categories.map((x) => ({ value: x.id, label: getLang() === 'bn' && x.name_bn ? x.name_bn : x.name })) });
  }
  if (link === 'leave') {
    out.push(staff, {
      name: 'leave_id', label: t('intake.file.leave'), type: 'select', placeholder: t('intake.file.no_leave'),
      options: c.leaves.filter((l) => l.staff_id === values.staff_id).map((l) => ({ value: l.id, label: `${dateShort(l.from)} – ${dateShort(l.to)}` })),
    });
  }
  if (link === 'applicant') out.push({ name: 'applicant_id', label: t('intake.file.applicant'), type: 'select', required: true, placeholder: choose, options: c.applicants.map(option) });
  if (link === 'supplier') {
    out.push({ name: 'party_id', label: t('intake.file.supplier'), type: 'select', required: kind !== 'quotation', placeholder: choose, options: c.suppliers.map(option) });
  }
  if (link === 'account') out.push({ name: 'account_id', label: t('money.field.account'), type: 'select', required: true, placeholder: choose, options: c.accounts.map(option) });
  out.push(
    { name: 'title', label: t('intake.file.title'), help: t('intake.file.title_help') },
    { name: 'date', label: t('intake.file.date'), type: 'date', required: true },
    { name: 'ref', label: t('intake.file.number') },
  );
  if (['quotation', 'supplier_statement', 'other'].includes(kind)) out.push({ name: 'amount', label: t('money.field.amount'), inputmode: 'decimal' });
  const category = c.categories.find((x) => x.id === values.category_id);
  if ((category && category.has_expiry) || kind === 'agreement' || kind === 'other') out.push({ name: 'expires_on', label: t('intake.file.expires'), type: 'date' });
  out.push({ name: 'note', label: t('money.field.note'), type: 'textarea' });
  if (kind === 'quotation') out.push({ name: 'make_task', label: t('intake.file.make_task'), type: 'checkbox', help: t('intake.file.make_task_help') });
  return out;
}

// choices: from intake.file_choices. Redrawn when the staff member or the
// category changes (their leaves, whether it expires).
export function fileForm(slot, doc, choices, onConfirmed) {
  const found = doc.proposal.file || {};
  let values = { date: found.doc_date || today(), ref: found.doc_no || '', amount: found.amount ? String(found.amount) : '', party_id: found.party_id || '' };
  const draw = () => {
    render(slot, html`<p class="help">${t('intake.file.help')}</p>${formView({ fields: fieldsFor(doc.kind, choices, values), values, submit: t('intake.confirm') })}`);
    const form = slot.querySelector('form');
    form.addEventListener('change', (e) => {
      if (e.target.name !== 'staff_id' && e.target.name !== 'category_id') return;
      values = Object.fromEntries([...form.elements].filter((x) => x.name).map((x) => [x.name, x.type === 'checkbox' ? x.checked : x.value]));
      draw();
    });
    bindForm(form, {
      schema: {}, busyLabel: t('common.saving'),
      mapValues: (v) => Object.fromEntries(Object.entries({ ...v, id: doc.id, make_task: v.make_task || null }).filter(([, x]) => x !== '' && x !== false && x !== undefined)),
      onSubmit: (v) => write('intake.confirm', v),
      onSaved: onConfirmed,
    });
  };
  draw();
}
