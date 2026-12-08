// Background work while someone is signed in:
//   - sends entries saved on this phone when the connection comes back, when
//     the tab becomes visible, and every 60 s while online; papers waiting
//     on this phone go at the same moments (pages/upload.js sends them);
//   - polls the server's change number per area every 30 s (every 2 minutes
//     once nothing has changed for 5) and tells the pages of an area that
//     changed, so only those redraw; after a change it fetches the unread
//     notification count for the bell.
// A page is told only once the person is idle (no dialog open, no field in
// use, no unsaved changes), so a redraw never wipes what they are typing.

import { onApiEvent, read, sendQueue } from './api.js';
import { t } from './i18n.js';
import { hasUnsavedChanges } from './router.js';
import { can, getState, setState } from './state.js';
import { pageAt } from './pages.js';
import { idbStore } from '../offline/idb.js';
import { toast } from '../ui/toast.js';

const SEND_EVERY_MS = 60000;
const POLL_EVERY_MS = 30000;
// Quiet for this many polls: slower, until something changes or the person
// comes back to the app.
const QUIET_POLLS = 10;
const POLL_QUIET_MS = 120000;
const IDLE_CHECK_MS = 1000;

const watchers = new Map();
let versions = null;
let timers = [];
let pollTimer = 0;
let quiet = 0;

// Callbacks held back until the person is idle; each then runs once.
const held = new Set();
let idleTimer = 0;

const busy = () => Boolean(document.querySelector('dialog[open]'))
  || Boolean(document.activeElement && document.activeElement.matches('input, select, textarea'))
  || hasUnsavedChanges();

function release() {
  idleTimer = 0;
  if (!held.size) return;
  if (busy()) {
    idleTimer = setTimeout(release, IDLE_CHECK_MS);
    return;
  }
  const ready = [...held];
  held.clear();
  for (const fn of ready) fn();
}

function notify(area) {
  for (const fn of watchers.get(area) || []) held.add(fn);
  if (!idleTimer) release();
}

// Calls fn when `area` changes. Returns the function that stops watching.
export function onArea(area, fn) {
  if (!watchers.has(area)) watchers.set(area, new Set());
  watchers.get(area).add(fn);
  return () => {
    watchers.get(area).delete(fn);
    held.delete(fn);
  };
}

// The upload page's code is loaded only when a paper is waiting.
async function sendPapers() {
  try {
    if (can('intake.upload') && (await idbStore('papers').keys()).length) await (await pageAt('/upload')).sendWaiting();
  } catch (err) {
    // The page's code couldn't be loaded, or the phone's store can't be
    // read: the papers stay and the next round tries again.
  }
}

async function send() {
  if (!getState().online) return;
  sendPapers();
  const report = await sendQueue();
  if (!report) return;
  if (report.sent) toast(t('sync.sent', { count: report.sent }));
  if (report.attention) toast(t('sync.attention', { count: report.attention }), 'error');
}

async function poll() {
  clearTimeout(pollTimer);
  if (!document.hidden) {
    try {
      const { data } = await read('sync.version');
      const changed = !versions || Object.keys(data.areas).some((area) => data.areas[area] !== versions[area]);
      if (versions) for (const area of Object.keys(data.areas)) if (data.areas[area] !== versions[area]) notify(area);
      versions = data.areas;
      quiet = changed ? 0 : quiet + 1;
      if (changed) setState({ unread: (await read('notify.count')).data.unread });
    } catch (err) {
      // Offline or signed out: the next poll tries again.
    }
  }
  if (timers.length) pollTimer = setTimeout(poll, quiet >= QUIET_POLLS ? POLL_QUIET_MS : POLL_EVERY_MS);
}

const onOnline = () => send();
const onVisible = () => {
  if (!document.hidden) {
    quiet = 0;
    send();
    poll();
  }
};

export function startLive() {
  versions = null;
  onApiEvent('areaChanged', (area) => {
    quiet = 0;
    notify(area);
  });
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  timers = [setInterval(send, SEND_EVERY_MS)];
  quiet = 0;
  send();
  poll();
}

export function stopLive() {
  window.removeEventListener('online', onOnline);
  document.removeEventListener('visibilitychange', onVisible);
  for (const id of timers) clearInterval(id);
  timers = [];
  clearTimeout(pollTimer);
  held.clear();
}
