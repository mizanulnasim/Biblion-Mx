// The only way pages reach the server.
//   read(action, payload)   → {data, cachedAt}; cachedAt is set when the
//                             reply came from the phone's copy
//   write(action, payload)  → {status: saved | needs_input | rejected | queued}
// Errors that are not about the entry (sign-in needed, no permission, app
// out of date, no connection) are thrown as ApiError.

import { ACTIONS, CONTRACT } from '../../../shared/contract/actions.js';
import { idbStore } from '../offline/idb.js';
import { createSync, newItem } from '../offline/sync.js';
import { createOpMemory, sendWithRetry } from '../offline/resend.js';
import { device, getState, setState } from './state.js';

export class ApiError extends Error {
  constructor(code, params = {}, fields = null) {
    super(code);
    this.code = code;
    this.params = params;
    this.fields = fields;
  }
}

const RETRY_DELAYS = [600, 1200];
// A failure this late is not tried again: the person has waited enough.
const SLOW_MS = 10000;
// Longer than the server's 30-second wait for its turn (then BUSY), plus the work.
const TIMEOUT_MS = 45000;

const cache = idbStore('cache');
const queue = idbStore('queue');
// askPassword: shows the "enter your password again" prompt; resolves to
// the password, or null when the person cancels.
const handlers = { authLost: () => {}, updateNeeded: () => {}, areaChanged: () => {}, askPassword: async () => null };

export function onApiEvent(name, fn) {
  handlers[name] = fn;
}

function newOpId() {
  return crypto.randomUUID();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Opened from the Apps Script address, the page calls the server directly
// (google.script.run), through the same router; otherwise a POST.
const SCRIPT = 'apps-script';

function viaScript(body) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    window.google.script.run
      .withSuccessHandler((text) => { clearTimeout(timer); resolve(JSON.parse(text)); })
      .withFailureHandler((err) => { clearTimeout(timer); reject(err); })
      .api(body);
  });
}

