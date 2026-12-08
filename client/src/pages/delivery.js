// A delivery from a publisher, title by title: copies received, damaged
// copies (sent back, or kept at full or a lower cost), and each copy's cost
// (printed price less the publisher's commission unless the challan says
// otherwise). Against a requisition, its titles still expected are filled
// in, and copies short or extra are decided line by line. A title not in
// the catalogue yet is added from here. A payment made on delivery is a
// publisher payment; the delivery charge is an expense. Also: the list of
// deliveries.

import { html, on, render } from '../ui/html.js';
import { adds, icon } from '../ui/icons.js';
import { chip, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, fieldView, formView, savedBack, whileBusy } from '../ui/form.js';
import { mountList } from '../ui/list.js';
import { toast } from '../ui/toast.js';
import { formDraft } from '../offline/drafts.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { count, dateShort, money, num, today } from '../core/format.js';
import { isDirty, markDirty } from '../core/router.js';
import { pageAt } from '../core/pages.js';
import { openStoredFile } from '../ui/open-file.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';
import { bookLabel, bookList, findBook } from './books-common.js';
import { challanPrices } from '../../../shared/books/price.js';
import { headed } from '../ui/tip.js';

const emptyLine = () => ({ book: '', printed_price: '', qty: '', damaged: '', unit_cost: '', discount_pct: '', damaged_action: 'return', damaged_cost: '', req_line: '', expected: null, short_action: 'expected', extra_action: 'keep' });

function select(id, name, value, options, label) {
  return html`<div class="field" data-for="${name.split('.').pop()}"><label for="${id}">${label}</label>
    <select id="${id}" name="${name}">${options.map(([v, l]) => html`<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`)}</select></div>`;
}

function lineRow(line, i, hint) {
  const id = (f) => `f-lines.${i}.${f}`;
  const input = (f, label, extra = '') => html`<div class="field" data-for="${f}"><label for="${id(f)}">${label}</label>
    <input id="${id(f)}" name="lines.${i}.${f}" value="${line[f] ?? ''}" ${extra} aria-describedby="${id(f)}-err">
    <p class="field-error" id="${id(f)}-err"></p></div>`;
  return html`<div class="line-row" data-row="${i}">
    <div class="field line-title"><label for="${id('book')}">${t('books.title')}</label>
      <input id="${id('book')}" name="lines.${i}.book" list="book-titles" value="${line.book}" autocomplete="off" aria-describedby="${id('book')}-hint">
      <p class="help" id="${id('book')}-hint">${hint}</p></div>
    ${input('printed_price', t('books.printed_price'), 'inputmode="decimal"')}
    ${input('qty', t('books.copies'), 'inputmode="numeric"')}
    ${input('damaged', t('books.damaged'), 'inputmode="numeric"')}
    ${input('unit_cost', t('books.unit_cost'), 'inputmode="decimal"')}
    ${input('discount_pct', t('books.line_discount'), 'inputmode="decimal"')}
    <button type="button" class="icon-btn" data-act="remove-line" data-i="${i}" aria-label="${t('books.remove_line')}">${icon('close')}</button>
    <div class="line-choices">
      <input type="hidden" name="lines.${i}.req_line" value="${line.req_line}">
      ${select(id('damaged_action'), `lines.${i}.damaged_action`, line.damaged_action,
        [['return', t('books.damaged_return')], ['keep', t('books.damaged_keep')], ['keep_lower', t('books.damaged_keep_lower')]], t('books.damaged_action'))}
      ${input('damaged_cost', t('books.damaged_cost'), 'inputmode="decimal"')}
      ${line.req_line ? html`
        ${select(id('short_action'), `lines.${i}.short_action`, line.short_action, [['expected', t('books.short_expected')], ['not_coming', t('books.short_not_coming')]], t('books.short_action'))}
        ${select(id('extra_action'), `lines.${i}.extra_action`, line.extra_action, [['keep', t('books.extra_keep')], ['return', t('books.extra_return')]], t('books.extra_action'))}` : ''}
    </div>
  </div>`;
}

