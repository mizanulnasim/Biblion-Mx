// Books: the catalogue A to Z with price and stock; a title opens with its
// details, editing, stock changes (with a reason) and its stock history.

import { html, on, render } from '../ui/html.js';
import { mountList } from '../ui/list.js';
import { chip, errorBox } from '../ui/feedback.js';
import { formDialog } from '../ui/dialog.js';
import { bindForm, errorText, formView, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort, money, today } from '../core/format.js';
import { ACTIONS } from '../../../shared/contract/actions.js';
import { errorMessageId } from '../../../shared/contract/errors.js';

const MOVE_KINDS = {
  receive: 'books.move.receive', sale: 'books.move.sale', damaged: 'books.move.damaged',
  lost: 'books.move.lost', found: 'books.move.found', fewer: 'books.move.fewer', customer_return: 'books.move.customer_return', returned: 'books.move.returned', count: 'books.move.count', opening: 'books.move.opening',
};

function bookFields(publishers) {
  return [
    { name: 'title', label: t('books.title'), required: true },
    { name: 'author', label: t('books.author') },
    { name: 'publisher_id', label: t('books.publisher'), type: 'select', required: true, placeholder: t('money.choose'), options: publishers.map((p) => ({ value: p.id, label: p.name })) },
    { name: 'printed_price', label: t('books.printed_price'), inputmode: 'decimal', required: true },
    { name: 'sell_price', label: t('books.sell_price'), inputmode: 'decimal', help: t('books.sell_price_help') },
    { name: 'isbn', label: t('books.isbn'), inputmode: 'numeric' },
    { name: 'aliases', label: t('books.aliases'), help: t('books.aliases_help') },
    { name: 'low_stock', label: t('books.low_stock'), inputmode: 'numeric', help: t('books.low_stock_help') },
    { name: 'loyverse_name', label: t('books.loyverse_name') },
    { name: 'loyverse_sku', label: t('books.loyverse_sku') },
    { name: 'loyverse_price', label: t('books.loyverse_price'), inputmode: 'decimal' },
    { name: 'notes', label: t('books.notes'), type: 'textarea' },
    { name: 'status', label: t('users.status'), type: 'select', required: true, options: [{ value: 'active', label: t('users.active') }, { value: 'inactive', label: t('users.inactive') }] },
  ];
}

function editBook(book, publishers, onSaved) {
  const text = (n) => (n === null || n === undefined || n === 0 ? '' : String(n));
  const values = book ? { ...book, printed_price: String(book.printed_price), sell_price: text(book.sell_price), low_stock: book.low_stock === null ? '' : String(book.low_stock), loyverse_price: text(book.loyverse_price) } : { status: 'active' };
  const dialog = formDialog(book ? t('books.edit_title') : t('books.add_title'), formView({ fields: bookFields(publishers), values, submit: t('common.save') }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['books.save'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, id: book ? book.id : null, version: book ? book.version : null, sell_price: v.sell_price || null, low_stock: v.low_stock === '' ? null : v.low_stock, loyverse_price: v.loyverse_price || null }),
    onSubmit: (v) => write('books.save', v),
    onSaved: () => {
      dialog.close();
      toast(t('books.saved'));
      onSaved();
    },
  });
}

function changeStock(book, onSaved) {
  const dialog = formDialog(t('books.change_title', { title: book.title }), formView({
    submit: t('common.save'),
    values: { date: today(), kind: 'damaged' },
    fields: [
      { name: 'kind', label: t('books.change_kind'), type: 'select', required: true, options: ['found', 'fewer', 'damaged', 'lost', 'returned'].map((k) => ({ value: k, label: t(MOVE_KINDS[k]) })) },
      { name: 'qty', label: t('books.copies'), inputmode: 'numeric', required: true },
      ...(severalPrices(book) ? [priceField(book)] : []),
      { name: 'date', label: t('money.field.date'), type: 'date', required: true },
      { name: 'reason', label: t('books.reason'), type: 'textarea', required: true },
    ],
  }));
  bindForm(dialog.querySelector('form.form'), {
    schema: ACTIONS['books.adjust'].schema,
    busyLabel: t('common.saving'),
    mapValues: (v) => ({ ...v, book_id: book.id, printed_price: v.printed_price ? Number(v.printed_price) : null }),
    onSubmit: (v) => write('books.adjust', v),
    onSaved: (reply) => {
      dialog.close();
      toast(reply.data && reply.data.status === 'waiting' ? t('books.change_waiting') : t('books.stock_changed'));
      onSaved();
    },
  });
}

