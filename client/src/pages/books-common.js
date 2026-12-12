// Picking a title by typing: a list of suggestions that narrows as you
// type ("Title · Author · Publisher"), turned back into the book's id.

import { html } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { dateShort } from '../core/format.js';

// A title's forecast in a line: how fast it sells, how long its stock
// lasts and the day to order by.
export function forecastText(f) {
  return f ? t('books.forecast_line', { rate: t(f.rate.t, f.rate.p), days: f.lasts, date: dateShort(f.order_by) }) : '';
}

export function bookLabel(b) {
  return [b.title, b.author, b.publisher].filter(Boolean).join(' · ');
}

// The suggestions for every book input on the page (one list, shared).
export function bookList(books, publishers) {
  const names = new Map(publishers.map((p) => [p.id, p.name]));
  return html`<datalist id="book-titles">${books.map((b) => html`<option value="${bookLabel({ ...b, publisher: names.get(b.publisher_id) })}"></option>`)}</datalist>`;
}

// The book a typed label stands for (its label, title or another name it
// is known by), or null.
export function findBook(label, books, publishers) {
  const names = new Map(publishers.map((p) => [p.id, p.name]));
  const text = String(label || '').trim();
  const lower = text.toLowerCase();
  return books.find((b) => bookLabel({ ...b, publisher: names.get(b.publisher_id) }) === text)
    || books.find((b) => b.title.toLowerCase() === lower)
    || books.find((b) => String(b.aliases || '').split(',').some((a) => a.trim().toLowerCase() === lower)) || null;
}

// What each kind of stock movement is called.
export const MOVE_KINDS = {
  receive: 'books.move.receive', sale: 'books.move.sale', damaged: 'books.move.damaged',
  lost: 'books.move.lost', found: 'books.move.found', fewer: 'books.move.fewer', customer_return: 'books.move.customer_return', returned: 'books.move.returned', count: 'books.move.count', opening: 'books.move.opening',
};
