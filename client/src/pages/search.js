// Search everything: one box. Pages and settings are found on the phone as
// the person types (also offline); records come from the server
// (search.all) after a pause in typing, a kind at a time: up to five rows
// and "See all" in that kind's own list. What is typed stays in the
// address, so Back from a result returns to the same results. Under the
// empty box: the last searches that led somewhere, kept on this phone with
// the person's other copies (gone at sign-out). A kind where nothing
// matched exactly may come with names a small spelling mistake away.

import { html, on, render } from '../ui/html.js';
import { emptyState, errorBox, facts, latestOnly } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { localDigits, t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { can, getState } from '../core/state.js';
import { idbStore } from '../offline/idb.js';
import { keepInAddress } from '../core/router.js';
import { dateShort, money } from '../core/format.js';
import { SETTINGS, SETTING_AREAS } from '../../../shared/schema/settings.js';
import { findPages, finder } from './nav.js';
import { MARKED, choose, chosen, mark, onTypes, typeBar } from '../ui/types.js';
import { tips } from '../ui/tip.js';

// What a kind of record is called.
const KINDS = {
  staff: 'nav.staff', customers: 'nav.customers', books: 'nav.books', money: 'search.kind.money', suppliers: 'nav.suppliers',
  events: 'nav.shop_events', bookings: 'nav.events', registrations: 'search.kind.registrations', orders: 'nav.orders', tasks: 'nav.tasks',
  documents: 'nav.documents', notices: 'search.kind.notices', setup: 'search.kind.setup',
  repeating: 'nav.tasks_repeating', promotions: 'nav.promotions', deliveries: 'nav.deliveries', requisitions: 'nav.requisitions', stocktakes: 'nav.stocktake',
  cafe_items: 'nav.cafe_items', cafe_orders: 'nav.cafe_orders', loans: 'sh.loans', claims: 'nav.claims', leave: 'nav.leave', payslips: 'pay.payslip_list',
  reviews: 'nav.reviews', records: 'hr.tab_records', letters: 'nav.letters', applicants: 'nav.recruitment', hr_records: 'nav.hr_records', leaving: 'nav.leaving',
  users: 'nav.users',
};
// Each kind's colour (ui/types.js); notices, set-up lists and pages take
// the colour of "other". Its icon is its colour's, or its own section's
// where that is another (KIND_ICON).
const KIND_FAMILY = {
  money: 'money', loans: 'money', claims: 'money',
  suppliers: 'buying', orders: 'buying', deliveries: 'buying', requisitions: 'buying', cafe_orders: 'buying',
  staff: 'staff', leave: 'staff', payslips: 'staff', reviews: 'staff', records: 'staff', letters: 'staff', applicants: 'staff', hr_records: 'staff', leaving: 'staff', users: 'staff',
  customers: 'events', events: 'events', bookings: 'events', registrations: 'events', promotions: 'events',
  documents: 'indigo', tasks: 'tasks', repeating: 'tasks', books: 'stock', stocktakes: 'stock', cafe_items: 'stock',
};
const KIND_ICON = { customers: 'users', cafe_items: 'cup', cafe_orders: 'cup' };
// The server is asked after this pause in typing, from this many characters.
const PAUSE_MS = 350;
const MIN_TYPED = 2;
// Pages and settings shown; the rest of the settings are one tap away in Setup.
const PAGES = 8;
const SETTINGS_SHOWN = 5;
// Back within this time shows the same results without asking again.
const KEPT_MS = 120000;
let kept = { q: '', groups: [], at: 0 };
// The person's recent searches, with their copies of reads on this phone.
const RECENT = 8;
const phone = idbStore('cache');
const recentKey = () => `${getState().meta.user.id}|search.recent`;

// The settings whose name or explanation has every typed word, for those
// who may change them: each opens Setup with it found.
function findSettings(typed) {
  if (!typed) return [];
  const has = finder(typed);
  const mine = Object.values(SETTINGS).filter((s) => s.area && can(SETTING_AREAS[s.area].perm));
  // Those found by name first, then by their explanation.
  const named = mine.filter((s) => has(t(s.label)));
  const rest = mine.filter((s) => !named.includes(s) && has(`${t(s.label)} ${s.help ? t(s.help) : ''}`));
  return [...named, ...rest].map((s) => {
    const area = t(SETTING_AREAS[s.area].title);
    // Dated rates have no box of their own name: their section is opened.
    return { title: t(s.label), sub: t('search.in_setup', { area }), href: `#/setup?find=${encodeURIComponent(s.kind === 'rates' ? area : t(s.label))}` };
  });
}

// lead: the icon the rows start with, for a kind of record. The name has
// a line to itself, its facts beneath; what a page is for is behind an (i).
const row = (r, lead) => (r.about ? html`<li class="tip-row"><a href="${r.href}"><strong>${r.title}</strong></a>${tips(r.about)}</li>` : html`<li ${lead ? html`style="${MARKED}"` : ''}>${lead}<a href="${r.href}" style="display:block"><strong>${r.title}</strong>${r.sub ? html`<span class="muted">${facts(r.sub)}</span>` : ''}</a></li>`);
const count = (n, more) => `${localDigits(String(n))}${more ? '+' : ''}`;

function groupView(title, total, rows, more = '', lead = '') {
  return html`<section class="panel"><h2 class="section-title">${title} <span class="muted">${total}</span></h2>
    <ul class="setup-links found">${rows.map((r) => row(r, lead))}</ul>${more}</section>`;
}

function hereView(typed) {
  const pages = findPages(can, typed, t);
  const settings = findSettings(typed);
  if (!pages.length && !settings.length) return '';
  const rows = [
    ...pages.slice(0, PAGES).map((p) => ({ title: t(p.title), about: p.hint ? t(p.hint) : '', href: `#${p.path}` })),
    ...settings.slice(0, SETTINGS_SHOWN),
  ];
  return groupView(t('search.pages'), count(Math.min(pages.length, PAGES) + settings.length), rows, settings.length > SETTINGS_SHOWN
    ? html`<p class="panel-head"><a href="#/setup?find=${encodeURIComponent(typed)}">${t('search.see_all', { count: count(settings.length), list: t('nav.setup') })}</a></p>` : '');
}

function recentView(recent) {
  return html`<section class="panel"><div class="panel-head"><h2 class="section-title">${t('search.recent_title')}</h2>
      <button type="button" class="btn btn-small" data-act="clear">${t('search.clear')}</button></div>
    <ul class="setup-links found">${recent.map((q) => html`<li><a href="#/search?q=${encodeURIComponent(q)}">${q}</a></li>`)}</ul></section>`;
}

// A button for each kind found shows only that kind's box. Then the kinds
// with exact matches first; then those found only by a name close to what
// was typed, under a line that says so.
function recordsView(found, typed) {
  const one = chosen('search').type;
  const groups = found.some((g) => g.kind === one) ? found.filter((g) => g.kind === one) : found;
  const bar = typeBar('search', { types: found.map((g) => ({ id: g.kind, label: t(KINDS[g.kind]), family: KIND_FAMILY[g.kind], icon: KIND_ICON[g.kind], count: g.total })), total: found.reduce((n, g) => n + g.total, 0) });
  const view = (g) => {
    const name = t(KINDS[g.kind]);
    const rows = g.items.map((r) => ({
      title: r.title, href: `#${r.link}`,
      sub: [r.date ? dateShort(r.date) : '', r.amount ? money(r.amount) : '', r.sub].filter(Boolean).join(' · '),
    }));
    const all = g.all && g.total > g.items.length
      ? html`<p class="panel-head"><a href="#${g.all.link}${g.all.link.includes('?') ? '&' : '?'}q=${encodeURIComponent(typed)}">${t('search.see_all', { count: count(g.all.total, g.more), list: name })}</a></p>` : '';
    return groupView(name, count(g.total, g.more), rows, html`${all}${g.recent ? html`<p class="muted">${t('search.recent')}</p>` : ''}`, mark(KIND_FAMILY[g.kind], KIND_ICON[g.kind]));
  };
  const close = groups.filter((g) => g.close);
  return html`${bar}${groups.filter((g) => !g.close).map(view)}${close.length ? html`<p class="muted">${t('search.close')}</p>${close.map(view)}` : ''}`;
}

export const searchPage = {
  path: '/search',
  title: 'nav.search',
  mount(el, { query }) {
    render(el, html`<div class="list-bar"><label class="search find-box"><span class="sr-only">${t('search.all')}</span>
        <input type="search" value="${query.q || ''}" placeholder="${t('search.all')}" autocomplete="off"></label></div>
      <div class="search-recent"></div>
      <div class="search-here"></div>
      <div class="search-records" aria-live="polite"></div>`);
    const input = el.querySelector('input');
    const here = el.querySelector('.search-here');
    const records = el.querySelector('.search-records');
    const load = latestOnly(records);
    let timer = null;
    // What the records shown (or being fetched) were asked for.
    let asked = '';
    const typedNow = () => input.value.trim();
    // Recent searches show only while the box is empty.
    let recent = [];
    const recentBox = el.querySelector('.search-recent');
    const drawRecent = () => render(recentBox, !typedNow() && recent.length ? recentView(recent) : '');
    phone.get(recentKey()).then((copy) => {
      recent = copy ? copy.data : [];
      drawRecent();
    });
    // A search that led somewhere (a result or "See all" opened) is remembered.
    const onOpen = (e) => {
      const typed = typedNow();
      if (!e.target.closest('.search-here a, .search-records a') || typed.length < MIN_TYPED) return;
      recent = [typed, ...recent.filter((q) => q !== typed)].slice(0, RECENT);
      phone.put({ key: recentKey(), user_id: getState().meta.user.id, data: recent, saved_at: Date.now() });
    };
    el.addEventListener('click', onOpen);
    const offTypes = onTypes(records, () => render(records, found(kept.groups, kept.q)));
    const offClick = on(el, 'click', {
      clear: () => {
        recent = [];
        phone.remove(recentKey());
        drawRecent();
      },
    });
    // With nothing found on the phone either, the page says so.
    const found = (groups, typed) => (groups.length ? recordsView(groups, typed) : here.childElementCount ? '' : emptyState(t('search.none', { typed })));
    // Drawn in place of whatever was being fetched.
    const show = (view) => load(async () => view, (v) => render(records, v));
    const ask = (typed) => {
      if (typed === asked) return;
      asked = typed;
      // Another search starts with every kind; Back to the same one keeps the kind chosen.
      if (typed !== kept.q) choose('search', { type: '' });
      if (typed.length < MIN_TYPED) show('');
      else if (typed === kept.q && Date.now() - kept.at < KEPT_MS) show(found(kept.groups, typed));
      else if (!navigator.onLine) show(html`<p class="muted">${t('search.offline')}</p>`);
      else fromServer(typed);
    };
    const fromServer = (typed) => {
      render(records, html`<p class="muted" role="status">${t('search.searching')}</p>`);
      load(
        () => read('search.all', { q: typed }),
        ({ data }) => {
          kept = { q: typed, groups: data.groups, at: Date.now() };
          render(records, found(data.groups, typed));
        },
        (err) => {
          // Typed again, it is asked again.
          asked = '';
          render(records, err.code === 'NETWORK' ? html`<p class="muted">${t('search.offline')}</p>` : errorBox(errorText(err)));
        },
      );
    };
    const onInput = () => {
      const typed = typedNow();
      keepInAddress('q', typed);
      drawRecent();
      render(here, hereView(typed));
      clearTimeout(timer);
      timer = setTimeout(() => ask(typedNow()), PAUSE_MS);
    };
    input.addEventListener('input', onInput);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    // Opened with something typed (the top bar's box, or Back from a result).
    render(here, hereView(typedNow()));
    ask(typedNow());
    return () => {
      clearTimeout(timer);
      offClick();
      offTypes();
      el.removeEventListener('click', onOpen);
    };
  },
};
