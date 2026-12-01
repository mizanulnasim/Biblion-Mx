// The check screen for a Loyverse file. "Receipts by item": the book sales
// by title and day (each replacing what was typed for that title and day),
// titles not matched picked by hand, and café items sold beside their use
// from the counts. The item list: each book line's title, to keep its
// Loyverse name, SKU and price. Columns that weren't recognised can be
// pointed out.

import { html, on, render } from '../ui/html.js';
import { chip } from '../ui/feedback.js';
import { whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { write } from '../core/api.js';
import { dateShort, money } from '../core/format.js';
import { bookLabel, bookList, findBook } from './books-common.js';
import { RECEIPT_NEEDS } from '../../../shared/intake/loyverse.js';

const FIELD = { date: 'intake.col.date', item: 'intake.col.item', qty: 'intake.col.qty', net: 'intake.col.net', price: 'intake.col.price' };

// The columns not recognised, each to point out.
function columnsView(p, needs) {
  return html`<div class="notice notice-warn"><div><strong>${t('intake.columns_missing')}</strong>
    ${needs.filter((f) => p.col[f] === undefined).map((f) => html`<div class="field"><label for="col-${f}">${t(FIELD[f])}</label>
      <select id="col-${f}" data-col="${f}"><option value="">${t('money.choose')}</option>${p.header.map((h, i) => html`<option value="${i}">${h}</option>`)}</select></div>`)}
    <button type="button" class="btn" data-act="use-columns">${t('intake.use_columns')}</button></div></div>`;
}

// One line: what the file says, and the title it is (changeable).
function lineView(l, i, books, names, said) {
  const book = l.book_id ? books.books.find((b) => b.id === l.book_id) : null;
  const label = book ? bookLabel({ ...book, publisher: names.get(book.publisher_id) }) : '';
  return html`<li class="lv-line"><div>${said}</div>
    <div class="field"><label for="lv-${i}" class="visually-hidden">${t('books.title')}</label>
      <input id="lv-${i}" name="line.${i}" list="book-titles" value="${label}" placeholder="${t('intake.lv.pick_title')}" autocomplete="off"></div></li>`;
}

function salesView(p, books, names) {
  return html`${bookList(books.books, books.publishers)}
    <p class="muted">${t('intake.lv.range', { from: dateShort(p.from), to: dateShort(p.to), count: p.lines.length })}</p>
    <ul class="moves">${p.lines.map((l, i) => lineView(l, i, books, names, html`<strong>${l.item}</strong><br>
      <span class="muted">${dateShort(l.date)} · ${t('intake.lv.copies_amount', { count: l.qty, amount: money(l.amount) })}</span>
      ${l.typed ? html`<br><span class="help">${t('intake.lv.replaces', { count: l.typed })}</span>` : ''}`))}</ul>
    <p class="help">${t('intake.lv.unmatched_help')}</p>
    ${p.cafe.length ? html`<h3 class="kind-group">${t('intake.lv.cafe')}</h3><p class="help">${t('intake.lv.cafe_help')}</p>
      <ul class="moves">${p.cafe.map((c) => html`<li><span>${c.name}</span><span>${t('intake.lv.sold_used', { sold: c.sold, used: c.counted ? c.used : '—' })}
        ${c.gap ? chip(t('intake.lv.gap'), 'warn') : ''}</span></li>`)}</ul>` : ''}`;
}

function itemsView(p, books, names) {
  return html`${bookList(books.books, books.publishers)}
    <ul class="moves">${p.lines.map((l, i) => lineView(l, i, books, names, html`<strong>${l.item}</strong>${l.sku ? html` <code>${l.sku}</code>` : ''}<br>
      <span class="muted">${money(l.price)}</span>`))}</ul>
    <p class="help">${t('intake.lv.items_help')}</p>`;
}

// What Confirm did: sales added and replaced, or the prices to change in Loyverse.
export function loyverseResult(result) {
  if (result.sales) return html`<p>${t('intake.lv.added', { count: result.sales.added })} ${result.sales.replaced ? t('intake.lv.replaced', { count: result.sales.replaced }) : ''}</p>`;
  if (!result.items) return '';
  return html`<p>${t('intake.lv.updated', { count: result.items.updated })}</p>
    ${result.items.changes.length ? html`<div class="notice notice-warn"><div><strong>${t('intake.lv.change_title')}</strong><ul class="reasons">
      ${result.items.changes.map((c) => html`<li>${t('intake.lv.change', { title: c.title, should: money(c.should), now: money(c.loyverse) })}</li>`)}</ul></div></div>` : ''}`;
}

// doc: a Loyverse upload at "ready"; books: books.boot. onDone: reloads.
export function loyverseForm(slot, doc, books, onDone) {
  const p = doc.proposal;
  const sales = p.target === 'loyverse_sales';
  const names = new Map(books.publishers.map((x) => [x.id, x.name]));
  const needs = sales ? RECEIPT_NEEDS : ['item', 'price'];
  render(slot, html`${p.missing.length ? columnsView(p, needs) : ''}
    ${p.lines.length ? html`${sales ? salesView(p, books, names) : itemsView(p, books, names)}
      <div class="form-actions"><button type="button" class="btn btn-primary" data-act="lv-confirm">${t('intake.confirm')}</button></div>` : ''}`);
  const chosen = () => p.lines.map((l, i) => ({ l, book: findBook(slot.querySelector(`[name="line.${i}"]`).value, books.books, books.publishers) })).filter((x) => x.book);
  return on(slot, 'click', {
    'use-columns': (e, btn) => whileBusy(btn, t('common.saving'), async () => {
      const columns = [...slot.querySelectorAll('[data-col]')].filter((s) => s.value !== '').map((s) => ({ field: s.dataset.col, index: Number(s.value) }));
      const reply = await write('intake.kind', { id: doc.id, kind: doc.kind, columns });
      if (reply.status === 'saved') onDone();
    }),
    'lv-confirm': (e, btn) => whileBusy(btn, t('common.saving'), async () => {
      const picked = chosen();
      const payload = sales
        ? { sales: picked.map(({ l, book }) => ({ date: l.date, book_id: book.id, qty: l.qty, amount: Math.abs(l.amount), discount: Math.abs(l.discount), alias: book.id === l.book_id ? null : l.item })) }
        : { items: picked.map(({ l, book }) => ({ book_id: book.id, item: l.item, sku: l.sku || null, price: l.price })) };
      const reply = await write('intake.confirm', { id: doc.id, date: p.from || doc.created_at.slice(0, 10), ...payload });
      if (reply.status === 'saved') {
        toast(t('intake.confirmed'));
        onDone();
      } else if (reply.status === 'rejected') {
        const first = Object.values(reply.error.fields || {})[0];
        toast(first ? t(first.code, first.params) : t('err.server'), 'error');
      }
    }),
  });
}
