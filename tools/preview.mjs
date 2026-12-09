// The whole app on this computer: the PWA from dist/web, and /api answered
// by the real server bundle (dist/gas/Code.js) running on the fake Google
// services in tools/gas-shim. Data lives in .preview/state.json, never in a
// real spreadsheet.
//
//   node tools/preview.mjs            sample users ready to sign in
//   node tools/preview.mjs --fresh    empty, shows first-owner setup
//   node tools/preview.mjs --port 9000

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT, build } from './build.mjs';
import { emptyState, loadServer } from './gas-shim/index.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

export const PREVIEW_USERS = [
  { username: 'owner', password: 'preview-owner', display_name: 'Preview Owner', role_id: 'ROL-OWNER' },
  { username: 'manager', password: 'preview-manager', display_name: 'Preview Manager', role_id: 'ROL-MANAGER' },
  { username: 'staff', password: 'preview-staff', display_name: 'Preview Staff', role_id: 'ROL-STAFF' },
];

// Where the preview's shop is (Dhaka). Browsers in the preview can be told
// they are here to try punching.
const PREVIEW_PLACE = Object.freeze({ lat: 23.7808, lng: 90.4106 });

function call(server, action, payload, token) {
  return server.post({ action, payload, token, op_id: crypto.randomUUID(), contract: 1 });
}

