// Search everything (rulebook 20): one question asked of every list the
// person may open today. Each kind is found by its own list's words and
// shown by its own list's rule of who sees what (both imported from the
// list's module, so they can't drift apart), with the shared matcher. A
// kind the person may not list is left out whole: no rows, no count.
// Tables are read once each, from the cache; the busy ones (money entries,
// tasks, deliveries, leave) from the open years alone. Never looked in:
// passwords and PINs, sessions and devices, the activity log, settings,
// emails waiting to go, notifications, backups. Of pay, loans and letters
// only whose and when: never an amount of salary or the words of a letter.

import { closeMatcher, matcher } from '../../shared/lib/search.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { staffOfUser, staffText } from './staff.js';
import { cardsInUse, customerText } from './customers.js';
import { bookText, deliveryText } from './books.js';
import { entryKey, entrySeen, entryText, lookups, view as entryView } from './money.js';
import { supplierListed, supplierText } from './suppliers.js';
import { eventText, eventType, eventUpcoming, registrationText } from './shop-events.js';
import { eventBangla } from './event-words.js';
import { bookingSeen, bookingText, bookingUpcoming } from './bookings.js';
import { orderText } from './special-orders.js';
import { maySeeTask, taskText } from './tasks.js';
import { fileText, libraryFiles } from './library.js';
import { docText, docsFor } from './docs.js';
import { cafeOrderText } from './cafe-orders.js';
import { promotionOpen, promotionText } from './promotions.js';
import { requisitionText } from './requisitions.js';
import { takesShown } from './stocktake.js';
import { claimsSeen } from './claims.js';
import { leaveText } from './leave.js';
import { payOpenTo } from './payroll.js';
import { recordSeen, reviewsSeen } from './performance.js';
import { separationsListed } from './separation.js';
import { applicantText } from './recruitment.js';
import { incidentText, trainingText } from './hr-records.js';
import { userText } from './users.js';
import { roleById } from '../../shared/schema/permissions.js';
import { LISTS } from '../../shared/lists/lists.js';

// The page each Setup list is on.
const LIST_PATH = { hr: '/setup/hr', money: '/setup/recurring', tasks: '/setup/tasks', cafe: '/setup/cafe', partners: '/setup/partners', recruitment: '/recruitment/vacancies', assets: '/assets' };
// The other small lists kept by name on a page of their own: [table, the
// permission its page reads it with, the page, which rows it shows (all
// but deleted ones, unless said)].
const NAMED = [
  ['Money_Accounts', 'acc.setup', '/setup/money'], ['Expense_Categories', 'acc.setup', '/setup/money'],
  ['Due_Contacts', 'acc.setup', '/setup/money'], ['Shareholders', 'acc.setup', '/setup/money'],
  ['Leave_Types', 'setup.hr', '/settings/leave'], ['Holidays', 'setup.hr', '/settings/leave'],
  ['Shifts', 'schedule.manage', '/rota', (s) => s.status === 'active'], ['Teams', 'tasks.manage', '/tasks/repeating'],
  ['Event_Types', 'events.manage', '/shop-events?tab=types'], ['Roles', 'users.manage', '/users'],
];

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
// Anyone a record names, by sign-in or staff record.
const people = (db) => nameOf([...db.all('Users').map((u) => ({ id: u.id, name: u.display_name })), ...db.all('Staff')]);
// A page that is theirs who hold `perm` (everyone's rows) or have a staff record (their own).
const selfOr = (ctx, perm) => ctx.can(perm) || Boolean(staffOfUser(ctx.db, ctx.user.id));
// Whether closed years have been put away: the busy tables are then looked in from the open years.
const yearsClosed = (db) => db.all('Year_Archives').length > 0;

