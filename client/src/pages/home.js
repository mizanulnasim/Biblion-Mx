// Home, by role (owner's choice, 2 Dec 2026). Announcements to read come
// first for everyone. Then, for anyone with a staff record, the punch card:
// its big button is the first button on the page. A shareholder then sees
// the shop now (figures that open what is behind them), how today is
// running, what waits for him and what is to pay, and the tasks. A manager:
// how today is running, today's work in order, what waits for her, the
// tasks. A staff member: his tasks, what is new, his star and leave left.
//
// One read (home.view) brings every block the person may see. The punch
// card and the person's tasks keep their own reads (attendance.today,
// tasks.mine): the phone keeps those two, so punching and tasks work with
// no connection.

import { html, on, render } from '../ui/html.js';
import { chip, errorBox, staleNotice } from '../ui/feedback.js';
import { errorText, tapWrite } from '../ui/form.js';
import { queueItems, read, write } from '../core/api.js';
import { onArea } from '../core/live.js';
import { clock, dateShort, dateShortTime, hours, money, monthLabel, today } from '../core/format.js';
import { dhakaDate } from '../../../shared/hr/attendance.js';
import { details, kindLabel, reasonTexts } from './money-common.js';
import { openEntry } from './money-entry.js';
import { icon, tiny } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { mostSaid, tips } from '../ui/tip.js';
import { t } from '../core/i18n.js';
import { can, getState, subscribe } from '../core/state.js';
import { dayFacts, openFix, planText, punchCard, startPunch } from './attendance-common.js';
import { loadUnsent, taskActions, taskItem } from './tasks-common.js';
import { taskUrgency } from '../../../shared/tasks/tasks.js';
import { areaMark, messageText } from './notify-common.js';
import { MARKED, chosen, familyTypes, mark, onTypes, typeBar } from '../ui/types.js';
import { against, day, stat } from './figure-common.js';

const GROUP = {
  cafe_orders: 'home.group.cafe_orders', attendance: 'home.group.attendance', leave: 'home.group.leave', rota: 'home.group.rota',
  details: 'home.group.details', claims: 'home.group.claims', deliveries: 'home.group.deliveries', events: 'home.group.events',
  salaries: 'home.group.salaries', advances: 'home.group.advances', hiring: 'home.group.hiring', emails: 'home.group.emails', stock: 'home.group.stock',
  tasks: 'home.group.tasks', reviews: 'home.group.reviews',
};
// The day's jobs: what each is called and the page that does it.
const WORK = {
  papers: ['home.work.papers', '/uploads'], cafe: ['home.work.cafe', '/cafe/count'], shift: ['home.work.shift', '/daily'], close: ['home.work.close', '/closing'],
};
// Cards shown before "more announcements": fewer above a punch card.
// Whoever may open To pay.
const PAYS = 'acc.staffpay|acc.vendor.pay|acc.publisher.pay|acc.expense|acc.shareholders';
const CARDS = 3;
const CARDS_WITH_PUNCH = 2;

const line = (text, href, tone = '') => (href
  ? html`<a class="notice ${tone}" href="#${href}"><span>${text}</span></a>`
  : html`<p class="notice ${tone}"><span>${text}</span></p>`);
// type: the line's colour family, whose icon it starts with (ui/types.js).
const row = (text, href, type) => html`<li style="${MARKED}">${mark(type)}${href ? html`<a href="#${href}">${text}</a>` : text}</li>`;

// An announcement to read: its first lines, the whole of it under "Read
// more" (opening it marks it read), then the button to acknowledge it.
function announcementCard(d, open) {
  return html`<li class="ann">
    <p class="ann-head"><strong>${d.title}</strong> <span class="muted">${dateShort(d.published_at)}</span></p>
    <details data-id="${d.id}" ${d.read ? '' : 'data-unread="1"'} ${open ? 'open' : ''}>
      <summary><span class="ann-preview">${d.body}</span><span class="ann-more">${t('home.ann_more')}</span><span class="ann-less">${t('common.close')}</span></summary>
      <div class="letter-text">${d.body}</div>
      ${d.needs_ack && !d.acked ? html`<p class="form-actions"><button type="button" class="btn" data-act="ack" data-id="${d.id}">${t('notices.ack')}</button></p>` : ''}
    </details>
  </li>`;
}

