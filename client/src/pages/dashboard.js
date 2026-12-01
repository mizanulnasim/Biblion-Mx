// The Dashboard: what waits for this person, then the shop's figures. Every
// figure opens what is behind it (the day's or month's report, the money
// list, Today's team, the tasks …). The weekday chart is one series in the
// accent colour, each bar labelled on hover, with the same figures as a
// table below it.

import { html, on, render } from '../ui/html.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText, whileBusy } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { dateShort, dateShortTime, money, monthLabel } from '../core/format.js';
import { kindLabel } from './money-common.js';
import { messageText } from './notify-common.js';

const WEEKDAY = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
const day = (date) => dateShort(`${date}T06:00:00Z`);

// A figure as a link, with what it is and a line under it.
function stat(label, value, href, note = '') {
  return html`<li><a class="tile stat" href="#${href}"><span class="tile-text">${label}</span>
    <span class="stat-value">${value}</span>${note ? html`<span class="tile-text">${note}</span>` : ''}</a></li>`;
}

// "Tk 1,200 more than Sat 21 Nov" / "less" / "no shift that day".
function against(today, other) {
  if (other.amount === null) return t('dash.no_shift_on', { date: day(other.date) });
  if (today.amount === null) return t('dash.was', { amount: money(other.amount), date: day(other.date) });
  const diff = today.amount - other.amount;
  return t(diff >= 0 ? 'dash.more_than' : 'dash.less_than', { amount: money(Math.abs(diff)), date: day(other.date) });
}

function weekdayChart(rows) {
  const top = Math.max(...rows.map((r) => r.average), 1);
  return html`<figure class="bars" aria-label="${t('dash.by_weekday')}">
    ${rows.map((r) => html`<div class="bar-col" title="${t(WEEKDAY[r.day])}: ${money(r.average)}">
      <span class="bar" style="height: ${Math.round((r.average / top) * 100)}%"></span><span class="bar-label">${t(WEEKDAY[r.day])}</span></div>`)}
  </figure>
  <details><summary>${t('dash.as_table')}</summary><table class="report-grid">
    <thead><tr><th>${t('dash.weekday')}</th><th class="num">${t('dash.average')}</th><th class="num">${t('dash.days')}</th></tr></thead>
    <tbody>${rows.map((r) => html`<tr><td data-label="${t('dash.weekday')}">${t(WEEKDAY[r.day])}</td>
      <td class="num" data-label="${t('dash.average')}">${money(r.average)}</td><td class="num" data-label="${t('dash.days')}">${r.days}</td></tr>`)}</tbody></table></details>`;
}

