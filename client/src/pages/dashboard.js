// The Dashboard: what waits for this person, then the shop's figures. Every
// figure opens what is behind it (the day's or month's report, the money
// list, Today's team, the tasks …). The weekday chart is one series in the
// accent colour, each bar labelled on hover, with the same figures as a
// table below it.

import { html, on, render } from '../ui/html.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText, tapWrite } from '../ui/form.js';
import { t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { count, dateShortTime, money, monthLabel } from '../core/format.js';
import { kindLabel } from './money-common.js';
import { messageText } from './notify-common.js';
import { against, day, stat } from './figure-common.js';
import { MARKED, familyTypes, mark, onTypes, typedRows } from '../ui/types.js';
import { LIST_SORTS } from '../../../shared/lists/order.js';

const WEEKDAY = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
function weekdayChart(rows) {
  const top = Math.max(...rows.map((r) => r.average), 1);
  return html`<figure class="bars" aria-label="${t('dash.by_weekday')}">
    ${rows.map((r) => html`<div class="bar-col" title="${t(WEEKDAY[r.day])}: ${money(r.average)}">
      <span class="bar" style="height: ${Math.round((r.average / top) * 100)}%"></span><span class="bar-label">${t(WEEKDAY[r.day])}</span></div>`)}
  </figure>
  <details><summary>${t('dash.as_table')}</summary><table class="report-grid">
    <thead><tr><th>${t('dash.weekday')}</th><th class="num">${t('dash.average')}</th><th class="num">${t('dash.days')}</th></tr></thead>
    <tbody>${rows.map((r) => html`<tr><td data-label="${t('dash.weekday')}">${t(WEEKDAY[r.day])}</td>
      <td class="num" data-label="${t('dash.average')}">${money(r.average)}</td><td class="num" data-label="${t('dash.days')}">${count(r.days)}</td></tr>`)}</tbody></table></details>`;
}

// The nightly check's last findings, each opening what it is about, with
// a button for each type of finding.
function checksView(c) {
  const found = typedRows('dash-checks', c ? c.items : [], { types: familyTypes() });
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('chk.title')}</h2>
    <button type="button" class="btn btn-small" data-act="check">${t('chk.run')}</button></div>
    ${!c ? emptyState(t('chk.never')) : html`<p class="muted">${t('chk.ran', { time: dateShortTime(c.ran_at) })}</p>
      ${c.items.length ? html`${found.bar}<ul class="home-lines">${found.rows.map((i) => html`<li style="${MARKED}">${mark(i.type)}${i.link ? html`<a href="#${i.link}">${messageText({ t: i.code, p: i.params })}</a>` : messageText({ t: i.code, p: i.params })}</li>`)}</ul>` : html`<p>${t('chk.clean')}</p>`}`}</section>`;
}

function view(d, checks) {
  const s = d.sales;
  const m = d.money;
  const monthHref = `/reports?report=monthly&month=${s.month.key}`;
  // What waits, by type and in the order chosen (most urgent first).
  const waiting = typedRows('dash-waiting', d.waiting, { types: familyTypes(), sorts: LIST_SORTS.waiting });
  return html`
    <section class="panel"><h2 class="section-title">${t('dash.waiting', { count: d.waiting.length })}</h2>
      ${d.waiting.length ? html`${waiting.bar}<ul class="home-lines">${waiting.rows.map((w) => html`<li style="${MARKED}">${mark(w.type)}<a href="#${w.link}">${messageText(w.text)}</a></li>`)}</ul>` : emptyState(t('dash.nothing_waiting'))}</section>
    ${checksView(checks)}
    <section class="panel"><h2 class="section-title">${t('dash.sales')}</h2><ul class="tiles">
      ${stat(t('dash.sales_today'), s.today.amount === null ? t('dash.no_shift') : money(s.today.amount), `/reports?report=daily&date=${d.today}`, against(s.today, s.last_week), 'cash')}
      ${stat(t('dash.same_day_last_month'), s.last_month.amount === null ? '—' : money(s.last_month.amount), `/reports?report=daily&date=${s.last_month.date}`, day(s.last_month.date), 'cash')}
      ${stat(t('dash.month_so_far', { month: monthLabel(s.month.key) }), money(s.month.total), monthHref, s.month.projected === null ? '' : t('dash.projected', { amount: money(s.month.projected) }), 'daily')}
      ${stat(t('dash.books_month'), money(s.month.books), monthHref, '', 'book', 'stock')}
      ${stat(t('dash.cafe_month'), money(s.month.cafe), monthHref, '', 'cup', 'stock')}
    </ul><h3 class="subhead">${t('dash.by_weekday')}</h3>${s.weekdays.some((w) => w.days) ? weekdayChart(s.weekdays) : emptyState(t('dash.no_shifts'))}</section>
    <section class="panel"><h2 class="section-title">${t('dash.money')}</h2><ul class="tiles">
      ${stat(t('dash.on_hand'), money(m.on_hand), '/money', m.accounts.filter((a) => a.balance).map((a) => `${a.name} ${money(a.balance)}`).join(' · '), 'money')}
      ${stat(t('dash.owed'), money(m.owed), '/reports?report=payables', '', 'clock')}
      ${stat(t('dash.ahead', { days: m.ahead.days }), money(m.ahead.left), '/reports?report=tracker', t('dash.ahead_note', { due: money(m.ahead.due) }), 'daily')}
    </ul>
    <h3 class="subhead">${t('dash.went')}</h3>
    ${m.went.length ? html`<dl class="slip">${m.went.map((w) => html`<dt>${w.name || t('dash.other')}</dt><dd>${money(w.amount)}</dd>`)}</dl>` : emptyState(t('dash.nothing_spent'))}</section>
    <section class="panel"><h2 class="section-title">${t('dash.people_tasks')}</h2><ul class="tiles">
      ${stat(t('dash.staff_today'), t('dash.staff_in', { in: d.staff.in, count: d.staff.today }), '/team', t('dash.staff_tomorrow', { count: d.staff.tomorrow }), 'badge', 'staff')}
      ${stat(t('dash.tasks'), t('dash.tasks_open', { open: d.tasks.open, total: d.tasks.total }), '/tasks', d.tasks.to_check ? t('home.tasks_to_check', { count: d.tasks.to_check }) : '', 'check', 'tasks')}
      ${stat(t('dash.last_night', { date: day(d.last_night.date) }), t(d.last_night.closed ? 'team.closed' : 'team.open'), '/closing',
    !d.last_night.shift ? t('dash.no_shift') : d.last_night.short_over ? t(d.last_night.short_over < 0 ? 'dash.short' : 'dash.over', { amount: money(Math.abs(d.last_night.short_over)) }) : t('dash.drawer_right'), 'lock')}
    </ul></section>
    <section class="panel"><h2 class="section-title">${t('dash.to_order')}</h2>
      ${d.to_order.cafe.length || d.to_order.books.length ? html`<ul class="waiting-list">
        ${d.to_order.cafe.map((c) => html`<li class="check-item"><a href="#/cafe/orders">${c.name}</a>
          <span class="muted">${t('dash.days_left', { count: c.lasts, qty: c.on_hand, unit: c.unit })} · ${t(c.rate.t, c.rate.p)}</span></li>`)}
        ${d.to_order.books.map((b) => html`<li class="check-item"><a href="#/books/reqs">${b.title}</a>
          <span class="muted">${t('dash.from_publisher', { name: b.publisher })} · ${t('books.forecast_line', { rate: t(b.rate.t, b.rate.p), days: b.lasts, date: day(b.order_by) })}</span></li>`)}</ul>`
    : emptyState(t('dash.nothing_to_order'))}</section>
    <section class="panel"><h2 class="section-title">${t('dash.best_books')}</h2>
      ${d.books.length ? html`<ul class="waiting-list">${d.books.map((b) => html`<li class="check-item"><a href="#/books">${b.title}</a>
        <span class="muted">${t('dash.sold', { count: b.qty, amount: money(b.amount) })}</span></li>`)}</ul>` : emptyState(t('dash.no_sales'))}</section>
    ${d.made_final.length ? html`<section class="panel"><h2 class="section-title">${t('dash.made_final')}</h2><ul class="waiting-list">
      ${d.made_final.map((e) => html`<li class="check-item"><a href="#/money">${kindLabel(e.kind)} · ${money(e.amount)}</a><span class="muted">${t('money.by_name', { name: e.name })}</span></li>`)}</ul></section>` : ''}`;
}

export const dashboardPage = {
  path: '/dashboard',
  title: 'nav.dashboard',
  perm: 'acc.view_all',
  mount(el) {
    let got = null;
    const draw = () => render(el, view(got[0].data, got[1].data));
    const load = async () => {
      try {
        got = await Promise.all([read('dashboard.get'), read('checks.view')]);
        draw();
      } catch (err) {
        render(el, errorBox(errorText(err), true));
      }
    };
    render(el, html`<div aria-busy="true"></div>`);
    load();
    const offMoney = onArea('money', load);
    const offHr = onArea('hr', load);
    const offTypes = onTypes(el, draw);
    const offClick = on(el, 'click', {
      check: (e, btn) => tapWrite(btn, () => write('checks.run', {}), load, t('chk.running')),
    });
    return () => {
      offMoney();
      offHr();
      offTypes();
      offClick();
    };
  },
};
