// The frame around every page: top bar (the page's title after its part's
// icon; search: a box on a computer, an
// icon on a phone; +, refresh, language, notifications and the connection
// dot with the number of entries saved on this phone), the menu of subjects
// (side bar on wide screens, a drawer on phones), a subject's tabs above
// the page, and the bottom bar on phones. A subject's icon is drawn in its
// part's colour; the open subject stands on a pale tint of that colour.

import { pageFind } from './find.js';
import { cameFrom, openedFromMenu, reloadPage } from '../core/router.js';
import { pathOf } from '../core/came-from.js';
import { html, on, render } from './html.js';
import { icon } from './icons.js';
import { holdDropped } from './files.js';
import { getLang, t } from '../core/i18n.js';
import { can, device, getState, subscribe } from '../core/state.js';
import { write } from '../core/api.js';
import { toast } from './toast.js';
import { roleById } from '../../../shared/schema/permissions.js';
import { addFor, bottomFor, linksUnder, parentOf, phoneTabs, signOf, subjectsFor } from '../pages/nav.js';

function connection(state) {
  const label = state.online
    ? t('shell.online')
    : t('shell.offline');
  return html`
    <a class="conn ${state.online ? 'is-online' : 'is-offline'}" href="#/saved" title="${label}">
      <span class="conn-dot" aria-hidden="true"></span>
      <span class="conn-label">${label}</span>
      ${state.queued ? html`<span class="badge">${t('shell.queued', { count: state.queued })}</span>` : ''}
    </a>`;
}

// A small menu (+, a subject's "More"): a button and what it opens.
function popView(cls, button, items) {
  return html`<div class="pop ${cls}">${button}<div class="pop-menu">${items}</div></div>`;
}

// What this person may add, from any page; nothing for someone with none.
function addView(cls, labelCls) {
  const items = addFor(can);
  return items.length ? popView('add', html`<button type="button" class="${cls}" data-pop aria-expanded="false" title="${t('shell.add')}">${icon('plus')}<span class="${labelCls}">${t('shell.add')}</span></button>`,
    items.map((item) => html`<a href="#${item.href}">${t(item.title)}</a>`)) : '';
}

const current = (on) => (on ? html`aria-current="page"` : '');
// The open subject in a menu: on a pale tint of its part's colour, or of
// the accent where it has none.
const atPage = (on, part) => (on ? html`${current(on)} style="background:color-mix(in srgb,var(--${part ? `type-${part}` : 'accent-text'}) 16%,var(--surface))"` : '');
// An icon's colour: its part's, or (plain) that of the writing.
const tone = (part, plain = '') => (part ? `color:var(--type-${part})` : plain);

function navView(path, state) {
  const user = state.meta.user;
  const role = roleById(user.role_id);
  const other = getLang() === 'en' ? 'bn' : 'en';
  const subject = (s) => {
    const lit = s.tabs.some((tab) => tab.path === path);
    return html`<li><a href="#${s.path}" class="nav-link ${lit ? 'is-current' : ''}" ${atPage(lit, s.part)}>${icon(s.icon, tone(s.part))}<span>${t(s.title)}</span></a></li>`;
  };
  return html`
    <div class="nav-head">
      <img class="nav-logo" src="assets/biblion-logo.png" alt="Biblion">
      <button class="icon-btn nav-close" data-act="close-menu" aria-label="${t('shell.close_menu')}">${icon('close')}</button>
    </div>
    <ul class="nav-list">${subjectsFor(can).map(subject)}</ul>
    <div class="nav-foot">
      <div class="nav-user">
        <span class="avatar" aria-hidden="true">${user.display_name.slice(0, 1).toUpperCase()}</span>
        <span><strong>${user.display_name}</strong><br><span class="muted">${role ? t(role.name) : ''}</span></span>
      </div>
      <div class="nav-own">
        <a href="#/me" class="nav-link ${path === '/me' ? 'is-current' : ''}" ${atPage(path === '/me')}>${icon('settings')}<span>${t('nav.me')}</span></a>
        <button class="nav-link nav-lang" data-act="lang" lang="${other}" title="${t('shell.lang_switch')}">${icon('globe')}<span>${other === 'bn' ? 'বাংলা' : 'English'}</span></button>
        <button class="nav-link" data-act="sign-out">${icon('signout')}<span>${t('shell.sign_out')}</span></button>
      </div>
    </div>`;
}