// shown: how many as cards. Those read already (kept on Home until a date)
// are a line each; tight (to keep the punch card on the first screen): the
// newest card, and one line for all the rest.
function announcementsView(list, count, shown, opened) {
  if (!list.length) return '';
  const tight = shown === 1;
  const cards = list.filter((d) => !d.read || (d.needs_ack && !d.acked) || opened.has(d.id)).slice(0, shown);
  const kept = tight ? [] : list.filter((d) => !cards.includes(d) && d.read && !(d.needs_ack && !d.acked));
  const rest = count - cards.length - kept.length;
  return html`${cards.length ? html`<ul class="ann-list">${cards.map((d) => announcementCard(d, opened.has(d.id)))}</ul>` : ''}
    ${kept.map((d) => line(html`<strong>${d.title}</strong>`, '/notices', 'ann-kept'))}
    ${rest > 0 ? html`<p class="home-more"><a href="#/notices">${t(shown < CARDS ? 'home.ann_rest' : 'home.ann_all', { count: shown < CARDS ? rest : count })}</a></p>` : ''}`;
}

// Under the punch buttons: today's shift (unless the card's own line is
// already it: no punch and nothing else to say of the day) and tomorrow's,
// who else works today, and a day left without a punch out.
function shiftLines(att, punch, slim) {
  if (!punch) return '';
  const underway = att.day.punches.length || dayFacts(att.day);
  return html`${slim ? '' : html`<p class="muted pairs">${underway ? html`<span>${t('home.shift_today', { plan: planText(att.day.plan) })}</span>` : ''}<span>${t('home.shift_tomorrow', { plan: planText(punch.tomorrow) })}</span></p>
      ${punch.with.length ? html`<p class="muted">${t('home.with_you', { names: punch.with.join(', ') })}</p>` : ''}`}
    ${punch.no_out ? html`<p class="punch-fix"><span>${t('home.no_out', { date: day(punch.no_out.date) })}</span>
      <button type="button" class="btn btn-small" data-act="fix">${t('home.fix')}</button></p>` : ''}`;
}

// To pay, at the vendors and publishers this person may pay; for someone
// who pays neither, their accounts.
function suppliersHref() {
  const kinds = ['vendor', 'publisher'].filter((who) => can(`acc.${who}.pay`));
  return kinds.length ? `/pay?who=${kinds.join(',')}` : '/suppliers';
}

