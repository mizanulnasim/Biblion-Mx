// Home: a greeting, what waits for this person (entries to approve, their
// own entries waiting for a shareholder, anything saved on this phone), and
// their shortcuts. People with a staff record punch in and out here, and
// managers see attendance checks waiting for them. Each person can hide
// parts of it, and the punch buttons, in My settings.

import { html, on, render } from '../ui/html.js';
import { errorBox } from '../ui/feedback.js';
import { errorText, tapWrite } from '../ui/form.js';
import { read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { dateShortTime, money, monthLabel } from '../core/format.js';
import { details, kindLabel, reasonTexts } from './money-common.js';
import { openEntry } from './money-entry.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { can, device, getState, subscribe } from '../core/state.js';
import { dateShort, partOfDay } from '../core/format.js';
import { menuFor, usualPlaces } from './nav.js';
import { punchCard, startPunch } from './attendance-common.js';
import { loadUnsent, taskActions, taskItem } from './tasks.js';
import { notificationItem } from './notify-common.js';

const GREETINGS = { morning: 'home.greeting_morning', afternoon: 'home.greeting_afternoon', evening: 'home.greeting_evening' };

// Entries waiting for a shareholder, with why each waits.
function waitingView(home) {
  if (!home) return '';
  if (home.error) return errorBox(home.error);
  return html`
    ${home.waiting.length ? html`<section class="panel waiting">
      <h3 class="section-title">${t('home.waiting_for_you', { count: home.waiting.length })}</h3>
      <ul class="waiting-list">${home.waiting.map((e) => html`<li>
        <button type="button" class="waiting-item" data-act="open" data-id="${e.id}">
          <span class="waiting-main"><strong>${kindLabel(e.kind)} · ${money(e.amount)}</strong> <span class="muted">${details(e)}</span></span>
          <span class="muted">${t('money.by_at', { name: e.entered_by_name, time: dateShortTime(e.created_at) })}</span>
          <span class="waiting-why">${reasonTexts(e.wait_reasons).join(' · ')}</span>
        </button></li>`)}</ul>
    </section>` : ''}
    ${home.today && !home.today.shift ? html`<a class="notice notice-warn" href="#/daily">${icon('daily')}<span>${t('home.shift_todo')}</span></a>` : ''}
    ${home.today && home.today.shift && !home.today.closed ? html`<a class="notice" href="#/closing">${icon('lock')}<span>${t('home.close_todo')}</span></a>` : ''}
    ${home.mine_waiting ? html`<a class="notice" href="#/money?state=waiting">${icon('money')}
      <span>${t('home.mine_waiting', { count: home.mine_waiting })}</span></a>` : ''}`;
}

// Unread notifications, each until it is read or dismissed.
function notificationsView(list) {
  if (!list || !list.length) return '';
  return html`<ul class="notify-list">${list.map((n) => notificationItem(n, html`<button type="button" class="btn btn-small" data-act="dismiss" data-id="${n.id}">${t('msg.dismiss')}</button>`))}</ul>`;
}

// shows(part): whether the person keeps that part of Home (My settings).
function attendanceView(att, shows, punch) {
  if (!att) return '';
  if (att.error) return errorBox(att.error);
  return html`${shows('notifications') ? notificationsView(att.notifications) : ''}${punch && att.staff && att.day ? punchCard(att) : ''}
    ${shows('waiting') ? waitingNotices(att) : ''}
    ${shows('start') && att.start ? html`<a class="notice" href="#/start">${icon('check')}<span>${t('home.start_left', { count: att.start })}</span></a>` : ''}`;
}

// What waits for the person in the people, books and shareholder parts.
function waitingNotices(att) {
  return html`${(att.probations || []).map((p) => html`<a class="notice notice-warn" href="#/staff/one?id=${p.id}">${icon('badge')}<span>${t('home.probation', { name: p.name, date: dateShort(p.end) })}</span></a>`)}
    ${(att.bookings || []).map((b) => html`<a class="notice" href="#/events">${icon('daily')}<span>${t('home.booking', { title: b.title, date: dateShort(b.date), start: b.start, end: b.end })}</span></a>`)}
    ${att.checks ? html`<a class="notice notice-warn" href="#/attendance">${icon('clock')}<span>${t('home.attendance_checks', { count: att.checks })}</span></a>` : ''}
    ${att.rota ? html`<a class="notice notice-warn" href="#/rota">${icon('daily')}<span>${t('home.rota_waiting', { count: att.rota })}</span></a>` : ''}
    ${att.leave ? html`<a class="notice notice-warn" href="#/leave">${icon('badge')}<span>${t('home.leave_waiting', { count: att.leave })}</span></a>` : ''}
    ${att.tasks ? html`<a class="notice notice-warn" href="#/tasks">${icon('check')}<span>${t('home.tasks_to_check', { count: att.tasks })}</span></a>` : ''}
    ${att.reviews ? html`<a class="notice notice-warn" href="#/reviews">${icon('badge')}<span>${t('home.reviews_waiting', { count: att.reviews })}</span></a>` : ''}
    ${att.salary ? html`<a class="notice notice-warn" href="#/payroll">${icon('money')}<span>${t('home.salary_overdue', { count: att.salary })}</span></a>` : ''}
    ${att.details ? html`<a class="notice notice-warn" href="#/staff/changes">${icon('badge')}<span>${t('home.details_waiting', { count: att.details })}</span></a>` : ''}
    ${att.to_order && att.to_order.cafe ? html`<a class="notice notice-warn" href="#/cafe/orders">${icon('cup')}<span>${t('home.cafe_to_order', { count: att.to_order.cafe })}</span></a>` : ''}
    ${att.to_order && att.to_order.books ? html`<a class="notice notice-warn" href="#/books/reqs">${icon('book')}<span>${t('home.books_to_order', { count: att.to_order.books })}</span></a>` : ''}
    ${att.opening_stock ? html`<a class="notice notice-warn" href="#/books/stocktake">${icon('book')}<span>${t('home.opening_stock')}</span></a>` : ''}
    ${(att.publishers || []).map((x) => {
    const text = html`${icon('truck')}<span>${t('home.publisher_overdue', { name: x.name, since: dateShort(`${x.since}T06:00:00Z`), amount: money(x.owed) })}</span>`;
    // Managers are told but can't open the tracker.
    return can('acc.view_all') ? html`<a class="notice notice-warn" href="#/reports?report=${x.kind === 'vendor' ? 'vendor_tracker' : 'tracker'}">${text}</a>` : html`<p class="notice notice-warn">${text}</p>`;
  })}
    ${(att.over_limit || []).map((x) => html`<p class="notice notice-warn">${icon('truck')}<span>${t('home.over_limit', { name: x.name, owed: money(x.owed), limit: money(x.limit) })}</span></p>`)}
    ${att.profit_overdue ? html`<a class="notice notice-warn" href="#/shareholders">${icon('money')}<span>${t('home.profit_overdue', { amount: money(att.profit_overdue) })}</span></a>` : ''}
    ${att.docs ? html`
      ${att.docs.pinned.map((d) => html`<a class="notice ${d.read ? '' : 'notice-warn'}" href="#/notices">${icon('log')}<span><strong>${d.title}</strong></span></a>`)}
      ${att.docs.unread ? html`<a class="notice" href="#/notices">${icon('log')}<span>${t('home.unread', { count: att.docs.unread })}</span></a>` : ''}
      ${att.docs.to_ack ? html`<a class="notice notice-warn" href="#/notices">${icon('check')}<span>${t('home.to_ack', { count: att.docs.to_ack })}</span></a>` : ''}` : ''}`;
}

// Biblion Stars: this month's top three and the person's own place.
const TIER = { gold: 'stars.tier.gold', silver: 'stars.tier.silver', bronze: 'stars.tier.bronze' };
function starsView(stars) {
  if (!stars || (!stars.top.length && !stars.me)) return '';
  return html`<a class="panel stars-card" href="#/stars">
    <h3 class="section-title">${icon('star')} ${t('stars.home_title', { month: monthLabel(stars.month) })}</h3>
    <ol class="stars-top">${stars.top.map((r) => html`<li><strong>${r.name}</strong> <span class="muted">${t('stars.points', { count: r.total })}</span>${r.tier ? html` <span class="tier tier-${r.tier}">${t(TIER[r.tier])}</span>` : ''}</li>`)}</ol>
    ${stars.me ? html`<p class="muted">${stars.me.total ? t('stars.you', { rank: stars.me.rank, count: stars.me.total }) : t('stars.you_none')}</p>` : ''}</a>`;
}

// The places this person uses most, hidden on this device with a tap.
function placesView(level) {
  const places = usualPlaces(can, level, device.get('visits') || {});
  return places.length ? html`<section class="panel places"><div class="panel-head"><h3 class="section-title">${t('home.places')}</h3>
    <button type="button" class="btn btn-small" data-act="hide-places">${t('home.places_hide')}</button></div>
    <ul class="place-links">${places.map((item) => html`<li><a class="btn" href="#${item.path}">${icon(item.icon)}<span>${t(item.title)}</span></a></li>`)}</ul></section>` : '';
}

// The person's open tasks up to today.
function tasksView(tasks) {
  if (!tasks) return '';
  if (tasks.error) return errorBox(tasks.error);
  const due = tasks.items.filter((x) => x.status === 'open' && x.due_date <= tasks.today);
  return due.length ? html`<section class="panel"><h3 class="section-title">${t('home.my_tasks', { count: due.length })}</h3>
    <ul class="waiting-list">${due.map((x) => taskItem(x, { mine: true }))}</ul>
    <a href="#/tasks">${t('home.all_tasks')}</a></section>` : '';
}

function view(state, home, att, tasks) {
  const now = Date.now();
  const shows = (part) => !(state.meta.settings['home.hidden'] || []).includes(part);
  return html`
    <section class="hero">
      <p class="hero-date">${dateShort(new Date(now).toISOString())}</p>
      <h2 class="hero-title">${t(GREETINGS[partOfDay(now)], { name: state.meta.user.display_name })}</h2>
    </section>
    ${att && !att.error ? starsView(att.stars) : ''}
    ${device.get('placesHidden') ? '' : placesView(state.meta.user.level)}
    ${attendanceView(att, shows, state.meta.settings['attendance.home_controls'] !== false)}
    ${shows('tasks') ? tasksView(tasks) : ''}
    ${shows('waiting') ? waitingView(home) : ''}
    ${state.queued || state.attention ? html`
      <a class="notice ${state.attention ? 'notice-warn' : ''}" href="#/saved">
        ${icon('phone')}
        <span>${state.attention ? t('home.saved_attention', { count: state.attention }) : t('home.saved_waiting', { count: state.queued })}</span>
      </a>` : ''}
    ${shows('shortcuts') ? menuFor(can, state.meta.user.level).map((g) => {
      const mine = g.items.filter((item) => item.path !== '/');
      return mine.length ? html`${g.label ? html`<h3 class="section-title">${t(g.label)}</h3>` : ''}
        <ul class="tiles">${mine.map((item) => html`
          <li><a class="tile" href="#${item.path}">${icon(item.icon)}<span class="tile-title">${t(item.title)}</span><span class="tile-text">${t(item.hint)}</span></a></li>`)}
        </ul>` : '';
    }) : ''}`;
}

export const homePage = {
  path: '/',
  title: 'nav.home',
  mount(el) {
    let home = null;
    let att = null;
    let tasks = null;
    const draw = () => render(el, view(getState(), home, att, tasks));
    const loadTasks = async () => {
      if (!can('self.staff')) return;
      try {
        await loadUnsent();
        tasks = (await read('tasks.mine')).data;
      } catch (err) {
        tasks = { error: errorText(err) };
      }
      draw();
    };
    // The punch card (for people with a staff record) and what waits for them.
    const loadAttendance = async () => {
      try {
        const [today, waiting] = await Promise.all([
          can('self.staff') ? read('attendance.today').then((r) => r.data) : {},
          read('people.waiting').then((r) => r.data),
        ]);
        att = { ...today, ...waiting };
      } catch (err) {
        att = { error: errorText(err) };
      }
      draw();
    };
    const load = async () => {
      if (!can('acc.entry')) return;
      try {
        home = (await read('home.get')).data;
      } catch (err) {
        home = { error: errorText(err) };
      }
      draw();
    };
    draw();
    load();
    loadAttendance();
    loadTasks();
    const unsubscribe = subscribe(draw);
    const offArea = onArea('money', load);
    const offHr = onArea('hr', () => {
      loadAttendance();
      loadTasks();
    });
    const offClick = on(el, 'click', {
      open: (e, btn) => openEntry(btn.dataset.id, load),
      // Opening a notification marks it read; the link does the rest.
      seen: (e, a) => write('notify.read', { id: a.dataset.id }).catch(() => {}),
      dismiss: (e, btn) => tapWrite(btn, () => write('notify.dismiss', { id: btn.dataset.id }), loadAttendance),
      punch: (e, btn) => startPunch(btn, loadAttendance),
      'hide-places': () => {
        device.set('placesHidden', true);
        draw();
        toast(t('home.places_hidden'));
      },
      ...taskActions((id) => tasks.items.find((x) => x.id === id), loadTasks),
    });
    return () => {
      unsubscribe();
      offArea();
      offHr();
      offClick();
    };
  },
};
