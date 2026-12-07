// The shop's own events (a movie screening, a workshop), beside the space
// bookings (bookings.js). An event type keeps the preparation tasks its
// events need (title, how many days before, for whom); a new event starts
// with them, and they can be changed for that event. An event can repeat
// (each week or month), each time with its own details and its own fresh
// tasks. Customers register on the public page or at the shop
// (registrations.js); on its day the gate checks them in (gate.js).
// Each registration is tied to a customer by mobile (made if new), so the
// participants list shows members and loyalty customers, each once.
// An event's money (eventsMoney): what its registrations paid, by way of
// paying, as those entries stand now; what waits to be checked; what is to
// pay back and what was; and the money entries marked "For event" (its
// costs, and other money it brought in).
// The public pages show only events and how to pay: no customer, money or
// staff details. A registration's reference is a random code (not a count
// that would show how many registered), and a mobile already registered
// gets the same answer as any other refusal, so numbers can't be checked.

import { addMonths } from '../../shared/money/terms.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { nextNumber } from '../store/db.js';
import { page } from '../kernel/paging.js';
import { setting } from '../kernel/settings.js';
import { hoursText, moneyText, text } from '../kernel/i18n.js';
import { digitsFor } from '../../shared/lib/messages.js';
import { latinDigits, mobileOf } from '../../shared/lib/digits.js';
import { KINDS } from '../../shared/money/kinds.js';
import { entrySeen, lookups, view as entryView } from './money.js';
import { createTask } from './tasks.js';
import { storeFile, storePicture } from './files.js';
import { bytesToBase64, fileBytes, trashFile } from '../platform.js';
import { bandOf, cohostLine, cohostLogos, cohostPageLogos, cohostsOf } from './event-cohosts.js';
import { eventBangla, eventWords, shopBangla } from './event-words.js';
import { ticketCode, ticketPageOf } from './event-ticket.js';
import { EVENT_MONTHS, eventFacts, ticketFacts } from './event-facts.js';
import { BANK_FIELDS, CONFIRMED, addDays, cameOpen, fieldError, holdHours, holds, lapsed, paymentOf, placesOf, seatsTaken, today } from './event-rules.js';
import { REGISTRATION_HANDLERS, cancelBookings, register, registrationView } from './registrations.js';
import { GATE_HANDLERS } from './gate.js';

// A ticket, a poster or a share picture has room for this many co-hosts' logos at most.
const LOGOS_DRAWN = 4;
// An event's costs are looked for from this many days before its day.
const COST_DAYS_BACK = 366;
// Customers see how many places are left only from this many (staff always).
const SHOW_LEFT_FROM = 10;
// Public registrations allowed in an hour, all events together (spam guard).
const PUBLIC_PER_HOUR = 60;

// ---- Event types --------------------------------------------------------------

// The types, what a new event's payment details start from (Setup's), and
// the saved partners an event's co-hosts are picked from.
function types(ctx) {
  const { db } = ctx;
  const partners = db.all('Event_Partners').filter((p) => p.status !== 'deleted').sort((a, b) => a.name.localeCompare(b.name));
  return {
    items: db.all('Event_Types').sort((a, b) => a.name.localeCompare(b.name)), pay: paymentOf(db, {}),
    partners: partners.map((p) => ({ id: p.id, name: p.name, name_bn: p.name_bn || '', logo: p.logo || '', status: p.status })),
  };
}