function shopView(v) {
  const s = v.shop;
  const monthHref = `/reports?report=monthly&month=${s.month.key}`;
  const part = (label, amount, href) => (amount ? html`<li><a href="#${href}">${label}</a> <span>${money(amount)}</span></li>` : '');
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('home.shop_now')}</h2><a href="#/dashboard">${t('home.all_figures')}</a></div>
    <ul class="tiles">
      ${stat(t('dash.sales_today'), s.sales.today.amount === null ? t('dash.no_shift') : money(s.sales.today.amount), `/reports?report=daily&date=${v.today}`, against(s.sales.today, s.sales.last_week), 'cash')}
      ${stat(t('home.cash'), money(s.on_hand), '/money', '', 'money')}
      ${stat(t('dash.month_so_far', { month: monthLabel(s.month.key) }), money(s.month.total), monthHref, t('home.month_dates', { from: day(s.month.from), to: day(s.month.to) }), 'daily')}
      ${stat(t(s.profit < 0 ? 'home.loss_so_far' : 'home.profit_so_far'), money(Math.abs(s.profit)), monthHref, '', 'chart')}
      ${stat(t('home.we_owe'), money(s.owe.total), can(PAYS) ? '/pay' : '/suppliers', '', 'clock')}
    </ul>
    ${s.owe.total ? html`<ul class="owe-parts">${part(t('home.owe_suppliers'), s.owe.suppliers, suppliersHref())}${part(t('home.owe_salaries'), s.owe.salaries, '/pay?who=salary')}${part(t('paynow.who.food'), s.owe.food, '/pay?who=food')}${part(t('home.owe_claims'), s.owe.claims, '/pay?who=claim')}${part(t('paynow.who.shareholder'), s.owe.shareholders, '/pay?who=shareholder')}</ul>` : ''}
  </section>`;
}

function peopleLines(p) {
  const named = [['home.late', p.late], ['home.on_break', p.on_break], ['home.absent', p.absent], ['home.not_in', p.not_in]].filter(([, names]) => names.length);
  return html`<li style="${MARKED}">${mark('staff')}<span class="pairs"><a href="#/team">${t('home.in_now', { in: p.in, count: p.of })}</a>${named.map(([id, names]) => html`<span class="muted">${t(id, { names: names.join(', ') })}</span>`)}</span></li>`;
}

// Last night's closing: the amount only for those who see the money.
function nightLine(n) {
  const drawer = !n.shift ? t('dash.no_shift')
    : !n.drawer ? t('dash.drawer_right')
      : 'short_over' in n ? t(n.drawer < 0 ? 'dash.short' : 'dash.over', { amount: money(Math.abs(n.short_over)) })
        : t(n.drawer < 0 ? 'home.drawer_short' : 'home.drawer_over');
  return html`<li style="${MARKED}">${mark('money')}<span class="pairs"><span><a href="#/closing?date=${n.date}">${t('dash.last_night', { date: day(n.date) })}</a>: ${t(n.closed ? 'team.closed' : 'team.open')}</span><span>${drawer}</span></span></li>`;
}

function soFarLine(d) {
  const part = (done, yes, no, href) => html`<a href="#${href}">${t(done ? yes : no)}</a>`;
  return html`<li style="${MARKED}">${mark('money')}<span class="pairs"><span>${t('home.today_so_far')}: ${part(d.shift, 'home.shift_in', 'home.shift_not', '/daily')}</span>${d.cafe === null ? '' : part(d.cafe, 'home.cafe_counted', 'home.cafe_not', '/cafe/count')}${part(d.closed, 'home.day_closed', 'home.day_open', '/closing')}</span></li>`;
}

function runningView(r) {
  const rows = [
    r.people ? peopleLines(r.people) : '',
    r.last_night ? nightLine(r.last_night) : '',
    r.today ? soFarLine(r.today) : '',
    ...r.warnings.map((w) => html`<li class="is-warn" style="${MARKED}">${mark(w.type)}${w.link ? html`<a href="#${w.link}">${messageText(w.text)}</a>` : messageText(w.text)}</li>`),
    ...r.events.flatMap((e) => [row(t('home.event_today', { title: e.title, start: clock(e.start) }), `/shop-event?id=${e.id}`, 'events'), e.gate ? row(t('home.gate_today', { title: e.title }), `/gate?event=${e.id}`, 'events') : '']),
    ...r.bookings.map((b) => row(t('home.booking', { title: b.title, date: day(b.date), hours: hours(b.start, b.end) }), '/events', 'events')),
    r.bookings_week > r.bookings.length ? row(t('home.bookings_week', { count: r.bookings_week }), '/events', 'events') : '',
  ].filter(Boolean);
  return rows.length ? html`<section class="panel"><h2 class="section-title">${t('home.running')}</h2><ul class="home-lines">${rows}</ul></section>` : '';
}

// The day's jobs in order: each its state and the one button that opens it.
function workView(work) {
  if (!work.length) return '';
  const state = (w) => ('count' in w ? (w.count ? chip(t('home.n_waiting', { count: w.count }), 'warn') : chip(t('home.done'), 'ok')) : chip(t(w.done ? 'home.done' : 'home.not_yet'), w.done ? 'ok' : 'warn'));
  return html`<section class="panel"><h2 class="section-title">${t('home.work')}</h2>
    <ul class="home-lines">${work.map((w) => html`<li class="work-row"><span>${t(WORK[w.id][0])} ${state(w)}</span><a class="btn btn-small" href="#${WORK[w.id][1]}">${t('home.open')}</a></li>`)}</ul></section>`;
}

// Money entries that wait, a row each (owner's choice, 8 Dec 2026): what
// and how much, then where, who and the day (the time too, today). Why
// they wait is behind the heading's (i); a row with another reason has
// its own.
function entriesGroup(entries, count) {
  const more = count - entries.length;
  const whys = entries.map((e) => reasonTexts(e.wait_reasons).join(' · '));
  const common = mostSaid(whys);
  const [about, why] = common ? tips(common) : ['', ''];
  return html`<div><h3 class="subhead"><a href="#/money?state=waiting">${t('home.group_count', { name: t('home.group.money'), count })}</a>${about}</h3>${why}
    <ul class="home-lines">${entries.map((e, i) => html`<li class="tip-row">${mark(e.type, '', true)}
      <button type="button" class="waiting-item" data-act="open" data-id="${e.id}"><strong>${kindLabel(e.kind)} · ${money(e.amount)}</strong>
        <span class="muted">${[details(e), e.entered_by_name, dhakaDate(Date.parse(e.created_at)) === today() ? dateShortTime(e.created_at) : dateShort(e.created_at)].filter(Boolean).join(' · ')}</span></button>
      ${whys[i] && whys[i] !== common ? tips(whys[i]) : ''}</li>`)}
    ${more > 0 ? row(t('home.more', { count: more }), '/money?state=waiting', 'money') : ''}</ul></div>`;
}

// What waits for the person, by kind, with a button for each type that
// shows only its kinds; for those who pay, what is to pay.
// always: shown even when nothing waits (managers and shareholders).
function waitingView(v, always) {
  const w = v.waiting;
  const count = w.entries_count + w.groups.reduce((n, g) => n + g.count, 0);
  const pay = v.pay || {};
  const lines = [
    w.mine ? row(t('home.mine_waiting', { count: w.mine }), '/money?state=waiting', 'money') : '',
    pay.salaries ? row(t('home.salaries_to_pay', { count: pay.salaries.count, amount: money(pay.salaries.total) }), '/pay?who=salary', 'staff') : '',
    pay.bills ? row(t('home.bills_due', { count: pay.bills.count, amount: money(pay.bills.total) }), suppliersHref(), 'buying') : '',
    pay.month ? row(t('home.month_to_close', { month: monthLabel(pay.month) }), '/closing/month', 'money') : '',
  ].filter(Boolean);
  if (!always && !count && !lines.length) return '';
  const of = (type) => (w.entry_types[type] || 0) + w.groups.filter((g) => g.type === type).reduce((n, g) => n + g.count, 0);
  const types = familyTypes().map((x) => ({ ...x, count: of(x.id) })).filter((x) => x.count);
  const one = chosen('home-waiting').type;
  const shows = (type) => type === one || !types.some((x) => x.id === one);
  // The money entries of the type shown, and how many there are in all.
  const entries = w.entries.filter((e) => shows(e.type));
  const entryCount = types.some((x) => x.id === one) ? w.entry_types[one] || 0 : w.entries_count;
  return html`<section class="panel"><h2 class="section-title">${v.shop ? t('home.your_work') : t('home.waiting_for_you', { count })}</h2>
    ${v.shop && count ? html`<p class="muted">${t('home.waiting_for_you', { count })}</p>` : ''}
    ${count ? typeBar('home-waiting', { types, total: count }) : html`<p class="muted">${t('home.nothing_waiting')}</p>`}
    ${entries.length || entryCount ? entriesGroup(entries, entryCount) : ''}
    ${w.groups.filter((g) => shows(g.type)).map((g) => (g.items.length ? html`<div><h3 class="subhead"><a href="#${g.link}">${t('home.group_count', { name: t(GROUP[g.kind]), count: g.count })}</a></h3>
      <ul class="home-lines">${g.items.map((i) => row(messageText(i.text), i.link, g.type))}
        ${g.count > g.items.length ? row(t('home.more', { count: g.count - g.items.length }), g.link, g.type) : ''}</ul></div>`
    // A group the server sends only a count of (reviews) is one row.
    : html`<ul class="home-lines">${row(t('home.group_count', { name: t(GROUP[g.kind]), count: g.count }), g.link, g.type)}</ul>`))}
    ${lines.length ? html`<ul class="home-lines">${lines}</ul>` : ''}
  </section>`;
}

// The person's open tasks up to today, each with its one button: the most
// urgent five, then how many more (owner's choice, 8 Dec 2026). And the
// shop's tasks for those who see everyone's. Always there.
const HOME_TASKS = 5;
function tasksView(tasks, shop) {
  if (tasks && tasks.error) return errorBox(tasks.error);
  const due = tasks ? tasks.items.filter((x) => x.status === 'open' && x.due_date <= tasks.today).sort((a, b) => taskUrgency(b) - taskUrgency(a)) : [];
  const counts = shop ? [['home.shop_tasks_open', shop.open, '?show=open'], ['home.shop_tasks_overdue', shop.overdue, '?show=overdue'], ['home.shop_tasks_check', shop.to_check, '']] : [];
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('nav.tasks')}</h2><a href="#/tasks">${t('home.all_tasks')}</a></div>
    ${due.length ? html`<ul class="home-list">${due.slice(0, HOME_TASKS).map((x) => taskItem(x, { mine: true, brief: true }))}</ul>` : html`<p class="muted">${t('home.no_tasks')}</p>`}
    ${due.length > HOME_TASKS ? html`<ul class="home-lines">${row(t('home.more', { count: due.length - HOME_TASKS }), '/tasks', 'tasks')}</ul>` : ''}
    ${counts.length ? html`<p class="links">${counts.map(([id, count, show]) => html`<a href="#/tasks${show}">${t(id, { count })}</a>`)}</p>` : ''}
  </section>`;
}

