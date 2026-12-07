// Search everything (search.all) on the real server bundle: each kind found
// by the words its own list is searched by, five rows a kind with its
// count, only the kinds a person may list, nothing private in any reply,
// and what one search costs in calls to Google.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const b64 = (text) => Buffer.from(text).toString('base64');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// A date as the app shows it: "3 Dec 2026".
const shown = (date) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

const SALARY = 98765;
const NID = '1990555777';
const PIN = '2468';
const KEY = 'GEM-SECRET-42';

// A shop with something of every kind. Midday, so no test meets midnight.
function busyShop() {
  const s = shop();
  const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  s.today = today;
  const id = (reply) => reply.data.record_id;
  const users = s.call(s.owner, 'users.list', {}).data.items;
  const userId = (name) => users.find((u) => u.username === name).id;
  const staff = (fields) => id(s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', joined_on: plus(today, -400), days_off: [], ...fields }));
  s.ids.sumi = staff({ name: 'Sumi Akter', user_id: userId('staff'), phone: '01712345678', position: 'Barista', salary: SALARY, nid: NID, pin: PIN });
  s.ids.rafi = staff({ name: 'Rafi Ahmed', user_id: userId('manager'), salary: SALARY });
  setSettings(s, 'reading', { 'intake.gemini_key': KEY });

  s.ids.arif = id(s.call(s.manager, 'customers.save', { name: 'Arif Hossain', mobile: '01811000001', status: 'active' }));
  s.call(s.manager, 'members.add', { customer_id: s.ids.arif, number: 4106, issued_on: plus(today, -30) });
  for (let i = 1; i <= 7; i++) s.call(s.manager, 'customers.save', { name: `Regular ${i}`, mobile: `0181200000${i}`, status: 'active' });

  s.ids.sheba = id(s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Sheba Prokash', commission: 25, sell_discount: 0, pays_on: 'delivery', status: 'active' }));
  s.ids.dairy = id(s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Milk Vita', phone: '01911222333', status: 'active' }));
  s.ids.book = id(s.call(s.owner, 'books.save', { title: 'Nodir Gaan', author: 'Humayun', isbn: '9789840000001', publisher_id: s.ids.sheba, printed_price: 400, status: 'active' }));

  const expense = (who, amount, more) => id(s.call(who, 'money.save', { kind: 'expense', date: today, amount, account_id: s.ids.cash, category_id: s.ids.milk, ...more }));
  s.ids.bill = expense(s.owner, 3250, { ref: 'BILL-7781', note: 'Weekly milk' });
  s.ids.small = expense(s.manager, 480, { note: 'Tea leaves' });

  const type = id(s.call(s.manager, 'event_types.save', { name: 'Film night', price: 0, capacity: 30, status: 'active', tasks: [] }));
  s.ids.event = id(s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Pather Panchali', date: plus(today, 7), start: '18:00', end: '20:30', capacity: 30, price: 0, publish: true }));
  s.ids.reg = id(s.call(s.manager, 'registrations.add', { event_id: s.ids.event, name: 'Bina Roy', phone: '01811000002' }));
  s.ids.booking = id(s.call(s.manager, 'bookings.save', { date: plus(today, 10), start: '16:00', end: '18:00', title: 'Poetry evening', kind: 'Reading', organiser: 'Kamal Uddin', phone: '01911000009', people: 20, fee: 0, deposit: 0 }));
  s.ids.order = id(s.call(s.staff, 'books.order.save', { customer_name: 'Dipu', phone: '01811000003', title: 'Aranyak', publisher_id: s.ids.sheba, qty: 1 }));

  s.ids.task = id(s.call(s.manager, 'tasks.create', { title: 'Shelve new arrivals', staff_id: s.ids.sumi, due_date: today }));
  s.ids.float = id(s.call(s.owner, 'tasks.create', { title: 'Count the float', staff_id: s.ids.rafi, due_date: today }));

  s.state.ocr['bill.jpg'] = 'Milk Vita Dairy\nMemo No: 5521\nGrand Total 1140';
  const upload = id(s.call(s.manager, 'intake.upload', { name: 'bill.jpg', mime: 'image/jpeg', data: b64('jpeg bytes of bill.jpg') }));
  s.ids.file = s.call(s.manager, 'intake.get', { id: upload }).data.file.id;

  const doc = (kind, title, audience) => s.call(s.manager, 'docs.save', { kind, title, body: 'From Saturday', audience, staff_ids: [], needs_ack: false, status: 'active' });
  doc('announcement', 'New café menu', 'everyone');
  doc('sop', 'Closing the café', 'managers');
  return s;
}

const search = (s, who, q) => s.call(who, 'search.all', { q });
const groupsOf = (s, who, q) => search(s, who, q).data.groups;
const kindsOf = (s, who, q) => groupsOf(s, who, q).map((g) => g.kind);
const hits = (s, who, q, kind) => (groupsOf(s, who, q).find((g) => g.kind === kind) || { items: [] }).items;
const one = (s, who, q, kind) => hits(s, who, q, kind).map((r) => [r.id, r.link]);

test('each kind is found by a typical query, and a result says where it opens', () => {
  const s = busyShop();
  const { ids } = s;
  // A name, part of a mobile number.
  assert.deepEqual(one(s, s.owner, 'sumi', 'staff'), [[ids.sumi, `/staff/one?id=${ids.sumi}`]]);
  assert.deepEqual(one(s, s.owner, '1234567', 'staff'), [[ids.sumi, `/staff/one?id=${ids.sumi}`]]);
  assert.deepEqual(hits(s, s.owner, 'barista', 'staff').map((r) => [r.kind, r.title, r.sub.includes('Barista')]), [['staff', 'Sumi Akter', true]]);
  // A record of a Setup list (an event partner here), by its name in either language; not by one who may not open that list.
  const partner = s.call(s.manager, 'list.event_partners.save', { name: 'Shapla Press', name_bn: 'শাপলা প্রেস', status: 'active' }).data.data.id;
  for (const q of ['shapla', 'শাপলা']) assert.deepEqual(one(s, s.manager, q, 'setup'), [[partner, '/setup/partners']], q);
  assert.deepEqual(one(s, s.staff, 'shapla', 'setup'), []);
  // A customer by name, mobile or the member card's number.
  for (const q of ['arif', '811000001', '4106']) assert.deepEqual(one(s, s.owner, q, 'customers'), [[ids.arif, `/customer?id=${ids.arif}`]], q);
  // A book by title, author, ISBN or publisher.
  for (const q of ['nodir', 'humayun', '9789840000001', 'sheba']) assert.deepEqual(one(s, s.owner, q, 'books'), [[ids.book, `/books?q=Nodir%20Gaan&open=${ids.book}`]], q);
  // A money entry by its amount (with a comma, in Bangla digits), its bill
  // number, its note, and its date typed as shown.
  for (const q of ['3,250', '৩,২৫০', '3250', 'BILL-7781', 'weekly milk', `${shown(s.today)} 3250`]) {
    assert.deepEqual(one(s, s.owner, q, 'money'), [[ids.bill, `/money?q=${ids.bill}&open=${ids.bill}`]], q);
  }
  const [entry] = hits(s, s.owner, '7781', 'money');
  assert.deepEqual([entry.title, entry.sub, entry.date, entry.amount], ['Milk', 'BILL-7781 · Weekly milk', s.today, 3250]);
  // A vendor by name or phone, a publisher by name.
  assert.deepEqual(one(s, s.owner, 'milk vita', 'suppliers'), [[ids.dairy, `/suppliers?kind=vendor&q=Milk%20Vita&open=${ids.dairy}`]]);
  assert.deepEqual(one(s, s.owner, '1911222', 'suppliers').map((r) => r[0]), [ids.dairy]);
  assert.deepEqual(one(s, s.owner, 'sheba', 'suppliers'), [[ids.sheba, `/suppliers?kind=publisher&q=Sheba%20Prokash&open=${ids.sheba}`]]);
  // Our event by title, type or date; a space booking by title, kind or who booked it.
  for (const q of ['pather', 'film night', shown(plus(s.today, 7))]) assert.deepEqual(one(s, s.owner, q, 'events'), [[ids.event, `/shop-event?id=${ids.event}`]], q);
  for (const q of ['poetry', 'reading', 'kamal', shown(plus(s.today, 10))]) assert.equal(one(s, s.owner, q, 'bookings')[0][0], ids.booking, q);
  assert.match(one(s, s.owner, 'poetry', 'bookings')[0][1], new RegExp(`^/events\\?when=upcoming&q=[^&]+&open=${ids.booking}$`));
  // A registration by name, mobile or its reference code.
  const code = s.call(s.manager, 'shop_events.get', { id: ids.event }).data.registrations[0].code;
  for (const q of ['bina', '01811000002', code]) assert.deepEqual(one(s, s.manager, q, 'registrations'), [[ids.reg, `/shop-event?id=${ids.event}&reg=${ids.reg}`]], q);
  // A customer order by the customer or the title.
  for (const q of ['dipu', 'aranyak']) assert.equal(one(s, s.owner, q, 'orders')[0][0], ids.order, q);
  // A task: open ones on their day, finished ones in the earlier tasks.
  assert.deepEqual(one(s, s.owner, 'shelve', 'tasks'), [[ids.task, `/tasks?date=${s.today}&task=${ids.task}`]]);
  s.call(s.staff, 'tasks.complete', { id: ids.task });
  assert.deepEqual(one(s, s.owner, 'shelve', 'tasks'), [[ids.task, `/tasks?which=done&q=Shelve%20new%20arrivals&open=${ids.task}`]]);
  // A document by its name or a word read from it.
  for (const q of ['bill.jpg', '5521']) assert.deepEqual(one(s, s.owner, q, 'documents'), [[ids.file, `/documents?q=bill.jpg&id=${ids.file}`]], q);
  // Announcements and procedures the person may read.
  assert.deepEqual(hits(s, s.manager, 'café', 'notices').map((r) => [r.title, r.link]).sort(), [['Closing the café', '/procedures'], ['New café menu', '/notices']]);
});

test('five rows a kind with its count; beyond fifty the count says so', () => {
  const s = busyShop();
  const [regulars] = groupsOf(s, s.owner, 'regular');
  assert.deepEqual([regulars.kind, regulars.items.length, regulars.total, regulars.more], ['customers', 5, 7, false]);
  // A to Z, like the list; "See all" opens that list.
  assert.deepEqual(regulars.items.map((r) => r.title), ['Regular 1', 'Regular 2', 'Regular 3', 'Regular 4', 'Regular 5']);
  assert.deepEqual(regulars.all, { link: '/customers?tab=all', total: 7 });
  assert.equal(s.call(s.owner, 'customers.list', { tab: 'all', q: 'regular' }).data.total, 7);
  for (let i = 10; i < 62; i++) s.call(s.manager, 'customers.save', { name: `Walker ${i}`, mobile: `01813000${String(i).padStart(3, '0')}`, status: 'active' });
  const [walkers] = groupsOf(s, s.owner, 'walker');
  assert.deepEqual([walkers.items.length, walkers.total, walkers.more], [5, 50, true]);
  // Vendors and publishers are two lists: "See all" opens the one with most.
  s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Sheba Dairy', status: 'active' });
  s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Sheba Bakery', status: 'active' });
  const both = groupsOf(s, s.owner, 'sheba').find((g) => g.kind === 'suppliers');
  assert.deepEqual([both.total, both.all], [3, { link: '/suppliers?kind=vendor', total: 2 }]);
});

test('a person gets only the kinds they may list, and in them only what they may see', () => {
  const s = busyShop();
  const everything = ['sumi', 'arif', 'nodir', '3250', '480', 'milk', 'sheba', 'pather', 'poetry', 'kamal', 'bina', 'dipu', 'shelve', 'float', '5521', 'café', 'regular'];
  const kinds = (who) => [...new Set(everything.flatMap((q) => kindsOf(s, who, q)))].sort();
  assert.deepEqual(kinds(s.owner), ['bookings', 'books', 'customers', 'documents', 'events', 'money', 'notices', 'orders', 'registrations', 'setup', 'staff', 'suppliers', 'tasks']);
  // A manager: no vendors and publishers (shareholders see what is owed there).
  assert.deepEqual(kinds(s.manager), ['bookings', 'books', 'customers', 'documents', 'events', 'money', 'notices', 'orders', 'registrations', 'staff', 'tasks']);
  // Staff: no money, staff, customers, vendors, registrations, orders or documents.
  assert.deepEqual(kinds(s.staff), ['bookings', 'books', 'events', 'notices', 'tasks']);

  // Money: a manager finds only their own entries.
  assert.deepEqual(kindsOf(s, s.manager, '3250'), []);
  assert.deepEqual(one(s, s.manager, '480', 'money').map((r) => r[0]), [s.ids.small]);
  assert.deepEqual(one(s, s.owner, '480', 'money').map((r) => r[0]), [s.ids.small]);
  // Who booked the space: not for staff, in the words searched or shown.
  assert.deepEqual(kindsOf(s, s.staff, 'kamal'), []);
  assert.deepEqual(hits(s, s.staff, 'poetry', 'bookings').map((r) => [r.title, r.sub]), [['Poetry evening', 'Reading']]);
  assert.deepEqual(hits(s, s.manager, 'poetry', 'bookings').map((r) => r.sub), ['Reading · Kamal Uddin']);
  // Tasks: one's own, those one gave, or everyone's for those who see them.
  assert.deepEqual(kindsOf(s, s.staff, 'float'), []);
  assert.deepEqual(one(s, s.staff, 'shelve', 'tasks').map((r) => r[0]), [s.ids.task]);
  assert.deepEqual(one(s, s.manager, 'float', 'tasks').map((r) => r[0]), [s.ids.float]);
  // A procedure for managers isn't found by staff.
  assert.deepEqual(hits(s, s.staff, 'café', 'notices').map((r) => r.title), ['New café menu']);
  // No sign-in, no search.
  assert.equal(search(s, 'no-such-token', 'sumi').error.code, 'AUTH_REQUIRED');
});

test('nothing private is in any reply: salaries, identity numbers, PINs, passwords, secret settings', () => {
  const s = busyShop();
  const asked = ['sumi', 'rafi', 'akter', 'barista', String(SALARY), NID, PIN, KEY, 'gem-secret', 'owner-pass', 'staff-pass', 'owner', 'manager', 'staff', 'gemini', 'milk', 'café', '2026'];
  for (const who of [s.owner, s.manager, s.staff]) {
    const replies = JSON.stringify(asked.map((q) => search(s, who, q)));
    for (const secret of [String(SALARY), NID, KEY, 'owner-pass', 'manager-pass', 'staff-pass', 'pin', 'salary', 'password', 'token', 'nid']) {
      assert.equal(replies.toLowerCase().includes(secret.toLowerCase()), false, secret);
    }
  }
  // Sign-ins, the activity log and settings are no kind: a salary, an
  // identity number or the reading key finds nothing, for anyone.
  for (const q of [String(SALARY), NID, KEY, 'owner-pass']) assert.deepEqual(groupsOf(s, s.owner, q), [], q);
  // Searching opens no sensitive record: nothing is added to the activity log.
  const logged = () => s.call(s.owner, 'audit.list', { offset: 0, limit: 25 }).data.total;
  const before = logged();
  search(s, s.owner, 'sumi');
  assert.equal(logged(), before);
});

test('a small spelling mistake in a name is forgiven, only when nothing matches exactly', () => {
  const s = busyShop();
  const id = (reply) => reply.data.record_id;
  const rahman = id(s.call(s.manager, 'customers.save', { name: 'Abdur Rahman', mobile: '01814000001', status: 'active' }));
  const group = (who, q, kind) => groupsOf(s, who, q).find((g) => g.kind === kind);
  // Two letters swapped, one missing, one extra, one wrong.
  for (const q of ['Rahmna', 'rahmn', 'rahmann', 'rahmen', 'abdur rahmna']) {
    const found = group(s.owner, q, 'customers');
    assert.deepEqual([found.close, found.items.map((r) => r.id), found.all], [true, [rahman], null], q);
  }
  assert.equal(group(s.owner, 'rahman', 'customers').close, false);
  // An exact match in the kind: no close ones beside it.
  s.call(s.manager, 'customers.save', { name: 'Rahmna Traders', mobile: '01814000002', status: 'active' });
  assert.deepEqual(group(s.owner, 'rahmna', 'customers').items.map((r) => [r.title]), [['Rahmna Traders']]);
  assert.equal(group(s.owner, 'rahmna', 'customers').close, false);
  // Each kind by itself: staff, books (title and author), vendors and publishers, our events.
  assert.deepEqual(group(s.owner, 'akther', 'staff').items.map((r) => r.id), [s.ids.sumi]);
  assert.deepEqual(group(s.owner, 'humyaun', 'books').items.map((r) => r.id), [s.ids.book]);
  assert.deepEqual(group(s.owner, 'nodri', 'books').items.map((r) => r.id), [s.ids.book]);
  assert.deepEqual(group(s.owner, 'shebaa', 'suppliers').items.map((r) => r.id), [s.ids.sheba]);
  assert.deepEqual(group(s.owner, 'pathre', 'events').items.map((r) => r.id), [s.ids.event]);
  // Eight letters or more: two mistakes, not three; under eight, one.
  assert.deepEqual(group(s.owner, 'pancalie', 'events').items.map((r) => r.id), [s.ids.event]);
  assert.deepEqual(kindsOf(s, s.owner, 'pancalee'), []);
  assert.deepEqual(kindsOf(s, s.owner, 'ptaher'), ['events']);
  assert.deepEqual(kindsOf(s, s.owner, 'ptahre'), []);
  // Bangla names too.
  const bn = id(s.call(s.manager, 'customers.save', { name: 'আব্দুর রহমান', mobile: '01814000003', status: 'active' }));
  assert.deepEqual(group(s.owner, 'রহমন', 'customers').items.map((r) => r.id), [bn]);
  // Never a 3-letter word, a number, a mobile, an ISBN, a bill number or a date.
  for (const q of ['smi', 'rfi', '3251', '01712345679', '9789840000002', 'BILL-7782', 'bjll-7781', '4107']) assert.deepEqual(groupsOf(s, s.owner, q), [], q);
  // Only names: a position, a note or who booked a space is not forgiven.
  for (const q of ['weekly mlik', 'kamla', 'shleve']) assert.deepEqual(groupsOf(s, s.owner, q), [], q);
  // A staff member's position isn't; the designation of that name in Setup is a name of its own.
  assert.deepEqual(kindsOf(s, s.owner, 'baristo'), ['setup']);
  // The same kinds as ever for each person.
  assert.deepEqual(kindsOf(s, s.staff, 'rahmna'), []);
  assert.deepEqual(kindsOf(s, s.staff, 'akther'), []);
  assert.deepEqual(kindsOf(s, s.staff, 'shebaa'), []);
  assert.deepEqual(kindsOf(s, s.staff, 'humyaun'), ['books']);
  assert.deepEqual(kindsOf(s, s.manager, 'shebaa'), []);
});

// What one request costs: spreadsheets opened, ranges read, cache lookups
// and Drive files read (tools/gas-shim counts them).
function cost(s, run) {
  s.state.counts = {};
  const reply = run();
  const counts = { opens: 0, reads: 0, cache: 0, files: 0, ...s.state.counts };
  delete s.state.counts;
  return { reply, ...counts };
}

test('a search that is too short asks nothing of the tables; a search reads each table once at most', () => {
  const s = busyShop();
  const idle = cost(s, () => s.call(s.owner, 'sync.version'));
  for (const q of ['a', ' x ', '৫']) {
    const short = cost(s, () => search(s, s.owner, q));
    assert.deepEqual(short.reply.data, { groups: [] }, q);
    // No more than signing the request in costs.
    assert.deepEqual([short.opens, short.reads, short.files], [idle.opens, idle.reads, idle.files], q);
  }
  for (const q of ['', '  ']) assert.equal(search(s, s.owner, q).error.code, 'VALIDATION');

  // Warm (the tables in the cache, as after any screen): no spreadsheet is
  // opened for a table; the same again for any other search.
  search(s, s.owner, 'milk');
  const warm = cost(s, () => search(s, s.owner, 'milk'));
  assert.ok(warm.reply.data.groups.length >= 3);
  assert.deepEqual([warm.opens, warm.reads, warm.files], [idle.opens, idle.reads, idle.files]);
  const other = cost(s, () => search(s, s.owner, 'pather panchali'));
  assert.deepEqual([other.opens, other.reads, other.files], [warm.opens, warm.reads, warm.files]);
  // A misspelt name costs no more: the same rows are gone through again.
  const close = cost(s, () => search(s, s.owner, 'panchalee'));
  assert.deepEqual([close.reply.data.groups.map((g) => g.close), close.opens, close.reads, close.cache, close.files], [[true], warm.opens, warm.reads, warm.cache, warm.files]);
  // Cold (nothing in the cache): each table once, whatever is typed.
  s.state.cache = {};
  const cold = cost(s, () => search(s, s.owner, 'milk'));
  // (The ten small Setup lists are among them since they are searched too.)
  assert.ok(cold.reads <= 35, `cold reads: ${cold.reads}`);
  assert.ok(cold.opens <= 6, `cold opens: ${cold.opens}`);
  assert.equal(cold.files, 0);
  // Staff read far fewer tables.
  s.state.cache = {};
  const staff = cost(s, () => search(s, s.staff, 'milk'));
  assert.ok(staff.reads < cold.reads, `staff cold reads: ${staff.reads}`);
});

test('money entries and tasks are looked for in the open years; the reply says so', () => {
  const s = shop();
  s.state.now = Date.parse('2026-12-03T12:00:00+06:00');
  s.call(s.owner, 'start.date.save', { start_date: '2025-01-01' });
  setSettings(s, 'payroll', { 'accounting.month_start_day': 1 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  const at = (date, amount) => s.call(s.owner, 'money.save', { kind: 'expense', date, amount, account_id: s.ids.cash, category_id: s.ids.milk, note: `Milk ${amount}` }).data;
  at('2025-03-10', 1234);
  at('2026-02-01', 5678);
  const found = (q) => groupsOf(s, s.owner, q).filter((g) => g.kind === 'money').map((g) => [g.total, g.recent]);
  assert.deepEqual(found('1234'), [[1, false]]);
  for (let m = 1; m <= 12; m++) assert.equal(s.call(s.owner, 'month.close', { month: `2025-${String(m).padStart(2, '0')}`, skip_reason: 'Test' }).data.status, 'saved');
  assert.equal(s.server.job().year_archive, 1);
  // The closed year's entry is left to the list's own search; its file isn't read.
  s.state.cache = {};
  const closed = cost(s, () => found('1234'));
  assert.deepEqual([closed.reply, closed.files], [[], 0]);
  assert.deepEqual(found('5678'), [[1, true]]);
  assert.equal(s.call(s.owner, 'money.list', { offset: 0, limit: 25, q: '1234' }).data.total, 1);
});