function saveType(ctx, input) {
  const { db } = ctx;
  if (db.all('Event_Types').some((x) => x.id !== input.id && x.name.toLowerCase() === input.name.trim().toLowerCase())) throw fieldError({ name: { code: 'val.taken', params: {} } });
  const values = {
    name: input.name.trim(), name_bn: input.name_bn || '', description: input.description || '', price: input.price || 0, capacity: input.capacity || 0,
    tasks: (input.tasks || []).map((x) => ({ title: x.title, days_before: x.days_before || 0, role: x.role || 'staff', details: x.details || '' })), status: input.status || 'active',
  };
  if (!input.id) return saved(db.insert('Event_Types', values).id);
  const row = db.get('Event_Types', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  return saved(db.update('Event_Types', row, values, input.version).id);
}

// ---- Events -------------------------------------------------------------------

// An event's type by name; what the list's search looks through (`type`
// is that name; the Bangla words too); and which of its two lists an event is on (Search
// everything uses them too).
export const eventType = (db, e) => (db.get('Event_Types', e.type_id) || { name: '' }).name;
export const eventText = (e) => [e.number, e.title, e.title_bn, e.type, e.type_bn, e.date, e.venue, e.venue_bn].filter(Boolean).join(' ');
export const eventUpcoming = (e, on) => e.date >= on && e.status !== 'cancelled' && e.status !== 'done';
// What a registration is found by, for those who run events.
export const registrationText = (r) => `${r.number} ${r.code} ${r.name} ${r.phone} ${r.email}`;

function eventView(ctx, e) {
  const { db } = ctx;
  const taken = seatsTaken(db, e.id);
  return {
    id: e.id, version: e.version, number: e.number, type_id: e.type_id, type: eventType(db, e), ...eventBangla(db, e), title: e.title, description: e.description, date: e.date, start: e.start,
    end: e.end, venue: e.venue, capacity: e.capacity, price: e.price, status: e.status, listed: Boolean(e.listed), photo: Boolean(e.photo_id), series_id: e.series_id,
    taken, left: e.capacity ? Math.max(0, e.capacity - taken) : null, colour: e.colour || setting(db, 'shop.colour'), blurb: e.blurb || '', blurb_bn: e.blurb_bn || '',
    cohost_ids: cohostsOf(db, e).map((p) => p.id), cohost_intro: e.cohost_intro || 'with', cohost_words: e.cohost_words || '', cohost_words_bn: e.cohost_words_bn || '',
    with: cohostLine(db, e, 'en'), with_bn: cohostLine(db, e, 'bn'),
  };
}

function list(ctx, query) {
  const { db } = ctx;
  const on = today(db);
  const upcoming = query.when !== 'earlier';
  const rows = db.all('Shop_Events').filter((e) => eventUpcoming(e, on) === upcoming)
    .map((e) => ({ ...eventView(ctx, e), _row: e._row }));
  const result = page(rows, query, eventText, (e) => `${e.date}|${e.start}`, upcoming);
  return { ...result, items: result.items.map(({ _row, ...e }) => e) };
}

// One event: its details, its tasks and how they stand, its places
// (registered, confirmed, came), and (for those who run events) its
// registrations. Its money is shop_events.money alone (one "collected").
function get(ctx, { id }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const staff = new Map(db.all('Staff').map((s) => [s.id, s.name]));
  const tasks = (e.task_ids || []).map((tid) => db.get('Tasks', tid)).filter(Boolean)
    .map((x) => ({ id: x.id, title: x.title, due_date: x.due_date, status: x.status, who: x.staff_id ? staff.get(x.staff_id) || '' : x.role }));
  const mine = db.all('Event_Registrations').filter((r) => r.event_id === id);
  const out = { ...eventView(ctx, e), tasks, places: placesOf(db, mine), came_open: cameOpen(db, e) };
  if (!ctx.can('events.manage')) return out;
  // Its payment details, with how customers can pay on its page now
  // (`ways`), and what was ticked for it.
  out.pay = paymentOf(db, e);
  out.pay_choice = e.pay_methods || [];
  out.public_open = Boolean(setting(db, 'events.public'));
  // The photo, for the printed tickets.
  out.photo_id = e.photo_id || '';
  // The emails' title band, when it is still to be drawn (or drawn again).
  const band = bandOf(db, e);
  out.band = e.band && e.band.key === band.key ? null : band;
  const regs = mine.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  return { ...out, registrations: regs.map((r) => registrationView(db, r)) };
}

// The event's own tasks, from its type's (or as given), due the given days
// before its date; returns their ids.
function makeTasks(ctx, e, list) {
  return list.map((x) => {
    const due = addDays(e.date, -(x.days_before || 0));
    return createTask(ctx, {
      title: x.title, details: [x.details, `${e.number} · ${e.title}`].filter(Boolean).join('\n'), due_date: due < today(ctx.db) ? today(ctx.db) : due,
      ...(x.staff_id ? { staff_id: x.staff_id } : { role: x.role || 'staff' }),
    }).record_id;
  });
}

// A bank account's numbers are kept in Latin digits, however typed.
const NUMBERS = new Set(['bank_account_no', 'bank_routing']);

// Saves an event (new: with its tasks; repeating: one for each date).
function save(ctx, input) {
  const { db } = ctx;
  const type = db.get('Event_Types', input.type_id);
  if (!type) throw fieldError({ type_id: { code: 'val.not_found', params: {} } });
  if (input.end <= input.start) throw fieldError({ end: { code: 'val.end_after_start', params: {} } });
  const old = input.id ? db.get('Shop_Events', input.id) : null;
  if (input.id && !old) throw new AppError('NOT_FOUND');
  // Its payment details: only of the ways ticked, each with what it needs;
  // an event with a price has a way to pay from the start.
  const ways = input.price ? ['bkash', 'bank', 'shop'].filter((m) => (input.pay_methods || []).some((x) => x.method === m)) : [];
  const bkash = ways.includes('bkash') ? mobileOf(input.bkash_number) : '';
  const fields = {};
  if (input.price && !ways.length) fields.pay_methods = { code: 'val.pay_way', params: {} };
  if (ways.includes('bkash') && !bkash) fields.bkash_number = { code: input.bkash_number ? 'val.mobile' : 'val.required', params: {} };
  const bank = (key) => (ways.includes('bank') ? (NUMBERS.has(key) ? latinDigits(input[key] || '') : input[key] || '').trim() : '');
  for (const key of ['bank_name', 'bank_account_name', 'bank_account_no']) if (ways.includes('bank') && !bank(key)) fields[key] = { code: 'val.required', params: {} };
  // Its co-hosts: saved partners, each once (an inactive one only where it
  // is already chosen); their own words in both languages where chosen.
  const hosts = [...new Set((input.cohosts || []).map((x) => x.id))];
  const usable = (id) => {
    const p = db.get('Event_Partners', id);
    return p && p.status !== 'deleted' && (p.status === 'active' || (old && (old.cohost_ids || []).includes(id)));
  };
  if (!hosts.every(usable)) fields.cohosts = { code: 'val.not_found', params: {} };
  const intro = hosts.length ? input.cohost_intro || 'with' : '';
  for (const key of ['cohost_words', 'cohost_words_bn']) if (intro === 'own' && !input[key]) fields[key] = { code: 'val.required', params: {} };
  if (Object.keys(fields).length) throw fieldError(fields);
  const values = {
    type_id: type.id, title: input.title.trim(), description: input.description || '', date: input.date, start: input.start, end: input.end, venue: input.venue || '',
    title_bn: input.title_bn || '', venue_bn: input.venue_bn || '', description_bn: input.description_bn || '', blurb: input.blurb || '', blurb_bn: input.blurb_bn || '',
    capacity: input.capacity || 0, price: input.price || 0, listed: input.listed !== false,
    pay_methods: ways, bkash_number: bkash, ...Object.fromEntries(BANK_FIELDS.map((key) => [key, bank(key)])),
    pay_note: (ways.length && input.pay_note) || '', pay_note_bn: (ways.length && input.pay_note_bn) || '',
    colour: input.colour && input.colour !== setting(db, 'shop.colour') ? input.colour : '',
    cohost_ids: hosts, cohost_intro: intro, cohost_words: intro === 'own' ? input.cohost_words : '', cohost_words_bn: intro === 'own' ? input.cohost_words_bn : '',
  };
  if (old) {
    if (old.status === 'cancelled' || old.status === 'done') throw new AppError('CONFLICT', { by: '' });
    return saved(db.update('Shop_Events', old, values, input.version).id);
  }
  // Its own tasks as given, else its type's (or none, if so chosen).
  const tasks = input.no_tasks ? [] : input.tasks && input.tasks.length ? input.tasks : type.tasks;
  // A repeat: the same event on each later week or month, `count` in all.
  const count = input.repeat_every ? input.repeat_count || 2 : 1;
  const dates = Array.from({ length: count }, (_, i) => (input.repeat_every === 'month' ? addMonths(input.date, i) : addDays(input.date, 7 * i)));
  const series = count > 1 ? `SER-${db.nowIso.replace(/\D/g, '').slice(0, 14)}` : '';
  const ids = dates.map((date) => {
    const e = db.insert('Shop_Events', {
      ...values, date, number: nextNumber(db.all('Shop_Events'), 'SE'), status: input.publish ? 'published' : 'draft', photo_id: '', task_ids: [], series_id: series,
      cancel_reason: '', entered_by: ctx.user.id,
    });
    db.update('Shop_Events', e, { task_ids: makeTasks(ctx, e, tasks) });
    return e.id;
  });
  return saved(ids[0], { ids });
}

function setStatus(ctx, { id, status, reason }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const allowed = { published: ['draft'], draft: ['published'], done: ['published'], cancelled: ['draft', 'published'] }[status];
  if (!allowed.includes(e.status)) throw new AppError('CONFLICT', { by: '' });
  if (status === 'cancelled' && !reason) throw fieldError({ reason: { code: 'val.required', params: {} } });
  if (status === 'published' && e.price && !paymentOf(db, e).ways.length) throw fieldError({ pay_methods: { code: 'val.pay_way', params: {} } });
  if (reason) db.setReason(reason);
  db.update('Shop_Events', e, { status, cancel_reason: reason || '' });
  if (status === 'cancelled') cancelBookings(ctx, e, reason);
  return saved(e.id);
}

function setPhoto(ctx, input) {
  const { db } = ctx;
  const e = db.get('Shop_Events', input.id);
  if (!e) throw new AppError('NOT_FOUND');
  const file = storeFile(ctx, input, 'events', [e.id]);
  db.update('Shop_Events', e, { photo_id: file.id });
  return saved(e.id, { file_id: file.id });
}

function removePhoto(ctx, { id }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  db.update('Shop_Events', e, { photo_id: '' });
  return saved(e.id);
}

// The emails' title band as the browser drew it, in English and in Bangla
// (owner's choice, 7 Dec 2026). Kept only if it was drawn from the event's
// words as they stand; the pictures it replaces go to Drive's bin.
function setBand(ctx, input) {
  const { db } = ctx;
  const e = db.get('Shop_Events', input.id);
  if (!e) throw new AppError('NOT_FOUND');
  if (input.key !== bandOf(db, e).key) throw new AppError('CONFLICT', { by: '' });
  const keep = (lang) => storePicture(ctx, input[lang], { folder: 'events', name: `band-${lang}`, field: lang }, [e.id]).id;
  const band = { key: input.key, en: keep('en'), bn: keep('bn') };
  for (const id of e.band ? [e.band.en, e.band.bn] : []) {
    const old = db.get('Files', id);
    if (!old) continue;
    try {
      trashFile(old.drive_id, true);
    } catch {
      // Already gone from Drive: its row says so all the same.
    }
    db.update('Files', old, { status: 'removed' });
  }
  return saved(e.id, { version: db.update('Shop_Events', e, { band }).version });
}

// ---- What is printed and shared ---------------------------------------------------

// How to pay, on a poster: online by the ways the event offers, and at the entrance.
const PAY_ONLINE = { 'bkash,bank': 'qr.pay', bkash: 'qr.pay.bkash', bank: 'qr.pay.bank' };
function payLine(lang, ways) {
  const online = PAY_ONLINE[ways.filter((m) => m !== 'shop').join()];
  return [online && text(lang, online), ways.includes('shop') && text(lang, online ? 'qr.pay.or_door' : 'qr.pay.door')].filter(Boolean).join(' ');
}

const WEEKDAYS = ['date.wdl.sun', 'date.wdl.mon', 'date.wdl.tue', 'date.wdl.wed', 'date.wdl.thu', 'date.wdl.fri', 'date.wdl.sat'];

// An event's words for its poster and its picture for sharing, in English
// and in Bangla (whoever prints chooses), and, for those who run events,
// every ticket to print: each in its registration's language (`lang`, the
// printer's own, where it has none). Only a registration that is a ticket
// (paid or free) is printed.
function printView(ctx, { id, lang }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const d = new Date(`${e.date}T00:00:00Z`);
  const { ways } = paymentOf(db, e);
  const words = (l) => ({
    ...eventFacts(db, e, l), mon: text(l, EVENT_MONTHS[d.getUTCMonth()]), date: digitsFor(l, d.getUTCDate()), wd: text(l, WEEKDAYS[d.getUTCDay()]),
    price: e.price ? text(l, 'tkt.per_seat', { amount: moneyText(l, e.price) }) : text(l, 'tkt.state.free'), free: !e.price,
    hold: text(l, 'tkt.share.hold'), register: text(l, 'tkt.share.register'), scan: text(l, 'qr.scan'), pay: payLine(l, ways), no_refund: e.price ? text(l, 'tkt.no_refund') : '',
    phone: digitsFor(l, setting(db, 'shop.phone')),
  });
  const mine = ctx.can('events.manage') ? db.all('Event_Registrations').filter((r) => r.event_id === id && CONFIRMED.has(r.status)).sort((a, b) => a.name.localeCompare(b.name)) : [];
  return {
    id: e.id, title: e.title, photo_id: e.photo_id || '', public_open: Boolean(setting(db, 'events.public')), en: words('en'), bn: words('bn'), logos: cohostLogos(db, e, LOGOS_DRAWN),
    tickets: mine.map((r) => ({ id: r.id, ...ticketFacts(db, r, e, r.lang || (lang === 'bn' ? 'bn' : 'en')) })),
  };
}

// ---- An event's money -------------------------------------------------------------------

// The money of each of these events, in one pass over the registrations and
// the money entries (from a year before the earliest of them):
//   collected  what each paid registration's entry stands at now (a
//              correction's new amount; nothing for a cancelled entry), by
//              way of paying. Counted from the registrations, so their
//              entries are never also counted as "For event" income;
//   waiting    payments sent and not yet checked; to_refund: owed back
//              after the event was cancelled, or a refund approved and
//              not yet sent;
//   refunded   expenses whose reference is one of its registrations' numbers;
//   costs, other  the other entries marked "For event", by their kind.
function eventsMoney(db, events) {
  const of = new Map(events.map((e) => [e.id, {
    collected: {}, collected_total: 0, waiting: { count: 0, amount: 0 }, to_refund: { count: 0, amount: 0 }, refunded: 0, free: 0, costs: [], other: [], regs: [],
  }]));
  if (!events.length) return of;
  const from = addDays(events.reduce((d, e) => (e.date < d ? e.date : d), events[0].date), -COST_DAYS_BACK);
  const entries = new Map(db.since('Transactions', from).map((x) => [x.id, x]));
  const byNumber = new Map();
  const paidBy = new Set();
  for (const r of db.all('Event_Registrations')) {
    const m = of.get(r.event_id);
    if (!m) continue;
    m.regs.push(r);
    byNumber.set(r.number, m);
    if (r.status === 'free') m.free += r.seats;
    if ((r.status === 'pending' && !lapsed(db, r)) || r.status === 'unchecked') m.waiting = { count: m.waiting.count + 1, amount: m.waiting.amount + r.amount };
    const back = r.status === 'refund_due' ? r.amount : r.refund_state === 'approved' ? r.refund_amount : 0;
    if (back) m.to_refund = { count: m.to_refund.count + 1, amount: m.to_refund.amount + back };
    if (!r.entry_id) continue;
    // Its entry as it stands: through its corrections to the one that counts.
    let entry = entries.get(r.entry_id);
    let amount = r.amount;
    while (entry) {
      paidBy.add(entry.id);
      amount = entry.status === 'active' ? entry.amount : 0;
      entry = entry.status === 'replaced' ? entries.get(entry.replaced_by) : null;
    }
    m.collected[r.method] = (m.collected[r.method] || 0) + amount;
    m.collected_total += amount;
  }
  for (const x of entries.values()) {
    if (x.status !== 'active' || paidBy.has(x.id)) continue;
    const refundOf = x.kind === 'expense' ? byNumber.get(x.ref) : null;
    const m = refundOf || of.get(x.event_id);
    if (refundOf) m.refunded += x.amount;
    else if (m && KINDS[x.kind].event) (KINDS[x.kind].event === 'cost' ? m.costs : m.other).push(x);
  }
  return of;
}

const total = (rows) => rows.reduce((s, x) => s + x.amount, 0);

// What an event made or lost: collected and other money in, less refunds and costs.
const eventResult = (m) => m.collected_total + total(m.other) - m.refunded - total(m.costs);

// One event's money, for those who run events (they see its registrations'
// payments already). The entries marked "For event" follow the money
// screen's rule: someone who doesn't see every entry gets only their own,
// and then no result (it would leave out costs they may not see).
function money(ctx, { id }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const m = eventsMoney(db, [e]).get(id);
  const all = ctx.can('acc.view_all');
  const seen = entrySeen(ctx);
  const names = m.costs.length || m.other.length ? lookups(db) : null;
  const shown = (rows) => rows.filter(seen).sort((a, b) => (a.date < b.date ? -1 : 1)).map((x) => entryView(x, names));
  const costs = shown(m.costs);
  const other = shown(m.other);
  return {
    collected: m.collected, collected_total: m.collected_total, waiting: m.waiting, to_refund: m.to_refund, refunded: m.refunded, free: m.free,
    costs, spent: total(costs), other, other_total: total(other), all, result: all ? eventResult(m) : null,
    can_add: ctx.can('acc.entry') && e.status !== 'cancelled',
  };
}

// The events of these dates for the report "Events: income, cost and
// result": each with its places and money. A cancelled one only if money
// moved for it.
export function eventsInDates(db, from, to) {
  const events = db.all('Shop_Events').filter((e) => e.date >= from && e.date <= to).sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1));
  const of = eventsMoney(db, events);
  return events.map((e) => {
    const m = of.get(e.id);
    return {
      date: e.date, title: e.title, type: eventType(db, e), cancelled: e.status === 'cancelled', places: placesOf(db, m.regs),
      collected: m.collected_total, other: total(m.other), refunded: m.refunded, spent: total(m.costs), result: eventResult(m),
    };
  }).filter((x) => !x.cancelled || x.collected || x.other || x.refunded || x.spent);
}

