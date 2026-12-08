// Start-up: theme and language, then setup, sign-in or the app.

import { can, device, getState, setState, tab } from './core/state.js';
import { loadLang, t } from './core/i18n.js';
import { ApiError, clearUserData, onApiEvent, read, refreshQueueCount, write } from './core/api.js';
import { startRouter, stopRouter } from './core/router.js';
import { startLive, stopLive } from './core/live.js';
import { idbStore } from './offline/idb.js';
import { applyLook, applyShop } from './core/look.js';
import { mountShell } from './ui/shell.js';
import { confirmDialog, passwordDialog } from './ui/dialog.js';
import { clearToasts, toast } from './ui/toast.js';
import { showFirstPassword, showSetup, showSignIn } from './pages/signin.js';
import { mountKiosk } from './pages/kiosk.js';
import { pageRoutes } from './core/pages.js';
import { html, render } from './ui/html.js';
import { errorBox } from './ui/feedback.js';
import { watchTips } from './ui/tip.js';

const root = document.getElementById('app');
let shell = null;

const notFound = {
  path: '*',
  title: 'nav.not_found',
  mount(el) {
    render(el, html`<div class="empty"><p>${t('common.not_found')}</p><a class="btn" href="#/">${t('nav.home')}</a></div>`);
  },
};

// A page whose code couldn't be loaded (offline before it was ever kept).
function pageFailed(err, el) {
  render(el, html`<div class="empty">${errorBox(t('err.network'))}<button type="button" class="btn" onclick="location.reload()">${t('common.retry')}</button></div>`);
}

async function signOut() {
  await refreshQueueCount();
  const unsent = getState().queued;
  const me = getState().meta.user.id;
  const papers = (await idbStore('papers').all().catch(() => [])).filter((p) => !p.shared && p.owner === me).length;
  const waiting = [unsent ? t('signout.unsent', { count: unsent }) : '', papers ? t('signout.papers', { count: papers }) : ''].filter(Boolean).join(' ');
  const ok = await confirmDialog(waiting
    ? { title: t('signout.title'), body: waiting, ok: t('shell.sign_out'), tone: 'danger' }
    : { title: t('signout.title'), body: t('signout.body'), ok: t('shell.sign_out') });
  if (!ok) return;
  try {
    await write('auth.logout', {});
  } catch (err) {
    // Signing out on this device goes ahead even when the server can't be reached.
  }
  await endSession();
}

async function endSession() {
  await clearUserData();
  tab.clear();
  stopLive();
  stopRouter();
  if (shell) shell.destroy();
  shell = null;
  setState({ meta: null, queued: 0, attention: 0 });
  history.replaceState(null, '', '#/');
  signedOutScreen();
}

// With nobody signed in, a shop punch device shows punching; any other
// device shows sign-in.
function signedOutScreen() {
  const signIn = () => showSignIn(root, { onSignedIn: startSession });
  if (device.get('kiosk')) mountKiosk(root, { onSignIn: signIn });
  else signIn();
}

async function startSession({ token, meta }) {
  // When this person signed in here: a paper shared into the app before
  // that is not sent without asking (pages/upload.js).
  if (token) {
    device.set('token', token);
    device.set('since', Date.now());
  }
  // A temporary password is replaced first; then the app starts afresh.
  if (meta.user.must_change) {
    showFirstPassword(root, { meta, onDone: async () => startSession({ meta: (await read('meta.get')).data }) });
    return;
  }
  setState({ meta });
  applyLook(meta.settings);
  applyShop(meta.shop);
  if (meta.settings.lang !== device.get('lang')) {
    device.set('lang', meta.settings.lang);
    await loadLang(meta.settings.lang);
  }
  device.set('meta', meta);
  await refreshQueueCount();
  shell = mountShell(root, { onSignOut: signOut });
  startRouter({
    // Pages a person has no permission for are not routes for them at all.
    routes: pageRoutes(can, pageFailed).concat(notFound),
    outlet: shell.outlet,
    onChange: (page, path) => {
      clearToasts();
      shell.setPage(page, path);
    },
    confirmLeave: () => confirmDialog({ title: t('guard.title'), body: t('guard.body'), ok: t('guard.leave'), tone: 'danger' }),
    onKept: () => toast(t('draft.kept'), 'info', { next: true }),
  });
  startLive();
}

async function boot() {
  const look = device.get('look');
  if (look) applyLook(look);
  await loadLang(device.get('lang') || 'en');
  // Not from the Apps Script address: there the page isn't the app's own
  // site (no offline, no install).
  if ('serviceWorker' in navigator && (window.BIBLION_CONFIG || {}).API_URL !== 'apps-script') navigator.serviceWorker.register('sw.js');
  window.addEventListener('online', () => setState({ online: true }));
  window.addEventListener('offline', () => setState({ online: false }));
  onApiEvent('authLost', () => {
    if (getState().meta) endSession();
  });
  onApiEvent('updateNeeded', () => toast(t('err.update_app'), 'error'));
  onApiEvent('askPassword', passwordDialog);

  if (device.get('token')) {
    // The person's details saved at sign-in let the app start without a
    // connection; the phone's copies of lists are found with them.
    const stored = device.get('meta');
    if (stored) setState({ meta: stored });
    try {
      const { data } = await read('meta.get');
      await startSession({ meta: data });
      return;
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      if (err.code === 'NETWORK' && stored) {
        await startSession({ meta: stored });
        return;
      }
      if (err.code !== 'AUTH_REQUIRED') throw err;
    }
  }
  // A punch device starts without asking the server, so it works offline.
  if (device.get('kiosk')) {
    signedOutScreen();
    return;
  }
  const { data } = await read('setup.status');
  if (data.initialized) signedOutScreen();
  else showSetup(root, { onDone: () => showSignIn(root, { onSignedIn: startSession }) });
}

watchTips(document);
boot().catch(() => {
  render(root, html`<div class="auth"><div class="auth-card"><p role="alert">${t('err.network')}</p>
    <button class="btn btn-primary" onclick="location.reload()">${t('common.retry')}</button></div></div>`);
});