// Each kind, for this person: null when they may not list it, else
//   rows   the rows they see, best first (A to Z, or newest first)
//   text   a row's words, as its list searches them
//   hit    a row as a result: {id, title, sub, link} and, for the screen to
//          write in the person's language, {date, amount}
//   list   the address of the list a row is on ("See all"), when it is on one
//   recent true when only the open years were looked in
//   names  a row's name, where a small spelling mistake is forgiven when
//          nothing matches exactly (never numbers, mobiles, dates or codes)
// Results come in this order: people first, then stock, money, buying,
// events, tasks, staff matters, documents, announcements and setup.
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
      list: () => '/customers',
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
  cafe_items: (ctx) => ctx.can('cafe.view') && {
    rows: byName(ctx.db.all('Cafe_Items')),
    text: (i) => `${i.name} ${i.name_bn} ${i.aliases} ${i.category} ${i.loyverse_name}`,
    names: (i) => `${i.name} ${i.name_bn}`,
    list: () => '',
    hit: (i) => ({ id: i.id, title: i.name, sub: join(i.name_bn, i.category), link: '/cafe/items' }),
  },
  stocktakes: (ctx) => ctx.can('books.adjust') && {
    rows: takesShown(ctx.db),
    text: (s) => `${s.number} ${s.date}`,
    list: () => '',
    hit: (s) => ({ id: s.id, title: s.number, sub: '', date: s.date, link: '/books/stocktake' }),
  },
  money: (ctx) => {
    if (!ctx.can('acc.entry')) return null;
    const { db } = ctx;
    const names = lookups(db);
    return {
      rows: newest(db.live('Transactions').filter(entrySeen(ctx)), entryKey),
      text: (e) => entryText(entryView(e, names)),
      list: () => '/money',
      recent: yearsClosed(db),
      hit: (e) => {
        const v = entryView(e, names);
        return {
          id: e.id, title: v.party || v.category || join(v.account, v.to_account), sub: join(v.ref, v.note), date: v.date, amount: v.amount,
          link: `/money?q=${e.id}&open=${e.id}`,
        };
      },
    };
  },
  loans: (ctx) => {
    if (!ctx.can('acc.shareholders')) return null;
    const holder = nameOf(ctx.db.all('Shareholders'));
    return {
      rows: newest(ctx.db.all('Loans'), (l) => l.number),
      text: (l) => `${l.number} ${holder(l.shareholder_id)} ${l.note} ${l.opened}`,
      list: () => '',
      hit: (l) => ({ id: l.id, title: l.number, sub: join(holder(l.shareholder_id), l.note), date: l.opened, link: '/shareholders' }),
    };
  },
  // Expense claims: one's own, and those one is to decide or pay.
  claims: (ctx) => {
    if (!selfOr(ctx, 'acc.expense')) return null;
    const { db } = ctx;
    const staff = nameOf(db.all('Staff'));
    const category = nameOf(db.all('Expense_Categories'));
    return {
      rows: newest(claimsSeen(ctx), (c) => c.created_at),
      text: (c) => `${staff(c.staff_id)} ${category(c.category_id)} ${c.date} ${c.amount} ${c.note}`,
      list: () => '',
      hit: (c) => ({ id: c.id, title: category(c.category_id), sub: join(staff(c.staff_id), c.note), date: c.date, amount: c.amount, link: '/claims' }),
    };
  },
  // Leave: everyone's for those who approve it, else one's own.
  suppliers: (ctx) => ctx.can('acc.view_all') && {
    rows: byName(ctx.db.all('Suppliers').filter(supplierListed)),
    text: supplierText,
    names: (s) => s.name,
    list: (s) => `/suppliers?kind=${s.kind}`,
    hit: (s) => ({ id: s.id, title: s.name, sub: join(s.phone, s.supplies), link: `/suppliers?kind=${s.kind}&q=${address(s.name)}&open=${s.id}` }),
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
  requisitions: (ctx) => {
    if (!ctx.can('books.view')) return null;
    const publisher = nameOf(ctx.db.all('Suppliers'));
    return {
      rows: newest(ctx.db.all('Requisitions'), (r) => `${r.date}|${r.created_at}`),
      text: (r) => requisitionText({ ...r, publisher: publisher(r.publisher_id) }),
      list: () => '/books/reqs',
      hit: (r) => ({ id: r.id, title: r.number, sub: publisher(r.publisher_id), date: r.date, link: `/books/req?id=${r.id}` }),
    };
  },
  // The stock counts on the page: the one under way and the last ones applied.
  deliveries: (ctx) => {
    if (!ctx.can('books.view')) return null;
    const { db } = ctx;
    const publisher = nameOf(db.all('Suppliers'));
    return {
      rows: newest(db.live('Deliveries'), (d) => `${d.date}|${d.created_at}`),
      text: (d) => deliveryText({ ...d, publisher: publisher(d.publisher_id) }),
      list: () => '/books/deliveries',
      recent: yearsClosed(db),
      hit: (d) => ({ id: d.id, title: publisher(d.publisher_id) || d.id, sub: d.challan, date: d.date, link: `/books/deliveries?q=${d.id}&open=${d.id}` }),
    };
  },
  cafe_orders: (ctx) => {
    if (!ctx.can('cafe.view')) return null;
    const vendor = nameOf(ctx.db.all('Suppliers'));
    return {
      rows: newest(ctx.db.all('Cafe_Orders'), (o) => `${o.date}|${o.created_at}`),
      text: (o) => cafeOrderText({ ...o, vendor: vendor(o.vendor_id) }),
      list: () => '/cafe/orders',
      hit: (o) => ({ id: o.id, title: o.number, sub: vendor(o.vendor_id), date: o.date, link: `/cafe/order?id=${o.id}` }),
    };
  },
  // Loans by number, shareholder and note: what is owed on one is on its page alone.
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
  promotions: (ctx) => ctx.can('customers.view') && {
    rows: newest(ctx.db.all('Promotions'), (p) => p.created_at),
    text: promotionText,
    list: (p) => `/promotions?tab=${promotionOpen(p) ? 'open' : 'done'}`,
    hit: (p) => ({ id: p.id, title: p.subject, sub: p.number, link: `/promotion?id=${p.id}` }),
  },
  tasks: (ctx) => {
    const { db } = ctx;
    if (!selfOr(ctx, 'tasks.view_all')) return null;
    const who = people(db);
    // The list of earlier tasks a task is on: done, or given by this person.
    const which = (t) => (t.status !== 'open' ? 'done' : t.created_by === ctx.user.id ? 'given' : '');
    return {
      rows: newest(db.live('Tasks').filter((t) => maySeeTask(ctx, t)), (t) => `${t.due_date} ${t.due_time || ''}`),
      text: taskText(db),
      list: (t) => (which(t) ? `/tasks?which=${which(t)}` : ''),
      recent: yearsClosed(db),
      hit: (t) => ({
        id: t.id, title: t.title, sub: who(t.staff_id) || who(t.user_id), date: t.due_date,
        link: t.status === 'open' ? `/tasks?date=${t.due_date}&task=${t.id}` : `/tasks?which=done&q=${address(t.title)}&open=${t.id}`,
      }),
    };
  },
  repeating: (ctx) => {
    if (!ctx.can('tasks.manage')) return null;
    const who = people(ctx.db);
    return {
      rows: [...ctx.db.all('Task_Templates')].sort((a, b) => a.title.localeCompare(b.title)),
      text: (t) => `${t.title} ${t.details} ${who(t.staff_id) || who(t.user_id)}`,
      list: () => '',
      hit: (t) => ({ id: t.id, title: t.title, sub: who(t.staff_id) || who(t.user_id), link: '/tasks/repeating' }),
    };
  },
  leave: (ctx) => {
    const { db } = ctx;
    if (!selfOr(ctx, 'leave.approve')) return null;
    const all = ctx.can('leave.approve');
    const me = all ? null : staffOfUser(db, ctx.user.id);
    const staff = nameOf(db.all('Staff'));
    return {
      rows: newest(db.live('Leaves').filter((l) => all || l.staff_id === me.id), (l) => l.from),
      text: leaveText(db),
      list: () => (all ? '/leave' : ''),
      recent: yearsClosed(db),
      hit: (l) => ({
        id: l.id, title: staff(l.staff_id), sub: l.reason, date: l.from,
        link: all ? `/leave?q=${address(`${staff(l.staff_id)} ${l.from}`)}&open=${l.id}` : '/leave',
      }),
    };
  },
  // Payslips as issued, by whose and which month: one's own, or anyone's
  // for those who see salaries. Never a figure.
  payslips: (ctx) => {
    if (!selfOr(ctx, 'payroll.view')) return null;
    const { db } = ctx;
    const staff = new Map(db.all('Staff').map((s) => [s.id, s]));
    const whose = (slip) => staff.get(slip.staff_id) || { name: '', number: '' };
    return {
      rows: newest(db.all('Payslips').filter((slip) => slip.status === 'issued' && payOpenTo(ctx, whose(slip))), (slip) => slip.month),
      text: (slip) => `${whose(slip).name} ${whose(slip).number} ${slip.month} ${slip.period_from} ${slip.period_to}`,
      list: () => '',
      hit: (slip) => ({ id: slip.id, title: whose(slip).name, sub: slip.month, link: `/payslip?id=${slip.id}` }),
    };
  },
  // Reviews by whose and when (never a score or a comment): one's own once
  // shared, and those of the people one reviews.
  reviews: (ctx) => {
    if (!selfOr(ctx, 'performance.manage')) return null;
    const { mine, theirs } = reviewsSeen(ctx);
    const staff = nameOf(ctx.db.all('Staff'));
    return {
      rows: newest([...mine, ...theirs], (r) => r.to),
      text: (r) => `${staff(r.staff_id)} ${r.from} ${r.to}`,
      list: () => '',
      hit: (r) => ({ id: r.id, title: staff(r.staff_id), sub: '', date: r.to, link: '/reviews' }),
    };
  },
  // Plans, recognitions, disciplinary records and notes, each as its own
  // rule shows it: one's own beside one's reviews, another's on their staff page.
  records: (ctx) => {
    if (!selfOr(ctx, 'staff.view')) return null;
    const { db } = ctx;
    const me = staffOfUser(db, ctx.user.id);
    const own = (r) => Boolean(me) && r.staff_id === me.id;
    const seen = recordSeen(ctx);
    const staff = nameOf(db.all('Staff'));
    return {
      rows: newest(db.all('Staff_Records').filter((r) => seen(r) && (own(r) || ctx.can('staff.view'))), (r) => r.date),
      text: (r) => `${r.title} ${staff(r.staff_id)} ${r.date}`,
      list: () => '',
      hit: (r) => ({ id: r.id, title: r.title, sub: staff(r.staff_id), date: r.date, link: own(r) ? '/reviews' : `/staff/one?id=${r.staff_id}&tab=records` }),
    };
  },
  // Letters by title, person and day: their words (an offer's salary) are on the letter alone.
  letters: (ctx) => {
    if (!ctx.can('staff.view')) return null;
    const staff = nameOf(ctx.db.all('Staff'));
    const day = (l) => (l.issued_at || '').slice(0, 10);
    return {
      rows: newest(ctx.db.all('Letters'), (l) => l.issued_at),
      text: (l) => `${l.title} ${staff(l.staff_id)} ${day(l)}`,
      list: () => '',
      hit: (l) => ({ id: l.id, title: l.title, sub: staff(l.staff_id), date: day(l), link: `/letter?id=${l.id}` }),
    };
  },
  applicants: (ctx) => ctx.can('recruitment.manage') && {
    rows: byName(ctx.db.all('Applicants')),
    text: applicantText,
    names: (a) => a.name,
    list: () => '/recruitment',
    hit: (a) => ({ id: a.id, title: a.name, sub: join(a.position, a.phone), link: `/recruitment?q=${address(a.name)}&open=${a.id}` }),
  },
  // Incidents and complaints (the page's first list, which a link can
  // search) and training sessions (its second, which opens as it is).
  hr_records: (ctx) => {
    if (!ctx.can('staff.edit')) return null;
    const { db } = ctx;
    const incident = incidentText(db);
    return {
      rows: newest([...db.all('Incidents').map((r) => ({ ...r, incident: true })), ...db.all('Trainings')], (r) => r.date),
      text: (r) => (r.incident ? incident(r) : trainingText(r)),
      list: (r) => (r.incident ? '/hr-records' : ''),
      hit: (r) => ({
        id: r.id, title: r.title, sub: r.incident ? r.customer : r.trainer, date: r.date,
        link: r.incident ? `/hr-records?q=${address(r.title)}&open=${r.id}` : '/hr-records',
      }),
    };
  },
  // People leaving, while they are on the Leaving page: by name and last day.
  leaving: (ctx) => {
    if (!ctx.can('separation.manage')) return null;
    const staff = nameOf(ctx.db.all('Staff'));
    return {
      rows: newest(separationsListed(ctx.db), (x) => x.last_day),
      text: (x) => `${staff(x.staff_id)} ${x.last_day}`,
      list: () => '',
      hit: (x) => ({ id: x.id, title: staff(x.staff_id), sub: '', date: x.last_day, link: `/leaving/one?id=${x.id}` }),
    };
  },
  // Sign-ins by name, username and state, with a role of the shop's own
  // making: nothing of how anyone signs in.
  documents: (ctx) => ctx.can('intake.upload') && {
    rows: newest(libraryFiles(ctx), (f) => f.created_at),
    text: fileText,
    list: () => '/documents',
    hit: (f) => ({
      id: f.id, title: f.title || f.name, sub: join(f.doc_no, ...f.records.map((r) => r.label)), date: f.doc_date, amount: f.amount,
      link: `/documents?q=${address(f.title || f.name)}&id=${f.id}`,
    }),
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
  users: (ctx) => ctx.can('users.manage') && {
    rows: [...ctx.db.all('Users')].sort((a, b) => a.display_name.localeCompare(b.display_name)),
    text: userText,
    list: () => '/users',
    hit: (u) => {
      const role = roleById(u.role_id) || {};
      return { id: u.id, title: u.display_name, sub: join(u.username, role.custom ? role.name : ''), link: `/users?q=${address(u.username)}&open=${u.id}` };
    },
  },
  // Every Setup list the person may open (departments, event partners,
  // task categories and the rest) and the other small lists kept by name
  // (money accounts, leave types, shifts, teams …), by a record's name in
  // either language.
  setup: (ctx) => {
    const lists = [...Object.values(LISTS).map((l) => [l.table, l.perm, LIST_PATH[l.page]]), ...NAMED].filter(([, perm]) => ctx.can(perm));
    return lists.length > 0 && {
      rows: byName(lists.flatMap(([table, , path, shown = (r) => r.status !== 'deleted']) => ctx.db.all(table).filter(shown).map((r) => ({ ...r, path })))),
      text: (r) => `${r.name} ${r.name_bn || ''}`,
      names: (r) => `${r.name} ${r.name_bn || ''}`,
      list: (r) => r.path,
      hit: (r) => ({ id: r.id, title: r.name, sub: r.name_bn || '', link: r.path }),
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