async function viaFetch(url, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, signal: controller.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// One POST. Resolves to the reply envelope; a failed connection resolves to
// {ok:false, error:{code:'NETWORK'}} so callers handle every outcome alike.
async function post(action, payload, opId, reauth = undefined) {
  const url = (window.BIBLION_CONFIG || {}).API_URL;
  const reply = await sendWithRetry(() => {
    // Sent again on each try, so the server can correct the phone's clock.
    const body = JSON.stringify({ action, payload, token: device.get('token'), op_id: opId, contract: CONTRACT, client_now: new Date().toISOString(), reauth });
    return url === SCRIPT ? viaScript(body) : viaFetch(url, body);
  }, { delays: RETRY_DELAYS, slowMs: SLOW_MS, now: Date.now, wait });
  if (!reply) {
    setState({ online: false });
    return { ok: false, error: { code: 'NETWORK', params: {} } };
  }
  if (!getState().online) setState({ online: true });
  if (!reply.ok && reply.error.code === 'AUTH_REQUIRED') handlers.authLost();
  if (!reply.ok && reply.error.code === 'UPDATE_APP') handlers.updateNeeded();
  return reply;
}

function userId() {
  const meta = getState().meta;
  return meta ? meta.user.id : '';
}

function cacheKey(action, payload) {
  return `${userId()}|${action}|${JSON.stringify(payload)}`;
}

export async function read(action, payload = {}) {
  const def = ACTIONS[action];
  const reply = await post(action, payload);
  if (reply.ok) {
    if (def.cache) await cache.put({ key: cacheKey(action, payload), user_id: userId(), data: reply.data, saved_at: Date.now() });
    return { data: reply.data, cachedAt: null };
  }
  if (reply.error.code === 'NETWORK' && def.cache) {
    const copy = await cache.get(cacheKey(action, payload));
    if (copy) return { data: copy.data, cachedAt: copy.saved_at };
  }
  throw new ApiError(reply.error.code, reply.error.params, reply.error.fields);
}

// Writes whose reply never came: the server may have saved them.
const lost = createOpMemory(20);

// What a write is known by there; a long one (a photo) by its digest.
async function writeKey(owner, action, payload) {
  const text = JSON.stringify(payload);
  if (text.length < 2000) return `${owner}|${action}|${text}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return `${owner}|${action}|${new Uint8Array(digest).join('.')}`;
}

// `label` names the entry on "Saved on this phone". `owner` is who the
// entry is kept for when it can't be sent: the signed-in person, or a shop
// punch device ('device:<id>').
export async function write(action, payload = {}, { opId: given, label = '', owner = userId() } = {}) {
  const def = ACTIONS[action];
  // Tried again after a lost reply, the same write goes with the same op
  // id, so the server can't save it twice.
  const key = await writeKey(owner, action, payload);
  const opId = given || lost.get(key) || newOpId();
  // A change to an entry saved on this phone goes only if the entry is
  // still here: sent meanwhile, the server would just repeat its answer.
  const held = editing.has(opId) ? await queue.get(opId) : null;
  if (editing.has(opId) && !held) {
    editing.delete(opId);
    throw new ApiError('ALREADY_SENT');
  }
  let reply = await post(action, payload, opId);
  // A risky action asks for the password again; the same op_id is sent.
  while (reply.ok && reply.data.status === 'rejected' && reply.data.error.code === 'REAUTH') {
    const password = await handlers.askPassword(Boolean(reply.data.error.params.wrong));
    if (!password) return reply.data;
    reply = await post(action, payload, opId, password);
  }
  if (!reply.ok && reply.error.code === 'NETWORK' && !(def.offline && owner)) lost.keep(key, opId);
  else lost.forget(key);
  if (reply.ok) {
    if (reply.data.status === 'saved' && def.area) handlers.areaChanged(def.area);
    return reply.data;
  }
  if (reply.error.code === 'NETWORK' && def.offline && owner) {
    // A changed entry keeps its place in line.
    await queue.put(held
      ? { ...held, payload, label: label || held.label, status: 'pending', editing_until: 0, next_try_at: 0, attempts: 0, prompt: null, last_error: null }
      : newItem({ op_id: opId, owner, action, payload, label, now: Date.now() }));
    editing.delete(opId);
    await refreshQueueCount();
    return { status: 'queued', op_id: opId };
  }
  throw new ApiError(reply.error.code, reply.error.params, reply.error.fields);
}

// ---- Saved on this phone -------------------------------------------------

export async function queueItems(owner = userId()) {
  return (await queue.all()).filter((i) => i.owner_user_id === owner).sort((a, b) => a.created_at - b.created_at);
}

export async function refreshQueueCount(owner = userId()) {
  const items = await queueItems(owner);
  setState({
    queued: items.length,
    attention: items.filter((i) => i.status === 'needs_input' || i.status === 'failed').length,
  });
}

function withSyncLock(fn) {
  if (!navigator.locks) return fn();
  return navigator.locks.request('bm.sync', { ifAvailable: true }, (lock) => (lock ? fn() : null));
}

const sync = createSync({
  queue,
  send: (item) => post(item.action, item.payload, item.op_id),
  lock: withSyncLock,
  now: () => Date.now(),
});

export async function sendQueue(owner = userId()) {
  if (!owner) return null;
  const report = await sync.run(owner);
  await refreshQueueCount(owner);
  return report;
}

// Puts an item back in line now; `payload` replaces the old one when the
// person answered a prompt or edited the entry.
export async function retryItem(opId, payload) {
  const item = await queue.get(opId);
  if (!item) return;
  await queue.put({ ...item, payload: payload || item.payload, status: 'pending', next_try_at: 0, attempts: 0, prompt: null });
  await sendQueue();
}

// Entries being changed on their own screen: held back from sending for a
// while (or until the list is opened again).
const editing = new Set();
const EDIT_HOLD_MS = 15 * 60000;

// The entry, held for changing; null when it was sent or is being sent.
export async function claimItem(opId) {
  const item = await queue.get(opId);
  if (!item || item.status === 'sending') return null;
  await queue.put({ ...item, editing_until: Date.now() + EDIT_HOLD_MS });
  editing.add(opId);
  return item;
}

export async function releaseClaims() {
  editing.clear();
  for (const item of await queue.all()) if (item.editing_until) await queue.put({ ...item, editing_until: 0 });
}

// Saves an edit to a waiting entry's details, without sending it yet;
// false when it is being sent or was sent.
export async function editItem(opId, payload) {
  const item = await queue.get(opId);
  if (!item || item.status === 'sending') return false;
  await queue.put({ ...item, payload, status: item.status === 'needs_input' ? 'pending' : item.status, prompt: null });
  return true;
}

// False when it is being sent.
export async function removeItem(opId) {
  const item = await queue.get(opId);
  if (item && item.status === 'sending') return false;
  editing.delete(opId);
  await queue.remove(opId);
  await refreshQueueCount();
  return true;
}

// Sign-out: copies of business data are deleted from this phone. Unsent
// items stay, belong to this person, and go when they sign in again.
export async function clearUserData() {
  const id = userId();
  for (const entry of await cache.all()) if (entry.user_id === id) await cache.remove(entry.key);
  device.remove('token');
  device.remove('meta');
  device.remove('since');
}