function seed(server, state) {
  const [owner, ...others] = PREVIEW_USERS;
  call(server, 'setup.owner', { code: state.props.SETUP_CODE, display_name: owner.display_name, username: owner.username, password: owner.password });
  const token = call(server, 'auth.login', { username: owner.username, password: owner.password }).data.data.token;
  // Each gets a temporary password and, as at a real first sign-in,
  // chooses their own (the preview's known one).
  for (const u of others) {
    call(server, 'users.save', { ...u, password: `temp-${u.password}`, status: 'active' }, token);
    const own = call(server, 'auth.login', { username: u.username, password: `temp-${u.password}` }).data.data.token;
    call(server, 'auth.first_password', { next: u.password }, own);
  }
  // Sample setup so the money screen can be tried at once (preview only).
  const holders = ['Preview Owner', 'Second Shareholder'].map((name) => call(server, 'setup.shareholder.save', { name, status: 'active' }, token).data.record_id);
  // The owner's sign-in is the first shareholder's, so Shareholders shows
  // that account as their own.
  const me = call(server, 'users.list', {}, token).data.items.find((u) => u.username === owner.username);
  call(server, 'users.save', { ...me, grants: [], denies: [], accounts: [], shareholder_id: holders[0] }, token);
  const accounts = [['Cash drawer', 'drawer', 5000], ['bKash', 'bkash', 2000], ['Kadam Bank', 'bank', 50000]];
  for (const [name, kind, opening] of accounts) call(server, 'setup.account.save', { name, kind, opening, status: 'active' }, token);
  call(server, 'setup.account.save', { name: 'Held by Preview Owner', kind: 'owner', opening: 0, shareholder_id: holders[0], status: 'active' }, token);
  const categories = [['Milk', 'cafe', false], ['Snacks', 'cafe', false], ['Utilities', 'shared', false], ['Rent', 'shared', true], ['Book shipping', 'books', false]];
  for (const [name, area, needs] of categories) call(server, 'setup.category.save', { name, area, needs_shareholder: needs, status: 'active' }, token);
  call(server, 'setup.contact.save', { name: 'Rahim (regular)', phone: '01711000000', opening_due: 350, status: 'active' }, token);
  const supplier = (fields) => call(server, 'setup.supplier.save', { status: 'active', ...fields }, token).data.record_id;
  const kathgolap = supplier({ kind: 'publisher', name: 'Kathgolap Prokash', commission: 25, sell_discount: 10, pays_on: 'sale' });
  supplier({ kind: 'publisher', name: 'Kashful Press', commission: 20, sell_discount: 10, pays_on: 'delivery' });
  supplier({ kind: 'vendor', name: 'Shishir Milk', email: 'orders@shishirmilk.example' });
  // Made-up ISBNs (valid check digits), for trying the barcode scan.
  const titles = [['Pashan Nodir Ghat', 'Moinul Shikder', 400, '9789840000012'], ['Ajanpur', 'Tahmina Sarkar', 350, '9789840000029'], ['Lalpata', 'Ashraf Dewan', 250, '9789840000036']];
  for (const [title, author, price, isbn] of titles) call(server, 'books.save', { title, author, isbn, publisher_id: kathgolap, printed_price: price, status: 'active' }, token);
  // Café: common items (enough for the count's search), milk from
  // Shishir Milk, and 15 days of counts.
  const keys = ['milk', 'bread', 'eggs', 'butter', 'cheese', 'lemon', 'cake', 'cookies', 'coffee', 'sugar', 'cups'];
  call(server, 'cafe.starter.add', { keys: keys.map((key) => ({ key })) }, token);
  const items = call(server, 'cafe.items', {}, token).data.items;
  const vendor = call(server, 'suppliers.list', {}, token).data.items.find((x) => x.name === 'Shishir Milk');
  const milk = items.find((i) => i.name === 'Milk');
  call(server, 'cafe.item.save', { ...milk, vendor_id: vendor.id }, token);
  const day = (n) => new Date(Date.now() + 6 * 3600000 - n * 86400000).toISOString().slice(0, 10);
  // Some milk spilled and bread gone stale on two days (Café › Expiry & waste).
  const waste = { 3: { Milk: { wasted: 2, waste_reason: 'Spilled' } }, 1: { Bread: { expired: 3 } } };
  for (let n = 15; n >= 1; n--) {
    const lines = ['Milk', 'Bread', 'Eggs'].map((name, k) => ({ item_id: items.find((i) => i.name === name).id, counted: 200 - (15 - n) * (4 + k * 3), ...(waste[n] || {})[name] }));
    call(server, 'cafe.count.save', { date: day(n), lines }, token);
  }
  // A bill from Shishir Milk today: milk and bread, some soon out of date.
  const byName = (name) => items.find((i) => i.name === name).id;
  const order = call(server, 'cafe.order.new', { cover: '7' }, token).data.record_id;
  const bought = [[byName('Milk'), 80, 90, day(-1)], [byName('Bread'), 120, 60, day(-2)]];
  call(server, 'cafe.order.save', { id: order, version: call(server, 'cafe.order.get', { id: order }, token).data.version, lines: bought.map(([item_id, qty]) => ({ item_id, qty, reason: 'Preview sample' })) }, token);
  call(server, 'cafe.order.submit', { id: order }, token);
  const bank = call(server, 'setup.money', {}, token).data.accounts.find((a) => a.name === 'Kadam Bank').id;
  call(server, 'cafe.order.receive', { id: order, date: day(0), vendor_id: vendor.id, paid: 'now', account_id: bank, bill_no: 'SD-101', lines: bought.map(([item_id, qty, cost, expiry]) => ({ item_id, qty, cost, expiry })) }, token);
  // A member, to see the discounts shown on their page.
  const member = call(server, 'customers.save', { name: 'Nadia Rahman', mobile: '01811000001' }, token).data.record_id;
  call(server, 'members.add', { customer_id: member, number: 101, purchase: 2500 }, token);
  // A paper kept "not linked yet", to try Documents › Attach to a record.
  state.ocr['sugar-memo.txt'] = 'Karwan Bazar store\nSugar 5 kg\nTotal 650';
  const memo = call(server, 'intake.upload', { name: 'sugar-memo.txt', mime: 'text/plain', data: Buffer.from('Karwan Bazar store\nSugar 5 kg\nTotal 650').toString('base64') }, token).data;
  if (memo.data.status === 'to_sort') call(server, 'intake.kind', { id: memo.record_id, kind: 'other' }, token);
  call(server, 'settings.shop.save', { ...call(server, 'settings.shop', {}, token).data, address: 'House 0, Sample Road, Dhaka', phone: '01700000000', email: 'preview@example.com' }, token);
  // A few of the owner's own expenses, so the money form has a last entry
  // to repeat and a usual account for each category.
  const lists = call(server, 'money.boot', {}, token).data;
  const named = (list, name) => list.find((x) => x.name === name).id;
  for (const [n, category, account, amount, note] of [[9, 'Milk', 'bKash', 900, 'Milk for the week'], [5, 'Snacks', 'Cash drawer', 350, 'Biscuits'], [2, 'Milk', 'bKash', 950, 'Milk for the week']]) {
    call(server, 'money.save', { kind: 'expense', date: day(n), amount, category_id: named(lists.categories, category), account_id: named(lists.accounts, account), note }, token);
  }
  // The customers' events pages are on, with a made-up bKash number and bank
  // account, so both ways of paying can be tried.
  const events = Object.fromEntries(call(server, 'settings.view', {}, token).data.areas.events.map((i) => [i.key, i.value]));
  call(server, 'settings.events.save', {
    ...events, 'events.public': true, 'events.bkash_number': '01700000000', 'events.bank_name': 'Sample Bank', 'events.bank_name_bn': 'নমুনা ব্যাংক',
    'events.bank_account_name': 'Biblion (sample)', 'events.bank_account_name_bn': 'বিবলিওন (নমুনা)', 'events.bank_account_no': '0000123456789', 'events.bank_branch': 'Sample Road', 'events.bank_branch_bn': 'নমুনা রোড',
  }, token);
  // One published event next week in its own colour, paid by bKash, so the
  // customer's page shows the payment steps on the event's tint.
  const reading = call(server, 'event_types.save', { name: 'Reading circle', price: 150, capacity: 20, status: 'active', tasks: [] }, token).data.record_id;
  call(server, 'shop_events.save', {
    type_id: reading, title: 'Evening of short stories', date: day(-7), start: '18:00', end: '20:00', capacity: 20, price: 150,
    publish: true, no_tasks: true, colour: '#c2410c', pay_methods: [{ method: 'bkash' }], bkash_number: '01700000000',
  }, token);
  // Staff: the three sign-ins plus one person without a sign-in (punches on
  // the shop device, PIN 1111, turned on here); the shop at the preview position; a week of
  // past days entered as corrections.
  const userIds = new Map(call(server, 'users.list', {}, token).data.items.map((u) => [u.username, u.id]));
  const staff = (fields) => call(server, 'staff.save', { reason: 'Preview staff', status: 'active', joined_on: day(200), work_start: '10:00', work_end: '18:00', days_off: [{ day: 5 }], ...fields }, token).data.record_id;
  const people = [
    staff({ name: 'Preview Owner', user_id: userIds.get('owner'), position: 'Shareholder', work_start: null, work_end: null }),
    staff({ name: 'Preview Manager', user_id: userIds.get('manager'), position: 'Manager', pin: '2222', salary: 18000 }),
    staff({ name: 'Preview Staff', user_id: userIds.get('staff'), position: 'Café', pin: '3333', salary: 12000 }),
    staff({ name: 'Kamal', position: 'Books', pin: '1111', salary: 11000 }),
  ];
  // Probation confirmed when it ended, so leave is earned as for real staff.
  for (const id of people) if (id) call(server, 'staff.probation', { id, decision: 'confirm', on: day(110) }, token);
  call(server, 'settings.attendance.save', { ...call(server, 'settings.attendance', {}, token).data, lat: PREVIEW_PLACE.lat, lng: PREVIEW_PLACE.lng, device_enabled: true }, token);
  // Rota: two shifts, a public holiday next week, and one person's approved
  // leave.
  const morning = call(server, 'rota.shift.save', { name: 'Morning', name_bn: 'সকালের শিফট', start: '08:00', end: '14:00', status: 'active' }, token).data.record_id;
  const evening = call(server, 'rota.shift.save', { name: 'Evening', name_bn: 'সন্ধ্যার শিফট', start: '14:00', end: '21:00', status: 'active' }, token).data.record_id;
  call(server, 'rota.set', { staff_id: people[3], date: day(-2), value: morning, reason: 'Stock count' }, token);
  call(server, 'holidays.save', { date: day(-5), name: 'Sample holiday', name_bn: 'নমুনা ছুটি', status: 'active' }, token);
  call(server, 'leave.apply', { staff_id: people[3], kind: 'paid', from: day(-8), to: day(-9), reason: 'Preview sample' }, token);
  // Kamal's next two weeks from a weekly pattern; Preview Staff free only
  // from 3 pm on Mondays, and owed a day off for working next Friday.
  const pattern = [morning, morning, morning, morning, morning, 'off', evening].map((value) => ({ value }));
  call(server, 'rota.pattern', { staff_id: people[3], from: day(0), to: day(-13), days: pattern }, token);
  call(server, 'rota.unavailable.save', { staff_id: people[2], weekday: 1, start: '15:00', note: 'Classes in the morning' }, token);
  let friday = 1;
  while (new Date(`${day(-friday)}T00:00:00Z`).getUTCDay() !== 5) friday++;
  call(server, 'rota.set', { staff_id: people[2], date: day(-friday), value: evening, reason: 'Book fair' }, token);
  // Pay: two months ago issued and paid (with its receipt); last month's
  // payslips ready to issue together; an advance asked for and waiting.
  const month = (back) => {
    const d = new Date(`${day(0).slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - back);
    return d.toISOString().slice(0, 7);
  };
  call(server, 'payroll.issue', { staff_id: people[2], month: month(2), unpaid_absent_days: 0 }, token);
  const cash = call(server, 'setup.money', {}, token).data.accounts.find((a) => a.name === 'Cash drawer').id;
  call(server, 'money.save', { kind: 'salary_paid', date: day(20), amount: 12000, account_id: cash, party_id: people[2], period: month(2) }, token);
  const staffToken = call(server, 'auth.login', { username: 'staff', password: 'preview-staff' }).data.data.token;
  call(server, 'advance.ask', { amount: 3000, instalment: 1000, reason: 'House rent this month' }, staffToken);
  call(server, 'auth.logout', {}, staffToken);
  // Tasks: repeating ones for staff, a role and the manager, and a one-off.
  const task = (fields) => call(server, 'tasks.template.save', { start_date: day(0), status: 'active', ...fields }, token);
  task({ title: 'Wipe the café tables', staff_id: people[2], repeat: 'daily', due_time: '11:00' });
  task({ title: 'Count the café stock', staff_id: people[2], repeat: 'daily', due_time: '20:30', link: 'page:cafe_count' });
  task({ title: 'Dust the shelves', staff_id: people[3], repeat: 'weekly', days: [0, 1, 2, 3, 4, 6].map((d) => ({ day: d })) });
  task({ title: 'Lock the back door', role: 'staff', repeat: 'daily', due_time: '22:45' });
  task({ title: 'Pay the electricity bill', staff_id: people[1], repeat: 'monthly', day_of_month: Number(day(0).slice(8)), link: 'money:expense' });
  call(server, 'tasks.create', { title: 'Put up the new poetry display', details: 'Use the front table.', staff_id: people[2], due_date: day(0) }, token);
  // A sixth for the same person today, urgent: Home shows the most urgent five, then "1 more".
  call(server, 'tasks.create', { title: 'Water the plants by the window', staff_id: people[2], due_date: day(0), priority: 'high' }, token);
  // Notices and a review.
  const doc = (fields) => call(server, 'docs.save', { audience: 'everyone', status: 'active', staff_ids: [], ...fields }, token);
  doc({ kind: 'announcement', title: 'New café menu from Saturday', body: 'Cold coffee and lemon tea are added.\n\nPrices are on the board by the till.', needs_ack: true, show_until: day(-5) });
  doc({ kind: 'sop', title: 'Opening the shop', body: 'Unlock the front door and switch on the lights.\n\nCount the till float and turn on the coffee machine.\n\nOpen the shutters at 10:00.' });
  doc({ kind: 'jd', title: 'Café assistant', body: 'Makes and serves drinks, keeps the café clean, and does the daily café count.', audience: 'people', staff_ids: [{ id: people[2] }] });
  call(server, 'reviews.start', { staff_id: people[2], from: day(30), to: day(1) }, token);
  for (let n = 7; n >= 1; n--) {
    const date = day(n);
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 5) continue;
    for (const [k, id] of people.slice(1).entries()) {
      if (n === 3 && k === 2) continue;
      call(server, 'attendance.fix', { staff_id: id, date, type: 'in', time: `10:0${(n + k) % 10}`, reason: 'Preview sample' }, token);
      if (n !== 2 || k !== 1) call(server, 'attendance.fix', { staff_id: id, date, type: 'out', time: `18:${String(10 + n * k).padStart(2, '0')}`, reason: 'Preview sample' }, token);
    }
  }
  call(server, 'auth.logout', {}, token);
}

export function startPreview({ port = 8080, fresh = false, quiet = false } = {}) {
  const { web, gas, id } = build({ apiUrl: 'api' });
  const dir = path.join(ROOT, '.preview');
  const file = path.join(dir, 'state.json');
  fs.mkdirSync(dir, { recursive: true });
  if (fresh) fs.rmSync(file, { force: true });
  const isNew = !fs.existsSync(file);
  const state = isNew ? emptyState() : { ...emptyState(), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  const server = loadServer(path.join(gas, 'Code.js'), state);
  if (isNew) {
    state.props.SETUP_CODE = String(crypto.randomInt(100000, 1000000));
    if (!fresh) seed(server, state);
  }
  const save = () => fs.writeFileSync(file, JSON.stringify(state));
  // The hourly job (repeating tasks, automatic requisitions), as the Apps
  // Script trigger would run it.
  const runJobs = () => {
    server.job();
    save();
  };
  runJobs();
  const hourly = setInterval(runJobs, 3600000);

  const httpServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    // Preview only: what the stand-in text reading returns for a file name
    // (there is no real text recognition on this computer).
    if (url.pathname === '/preview-ocr' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        const { name, text } = JSON.parse(body);
        state.ocr[name] = text;
        save();
        res.writeHead(204);
        res.end();
      });
      return;
    }
    if (url.pathname === '/api') {
      if (req.method === 'GET') {
        res.writeHead(200, { 'content-type': TYPES['.json'] });
        res.end(JSON.stringify(server.get()));
        return;
      }
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        const reply = server.post(body);
        save();
        res.writeHead(200, { 'content-type': TYPES['.json'] });
        res.end(JSON.stringify(reply));
      });
      return;
    }
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const target = path.normalize(path.join(web, rel));
    if (!target.startsWith(web) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(target)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(target).pipe(res);
  });

  return new Promise((resolve) => {
    httpServer.listen(port, () => {
      if (!quiet) {
        const lines = [`Biblion preview (build ${id}) at http://localhost:${port}/`, `Data: ${path.relative(ROOT, file)}`];
        if (state.props.SETUP_CODE) lines.push(`First-owner setup code: ${state.props.SETUP_CODE}`);
        else lines.push('Sign in as:', ...PREVIEW_USERS.map((u) => `  ${u.username.padEnd(8)} / ${u.password}   (${u.display_name})`));
        lines.push('Stop with Ctrl+C.');
        process.stdout.write(`${lines.join('\n')}\n`);
      }
      httpServer.on('close', () => clearInterval(hourly));
      resolve(httpServer);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'tools', 'preview.mjs')) {
  const i = process.argv.indexOf('--port');
  startPreview({ port: i > 0 ? Number(process.argv[i + 1]) : 8080, fresh: process.argv.includes('--fresh') });
}