const TEXT = 'color:var(--text)';
function bottomView(path, level) {
  const { tasks, job } = bottomFor(can, level);
  const link = (to, glyph, title, part) => html`<a href="#${to}" class="bottom-link ${to === path ? 'is-current' : ''}" ${atPage(to === path, part)}>${icon(glyph, tone(part, TEXT))}<span>${t(title)}</span></a>`;
  return html`${link('/', 'home', 'nav.home')}${tasks ? link('/tasks', 'check', 'nav.tasks', 'tasks') : ''}${addView('bottom-link', '')}${job ? link(job.path, job.icon, job.title, job.part) : ''}
    <button class="bottom-link" data-act="open-menu">${icon('menu', TEXT)}<span>${t('shell.menu')}</span></button>`;
}

// A subject's tabs, for someone with two or more of them. On a phone the
// rest (pages/nav.js phoneTabs) open under "More", which carries the name
// of the tab shown when that is one of them. Four tabs on the strip may
// be wider than a phone: the strip then slides.
function tabsView(subject, path) {
  const { first, rest } = phoneTabs(subject.tabs);
  const here = rest.find((tab) => tab.path === path);
  const link = (tab) => html`<a href="#${tab.path}" class="tab-link ${tab.path === path ? 'is-current' : ''}" ${current(tab.path === path)}>${t(tab.tab || tab.title)}</a>`;
  return html`<nav class="subject-tabs" aria-label="${t(subject.title)}" style="${rest.length ? '' : 'overflow-x:auto;scrollbar-width:none'}">${first.map(link)}
    ${rest.length ? popView('tab-more', html`<button type="button" class="tab-link more-btn ${here ? 'is-current' : ''}" data-pop aria-expanded="false">${t(here ? here.tab || here.title : 'common.more')}</button>`, rest.map(link)) : ''}</nav>`;
}

// Files dragged over the app show "Drop to upload"; dropped anywhere, they
// open the upload page. (The upload page's own zone handles its drops.)
function dropAnywhere(app) {
  const layer = document.createElement('div');
  layer.className = 'drop-layer';
  layer.hidden = true;
  layer.textContent = t('intake.drop_anywhere');
  app.append(layer);
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files');
  const onEnter = (e) => {
    if (!hasFiles(e) || e.target.closest('[data-role="zone"]')) return;
    depth++;
    layer.hidden = false;
  };
  const onLeave = (e) => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) layer.hidden = true;
  };
  const onOver = (e) => {
    if (hasFiles(e) && !e.target.closest('[data-role="zone"]')) e.preventDefault();
  };
  const onDrop = (e) => {
    if (!hasFiles(e) || e.target.closest('[data-role="zone"]')) return;
    e.preventDefault();
    depth = 0;
    layer.hidden = true;
    holdDropped(e.dataTransfer.files);
    location.hash = `#/upload?dropped=${Date.now()}`;
  };
  window.addEventListener('dragenter', onEnter);
  window.addEventListener('dragleave', onLeave);
  window.addEventListener('dragover', onOver);
  window.addEventListener('drop', onDrop);
  return () => {
    window.removeEventListener('dragenter', onEnter);
    window.removeEventListener('dragleave', onLeave);
    window.removeEventListener('dragover', onOver);
    window.removeEventListener('drop', onDrop);
    layer.remove();
  };
}

// The open small menu shuts; with `focus`, its button is focused again.
function closePop(focus) {
  const open = document.querySelector('.pop.is-open');
  if (!open) return false;
  const btn = open.querySelector('[data-pop]');
  open.classList.remove('is-open');
  btn.setAttribute('aria-expanded', 'false');
  if (focus) btn.focus();
  return true;
}

// The app starts again in the other language, kept with the person.
async function switchLanguage(btn) {
  const lang = getLang() === 'en' ? 'bn' : 'en';
  btn.disabled = true;
  try {
    const reply = await write('me.settings', { lang });
    if (reply.status !== 'saved') throw new Error(reply.status);
    device.set('meta', reply.data);
    device.set('lang', lang);
    location.reload();
  } catch (err) {
    btn.disabled = false;
    toast(t('shell.lang_offline'), 'error');
  }
}