export const deliveryPage = {
  path: '/books/delivery',
  title: 'books.delivery_title',
  perm: 'books.receive',
  mount(el, { query }) {
    let boot = null;
    let money_ = null;
    let reqs = [];
    // Bought with cash (from the money screen): paid in full on the spot.
    let values = { date: today(), lines: [emptyLine()], paid_in_full: query.cash === '1' };
    const opId = crypto.randomUUID();
    const draft = formDraft(el, '/books/delivery', query);

    const publisher = () => boot.publishers.find((p) => p.id === values.publisher_id);
    // Each line's cost by the publisher price rule, as the server works it out.
    const pricesOf = (v) => challanPrices(v.lines.map((l) => ({ ...l, unit_cost: l.unit_cost === '' ? null : l.unit_cost, discount_pct: l.discount_pct === '' ? null : l.discount_pct })),
      { discount_pct: v.discount_pct || null, less: v.less || null }, (publisher() || {}).commission || 0);

    function collect(form) {
      const v = { ...values, lines: [] };
      for (const input of form.elements) {
        // "lines" alone is only where the form's "add a title" message shows.
        if (!input.name || input.name === 'lines') continue;
        const m = /^lines\.(\d+)\.(\w+)$/.exec(input.name);
        if (m) {
          // Start from the line as it was, so what isn't a field (expected copies) stays.
          v.lines[Number(m[1])] = v.lines[Number(m[1])] || { ...values.lines[Number(m[1])] };
          v.lines[Number(m[1])][m[2]] = input.value;
        } else {
          // A tick box is whether it is ticked (its value is always "on").
          v[input.name] = input.type === 'checkbox' ? input.checked : input.value;
        }
      }
      v.lines = v.lines.filter(Boolean);
      return v;
    }

    function hintFor(line) {
      if (line.req_line) return t('books.line_expected', { expected: line.expected });
      if (!line.book) return '';
      const book = findBook(line.book, boot.books, boot.publishers);
      return book ? t('books.line_existing', { on_hand: book.on_hand }) : t('books.line_new');
    }

    // A choice shows only when it applies: damaged copies, a lower cost,
    // fewer or more copies than the requisition still expects.
    function showChoices(form, l, i) {
      const row = form.querySelector(`.line-row[data-row="${i}"]`);
      if (!row) return;
      const show = (name, on) => {
        const box = row.querySelector(`[data-for="${name}"]`);
        if (box) box.hidden = !on;
      };
      const damaged = num(l.damaged);
      show('damaged_action', damaged > 0);
      show('damaged_cost', damaged > 0 && l.damaged_action === 'keep_lower');
      const arrived = num(l.qty) - (l.damaged_action === 'return' ? damaged : 0);
      show('short_action', l.req_line && arrived < l.expected);
      show('extra_action', l.req_line && arrived > l.expected);
    }

    function totals(form) {
      let copies = 0;
      let cost = 0;
      const prices = pricesOf(values);
      const usual = (publisher() || {}).commission || 0;
      values.lines.forEach((l, i) => {
        const unit = prices[i].unit_cost;
        const damaged = num(l.damaged);
        // Copies beyond the requisition that go back aren't received.
        const arrived = l.expected !== null && l.extra_action === 'return' ? Math.min(num(l.qty), l.expected) : num(l.qty);
        const good = Math.max(0, arrived - damaged);
        const kept = l.damaged_action === 'return' ? 0 : damaged;
        copies += good + kept;
        cost += good * unit + kept * (l.damaged_action === 'keep_lower' ? num(l.damaged_cost) : unit);
        showChoices(form, l, i);
        const costInput = form.elements[`lines.${i}.unit_cost`];
        if (costInput) costInput.placeholder = l.printed_price ? String(unit) : '';
        const hint = form.querySelector(`#${CSS.escape(`f-lines.${i}.book-hint`)}`);
        // "x% off", and whether it is more than 2 points off the usual.
        const off = l.printed_price ? t(prices[i].differs ? 'books.off_differs' : 'books.off', { off: prices[i].off, usual }) : '';
        if (hint) hint.textContent = [hintFor(l), off].filter(Boolean).join(' · ');
      });
      render(form.querySelector('.delivery-total'), html`${t('books.delivery_total', { copies, cost: money(cost) })}`);
    }

    // The challan's or bill's papers (attach.js), kept in their box across redraws.
    const papers = document.createElement('div');
    let attach = null;
    pageAt('/attach').then((page) => { attach = page.box(papers); }).catch(() => {});

    function draw() {
      const old = el.querySelector('form');
      const wasDirty = Boolean(old && isDirty(old));
      if (old) markDirty(old, false);
      const f = (spec) => fieldView(spec, values[spec.name]);
      render(el, html`
        ${bookList(boot.books, boot.publishers)}
        <form class="form" novalidate>
          <section class="panel">
            <div class="pair">
              ${f({ name: 'publisher_id', label: t('books.publisher'), type: 'select', required: true, placeholder: t('money.choose'), options: boot.publishers.map((p) => ({ value: p.id, label: p.name })) })}
              ${f({
                name: 'requisition_id', label: t('books.against_req'), type: 'select', placeholder: t('books.no_req'),
                options: reqs.filter((r) => r.publisher_id === values.publisher_id).map((r) => ({ value: r.id, label: `${r.number} · ${dateShort(r.date)}` })),
              })}
            </div>
            <div class="pair">
              ${f({ name: 'date', label: t('money.field.date'), type: 'date', required: true })}
              ${f({ name: 'challan', label: t('books.challan') })}
            </div>
          </section>
          <section class="panel">
            ${headed(t('books.lines'), t('books.lines_help'))}
            <div class="lines">${values.lines.map((l, i) => lineRow(l, i, hintFor(l)))}</div>
            <p class="field-error" id="f-lines-err"></p>
            <div class="form-actions"><button type="button" class="btn btn-small" data-act="add-line">${t('books.add_line')}</button>
              ${'BarcodeDetector' in window ? html`<button type="button" class="btn btn-small" data-act="scan">${t('scan.button')}</button>` : ''}</div>
            <div class="pair">
              ${f({ name: 'discount_pct', label: t('books.challan_discount'), inputmode: 'decimal', help: t('books.challan_discount_help') })}
              ${f({ name: 'less', label: t('books.challan_less'), inputmode: 'decimal' })}
            </div>
            <p class="delivery-total"></p>
            ${f({ name: 'accept_prices', label: t('books.accept_prices'), type: 'checkbox', help: t('books.accept_prices_help') })}
          </section>
          ${money_ ? html`<section class="panel">
            <h2 class="section-title">${t('books.charge_title')}</h2>
            <div class="pair">
              ${f({ name: 'charge', label: t('books.charge'), inputmode: 'decimal' })}
              ${f({ name: 'charge_account_id', label: t('money.field.from_account'), type: 'select', placeholder: t('money.choose'), options: money_.accounts.map((a) => ({ value: a.id, label: a.name })) })}
              ${f({ name: 'charge_category_id', label: t('money.field.category'), type: 'select', placeholder: t('money.choose'), options: money_.categories.map((c) => ({ value: c.id, label: c.name })) })}
            </div>
          </section>` : ''}
          <section class="panel">
            <h2 class="section-title">${t('books.paid_on_delivery')}</h2>
            ${f({ name: 'paid_in_full', label: t('books.paid_in_full'), type: 'checkbox', help: t('books.paid_in_full_help') })}
            <div class="pair">
              ${values.paid_in_full ? '' : f({ name: 'paid', label: t('books.paid'), inputmode: 'decimal' })}
              ${money_ ? f({ name: 'paid_account_id', label: t('money.field.from_account'), type: 'select', placeholder: t('money.choose'), options: money_.accounts.map((a) => ({ value: a.id, label: a.name })) }) : ''}
            </div>
            ${money_ ? '' : html`<p class="help">${t('books.paid_by_other_help')}</p>`}
          </section>
          <section class="panel">
            ${f({ name: 'note', label: t('money.field.note'), type: 'textarea' })}
            <!-- Where "add at least one title" is shown. -->
            <input type="hidden" name="lines">
            <div class="form-error" role="alert"></div>
            <div class="form-actions"><button type="submit" class="btn btn-primary">${t('common.save')}</button></div>
          </section>
        </form>`);
      const form = el.querySelector('form');
      form.querySelector('.form-error').before(papers);
      if (wasDirty) markDirty(form, true);
      totals(form);
      form.addEventListener('input', () => {
        values = collect(form);
        totals(form);
      });
      form.addEventListener('change', (e) => {
        values = collect(form);
        if (e.target.name === 'publisher_id') {
          values.requisition_id = '';
          draw();
          return;
        }
        if (e.target.name === 'requisition_id') {
          useRequisition(values.requisition_id);
          return;
        }
        if (e.target.name === 'paid_in_full') {
          draw();
          return;
        }
        // A title picked from the catalogue brings its printed price.
        const m = /^lines\.(\d+)\.book$/.exec(e.target.name);
        if (m) {
          const book = findBook(e.target.value, boot.books, boot.publishers);
          const line = values.lines[Number(m[1])];
          if (book && !line.printed_price) {
            line.printed_price = String(book.printed_price);
            form.elements[`lines.${m[1]}.printed_price`].value = line.printed_price;
          }
        }
        totals(form);
      });
      on(form, 'click', {
        'add-line': () => {
          values = collect(form);
          values.lines.push(emptyLine());
          draw();
          markDirty(el.querySelector('form'), true);
          const inputs = el.querySelectorAll('.line-title input');
          inputs[inputs.length - 1].focus();
        },
        'remove-line': (e, btn) => {
          values = collect(form);
          values.lines.splice(Number(btn.dataset.i), 1);
          if (!values.lines.length) values.lines.push(emptyLine());
          draw();
          markDirty(el.querySelector('form'), true);
        },
        // A scanned title: one more copy on its line, else a line of its own
        // at its printed price (and its publisher, when none is chosen yet).
        scan: () => {
          values = collect(form);
          pageAt('/scan').then((page) => page.pickBook(boot, (book, fresh) => {
            boot = fresh;
            const label = bookLabel({ ...book, publisher: (boot.publishers.find((p) => p.id === book.publisher_id) || {}).name });
            const line = values.lines.find((l) => l.book === label) || values.lines.find((l) => !l.book) || values.lines[values.lines.push(emptyLine()) - 1];
            Object.assign(line, line.book ? { qty: String(num(line.qty) + 1) } : { book: label, qty: '1', printed_price: String(book.printed_price) });
            values.publisher_id = values.publisher_id || book.publisher_id;
            draw();
            markDirty(el.querySelector('form'), true);
          })).catch((err) => toast(errorText(err), 'error'));
        },
      });
      bindForm(form, {
        schema: { publisher_id: ACTIONS['books.delivery.save'].schema.publisher_id, date: ACTIONS['books.delivery.save'].schema.date },
        busyLabel: t('common.saving'),
        mapValues: () => {
          const v = collect(form);
          const lines = v.lines.filter((l) => l.book || l.qty).map((l) => {
            const book = findBook(l.book, boot.books, boot.publishers);
            const line = { printed_price: l.printed_price, qty: l.qty, damaged: l.damaged || 0 };
            if (l.unit_cost !== '') line.unit_cost = l.unit_cost;
            else if (l.discount_pct !== '' && l.discount_pct !== undefined) line.discount_pct = l.discount_pct;
            if (num(l.damaged)) {
              line.damaged_action = l.damaged_action;
              if (l.damaged_action === 'keep_lower') line.damaged_cost = l.damaged_cost;
            }
            if (l.req_line) Object.assign(line, { req_line: l.req_line, short_action: l.short_action, extra_action: l.extra_action });
            if (book) line.book_id = book.id;
            else line.title = l.book;
            return line;
          });
          const out = { publisher_id: v.publisher_id, date: v.date, lines };
          for (const k of ['challan', 'note', 'paid_account_id', 'requisition_id', 'charge_account_id', 'charge_category_id']) if (v[k]) out[k] = v[k];
          if (v.discount_pct) out.discount_pct = v.discount_pct;
          else if (v.less) out.less = v.less;
          if (v.accept_prices) out.accept_prices = true;
          if (v.paid_in_full) out.paid_in_full = true;
          else if (v.paid) out.paid = v.paid;
          if (v.charge) out.charge = v.charge;
          return out;
        },
        onSubmit: (payload) => write('books.delivery.save', payload, { opId }),
        onSaved: async (reply) => {
          await draft.clear();
          if (attach && reply.status === 'saved') await attach.link(reply.record_id);
          // A delivery task is done with this delivery.
          if (query.task && reply.status === 'saved') await write('tasks.record', { id: query.task, record_id: reply.record_id });
          savedBack(reply.data.status === 'waiting' ? t('books.delivery_waiting') : t('books.delivery_saved', { cost: money(reply.data.total_cost) }), query.task ? '/tasks' : '/books/deliveries');
        },
      });
    }

    // Fills the lines with the requisition's titles still expected.
    async function useRequisition(id) {
      if (!id) {
        values.lines = [emptyLine()];
        draw();
        return;
      }
      const { data: r } = await read('books.req.get', { id });
      const names = new Map(boot.publishers.map((p) => [p.id, p.name]));
      values.publisher_id = r.publisher_id;
      values.requisition_id = r.id;
      values.lines = r.lines.filter((l) => l.remaining > 0).map((l) => {
        const book = boot.books.find((b) => b.id === l.book_id);
        return {
          ...emptyLine(),
          book: book ? bookLabel({ ...book, publisher: names.get(book.publisher_id) }) : l.title,
          printed_price: book ? String(book.printed_price) : '', qty: String(l.remaining), req_line: l.key, expected: l.remaining,
        };
      });
      draw();
    }

    render(el, html`<div aria-busy="true"></div>`);
    (async () => {
      try {
        [boot, money_, reqs] = await Promise.all([
          read('books.boot').then((r) => r.data),
          // Without money rights: a payment is passed to those who record money.
          can('acc.entry') ? read('money.boot').then((r) => r.data) : null,
          read('books.reqs', { limit: 100 }).then((r) => r.data.items.filter((x) => x.status === 'sent' || x.status === 'part')),
        ]);
        // What was typed here before and never saved; else the requisition's titles.
        const kept = await draft.load();
        if (kept) values = kept;
        if (query.requisition && !kept) await useRequisition(query.requisition);
        else draw();
        draft.watch(() => collect(el.querySelector('form')));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    })();
    return draft.stop;
  },
};

const STATUS = { waiting: ['books.delivery_status.waiting', 'warn'], approved: ['books.delivery_status.approved', 'ok'], rejected: ['books.delivery_status.rejected', 'danger'] };
const statusChip = (s) => chip(t(STATUS[s][0]), STATUS[s][1]);

// Turned down with a reason: nothing goes into stock.
function rejectDelivery(id, onDone) {
  const dialog = formDialog(t('books.delivery_reject'), formView({
    submit: t('books.delivery_reject'),
    fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true }],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['books.delivery.reject'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ id, reason: v.reason }),
    onSubmit: (v) => write('books.delivery.reject', v),
    onSaved: () => {
      dialog.close();
      toast(t('books.delivery_rejected'));
      onDone();
    },
  });
}

