// Search everything (rulebook 20): one question asked of every list the
// person may open today. Each kind is found by its own list's words and
// shown by its own list's rule of who sees what (both imported from the
// list's module, so they can't drift apart), with the shared matcher. A
// kind the person may not list is left out whole: no rows, no count.
// Tables are read once each, from the cache; the busy ones (money entries,
// tasks) from the open years alone. Never looked in: sign-ins, sessions and
// devices, the activity log, settings.

import { closeMatcher, matcher } from '../../shared/lib/search.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { staffOfUser, staffText } from './staff.js';
import { cardsInUse, customerText } from './customers.js';
import { bookText } from './books.js';
import { entryKey, entrySeen, entryText, lookups, view as entryView } from './money.js';
import { supplierListed, supplierText } from './suppliers.js';
import { eventText, eventType, eventUpcoming, registrationText } from './shop-events.js';
import { eventBangla } from './event-words.js';
import { bookingSeen, bookingText, bookingUpcoming } from './bookings.js';
import { orderText } from './special-orders.js';
import { maySeeTask, taskText } from './tasks.js';
import { fileText, libraryFiles } from './library.js';
import { docText, docsFor } from './docs.js';
import { LISTS } from '../../shared/lists/lists.js';

// The page each Setup list is on.
const LIST_PATH = { hr: '/setup/hr', money: '/setup/recurring', tasks: '/setup/tasks', cafe: '/setup/cafe', partners: '/setup/partners', recruitment: '/recruitment/vacancies', assets: '/assets' };

// Rows shown of a kind; counted up to COUNT_TO ("50+" beyond); at most SCAN
// of a kind's newest rows are looked through.
const SHOWN = 5;
const COUNT_TO = 50;
const SCAN = 2000;
const MIN_TYPED = 2;

const join = (...parts) => parts.filter(Boolean).join(' · ');
const address = (text) => encodeURIComponent(text);
const byName = (rows) => [...rows].sort((a, b) => a.name.localeCompare(b.name));
const newest = (rows, keyOf) => [...rows].sort((a, b) => (keyOf(a) < keyOf(b) ? 1 : -1));
const nameOf = (rows) => {
  const names = new Map(rows.map((r) => [r.id, r.name]));
  return (id) => names.get(id) || '';
};

