// Lists that mix kinds of things (owner's choice, 8 Dec 2026): the few
// families a row can belong to, each part of the app's one colour and one
// line icon wherever it shows, and the ways such a list can be put in order. Used where the server pages a list
// and where the phone holds the whole of it, so both order alike.
//
// A row's facts, as the list gives them: {type, urgent, at, amount, person,
// due, unread, name}. urgent is a number (higher comes first), at the time
// it was made or started waiting, due a date; a row without the fact a
// sort needs comes last.

export const FAMILIES = Object.freeze(['tasks', 'money', 'buying', 'stock', 'events', 'staff']);

// Each part's colour (its name; the shades are in the design tokens) and
// its icon, the same in the menu, a page's title, a list's types and its
// rows: the families first, then documents (indigo), shareholders (olive),
// the daily shift (sky), and reports, setup and all else (other).
export const PART_ICONS = Object.freeze({
  money: 'money', buying: 'bag', staff: 'badge', events: 'star', tasks: 'check', stock: 'book',
  indigo: 'log', olive: 'users', sky: 'daily', other: 'settings',
});

export const SORTS = Object.freeze(['urgent', 'newest', 'waiting', 'type', 'largest', 'smallest', 'person', 'due', 'unread', 'name']);

// Each list's choices of order, its usual one first.
export const LIST_SORTS = Object.freeze({
  waiting: ['urgent', 'newest', 'waiting', 'type', 'largest', 'smallest', 'person'],
  notifications: ['newest', 'unread', 'urgent', 'type'],
  money: ['newest', 'urgent', 'waiting', 'type', 'largest', 'smallest', 'person'],
  tasks: ['urgent', 'due', 'person', 'type'],
  task_history: ['newest', 'person', 'name', 'type'],
  documents: ['newest', 'name', 'type', 'largest', 'smallest', 'person'],
  customers: ['name', 'newest', 'type'],
});

// Customers & cards' types: a member also shows under Loyalty with a free
// drink to their name.
export const CUSTOMER_TYPES = Object.freeze(['members', 'loyalty', 'others']);

const missing = (v) => v === undefined || v === null || v === '';
const plain = (v) => (typeof v === 'string' ? v.toLowerCase() : v);
const by = (key, down = false) => (a, b) => {
  if (missing(a[key]) || missing(b[key])) return missing(a[key]) - missing(b[key]);
  const x = plain(a[key]);
  const y = plain(b[key]);
  if (x === y) return 0;
  return (x < y ? -1 : 1) * (down ? -1 : 1);
};

const COMPARE = {
  urgent: (a, b) => (b.urgent || 0) - (a.urgent || 0),
  newest: by('at', true),
  waiting: by('at'),
  largest: by('amount', true),
  smallest: by('amount'),
  person: by('person'),
  due: by('due'),
  unread: (a, b) => Boolean(b.unread) - Boolean(a.unread),
  name: by('name'),
};

// The rows in the order asked for; rows that tie keep the order they came
// in. of: a row's facts; order: the list's types, for "by type".
export function arrange(rows, sort, of = (row) => row, order = FAMILIES) {
  const rank = (f) => order.indexOf(f.type) + 1 || order.length + 1;
  const compare = sort === 'type' ? (a, b) => rank(a) - rank(b) : COMPARE[sort];
  if (!compare) return rows;
  return rows.map((row) => [row, of(row)]).sort((a, b) => compare(a[1], b[1])).map(([row]) => row);
}

// How many rows of each type there are, for the type tabs: only the
// types present, in the list's order.
export function typeCounts(rows, of = (row) => row, order = FAMILIES) {
  const counts = new Map();
  for (const row of rows) counts.set(of(row).type, (counts.get(of(row).type) || 0) + 1);
  return order.filter((id) => counts.has(id)).map((id) => ({ id, count: counts.get(id) }));
}
