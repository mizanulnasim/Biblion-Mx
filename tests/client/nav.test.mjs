// The menu by subject: what each built-in role sees, that nothing the old
// menu offered is lost, and that nothing shown is closed to the person.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { roleById } from '../../shared/schema/permissions.js';
import { addFor, bottomFor, findPages, linksUnder, parentOf, phoneTabs, setupLinks, subjectsFor } from '../../client/src/pages/nav.js';

// A role's `can`: its permissions, and 'self.staff' for someone with a staff record.
const person = (roleId, hasRecord, { grant = [], deny = [] } = {}) => {
  const set = new Set([...roleById(roleId).permissions, ...grant].filter((p) => !deny.includes(p)));
  return (permission) => (permission === 'self.staff' ? hasRecord : set.has(permission));
};
const PEOPLE = {
  'shareholder': person('ROL-OWNER', false),
  'shareholder with a staff record': person('ROL-OWNER', true),
  'manager': person('ROL-MANAGER', true),
  'staff': person('ROL-STAFF', true),
};
const LEVEL = { 'shareholder': 3, 'shareholder with a staff record': 3, 'manager': 2, 'staff': 1 };

// Every page the app declares, as the build reads them: path → permission.
const PAGE = /export const \w+Page = \{\s*path: '([^']+)',\s*title: '[^']+',(?:\s*perm: '([^']+)',)?/g;
const dir = new URL('../../client/src/pages/', import.meta.url);
const ROUTES = new Map(fs.readdirSync(dir).flatMap((f) => [...fs.readFileSync(new URL(f, dir), 'utf8').matchAll(PAGE)].map((m) => [m[1], m[2] || ''])));
const mayOpen = (can, path) => ROUTES.has(path) && (!ROUTES.get(path) || ROUTES.get(path).split('|').some(can));

// The menu before the redesign: every path it listed (Setup's pages too),
// with the permission it asked for there.
const SETUP_PERM = 'settings.manage|setup.hr|setup.books|setup.tasks|acc.setup|users.manage|audit.view|attendance.manage|backup.manage|events.manage';
const OLD_MENU = [['/', ''], ['/tasks', 'tasks.view_all|self.staff'], ['/notices', ''], ['/team', 'attendance.view'], ['/dashboard', 'acc.view_all'],
  ['/reports', 'acc.view_all|payroll.view|closing.month|acc.shareholders|books.view|books.requisition|reports.view'], ['/stars', ''], ['/me/attendance', 'self.staff'],
  ['/me/pay', 'self.staff'], ['/upload', 'intake.upload'], ['/cafe/count', 'cafe.count'], ['/daily', 'acc.daily'], ['/closing', 'closing.day'], ['/books/sales', 'books.sell'],
  ['/books/delivery', 'books.receive'], ['/books', 'books.view'], ['/books/order', 'books.order'], ['/books/orders', 'books.orders'], ['/books/reqs', 'books.requisition'],
  ['/books/moves', 'books.view'], ['/books/stocktake', 'books.adjust'], ['/cafe/orders', 'cafe.view'], ['/cafe/items', 'cafe.view'], ['/customers', 'customers.view'],
  ['/shop-events', ''], ['/events', ''], ['/promotions', 'customers.view'], ['/money', 'acc.entry'], ['/claims', 'self.staff|acc.expense'], ['/pay', 'acc.staffpay|acc.vendor.pay'],
  ['/suppliers', 'acc.view_all'], ['/statements', 'acc.view_all'], ['/shareholders', 'acc.shareholders'], ['/closing/month', 'closing.month'], ['/people', 'staff.view'],
  ['/staff', 'staff.view'], ['/attendance', 'attendance.view'], ['/rota', 'schedule.view|self.staff'], ['/leave', 'leave.approve|self.staff'], ['/payroll', 'payroll.view'],
  ['/reviews', 'performance.manage|self.staff'], ['/recruitment', 'recruitment.manage'], ['/leaving', 'separation.manage'], ['/staff/former', 'staff.view'],
  ['/staff/changes', 'staff.edit'], ['/hr-records', 'staff.edit'], ['/me/leaving', 'self.staff'], ['/uploads', 'intake.upload'], ['/documents', 'intake.upload'],
  ['/setup', SETUP_PERM], ['/me', ''], ['/start', 'acc.setup'], ['/setup/cafe', 'cafe.setup'], ['/setup/recurring', 'acc.setup'], ['/setup/money', 'acc.setup'],
  ['/setup/hr', 'setup.hr'], ['/setup/tasks', 'setup.tasks'], ['/settings/attendance', 'attendance.manage'], ['/settings/leave', 'setup.hr'], ['/settings/letters', 'setup.hr'],
  ['/settings/reviews', 'setup.hr'], ['/settings/onboarding', 'setup.hr'], ['/users', 'users.manage'], ['/activity', 'audit.view'], ['/backup', 'backup.manage']];

