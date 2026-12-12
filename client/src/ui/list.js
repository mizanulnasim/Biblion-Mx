// A long list: search, a table that becomes one card per row on narrow
// screens (never sideways scrolling), and the page bar
// "Page X of Y · N entries" with First / Previous / jump / Next / Last and
// 25, 50 or 100 a page. The server sends one page at a time, newest first.
// The page and search are remembered for this tab, so Back returns to them.
// A link may hand the list a search (?q=…, as "See all" in Search does):
// it takes the remembered one's place, with every filter off; with
// ?open=<id> too, that row opens once the rows are here.
// When the list's area changes on the server it redraws (live.js waits
// until the person is idle).

import { html, on, render } from './html.js';
import { emptyState, errorBox, latestOnly, staleNotice } from './feedback.js';
import { errorText } from './form.js';
import { localDigits, t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { device, tab } from '../core/state.js';
import { onArea } from '../core/live.js';
import { takeFromAddress } from '../core/router.js';
import { PAGE_SIZES } from '../../../shared/contract/actions.js';
import { choose, chosen, mark, onTypes, typeBar } from './types.js';

// markOf: a row's type icon, at the start of its first cell, where the
// list has types.
function tableView(columns, rows, markOf) {
  return html`<table class="table">
    <thead><tr>${columns.map((c) => html`<th scope="col" class="${c.kind || ''}">${c.label}</th>`)}</tr></thead>
    <tbody>${rows.map((row) => html`<tr data-act="row" data-id="${row.id}" tabindex="0">
      ${columns.map((c, i) => (markOf && !i
    ? html`<td data-label="${c.label}" class="lead ${c.kind || ''}"><span>${markOf(row)} ${c.cell(row)}</span></td>`
    : html`<td ${c.label ? html`data-label="${c.label}"` : ''} class="${c.kind || ''}"><span>${c.cell(row)}</span></td>`))}
    </tr>`)}</tbody>
  </table>`;
}

function pagerView({ offset, limit, total }) {
  // Only for a list longer than one page.
  if (total <= limit) return '';
  const pages = Math.ceil(total / limit);
  const current = Math.floor(offset / limit) + 1;
  return html`<nav class="pager" aria-label="${t('list.pages')}">
    <span class="pager-text">${t('list.page_of', { page: current, pages, total })}</span>
    <span class="pager-buttons">
      <button type="button" class="btn btn-small" data-act="page" data-to="1" ${current === 1 ? 'disabled' : ''}>${t('list.first')}</button>
      <button type="button" class="btn btn-small" data-act="page" data-to="${current - 1}" ${current === 1 ? 'disabled' : ''}>${t('list.previous')}</button>
      <label class="pager-jump"><span class="sr-only">${t('list.jump')}</span>
        <input type="number" min="1" max="${pages}" value="${current}" inputmode="numeric" data-role="jump"></label>
      <button type="button" class="btn btn-small" data-act="page" data-to="${current + 1}" ${current === pages ? 'disabled' : ''}>${t('list.next')}</button>
      <button type="button" class="btn btn-small" data-act="page" data-to="${pages}" ${current === pages ? 'disabled' : ''}>${t('list.last')}</button>
    </span>
    <label class="pager-size">${t('list.per_page')}
      <select data-role="size">${PAGE_SIZES.map((n) => html`<option value="${n}" ${n === limit ? 'selected' : ''}>${localDigits(String(n))}</option>`)}</select>
    </label>
  </nav>`;
}

function filterView(f, value) {
  return html`<label class="filter">
    <select data-role="filter" data-name="${f.name}" aria-label="${f.label}">
      <option value="">${f.label}</option>
      ${f.options.map((o) => html`<option value="${o.value}" ${o.value === value ? 'selected' : ''}>${o.label}</option>`)}
    </select></label>`;
}

// options: {key, action, area, columns:[{label, cell(row), kind, filter}], empty, emptySearch,
//           (a column of a row's buttons has no label; a column with a
//           filter's name is left out while that filter is chosen: it
//           would say the same on every row), searchLabel, tools
//           (html for the bar), onRow(row), onTool(name),
//           filters: [{name, label, options:[{value,label}]}], initial: {name: value},
//           onData(reply) (the whole reply, for anything sent beside the rows),
//           fixed: {name: value} sent with every query (a page's own tabs),
//           types: [{id, label, family, icon}], typeOf(row), sorts: [id] (ui/types.js):
//           the server is sent `type` and `sort`, and answers with `types`
//           ([{id, count}] present) and `all` (how many rows of every type)}
// A filter's empty choice shows everything; chosen values are sent with the query.
export function mountList(el, options) {
  const [asked, open] = takeFromAddress('q', 'open');
  const saved = asked ? { q: asked } : tab.get(`page:${options.key}`) || {};
  const filters = options.filters || [];
  let wanted = open;
  const query = {
    q: saved.q || '',
    offset: saved.offset || 0,
    // Until one is chosen on this device: 25 on a phone, 50 on a computer.
    limit: PAGE_SIZES.includes(device.get('pageSize')) ? device.get('pageSize') : PAGE_SIZES[matchMedia('(min-width: 861px)').matches ? 1 : 0],
  };
  for (const f of filters) {
    const value = asked ? '' : (options.initial || {})[f.name] || (saved.filters || {})[f.name];
    if (value) query[f.name] = value;
  }
  Object.assign(query, options.fixed || {});
  const types = options.types || [];
  const typed = types.length || options.sorts;
  // A link that hands over a search or a filter shows every type.
  if (typed && (asked || Object.values(options.initial || {}).some(Boolean))) choose(options.key, { type: '' });
  const markOf = types.length ? (row) => {
    const type = types.find((x) => x.id === options.typeOf(row)) || {};
    return mark(type.family, type.icon, true);
  } : null;
  let rows = [];

  render(el, html`
    <div class="list-bar">
      <label class="search"><span class="sr-only">${options.searchLabel}</span>
        <input type="search" value="${query.q}" placeholder="${options.searchLabel}" data-role="search"></label>
      ${filters.map((f) => filterView(f, query[f.name]))}
      ${options.tools || ''}
    </div>
    <div class="list-types"></div>
    <div class="list-notice"></div>
    <div class="list-body" aria-live="polite"></div>
    <div class="list-pager"></div>`);
  const notice = el.querySelector('.list-notice');
  const bar = el.querySelector('.list-types');
  const body = el.querySelector('.list-body');
  const pager = el.querySelector('.list-pager');
  const load = latestOnly(body);

  function reload() {
    const picked = {};
    for (const f of filters) if (query[f.name]) picked[f.name] = query[f.name];
    tab.set(`page:${options.key}`, { q: query.q, offset: query.offset, filters: picked });
    if (typed) {
      const now = chosen(options.key, options.sorts);
      query.type = now.type || undefined;
      query.sort = now.sort || undefined;
    }
    return load(
      () => read(options.action, query),
      ({ data, cachedAt }) => {
        rows = data.items;
        query.offset = data.offset;
        if (options.onData) options.onData(data);
        render(notice, staleNotice(cachedAt));
        if (typed) render(bar, typeBar(options.key, { types: data.types.map((x) => ({ ...types.find((y) => y.id === x.id), count: x.count })), total: data.all, sorts: options.sorts }));
        if (!data.total) {
          // Narrowed by a search or a filter, the way out is one tap. What
          // the list's own starting filter hides is not a failed search.
          const starts = options.initial || {};
          const sought = query.q || query.type || filters.some((f) => query[f.name] && query[f.name] !== starts[f.name]);
          render(body, sought || filters.some((f) => query[f.name])
            ? emptyState(sought ? options.emptySearch : t('common.empty'), html`<button type="button" class="btn btn-small" data-act="show-all">${t('list.show_all')}</button>`)
            : emptyState(options.empty));
          render(pager, '');
          return;
        }
        render(body, tableView(options.columns.filter((c) => !query[c.filter]), rows, markOf));
        render(pager, pagerView(data));
        const row = wanted && rows.find((r) => r.id === wanted);
        wanted = '';
        if (row) options.onRow(row);
      },
      // On error the current rows stay and the message sits above them.
      (err) => render(notice, errorBox(errorText(err), true)),
    );
  }

  let searchTimer = null;
  el.addEventListener('input', (e) => {
    if (e.target.dataset.role !== 'search') return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      query.q = e.target.value.trim();
      query.offset = 0;
      reload();
    }, 300);
  });
  el.addEventListener('change', (e) => {
    const role = e.target.dataset.role;
    if (role === 'filter') {
      if (e.target.value) query[e.target.dataset.name] = e.target.value;
      else delete query[e.target.dataset.name];
      query.offset = 0;
      reload();
    } else if (role === 'size') {
      query.limit = Number(e.target.value);
      device.set('pageSize', query.limit);
      query.offset = 0;
      reload();
    } else if (role === 'jump') {
      const pages = Number(e.target.max);
      const to = Math.min(Math.max(1, Math.round(Number(e.target.value)) || 1), pages);
      query.offset = (to - 1) * query.limit;
      reload();
    }
  });
  const offClick = on(el, 'click', {
    page: (e, btn) => {
      query.offset = (Number(btn.dataset.to) - 1) * query.limit;
      reload();
    },
    'show-all': () => {
      query.q = '';
      query.offset = 0;
      for (const f of filters) delete query[f.name];
      if (typed) choose(options.key, { type: '' });
      el.querySelector('[data-role="search"]').value = '';
      for (const select of el.querySelectorAll('[data-role="filter"]')) select.value = '';
      reload();
    },
    row: (e, tr) => options.onRow && options.onRow(rows.find((r) => r.id === tr.dataset.id)),
    tool: (e, btn) => options.onTool(btn.dataset.tool),
  });
  const onKey = (e) => {
    if (e.key === 'Enter' && e.target.matches('tr[data-act="row"]')) e.target.click();
  };
  el.addEventListener('keydown', onKey);

  const offArea = onArea(options.area, reload);
  const offTypes = onTypes(bar, () => {
    query.offset = 0;
    reload();
  });

  reload();
  return {
    reload,
    destroy() {
      offClick();
      offArea();
      offTypes();
      clearTimeout(searchTimer);
      el.removeEventListener('keydown', onKey);
    },
  };
}
