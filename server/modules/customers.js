// Customers, membership cards and loyalty cards (rulebook 12). Managers and
// shareholders only (customers.view, customers.manage), enforced here.
//   A customer is kept once, by mobile in its 11-digit form 01XXXXXXXXX,
//   which every customer has; an email another customer has is asked about
//   ("same person?") before saving.
//   A membership card keeps its paper number (one customer each), lasts
//   members.valid_years and is renewed from its expiry date, or from the
//   day of renewal once it has lapsed.
//   A loyalty card isn't tracked drink by drink: each full card is one free
//   drink; a second on the same day for the same customer is asked about.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { typedPage } from '../kernel/paging.js';
import { CUSTOMER_TYPES } from '../../shared/lists/order.js';
import { setting } from '../kernel/settings.js';
import { mobileOf } from '../../shared/lib/digits.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
const today = (db) => new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
const addYears = (date, n) => `${Number(date.slice(0, 4)) + n}${date.slice(4)}`;
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
// A card is "ending soon" within this many days of its expiry.
const ENDING_DAYS = 30;

// The customer with this mobile (11-digit form), made if new.
export function customerFor(db, name, mobile, email) {
  const found = db.all('Customers').find((c) => c.mobile === mobile && c.status === 'active');
  if (found) return found.id;
  return db.insert('Customers', { name, mobile, email: email || '', note: '', status: 'active' }).id;
}

// Each customer's card in use (the one that runs longest), by customer.
export function cardsInUse(db) {
  const cards = new Map();
  for (const c of db.all('Member_Cards')) {
    if (c.status === 'active' && !(cards.has(c.customer_id) && cards.get(c.customer_id).expires_on >= c.expires_on)) cards.set(c.customer_id, c);
  }
  return cards;
}
const activeCard = (db, customerId) => cardsInUse(db).get(customerId) || null;

function cardState(card, on) {
  if (!card) return '';
  if (card.expires_on < on) return 'expired';
  return card.expires_on <= addDays(on, ENDING_DAYS) ? 'ending' : 'active';
}

function freeDrinks(db, customerId) {
  const mine = db.all('Free_Drinks').filter((f) => f.customer_id === customerId && f.status === 'active');
  return { free: mine.length, last: mine.map((f) => f.date).sort().pop() || '', bought: mine.length * setting(db, 'loyalty.drinks_per_free') };
}

function row(db, c, on) {
  const card = activeCard(db, c.id);
  return {
    id: c.id, version: c.version, name: c.name, mobile: c.mobile, email: c.email, note: c.note, status: c.status,
    member: card ? { id: card.id, number: card.number, issued_on: card.issued_on, expires_on: card.expires_on, state: cardState(card, on) } : null,
    loyalty: freeDrinks(db, c.id),
  };
}

// What the list's search looks through (Search everything uses it too):
// `member` is the customer's card in use, when there is one.
export const customerText = (c) => `${c.name} ${c.mobile} ${c.email} ${c.member ? c.member.number : ''} ${c.note}`;

// A customer under each of the list's types, and their facts for its "Sort
// by" (shared/lists/order.js): a member is coloured as one whatever else.
const IS = { members: (c) => Boolean(c.member), loyalty: (c) => c.loyalty.free > 0, others: (c) => !c.member && !c.loyalty.free };
const customerFacts = (c) => ({ type: CUSTOMER_TYPES.find((id) => IS[id](c)), at: c.created_at, name: c.name });

// The list: its types (members, loyalty, others) with counts, search by
// any detail (name, any part of the mobile, email, member number, note),
// the member card's state, and the order asked for (A to Z when not given).
function list(ctx, query) {
  const { db } = ctx;
  const on = today(db);
  let rows = db.all('Customers').filter((c) => c.status === 'active').map((c) => ({ ...row(db, c, on), _row: c._row, created_at: c.created_at }));
  if (query.state) rows = rows.filter((c) => c.member && c.member.state === query.state);
  const result = typedPage(rows, query, customerText, { of: customerFacts, order: CUSTOMER_TYPES, usual: 'name', keyOf: (c) => c.name.toLowerCase(), ascending: true, is: (c, type) => IS[type](c) });
  return { ...result, items: result.items.map(({ _row, created_at: _c, ...c }) => c) };
}