const menuOf = (can) => subjectsFor(can).map((s) => `${s.id}: ${s.tabs.map((tab) => tab.path + (tab.more ? '*' : '')).join(' ')}`);

test('The menu each built-in role sees (a * marks a tab under "More" on a phone)', () => {
  assert.deepEqual(menuOf(PEOPLE.shareholder), [
    'home: /',
    'tasks: /notices /tasks /tasks/repeating',
    'money: /money /pay /closing /suppliers* /claims* /shareholders* /statements*',
    'books: /books /books/sales /books/deliveries /books/orders* /books/reqs* /books/stocktake* /books/moves*',
    'cafe: /cafe/count /cafe/orders /cafe/items /cafe/waste',
    'customers: /customers /promotions',
    'events: /shop-events /events /gate',
    'staff: /staff /attendance /rota /leave* /payroll* /people* /reviews* /stars* /hr-records* /recruitment* /leaving*',
    'documents: /uploads /documents',
    'reports: /reports',
    'setup: /setup',
  ]);
  assert.deepEqual(menuOf(PEOPLE['shareholder with a staff record'])[2], 'mywork: /me/attendance /me/pay* /procedures* /me/leaving*');
  assert.deepEqual(menuOf(PEOPLE.manager), [
    'home: /',
    'tasks: /notices /tasks /tasks/repeating',
    'mywork: /me/attendance /me/pay* /procedures* /me/leaving*',
    'money: /money /pay /closing /claims*',
    'books: /books /books/sales /books/deliveries /books/orders* /books/reqs* /books/stocktake* /books/moves*',
    'cafe: /cafe/count /cafe/orders /cafe/items /cafe/waste',
    'customers: /customers /promotions',
    'events: /shop-events /events /gate',
    'staff: /staff /attendance /rota /leave* /people* /reviews* /stars* /hr-records* /recruitment* /leaving*',
    'documents: /uploads /documents',
    'reports: /reports',
    'setup: /setup',
  ]);
  // To pay is a manager's for the expense claims she pays; without entering expenses it is gone.
  assert.equal(menuOf(person('ROL-MANAGER', true, { deny: ['acc.expense'] }))[3], 'money: /money /closing');
  assert.deepEqual(menuOf(PEOPLE.staff), [
    'home: /',
    'tasks: /notices /tasks',
    'mywork: /rota /me/attendance /leave /me/pay* /reviews* /claims* /procedures* /stars* /me/leaving*',
    'books: /books /books/deliveries /books/reqs* /books/moves*',
    'cafe: /cafe/count',
    'events: /shop-events /events /gate',
    'reports: /reports',
  ]);
});

test('Nobody is shown a tab, link or + entry for a page they may not open, and no page is in two subjects', () => {
  for (const [name, can] of Object.entries(PEOPLE)) {
    const subjects = subjectsFor(can);
    const tabs = subjects.flatMap((s) => s.tabs);
    // Tasks opens on the tasks, though announcements come first on its strip.
    for (const s of subjects) assert.equal(s.path, s.id === 'tasks' && mayOpen(can, '/tasks') ? '/tasks' : s.tabs[0].path, `${name}: ${s.id} opens on its tab`);
    for (const tab of tabs) assert.ok(mayOpen(can, tab.path), `${name}: tab ${tab.path}`);
    assert.equal(new Set(tabs.map((tab) => tab.path)).size, tabs.length, `${name}: a page in two subjects`);
    for (const tab of tabs) for (const link of linksUnder(tab.path, can)) assert.ok(mayOpen(can, link.path), `${name}: link ${link.path}`);
    for (const link of setupLinks(can)) assert.ok(mayOpen(can, link.path), `${name}: Setup link ${link.path}`);
    for (const item of addFor(can)) assert.ok(mayOpen(can, item.href.split('?')[0]), `${name}: + ${item.href}`);
    for (const page of findPages(can, 'a', (id) => `a ${id}`)) assert.ok(mayOpen(can, page.path), `${name}: found ${page.path}`);
  }
});

