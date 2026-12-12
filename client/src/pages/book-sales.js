// Typed book sales for a day: title, copies, amount (filled from the
// selling price). Can be saved on the phone offline. Below, what was typed
// for that day.

import { asText, doneEditing, savedItem } from '../core/saved-edit.js';
import { html, on, render } from '../ui/html.js';
import { icon } from '../ui/icons.js';
import { tips } from '../ui/tip.js';
import { chip, emptyState, errorBox } from '../ui/feedback.js';
import { bindForm, errorText, fieldView, formView, savedBack, tapWrite } from '../ui/form.js';
import { formDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { formDraft } from '../offline/drafts.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort, money, num, today } from '../core/format.js';
import { isDirty, markDirty } from '../core/router.js';
import { pageAt } from '../core/pages.js';
import { latinDigits } from '../../../shared/lib/digits.js';
import { bookLabel, bookList, findBook, forecastText as lineForecast } from './books-common.js';

const forecastText = (book) => (book ? lineForecast(book.forecast) : '');

// A sale entered for a day already paid for, or already ordered.
const LATE = { settled: 'books.late.settled', ordered: 'books.late.ordered', after_upload: 'books.late.after_upload' };

// The book when it has copies at more than one printed price, else null.
const several = (book) => (book && book.prices.some((p) => p.price !== book.printed_price) ? book : null);
// A discount typed as "10%" is that share of the line's price; anything else
// is the amount as typed (the server says so at the field when it isn't one).
function discountOf(typed, price) {
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(latinDigits(String(typed)).trim());
  return pct && Number(pct[1]) <= 100 ? String(Math.round((price * Number(pct[1])) / 100)) : typed;
}
// What the copies on a line sell for before its discount.
const linePrice = (line, book) => (line.printed_price ? (book.price * Number(line.printed_price)) / book.printed_price : book.price) * (num(line.qty) || 1);
// The line's amount: the selling price for its copies, less the customer's discount.
const lineAmount = (line, book) => {
  const price = linePrice(line, book);
  return String(Math.max(0, Math.round(price - num(discountOf(line.discount, price)))));
};
const emptyLine = () => ({ book: '', qty: '1', discount: '', amount: '', alias: '', printed_price: '' });

// A title's forecast and stock, under its line.

// book: the line's title (its printed price is picked when it has copies
// at more than one; left empty, an older price first).
function lineRow(l, i, book) {
  const id = (f) => `f-lines.${i}.${f}`;
  const prices = several(book) ? [...new Set([...book.prices.map((p) => p.price), book.printed_price])] : [];
  // How a discount is typed is behind an (i), so the three labels stay on one line.
  const [about, help] = tips(t('books.discount_help'), id('discount-help'));
  return html`<div class="sale-row">
    <div class="field line-title"><label for="${id('book')}">${t('books.title')}</label>
      <input id="${id('book')}" name="lines.${i}.book" list="book-titles" value="${l.book}" autocomplete="off"></div>
    <div class="field"><label for="${id('qty')}">${t('books.copies')}</label>
      <input id="${id('qty')}" name="lines.${i}.qty" inputmode="numeric" value="${l.qty}" aria-describedby="${id('qty')}-err"><p class="field-error" id="${id('qty')}-err"></p></div>
    <div class="field"><div><label for="${id('discount')}">${t('books.discount')}</label>${about}</div>
      <input id="${id('discount')}" name="lines.${i}.discount" value="${l.discount}" aria-describedby="${id('discount-help')} ${id('discount')}-err">${help}<p class="field-error" id="${id('discount')}-err"></p></div>
    <div class="field"><label for="${id('amount')}">${t('books.amount')}</label>
      <input id="${id('amount')}" name="lines.${i}.amount" inputmode="decimal" value="${l.amount}" aria-describedby="${id('amount')}-err"><p class="field-error" id="${id('amount')}-err"></p></div>
    ${prices.length > 1 ? html`<div class="field"><label for="${id('printed_price')}">${t('books.printed_price')}</label>
      <select id="${id('printed_price')}" name="lines.${i}.printed_price"><option value="">${t('books.price_auto')}</option>
      ${prices.map((p) => html`<option value="${p}" ${String(p) === String(l.printed_price) ? 'selected' : ''}>${money(p)}</option>`)}</select></div>` : ''}
    <p class="help line-forecast" id="${id('forecast')}">${forecastText(l.book && book)}</p>
    <input type="hidden" name="lines.${i}.alias" value="${l.alias}">
    <button type="button" class="icon-btn" data-act="remove-line" data-i="${i}" aria-label="${t('books.remove_line')}">${icon('close')}</button>
  </div>`;
}

export const bookSalesPage = {
  path: '/books/sales',
  title: 'books.sales_title',
  perm: 'books.sell',
  mount(el, { query }) {
    const date = query.date || today();
    let boot = null;
    let lines = [emptyLine()];
    let opId = crypto.randomUUID();
    let editing = null;
    const draft = formDraft(el, '/books/sales', { date, edit: query.edit });

    function collect(form) {
      const out = [];
      for (const input of form.elements) {
        const m = /^lines\.(\d+)\.(\w+)$/.exec(input.name || '');
        if (m) {
          out[Number(m[1])] = out[Number(m[1])] || {};
          out[Number(m[1])][m[2]] = input.value;
        }
      }
      return out.filter(Boolean);
    }

    async function drawDay() {
      const slot = el.querySelector('.day-sales');
      try {
        const { data } = await read('books.sales.day', { date });
        // A day already uploaded from Loyverse: typing more needs a reason.
        const reasonSlot = el.querySelector('.upload-reason');
        if (data.uploaded && reasonSlot && !reasonSlot.firstChild) {
          render(reasonSlot, html`<p class="notice notice-warn">${t('books.uploaded_day')}</p>
            ${fieldView({ name: 'reason', label: t('books.reason'), type: 'textarea', required: true })}`);
        }
        render(slot, html`${data.items.length ? html`
          <ul class="moves">${data.items.map((m) => html`<li><span>${m.title} ${m.late ? chip(t(LATE[m.late]), 'warn') : ''} ${m.waiting ? chip(t('books.waiting'), 'warn') : ''}</span><span>${t('books.move_copies', { qty: m.qty, count: Math.abs(m.qty) })} · ${money(m.amount)}</span></li>`)}</ul>
          <p><strong>${t('books.day_total', { total: money(data.total) })}</strong></p>` : emptyState(t('books.no_sales_day'))}`);
      } catch (err) {
        render(slot, errorBox(errorText(err), true));
      }
    }

    // A typed name not in the catalogue: the person picks the title it is,
    // and the name is learnt as another name for it when the sales save.
    function matchUnknown(name) {
      const names = new Map(boot.publishers.map((p) => [p.id, p.name]));
      const dialog = formDialog(t('books.which_title', { name }), formView({
        submit: t('books.use_title'),
        fields: [{ name: 'book', label: t('books.title'), required: true, help: t('books.which_title_help') }],
      }));
      // Suggestions as on the page (the page's list is outside the dialog).
      const form = dialog.querySelector('form.form');
      render(form.appendChild(document.createElement('div')), bookList(boot.books, boot.publishers));
      form.querySelector('datalist').id = 'match-titles';
      Object.assign(form.elements.book, { autocomplete: 'off' }).setAttribute('list', 'match-titles');
      bindForm(form, {
        schema: {},
        busyLabel: t('common.saving'),
        onSubmit: async (v) => {
          const book = findBook(v.book, boot.books, boot.publishers);
          if (!book) return { status: 'rejected', error: { code: 'VALIDATION', params: {}, fields: { book: { code: 'books.unknown_title', params: { title: v.book } } } } };
          const line = lines.find((l) => l.book === name);
          Object.assign(line, { book: bookLabel({ ...book, publisher: names.get(book.publisher_id) }), alias: name });
          return { status: 'saved', data: {} };
        },
        onSaved: () => {
          dialog.close();
          draw();
          markDirty(el.querySelector('form'), true);
        },
      });
    }

    // Titles sold with no stock recorded: offered as opening stock.
    function noStock(list) {
      if (!list || !list.length) return;
      render(el.querySelector('.no-stock'), html`<div class="notice notice-warn"><span>${t('books.no_stock')}</span>
        <ul>${list.map((x) => html`<li>${t('books.no_stock_line', { title: x.title, count: x.short })}
          ${can('books.adjust') ? html` <button type="button" class="btn btn-small" data-act="add-opening" data-id="${x.book_id}" data-qty="${x.short}">${t('books.add_opening')}</button>` : ''}</li>`)}</ul></div>`);
    }

    function draw() {
      // Drawn again mid-entry (a line removed, a price choice), the form is
      // still one with unsaved changes.
      const old = el.querySelector('form');
      const wasDirty = Boolean(old && isDirty(old));
      if (old) markDirty(old, false);
      render(el, html`
        <div class="no-stock"></div>
        ${bookList(boot.books, boot.publishers)}
        <form class="form panel" novalidate>
          <div class="panel-head"><h2 class="section-title">${t('books.sales_title')}</h2>
            <label class="field-inline"><span class="sr-only">${t('money.field.date')}</span><input type="date" value="${date}" max="${today()}" data-role="date"></label></div>
          <div class="lines">${lines.map((l, i) => lineRow(l, i, findBook(l.book, boot.books, boot.publishers)))}</div>
          <!-- Where "add at least one title" is shown. -->
          <input type="hidden" name="lines"><p class="field-error" id="f-lines-err"></p>
          <div class="form-actions"><button type="button" class="btn btn-small" data-act="add-line">${t('books.add_line')}</button>
            ${'BarcodeDetector' in window ? html`<button type="button" class="btn btn-small" data-act="scan">${t('scan.button')}</button>` : ''}</div>
          <p class="sales-total"></p>
          <div class="upload-reason"></div>
          <div class="form-error" role="alert"></div>
          <div class="form-actions"><button type="submit" class="btn btn-primary">${t('common.save')}</button></div>
        </form>
        <section class="panel"><div class="panel-head"><h2 class="section-title">${t('books.typed_on', { date: dateShort(date) })}</h2>
          <a href="#/books/moves?kind=sale">${t('books.all_sales')}</a></div><div class="day-sales" aria-busy="true"></div></section>`);
      const day = el.querySelector('[data-role="date"]');
      // The day is not part of the entry: choosing another leaves nothing unsaved.
      day.addEventListener('input', (e) => e.stopPropagation());
      day.addEventListener('change', (e) => {
        if (!e.target.value) return;
        location.hash = `#/books/sales?date=${e.target.value}`;
        // Asked about unsaved changes, the person may stay: the field then
        // still names the day this page saves for.
        e.target.value = date;
      });
      const form = el.querySelector('form');
      if (wasDirty) markDirty(form, true);
      // Enter in a title picks a suggestion; it must not save the whole form.
      let titleEnterAt = 0;
      form.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && /^lines\.\d+\.book$/.test(e.target.name || '')) titleEnterAt = Date.now();
      });
      form.addEventListener('submit', (e) => {
        if (Date.now() - titleEnterAt > 300) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      });
      const total = () => render(form.querySelector('.sales-total'), t('books.sales_total', { total: money(lines.reduce((s, l) => s + num(l.amount), 0)) }));
      total();
      form.addEventListener('input', () => {
        lines = collect(form);
        total();
      });
      // A title or a change of copies fills the amount from the selling price.
      form.addEventListener('change', (e) => {
        lines = collect(form);
        const m = /^lines\.(\d+)\.(book|qty|discount|printed_price)$/.exec(e.target.name || '');
        if (m) {
          const line = lines[Number(m[1])];
          const book = findBook(line.book, boot.books, boot.publishers);
          if (book) {
            // At the chosen printed price.
            line.amount = lineAmount(line, book);
            form.elements[`lines.${m[1]}.amount`].value = line.amount;
            form.querySelector(`#${CSS.escape(`f-lines.${m[1]}.forecast`)}`).textContent = forecastText(book);
            // A title with copies at several prices: its price choice appears.
            if (m[2] === 'book' && several(book) && !form.elements[`lines.${m[1]}.printed_price`]) {
              draw();
              return;
            }
          }
        }
        total();
      });
      on(el.querySelector('.no-stock'), 'click', {
        'add-opening': (e, btn) => tapWrite(btn, () => write('books.sales.opening', { book_id: btn.dataset.id, qty: Number(btn.dataset.qty), date }),
          () => btn.closest('li').replaceChildren(document.createTextNode(t('books.opening_added')))),
      });
      on(form, 'click', {
        'add-line': () => {
          lines = collect(form);
          lines.push(emptyLine());
          draw();
          markDirty(el.querySelector('form'), true);
        },
        'remove-line': (e, btn) => {
          lines = collect(form);
          lines.splice(Number(btn.dataset.i), 1);
          if (!lines.length) lines.push(emptyLine());
          draw();
        },
        // A scanned title: one more copy on its line, else on the first empty line.
        scan: () => {
          lines = collect(form);
          pageAt('/scan').then((page) => page.pickBook(boot, (book, fresh) => {
            boot = fresh;
            const label = bookLabel({ ...book, publisher: (boot.publishers.find((p) => p.id === book.publisher_id) || {}).name });
            const line = lines.find((l) => l.book === label) || lines.find((l) => !l.book) || lines[lines.push(emptyLine()) - 1];
            Object.assign(line, line.book ? { qty: String(num(line.qty) + 1) } : { book: label, qty: '1' });
            line.amount = lineAmount(line, book);
            draw();
            markDirty(el.querySelector('form'), true);
          })).catch((err) => toast(errorText(err), 'error'));
        },
      });
      bindForm(form, {
        schema: {},
        busyLabel: t('common.saving'),
        mapValues: () => {
          const typed = collect(form).filter((l) => l.book);
          // A title that isn't in the catalogue can't be sold; it is named in the message.
          const unknown = typed.find((l) => !findBook(l.book, boot.books, boot.publishers));
          return {
            date,
            reason: form.elements.reason ? form.elements.reason.value || null : null,
            unknown: unknown ? unknown.book : '',
            lines: typed.filter((l) => l !== unknown).map((l) => {
              const book = findBook(l.book, boot.books, boot.publishers);
              return {
                book_id: book.id, qty: l.qty, amount: l.amount, discount: discountOf(l.discount, linePrice(l, book)) || null, alias: l.alias || null,
                printed_price: l.printed_price ? Number(l.printed_price) : null,
              };
            }),
          };
        },
        onSubmit: async ({ unknown, ...payload }) => {
          if (unknown) {
            lines = collect(form);
            matchUnknown(unknown);
            return { status: 'cancelled' };
          }
          return write('books.sales.save', payload, { opId, label: t('books.sales_label', { date: dateShort(date) }) });
        },
        onSaved: async (reply) => {
          await draft.clear();
          await doneEditing(editing, reply);
          if (editing) {
            toast(t(reply.status === 'queued' ? 'saved.changed' : 'saved.sent_one'), 'info', { next: true });
            location.hash = '#/saved';
            return;
          }
          const text = reply.status === 'queued' ? t('money.saved_on_phone') : reply.data && reply.data.status === 'waiting' ? t('books.sales_waiting') : reply.data && reply.data.late ? t('books.sales_late', { count: reply.data.late }) : t('books.sales_saved');
          // Copies sold that the records don't have stay to be looked at here.
          const stays = reply.data && reply.data.no_stock && reply.data.no_stock.length;
          if (stays) toast(text, reply.data.late ? 'error' : undefined);
          else if (savedBack(text, '', reply.data && reply.data.late ? 'error' : undefined)) return;
          lines = [emptyLine()];
          opId = crypto.randomUUID();
          draw();
          noStock(reply.data && reply.data.no_stock);
        },
      });
      drawDay();
    }

    render(el, html`<div aria-busy="true"></div>`);
    (async () => {
      try {
        boot = (await read('books.boot')).data;
        // Sales saved on this phone, being changed: their lines, same op_id.
        editing = await savedItem(query);
        if (editing) {
          opId = editing.op_id;
          const titles = new Map(boot.books.map((b) => [b.id, b.title]));
          lines = editing.payload.lines.map((l) => ({ ...emptyLine(), book: titles.get(l.book_id) || '', qty: asText(l.qty), amount: asText(l.amount), discount: asText(l.discount), alias: l.alias || '', printed_price: asText(l.printed_price) }));
        }
        // What was typed here before and never saved.
        lines = await draft.load() || lines;
        draw();
        draft.watch(() => collect(el.querySelector('form')));
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    })();
    return draft.stop;
  },
};