// One event's registrations for print and Excel.
export function eventListDoc(db, e, lang) {
  const col = (id, type = 'text') => ({ label: { t: id, p: {} }, type });
  const STATUS = { pending: 'tkt.state.checking', pay_at_shop: 'tkt.state.door', paid: 'tkt.state.paid', free: 'tkt.state.free', cancelled: 'tkt.state.cancelled', expired: 'sev.reg.expired', refund_due: 'sev.reg.refund_due', unchecked: 'sev.reg.unchecked' };
  const WAY = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop', free: 'sev.free' };
  const regs = db.all('Event_Registrations').filter((r) => r.event_id === e.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  // As the event's page counts them: places that hold (not lapsed ones).
  const live = regs.filter((r) => holds(db, r));
  // Its co-hosts, in a line under the title.
  const hosts = cohostLine(db, e, lang);
  return {
    title: { t: 'sev.list_title', p: { title: e.title } },
    sub: [...(hosts ? [{ s: hosts }] : []), { dy: e.date }, { h: [e.start, e.end] }, ...(e.venue ? [{ s: e.venue }] : [])],
    blocks: [{
      kind: 'table',
      columns: [col('req.col.sl', 'count'), col('users.name'), col('cust.mobile'), col('cust.email'), col('sev.seats', 'count'), col('sev.how_pay'), col('sev.txn'), col('money.field.amount', 'money'), col('money.field.state'), col('tkt.state.came')],
      rows: regs.map((r, i) => [{ n: i + 1 }, { s: r.name }, { s: r.phone }, { s: r.email }, { n: r.seats }, { t: WAY[r.method], p: {} }, { s: r.txn_id }, r.amount, { t: STATUS[r.status], p: { amount: r.amount } }, { s: r.came ? '✓' : '' }]),
      total: [{ t: 'rep.col.total', p: {} }, '', '', '', { n: live.reduce((s, r) => s + r.seats, 0) }, '', '', live.filter((r) => r.status === 'paid').reduce((s, r) => s + r.amount, 0), '', { n: live.filter((r) => r.came).reduce((s, r) => s + r.seats, 0) }],
    }],
  };
}

// ---- Participants ---------------------------------------------------------------------

// Everyone who registered, once each: events, last one, and whether a
// member or a loyalty customer.
function participants(ctx, query) {
  const { db } = ctx;
  const on = today(db);
  const events = new Map(db.all('Shop_Events').map((e) => [e.id, e]));
  const members = new Set(db.all('Member_Cards').filter((c) => c.status === 'active' && c.expires_on >= on).map((c) => c.customer_id));
  const loyal = new Set(db.all('Free_Drinks').filter((f) => f.status === 'active').map((f) => f.customer_id));
  const by = new Map();
  for (const r of db.all('Event_Registrations').filter((x) => x.status !== 'cancelled')) {
    const p = by.get(r.customer_id) || { customer_id: r.customer_id, name: r.name, phone: r.phone, email: r.email, events: 0, last: '', last_title: '' };
    p.events++;
    const e = events.get(r.event_id);
    if (e && e.date > p.last) Object.assign(p, { last: e.date, last_title: e.title });
    by.set(r.customer_id, p);
  }
  let rows = [...by.values()].map((p) => ({ ...p, member: members.has(p.customer_id), loyalty: loyal.has(p.customer_id) }));
  if (query.group === 'members') rows = rows.filter((p) => p.member);
  if (query.group === 'loyalty') rows = rows.filter((p) => p.loyalty);
  return page(rows, query, (p) => `${p.name} ${p.phone} ${p.email}`, (p) => p.last, false);
}

// ---- The public pages (no sign-in) ----------------------------------------------------

const listed = (db) => db.all('Shop_Events').filter((e) => e.status === 'published' && e.listed && e.date >= today(db));

// What a customer sees of the places: "sold out", or how many are left
// once only a few are (more than that stays private).
const publicPlaces = (left) => ({ sold_out: left === 0, left: left !== null && left <= SHOW_LEFT_FROM ? left : null });

function publicView(db, e) {
  const taken = seatsTaken(db, e.id);
  return {
    id: e.id, ...eventWords(db, e, 'en'), ...eventBangla(db, e), blurb: e.blurb || '', blurb_bn: e.blurb_bn || '', date: e.date, start: e.start, end: e.end, hours: { en: hoursText('en', e.start, e.end), bn: hoursText('bn', e.start, e.end) },
    price: e.price, ...publicPlaces(e.capacity ? Math.max(0, e.capacity - taken) : null), photo: Boolean(e.photo_id), colour: e.colour || '',
    // Its co-hosts: the line that introduces them, and of each only its name and whether it has a logo.
    with: { en: cohostLine(db, e, 'en'), bn: cohostLine(db, e, 'bn') }, cohosts: cohostsOf(db, e).map((p) => ({ name: p.name, name_bn: p.name_bn || '', logo: Boolean(p.logo) })),
  };
}

// The shop's public contact details, for the pages' foot; its name,
// description and address in Bangla too, where written.
const shopContact = (db) => ({ name: setting(db, 'shop.name'), address: setting(db, 'shop.address'), ...shopBangla(db), phone: setting(db, 'shop.phone'), email: setting(db, 'shop.email'), colour: setting(db, 'shop.colour'), tagline: setting(db, 'shop.tagline'),
  about: { en: setting(db, 'shop.about'), bn: setting(db, 'shop.about_bn') }, hours: { en: setting(db, 'shop.hours'), bn: setting(db, 'shop.hours_bn') } });

function publicEvents(ctx) {
  const { db } = ctx;
  if (!setting(db, 'events.public')) return { open: false, items: [] };
  return { open: true, shop: shopContact(db), intro: { en: setting(db, 'events.intro'), bn: setting(db, 'events.intro_bn') }, items: listed(db).sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1)).map((e) => publicView(db, e)) };
}

