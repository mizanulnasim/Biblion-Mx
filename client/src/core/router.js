// Hash routes: #/path?key=value. A page is {path, title, perm?, mount(el, ctx)}
// where mount returns an optional cleanup function.
// Leaving a page with unsaved changes asks first. The address each page was
// opened from is remembered for this tab (came-from.js), so a form returns
// there after saving.

import { t } from './i18n.js';
import { tab } from './state.js';
import { originOf, remember } from './came-from.js';

let routes = [];
let current = null;
let outlet = null;
let onChange = () => {};
const dirtyForms = new Set();
let confirmLeave = async () => true;
let onKept = () => {};

export function markDirty(form, dirty) {
  if (dirty) dirtyForms.add(form);
  else dirtyForms.delete(form);
}

export function isDirty(form) {
  return dirtyForms.has(form);
}

// Whether a form on the page (inside `root`, when given) has unsaved changes.
export function hasUnsavedChanges(root = document) {
  return [...dirtyForms].some((form) => form.isConnected && root.contains(form));
}

// A page whose form keeps a draft (offline/drafts.js): its part of the
// page, and how what is typed is kept at once. Leaving it asks nothing.
let kept = null;
export function keepsChanges(root, keep) {
  kept = { root, keep };
}

// Changes that would be lost by leaving: those no draft keeps.
const wouldLose = () => [...dirtyForms].some((form) => form.isConnected && !(kept && kept.root.contains(form)));

// Leaving: asks when something would be lost; what a draft keeps is kept,
// and the person is told. False when they stay.
async function mayLeave() {
  if (wouldLose() && !(await confirmLeave())) return false;
  if (kept && hasUnsavedChanges(kept.root)) {
    await kept.keep();
    onKept();
  }
  return true;
}

function parse(hash) {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(query)) };
}

function show() {
  const { path, query } = parse(location.hash);
  const page = routes.find((r) => r.path === path) || routes.find((r) => r.path === '*');
  if (current && current.cleanup) current.cleanup();
  dirtyForms.clear();
  kept = null;
  // Each page draws into a box of its own, so a page that finishes loading
  // after the person has moved on draws into a box no longer shown.
  const box = document.createElement('div');
  box.className = 'page';
  // Until the page has drawn something, the person sees that it is loading.
  const wait = document.createElement('p');
  wait.className = 'page-loading';
  wait.setAttribute('role', 'status');
  wait.textContent = t('state.loading');
  outlet.replaceChildren(box, wait);
  outlet.scrollTo(0, 0);
  current = { page, cleanup: page.mount(box, { query }) || null };
  const drawn = () => box.textContent.trim() || box.querySelector('input, select, textarea, button, img, svg');
  if (drawn()) wait.remove();
  else {
    const watch = new MutationObserver(() => {
      if (!drawn()) return;
      watch.disconnect();
      wait.remove();
    });
    watch.observe(box, { childList: true, subtree: true, characterData: true });
  }
  onChange(page, path);
}

let lastHash = location.hash;

// Keeps a choice (the tab shown) in the address without drawing the page
// again, so Back and a reload return to it.
export function keepInAddress(key, value) {
  const { path, query } = parse(location.hash);
  lastHash = `#${path}?${new URLSearchParams({ ...query, [key]: value })}`;
  history.replaceState(null, '', lastHash);
}
// Choices a link hands to a page once (a search, a row to open): read from
// the address and taken out of it, so Back and a reload don't hand them
// over again.
export function takeFromAddress(...keys) {
  const { path, query } = parse(location.hash);
  const taken = keys.map((key) => query[key] || '');
  if (taken.some(Boolean)) {
    for (const key of keys) delete query[key];
    const rest = String(new URLSearchParams(query));
    lastHash = `#${path}${rest ? `?${rest}` : ''}`;
    history.replaceState(null, '', lastHash);
  }
  return taken;
}

// Where the page now shown was opened from: an address, or '' when it was
// opened directly (the menu, a reload in a new tab, a link from outside).
export function cameFrom() {
  return originOf(tab.get('from') || {}, lastHash);
}

// Back to where the person came from, else to `fallback` (a path) when
// there is one. False when it stays.
export function goBack(fallback) {
  const to = cameFrom() || (fallback ? `#${fallback}` : '');
  if (to) location.hash = to;
  return Boolean(to);
}

// A link in the menu opens its page directly: the address it leads to.
let menuTarget = '';
export function openedFromMenu(address) {
  menuTarget = address;
}

// Another page takes this one's place (what is being entered belongs on
// another form): it returns to where this one was opened from.
let handing = false;
export function handOver(address) {
  handing = true;
  location.hash = address;
}

// While the person is asked whether to leave, further address changes (the
// Back button) wait; the answer then applies to the latest address.
let asking = false;
async function onHashChange() {
  if (location.hash === lastHash || asking) return;
  // Only forms still on the page count: a form already gone can't lose anything.
  asking = true;
  const leave = await mayLeave();
  asking = false;
  if (!leave) {
    menuTarget = '';
    handing = false;
    history.replaceState(null, '', lastHash || '#/');
    return;
  }
  const memory = tab.get('from') || {};
  const from = handing ? originOf(memory, lastHash) : lastHash || '#/';
  tab.set('from', remember(memory, from, location.hash, !from || menuTarget === location.hash));
  menuTarget = '';
  handing = false;
  lastHash = location.hash;
  show();
}

// The page drawn again from the server's figures now (the top bar's
// refresh), asking first if a form has unsaved changes.
export async function reloadPage() {
  if (!(await mayLeave())) return;
  show();
}

export function startRouter(options) {
  routes = options.routes;
  outlet = options.outlet;
  onChange = options.onChange;
  confirmLeave = options.confirmLeave;
  onKept = options.onKept;
  window.addEventListener('hashchange', onHashChange);
  // "Try again" under a page that couldn't load.
  outlet.addEventListener('click', (event) => {
    if (event.target.closest('[data-retry]')) reloadPage();
  });
  window.addEventListener('beforeunload', (event) => {
    if (wouldLose()) event.preventDefault();
  });
  lastHash = location.hash;
  show();
}

export function stopRouter() {
  window.removeEventListener('hashchange', onHashChange);
  if (current && current.cleanup) current.cleanup();
  current = null;
}