function movesView(items, book) {
  if (!items.length) return html`<p class="empty">${t('books.no_moves')}</p>`;
  return html`<ul class="moves">${items.map((m) => html`<li class="${m.status === 'cancelled' ? 'is-cancelled' : ''}">
    <span>${dateShort(m.date)} · ${t(MOVE_KINDS[m.kind])} · <strong>${m.qty > 0 ? `+${m.qty}` : m.qty}</strong>${severalPrices(book) && m.printed_price ? ` · ${money(m.printed_price)}` : ''}${m.reason ? html` · ${m.reason}` : ''}</span>
    <span class="muted">${m.entered_by}${m.status === 'cancelled' ? html` · ${chip(t('money.state.cancelled'), 'muted')} ${m.cancel_reason}` : ''}</span>
    ${m.status === 'waiting' ? chip(t('books.delivery_status.waiting'), 'warn') : ''}
    ${m.can_approve ? html`<button type="button" class="btn btn-small" data-act="approve-move" data-id="${m.id}">${t(m.kind === 'sale' ? 'books.approve_sales' : 'books.delivery_approve')}</button>` : ''}
    ${m.can_cancel ? html`<button type="button" class="btn btn-small btn-danger-quiet" data-act="cancel-move" data-id="${m.id}">${t(m.status === 'waiting' ? 'books.delivery_reject' : 'books.cancel_move')}</button>` : ''}
  </li>`)}</ul>`;
}

// A customer brings copies back, with the refund paid from an account or
// set against a new sale.
function customerReturn(book, onSaved) {
  read('money.boot').then(({ data }) => {
    const dialog = formDialog(t('books.return_title', { title: book.title }), formView({
      submit: t('common.save'),
      values: { date: today(), qty: '1', amount: String(book.price), refund: 'cash' },
      fields: [
        { name: 'qty', label: t('books.copies'), inputmode: 'numeric', required: true },
        ...(severalPrices(book) ? [priceField(book)] : []),
        { name: 'amount', label: t('books.refund_amount'), inputmode: 'decimal', required: true },
        { name: 'refund', label: t('books.refund'), type: 'select', required: true, options: [{ value: 'cash', label: t('books.refund_cash') }, { value: 'new_sale', label: t('books.refund_new_sale') }] },
        { name: 'account_id', label: t('money.field.from_account'), type: 'select', placeholder: t('money.choose'), options: data.accounts.map((a) => ({ value: a.id, label: a.name })), help: t('books.refund_account_help') },
        { name: 'date', label: t('money.field.date'), type: 'date', required: true },
        { name: 'reason', label: t('books.reason'), type: 'textarea' },
      ],
    }));
    bindForm(dialog.querySelector('form.form'), {
      schema: ACTIONS['books.return'].schema,
      busyLabel: t('common.saving'),
      mapValues: (v) => ({ ...v, book_id: book.id, account_id: v.refund === 'cash' ? v.account_id || null : null, reason: v.reason || null, printed_price: v.printed_price ? Number(v.printed_price) : null }),
      onSubmit: (v) => write('books.return', v),
      onSaved: () => {
        dialog.close();
        toast(t('books.returned_saved'));
        onSaved();
      },
    });
  }).catch((err) => toast(errorText(err), 'error'));
}

