// Promotional emails to customers: an event, an offer, an announcement.
// A manager writes one and picks who gets it (everyone, members, loyalty
// customers, an event's or an event type's participants, customers with
// special orders, or customers picked by hand); a shareholder approves it
// and may change its words first. A shareholder's own goes out at once.
// Everyone with an email gets it, each address once, except customers who
// unsubscribed: every email ends with their own unsubscribe link (a random
// token, on the public events page). Sending stays within Gmail's daily
// limit, keeping some for the shop's other emails; what is left goes out
// in the next hours (the hourly job).

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { nextNumber } from '../store/db.js';
import { page } from '../kernel/paging.js';
import { setting } from '../kernel/settings.js';
import { moneyText, text } from '../kernel/i18n.js';
import { mobileOf } from '../../shared/lib/digits.js';
import { uuid } from '../platform.js';
import { mailNow, mailRoom } from '../kernel/mail.js';
import { shopWords } from './event-words.js';
import { eventFacts } from './event-facts.js';
import { eventMailLook, pictures } from './event-mail-look.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
// At most this many in one go (an approval, or one hour's run).
const PER_RUN = { approve: 30, job: 80 };
const OPEN = new Set(['draft', 'waiting']);

// ---- Who gets it --------------------------------------------------------------

const MAX_RECIPIENTS = 2000;

