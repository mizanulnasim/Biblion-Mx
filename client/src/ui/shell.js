// The frame around every page: top bar (with the language switch), menu
// (side bar on wide screens, a drawer on phones) with its "Go to…" box, the
// bottom bar on phones, and the connection dot with the number of entries
// saved on this phone.

import { pageFind } from './find.js';
import { reloadPage } from '../core/router.js';
import { html, on, render } from './html.js';
import { icon } from './icons.js';
import { holdDropped } from './files.js';
import { getLang, t } from '../core/i18n.js';
import { can, device, getState, subscribe } from '../core/state.js';
import { write } from '../core/api.js';
import { toast } from './toast.js';
import { roleById } from '../../../shared/schema/permissions.js';
import { bottomFor, menuFor } from '../pages/nav.js';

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

// A page that isn't in the menu belongs to the menu page it opens from:
// its list (/customer under /customers) or the page above it (/money/new
// under /money). Null for a menu page, and for one with no such page.
function parentOf(path) {
  const items = menuFor(can, getState().meta.user.level).flatMap((g) => g.items);
  if (items.some((i) => i.path === path)) return null;
  return items.find((i) => i.path === `${path}s`)
    || items.filter((i) => i.path !== '/' && path.startsWith(`${i.path}/`)).sort((a, b) => b.path.length - a.path.length)[0] || null;
}

function navView(path, state) {
  const user = state.meta.user;
  const role = roleById(user.role_id);
  return html`
    <div class="nav-head">
      <img class="nav-logo" src="assets/biblion-logo.png" alt="Biblion">
      <button class="icon-btn nav-close" data-act="close-menu" aria-label="${t('shell.close_menu')}">${icon('close')}</button>
    </div>
    <div class="nav-user">
      <span class="avatar" aria-hidden="true">${user.display_name.slice(0, 1).toUpperCase()}</span>
      <span><strong>${user.display_name}</strong><br><span class="muted">${role ? t(role.name) : ''}</span></span>
    </div>
    <div class="nav-find">${icon('search')}<input type="search" class="nav-find-input" placeholder="${t('shell.go_to')}" aria-label="${t('shell.go_to')}" autocomplete="off"></div>
    ${menuFor(can, user.level).map((g) => html`<div class="nav-section">${g.label ? html`<p class="nav-group">${t(g.label)}</p>` : ''}<ul class="nav-list">
        ${g.items.map((item) => html`
        <li data-title="${t(item.title).toLowerCase()}" data-words="${`${t(item.title)} ${item.hint ? t(item.hint) : ''} ${item.path.replace(/[/-]/g, ' ')}`.toLowerCase()}"><a href="#${item.path}" class="nav-link ${item.path === path ? 'is-current' : ''}" ${item.path === path ? html`aria-current="page"` : ''}>
          ${icon(item.icon)}<span>${t(item.title)}</span>
          ${item.path === '/saved' && state.queued ? html`<span class="badge">${state.queued}</span>` : ''}
        </a></li>`)}
      </ul></div>`)}
    <button class="nav-link nav-signout" data-act="sign-out">${icon('signout')}<span>${t('shell.sign_out')}</span></button>`;
}

