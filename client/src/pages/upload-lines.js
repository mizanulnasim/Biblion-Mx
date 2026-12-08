// The check screen for lists, bills and cards: our bill to a customer
// (book sales with its discount), our order list (a sent requisition), a
// shopping list (a café order for any shop), a membership card, a full
// loyalty card, and the members ledger (a member a line). Lines can be
// changed, added and taken out; one Confirm makes them.

import { html, on, render } from '../ui/html.js';
import { icon } from '../ui/icons.js';
import { errorText, fieldView } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { money, today } from '../core/format.js';
import { bookLabel, bookList, findBook } from './books-common.js';

// The fields of each line, by what the document becomes.
const COLUMNS = {
  book_sale: [['book', 'books.title', 'title'], ['qty', 'books.copies', 'numeric'], ['amount', 'money.field.amount', 'decimal']],
  requisition: [['book', 'books.title', 'title'], ['qty', 'books.copies', 'numeric']],
  cafe_order: [['name', 'cafe.item', 'item'], ['qty', 'cafe.order_qty', 'decimal'], ['unit', 'cafe.unit', '']],
  members: [['name', 'users.name', ''], ['mobile', 'cust.mobile', 'tel'], ['number', 'cust.number', 'numeric'], ['issued_on', 'cust.issued_on', 'date']],
};

function lineRows(target, lines) {
  return html`<div class="lines">${lines.map((l, i) => html`<div class="sale-row">
    ${COLUMNS[target].map(([key, label, kind]) => html`<div class="field ${kind === 'title' || kind === 'item' ? 'line-title' : ''}">
      <label for="l-${i}-${key}">${t(label)}</label>
      <input id="l-${i}-${key}" name="l.${i}.${key}" value="${l[key] ?? ''}" autocomplete="off"
        ${kind === 'title' ? html`list="book-titles"` : kind === 'item' ? html`list="cafe-items"` : kind === 'date' ? html`type="date"` : kind ? html`inputmode="${kind}"` : ''}></div>`)}
    <button type="button" class="icon-btn" data-act="drop-line" data-i="${i}" aria-label="${t('books.remove_line')}">${icon('close')}</button></div>`)}</div>
    <button type="button" class="btn btn-small" data-act="add-line">${t('intake.add_line')}</button>`;
}