function inAudience(db, a) {
  const on = today(db);
  const cards = db.all('Member_Cards').filter((c) => c.status === 'active');
  const cardOf = new Map();
  for (const c of cards) if (!cardOf.has(c.customer_id) || cardOf.get(c.customer_id).expires_on < c.expires_on) cardOf.set(c.customer_id, c);
  const ending = new Date(Date.parse(`${on}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);
  const regs = () => db.all('Event_Registrations').filter((r) => r.status !== 'cancelled');
  switch (a.kind) {
    case 'members': return new Set([...cardOf.values()].filter((c) => c.expires_on >= on).map((c) => c.customer_id));
    case 'members_ending': return new Set([...cardOf.values()].filter((c) => c.expires_on >= on && c.expires_on <= ending).map((c) => c.customer_id));
    case 'members_expired': return new Set([...cardOf.values()].filter((c) => c.expires_on < on).map((c) => c.customer_id));
    case 'loyalty': return new Set(db.all('Free_Drinks').filter((f) => f.status === 'active').map((f) => f.customer_id));
    case 'event': return new Set(regs().filter((r) => r.event_id === a.event_id).map((r) => r.customer_id));
    case 'event_type': {
      const events = new Set(db.all('Shop_Events').filter((e) => e.type_id === a.type_id).map((e) => e.id));
      return new Set(regs().filter((r) => events.has(r.event_id)).map((r) => r.customer_id));
    }
    case 'orders': {
      const phones = new Set(db.all('Special_Orders').map((o) => mobileOf(o.phone)).filter(Boolean));
      return new Set(db.all('Customers').filter((c) => phones.has(c.mobile)).map((c) => c.id));
    }
    case 'picked': return new Set((a.picked || []).map((x) => x.id));
    default: return null;
  }
}

// The customers it goes to: active, with an email, not unsubscribed, each
// address once.
function recipients(db, audience) {
  const chosen = inAudience(db, audience);
  const seen = new Set();
  return db.all('Customers').filter((c) => {
    const email = (c.email || '').toLowerCase();
    if (c.status !== 'active' || !email || c.unsubscribed || (chosen && !chosen.has(c.id)) || seen.has(email)) return false;
    seen.add(email);
    return true;
  });
}

function audienceOf(input) {
  const a = { kind: input.audience };
  if (a.kind === 'event') a.event_id = input.event_id;
  if (a.kind === 'event_type') a.type_id = input.type_id;
  if (a.kind === 'picked') a.picked = (input.picked || []).map((x) => ({ id: x.id }));
  return a;
}

function checkAudience(db, a) {
  if (a.kind === 'event' && !db.get('Shop_Events', a.event_id)) throw fieldError({ event_id: { code: 'val.required', params: {} } });
  if (a.kind === 'event_type' && !db.get('Event_Types', a.type_id)) throw fieldError({ type_id: { code: 'val.required', params: {} } });
  if (a.kind === 'picked' && !(a.picked || []).length) throw fieldError({ picked: { code: 'val.required', params: {} } });
}

// ---- Writing and deciding -----------------------------------------------------

const names = (db) => new Map(db.all('Users').map((u) => [u.id, u.display_name]));

function view(db, p, who) {
  return {
    id: p.id, version: p.version, number: p.number, subject: p.subject, body: p.body, lang: p.lang, audience: p.audience, event_id: p.event_id,
    status: p.status, total: (p.queue || []).length, sent: p.sent || 0, created_by: who.get(p.created_by) || '', approved_by: who.get(p.approved_by) || '',
    sent_back_reason: p.sent_back_reason, cancel_reason: p.cancel_reason, finished_at: p.finished_at, created_at: p.created_at,
  };
}

// What the list's search looks through, and which of its two lists an
// email is on (Search everything uses both).
export const promotionText = (p) => `${p.number} ${p.subject}`;
export const promotionOpen = (p) => OPEN.has(p.status);

function list(ctx, query) {
  const { db } = ctx;
  const who = names(db);
  let rows = db.all('Promotions');
  if (query.state) rows = rows.filter((p) => promotionOpen(p) === (query.state === 'open'));
  const result = page(rows, query, promotionText, (p) => p.created_at, false);
  return { ...result, items: result.items.map((p) => view(db, p, who)) };
}

function get(ctx, { id }) {
  const { db } = ctx;
  const p = db.get('Promotions', id);
  if (!p) throw new AppError('NOT_FOUND');
  const out = view(db, p, names(db));
  // Who it would go to now (once sending, who it went to is fixed).
  out.count = OPEN.has(p.status) ? recipients(db, p.audience).length : out.total;
  out.can_decide = p.status === 'waiting' && ctx.can('acc.approve') && p.created_by !== ctx.user.id;
  out.can_edit = (p.status === 'draft' && ctx.can('customers.manage')) || out.can_decide;
  const event = p.audience.event_id ? db.get('Shop_Events', p.audience.event_id) : null;
  const type = p.audience.type_id ? db.get('Event_Types', p.audience.type_id) : null;
  out.audience_name = p.audience.kind === 'event' && event ? event.title : p.audience.kind === 'event_type' && type ? type.name : '';
  const promoted = p.event_id ? db.get('Shop_Events', p.event_id) : null;
  out.event_title = promoted ? promoted.title : '';
  if (p.audience.kind === 'picked') {
    out.picked = p.audience.picked.map((x) => db.get('Customers', x.id)).filter(Boolean).map((c) => ({ id: c.id, name: c.name, mobile: c.mobile, email: c.email }));
  }
  return out;
}

function count(ctx, input) {
  return { count: recipients(ctx.db, audienceOf(input)).length };
}

function words(input) {
  return { subject: input.subject.trim(), body: input.body.trim(), lang: input.lang || 'en', event_id: input.link_event_id || '' };
}

function save(ctx, input) {
  const { db } = ctx;
  const audience = audienceOf(input);
  checkAudience(db, audience);
  if (input.link_event_id && !db.get('Shop_Events', input.link_event_id)) throw fieldError({ link_event_id: { code: 'val.required', params: {} } });
  const values = { ...words(input), audience };
  if (!input.id) {
    return saved(db.insert('Promotions', { ...values, number: nextNumber(db.all('Promotions'), 'PRM'), status: 'draft', queue: [], sent: 0, created_by: ctx.user.id }).id);
  }
  const p = db.get('Promotions', input.id);
  if (!p) throw new AppError('NOT_FOUND');
  // A shareholder deciding may change the words, not who gets it.
  const deciding = p.status === 'waiting' && ctx.can('acc.approve') && p.created_by !== ctx.user.id;
  if (deciding) return saved(db.update('Promotions', p, words(input), input.version).id);
  if (p.status !== 'draft' || !ctx.can('customers.manage')) throw new AppError('CONFLICT', { by: '' });
  return saved(db.update('Promotions', p, values, input.version).id);
}

// The public events page's address, for the links in the emails.
function siteOf(site) {
  const url = String(site || '').replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  if (!/^https:\/\/[^\s"'<>]+\/$/.test(url) && !/^http:\/\/localhost(:\d+)?\//.test(url)) throw fieldError({ site: { code: 'val.required', params: {} } });
  return url;
}

// Approved (or a shareholder's own): who gets it is fixed now, and the
// first emails go out.
function start(ctx, p, site) {
  const { db } = ctx;
  const queue = recipients(db, p.audience).map((c) => c.id);
  if (!queue.length) throw fieldError({ audience: { code: 'val.no_recipients', params: {} } });
  // The list is kept in one sheet cell, which holds about this many.
  if (queue.length > MAX_RECIPIENTS) throw fieldError({ audience: { code: 'val.too_many_recipients', params: { count: queue.length, max: MAX_RECIPIENTS } } });
  const row = db.update('Promotions', p, { status: 'sending', queue, sent: 0, site: siteOf(site), approved_by: ctx.user.id, approved_at: db.nowIso, sent_back_reason: '' });
  sendSome(db, row, PER_RUN.approve);
  return saved(row.id);
}

function submit(ctx, { id, site }) {
  const { db } = ctx;
  const p = db.get('Promotions', id);
  if (!p) throw new AppError('NOT_FOUND');
  if (p.status !== 'draft') throw new AppError('CONFLICT', { by: '' });
  if (ctx.level >= 3) return start(ctx, p, site);
  if (!recipients(db, p.audience).length) throw fieldError({ audience: { code: 'val.no_recipients', params: {} } });
  return saved(db.update('Promotions', p, { status: 'waiting', sent_back_reason: '' }).id);
}

function decide(ctx, { id, decision, reason, site }) {
  const { db } = ctx;
  const p = db.get('Promotions', id);
  if (!p) throw new AppError('NOT_FOUND');
  if (p.status !== 'waiting') throw new AppError('CONFLICT', { by: '' });
  if (p.created_by === ctx.user.id) throw new AppError('FORBIDDEN');
  if (decision === 'approve') return start(ctx, p, site);
  if (!reason) throw fieldError({ reason: { code: 'val.required', params: {} } });
  return saved(db.update('Promotions', p, { status: 'draft', sent_back_reason: reason }).id);
}

// Stops it: a draft or waiting one is dropped; one sending sends no more.
function cancel(ctx, { id, reason }) {
  const { db } = ctx;
  const p = db.get('Promotions', id);
  if (!p) throw new AppError('NOT_FOUND');
  if (!['draft', 'waiting', 'sending'].includes(p.status)) throw new AppError('CONFLICT', { by: '' });
  if (p.status !== 'sending' && p.created_by !== ctx.user.id && !ctx.can('acc.approve')) throw new AppError('FORBIDDEN');
  db.setReason(reason);
  return saved(db.update('Promotions', p, { status: 'cancelled', cancel_reason: reason, finished_at: db.nowIso }).id);
}

// ---- Sending ----------------------------------------------------------------------

function token(db, c) {
  if (c.unsub_token) return c.unsub_token;
  const fresh = (uuid() + uuid()).replace(/-/g, '');
  db.update('Customers', c, { unsub_token: fresh });
  return fresh;
}

// A promotional email for one customer (its look is changed here alone):
// the sender's words, then the linked event as a card with the way to
// register, and at the foot why they get it and their own unsubscribe link.
function promotionMail(db, p, c, images) {
  const lang = p.lang;
  const e = p.event_id ? db.get('Shop_Events', p.event_id) : null;
  const f = e ? eventFacts(db, e, lang) : null;
  const open = e && e.listed && e.status === 'published';
  return eventMailLook(db, lang, {
    opening: `${text(lang, 'mail.greeting', { name: c.name })}\n\n${p.body}`, event: f, images: e ? images : { logo: images.logo }, inside: true,
    rows: f ? [[f.labels.date, f.day], [f.labels.time, f.hours], [f.labels.place, f.place || f.address, { small: f.place ? f.address : '' }],
      [f.labels.entry, e.price ? text(lang, 'tkt.per_seat', { amount: moneyText(lang, e.price) }) : text(lang, 'tkt.state.free')]] : null,
    buttons: open ? [{ label: text(lang, 'tkt.register'), href: `${p.site}events.html#/e/${e.id}` }] : [],
    last: { text: text(lang, 'mail.promo_why', { shop: shopWords(db, lang).name }), label: text(lang, 'mail.promo_unsubscribe'), href: `${p.site}events.html#/unsubscribe/${token(db, c)}` },
  });
}