// The nightly check's last findings, each opening what it is about.
function checksView(c) {
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('chk.title')}</h2>
    <button type="button" class="btn btn-small" data-act="check">${t('chk.run')}</button></div>
    ${!c ? emptyState(t('chk.never')) : html`<p class="muted">${t('chk.ran', { time: dateShortTime(c.ran_at) })}</p>
      ${c.items.length ? html`<ul class="notify-list">${c.items.map((i) => html`<li class="notify-item">${i.link ? html`<a href="#${i.link}">${messageText({ t: i.code, p: i.params })}</a>` : messageText({ t: i.code, p: i.params })}</li>`)}</ul>` : html`<p>${t('chk.clean')}</p>`}`}</section>`;
}

function view(d, checks) {
  const s = d.sales;
  const m = d.money;
  const monthHref = `/reports?report=monthly&month=${s.month.key}`;
  return html`
    <section class="panel"><h2 class="section-title">${t('dash.waiting', { count: d.waiting.length })}</h2>
      ${d.waiting.length ? html`<ul class="notify-list">${d.waiting.map((w) => html`<li class="notify-item"><a href="#${w.link}">${messageText(w.text)}</a></li>`)}</ul>` : emptyState(t('dash.nothing_waiting'))}</section>
    ${checksView(checks)}
    <section class="panel"><h2 class="section-title">${t('dash.sales')}</h2><ul class="tiles">
      ${stat(t('dash.sales_today'), s.today.amount === null ? t('dash.no_shift') : money(s.today.amount), `/reports?report=daily&date=${d.today}`, against(s.today, s.last_week))}
      ${stat(t('dash.same_day_last_month'), s.last_month.amount === null ? '—' : money(s.last_month.amount), `/reports?report=daily&date=${s.last_month.date}`, day(s.last_month.date))}
      ${stat(t('dash.month_so_far', { month: monthLabel(s.month.key) }), money(s.month.total), monthHref, s.month.projected === null ? '' : t('dash.projected', { amount: money(s.month.projected) }))}
      ${stat(t('dash.books_month'), money(s.month.books), monthHref)}
      ${stat(t('dash.cafe_month'), money(s.month.cafe), monthHref)}
    </ul><h3 class="section-title">${t('dash.by_weekday')}</h3>${s.weekdays.some((w) => w.days) ? weekdayChart(s.weekdays) : emptyState(t('dash.no_shifts'))}</section>
    <section class="panel"><h2 class="section-title">${t('dash.money')}</h2><ul class="tiles">
      ${stat(t('dash.on_hand'), money(m.on_hand), '/money', m.accounts.filter((a) => a.balance).map((a) => `${a.name} ${money(a.balance)}`).join(' · '))}
      ${stat(t('dash.owed'), money(m.owed), '/reports?report=payables')}
      ${stat(t('dash.ahead', { days: m.ahead.days }), money(m.ahead.left), '/reports?report=tracker', t('dash.ahead_note', { due: money(m.ahead.due) }))}
    </ul>
    <h3 class="section-title">${t('dash.went')}</h3>
    ${m.went.length ? html`<dl class="slip">${m.went.map((w) => html`<dt>${w.name || t('dash.other')}</dt><dd>${money(w.amount)}</dd>`)}</dl>` : emptyState(t('dash.nothing_spent'))}</section>
    <section class="panel"><h2 class="section-title">${t('dash.people_tasks')}</h2><ul class="tiles">
      ${stat(t('dash.staff_today'), t('dash.staff_in', { in: d.staff.in, count: d.staff.today }), '/team', t('dash.staff_tomorrow', { count: d.staff.tomorrow }))}
      ${stat(t('dash.tasks'), t('dash.tasks_open', { open: d.tasks.open, total: d.tasks.total }), '/tasks', d.tasks.to_check ? t('home.tasks_to_check', { count: d.tasks.to_check }) : '')}
      ${stat(t('dash.last_night', { date: day(d.last_night.date) }), t(d.last_night.closed ? 'team.closed' : 'team.open'), '/closing',
    !d.last_night.shift ? t('dash.no_shift') : d.last_night.short_over ? t(d.last_night.short_over < 0 ? 'dash.short' : 'dash.over', { amount: money(Math.abs(d.last_night.short_over)) }) : t('dash.drawer_right'))}
    </ul></section>
    <section class="panel"><h2 class="section-title">${t('dash.to_order')}</h2>
      ${d.to_order.cafe.length || d.to_order.books.length ? html`<ul class="waiting-list">
        ${d.to_order.cafe.map((c) => html`<li class="check-item"><a href="#/cafe/orders">${c.name}</a>
          <span class="muted">${t('dash.days_left', { count: c.lasts, qty: c.on_hand, unit: c.unit })} · ${t('cafe.fc.use', { daily: c.daily, unit: c.unit })}</span></li>`)}
        ${d.to_order.books.map((b) => html`<li class="check-item"><a href="#/books/reqs">${b.title}</a>
          <span class="muted">${b.publisher} · ${t('books.forecast_line', { weekly: b.weekly, days: b.lasts, date: day(b.order_by) })}</span></li>`)}</ul>`
    : emptyState(t('dash.nothing_to_order'))}</section>
    <section class="panel"><h2 class="section-title">${t('dash.best_books')}</h2>
      ${d.books.length ? html`<ul class="waiting-list">${d.books.map((b) => html`<li class="check-item"><a href="#/books">${b.title}</a>
        <span class="muted">${t('dash.sold', { count: b.qty, amount: money(b.amount) })}</span></li>`)}</ul>` : emptyState(t('dash.no_sales'))}</section>
    ${d.made_final.length ? html`<section class="panel"><h2 class="section-title">${t('dash.made_final')}</h2><ul class="waiting-list">
      ${d.made_final.map((e) => html`<li class="check-item"><a href="#/money">${kindLabel(e.kind)} · ${money(e.amount)}</a><span class="muted">${e.name}</span></li>`)}</ul></section>` : ''}`;
}

export const dashboardPage = {
  path: '/dashboard',
  title: 'nav.dashboard',
  perm: 'acc.view_all',
  mount(el) {
    const load = async () => {
      try {
        const [d, checks] = await Promise.all([read('dashboard.get'), read('checks.view')]);
        render(el, view(d.data, checks.data));
      } catch (err) {
        render(el, errorBox(errorText(err)));
      }
    };
    render(el, html`<div aria-busy="true"></div>`);
    load();
    const offMoney = onArea('money', load);
    const offHr = onArea('hr', load);
    const offClick = on(el, 'click', {
      check: (e, btn) => whileBusy(btn, t('chk.running'), async () => {
        if ((await write('checks.run', {})).status === 'saved') load();
      }),
    });
    return () => {
      offMoney();
      offHr();
      offClick();
    };
  },
};
