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
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: s.ids.arif, number: 4106, issued_on: plus(today, -30) });
  for (let i = 1; i <= 7; i++) s.call(s.manager, 'customers.save', { name: `Regular ${i}`, mobile: `0181200000${i}`, status: 'active' });

  s.ids.dolna = id(s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Dolna Prokash', commission: 25, sell_discount: 0, pays_on: 'delivery', status: 'active' }));
  s.ids.dairy = id(s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', phone: '01911222333', status: 'active' }));
  s.ids.book = id(s.call(s.owner, 'books.save', { title: 'Nodir Gaan', author: 'Tarafdar', isbn: '9789840000001', publisher_id: s.ids.dolna, printed_price: 400, status: 'active' }));

  const expense = (who, amount, more) => id(s.call(who, 'money.save', { kind: 'expense', date: today, amount, account_id: s.ids.cash, category_id: s.ids.milk, ...more }));
  s.ids.bill = expense(s.owner, 3250, { ref: 'BILL-7781', note: 'Weekly milk' });
  s.ids.small = expense(s.manager, 480, { note: 'Tea leaves' });

  const type = id(s.call(s.manager, 'event_types.save', { name: 'Film night', price: 0, capacity: 30, status: 'active', tasks: [] }));
  s.ids.event = id(s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Pukur Paarer Golpokotha', date: plus(today, 7), start: '18:00', end: '20:30', capacity: 30, price: 0, publish: true }));
  s.ids.reg = id(s.call(s.manager, 'registrations.add', { event_id: s.ids.event, name: 'Bina Roy', phone: '01811000002' }));
  s.ids.booking = id(s.call(s.manager, 'bookings.save', { date: plus(today, 10), start: '16:00', end: '18:00', title: 'Poetry evening', kind: 'Reading', organiser: 'Kamal Uddin', phone: '01911000009', people: 20, fee: 0, deposit: 0 }));
  s.ids.order = id(s.call(s.staff, 'books.order.save', { customer_name: 'Dipu', phone: '01811000003', title: 'Ajanpur', publisher_id: s.ids.dolna, qty: 1 }));

  s.ids.task = id(s.call(s.manager, 'tasks.create', { title: 'Shelve new arrivals', staff_id: s.ids.sumi, due_date: today }));
  s.ids.float = id(s.call(s.owner, 'tasks.create', { title: 'Count the float', staff_id: s.ids.rafi, due_date: today }));

  s.state.ocr['bill.jpg'] = 'Shishir Milk\nMemo No: 5521\nGrand Total 1140';
  const upload = id(s.call(s.manager, 'intake.upload', { name: 'bill.jpg', mime: 'image/jpeg', data: b64('jpeg bytes of bill.jpg') }));
  s.ids.file = s.call(s.manager, 'intake.get', { id: upload }).data.file.id;

  const doc = (kind, title, audience) => s.call(s.manager, 'docs.save', { kind, title, body: 'From Saturday', audience, staff_ids: [], needs_ack: false, status: 'active' });
  doc('announcement', 'New café menu', 'everyone');
  doc('sop', 'Closing the café', 'managers');
  return s;
}

const LOAN = 54321;
const EXPECTED = 27183;

// The busy shop, with something of every other kind a page lists, and a
// second staff member (Tuli) who signs in.
function widerShop() {
  const s = busyShop();
  const { ids, today } = s;
  const id = (reply) => reply.data.record_id;
  s.call(s.owner, 'users.save', { display_name: 'Tuli', username: 'tuli', role_id: 'ROL-STAFF', status: 'active', password: 'temp-tuli-1' });
  s.tuli = s.call(null, 'auth.login', { username: 'tuli', password: 'temp-tuli-1' }).data.data.token;
  s.call(s.tuli, 'auth.first_password', { next: 'tuli-pass' });
  ids.tuliUser = s.call(s.owner, 'users.list', { q: 'tuli' }).data.items[0].id;
  ids.tuli = id(s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', joined_on: plus(today, -400), days_off: [], name: 'Tuli Begum', user_id: ids.tuliUser, salary: SALARY }));
  ids.role = id(s.call(s.owner, 'roles.save', { name: 'Shelf keeper', level: 1, permissions: [{ perm: 'books.view' }], status: 'active' }));

  ids.template = id(s.call(s.manager, 'tasks.template.save', { title: 'Water the ferns', staff_id: ids.sumi, repeat: 'daily', start_date: today, status: 'active' }));
  ids.team = id(s.call(s.owner, 'tasks.team.save', { name: 'Evening crew', members: [{ id: ids.sumi }], status: 'active' }));
  ids.promo = id(s.call(s.manager, 'promotions.save', { subject: 'Boishakh offer', body: 'A week of offers.', audience: 'all', lang: 'en' }));
  ids.delivery = id(s.call(s.owner, 'books.delivery.save', { date: today, publisher_id: ids.dolna, challan: 'CH-9042', lines: [{ book_id: ids.book, printed_price: 400, qty: 3 }] }));
  ids.req = id(s.call(s.manager, 'books.req.build', { publisher_id: ids.dolna }));
  ids.take = id(s.call(s.manager, 'books.stocktake.start', {}));
  ids.item = id(s.call(s.owner, 'cafe.item.save', { name: 'Oat biscuit', name_bn: 'ওট বিস্কুট', kind: 'stock', unit: 'pc', status: 'active', category: 'Snacks' }));
  ids.supply = id(s.call(s.manager, 'cafe.order.new', { vendor_id: ids.dairy, cover: '7' }));
  ids.loan = id(s.call(s.owner, 'shareholders.loan.save', { shareholder_id: ids.karim, direction: 'given', rate: 0, opened: plus(today, -30), status: 'open', opening: LOAN, note: 'For the fridge' }));
  ids.claim = id(s.call(s.staff, 'claims.send', { date: today, category_id: ids.milk, amount: 340, note: 'Paper cups' }));
  ids.leave = id(s.call(s.staff, 'leave.apply', { kind: 'unpaid', from: plus(today, 5), to: plus(today, 5), reason: 'Cousin\'s wedding' }));
  s.month = plus(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const slip = s.call(s.owner, 'payroll.issue', { staff_id: ids.sumi, month: s.month, unpaid_absent_days: 0 }).data;
  ids.slip = slip.record_id;
  s.net = slip.data.net;
  ids.review = id(s.call(s.manager, 'reviews.start', { staff_id: ids.sumi, from: plus(today, -30), to: today }));
  ids.plan = id(s.call(s.manager, 'staff_records.save', { staff_id: ids.sumi, kind: 'plan', date: today, title: 'Arrive before nine', goals: [{ goal: 'No late days for a month', by: plus(today, 30) }] }));
  ids.warning = id(s.call(s.owner, 'staff_records.save', { staff_id: ids.sumi, kind: 'disciplinary', date: today, title: 'Left the till open', action: 'written_warning' }));
  ids.letter = id(s.call(s.owner, 'letters.issue', { staff_id: ids.sumi, kind: 'offer' }));
  ids.applicant = id(s.call(s.manager, 'applicants.save', { name: 'Tania Sultana', phone: '01811000077', position: 'Cashier', source: 'Facebook post', expected_salary: EXPECTED }));
  ids.incident = id(s.call(s.manager, 'incidents.save', { date: today, kind: 'complaint', title: 'Cold coffee served', customer: 'A walk-in customer', staff: [{ id: ids.sumi }], severity: 'low', actions: 'Replaced it' }));
  ids.training = id(s.call(s.manager, 'trainings.save', { date: today, title: 'Grinder care', trainer: 'Mr Latif', attendees: [{ id: ids.sumi }] }));
  ids.leaving = id(s.call(s.owner, 'separation.submit', { staff_id: ids.tuli, kind: 'termination', notice_date: today, last_day: plus(today, 30), reason: 'Shop hours cut' }));
  ids.leaveType = id(s.call(s.owner, 'leave.type.save', { name: 'Exam leave', paid: true, from_balance: false, half_days: false, status: 'active' }));
  ids.holiday = id(s.call(s.owner, 'holidays.save', { date: plus(today, 40), name: 'Founding day', status: 'active' }));
  ids.shift = id(s.call(s.manager, 'rota.shift.save', { name: 'Dusk shift', start: '15:00', end: '23:00', status: 'active' }));
  for (const [name, value] of Object.entries(ids)) assert.ok(value, name);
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
  for (const q of ['nodir', 'tarafdar', '9789840000001', 'dolna']) assert.deepEqual(one(s, s.owner, q, 'books'), [[ids.book, `/books?q=Nodir%20Gaan&open=${ids.book}`]], q);
  // A money entry by its amount (with a comma, in Bangla digits), its bill
  // number, its note, and its date typed as shown.
  for (const q of ['3,250', '৩,২৫০', '3250', 'BILL-7781', 'weekly milk', `${shown(s.today)} 3250`]) {
    assert.deepEqual(one(s, s.owner, q, 'money'), [[ids.bill, `/money?q=${ids.bill}&open=${ids.bill}`]], q);
  }
  const [entry] = hits(s, s.owner, '7781', 'money');
  assert.deepEqual([entry.title, entry.sub, entry.date, entry.amount], ['Milk', 'BILL-7781 · Weekly milk', s.today, 3250]);
  // A vendor by name or phone, a publisher by name.
  assert.deepEqual(one(s, s.owner, 'shishir milk', 'suppliers'), [[ids.dairy, `/suppliers?kind=vendor&q=Shishir%20Milk&open=${ids.dairy}`]]);
  assert.deepEqual(one(s, s.owner, '1911222', 'suppliers').map((r) => r[0]), [ids.dairy]);
  assert.deepEqual(one(s, s.owner, 'dolna', 'suppliers'), [[ids.dolna, `/suppliers?kind=publisher&q=Dolna%20Prokash&open=${ids.dolna}`]]);
  // Our event by title, type or date; a space booking by title, kind or who booked it.
  for (const q of ['pukur', 'film night', shown(plus(s.today, 7))]) assert.deepEqual(one(s, s.owner, q, 'events'), [[ids.event, `/shop-event?id=${ids.event}`]], q);
  for (const q of ['poetry', 'reading', 'kamal', shown(plus(s.today, 10))]) assert.equal(one(s, s.owner, q, 'bookings')[0][0], ids.booking, q);
  assert.match(one(s, s.owner, 'poetry', 'bookings')[0][1], new RegExp(`^/events\\?when=upcoming&q=[^&]+&open=${ids.booking}$`));
  // A registration by name, mobile or its reference code.
  const code = s.call(s.manager, 'shop_events.get', { id: ids.event }).data.registrations[0].code;
  for (const q of ['bina', '01811000002', code]) assert.deepEqual(one(s, s.manager, q, 'registrations'), [[ids.reg, `/shop-event?id=${ids.event}&reg=${ids.reg}`]], q);
  // A customer order by the customer or the title.
  for (const q of ['dipu', 'ajanpur']) assert.equal(one(s, s.owner, q, 'orders')[0][0], ids.order, q);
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
  assert.deepEqual(regulars.all, { link: '/customers', total: 7 });
  assert.equal(s.call(s.owner, 'customers.list', { q: 'regular' }).data.total, 7);
  for (let i = 10; i < 62; i++) s.call(s.manager, 'customers.save', { name: `Walker ${i}`, mobile: `01813000${String(i).padStart(3, '0')}`, status: 'active' });
  const [walkers] = groupsOf(s, s.owner, 'walker');
  assert.deepEqual([walkers.items.length, walkers.total, walkers.more], [5, 50, true]);
  // Vendors and publishers are two lists: "See all" opens the one with most.
  s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Dolna Dairy', status: 'active' });
  s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Dolna Bakery', status: 'active' });
  const both = groupsOf(s, s.owner, 'dolna').find((g) => g.kind === 'suppliers');
  assert.deepEqual([both.total, both.all], [3, { link: '/suppliers?kind=vendor', total: 2 }]);
});

test('a person gets only the kinds they may list, and in them only what they may see', () => {
  const s = busyShop();
  const everything = ['sumi', 'arif', 'nodir', '3250', '480', 'milk', 'dolna', 'pukur', 'poetry', 'kamal', 'bina', 'dipu', 'shelve', 'float', '5521', 'café', 'regular'];
  const kinds = (who) => [...new Set(everything.flatMap((q) => kindsOf(s, who, q)))].sort();
  // (A repeating task of the starting lists is among what "café" finds for those who keep them.)
  assert.deepEqual(kinds(s.owner), ['bookings', 'books', 'customers', 'documents', 'events', 'money', 'notices', 'orders', 'registrations', 'repeating', 'setup', 'staff', 'suppliers', 'tasks']);
  // A manager: no vendors and publishers (shareholders see what is owed there).
  assert.deepEqual(kinds(s.manager), ['bookings', 'books', 'customers', 'documents', 'events', 'money', 'notices', 'orders', 'registrations', 'repeating', 'staff', 'tasks']);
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
  assert.deepEqual(group(s.owner, 'tarafadr', 'books').items.map((r) => r.id), [s.ids.book]);
  assert.deepEqual(group(s.owner, 'nodri', 'books').items.map((r) => r.id), [s.ids.book]);
  assert.deepEqual(group(s.owner, 'dolnaa', 'suppliers').items.map((r) => r.id), [s.ids.dolna]);
  assert.deepEqual(group(s.owner, 'pukru', 'events').items.map((r) => r.id), [s.ids.event]);
  // Eight letters or more: two mistakes, not three; under eight, one.
  assert.deepEqual(group(s.owner, 'golpkotah', 'events').items.map((r) => r.id), [s.ids.event]);
  assert.deepEqual(kindsOf(s, s.owner, 'golpkoteh'), []);
  assert.deepEqual(kindsOf(s, s.owner, 'pkuur'), ['events']);
  assert.deepEqual(kindsOf(s, s.owner, 'pkuru'), []);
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
  assert.deepEqual(kindsOf(s, s.staff, 'dolnaa'), []);
  assert.deepEqual(kindsOf(s, s.staff, 'tarafadr'), ['books']);
  assert.deepEqual(kindsOf(s, s.manager, 'dolnaa'), []);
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
  const other = cost(s, () => search(s, s.owner, 'pukur paarer golpokotha'));
  assert.deepEqual([other.opens, other.reads, other.files], [warm.opens, warm.reads, warm.files]);
  // A misspelt name costs no more: the same rows are gone through again.
  const close = cost(s, () => search(s, s.owner, 'golpokotah'));
  assert.deepEqual([close.reply.data.groups.map((g) => g.close), close.opens, close.reads, close.cache, close.files], [[true], warm.opens, warm.reads, warm.cache, warm.files]);
  // Cold (nothing in the cache): each table once, whatever is typed.
  s.state.cache = {};
  const cold = cost(s, () => search(s, s.owner, 'milk'));
  // (The ten small Setup lists are among them since they are searched too,
  // and since 8 Dec 2026 the tables of every other kind a page lists.)
  assert.ok(cold.reads <= 60, `cold reads: ${cold.reads}`);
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

// The kinds added so that Search looks everywhere (owner's choice, 8 Dec 2026).
const WIDER = [
  'applicants', 'cafe_items', 'cafe_orders', 'claims', 'deliveries', 'hr_records', 'leave', 'leaving', 'letters', 'loans', 'payslips', 'promotions',
  'records', 'repeating', 'requisitions', 'reviews', 'stocktakes', 'users',
];

test('every other kind a page lists is found too, and opens on its page', () => {
  const s = widerShop();
  const { ids } = s;
  const req = s.call(s.manager, 'books.req.get', { id: ids.req }).data.number;
  const take = s.call(s.manager, 'books.stocktake').data.take.number;
  const leaveDay = plus(s.today, 5);
  const expected = [
    [s.manager, ['ferns'], 'repeating', ids.template, '/tasks/repeating'],
    [s.manager, ['boishakh'], 'promotions', ids.promo, `/promotion?id=${ids.promo}`],
    [s.staff, ['CH-9042', 'dolna', shown(s.today)], 'deliveries', ids.delivery, `/books/deliveries?q=${ids.delivery}&open=${ids.delivery}`],
    [s.staff, [req, 'dolna'], 'requisitions', ids.req, `/books/req?id=${ids.req}`],
    [s.manager, [take], 'stocktakes', ids.take, '/books/stocktake'],
    [s.manager, ['oat', 'ওট', 'snacks'], 'cafe_items', ids.item, '/cafe/items'],
    [s.manager, ['shishir milk'], 'cafe_orders', ids.supply, `/cafe/order?id=${ids.supply}`],
    [s.owner, ['fridge', 'karim'], 'loans', ids.loan, '/shareholders'],
    [s.staff, ['paper cups', '340'], 'claims', ids.claim, '/claims'],
    [s.manager, ['wedding', `sumi ${shown(leaveDay)}`], 'leave', ids.leave, `/leave?q=Sumi%20Akter%20${leaveDay}&open=${ids.leave}`],
    [s.staff, ['wedding'], 'leave', ids.leave, '/leave'],
    [s.owner, [s.month, 'sumi'], 'payslips', ids.slip, `/payslip?id=${ids.slip}`],
    [s.staff, [s.month], 'payslips', ids.slip, `/payslip?id=${ids.slip}`],
    [s.manager, ['sumi'], 'reviews', ids.review, '/reviews'],
    [s.owner, ['till'], 'records', ids.warning, `/staff/one?id=${ids.sumi}&tab=records`],
    [s.staff, ['arrive'], 'records', ids.plan, '/reviews'],
    [s.manager, ['offer', 'sumi'], 'letters', ids.letter, `/letter?id=${ids.letter}`],
    [s.manager, ['tania', 'cashier', '01811000077'], 'applicants', ids.applicant, `/recruitment?q=Tania%20Sultana&open=${ids.applicant}`],
    [s.manager, ['cold coffee', 'walk-in'], 'hr_records', ids.incident, `/hr-records?q=Cold%20coffee%20served&open=${ids.incident}`],
    [s.manager, ['grinder', 'latif'], 'hr_records', ids.training, '/hr-records'],
    [s.manager, ['tuli'], 'leaving', ids.leaving, `/leaving/one?id=${ids.leaving}`],
    [s.owner, ['tuli'], 'users', ids.tuliUser, `/users?q=tuli&open=${ids.tuliUser}`],
    // The small lists kept by name are with the Setup lists.
    [s.owner, ['cash drawer'], 'setup', ids.cash, '/setup/money'],
    [s.owner, ['rahim'], 'setup', ids.rahim, '/setup/money'],
    [s.owner, ['exam'], 'setup', ids.leaveType, '/settings/leave'],
    [s.owner, ['founding'], 'setup', ids.holiday, '/settings/leave'],
    [s.manager, ['dusk'], 'setup', ids.shift, '/rota'],
    [s.manager, ['evening crew'], 'setup', ids.team, '/tasks/repeating'],
    [s.owner, ['shelf keeper'], 'setup', ids.role, '/users'],
  ];
  for (const [who, asked, kind, id, link] of expected) {
    for (const q of asked) assert.deepEqual(one(s, who, q, kind), [[id, link]], `${kind}: ${q}`);
  }
  assert.equal(one(s, s.manager, 'film night', 'setup')[0][1], '/shop-events?tab=types');
  // A list with a search of its own finds the same row by the same words.
  for (const [action, q] of [
    ['books.deliveries', 'CH-9042'], ['books.reqs', req], ['cafe.orders', 'shishir milk'], ['promotions.list', 'boishakh'], ['leave.list', 'wedding'],
    ['applicants.list', 'cashier'], ['incidents.list', 'walk-in'], ['trainings.list', 'latif'], ['users.list', 'tuli'],
  ]) assert.equal(s.call(s.owner, action, { q }).data.total, 1, action);
  // A payslip, a review, a loan and a letter say whose and when: no figure.
  assert.deepEqual(hits(s, s.owner, s.month, 'payslips').map((r) => [r.title, r.sub, r.amount]), [['Sumi Akter', s.month, undefined]]);
  assert.deepEqual(hits(s, s.owner, 'fridge', 'loans').map((r) => [r.sub, r.amount]), [['Karim · For the fridge', undefined]]);
  // A shift no longer used is on no page.
  assert.equal(s.call(s.manager, 'rota.shift.save', { id: ids.shift, version: 1, name: 'Dusk shift', start: '15:00', end: '23:00', status: 'inactive' }).data.status, 'saved');
  assert.equal(JSON.stringify(groupsOf(s, s.manager, 'dusk shift')).includes(ids.shift), false);
});

test('the other kinds, too, are only theirs who may open the list, and one\'s own where the page shows one\'s own', () => {
  const s = widerShop();
  const { ids } = s;
  const take = s.call(s.manager, 'books.stocktake').data.take.number;
  const asked = ['ferns', 'boishakh', 'CH-9042', 'dolna', take, 'oat', 'shishir milk', 'fridge', 'karim', 'paper cups', '340', 'wedding', s.month, 'sumi', 'arrive', 'till', 'offer',
    'tania', 'coffee', 'grinder', 'tuli', 'staff', 'manager', 'owner'];
  const kinds = (who) => [...new Set(asked.flatMap((q) => kindsOf(s, who, q)))].filter((k) => WIDER.includes(k)).sort();
  assert.deepEqual(kinds(s.owner), WIDER);
  // A manager: no loans (shareholders'), no payslips (those who see salaries), no sign-ins.
  assert.deepEqual(kinds(s.manager), WIDER.filter((k) => !['loans', 'payslips', 'users'].includes(k)));
  // Staff: the two book lists they may open, and what is their own.
  assert.deepEqual(kinds(s.staff), ['claims', 'deliveries', 'leave', 'payslips', 'records', 'requisitions', 'reviews']);
  // Another staff member finds nothing of Sumi's: her claim, leave, payslip, review or records.
  assert.deepEqual(kinds(s.tuli), ['deliveries', 'requisitions']);
  // The small lists: a manager finds shifts, teams and kinds of event, not
  // what Setup keeps for shareholders; staff none.
  for (const q of ['cash drawer', 'rahim', 'karim', 'exam', 'founding', 'shelf keeper']) assert.equal(kindsOf(s, s.manager, q).includes('setup'), false, q);
  for (const q of ['dusk', 'evening crew', 'exam', 'cash drawer']) assert.equal(kindsOf(s, s.staff, q).includes('setup'), false, q);

  // Claims: what the Claims page lists for each (one's own; those to decide or pay).
  const listed = (who) => s.call(who, 'claims.list').data.items.map((c) => c.id);
  for (const who of [s.owner, s.manager]) assert.deepEqual(one(s, who, 'paper cups', 'claims').map((r) => r[0]), listed(who));
  assert.deepEqual(s.call(s.staff, 'claims.mine').data.items.map((c) => c.id), [ids.claim]);
  // Once decided it is off a manager's list, and still the person's own.
  s.call(s.owner, 'claims.decide', { id: ids.claim, decision: 'reject', note: 'Not the shop\'s' });
  assert.deepEqual(kindsOf(s, s.manager, 'paper cups'), []);
  assert.deepEqual(one(s, s.staff, 'paper cups', 'claims'), [[ids.claim, '/claims']]);
  // Records: a plan is shown to the person and their manager; a warning to
  // neither (those with performance.sensitive alone), not even by its title.
  assert.deepEqual(one(s, s.manager, 'arrive', 'records'), [[ids.plan, `/staff/one?id=${ids.sumi}&tab=records`]]);
  for (const who of [s.manager, s.staff, s.tuli]) assert.deepEqual(kindsOf(s, who, 'till'), []);
  // A review still a draft isn't the person's to find.
  const review = s.call(s.manager, 'reviews.list').data.theirs[0];
  assert.equal(hits(s, s.staff, 'sumi', 'reviews').length, review.status === 'draft' ? 0 : 1);
  assert.deepEqual(hits(s, s.staff, 'sumi', 'reviews').map((r) => r.id), s.call(s.staff, 'reviews.list').data.mine.map((r) => r.id));
  // A payslip cancelled is on no page.
  s.call(s.owner, 'payroll.cancel', { id: ids.slip, reason: 'Issued too early' });
  for (const who of [s.owner, s.staff]) assert.deepEqual(kindsOf(s, who, s.month), []);
});

test('nothing private is in the other kinds: pay, a loan\'s amount, a letter\'s words, an applicant\'s expected salary', () => {
  const s = widerShop();
  const figures = [String(SALARY), '98,765', String(s.net), String(LOAN), String(EXPECTED)];
  const asked = ['sumi', 'tuli', 'karim', 'fridge', 'offer', 'tania', 'cashier', s.month, 'till', 'arrive', 'wedding', 'paper cups', 'shop hours', 'written',
    'tuli-pass', 'temp-tuli', 'owner', 'manager', 'staff', ...figures, NID, PIN];
  for (const who of [s.owner, s.manager, s.staff, s.tuli]) {
    const replies = JSON.stringify(asked.map((q) => search(s, who, q))).toLowerCase();
    for (const secret of [...figures, NID, 'tuli-pass', 'temp-tuli', 'pin', 'salary', 'password', 'token', 'nid', 'written_warning', 'hours cut']) {
      assert.equal(replies.includes(secret.toLowerCase()), false, secret);
    }
  }
  // An amount of pay, a loan or an expected salary matches nothing, for anyone;
  // nor do a letter's words (the offer names the salary) or why someone is leaving.
  for (const q of [...figures, 'pleased to offer', 'shop hours cut', 'tuli-pass']) assert.deepEqual(groupsOf(s, s.owner, q), [], q);
  // Every result carries only what a result is made of.
  const fields = new Set(['kind', 'id', 'title', 'sub', 'link', 'date', 'amount']);
  for (const q of ['sumi', 'tuli', 'karim', 'offer', s.month]) {
    for (const r of groupsOf(s, s.owner, q).flatMap((g) => g.items)) assert.deepEqual(Object.keys(r).filter((k) => !fields.has(k)), [], q);
  }
  // Finding a payslip opens nobody's pay: nothing is added to the activity log.
  const logged = () => s.call(s.owner, 'audit.list', { offset: 0, limit: 25 }).data.total;
  const before = logged();
  search(s, s.owner, s.month);
  assert.equal(logged(), before);
});