// Copies by printed price, when the title has some at another price.
const severalPrices = (book) => book.prices.length > 1 || (book.prices.length === 1 && book.prices[0].price !== book.printed_price);
const priceSplit = (book) => (severalPrices(book) ? html` <span class="muted">(${book.prices.map((p) => t('books.at_price', { count: p.qty, price: money(p.price) })).join(', ')})</span>` : '');

// Which printed price the copies are at; left empty, the server takes an
// older price still in stock first (copies found: the title's own).
const priceField = (book) => ({
  name: 'printed_price', label: t('books.printed_price'), type: 'select', placeholder: t('books.price_auto'),
  options: [...new Set([...book.prices.map((p) => p.price), book.printed_price])].map((p) => ({ value: String(p), label: money(p) })),
});

function openBook(book, publishers, onChanged) {
  const dialog = formDialog(book.title, html`
    <dl class="details">
      <dt>${t('books.author')}</dt><dd>${book.author || '—'} ${book.web.includes('author') ? chip(t('books.from_web'), 'muted') : ''}</dd>
      <dt>${t('books.publisher')}</dt><dd>${book.publisher}</dd>
      <dt>${t('books.printed_price')}</dt><dd>${money(book.printed_price)}</dd>
      <dt>${t('books.price')}</dt><dd>${money(book.price)}</dd>
      ${book.cost !== null ? html`<dt>${t('books.cost')}</dt><dd>${money(book.cost)}</dd>` : ''}
      <dt>${t('books.on_hand')}</dt><dd><strong>${book.on_hand}</strong>${priceSplit(book)}</dd>
      ${book.forecast ? html`<dt>${t('books.forecast')}</dt><dd>${t('books.forecast_line', { weekly: book.forecast.weekly, days: book.forecast.lasts, date: dateShort(book.forecast.order_by) })}</dd>` : ''}
      ${book.notes ? html`<dt>${t('books.notes')}</dt><dd>${book.notes}</dd>` : ''}
      ${book.loyverse_name || book.loyverse_sku ? html`<dt>${t('books.loyverse')}</dt><dd>${[book.loyverse_name, book.loyverse_sku, book.loyverse_price ? money(book.loyverse_price) : ''].filter(Boolean).join(' · ')}</dd>` : ''}
      ${book.isbn ? html`<dt>${t('books.isbn')}</dt><dd><code>${book.isbn}</code> ${book.web.includes('isbn') ? chip(t('books.from_web'), 'muted') : ''}</dd>` : ''}
    </dl>
    <div class="dialog-actions">
      ${can('books.adjust') ? html`<button type="button" class="btn" data-act="change">${t('books.change_stock')}</button>` : ''}
      ${can('books.sell') ? html`<button type="button" class="btn" data-act="return">${t('books.customer_return')}</button>` : ''}
      ${can('books.catalog') ? html`<button type="button" class="btn" data-act="edit">${t('books.edit')}</button>` : ''}
      ${can('books.catalog') && (!book.author || !book.isbn) ? html`<button type="button" class="btn" data-act="web">${t('books.web_lookup')}</button>` : ''}
    </div>
    <h3 class="section-title">${t('books.history')}</h3>
    <div class="moves-slot" aria-busy="true"></div>`);
  const slot = dialog.querySelector('.moves-slot');
  const loadMoves = async () => {
    try {
      render(slot, movesView((await read('books.moves', { book_id: book.id })).data.items, book));
    } catch (err) {
      render(slot, errorBox(errorText(err)));
    } finally {
      slot.removeAttribute('aria-busy');
    }
  };
  const changed = () => {
    loadMoves();
    onChanged();
  };
  on(dialog, 'click', {
    change: () => changeStock(book, changed),
    return: () => customerReturn(book, changed),
    web: (e, btn) => whileBusy(btn, t('common.saving'), async () => {
      try {
        const reply = await write('books.web.lookup', { id: book.id });
        toast(reply.data.filled.length ? t('books.web_filled') : t('books.web_none'));
        dialog.close();
        onChanged();
      } catch (err) {
        toast(errorText(err), 'error');
      }
    }),
    edit: () => {
      dialog.close();
      editBook(book, publishers, onChanged);
    },
    'approve-move': (e, btn) => whileBusy(btn, t('common.saving'), async () => {
      try {
        const reply = await write('books.move.approve', { id: btn.dataset.id });
        if (reply.status === 'saved') changed();
        else toast(t(errorMessageId(reply.error.code), reply.error.params), 'error');
      } catch (err) {
        toast(errorText(err), 'error');
      }
    }),
    'cancel-move': (e, btn) => {
      const reasonDialog = formDialog(t('books.cancel_move'), formView({ submit: t('books.cancel_move'), fields: [{ name: 'reason', label: t('books.reason'), type: 'textarea', required: true }] }));
      bindForm(reasonDialog.querySelector('form.form'), {
        schema: ACTIONS['books.move.cancel'].schema,
        busyLabel: t('common.saving'),
        mapValues: (v) => ({ ...v, id: btn.dataset.id }),
        onSubmit: (v) => write('books.move.cancel', v),
        onSaved: () => {
          reasonDialog.close();
          changed();
        },
      });
    },
  });
  loadMoves();
}

