// State chips and the page states: loading, empty, error, and figures from
// the phone's copy.

import { html } from './html.js';
import { t } from '../core/i18n.js';
import { dateShortTime } from '../core/format.js';

// ---- Chips and page states ----------------------------------------------

export function chip(label, tone) {
  return html`<span class="chip chip-${tone}">${label}</span>`;
}

// Several facts in one message: each stays whole, and the line breaks
// between facts, never inside one.
export function facts(text) {
  return html`<span class="pairs">${String(text).split(' · ').map((x) => html`<span>${x}</span>`)}</span>`;
}

// `action` is what to do next (a button), when there is something to do.
export function emptyState(text, action = '') {
  return html`<div class="empty"><p>${text}</p>${action}</div>`;
}

// A page of short tables (the Setup lists) gets one search of its own once
// it has 8 rows: what is typed hides the rows without it. Returns what to
// call after a table is drawn again.
export function rowsFind(el) {
  const box = el.insertBefore(document.createElement('label'), el.firstChild);
  box.className = 'field find-box';
  const find = box.appendChild(document.createElement('input'));
  find.type = 'search';
  find.placeholder = t('hrr.search');
  find.setAttribute('aria-label', find.placeholder);
  const narrow = () => {
    const rows = [...el.querySelectorAll('tbody tr')];
    const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
    box.hidden = rows.length < 8;
    for (const tr of rows) tr.hidden = !words.every((w) => tr.textContent.toLowerCase().includes(w));
  };
  find.addEventListener('input', narrow);
  narrow();
  return narrow;
}

// `retry` adds "Try again", which draws the page afresh (see the router).
export function errorBox(text, retry) {
  return html`<div class="alert" role="alert"><span>${text}</span>${retry ? html`<button type="button" class="btn btn-small" data-retry>${t('common.retry')}</button>` : ''}</div>`;
}

export function staleNotice(cachedAt) {
  if (!cachedAt) return '';
  return html`<p class="stale" role="status">${t('state.cached', { time: dateShortTime(new Date(cachedAt).toISOString()) })}</p>`;
}

// Loads data for a view so that only the newest request may draw: a slow
// old reply can't overwrite a newer one. While loading, the old content
// stays and the region is marked busy.
export function latestOnly(region) {
  let seq = 0;
  return async (load, draw, fail) => {
    const mine = ++seq;
    region.setAttribute('aria-busy', 'true');
    try {
      const result = await load();
      if (mine === seq) draw(result);
    } catch (err) {
      if (mine === seq) fail(err);
    } finally {
      if (mine === seq) region.removeAttribute('aria-busy');
    }
  };
}