// One customer: details, cards with their history, and what they ordered
// and booked.
function get(ctx, { id }) {
  const { db } = ctx;
  const c = db.get('Customers', id);
  if (!c) throw new AppError('NOT_FOUND');
  const users = new Map(db.all('Users').map((u) => [u.id, u.display_name]));
  const cards = db.all('Member_Cards').filter((x) => x.customer_id === id).sort((a, b) => (a.issued_on < b.issued_on ? 1 : -1));
  const history = [
    ...cards.flatMap((x) => [
      { date: x.issued_on, what: 'issued', number: x.number, file_id: x.file_id },
      ...(x.renewals || []).map((r) => ({ date: r.on, what: 'renewed', number: x.number, to: r.to })),
      ...(x.status === 'cancelled' ? [{ date: x.updated_at.slice(0, 10), what: 'card_cancelled', number: x.number, reason: x.cancel_reason }] : []),
    ]),
    ...db.all('Free_Drinks').filter((f) => f.customer_id === id).flatMap((f) => [
      { date: f.date, what: 'free_drink', id: f.id, file_id: f.file_id, can_cancel: f.status === 'active' },
      ...(f.status === 'cancelled' ? [{ date: f.updated_at.slice(0, 10), what: 'free_cancelled', reason: f.cancel_reason, by: users.get(f.cancelled_by) || '' }] : []),
    ]),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  const orders = db.all('Special_Orders').filter((o) => mobileOf(o.phone) && mobileOf(o.phone) === c.mobile)
    .map((o) => ({ id: o.id, number: o.number, date: o.date, title: o.title, qty: o.qty, status: o.status }));
  const bookings = db.all('Bookings').filter((b) => b.customer_id === id).map((b) => ({ id: b.id, number: b.number, date: b.date, title: b.title, status: b.status }));
  // A member's discounts, as set and given in Loyverse (shown, never worked out here).
  const offers = activeCard(db, id) ? { books: setting(db, 'members.discount_books'), food: setting(db, 'members.discount_food'), drinks: setting(db, 'members.discount_drinks') } : null;
  return { ...row(db, c, today(db)), history, orders, bookings, offers };
}

function save(ctx, input) {
  const { db } = ctx;
  const mobile = mobileOf(input.mobile);
  const fields = {};
  if (!mobile) fields.mobile = { code: 'val.mobile', params: {} };
  const same = mobile && db.all('Customers').find((c) => c.id !== input.id && c.mobile === mobile && c.status === 'active');
  if (same) fields.mobile = { code: 'val.mobile_taken', params: { name: same.name } };
  const email = (input.email || '').toLowerCase();
  const sameEmail = email && !input.different_person && db.all('Customers').find((c) => c.id !== input.id && c.status === 'active' && (c.email || '').toLowerCase() === email);
  if (sameEmail && !same) fields.email = { code: 'val.email_taken', params: { name: sameEmail.name } };
  if (Object.keys(fields).length) throw fieldError(fields);
  const values = { name: input.name.trim(), mobile, email: input.email || '', note: input.note || '', status: input.status || 'active' };
  if (!input.id) return saved(db.insert('Customers', values).id);
  const c = db.get('Customers', input.id);
  if (!c) throw new AppError('NOT_FOUND');
  return saved(db.update('Customers', c, values, input.version).id);
}

// The next paper number not used by any card.
function nextNumber(db) {
  return db.all('Member_Cards').reduce((max, c) => Math.max(max, c.number || 0), 0) + 1;
}

export function addCard(ctx, input) {
  const { db } = ctx;
  const c = db.get('Customers', input.customer_id);
  if (!c) throw fieldError({ customer_id: { code: 'val.not_found', params: {} } });
  const taken = db.all('Member_Cards').find((x) => x.number === input.number && x.status === 'active' && x.customer_id !== c.id);
  if (taken) throw fieldError({ number: { code: 'val.number_taken', params: { name: (db.get('Customers', taken.customer_id) || { name: '' }).name } } });
  if (activeCard(db, c.id)) throw fieldError({ number: { code: 'val.has_card', params: {} } });
  const issued = input.issued_on || today(db);
  const row = db.insert('Member_Cards', {
    customer_id: c.id, number: input.number, issued_on: issued, expires_on: addYears(issued, setting(db, 'members.valid_years')),
    renewals: [], file_id: input.file_id || '', status: 'active', cancel_reason: '', purchase: input.purchase || 0,
  });
  return saved(row.id, { expires_on: row.expires_on });
}

// A card given at the counter, with the purchase it was given for: under
// the minimum (members.min_purchase) the person is warned, and only a
// shareholder may give it anyway (below_min).
function addMember(ctx, input) {
  const min = setting(ctx.db, 'members.min_purchase');
  if (input.purchase < min && !(input.below_min && ctx.level >= 3)) {
    throw fieldError({ purchase: { code: ctx.level >= 3 ? 'val.below_min_purchase' : 'val.below_min_owner', params: { min } } });
  }
  return addCard(ctx, input);
}

// Renewed from its expiry, or from the day of renewal if it had lapsed. The
// years are today's setting; cards already given keep their dates.
function renew(ctx, { id, on }) {
  const { db } = ctx;
  const card = db.get('Member_Cards', id);
  if (!card || card.status !== 'active') throw new AppError('NOT_FOUND');
  const day = on || today(db);
  const from = card.expires_on >= day ? card.expires_on : day;
  const to = addYears(from, setting(db, 'members.valid_years'));
  db.update('Member_Cards', card, { expires_on: to, renewals: [...(card.renewals || []), { on: day, from, to }] });
  return saved(card.id, { expires_on: to });
}

function cancelCard(ctx, { id, reason }) {
  const { db } = ctx;
  const card = db.get('Member_Cards', id);
  if (!card || card.status !== 'active') throw new AppError('NOT_FOUND');
  db.setReason(reason);
  db.update('Member_Cards', card, { status: 'cancelled', cancel_reason: reason });
  return saved(card.id);
}

// A full loyalty card: one free drink. A second the same day is asked about.
export function freeDrink(ctx, input) {
  const { db } = ctx;
  const c = db.get('Customers', input.customer_id);
  if (!c) throw fieldError({ customer_id: { code: 'val.not_found', params: {} } });
  const date = input.date || today(db);
  const again = db.all('Free_Drinks').some((f) => f.customer_id === c.id && f.date === date && f.status === 'active');
  if (again && !input.confirm_same_day) throw fieldError({ confirm_same_day: { code: 'val.free_same_day', params: {} } });
  const row = db.insert('Free_Drinks', { customer_id: c.id, date, file_id: input.file_id || '', status: 'active', cancel_reason: '', cancelled_by: '' });
  return saved(row.id);
}

function cancelFree(ctx, { id, reason }) {
  const { db } = ctx;
  const f = db.get('Free_Drinks', id);
  if (!f || f.status !== 'active') throw new AppError('NOT_FOUND');
  db.setReason(reason);
  db.update('Free_Drinks', f, { status: 'cancelled', cancel_reason: reason, cancelled_by: ctx.user.id });
  return saved(f.id);
}

// Customers & cards for print and Excel: members, then loyalty customers.
export function customerListDoc(db) {
  const on = today(db);
  const rows = db.all('Customers').filter((c) => c.status === 'active').map((c) => row(db, c, on)).sort((a, b) => a.name.localeCompare(b.name));
  const col = (id, type = 'text') => ({ label: { t: id, p: {} }, type });
  const STATE = { active: 'cust.state.active', ending: 'cust.state.ending', expired: 'cust.state.expired' };
  return {
    title: { t: 'nav.customers', p: {} },
    sub: [{ t: 'rep.as_of', p: { date: { d: on } } }],
    blocks: [
      { kind: 'section', title: { t: 'cust.tab.members', p: {} } },
      { kind: 'table', columns: [col('cust.number', 'count'), col('users.name'), col('cust.mobile'), col('cust.email'), col('cust.issued_on'), col('cust.until_col'), col('money.field.state')],
        rows: rows.filter((c) => c.member).sort((a, b) => a.member.number - b.member.number)
          .map((c) => [{ n: c.member.number }, { s: c.name }, { s: c.mobile }, { s: c.email }, { d: c.member.issued_on }, { d: c.member.expires_on }, { t: STATE[c.member.state], p: {} }]), total: null },
      { kind: 'section', title: { t: 'cust.tab.loyalty', p: {} } },
      { kind: 'table', columns: [col('users.name'), col('cust.mobile'), col('cust.free_drinks', 'count'), col('cust.last_col')],
        rows: rows.filter((c) => c.loyalty.free).map((c) => [{ s: c.name }, { s: c.mobile }, { n: c.loyalty.free }, { d: c.loyalty.last }]), total: null },
    ],
  };
}

export const CUSTOMER_HANDLERS = {
  'customers.list': list,
  'customers.get': get,
  'customers.save': save,
  'members.next': (ctx) => ({ number: nextNumber(ctx.db), min_purchase: setting(ctx.db, 'members.min_purchase') }),
  'members.add': addMember,
  'members.renew': renew,
  'members.cancel': cancelCard,
  'loyalty.free': freeDrink,
  'loyalty.cancel': cancelFree,
};