// Sends the next ones, within today's limit. Returns how many went.
function sendSome(db, p, most) {
  let room = Math.min(most, mailRoom('promotion'));
  let sent = p.sent || 0;
  let mailed = 0;
  // The event's pictures and the logo are read once for the whole run.
  const images = pictures(db, p.event_id ? db.get('Shop_Events', p.event_id) : null, p.lang);
  while (room > 0 && sent < p.queue.length) {
    const c = db.get('Customers', p.queue[sent]);
    sent++;
    // Unsubscribed since, removed or without an email now: skipped.
    if (!c || c.status !== 'active' || c.unsubscribed || !c.email) continue;
    const went = mailNow('promotion', { to: c.email, subject: p.subject, ...promotionMail(db, p, c, images) });
    // A bad address: skipped. No allowance left for promotions: tried again
    // next hour.
    if (went === 'later') {
      sent--;
      break;
    }
    if (went === 'sent') {
      room--;
      mailed++;
    }
  }
  const done = sent >= p.queue.length;
  db.update('Promotions', p, { sent, ...(done ? { status: 'sent', finished_at: db.nowIso } : {}) });
  return mailed;
}

// The hourly job: carries on with every promotion still sending.
export function sendPromotions(db) {
  let sent = 0;
  for (const p of db.all('Promotions').filter((x) => x.status === 'sending')) sent += sendSome(db, p, PER_RUN.job - sent);
  return sent;
}

// Waiting for a shareholder (for the approvals list).
export function promotionsWaiting(ctx) {
  if (!ctx.can('acc.approve')) return [];
  return ctx.db.all('Promotions').filter((p) => p.status === 'waiting' && p.created_by !== ctx.user.id);
}

// ---- Unsubscribing (public) -------------------------------------------------------

function unsubscribe(ctx, { token: t }) {
  const { db } = ctx;
  db.setActor({ id: 'PUBLIC', display_name: 'Unsubscribe link' });
  const c = db.all('Customers').find((x) => x.unsub_token && x.unsub_token === t);
  if (!c) throw new AppError('NOT_FOUND');
  if (!c.unsubscribed) db.update('Customers', c, { unsubscribed: true });
  // Nothing about the customer goes back to the page.
  return saved('', { shop: setting(db, 'shop.name'), shop_bn: setting(db, 'shop.name_bn') });
}

export const PROMOTION_HANDLERS = {
  'promotions.list': list,
  'promotions.get': get,
  'promotions.count': count,
  'promotions.save': save,
  'promotions.submit': submit,
  'promotions.decide': decide,
  'promotions.cancel': cancel,
  'public.unsubscribe': unsubscribe,
};