function bottomView(path, level) {
  return html`${bottomFor(can, level).map((item) => html`
    <a href="#${item.path}" class="bottom-link ${item.path === path ? 'is-current' : ''}" ${item.path === path ? html`aria-current="page"` : ''}>${icon(item.icon)}<span>${t(item.title)}</span></a>`)}
    <button class="bottom-link" data-act="open-menu">${icon('menu')}<span>${t('shell.menu')}</span></button>`;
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

// Shows only the menu items whose words contain every typed word.
function findInMenu(nav, typed) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  for (const li of nav.querySelectorAll('li[data-words]')) li.hidden = !words.every((w) => li.dataset.words.includes(w));
  for (const section of nav.querySelectorAll('.nav-section')) section.hidden = !section.querySelector('li[data-words]:not([hidden])');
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
        <button class="icon-btn menu-btn" data-act="open-menu" aria-label="${t('shell.menu')}">${icon('menu')}</button>
        <h1 class="page-title"></h1>
        <label class="page-find" hidden><span class="visually-hidden">${t('shell.find_page')}</span><input type="search" placeholder="${t('shell.find_page')}" autocomplete="off"></label>
        <button class="icon-btn" data-act="refresh" aria-label="${t('shell.refresh')}" title="${t('shell.refresh')}">${icon('refresh')}</button>
        <button class="icon-btn lang-btn" data-act="lang" lang="${getLang() === 'en' ? 'bn' : 'en'}" title="${t('shell.lang_switch')}">${getLang() === 'en' ? 'বাংলা' : 'EN'}</button>
        ${can('intake.upload') ? html`<a class="icon-btn" href="#/upload" aria-label="${t('nav.upload')}" title="${t('nav.upload')}">${icon('upload')}</a>` : ''}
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
  const title = root.querySelector('.page-title');
  const conn = root.querySelector('.conn-slot');
  const bell = root.querySelector('.bell-count');
  let path = '/';
  const finder = pageFind(root.querySelector('.outlet'), root.querySelector('.page-find'));

  const draw = () => {
    const state = getState();
    const typed = nav.querySelector('.nav-find-input');
    const keep = typed ? typed.value : '';
    // A page opened from a menu page lights that one up.
    const at = (parentOf(path) || { path }).path;
    render(nav, navView(at, state));
    if (keep) {
      nav.querySelector('.nav-find-input').value = keep;
      findInMenu(nav, keep);
    }
    render(bottom, bottomView(at, state.meta.user.level));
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
    else if (inside) app.querySelector('.menu-btn').focus();
  };
  const onNarrow = () => setMenu(false);
  narrow.addEventListener('change', onNarrow);
  const onKey = (e) => {
    if (e.key === 'Escape' && app.classList.contains('menu-open') && !document.querySelector('dialog[open]')) setMenu(false);
  };
  document.addEventListener('keydown', onKey);
  nav.inert = narrow.matches;
  const unsubscribe = subscribe(draw);
  const offDrop = can('intake.upload') ? dropAnywhere(app) : () => {};
  const offClick = on(app, 'click', {
    'open-menu': () => setMenu(true),
    'close-menu': () => setMenu(false),
    'sign-out': () => onSignOut(),
    lang: (e, btn) => switchLanguage(btn),
    refresh: (e, btn) => {
      // One turn of the icon, so the tap shows like the links beside it.
      btn.classList.add('spin');
      btn.addEventListener('animationend', () => btn.classList.remove('spin'), { once: true });
      reloadPage();
    },
  });
  nav.addEventListener('input', (e) => {
    if (e.target.matches('.nav-find-input')) findInMenu(nav, e.target.value);
  });
  // Enter opens the first item found by its name, else by its words.
  nav.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('.nav-find-input')) return;
    const found = [...nav.querySelectorAll('li[data-words]:not([hidden])')];
    const words = e.target.value.toLowerCase().split(/\s+/).filter(Boolean);
    const named = found.find((li) => words.every((w) => li.dataset.title.includes(w))) || found[0];
    const first = named && named.querySelector('a');
    if (!first) return;
    e.target.value = '';
    findInMenu(nav, '');
    setMenu(false);
    location.hash = first.getAttribute('href');
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setMenu(false);
  });

  return {
    outlet: root.querySelector('.outlet'),
    setPage(page, nextPath) {
      path = nextPath;
      // Counted for the usual places on Home.
      const visits = device.get('visits') || {};
      visits[nextPath] = (visits[nextPath] || 0) + 1;
      device.set('visits', visits);
      title.textContent = t(page.title);
      document.title = `${t(page.title)} · Biblion`;
      finder.reset();
      draw();
      // The way back from a page the menu doesn't list (an installed app
      // has no Back button of its own).
      const parent = parentOf(nextPath);
      if (parent || !menuFor(can, getState().meta.user.level).some((g) => g.items.some((i) => i.path === nextPath))) {
        const back = document.createElement(parent ? 'a' : 'button');
        back.className = 'back-link';
        if (parent) back.href = `#${parent.path}`;
        else {
          back.type = 'button';
          back.addEventListener('click', () => history.back());
        }
        back.textContent = `‹ ${parent ? t('shell.back_to', { page: t(parent.title) }) : t('shell.back')}`;
        root.querySelector('.outlet').prepend(back);
      }
    },
    destroy() {
      finder.destroy();
      narrow.removeEventListener('change', onNarrow);
      document.removeEventListener('keydown', onKey);
      unsubscribe();
      offClick();
      offDrop();
    },
  };
}