// Each kind, for this person: null when they may not list it, else
//   rows   the rows they see, best first (A to Z, or newest first)
//   text   a row's words, as its list searches them
//   hit    a row as a result: {id, title, sub, link} and, for the screen to
//          write in the person's language, {date, amount}
//   list   the address of the list a row is on ("See all"), when it is on one
//   recent true when only the open years were looked in
//   names  a row's name, where a small spelling mistake is forgiven when
//          nothing matches exactly (never numbers, mobiles, dates or codes)
const KINDS = {
  staff: (ctx) => ctx.can('staff.view') && {
    rows: byName(ctx.db.all('Staff')),
    text: staffText,
    names: (s) => `${s.name} ${s.name_bn}`,
    list: () => '/staff',
    hit: (s) => ({ id: s.id, title: s.name, sub: join(s.number, s.position), link: `/staff/one?id=${s.id}` }),
  },
  customers: (ctx) => {
    if (!ctx.can('customers.view')) return null;
    const cards = cardsInUse(ctx.db);
    const withCard = (c) => ({ ...c, member: cards.get(c.id) || null });
    return {
      rows: byName(ctx.db.all('Customers').filter((c) => c.status === 'active')),
      text: (c) => customerText(withCard(c)),
      names: (c) => c.name,
      list: () => '/customers?tab=all',
      hit: (c) => ({ id: c.id, title: c.name, sub: join(c.mobile, (cards.get(c.id) || {}).number), link: `/customer?id=${c.id}` }),
    };
  },
  books: (ctx) => {
    if (!ctx.can('books.view')) return null;
    const publisher = nameOf(ctx.db.all('Suppliers'));
    return {
      rows: [...ctx.db.all('Books')].sort((a, b) => a.title.localeCompare(b.title)),
      text: (b) => bookText({ ...b, publisher: publisher(b.publisher_id) }),
      names: (b) => `${b.title} ${b.author}`,
      list: () => '/books',
      hit: (b) => ({ id: b.id, title: b.title, sub: join(b.author, publisher(b.publisher_id)), link: `/books?q=${address(b.title)}&open=${b.id}` }),
    };
  },
  money: (ctx) => {
    if (!ctx.can('acc.entry')) return null;
    const { db } = ctx;
    const names = lookups(db);
    return {
      rows: newest(db.live('Transactions').filter(entrySeen(ctx)), entryKey),
      text: (e) => entryText(entryView(e, names)),
      list: () => '/money',
      recent: db.all('Year_Archives').length > 0,
      hit: (e) => {
        const v = entryView(e, names);
        return {
          id: e.id, title: v.party || v.category || join(v.account, v.to_account), sub: join(v.ref, v.note), date: v.date, amount: v.amount,
          link: `/money?q=${e.id}&open=${e.id}`,
        };
      },
    };
  },
  suppliers: (ctx) => ctx.can('acc.view_all') && {
    rows: byName(ctx.db.all('Suppliers').filter(supplierListed)),
    text: supplierText,
    names: (s) => s.name,
    list: (s) => `/suppliers?kind=${s.kind}`,
    hit: (s) => ({ id: s.id, title: s.name, sub: join(s.phone, s.supplies), link: `/suppliers?kind=${s.kind}&q=${address(s.name)}&open=${s.id}` }),
  },
  events: (ctx) => {
    const { db } = ctx;
    const on = dhakaDate(db.now.getTime());
    return {
      rows: newest(db.all('Shop_Events'), (e) => `${e.date}|${e.start}`),
      text: (e) => eventText({ ...e, type: eventType(db, e), ...eventBangla(db, e) }),
      names: (e) => e.title,
      list: (e) => `/shop-events?tab=${eventUpcoming(e, on) ? 'upcoming' : 'earlier'}`,
      hit: (e) => ({ id: e.id, title: e.title, sub: join(eventType(db, e), e.venue), date: e.date, link: `/shop-event?id=${e.id}` }),
    };
  },
  bookings: (ctx) => {
    const { db } = ctx;
    const on = dhakaDate(db.now.getTime());
    const when = (b) => (bookingUpcoming(b, on) ? 'upcoming' : 'earlier');
    return {
      rows: newest(db.all('Bookings'), (b) => `${b.date}|${b.start}`),
      text: (b) => bookingText(bookingSeen(ctx, b)),
      list: (b) => `/events?when=${when(b)}`,
      hit: (b) => {
        const seen = bookingSeen(ctx, b);
        return { id: b.id, title: seen.title, sub: join(seen.kind, seen.organiser || seen.customer), date: seen.date, link: `/events?when=${when(b)}&q=${address(b.number)}&open=${b.id}` };
      },
    };
  },
  registrations: (ctx) => {
    if (!ctx.can('events.manage')) return null;
    const event = nameOf(ctx.db.all('Shop_Events').map((e) => ({ id: e.id, name: e.title })));
    return {
      rows: newest(ctx.db.all('Event_Registrations'), (r) => r.created_at),
      text: registrationText,
      list: () => '',
      hit: (r) => ({ id: r.id, title: r.name, sub: join(r.code, event(r.event_id)), link: `/shop-event?id=${r.event_id}&reg=${r.id}` }),
    };
  },
  orders: (ctx) => {
    if (!ctx.can('books.orders')) return null;
    const publisher = nameOf(ctx.db.all('Suppliers'));
    return {
      rows: newest(ctx.db.all('Special_Orders'), (o) => o.created_at),
      text: (o) => orderText({ ...o, publisher: publisher(o.publisher_id) }),
      list: () => '/books/orders',
      hit: (o) => ({ id: o.id, title: o.customer_name, sub: join(o.number, o.title), date: o.date, link: `/books/orders?q=${address(o.number)}&open=${o.id}` }),
    };
  },
  tasks: (ctx) => {
    const { db } = ctx;
    // The Tasks page is theirs who see everyone's tasks or have a staff record.
    if (!ctx.can('tasks.view_all') && !staffOfUser(db, ctx.user.id)) return null;
    const who = nameOf([...db.all('Users').map((u) => ({ id: u.id, name: u.display_name })), ...db.all('Staff')]);
    // The list of earlier tasks a task is on: done, or given by this person.
    const which = (t) => (t.status !== 'open' ? 'done' : t.created_by === ctx.user.id ? 'given' : '');
    return {
      rows: newest(db.live('Tasks').filter((t) => maySeeTask(ctx, t)), (t) => `${t.due_date} ${t.due_time || ''}`),
      text: taskText(db),
      list: (t) => (which(t) ? `/tasks?which=${which(t)}` : ''),
      recent: db.all('Year_Archives').length > 0,
      hit: (t) => ({
        id: t.id, title: t.title, sub: who(t.staff_id) || who(t.user_id), date: t.due_date,
        link: t.status === 'open' ? `/tasks?date=${t.due_date}&task=${t.id}` : `/tasks?which=done&q=${address(t.title)}&open=${t.id}`,
      }),
    };
  },
  documents: (ctx) => ctx.can('intake.upload') && {
    rows: newest(libraryFiles(ctx), (f) => f.created_at),
    text: fileText,
    list: () => '/documents',
    hit: (f) => ({
      id: f.id, title: f.title || f.name, sub: join(f.doc_no, ...f.records.map((r) => r.label)), date: f.doc_date, amount: f.amount,
      link: `/documents?q=${address(f.title || f.name)}&id=${f.id}`,
    }),
  },
  // Every Setup list the person may open (departments, event partners,
  // task categories and the rest), by a record's name in either language.
  setup: (ctx) => {
    const keys = Object.keys(LISTS).filter((k) => ctx.can(LISTS[k].perm));
    return keys.length > 0 && {
      rows: byName(keys.flatMap((k) => ctx.db.all(LISTS[k].table).filter((r) => r.status !== 'deleted').map((r) => ({ ...r, path: LIST_PATH[LISTS[k].page] })))),
      text: (r) => `${r.name} ${r.name_bn || ''}`,
      names: (r) => `${r.name} ${r.name_bn || ''}`,
      list: (r) => r.path,
      hit: (r) => ({ id: r.id, title: r.name, sub: r.name_bn || '', link: r.path }),
    };
  },
  notices: (ctx) => {
    // Procedures have a page only for those with a staff record.
    const procedures = Boolean(staffOfUser(ctx.db, ctx.user.id));
    return {
      rows: newest(docsFor(ctx).filter((d) => d.kind === 'announcement' || procedures), (d) => d.published_at || ''),
      text: docText,
      list: () => '',
      hit: (d) => ({ id: d.id, title: d.title, sub: '', date: (d.published_at || '').slice(0, 10), link: d.kind === 'announcement' ? '/notices' : '/procedures' }),
    };
  },
};

