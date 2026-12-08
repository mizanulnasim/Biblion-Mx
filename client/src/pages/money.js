// Money: every entry (or, for a manager, their own), newest first, with
// the balance of each account (its kind's icon before its name) for people
// who may see them. A button for
// each type of entry (the money screen's groups, and the day's sales) and
// "Sort by": the server filters and orders (ui/types.js).

import { html, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { mountList } from '../ui/list.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { can } from '../core/state.js';
import { dateShort, money } from '../core/format.js';
import { onArea } from '../core/live.js';
import { KINDS, KIND_GROUPS, KIND_TYPES, groupColour } from '../../../shared/money/kinds.js';
import { LIST_SORTS } from '../../../shared/lists/order.js';
import { ACCOUNT_KINDS, amountCell, details, kindLabel, stateChip } from './money-common.js';
import { openEntry } from './money-entry.js';
import { MARKED, mark } from '../ui/types.js';

// The icon of each kind of account: the drawer's cash, mobile money, a
// bank, and money a shareholder holds.
const ACCOUNT_ICON = { drawer: 'cash', bkash: 'mobile', bank: 'bank', owner: 'users' };

function balancesView(accounts) {
  return html`<ul class="tiles">${accounts.map((a) => html`<li class="tile">
    <span class="tile-text" style="${MARKED}">${mark('money', ACCOUNT_ICON[a.kind])}<span>${a.name}</span></span>
    <span class="stat-value" style="${a.balance < 0 ? 'color:var(--danger)' : ''}">${money(a.balance)}</span>
    ${t(ACCOUNT_KINDS[a.kind]) === a.name ? '' : html`<span class="tile-text">${t(ACCOUNT_KINDS[a.kind])}</span>`}
  </li>`)}</ul>`;
}

export const moneyPage = {
  path: '/money',
  title: 'nav.money',
  perm: 'acc.entry',
  mount(el, { query }) {
    render(el, html`<div class="balances-slot"></div><div class="money-list"></div>`);
    const slot = el.querySelector('.balances-slot');
    const showBalances = can('acc.view_all');
    const drawBalances = async () => {
      if (!showBalances) return;
      try {
        const { data } = await read('money.boot');
        render(slot, data.accounts.length ? balancesView(data.accounts) : '');
      } catch (err) {
        // The list below shows the connection problem.
      }
    };

    const columns = [
      { label: t('money.field.date'), cell: (e) => dateShort(e.date), kind: 'nowrap' },
      { label: t('money.what'), cell: (e) => kindLabel(e.kind) },
      { label: t('money.field.details'), cell: details },
      { label: t('money.field.amount'), cell: amountCell, kind: 'nowrap num' },
      { label: t('money.field.state'), cell: stateChip, kind: 'nowrap' },
    ];
    if (showBalances) columns.push({ label: t('money.field.entered_by'), cell: (e) => e.entered_by_name });

    const list = mountList(el.querySelector('.money-list'), {
      key: 'money',
      action: 'money.list',
      area: 'money',
      searchLabel: t('money.search'),
      empty: t('money.empty'),
      emptySearch: t('list.no_match'),
      initial: { state: query.state },
      types: KIND_TYPES.map((id) => ({ id, label: t((KIND_GROUPS.find((g) => g.id === id) || KINDS.daily_shift).label), family: groupColour(id), icon: id === 'publishers' ? 'book' : '' })),
      typeOf: (e) => KINDS[e.kind].group,
      sorts: LIST_SORTS.money,
      filters: [
        {
          name: 'state', label: t('money.filter.all_states'),
          options: [
            { value: 'waiting', label: t('money.state.waiting') },
            { value: 'final', label: t('money.state.final') },
            { value: 'cancelled', label: t('money.filter.cancelled') },
          ],
        },
      ],
      tools: html`<a class="btn" href="#/money/many">${adds(t('many.title'))}</a><a class="btn btn-primary" href="#/money/new">${adds(t('money.new'))}</a>`,
      columns,
      onRow: (e) => openEntry(e.id, () => {
        list.reload();
        drawBalances();
      }),
    });
    const offArea = onArea('money', drawBalances);
    drawBalances();
    return () => {
      list.destroy();
      offArea();
    };
  },
};
