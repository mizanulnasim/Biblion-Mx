// A figure as it shows on Home and the Dashboard: a link to what is behind
// it, and today's sales set against another day's.

import { html } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { dateShort, money } from '../core/format.js';

export const day = (date) => dateShort(`${date}T06:00:00Z`);

// A figure as a link, with what it is and a line under it.
export function stat(label, value, href, note = '') {
  return html`<li><a class="tile stat" href="#${href}"><span class="tile-text">${label}</span>
    <span class="stat-value">${value}</span>${note ? html`<span class="tile-text">${note}</span>` : ''}</a></li>`;
}

// "Tk 1,200 more than Sat 21 Nov" / "less" / "no shift that day".
export function against(today, other) {
  if (other.amount === null) return t('dash.no_shift_on', { date: day(other.date) });
  if (today.amount === null) return t('dash.was', { amount: money(other.amount), date: day(other.date) });
  const diff = today.amount - other.amount;
  return t(diff >= 0 ? 'dash.more_than' : 'dash.less_than', { amount: money(Math.abs(diff)), date: day(other.date) });
}