export const booksPage = {
  path: '/books',
  title: 'nav.books',
  perm: 'books.view',
  mount(el, { query }) {
    let publishers = [];
    render(el, html`<div class="list-bar book-links">
        ${can('books.receive') ? html`<a class="btn" href="#/books/delivery">${t('books.new_delivery')}</a>` : ''}
        ${can('books.sell') ? html`<a class="btn" href="#/books/sales">${t('books.type_sales')}</a>` : ''}
        <a class="btn" href="#/books/deliveries">${t('nav.deliveries')}</a>
        <a class="btn" href="#/books/reqs">${t('nav.requisitions')}</a>
        ${can('books.orders') ? html`<a class="btn" href="#/books/orders">${t('nav.orders')}</a>` : ''}
        ${can('books.adjust') ? html`<a class="btn" href="#/books/stocktake">${t('nav.stocktake')}</a>` : ''}
      </div><div class="book-list"></div>`);
    const listEl = el.querySelector('.book-list');
    let list = null;
    (async () => {
      try {
        publishers = (await read('books.boot')).data.publishers;
      } catch (err) {
        // The list shows the connection problem.
      }
      list = mountList(listEl, {
        key: 'books',
        action: 'books.list',
        area: 'books',
        searchLabel: t('books.search'),
        empty: t('books.empty'),
        emptySearch: t('list.no_match'),
        // From a notification: the titles with entries waiting.
        initial: query.stock ? { stock: query.stock } : {},
        filters: [
          { name: 'publisher_id', label: t('books.all_publishers'), options: publishers.map((p) => ({ value: p.id, label: p.name })) },
          { name: 'stock', label: t('books.all_stock'), options: [{ value: 'in', label: t('books.in_stock') }, { value: 'out', label: t('books.out_of_stock') }, { value: 'low', label: t('books.low') }, { value: 'slow', label: t('books.slow') }, { value: 'waiting', label: t('books.waiting') }] },
        ],
        tools: can('books.catalog') ? html`<button type="button" class="btn btn-primary" data-act="tool" data-tool="add">${t('books.add')}</button>` : '',
        columns: [
          { label: t('books.title'), cell: (b) => html`<strong>${b.title}</strong>${b.author ? html`<br><span class="muted">${b.author}</span>` : ''}` },
          { label: t('books.publisher'), cell: (b) => b.publisher },
          { label: t('books.price'), cell: (b) => money(b.price), kind: 'nowrap num' },
          { label: t('books.on_hand'), cell: (b) => html`<span class="${b.on_hand < 0 ? 'warn-text' : ''}">${b.on_hand}</span>${b.low && b.status === 'active' ? html` ${chip(t('books.low_chip'), 'warn')}` : ''}`, kind: 'nowrap num' },
        ],
        onRow: (b) => openBook(b, publishers, () => list.reload()),
        onTool: () => editBook(null, publishers, () => list.reload()),
      });
    })();
    return () => list && list.destroy();
  },
};