test('Every page of the old menu a person may open is still a tab, a Setup link, a link on a tab\'s page or in the + menu, and is found by name', () => {
  // Reached from the foot of the menu, a button on its list, or by name only.
  const ELSEWHERE = { '/me': 'the foot of the menu', '/books/delivery': 'the button on Deliveries (and on an order to a publisher)', '/dashboard': 'by name (Home links to it in the next step)' };
  for (const [name, can] of Object.entries(PEOPLE)) {
    const tabs = subjectsFor(can).flatMap((s) => s.tabs.map((tab) => tab.path));
    const reach = new Set([...tabs, ...tabs.flatMap((path) => linksUnder(path, can).map((x) => x.path)),
      ...(tabs.includes('/setup') ? setupLinks(can).map((x) => x.path) : []), ...addFor(can).map((x) => x.href.split('?')[0])]);
    const found = new Set(findPages(can, 'a', (id) => `a ${id}`).map((p) => p.path));
    for (const [path] of OLD_MENU.filter(([, perm]) => !perm || perm.split('|').some(can))) {
      assert.ok(reach.has(path) || ELSEWHERE[path], `${name}: ${path} can no longer be reached`);
      assert.ok(found.has(path), `${name}: ${path} is not found by name`);
    }
  }
});

test('A page that is no tab lights the tab it opens from', () => {
  const owner = PEOPLE.shareholder;
  const under = (path, can = owner) => (parentOf(path, can) || { path: null }).path;
  assert.equal(under('/money', owner), null);
  assert.equal(under('/money/new'), '/money');
  assert.equal(under('/money/many', PEOPLE.manager), '/money');
  assert.equal(under('/daily'), '/closing');
  assert.equal(under('/closing/month'), '/closing');
  assert.equal(under('/team'), '/attendance');
  assert.equal(under('/staff/one'), '/staff');
  assert.equal(under('/staff/former'), '/staff');
  assert.equal(under('/customer'), '/customers');
  assert.equal(under('/books/delivery'), '/books/deliveries');
  assert.equal(under('/books/order'), '/books/orders');
  assert.equal(under('/books/order', PEOPLE.staff), '/books');
  assert.equal(under('/notices/manage'), '/notices');
  assert.equal(under('/shareholders/changes'), '/shareholders');
  assert.equal(under('/recruitment/vacancies'), '/recruitment');
  assert.equal(under('/assets'), '/hr-records');
  assert.equal(under('/upload'), '/uploads');
  assert.equal(under('/upload/doc'), '/uploads');
  assert.equal(under('/users'), '/setup');
  assert.equal(under('/settings/leave'), '/setup');
  assert.equal(under('/dashboard'), null);
  assert.deepEqual(linksUnder('/closing', owner).map((x) => x.path), ['/daily', '/closing/month']);
  assert.deepEqual(linksUnder('/closing', PEOPLE.manager).map((x) => x.path), ['/daily']);
  assert.deepEqual(linksUnder('/staff', PEOPLE.manager).map((x) => x.path), ['/staff/former', '/staff/changes']);
  assert.deepEqual(linksUnder('/attendance', owner).map((x) => x.path), ['/team']);
});

test('Closing opens the daily shift for someone who enters the shift but may not close the day', () => {
  const can = person('ROL-MANAGER', true, { deny: ['closing.day'] });
  const money = subjectsFor(can).find((s) => s.id === 'money');
  assert.deepEqual(money.tabs.map((tab) => tab.path), ['/money', '/pay', '/daily', '/claims']);
  assert.equal(parentOf('/daily', can), null);
  assert.equal(findPages(can, 'daily shift', (id) => ({ 'nav.daily': 'Daily shift' }[id] || id)).filter((p) => p.path === '/daily').length, 1);
});

test('A page managed by some is their own for the others: never both', () => {
  const lead = person('ROL-STAFF', true, { grant: ['schedule.view', 'staff.view'] });
  const at = (can, path) => subjectsFor(can).filter((s) => s.tabs.some((tab) => tab.path === path)).map((s) => s.id);
  assert.deepEqual(at(PEOPLE.staff, '/rota'), ['mywork']);
  assert.deepEqual(at(lead, '/rota'), ['staff']);
  assert.deepEqual(at(PEOPLE.staff, '/stars'), ['mywork']);
  assert.deepEqual(at(lead, '/stars'), ['staff']);
  assert.deepEqual(at(PEOPLE.staff, '/claims'), ['mywork']);
  assert.deepEqual(at(PEOPLE.manager, '/claims'), ['money']);
});

test('The bottom bar: Tasks for those who have them, and the daily job by role', () => {
  const job = (can, level) => (bottomFor(can, level).job || { path: null }).path;
  assert.equal(job(PEOPLE.staff, 1), '/cafe/count');
  assert.equal(job(person('ROL-STAFF', true, { deny: ['cafe.count'] }), 1), '/rota');
  assert.equal(job(PEOPLE.manager, 2), '/daily');
  assert.equal(job(person('ROL-MANAGER', true, { deny: ['acc.daily'] }), 2), '/cafe/count');
  assert.equal(job(PEOPLE.shareholder, 3), '/money');
  assert.equal(job(person('ROL-STAFF', false, { deny: ['cafe.count', 'books.view'] }), 1), null);
  assert.equal(bottomFor(PEOPLE.staff, 1).tasks, true);
  assert.equal(bottomFor(person('ROL-STAFF', false), 1).tasks, false);
});

