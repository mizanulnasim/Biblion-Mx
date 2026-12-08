// The check screen for one uploaded document. The scan is shown beside what
// the app prepared. First the person says what the document is; then they
// check the prepared entry (the app lists what it was unsure of, and which
// approval rule the entry falls under), and one Confirm creates it under the
// normal checks and files the document on it. A possible duplicate offers
// to file the document on the earlier entry instead.

import { html, on, render } from '../ui/html.js';
import { icon } from '../ui/icons.js';
import { errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, fieldView, formView, tapWrite } from '../ui/form.js';
import { dataUrl } from '../ui/files.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { dateShort, money, today } from '../core/format.js';
import { isDirty, markDirty } from '../core/router.js';
import { can } from '../core/state.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { INTAKE_GROUPS, INTAKE_KINDS, filedAtOnce } from '../../../shared/intake/kinds.js';
import { fileForm } from './upload-file.js';
import { loyverseForm, loyverseResult } from './upload-loyverse.js';
import { linesForm, listResult } from './upload-lines.js';
import { approvalNotice, duplicateDialog, fieldsFor } from './money-fields.js';
import { kindLabel } from './money-common.js';
import { openEntry } from './money-entry.js';
import { bookLabel, bookList, findBook } from './books-common.js';
import { intakeChip } from './upload-common.js';
import { headed } from '../ui/tip.js';

const UNSURE = {
  date: 'intake.unsure.date', amount: 'intake.unsure.amount', party: 'intake.unsure.party', ref: 'intake.unsure.ref',
  lines: 'intake.unsure.lines', new_titles: 'intake.unsure.new_titles',
  net_sales: 'intake.unsure.net_sales', cash: 'intake.unsure.cash', actual_cash: 'intake.unsure.actual_cash', columns: 'intake.unsure.columns',
  mobile: 'intake.unsure.mobile', number: 'intake.unsure.number',
};
const PAID = { now: 'intake.paid_now', later: 'intake.paid_later' };
// Loyverse's CSV reports that fill the daily shift.
const CSV_REPORT = { shifts: 'intake.csv.shifts', summary: 'intake.csv.summary', payments: 'intake.csv.payments' };
const MONEY_FIELDS = ['kind', 'date', 'amount', 'account_id', 'to_account_id', 'category_id', 'party_id', 'ref', 'note'];

function scanView(doc, url) {
  if (!doc.file) return '';
  if (doc.file.mime.startsWith('image/')) return html`<img class="scan-img" src="${url}" alt="${doc.file.name}">`;
  if (doc.file.mime === 'application/pdf') return html`<iframe class="scan-pdf" src="${url}" title="${doc.file.name}"></iframe>`;
  return html`<pre class="scan-text">${doc.text}</pre>`;
}

// "Read this paper with Gemini?": asked every time, for every paper the
// app's own rules could not tell. Nothing is sent unless the person says
// yes; onRead(reply) runs once Gemini was asked.
function askGemini(id, onRead) {
  const dialog = formDialog(t('paper.ai.title'), html`
    <p>${t('paper.ai.body')}</p>
    <p class="notice notice-warn">${t('paper.ai.warning')}</p>
    <div class="form-actions">
      <button type="button" class="btn btn-primary" data-act="yes">${t('paper.ai.yes')}</button>
      <button type="button" class="btn" data-act="no">${t('paper.ai.no')}</button>
    </div>
    <p class="muted">${t('paper.ai.every_time')}</p>`);
  on(dialog, 'click', {
    no: () => dialog.close(),
    yes: (e, btn) => tapWrite(btn, () => write('intake.read_ai', { id, consent: true }), (reply) => {
      dialog.close();
      onRead(reply);
    }, t('paper.ai.reading')),
  });
}

// Whether the person still has to say what it is.
const noKind = (doc) => doc.status === 'needs_kind' || doc.status === 'to_sort';

function kindStep(doc) {
  return html`<section class="panel">${headed(t('intake.what_is_it'), t('intake.what_help'))}
    ${doc.status === 'to_sort' && doc.can_ai ? html`<div class="form-actions"><button type="button" class="btn" data-act="gemini">${t('paper.read_ai')}</button></div>` : ''}
    ${Object.keys(INTAKE_GROUPS).map((g) => html`<h3 class="kind-group">${t(INTAKE_GROUPS[g])}</h3>
    <div class="kind-grid">${Object.keys(INTAKE_KINDS).filter((k) => INTAKE_KINDS[k].group === g).map((k) => html`<button type="button" class="btn kind-btn ${doc.guess === k ? 'btn-primary' : ''}" data-act="kind" data-kind="${k}">
      ${t(INTAKE_KINDS[k].label)}${doc.guess === k ? html`<span class="kind-guess">${t('intake.looks_like')}</span>` : ''}</button>`)}</div>`)}</section>`;
}