// One event's page. An event that isn't shown still gets the shop's foot,
// and one Biblion cancelled after listing it says so; a draft, an unlisted
// or an unknown event says nothing about itself.
function publicEvent(ctx, { id }) {
  const { db } = ctx;
  if (!setting(db, 'events.public')) throw new AppError('NOT_FOUND');
  const e = listed(db).find((x) => x.id === id);
  if (!e) {
    const gone = db.get('Shop_Events', id);
    return { event: null, cancelled: Boolean(gone && gone.status === 'cancelled' && gone.listed), shop: shopContact(db) };
  }
  // How to pay: only of the ways this event offers.
  const { ways, ...pay } = paymentOf(db, e);
  if (!ways.includes('bkash')) pay.bkash_number = '';
  if (!ways.includes('bank')) for (const key of BANK_FIELDS) pay[key] = '';
  return { event: { ...publicView(db, e), ways }, pay, shop: shopContact(db) };
}

// A registration by its ticket's code and check (the whole link, or what
// follows "t="); nothing when the check is wrong.
function ticketHolder(db, t) {
  const code = ticketCode(t);
  return code ? db.all('Event_Registrations').find((r) => r.code === code) : null;
}

// A customer's own ticket, opened by its code and check: that
// registration's ticket facts and nothing else of it (no mobile, email or
// payment detail), with what the page needs of its event (for the
// calendar and the photo) and the shop's foot. Cancelled, it has no QR link.
function ticketView(db, r, lang) {
  const e = db.get('Shop_Events', r.event_id);
  return { ticket: ticketFacts(db, r, e, lang === 'bn' ? 'bn' : 'en', lapsed(db, r)), event: { id: e.id, date: e.date, start: e.start, end: e.end, photo: Boolean(e.photo_id) }, shop: shopContact(db) };
}

