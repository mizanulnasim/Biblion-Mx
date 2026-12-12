// The one notification system (rulebook 5.4). A notification has a part of
// the app, a priority, read or not, and a key that stops the same one twice.
//
// - Events tell the person they are about (tell): a request decided, an
//   entry cancelled, a task moved, a payslip issued. Nobody is told about
//   their own doing.
// - What waits for someone's approval is worked out from the records by the
//   approval ladder (server/modules/approvals.js), so a notification is made
//   when something starts waiting for them and closed ("Done") as soon as
//   anyone decides it. This runs when they look, and every hour for all.
// - Every hour, people with email on get one email of what is new.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { messageText, text } from '../kernel/i18n.js';
import { personalSettings, setting } from '../kernel/settings.js';
import { mailNow } from '../kernel/mail.js';
import { approvalItems, ctxFor, decidedBy } from './approvals.js';
import { notify } from '../kernel/notify.js';
import { NOTIFY_AREAS } from '../../shared/contract/actions.js';
import { arrange, typeCounts } from '../../shared/lists/order.js';

const KEEP_DAYS = 365;
const PAGE = 30;
const DAY_MS = 86400000;

// Makes a notification for each approval newly waiting for this person, and
// closes the ones nobody waits on any more.
function syncApprovals(ctx) {
  const { db } = ctx;
  const items = approvalItems(ctx);
  const areas = new Map(items.map((i) => [`approve:${i.key}`, i.area]));
  for (const n of db.all('Notifications')) {
    if (n.user_id !== ctx.user.id || !n.key.startsWith('approve:') || n.done) continue;
    if (!areas.has(n.key)) {
      const by = decidedBy(db, n.key.slice('approve:'.length));
      db.update('Notifications', n, { done: by ? { t: 'ntf.done_by', p: { name: by } } : { t: 'ntf.done', p: {} }, read_at: n.read_at || db.nowIso });
    } else if (n.area !== areas.get(n.key)) {
      // One still waiting, filed before its kind moved to another part.
      db.update('Notifications', n, { area: areas.get(n.key) });
    }
  }
  for (const i of items) notify(db, ctx.user.id, { area: i.area, key: `approve:${i.key}`, text: i.text, link: i.link, priority: 'high' });
}

const view = (n) => ({ id: n.id, area: n.area, priority: n.priority, text: n.text, link: n.link, read: Boolean(n.read_at), done: n.done, at: n.created_at });

function visible(ctx) {
  const since = new Date(ctx.db.now.getTime() - KEEP_DAYS * DAY_MS).toISOString();
  return ctx.db.all('Notifications').filter((n) => n.user_id === ctx.user.id && !n.hidden && n.created_at >= since)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

// The unread ones, newest first, for Home and the bell.
export function unread(ctx) {
  syncApprovals(ctx);
  return visible(ctx).filter((n) => !n.read_at).map(view);
}

// A notification's facts for the list's types and "Sort by"
// (shared/lists/order.js): its type is its part of the app.
const URGENT = { urgent: 2, high: 1 };
const facts = (n) => ({ type: n.area, at: n.created_at, unread: !n.read_at, urgent: URGENT[n.priority] || 0 });

// History: newest first, or in the order asked for (sort); unread only, or
// any word; one part of the app (area), with `types`, how many of each
// part there are before that choice, and `all`, how many in all.
function list(ctx, input) {
  syncApprovals(ctx);
  const lang = personalSettings(ctx.db, ctx.user).lang;
  const words = (input.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const found = visible(ctx).filter((n) => (!input.unread || !n.read_at) && words.every((w) => messageText(lang, n.text).toLowerCase().includes(w)));
  const items = arrange(input.area ? found.filter((n) => n.area === input.area) : found, input.sort, facts, NOTIFY_AREAS);
  const offset = input.offset || 0;
  return { items: items.slice(offset, offset + PAGE).map(view), more: items.length > offset + PAGE, types: typeCounts(found, facts, NOTIFY_AREAS), all: found.length };
}

function count(ctx) {
  return { unread: unread(ctx).length };
}

const own = (ctx, id) => {
  const n = ctx.db.get('Notifications', id);
  if (!n || n.user_id !== ctx.user.id) throw new AppError('NOT_FOUND');
  return n;
};

// One read, or (no id) all of them.
function markRead(ctx, { id }) {
  const rows = id ? [own(ctx, id)] : ctx.db.all('Notifications').filter((n) => n.user_id === ctx.user.id && !n.read_at);
  for (const n of rows) if (!n.read_at) ctx.db.update('Notifications', n, { read_at: ctx.db.nowIso });
  return saved(id);
}

function dismiss(ctx, { id }) {
  const n = own(ctx, id);
  ctx.db.update('Notifications', n, { hidden: true, read_at: n.read_at || ctx.db.nowIso });
  return saved(n.id);
}

// The hourly job: a money entry waiting longer than approve.waiting_days is
// reminded once a day to each person who may approve it.
export function remindWaiting(db) {
  const days = setting(db, 'approve.waiting_days');
  const today = new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
  const before = new Date(db.now.getTime() - days * 86400000).toISOString();
  const old = db.live('Transactions').filter((e) => e.status === 'active' && e.approval === 'waiting' && e.created_at < before);
  if (!old.length) return 0;
  const approvers = db.all('Users').filter((u) => u.status === 'active').filter((u) => ctxFor(db, u).can('acc.approve'));
  let sent = 0;
  for (const e of old) {
    const age = Math.floor((db.now.getTime() - Date.parse(e.created_at)) / 86400000);
    for (const u of approvers.filter((x) => x.id !== e.entered_by)) {
      notify(db, u.id, { area: 'accounts', key: `remind:${e.id}:${today}`, series: `remind:${e.id}:`, priority: 'high', text: { t: 'ntf.money_still_waiting', p: { kind: { k: e.kind }, amount: { m: e.amount }, days: age } }, link: '/money?state=waiting' });
      sent++;
    }
  }
  return sent;
}

// The hourly job: approvals brought up to date for everyone, then one email
// to each person with email on, of what is new and still unread.
export function emailNotifications(db) {
  let sent = 0;
  for (const user of db.all('Users').filter((u) => u.status === 'active')) {
    const ctx = ctxFor(db, user);
    syncApprovals(ctx);
    const mine = personalSettings(db, user);
    if (!mine['notify.email_enabled'] || !mine['notify.email']) continue;
    const fresh = db.all('Notifications').filter((n) => n.user_id === user.id && !n.emailed_at && !n.read_at && !n.done && !n.hidden);
    if (!fresh.length) continue;
    const lines = fresh.map((n) => `• ${messageText(mine.lang, n.text)}`);
    const went = mailNow('operational', { to: mine['notify.email'], subject: text(mine.lang, 'ntf.mail_subject', { count: fresh.length }), body: `${lines.join('\n')}\n\n${text(mine.lang, 'ntf.mail_footer')}` });
    // The day's email allowance is spent (the last of it is kept for event
    // emails and sign-in codes): they stay unread on screen and go by email
    // tomorrow. A refused address: the next hour tries again.
    if (went === 'later') break;
    if (went === 'failed') continue;
    for (const n of fresh) db.update('Notifications', n, { emailed_at: db.nowIso });
    sent++;
  }
  return sent;
}

export const NOTIFICATION_HANDLERS = {
  'notify.list': list,
  'notify.count': count,
  'notify.read': markRead,
  'notify.dismiss': dismiss,
};