// What a bKash slip was, and how a receipt says it was paid.
const BKASH_TYPE = {
  payment: 'intake.bkash.payment', send: 'intake.bkash.send', cash_out: 'intake.bkash.cash_out', to_bank: 'intake.bkash.to_bank',
  cash_in: 'intake.bkash.cash_in', received: 'intake.bkash.received',
};
const VIA = { bkash: 'intake.via.bkash', bank: 'intake.via.bank', cash: 'intake.via.cash' };

function unsureView(proposal) {
  const items = (proposal.unsure || []).map((u) => t(UNSURE[u]));
  if (proposal.paid) items.unshift(t(PAID[proposal.paid]));
  if (proposal.bkash_type) items.unshift(t(BKASH_TYPE[proposal.bkash_type]));
  else if (proposal.via) items.push(t(VIA[proposal.via]));
  if (proposal.delivery && proposal.delivery.discount) items.push(t('intake.discount_seen', { amount: money(proposal.delivery.discount) }));
  return items.length ? html`<div class="notice notice-warn"><div><strong>${t('intake.check_these')}</strong><ul class="reasons">${items.map((i) => html`<li>${i}</li>`)}</ul></div></div>` : '';
}

// What each record a document was filed on is, after Confirm.
const MADE = {
  money: 'intake.made_money', delivery: 'intake.made_delivery', stf: 'intake.made_staff', lev: 'intake.made_leave', apl: 'intake.made_applicant',
  sup: 'intake.made_supplier', mac: 'intake.made_account', tsk: 'intake.made_task', sales: 'intake.made_sales', rqn: 'intake.made_requisition',
  cor: 'intake.made_cafe_order', cus: 'intake.made_customer', mcd: 'intake.made_card', fdr: 'intake.made_free_drink',
};
// Where each made record opens.
const OPEN_AT = { rqn: (id) => `#/books/req?id=${id}`, cor: (id) => `#/cafe/order?id=${id}`, cus: (id) => `#/customer?id=${id}` };

function resultView(doc) {
  const records = (doc.result && doc.result.records) || [];
  const next = doc.result && doc.result.next;
  const gone = doc.status === 'discarded' || doc.status === 'set_aside';
  return html`<section class="panel">
    <h2 class="section-title">${intakeChip(doc.status)}</h2>
    ${gone ? html`<p>${t('intake.discarded_because', { reason: doc.discard_reason })}</p><p class="help">${t('intake.bring_back_help')}</p>` : ''}
    ${records.length ? html`<ul class="moves">${records.map((r) => html`<li><span>${t(MADE[r.type])} <code>${r.id}</code></span>
      ${r.type === 'money' ? html`<button type="button" class="btn btn-small" data-act="open-entry" data-id="${r.id}">${t('shift.open')}</button>` : ''}
      ${r.type === 'delivery' ? html`<a class="btn btn-small" href="#/books/deliveries">${t('nav.deliveries')}</a>` : ''}
      ${OPEN_AT[r.type] ? html`<a class="btn btn-small" href="${OPEN_AT[r.type](r.id)}">${t('intake.open')}</a>` : ''}</li>`)}</ul>` : ''}
    ${doc.result ? html`${loyverseResult(doc.result)}${listResult(doc.result)}` : ''}
    ${next ? html`<p class="notice">${can(next.perm) ? html`<a href="#${next.to}">${t(next.text)}</a>` : html`${t(next.text)} ${t('intake.next.not_yours')}`}</p>` : ''}
    ${doc.status === 'confirmed' && !records.length && !(doc.result || {}).sales && !(doc.result || {}).items ? html`<p>${t('intake.kept_only')}</p>` : ''}
    <div class="form-actions">${gone ? html`<button type="button" class="btn" data-act="bring-back">${t('intake.bring_back')}</button>` : ''}
      ${doc.status === 'confirmed' && filedAtOnce(doc.kind) ? html`<a class="btn" href="#/documents?id=${doc.file.id}">${t('paper.open_in_documents')}</a>
      <button type="button" class="btn" data-act="change-kind">${t('paper.choose_kind')}</button>` : ''}
      <a class="btn btn-primary" href="#/upload">${t('intake.another')}</a></div>
  </section>`;
}