function publicTicket(ctx, { t, lang }) {
  const r = ticketHolder(ctx.db, t);
  if (!r) throw new AppError('NOT_FOUND');
  return ticketView(ctx.db, r, lang);
}

// The event whose pictures a customer may see: a listed event, or the
// event a ticket (t) is for.
function picturedEvent(db, { id, t }) {
  const held = t ? ticketHolder(db, t) : null;
  return held && held.event_id === id ? db.get('Shop_Events', id) : setting(db, 'events.public') ? listed(db).find((x) => x.id === id) : null;
}

function publicPhoto(ctx, input) {
  const { db } = ctx;
  const e = picturedEvent(db, input);
  const f = e && e.photo_id ? db.get('Files', e.photo_id) : null;
  if (!f) throw new AppError('NOT_FOUND');
  return { mime: f.mime, data: bytesToBase64(fileBytes(f.drive_id)) };
}

// Its co-hosts' logos, all in one answer.
function publicLogos(ctx, input) {
  const e = picturedEvent(ctx.db, input);
  if (!e) throw new AppError('NOT_FOUND');
  return { logos: cohostPageLogos(ctx.db, e) };
}

function publicRegister(ctx, input) {
  const { db } = ctx;
  db.setActor({ id: 'PUBLIC', display_name: 'Event page' });
  // A form filled by a robot fills the hidden field too.
  if (input.website) throw new AppError('BAD_REQUEST');
  const hourAgo = new Date(db.now.getTime() - 3600000).toISOString();
  if (db.all('Event_Registrations').filter((r) => r.source === 'public' && r.created_at > hourAgo).length >= PUBLIC_PER_HOUR) throw new AppError('BUSY');
  const e = setting(db, 'events.public') ? listed(db).find((x) => x.id === input.event_id) : null;
  if (!e) throw fieldError({ event_id: { code: 'val.event_closed', params: {} } });
  let row;
  try {
    row = register({ ...ctx, user: { id: 'PUBLIC' } }, e, input, 'public');
  } catch (err) {
    // Too many places asked for: the number left is told only when few are.
    const seats = err.fields && err.fields.seats;
    if (seats && seats.code === 'val.seats_left' && seats.params.left > SHOW_LEFT_FROM) seats.params.left = null;
    throw err;
  }
  // A free registration, or one to pay at the entrance, is a ticket at
  // once: the ticket comes back with it.
  const pending = row.status === 'pending';
  return saved(row.id, { code: row.code, status: row.status, amount: row.amount, hours: pending ? holdHours(db, row) : 0, ...(pending ? { page: ticketPageOf(row) } : { ticket: ticketView(db, row, input.lang) }) });
}

export const SHOP_EVENT_HANDLERS = {
  ...REGISTRATION_HANDLERS,
  ...GATE_HANDLERS,
  'event_types.list': types,
  'event_types.save': saveType,
  'shop_events.list': list,
  'shop_events.get': get,
  'shop_events.money': money,
  'shop_events.save': save,
  'shop_events.status': setStatus,
  'shop_events.photo': setPhoto,
  'shop_events.photo_remove': removePhoto,
  'shop_events.band': setBand,
  'shop_events.print': printView,
  'participants.list': participants,
  'public.events': publicEvents,
  'public.event': publicEvent,
  'public.photo': publicPhoto,
  'public.logos': publicLogos,
  'public.ticket': publicTicket,
  'public.register': publicRegister,
};