// One kind's answer: its first rows, how many were found (to COUNT_TO; `more`
// when there may be others), and the list most of them are on. With
// nothing found exactly, the same rows are gone through once more for
// names a small spelling mistake away (`close`; no list is offered, as the
// list's own search wouldn't find them).
function look(kind, found, match, closeMatch) {
  const rows = found.rows.slice(0, SCAN);
  const items = [];
  const lists = new Map();
  let total = 0;
  const count = (row) => {
    total++;
    if (total <= COUNT_TO && items.length < SHOWN) items.push({ kind, ...found.hit(row) });
    return total > COUNT_TO;
  };
  for (const row of rows) {
    if (!match(found.text(row))) continue;
    if (count(row)) break;
    const list = found.list(row);
    if (list) lists.set(list, (lists.get(list) || 0) + 1);
  }
  const close = !total && Boolean(found.names && closeMatch);
  if (close) rows.some((row) => closeMatch(found.names(row)) && count(row));
  const [all] = [...lists].sort((a, b) => b[1] - a[1]);
  return {
    kind, items, total: Math.min(total, COUNT_TO), more: total > COUNT_TO || found.rows.length > SCAN, recent: Boolean(found.recent), close,
    all: all ? { link: all[0], total: all[1] } : null,
  };
}

function searchAll(ctx, { q }) {
  const match = q.trim().length >= MIN_TYPED ? matcher(q) : null;
  const groups = [];
  if (!match) return { groups };
  const closeMatch = closeMatcher(q);
  for (const [kind, of] of Object.entries(KINDS)) {
    const found = of(ctx);
    if (!found) continue;
    const group = look(kind, found, match, closeMatch);
    if (group.total) groups.push(group);
  }
  return { groups };
}

export const SEARCH_HANDLERS = { 'search.all': searchAll };
