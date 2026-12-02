// Search: for now the pages, tabs and Setup pages a person may open, found
// by name or by what they are for. Records come in a later step.

import { html, render } from '../ui/html.js';
import { emptyState } from '../ui/feedback.js';
import { t } from '../core/i18n.js';
import { can } from '../core/state.js';
import { findPages } from './nav.js';

export const searchPage = {
  path: '/search',
  title: 'nav.search',
  mount(el) {
    render(el, html`<div class="list-bar"><label class="search"><span class="sr-only">${t('nav.search')}</span>
        <input type="search" placeholder="${t('search.pages')}" autocomplete="off"></label></div>
      <p class="muted">${t('search.records')}</p>
      <div class="search-found" aria-live="polite"></div>`);
    const input = el.querySelector('input');
    input.addEventListener('input', () => {
      const found = findPages(can, input.value, t);
      render(el.querySelector('.search-found'), found.length
        ? html`<ul class="setup-links">${found.map((p) => html`<li><a href="#${p.path}"><strong>${t(p.title)}</strong></a> <span class="muted">${p.hint ? t(p.hint) : ''}</span></li>`)}</ul>`
        : input.value.trim() ? emptyState(t('list.no_match')) : '');
    });
    input.focus();
  },
};