export function mountShell(root, { onSignOut }) {
  render(root, html`
    <div class="app">
      <header class="topbar">
        <button class="skip" data-act="skip">${t('shell.skip')}</button>
        <h1 class="page-title"></h1>
        <label class="page-find" hidden><span class="visually-hidden">${t('shell.find_page')}</span><input type="search" placeholder="${t('shell.find_page')}" autocomplete="off"></label>
        <label class="top-search"><span class="visually-hidden">${t('search.all')}</span><input type="search" placeholder="${t('search.all')}" autocomplete="off"></label>
        <a class="icon-btn" href="#/search" aria-label="${t('nav.search')}" title="${t('nav.search')}">${icon('search')}</a>
        ${addView('icon-btn', 'visually-hidden')}
        <button class="icon-btn" data-act="refresh" aria-label="${t('shell.refresh')}" title="${t('shell.refresh')}">${icon('refresh')}</button>
        <button class="icon-btn lang-btn" data-act="lang" lang="${getLang() === 'en' ? 'bn' : 'en'}" title="${t('shell.lang_switch')}">${getLang() === 'en' ? 'বাংলা' : 'EN'}</button>
        <a class="icon-btn bell" href="#/notifications" aria-label="${t('nav.notifications')}" title="${t('nav.notifications')}">${icon('bell')}<span class="bell-count"></span></a>
        <div class="conn-slot"></div>
      </header>
      <nav class="sidenav" aria-label="${t('shell.menu')}"></nav>
      <div class="scrim" data-act="close-menu"></div>
      <main class="outlet" tabindex="-1"></main>
      <nav class="bottombar" aria-label="${t('shell.shortcuts')}"></nav>
    </div>`);
  const app = root.querySelector('.app');
  const nav = root.querySelector('.sidenav');
  const bottom = root.querySelector('.bottombar');
  const outlet = root.querySelector('.outlet');
  const title = root.querySelector('.page-title');
  const conn = root.querySelector('.conn-slot');
  const bell = root.querySelector('.bell-count');
  const findBox = root.querySelector('.page-find');
  const searchBox = root.querySelector('.top-search');
  let path = '/';
  const finder = pageFind(outlet, findBox);
  // Drawn again only when it changed, so an open menu or what is typed
  // stays; focus on a small menu's button is kept through a new drawing.
  const drawn = new Map();
  const paint = (el, view) => {
    if (drawn.get(el) === view.text) return;
    const held = el.contains(document.activeElement) && document.activeElement.matches('[data-pop]');
    drawn.set(el, view.text);
    render(el, view);
    if (held) el.querySelector('[data-pop]').focus();
  };

  const draw = () => {
    const state = getState();
    // A page opened from a tab's page lights that tab and its subject.
    const at = (parentOf(path, can) || { path }).path;
    paint(nav, navView(at, state));
    paint(bottom, bottomView(at, state.meta.user.level));
    render(conn, connection(state));
    bell.textContent = state.unread ? String(state.unread) : '';
  };
  // On a phone the menu is a drawer: closed, it is out of reach of the
  // keyboard and screen readers too; Escape closes it.
  const narrow = matchMedia('(max-width: 860px)');
  const setMenu = (open) => {
    // Focus goes in with the drawer, and back to its button when it shuts.
    const inside = nav.contains(document.activeElement);
    app.classList.toggle('menu-open', open);
    nav.inert = narrow.matches && !open;
    if (open) nav.querySelector('.nav-close').focus();
    else if (inside) bottom.querySelector('[data-act="open-menu"]').focus();
  };
  // "Find on this page" sits beside the title on a computer; on a phone it
  // is the first thing in the page, so the title keeps its place.
  const placeFind = () => {
    if (narrow.matches) outlet.prepend(findBox);
    else title.after(findBox);
  };
  const onNarrow = () => {
    closePop(false);
    setMenu(false);
    placeFind();
  };
  narrow.addEventListener('change', onNarrow);
  const onKey = (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]') || closePop(true)) return;
    if (app.classList.contains('menu-open')) setMenu(false);
  };
  document.addEventListener('keydown', onKey);
  // A small menu opens from its button, and shuts by choosing from it, by
  // a tap anywhere else, or by Escape.
  const onPop = (e) => {
    const btn = e.target.closest('[data-pop]');
    const pop = btn && btn.parentElement;
    const opens = pop && !pop.classList.contains('is-open');
    closePop(Boolean(e.target.closest('.pop-menu')));
    if (!opens) return;
    pop.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
    pop.querySelector('.pop-menu a').focus();
  };
  document.addEventListener('click', onPop);
  // The menu, the bottom bar and a subject's tabs open a page directly;
  // what + offers is opened from the page the person is on.
  const onMenuLink = (e) => {
    const link = e.target.closest('.sidenav a, .bottombar a, .subject-tabs a');
    if (link && !link.closest('.add')) openedFromMenu(link.hash);
  };
  app.addEventListener('click', onMenuLink);
  nav.inert = narrow.matches;
  const unsubscribe = subscribe(draw);
  const offDrop = can('intake.upload') ? dropAnywhere(app) : () => {};
  const offClick = on(app, 'click', {
    'open-menu': () => setMenu(true),
    'close-menu': () => setMenu(false),
    skip: () => outlet.focus(),
    'sign-out': () => onSignOut(),
    back: () => history.back(),
    lang: (e, btn) => switchLanguage(btn),
    refresh: (e, btn) => {
      // One turn of the icon, so the tap shows like the links beside it.
      btn.classList.add('spin');
      btn.addEventListener('animationend', () => btn.classList.remove('spin'), { once: true });
      reloadPage();
    },
  });
  // A computer's Search box: the first character typed opens Search with
  // it, and the typing goes on in the page's own box.
  searchBox.addEventListener('input', (e) => {
    location.hash = `#/search?q=${encodeURIComponent(e.target.value)}`;
  });
  // Choosing a page shuts the drawer.
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setMenu(false);
  });

  return {
    outlet,
    setPage(page, nextPath) {
      path = nextPath;
      document.title = `${t(page.title)} · Biblion`;
      finder.reset();
      // On Search the page's own box is the one.
      searchBox.hidden = nextPath === '/search';
      searchBox.querySelector('input').value = '';
      draw();
      const parent = parentOf(nextPath, can);
      const at = parent ? parent.path : nextPath;
      const subject = subjectsFor(can).find((s) => s.tabs.some((tab) => tab.path === at));
      // The icon sits level with the middle of the title's capitals.
      const sign = subject || signOf(at);
      render(title, html`${sign ? html`${icon(sign.icon, `${tone(sign.part, TEXT)};vertical-align:calc(.35em - 11px)`)} ` : ''}${t(page.title)}`);
      const top = document.createElement('div');
      top.className = 'page-top';
      // The way back from a page that is no tab (an installed app has no
      // Back button of its own): to where the person came from when that
      // is another page than the one above it. Pages opened from this
      // tab's page.
      const links = linksUnder(nextPath, can);
      const from = parent ? cameFrom() : '';
      render(top, html`${subject && subject.tabs.length > 1 ? tabsView(subject, at) : ''}
        ${links.length ? html`<nav class="links">${links.map((item) => html`<a href="#${item.path}">${t(item.title)}</a>`)}</nav>` : ''}
        ${from && pathOf(from) !== parent.path ? html`<a class="back-link" href="${from}">‹ ${t('shell.back')}</a>`
    : parent ? html`<a class="back-link" href="#${parent.path}">‹ ${t('shell.back_to', { page: t(parent.title) })}</a>`
    : subject ? '' : html`<button type="button" class="back-link" data-act="back">‹ ${t('shell.back')}</button>`}`);
      if (top.children.length) outlet.prepend(top);
      // The open tab, when past the right edge of its strip, is slid into view.
      const tab = top.querySelector('.subject-tabs > .is-current');
      if (tab) tab.parentElement.scrollLeft = tab.getBoundingClientRect().right - tab.parentElement.getBoundingClientRect().right;
      placeFind();
    },
    destroy() {
      finder.destroy();
      narrow.removeEventListener('change', onNarrow);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onPop);
      app.removeEventListener('click', onMenuLink);
      unsubscribe();
      offClick();
      offDrop();
    },
  };
}