export const uploadDocPage = {
  path: '/upload/doc',
  title: 'intake.check_title',
  perm: 'intake.upload',
  mount(el, { query }) {
    let doc = null;
    let boot = null;
    let books = null;
    let scanUrl = '';
    let values = null;

    function moneyForm(slot) {
      const def = INTAKE_KINDS[doc.kind];
      const fields = fieldsFor(values.kind, boot).filter((f) => MONEY_FIELDS.includes(f.name) && f.name !== 'note');
      fields[0].groups = fields[0].groups.map((g) => ({ ...g, options: g.options.filter((o) => def.kinds.includes(o.value)) })).filter((g) => g.options.length);
      const old = slot.querySelector('form');
      const wasDirty = Boolean(old && isDirty(old));
      if (old) markDirty(old, false);
      render(slot, formView({
        fields: [...fields, { name: 'note', label: t('money.field.note'), type: 'textarea' }],
        values,
        submit: t('intake.confirm'),
        extra: html`<div class="approval-slot" aria-live="polite">${approvalNotice(values, boot)}</div>`,
      }));
      const form = slot.querySelector('form');
      if (wasDirty) markDirty(form, true);
      const current = () => {
        const v = { ...values };
        for (const input of form.elements) if (input.name) v[input.name] = input.value;
        return v;
      };
      form.addEventListener('change', (e) => {
        values = current();
        if (e.target.name === 'kind') moneyForm(slot);
      });
      form.addEventListener('input', () => {
        values = current();
        render(form.querySelector('.approval-slot'), approvalNotice(values, boot));
      });
      bindForm(form, {
        schema: ACTIONS['intake.confirm'].schema,
        busyLabel: t('common.saving'),
        mapValues: (raw) => {
          const out = { id: doc.id };
          for (const f of MONEY_FIELDS) if (raw[f]) out[f] = raw[f];
          return out;
        },
        onSubmit: (payload) => confirm(payload),
        onSaved: () => {
          toast(t('intake.confirmed'));
          load();
        },
      });
    }

    // A line's cost as "% off" the printed price, or the publisher's usual commission.
    function offText(l, publisherId) {
      const price = Number(l.printed_price);
      if (l.unit_cost !== '' && price) return t('intake.off', { pct: Math.round((1 - Number(l.unit_cost) / price) * 1000) / 10 });
      const p = books.publishers.find((x) => x.id === publisherId);
      return p ? t('intake.off_usual', { pct: p.commission }) : '';
    }

    function deliveryForm(slot) {
      const f = (spec) => fieldView(spec, values[spec.name]);
      render(slot, html`${bookList(books.books, books.publishers)}<form class="form" novalidate>
        <div class="pair">
          ${f({ name: 'publisher_id', label: t('books.publisher'), type: 'select', required: true, placeholder: t('money.choose'), options: books.publishers.map((p) => ({ value: p.id, label: p.name })) })}
          ${f({ name: 'date', label: t('money.field.date'), type: 'date', required: true })}
          ${f({ name: 'challan', label: t('books.challan') })}
        </div>
        <div class="lines">${values.lines.map((l, i) => html`<div class="sale-row">
          <div class="field line-title"><label for="f-lines.${i}.book">${t('books.title')}</label>
            <input id="f-lines.${i}.book" name="lines.${i}.book" list="book-titles" value="${l.book}" autocomplete="off">
            <p class="help">${findBook(l.book, books.books, books.publishers) ? t('books.line_existing', { on_hand: findBook(l.book, books.books, books.publishers).on_hand }) : t('books.line_new')}</p></div>
          <div class="field"><label for="f-lines.${i}.printed_price">${t('books.printed_price')}</label><input id="f-lines.${i}.printed_price" name="lines.${i}.printed_price" inputmode="decimal" value="${l.printed_price}"></div>
          <div class="field"><label for="f-lines.${i}.qty">${t('books.copies')}</label><input id="f-lines.${i}.qty" name="lines.${i}.qty" inputmode="numeric" value="${l.qty}"></div>
          <div class="field"><label for="f-lines.${i}.unit_cost">${t('intake.cost_each')}</label><input id="f-lines.${i}.unit_cost" name="lines.${i}.unit_cost" inputmode="decimal" value="${l.unit_cost}" placeholder="${t('intake.cost_default')}">
            <p class="help">${offText(l, values.publisher_id)}</p></div>
          <input type="hidden" name="lines.${i}.read" value="${l.read || ''}"><input type="hidden" name="lines.${i}.isbn" value="${l.isbn || ''}">
          <button type="button" class="icon-btn" data-act="remove-line" data-i="${i}" aria-label="${t('books.remove_line')}">${icon('close')}</button>
          ${l.read && l.read !== l.book ? html`<p class="help line-read">${t('intake.read_as', { read: l.read })}${l.isbn ? ` · ISBN ${l.isbn}` : ''}</p>` : ''}
        </div>`)}</div>
        <input type="hidden" name="lines"><p class="field-error" id="f-lines-err"></p>
        <button type="button" class="btn btn-small" data-act="add-line">${t('books.add_line')}</button>
        <div class="pair">
          ${f({ name: 'paid', label: t('books.paid'), inputmode: 'decimal' })}
          ${f({ name: 'paid_account_id', label: t('money.field.from_account'), type: 'select', placeholder: t('money.choose'), options: boot.accounts.map((a) => ({ value: a.id, label: a.name })) })}
        </div>
        ${f({ name: 'checked', label: t('intake.checked_lines'), type: 'checkbox', help: t('intake.checked_lines_help') })}
        <div class="challan-attach"></div>
        <div class="form-error" role="alert"></div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">${t('intake.confirm')}</button></div>
      </form>`);
      const form = slot.querySelector('form');
      const collect = () => {
        const v = { ...values, lines: [] };
        for (const input of form.elements) {
          const m = /^lines\.(\d+)\.(\w+)$/.exec(input.name || '');
          if (m) {
            v.lines[Number(m[1])] = v.lines[Number(m[1])] || {};
            v.lines[Number(m[1])][m[2]] = input.value;
          } else if (input.name && input.name !== 'lines') {
            v[input.name] = input.type === 'checkbox' ? input.checked : input.value;
          }
        }
        v.lines = v.lines.filter(Boolean);
        return v;
      };
      form.addEventListener('input', () => markDirty(form, true));
      on(form, 'click', {
        'add-line': () => {
          values = collect();
          values.lines.push({ book: '', printed_price: '', qty: '', unit_cost: '', read: '', isbn: '' });
          deliveryForm(slot);
          markDirty(slot.querySelector('form'), true);
          const inputs = slot.querySelectorAll('.line-title input');
          inputs[inputs.length - 1].focus();
        },
        'remove-line': (e, btn) => {
          values = collect();
          values.lines.splice(Number(btn.dataset.i), 1);
          deliveryForm(slot);
        },
        'attach-challan': (e, btn) => tapWrite(btn, () => attach(btn.dataset.id)),
      });
      bindForm(form, {
        schema: {},
        busyLabel: t('common.saving'),
        mapValues: () => {
          values = collect();
          const out = {
            id: doc.id, date: values.date, publisher_id: values.publisher_id || null, challan: values.challan || null,
            lines: values.lines.filter((l) => l.book).map((l) => {
              const book = findBook(l.book, books.books, books.publishers);
              return { book_id: book ? book.id : null, title: book ? null : l.book, printed_price: l.printed_price, qty: l.qty, unit_cost: l.unit_cost || null, read: l.read || null, isbn: l.isbn || null };
            }),
            accept_prices: Boolean(values.checked), accept_checks: Boolean(values.checked),
          };
          if (values.paid) Object.assign(out, { paid: values.paid, paid_account_id: values.paid_account_id || null });
          return out;
        },
        onSubmit: async (payload) => {
          const reply = await write('intake.confirm', payload);
          // The same challan came before: offer to file the document on that delivery.
          const dup = reply.status === 'rejected' && reply.error.fields && reply.error.fields.challan;
          render(form.querySelector('.challan-attach'), dup && dup.code === 'dup.challan'
            ? html`<button type="button" class="btn" data-act="attach-challan" data-id="${dup.params.id}">${t('intake.attach_delivery')}</button>` : '');
          return reply;
        },
        onSaved: () => {
          toast(t('intake.confirmed'));
          load();
        },
      });
    }

    // A Loyverse shift report (a printed slip, or the CSV reports read together): the figures read, and the daily shift form
    // opened with them (saving the shift files the report on it).
    function shiftView(d) {
      const s = d.proposal.shift;
      const rows = [['shift.net_sales', s.net_sales], ['shift.cash', s.cash], ['shift.bkash', s.bkash], ['shift.card', s.card], ['intake.shift.due', s.due],
        ['intake.shift.paid_out', s.paid_out], ['intake.shift.expected', s.expected_cash], ['shift.actual_cash', s.actual_cash], ['intake.shift.difference', s.difference]]
        .filter(([, v]) => v !== undefined);
      const params = new URLSearchParams({ date: s.date, from_doc: d.id });
      for (const k of ['net_sales', 'cash', 'bkash', 'card', 'actual_cash']) if (s[k] !== undefined) params.set(k, s[k]);
      if (s.expected_cash !== undefined) params.set('pos_expected', s.expected_cash);
      if (s.shift_no) params.set('note', t('intake.shift.note', { no: s.shift_no }));
      // Loyverse's CSV reports for the same day, read together: each is filed on the shift.
      if ((d.proposal.with || []).length) params.set('with', d.proposal.with.join(','));
      const others = s.others || [];
      return html`<p class="muted">${s.reports ? t('intake.shift.csv_read', { date: dateShort(s.date), reports: s.reports.map((r) => t(CSV_REPORT[r])).join(', ') }) : t('intake.shift.read', { no: s.shift_no || '—' })}</p>
        <dl class="slip">${rows.map(([label, v]) => html`<dt>${t(label)}</dt><dd>${money(v)}</dd>`)}${others.map((o) => html`<dt>${o.name}</dt><dd>${money(o.amount)}</dd>`)}</dl>
        ${others.length ? html`<p class="notice notice-warn">${t('intake.shift.other_payments')}</p>` : ''}
        ${s.reports && !s.reports.includes('payments') ? html`<p class="help">${t('intake.shift.add_payments')}</p>` : ''}
        ${s.paid_out ? html`<p class="help">${t('intake.shift.paid_out_help')}</p>` : ''}
        ${s.due ? html`<p class="help">${t('intake.shift.due_help')}</p>` : ''}
        <div class="form-actions"><a class="btn btn-primary" href="#/daily?${params.toString()}">${t('intake.shift.open')}</a></div>`;
    }

    async function attach(recordId) {
      const reply = await write('intake.attach', { id: doc.id, record_id: recordId });
      if (reply.status === 'saved') {
        toast(t('intake.attached'));
        load();
      }
      return reply;
    }

    // Sends the entry; a duplicate question is answered with a reason, a
    // fix, or by filing the document on the earlier entry.
    async function confirm(payload) {
      let body = payload;
      for (;;) {
        const reply = await write('intake.confirm', body);
        if (reply.status !== 'needs_input') return reply;
        const answer = await duplicateDialog(reply.prompt, { attach: true });
        if (!answer) return { status: 'closed' };
        if (answer.attach) {
          await attach(answer.attach);
          return { status: 'closed' };
        }
        if (answer.fix) {
          if (!INTAKE_KINDS[doc.kind].kinds.includes(answer.fix.kind)) {
            toast(t('intake.fix_other_kind', { kind: kindLabel(answer.fix.kind) }), 'error');
            return { status: 'closed' };
          }
          const figures = { ...answer.fix };
          delete figures.pair_id;
          values = { ...values, ...figures, amount: String(figures.amount) };
          moneyForm(el.querySelector('.entry-slot'));
          return { status: 'closed' };
        }
        body = { ...payload, reason: answer.reason };
      }
    }

    function draw() {
      const ready = doc.status === 'ready';
      const target = doc.kind ? INTAKE_KINDS[doc.kind].target : '';
      render(el, html`
        <div class="doc-check">
          <section class="panel scan"><div class="panel-head"><h2 class="section-title">${doc.file ? doc.file.name : ''}</h2>${intakeChip(doc.status)}</div>
            <p class="muted">${t('intake.uploaded_by', { name: doc.uploaded_by })}${doc.ai_used ? html` · ${t('intake.ai_used')}` : ''}</p>
            <div class="scan-view">${scanView(doc, scanUrl)}</div>
            ${doc.text && doc.file && doc.file.mime.startsWith('image/') ? html`<details><summary>${t('intake.read_text')}</summary><pre class="scan-text">${doc.text}</pre></details>` : ''}
          </section>
          <div class="check-side">
            ${noKind(doc) ? kindStep(doc) : ''}
            ${ready ? html`<section class="panel">
              <div class="panel-head"><h2 class="section-title">${t(INTAKE_KINDS[doc.kind].label)}</h2>
                <button type="button" class="btn btn-small" data-act="change-kind">${t('intake.change_kind')}</button></div>
              ${unsureView(doc.proposal)}
              <div class="entry-slot"></div>
            </section>` : ''}
            ${ready || noKind(doc) ? html`<div class="form-actions"><button type="button" class="btn btn-danger-quiet" data-act="discard">${t('intake.discard')}</button></div>` : ''}
            ${!ready && !noKind(doc) ? resultView(doc) : ''}
          </div>
        </div>`);
      if (!ready) return;
      const slot = el.querySelector('.entry-slot');
      if (target === 'money') {
        const e = doc.proposal.entry;
        values = values || { ...e, amount: e.amount ? String(e.amount) : '', date: e.date || today(), note: '' };
        moneyForm(slot);
      } else if (target === 'delivery') {
        const d = doc.proposal.delivery;
        const names = new Map(books.publishers.map((p) => [p.id, p.name]));
        values = values || {
          ...d, date: d.date || today(),
          lines: d.lines.map((l) => {
            const book = l.book_id ? books.books.find((b) => b.id === l.book_id) : null;
            return {
              book: book ? bookLabel({ ...book, publisher: names.get(book.publisher_id) }) : l.title, printed_price: String(l.printed_price), qty: String(l.qty),
              unit_cost: l.unit_cost === null || l.unit_cost === undefined ? '' : String(l.unit_cost), read: l.read || '', isbn: l.isbn || '',
            };
          }),
        };
        deliveryForm(slot);
      } else if (['book_sale', 'requisition', 'cafe_order', 'member_card', 'free_drink', 'members'].includes(target)) {
        linesForm(slot, doc, books, load);
      } else if (target === 'loyverse_sales' || target === 'loyverse_items') {
        loyverseForm(slot, doc, books, load);
      } else if (target === 'shift') {
        render(slot, shiftView(doc));
      } else {
        read('intake.file_choices').then(({ data }) => fileForm(slot, doc, data, () => {
          toast(t('intake.confirmed'));
          load();
        })).catch((err) => render(slot, errorBox(errorText(err), true)));
      }
    }

    function readWithGemini() {
      askGemini(doc.id, (reply) => {
        if (!reply.data.ai_read) toast(t('paper.ai.failed'), 'error');
        load();
      });
    }

    // ai: "Read with Gemini" was pressed on another page; the question is
    // asked here, over the paper, once.
    let ask = Boolean(query.ai);

    async function load() {
      try {
        [doc, boot, books] = await Promise.all([
          read('intake.get', { id: query.id }).then((r) => r.data),
          read('money.boot').then((r) => r.data),
          read('books.boot').then((r) => r.data).catch(() => ({ books: [], publishers: [] })),
        ]);
        values = null;
        draw();
        if (ask && doc.status === 'to_sort' && doc.can_ai) readWithGemini();
        ask = false;
        if (doc.file && !scanUrl) {
          const { data } = await read('files.get', { id: doc.file.id });
          scanUrl = dataUrl(data.mime, data.data);
          const view = el.querySelector('.scan-view');
          if (view) render(view, scanView(doc, scanUrl));
        }
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    }

    const off = on(el, 'click', {
      kind: (e, btn) => tapWrite(btn, () => write('intake.kind', { id: doc.id, kind: btn.dataset.kind }), load),
      'change-kind': () => {
        doc = { ...doc, status: 'needs_kind' };
        draw();
      },
      gemini: () => readWithGemini(),
      'bring-back': (e, btn) => tapWrite(btn, () => write('intake.bring_back', { id: doc.id }), load),
      'open-entry': (e, btn) => openEntry(btn.dataset.id, load),
      discard: () => {
        const dialog = formDialog(t('intake.discard'), formView({ submit: t('intake.discard'), fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true }] }));
        bindForm(dialog.querySelector('form.form'), {
          schema: ACTIONS['intake.discard'].schema,
          busyLabel: t('common.saving'),
          mapValues: (v) => ({ ...v, id: doc.id }),
          onSubmit: (v) => write('intake.discard', v),
          onSaved: () => {
            dialog.close();
            load();
          },
        });
      },
    });
    render(el, html`<div aria-busy="true"></div>`);
    load();
    return () => {
      off();
      if (scanUrl) URL.revokeObjectURL(scanUrl);
    };
  },
};

