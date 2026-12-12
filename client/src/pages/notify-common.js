// A notification as a list item: its words, when, and what closed it.
// Used on Home and on the notifications page.

import { html } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { chip } from '../ui/feedback.js';
import { clock, dateShort, dateShortTime, monthLabel, money, timeOf } from '../core/format.js';
import { kindLabel } from './money-common.js';
import { TIME } from '../../../shared/lib/clock.js';
import { MARKED, mark } from '../ui/types.js';

// The colour family of a notification's part of the app (System has none).
export const AREA_FAMILY = { accounts: 'money', books: 'stock', cafe: 'stock', hr: 'staff', tasks: 'tasks', events: 'events', core: 'other' };
// A part's own icon, where its family's is another part's.
export const AREA_ICON = { cafe: 'cup' };
export const areaMark = (area) => mark(AREA_FAMILY[area], AREA_ICON[area]);

// A stored message's words: dates, amounts, months, money kinds and times
// of day (stored "18:30") in the person's language.
export function messageText(text) {
  const params = {};
  for (const [k, v] of Object.entries(text.p || {})) {
    if (v && typeof v === 'object') {
      if ('d' in v) params[k] = dateShort(`${v.d}T06:00:00Z`);
      else if ('m' in v) params[k] = money(v.m);
      else if ('mo' in v) params[k] = v.mo ? monthLabel(v.mo) : '';
      else params[k] = kindLabel(v.k);
    } else {
      params[k] = TIME.test(v) ? clock(v) : v;
    }
  }
  return t(text.t, params);
}

// actions: the buttons after it (Home: dismiss; the page: read, dismiss).
// dayShown: under its day's heading, only the time is said.
export function notificationItem(n, actions, dayShown) {
  // Unread: its words in bold.
  const words = n.read ? messageText(n.text) : html`<strong>${messageText(n.text)}</strong>`;
  return html`<li class="notify-item">
    <span style="${MARKED}">${areaMark(n.area)}<span class="notify-text">${n.priority === 'urgent' ? html`${chip(t('ntf.urgent'), 'danger')} ` : ''}${n.link ? html`<a href="#${n.link}" data-act="seen" data-id="${n.id}">${words}</a>` : words}
      <span class="muted pairs"><span>${dayShown ? timeOf(n.at) : dateShortTime(n.at)}</span>${n.done ? html`<span>${messageText(n.done)}</span>` : ''}</span></span></span>
    <span class="check-actions">${actions}</span>
  </li>`;
}