function collect(form) {
  const lines = [];
  const values = {};
  for (const el of form.elements) {
    const m = /^l\.(\d+)\.(\w+)$/.exec(el.name || '');
    if (m) (lines[Number(m[1])] ||= {})[m[2]] = el.value.trim();
    else if (el.name) values[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return { values, lines: lines.filter(Boolean) };
}

const num = (v) => (v === '' || v === undefined ? null : Number(v));

// What Confirm is sent, from what is on the form.
function payload(target, values, lines, books, items) {
  const book = (l) => findBook(l.book, books.books, books.publishers);
  if (target === 'book_sale') {
    return {
      date: values.date, bill_to: values.bill_to || null, reason: values.reason || null,
      sales: lines.filter((l) => book(l) && num(l.qty)).map((l) => ({ date: values.date, book_id: book(l).id, qty: num(l.qty), amount: num(l.amount) || 0 })),
    };
  }
  if (target === 'requisition') {
    return { date: values.date, publisher_id: values.publisher_id || null, titles: lines.filter((l) => l.book && num(l.qty)).map((l) => ({ book_id: book(l) ? book(l).id : null, title: book(l) ? null : l.book, qty: num(l.qty) })) };
  }
  if (target === 'cafe_order') {
    return {
      date: today(),
      order: lines.filter((l) => l.name && num(l.qty)).map((l) => {
        const item = items.find((x) => x.name === l.name);
        return { item_id: item ? item.id : null, name: l.name, qty: num(l.qty), unit: l.unit || null };
      }),
    };
  }
  if (target === 'members') {
    return { date: today(), members: lines.filter((l) => l.mobile).map((l) => ({ name: l.name || null, mobile: l.mobile, number: num(l.number), issued_on: l.issued_on || null })) };
  }
  // A card: the customer kept already, or the name and mobile read.
  return {
    date: values.date, customer_id: values.customer_id || null, name: values.customer_id ? null : values.name || null, mobile: values.customer_id ? null : values.mobile || null,
    number: num(values.number), confirm_same_day: values.confirm_same_day || null,
  };
}

function headView(target, p, books) {
  const f = (spec, value) => fieldView(spec, value);
  if (target === 'book_sale') {
    return html`<p class="notice notice-warn">${t('intake.bill.loyverse_warn')}</p>
      <div class="pair">${f({ name: 'date', label: t('money.field.date'), type: 'date', required: true }, p.date)}${f({ name: 'bill_to', label: t('intake.bill.to') }, p.bill_to)}</div>
      ${p.discount_pct ? html`<p class="help">${t('intake.bill.discount', { pct: p.discount_pct })}</p>` : ''}
      ${f({ name: 'reason', label: t('intake.bill.reason'), type: 'textarea', help: t('intake.bill.reason_help') }, '')}`;
  }
  if (target === 'requisition') {
    return html`<div class="pair">${f({ name: 'publisher_id', label: t('books.publisher'), type: 'select', required: true, placeholder: t('money.choose'), options: books.publishers.map((x) => ({ value: x.id, label: x.name })) }, p.publisher_id)}
      ${f({ name: 'date', label: t('money.field.date'), type: 'date', required: true }, p.date)}</div><p class="help">${t('intake.orders.help')}</p>`;
  }
  if (target === 'cafe_order') return html`<p class="help">${t('intake.shopping.help')}</p>`;
  if (target === 'members') return html`<p class="help">${t('intake.ledger.help')}</p>`;
  const c = p.card;
  return html`${c.customer_id ? html`<p class="notice">${t('intake.card.known', { name: c.known_name })}</p><input type="hidden" name="customer_id" value="${c.customer_id}">`
    : html`<div class="pair">${f({ name: 'name', label: t('users.name'), required: true }, c.name)}${f({ name: 'mobile', label: t('cust.mobile'), required: true, inputmode: 'tel' }, c.mobile)}</div>`}
    <div class="pair">${target === 'member_card' ? f({ name: 'number', label: t('cust.number'), required: true, inputmode: 'numeric' }, c.number) : ''}
      ${f({ name: 'date', label: t(target === 'member_card' ? 'cust.issued_on' : 'money.field.date'), type: 'date', required: true }, c.date)}</div>
    ${target === 'free_drink' ? f({ name: 'confirm_same_day', label: t('intake.card.same_day'), type: 'checkbox' }, false) : ''}`;
}

// The lines to start with, from what was read.
function startLines(target, p, books) {
  const names = new Map(books.publishers.map((x) => [x.id, x.name]));
  const label = (id, name) => {
    const b = id ? books.books.find((x) => x.id === id) : null;
    return b ? bookLabel({ ...b, publisher: names.get(b.publisher_id) }) : name;
  };
  if (target === 'book_sale' || target === 'requisition') return p.lines.map((l) => ({ book: label(l.book_id, l.name), qty: l.qty, amount: l.amount }));
  if (target === 'cafe_order') return p.lines;
  if (target === 'members') return p.rows.map((r) => ({ ...r, number: r.number ?? '' }));
  return [];
}

// What Confirm made, after it: what was left out of the ledger, and why.
export function listResult(result) {
  const x = result.list;
  if (!x || x.made === undefined) return '';
  return html`<p>${t('intake.ledger.made', { count: x.made })}</p>
    ${x.skipped.length ? html`<div class="notice notice-warn"><div><strong>${t('intake.ledger.skipped')}</strong><ul class="reasons">
      ${x.skipped.map((k) => html`<li>${t('intake.ledger.line', { line: k.line, name: k.name || '—' })}: ${t(k.code, k.params)}</li>`)}</ul></div></div>` : ''}`;
}

export function linesForm(slot, doc, books, onDone) {
  const p = doc.proposal;
  const target = p.target;
  let lines = startLines(target, p, books);
  let values = {};
  let items = [];
  const draw = () => {
    render(slot, html`${bookList(books.books, books.publishers)}
      <datalist id="cafe-items">${items.map((x) => html`<option value="${x.name}"></option>`)}</datalist>
      <form class="form" novalidate>${headView(target, { ...p, ...values }, books)}${COLUMNS[target] ? lineRows(target, lines) : ''}
        ${target === 'book_sale' ? html`<p class="sales-total">${t('books.sales_total', { total: money(lines.reduce((s, l) => s + (num(l.amount) || 0), 0)) })}</p>` : ''}
        <div class="form-error" role="alert"></div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">${t('intake.confirm')}</button></div></form>`);
    const form = slot.querySelector('form');
    on(form, 'click', {
      'add-line': () => {
        ({ values, lines } = collect(form));
        lines.push({});
        draw();
      },
      'drop-line': (e, btn) => {
        ({ values, lines } = collect(form));
        lines.splice(Number(btn.dataset.i), 1);
        draw();
      },
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      ({ values, lines } = collect(form));
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const reply = await write('intake.confirm', { id: doc.id, ...payload(target, values, lines, books, items) });
        if (reply.status === 'saved') {
          toast(t('intake.confirmed'));
          onDone();
          return;
        }
        const first = reply.status === 'rejected' ? Object.values(reply.error.fields || {})[0] : null;
        form.querySelector('.form-error').textContent = first ? t(first.code, first.params) : t('err.server');
      } catch (err) {
        form.querySelector('.form-error').textContent = errorText(err);
      } finally {
        button.disabled = false;
      }
    });
  };
  if (target === 'cafe_order') {
    read('cafe.items').then(({ data }) => {
      items = data.items;
      draw();
    }).catch(() => draw());
  } else draw();
}
