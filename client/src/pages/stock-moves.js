// Books → Stock changes: every stock movement (deliveries, sales, changes
// with a reason, counts, returns), a page at a time with a search over
// every one, and a filter by kind (rulebook 20.4). Each title's own
// movements, with cancelling and approving, stay on its book page.

import { html } from '../ui/html.js';
import { mountList } from '../ui/list.js';
import { chip } from '../ui/feedback.js';
import { t } from '../core/i18n.js';
import { count, dateShort, money } from '../core/format.js';
import { MOVE_KINDS } from './books-common.js';

export const stockMovesPage = {
  path: '/books/moves',
  title: 'nav.stock_moves',
  perm: 'books.view',
  mount(el, { query }) {
    const list = mountList(el, {
      key: 'stock-moves',
      action: 'books.moves.all',
      area: 'books',
      initial: query.kind ? { kind: query.kind } : {},
      searchLabel: t('moves.search'),
      empty: t('books.no_moves'),
      emptySearch: t('list.no_match'),
      filters: [{ name: 'kind', label: t('moves.any_kind'), options: Object.keys(MOVE_KINDS).map((k) => ({ value: k, label: t(MOVE_KINDS[k]) })) }],
      columns: [
        { label: t('money.field.date'), cell: (m) => dateShort(m.date), kind: 'nowrap' },
        { label: t('moves.title'), cell: (m) => html`<strong>${m.title}</strong>${m.reason ? html`<br><span class="muted">${m.reason}</span>` : ''}` },
        { label: t('moves.kind'), cell: (m) => t(MOVE_KINDS[m.kind]) },
        { label: t('books.copies'), cell: (m) => count(m.qty > 0 ? `+${m.qty}` : m.qty), kind: 'num' },
        { label: t('moves.amount'), cell: (m) => (m.sale_amount ? money(m.sale_amount) : ''), kind: 'num' },
        { label: t('moves.by'), cell: (m) => html`${m.entered_by}${m.status === 'cancelled' ? html` ${chip(t('money.state.cancelled'), 'muted')}` : m.status === 'waiting' ? html` ${chip(t('books.delivery_status.waiting'), 'warn')}` : ''}` },
      ],
    });
    return () => list.destroy();
  },
};