// The newest unread notifications, a line each, and procedures to acknowledge.
function newsView(v) {
  const n = v.notifications;
  if (!n.count && !v.announcements.procedures) return '';
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('home.news')}</h2>
      ${n.count ? html`<a href="#/notifications">${t('home.see_all', { count: n.count })}</a>` : ''}</div>
    <ul class="home-lines">
      ${n.items.map((x) => html`<li style="${MARKED}">${areaMark(x.area)}${x.link ? html`<a href="#${x.link}" data-act="seen" data-id="${x.id}">${messageText(x.text)}</a>` : messageText(x.text)}</li>`)}
      ${v.announcements.procedures ? row(t('home.to_ack', { count: v.announcements.procedures }), '/procedures', 'staff') : ''}
    </ul></section>`;
}

// Leave left in half days, rounded down ("2½ days of leave left", owner's
// choice); the exact figure is on the leave page and in reports.
function leaveLeft(days) {
  const halves = Math.max(0, Math.floor(days * 2));
  return t('home.leave_left', { halves, whole: Math.floor(halves / 2), half: halves % 2 ? '½' : '' });
}

function mineLine(me) {
  if (!me) return '';
  return html`<nav class="links">
    ${me.star ? html`<a href="#/stars" style="${MARKED}">${tiny('star')}<span>${me.star.total ? t('stars.you', { rank: me.star.rank, count: me.star.total }) : t('stars.you_none')}</span></a>` : ''}
    <a href="#/leave">${leaveLeft(me.leave)}</a></nav>`;
}

function page(state, s) {
  const { view: v, att, tasks } = s;
  const level = state.meta.user.level;
  const punch = att && att.staff && att.day && state.meta.settings['attendance.home_controls'] !== false;
  const saved = state.queued || state.attention ? html`<a class="notice ${state.attention ? 'notice-warn' : ''}" href="#/saved">${icon('phone')}
    <span>${state.attention ? t('home.saved_attention', { count: state.attention }) : t('home.saved_waiting', { count: state.queued })}</span></a>` : '';
  const card = att && att.error ? errorBox(att.error) : punch ? punchCard(att, { unsent: s.unsent, thin: level === 2, extra: (slim) => shiftLines(att, v && v.punch, slim) }) : '';
  const taskBlock = can('tasks.view_all') || can('self.staff') ? tasksView(tasks, v && v.tasks) : '';
  if (!v) return html`${card}${saved}${s.error ? errorBox(s.error) : ''}${taskBlock}`;
  const top = html`${staleNotice(s.cachedAt)}${announcementsView(s.docs, v.announcements.count, punch ? (s.tight ? 1 : CARDS_WITH_PUNCH) : CARDS, s.opened)}${card}${saved}`;
  // The blocks a person may hide in My settings.
  const shows = (part) => !(state.meta.settings['home.hidden'] || []).includes(part);
  const start = v.start && shows('start') ? line(t('home.start_left', { count: v.start }), '/start') : '';
  const news = shows('notifications') ? newsView(v) : '';
  const waiting = shows('waiting') ? waitingView(v, level >= 2) : '';
  if (level >= 3) return html`${top}${v.shop ? shopView(v) : ''}${start}${runningView(v.running)}${news}${waiting}${taskBlock}`;
  if (level === 2) return html`${top}${start}${runningView(v.running)}${news}${workView(v.work)}${waiting}${taskBlock}`;
  return html`${top}${taskBlock}${workView(v.work)}${news}${runningView(v.running)}${waiting}${mineLine(v.me)}`;
}

export const homePage = {
  path: '/',
  title: 'nav.home',
  mount(el) {
    // opened: announcements opened here, which stay (and stay open) until
    // the person leaves Home. tight: one card only, so the punch card fits.
    const s = { view: null, cachedAt: null, error: '', docs: [], att: null, tasks: null, unsent: [], opened: new Set(), tight: false };
    let queued = getState().queued;
    const draw = () => {
      render(el, page(getState(), s));
      const card = el.querySelector('.punch-card');
      const bar = document.querySelector('.bottombar');
      const floor = bar && bar.offsetHeight ? bar.getBoundingClientRect().top : window.innerHeight;
      if (card && !s.tight && !s.opened.size && el.querySelectorAll('.ann, .ann-kept').length > 1 && card.getBoundingClientRect().bottom + window.scrollY > floor) {
        s.tight = true;
        draw();
      }
    };
    const loadView = async () => {
      try {
        const reply = await read('home.view');
        s.view = reply.data;
        s.cachedAt = reply.cachedAt;
        s.error = '';
        // An announcement opened here stays until the person leaves Home.
        const fresh = s.view.announcements.items;
        s.docs = [...fresh, ...s.docs.filter((d) => s.opened.has(d.id) && !fresh.some((x) => x.id === d.id))];
      } catch (err) {
        s.error = errorText(err);
      }
      draw();
    };
    const loadTasks = async () => {
      if (!can('self.staff') && getState().meta.user.level < 3) return;
      try {
        await loadUnsent();
        s.tasks = (await read('tasks.mine')).data;
      } catch (err) {
        s.tasks = { error: errorText(err) };
      }
      draw();
    };
    // The person's own day, and punches made here that wait to be sent.
    const loadPunch = async () => {
      if (!can('self.staff')) return;
      try {
        const [reply, items] = await Promise.all([read('attendance.today'), queueItems()]);
        s.att = reply.data;
        s.unsent = items.filter((i) => i.action === 'attendance.punch' && dhakaDate(Date.parse(i.payload.device_ts)) === today()).map((i) => ({ type: i.payload.type, at: Date.parse(i.payload.device_ts) }));
      } catch (err) {
        s.att = { error: errorText(err) };
      }
      draw();
    };
    const afterPunch = () => Promise.all([loadPunch(), loadView()]);
    draw();
    loadPunch();
    loadView();
    loadTasks();
    const unsubscribe = subscribe(() => {
      // Something saved on this phone was sent, or newly kept.
      if (getState().queued === queued) return draw();
      queued = getState().queued;
      loadTasks();
      return loadPunch();
    });
    const offs = [
      unsubscribe,
      onTypes(el, draw),
      onArea('money', loadView),
      onArea('hr', () => {
        loadPunch();
        loadView();
        loadTasks();
      }),
      ...['books', 'cafe', 'core', 'intake'].map((area) => onArea(area, loadView)),
      on(el, 'click', {
        open: (e, btn) => openEntry(btn.dataset.id, loadView),
        // Opening a notification marks it read; the link does the rest.
        seen: (e, a) => write('notify.read', { id: a.dataset.id }).catch(() => {}),
        punch: (e, btn) => startPunch(btn, afterPunch),
        fix: () => openFix({ date: s.view.punch.no_out.date, day: s.view.punch.no_out, type: 'out', onSaved: loadView }),
        ack: (e, btn) => tapWrite(btn, () => write('docs.mark', { id: btn.dataset.id, ack: true }), () => {
          toast(t('notices.acked_toast'));
          s.opened.delete(btn.dataset.id);
          s.docs = s.docs.filter((d) => d.id !== btn.dataset.id);
          return loadView();
        }),
        ...taskActions((id) => s.tasks.items.find((x) => x.id === id), loadTasks),
      }),
    ];
    // Opening an unread announcement marks it read, as on its own page.
    const onToggle = (e) => {
      const box = e.target;
      if (box.tagName !== 'DETAILS' || !box.dataset.id) return;
      if (!box.open) {
        s.opened.delete(box.dataset.id);
        return;
      }
      s.opened.add(box.dataset.id);
      if (!box.dataset.unread) return;
      delete box.dataset.unread;
      const doc = s.docs.find((d) => d.id === box.dataset.id);
      doc.read = true;
      write('docs.mark', { id: doc.id, ack: false }).catch(() => {});
    };
    el.addEventListener('toggle', onToggle, true);
    return () => {
      el.removeEventListener('toggle', onToggle, true);
      for (const off of offs) off();
    };
  },
};