test('The + menu offers only what the person may do', () => {
  const titles = (can) => addFor(can).map((x) => x.title);
  assert.deepEqual(titles(PEOPLE.shareholder), ['add.money_out', 'add.money_in', 'nav.upload', 'add.order', 'add.task']);
  assert.deepEqual(titles(PEOPLE.manager), ['add.money_out', 'add.money_in', 'nav.upload', 'add.order', 'add.task']);
  assert.deepEqual(titles(PEOPLE.staff), ['add.order']);
  assert.deepEqual(titles(person('ROL-STAFF', true, { deny: ['books.order'] })), []);
});

test('"Go to" finds tabs, Setup pages and pages off the menu by name, those named first', () => {
  const text = { 'nav.staff': 'Staff', 'tab.everyone': 'Everyone', 'nav.users': 'Users', 'nav.dashboard': 'Dashboard', 'nav.leave': 'Leave', 'nav.leave_types': 'Leave types and holidays', 'nav.rota_hint': 'Ask for a shift or a day-off move' };
  const t = (id) => text[id] || id;
  const paths = (typed, can = PEOPLE.shareholder) => findPages(can, typed, t).map((p) => p.path);
  assert.deepEqual(paths('everyone'), ['/staff']);
  assert.deepEqual(paths('users'), ['/users']);
  assert.deepEqual(paths('DASH'), ['/dashboard']);
  assert.deepEqual(paths('dash', PEOPLE.staff), []);
  assert.deepEqual(paths('leave').slice(0, 2), ['/leave', '/settings/leave']);
  assert.deepEqual(paths('day-off', PEOPLE.staff), ['/rota']);
  assert.deepEqual(paths('  '), []);
});

test('A phone\'s tab strip shows three tabs, filled from those marked for "More", and never leaves one tab alone under "More"', () => {
  const strip = (can, id) => {
    const { first, rest } = phoneTabs(subjectsFor(can).find((s) => s.id === id).tabs);
    return `${first.map((tab) => tab.path).join(' ')} | ${rest.map((tab) => tab.path).join(' ')}`;
  };
  // Three, then the rest under "More".
  assert.equal(strip(PEOPLE.shareholder, 'money'), '/money /pay /closing | /suppliers /claims /shareholders /statements');
  assert.equal(strip(PEOPLE.staff, 'mywork'), '/rota /me/attendance /leave | /me/pay /reviews /claims /procedures /stars /me/leaving');
  // Filled up to three from the tabs marked `more`, in their order.
  const filled = phoneTabs([{ path: '/a' }, { path: '/b', more: true }, { path: '/c', more: true }, { path: '/d', more: true }, { path: '/e', more: true }]);
  assert.deepEqual([filled.first.map((tab) => tab.path), filled.rest.map((tab) => tab.path)], [['/a', '/b', '/c'], ['/d', '/e']]);
  assert.equal(strip(PEOPLE.manager, 'mywork'), '/me/attendance /me/pay /procedures /me/leaving | ');
  // One tab left over shows on the strip.
  assert.equal(strip(PEOPLE.manager, 'money'), '/money /pay /closing /claims | ');
  assert.equal(strip(PEOPLE.staff, 'books'), '/books /books/deliveries /books/reqs /books/moves | ');
  // Three or fewer all show.
  assert.equal(strip(PEOPLE.shareholder, 'cafe'), '/cafe/count /cafe/orders /cafe/items /cafe/waste | ');
  for (const can of Object.values(PEOPLE)) {
    for (const s of subjectsFor(can)) {
      const { first, rest } = phoneTabs(s.tabs);
      assert.equal(first.length + rest.length, s.tabs.length, s.id);
      assert.notEqual(rest.length, 1, s.id);
      assert.ok(rest.length === 0 || first.length === 3, s.id);
    }
  }
});

test('Setup lists its pages by part of the app: getting started and users, money, café, events, tasks, staff, then the records', () => {
  assert.deepEqual(setupLinks(PEOPLE.shareholder).map((x) => x.path), ['/start', '/users', '/setup/money', '/setup/recurring', '/setup/cafe', '/setup/partners', '/setup/tasks',
    '/setup/hr', '/settings/leave', '/settings/attendance', '/settings/letters', '/settings/reviews', '/settings/onboarding', '/activity', '/backup']);
});