function openDelivery(id, onChanged) {
  const dialog = formDialog(t('books.delivery_title'), html`<div class="delivery-body" aria-busy="true"></div>`);
  const body = dialog.querySelector('.delivery-body');
  read('books.delivery.get', { id }).then(({ data: d }) => {
    render(body, html`
      <p>${statusChip(d.status)} <span class="muted">${t('books.entered_by', { name: d.entered_by_name })}${d.decided_by_name ? ` · ${t(d.status === 'rejected' ? 'books.rejected_by' : 'books.approved_by', { name: d.decided_by_name })}` : ''}</span></p>
      ${d.reject_reason ? html`<p class="notice notice-warn">${d.reject_reason}</p>` : ''}
      ${d.can_pay ? html`<div class="notice notice-warn pay-todo"><span>${t('books.pay_todo', { amount: money(d.pay_todo), name: d.entered_by_name })}</span>
        <select data-role="pay-account" aria-label="${t('money.field.from_account')}"><option value="">${t('money.choose')}</option></select>
        <button type="button" class="btn btn-small" data-act="pay">${t('books.record_payment')}</button></div>` : ''}
      <dl class="details">
        <dt>${t('books.publisher')}</dt><dd>${d.publisher}</dd>
        <dt>${t('money.field.date')}</dt><dd>${dateShort(d.date)}</dd>
        ${d.challan ? html`<dt>${t('books.challan')}</dt><dd>${d.challan}</dd>` : ''}
        <dt>${t('books.total_cost')}</dt><dd>${money(d.total_cost)}</dd>
        ${d.paid ? html`<dt>${t('books.paid')}</dt><dd>${money(d.paid)} <code>${d.payment_id}</code></dd>` : ''}
        ${d.note ? html`<dt>${t('money.field.note')}</dt><dd>${d.note}</dd>` : ''}
      </dl>
      ${d.file_id ? html`<p><button type="button" class="btn btn-small" data-act="file">${t('books.open_document')}</button></p>` : ''}
      ${(d.checks || []).length ? html`<div class="notice notice-warn"><div><strong>${t('books.checks_title')}</strong><ul class="reasons">${d.checks.map((c) => html`<li>${t('books.check_line', { line: c.line, title: c.title })}:
        ${c.read ? t('books.check_read', { read: c.read }) : ''} ${c.isbn ? t('books.check_isbn', { isbn: c.isbn, ours: c.book_isbn }) : ''} ${c.off !== undefined ? t('books.check_off', { pct: c.off }) : ''}</li>`)}</ul></div></div>` : ''}
      <div class="list-body"><table class="table">
        <thead><tr><th scope="col">${t('books.title')}</th><th scope="col">${t('books.copies')}</th><th scope="col">${t('books.damaged')}</th><th scope="col">${t('books.unit_cost')}</th></tr></thead>
        <tbody>${d.lines.map((l) => html`<tr>
          <td data-label="${t('books.title')}"><span>${l.title}</span></td>
          <td data-label="${t('books.copies')}" class="num"><span>${count(l.qty)}</span></td>
          <td data-label="${t('books.damaged')}" class="num"><span>${count(l.damaged)}</span></td>
          <td data-label="${t('books.unit_cost')}" class="num nowrap"><span>${money(l.unit_cost)}</span></td></tr>`)}</tbody>
      </table></div>`);
    body.querySelector('[data-act="file"]')?.addEventListener('click', () => openStoredFile(d.file_id));
    if (d.can_pay) {
      const select = body.querySelector('[data-role="pay-account"]');
      read('money.boot').then(({ data }) => {
        for (const a of data.accounts) select.add(new Option(a.name, a.id));
      }).catch((err) => toast(errorText(err), 'error'));
      body.querySelector('[data-act="pay"]').addEventListener('click', (e) => whileBusy(e.currentTarget, t('common.saving'), async () => {
        try {
          const reply = await write('books.delivery.pay', { id: d.id, account_id: select.value });
          if (reply.status !== 'saved') return toast(t('books.choose_account'), 'error');
          dialog.close();
          toast(t('books.payment_recorded'));
          return onChanged();
        } catch (err) {
          return toast(errorText(err), 'error');
        }
      }));
    }
    if (d.can_decide) {
      render(body.appendChild(document.createElement('div')), html`<div class="form-actions">
        <button type="button" class="btn" data-act="reject">${t('books.delivery_reject')}</button>
        <button type="button" class="btn btn-primary" data-act="approve">${t('books.delivery_approve')}</button></div>`);
      on(body, 'click', {
        approve: (e, btn) => whileBusy(btn, t('common.saving'), async () => {
          try {
            const reply = await write('books.delivery.approve', { id: d.id });
            if (reply.status !== 'saved') return toast(t(errorMessageId(reply.error.code), reply.error.params), 'error');
            dialog.close();
            toast(t('books.delivery_saved', { cost: money(reply.data.total_cost) }));
            return onChanged();
          } catch (err) {
            return toast(errorText(err), 'error');
          }
        }),
        reject: () => {
          dialog.close();
          rejectDelivery(d.id, onChanged);
        },
      });
    }
  }).catch((err) => render(body, errorBox(errorText(err), true))).finally(() => body.removeAttribute('aria-busy'));
}

export const deliveriesPage = {
  path: '/books/deliveries',
  title: 'nav.deliveries',
  perm: 'books.view',
  mount(el) {
    const list = mountList(el, {
      key: 'deliveries',
      action: 'books.deliveries',
      area: 'books',
      searchLabel: t('books.search_deliveries'),
      empty: t('books.no_deliveries'),
      emptySearch: t('list.no_match'),
      tools: can('books.receive') ? html`<a class="btn btn-primary" href="#/books/delivery">${adds(t('books.new_delivery'))}</a>` : '',
      columns: [
        { label: t('money.field.date'), cell: (d) => dateShort(d.date), kind: 'nowrap' },
        { label: t('books.publisher'), cell: (d) => d.publisher },
        { label: t('books.challan'), cell: (d) => d.challan, kind: 'code' },
        { label: t('books.copies'), cell: (d) => t('books.titles_copies', { titles: d.titles, copies: d.copies }), kind: 'nowrap' },
        { label: t('books.total_cost'), cell: (d) => (d.status === 'approved' ? money(d.total_cost) : statusChip(d.status)), kind: 'nowrap num' },
      ],
      onRow: (d) => openDelivery(d.id, () => list.reload()),
    });
    return () => list.destroy();
  },
};
