// A figure as it shows on Home and the Dashboard: a link to what is behind
// it, its kind's icon before its name, and today's sales set against
// another day's.

import { html } from '../ui/html.js';
import { t } from '../core/i18n.js';
import { dateShort, money } from '../core/format.js';
import { MARKED, mark } from '../ui/types.js';

export const day = (date) => dateShort(`${date}T06:00:00Z`);

// A figure as a link, with what it is and a line under it. glyph: the
// icon of its kind, in the colour of its part of the app.
export function stat(label, value, href, note, glyph, part = 'money') {
  return html`<li><a class="tile stat" href="#${href}"><span class="tile-text" style="${MARKED}">${mark(part, glyph)}<span>${label}</span></span>
    <span class="stat-value">${value}</span>${note ? html`<span class="tile-text">${note}</span>` : ''}</a></li>`;
}

// "Tk 1,200 more than Sat 21 Nov" / "less" / "no shift that day".
export function against(today, other) {
  if (other.amount === null) return t('dash.no_shift_on', { date: day(other.date) });
  if (today.amount === null) return t('dash.was', { amount: money(other.amount), date: day(other.date) });
  const diff = today.amount - other.amount;
  return t(diff >= 0 ? 'dash.more_than' : 'dash.less_than', { amount: money(Math.abs(diff)), date: day(other.date) });
}
