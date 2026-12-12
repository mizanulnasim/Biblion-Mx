// The menu, by subject. A subject has tabs, each an existing page; a person
// sees the tabs they have the permission for, and a subject when one of its
// tabs is theirs. A tab with `unless` is the person's own (My work) only
// for those who lack that permission: staff see their rota and leave there,
// managers under Staff. So a page is in one subject for any one person.
// `tab` is the short name on the tab strip where the page's title is long;
// `more` tabs sit under "More" on a phone; `or` pages stand in for a tab
// the person may not open. Setup is one page: the settings pages are
// listed on it (SETUP), not in the menu. `part` names the colour of the
// subject's part of the app (shared/lists/order.js); Home and My work,
// which are the person's own, have none.

// Everyone who may change any setting, users, the activity log or devices.
const SETUP_PERM = 'settings.manage|setup.hr|setup.books|setup.tasks|acc.setup|users.manage|audit.view|attendance.manage|backup.manage|events.manage';

const SUBJECTS = Object.freeze([
  { id: 'home', title: 'nav.home', icon: 'home', tabs: [{ path: '/', title: 'nav.home' }] },
  // Tasks opens on the tasks; announcements come first on its strip.
  { id: 'tasks', title: 'nav.tasks', icon: 'check', part: 'tasks', open: '/tasks', tabs: [
    { path: '/notices', title: 'nav.notices', hint: 'nav.notices_hint' },
    { path: '/tasks', title: 'nav.tasks', hint: 'nav.tasks_hint', perm: 'tasks.view_all|self.staff' },
    { path: '/tasks/repeating', title: 'nav.tasks_repeating', tab: 'tab.repeating', hint: 'nav.tasks_repeating_hint', perm: 'tasks.manage' },
  ] },
  { id: 'mywork', title: 'sub.mywork', icon: 'clock', tabs: [
    { path: '/rota', title: 'nav.rota', hint: 'nav.rota_hint', perm: 'self.staff', unless: 'schedule.view' },
    { path: '/me/attendance', title: 'nav.my_attendance', tab: 'nav.attendance', hint: 'nav.my_attendance_hint', perm: 'self.staff' },
    { path: '/leave', title: 'nav.leave', hint: 'nav.leave_hint', perm: 'self.staff', unless: 'leave.approve' },
    { path: '/me/pay', title: 'nav.my_pay', tab: 'tab.pay', hint: 'nav.my_pay_hint', perm: 'self.staff', more: true },
    { path: '/reviews', title: 'nav.reviews', hint: 'nav.reviews_hint', perm: 'self.staff', unless: 'performance.manage', more: true },
    { path: '/claims', title: 'nav.claims', hint: 'nav.claims_hint', perm: 'self.staff', unless: 'acc.expense', more: true },
    { path: '/procedures', title: 'nav.procedures', hint: 'nav.procedures_hint', perm: 'self.staff', more: true },
    { path: '/stars', title: 'nav.stars', hint: 'nav.stars_hint', unless: 'staff.view', more: true },
    { path: '/me/leaving', title: 'nav.my_leaving', hint: 'nav.my_leaving_hint', perm: 'self.staff', more: true },
  ] },
  { id: 'money', title: 'sub.money', icon: 'money', part: 'money', tabs: [
    { path: '/money', title: 'nav.money', hint: 'nav.money_hint', perm: 'acc.entry' },
    { path: '/pay', title: 'nav.pay', hint: 'nav.pay_hint', perm: 'acc.staffpay|acc.vendor.pay|acc.publisher.pay|acc.expense|acc.shareholders' },
    // Closing holds the daily shift, the day and the month: the tab opens
    // the first of them the person may.
    { path: '/closing', title: 'nav.closing', tab: 'tab.closing', hint: 'nav.closing_hint', perm: 'closing.day',
      or: [{ path: '/daily', title: 'nav.daily', perm: 'acc.daily' }, { path: '/closing/month', title: 'nav.month_closing', perm: 'closing.month' }] },
    { path: '/suppliers', title: 'nav.suppliers', hint: 'nav.suppliers_hint', perm: 'acc.view_all', more: true },
    { path: '/claims', title: 'nav.claims', hint: 'nav.claims_hint', perm: 'acc.expense', more: true },
    { path: '/shareholders', title: 'nav.shareholders', hint: 'nav.shareholders_hint', perm: 'acc.shareholders', more: true },
    { path: '/statements', title: 'nav.statements', hint: 'nav.statements_hint', perm: 'acc.view_all', more: true },
  ] },
  { id: 'books', title: 'sub.books', icon: 'book', part: 'stock', tabs: [
    { path: '/books', title: 'nav.books', hint: 'nav.books_hint', perm: 'books.view' },
    { path: '/books/sales', title: 'books.sales_title', tab: 'tab.sales', hint: 'nav.book_sales_hint', perm: 'books.sell' },
    { path: '/books/deliveries', title: 'nav.deliveries', hint: 'nav.delivery_hint', perm: 'books.view' },
    { path: '/books/orders', title: 'nav.orders', hint: 'nav.orders_hint', perm: 'books.orders', more: true },
    { path: '/books/reqs', title: 'nav.requisitions', hint: 'nav.requisitions_hint', perm: 'books.view', more: true },
    { path: '/books/stocktake', title: 'nav.stocktake', hint: 'nav.stocktake_hint', perm: 'books.adjust', more: true },
    { path: '/books/moves', title: 'nav.stock_moves', hint: 'nav.stock_moves_hint', perm: 'books.view', more: true },
  ] },
  { id: 'cafe', title: 'sub.cafe', icon: 'cup', part: 'stock', tabs: [
    { path: '/cafe/count', title: 'nav.cafe_count', tab: 'tab.cafe_count', hint: 'nav.cafe_count_hint', perm: 'cafe.count' },
    { path: '/cafe/orders', title: 'nav.cafe_orders', tab: 'tab.cafe_orders', hint: 'nav.cafe_orders_hint', perm: 'cafe.view' },
    { path: '/cafe/items', title: 'nav.cafe_items', tab: 'tab.items', hint: 'nav.cafe_items_hint', perm: 'cafe.view' },
    { path: '/cafe/waste', title: 'nav.cafe_waste', tab: 'tab.cafe_waste', hint: 'nav.cafe_waste_hint', perm: 'cafe.view' },
  ] },
  { id: 'customers', title: 'sub.customers', icon: 'users', part: 'events', tabs: [
    { path: '/customers', title: 'nav.customers', hint: 'nav.customers_hint', perm: 'customers.view' },
    { path: '/promotions', title: 'nav.promotions', hint: 'nav.promotions_hint', perm: 'customers.view' },
  ] },
  { id: 'events', title: 'sub.events', icon: 'star', part: 'events', tabs: [
    { path: '/shop-events', title: 'nav.shop_events', hint: 'nav.shop_events_hint' },
    { path: '/events', title: 'nav.events', hint: 'nav.events_hint' },
    { path: '/gate', title: 'nav.gate', hint: 'nav.gate_hint' },
  ] },
  { id: 'staff', title: 'nav.staff', icon: 'badge', part: 'staff', tabs: [
    { path: '/staff', title: 'nav.staff', tab: 'tab.everyone', hint: 'nav.staff_hint', perm: 'staff.view' },
    { path: '/attendance', title: 'nav.attendance', hint: 'nav.attendance_hint', perm: 'attendance.view' },
    { path: '/rota', title: 'nav.rota', hint: 'nav.rota_hint', perm: 'schedule.view' },
    { path: '/leave', title: 'nav.leave', hint: 'nav.leave_hint', perm: 'leave.approve', more: true },
    { path: '/payroll', title: 'nav.payroll', hint: 'nav.payroll_hint', perm: 'payroll.view', more: true },
    { path: '/people', title: 'nav.people', tab: 'tab.overview', hint: 'nav.people_hint', perm: 'staff.view', more: true },
    { path: '/reviews', title: 'nav.reviews', hint: 'nav.reviews_hint', perm: 'performance.manage', more: true },
    { path: '/stars', title: 'nav.stars', hint: 'nav.stars_hint', perm: 'staff.view', more: true },
    { path: '/hr-records', title: 'nav.hr_records', hint: 'nav.hr_records_hint', perm: 'staff.edit', more: true },
    { path: '/recruitment', title: 'nav.recruitment', hint: 'nav.recruitment_hint', perm: 'recruitment.manage', more: true },
    { path: '/leaving', title: 'nav.leaving', hint: 'nav.leaving_hint', perm: 'separation.manage', more: true },
  ] },
  { id: 'documents', title: 'sub.documents', icon: 'log', part: 'indigo', tabs: [
    { path: '/uploads', title: 'nav.uploads', tab: 'tab.to_check', hint: 'nav.uploads_hint', perm: 'intake.upload' },
    { path: '/documents', title: 'nav.documents', hint: 'nav.documents_hint', perm: 'intake.upload' },
  ] },
  { id: 'reports', title: 'nav.reports', icon: 'chart', part: 'other', tabs: [
    { path: '/reports', title: 'nav.reports', hint: 'nav.reports_hint', perm: 'acc.view_all|payroll.view|closing.month|acc.shareholders|books.view|books.requisition|reports.view' },
  ] },
  { id: 'setup', title: 'nav.setup', icon: 'settings', part: 'other', tabs: [{ path: '/setup', title: 'nav.setup', hint: 'nav.setup_hint', perm: SETUP_PERM }] },
]);

// Pages that are no tab but are found by name. One with `under` opens from
// that tab's page; with `link` too, the frame puts a link to it at the top
// of that page. One under no tab has an icon (and a part) of its own.
const OTHER = Object.freeze([
  { path: '/daily', under: '/closing', link: true, title: 'nav.daily', hint: 'nav.daily_hint', perm: 'acc.daily' },
  { path: '/closing/month', under: '/closing', link: true, title: 'nav.month_closing', hint: 'nav.month_closing_hint', perm: 'closing.month' },
  { path: '/team', under: '/attendance', link: true, title: 'nav.team', hint: 'nav.team_hint', perm: 'attendance.view' },
  { path: '/staff/former', under: '/staff', link: true, title: 'nav.former_staff', hint: 'nav.former_staff_hint', perm: 'staff.view' },
  { path: '/staff/changes', under: '/staff', link: true, title: 'nav.staff_changes', hint: 'nav.staff_changes_hint', perm: 'staff.edit' },
  { path: '/dashboard', title: 'nav.dashboard', hint: 'nav.dashboard_hint', icon: 'chart', part: 'other', perm: 'acc.view_all' },
  { path: '/upload', under: '/uploads', title: 'nav.upload', hint: 'nav.upload_hint', perm: 'intake.upload' },
  { path: '/books/delivery', under: '/books/deliveries', title: 'books.new_delivery', hint: 'nav.delivery_hint', perm: 'books.receive' },
  { path: '/books/order', title: 'order.new_title', hint: 'nav.order_hint', icon: 'book', part: 'stock', perm: 'books.order' },
  { path: '/me', title: 'nav.me', hint: 'nav.me_hint', icon: 'settings' },
]);

// Listed on the Setup page, each with the part of the app it sets up
// (`part`; `icon` where the part's own would not tell it apart; one with
// no part is the app's own), in this order: getting started and who may
// sign in, then money, café, events, tasks and staff, then the records.
const SETUP = Object.freeze([
  { path: '/start', title: 'nav.start', hint: 'nav.start_hint', perm: 'acc.setup' },
  { path: '/users', title: 'nav.users', hint: 'nav.users_hint', perm: 'users.manage' },
  { path: '/setup/money', part: 'money', title: 'nav.setup_money', hint: 'nav.setup_money_hint', perm: 'acc.setup' },
  { path: '/setup/recurring', part: 'money', title: 'lists.recurring', hint: 'nav.recurring_hint', perm: 'acc.setup' },
  { path: '/setup/cafe', part: 'stock', icon: 'cup', title: 'nav.setup_cafe', hint: 'nav.setup_cafe_hint', perm: 'cafe.setup' },
  { path: '/setup/partners', part: 'events', title: 'nav.setup_partners', hint: 'nav.setup_partners_hint', perm: 'events.manage' },
  { path: '/setup/tasks', part: 'tasks', title: 'nav.setup_tasks', hint: 'nav.setup_tasks_hint', perm: 'setup.tasks' },
  { path: '/setup/hr', part: 'staff', title: 'nav.setup_hr', hint: 'nav.setup_hr_hint', perm: 'setup.hr' },
  { path: '/settings/leave', part: 'staff', title: 'nav.leave_types', hint: 'nav.leave_types_hint', perm: 'setup.hr' },
  { path: '/settings/attendance', part: 'staff', title: 'hr.devices', hint: 'nav.devices_hint', perm: 'attendance.manage' },
  { path: '/settings/letters', part: 'staff', title: 'nav.settings_letters', hint: 'nav.settings_letters_hint', perm: 'setup.hr' },
  { path: '/settings/reviews', part: 'staff', title: 'nav.settings_reviews', hint: 'nav.settings_reviews_hint', perm: 'setup.hr' },
  { path: '/settings/onboarding', part: 'staff', title: 'nav.settings_onboarding', hint: 'nav.settings_onboarding_hint', perm: 'setup.hr' },
  { path: '/activity', title: 'nav.activity', hint: 'nav.activity_hint', perm: 'audit.view' },
  { path: '/backup', title: 'nav.backup', hint: 'nav.backup_hint', perm: 'backup.manage' },
]);

// Pages that open from a tab's page whose address doesn't say so.
const UNDER = Object.freeze({ '/upload/doc': '/uploads', '/assets': '/hr-records' });

const shown = (item, can) => (!item.perm || item.perm.split('|').some(can)) && !(item.unless && can(item.unless));

// The tab as this person has it: the page itself or the first that stands
// in for it; null when none is theirs.
function tabFor(tab, icon, can) {
  const page = [tab, ...(tab.or || [])].find((x) => shown(x, can));
  return page ? { path: page.path, title: page.title, tab: tab.tab, hint: tab.hint, more: Boolean(tab.more), icon } : null;
}

// The menu for a person: [{id, title, icon, part, path, tabs}], where path
// is the first tab they may open.
export function subjectsFor(can) {
  return SUBJECTS.map((s) => {
    const tabs = s.tabs.map((tab) => tabFor(tab, s.icon, can)).filter(Boolean);
    const first = tabs.find((tab) => tab.path === s.open) || tabs[0];
    return { id: s.id, title: s.title, icon: s.icon, part: s.part, path: first ? first.path : '', tabs };
  }).filter((s) => s.tabs.length);
}

// Every page a person can be sent to by name: their tabs (with their
// subject's title), the other pages and the Setup pages.
function placesFor(can) {
  const subjects = subjectsFor(can);
  const taken = new Set(subjects.flatMap((s) => s.tabs.map((tab) => tab.path)));
  return [
    ...subjects.flatMap((s) => s.tabs.map((tab) => ({ ...tab, subject: s.title }))),
    ...OTHER.filter((item) => shown(item, can) && !taken.has(item.path)),
    ...SETUP.filter((item) => shown(item, can)).map((item) => ({ ...item, icon: 'settings' })),
  ];
}

// A subject's tabs on a phone: {first: the tabs on the strip, rest: those
// under "More"}. Three show, those not marked `more` before the others; a
// tab that would be alone under "More" shows on the strip instead.
const PHONE_TABS = 3;
export function phoneTabs(tabs) {
  const ordered = [...tabs.filter((tab) => !tab.more), ...tabs.filter((tab) => tab.more)];
  const shown = ordered.length === PHONE_TABS + 1 ? ordered.length : PHONE_TABS;
  return { first: ordered.slice(0, shown), rest: ordered.slice(shown) };
}

// A page that is no tab belongs to the tab it opens from: the one named
// for it, its list (/customer under /customers) or the page above it
// (/money/new under /money). Null for a tab, and for a page with no such tab.
export function parentOf(path, can) {
  const tabs = subjectsFor(can).flatMap((s) => s.tabs);
  if (tabs.some((tab) => tab.path === path)) return null;
  const named = SETUP.some((item) => item.path === path) ? '/setup' : UNDER[path] || (OTHER.find((item) => item.path === path) || {}).under;
  return tabs.find((tab) => tab.path === named) || tabs.find((tab) => tab.path === `${path}s`)
    || tabs.filter((tab) => tab.path !== '/' && path.startsWith(`${tab.path}/`)).sort((a, b) => b.path.length - a.path.length)[0] || null;
}

// A page under no tab: its own icon and part ({icon, part}), if it has them.
export const signOf = (path) => OTHER.find((item) => item.path === path && item.icon);

// The pages linked from the top of a tab's page, for this person.
export function linksUnder(path, can) {
  return OTHER.filter((item) => item.link && item.under === path && shown(item, can));
}

// The phone's bottom bar: whether Tasks shows, and the person's daily job
// (staff the café count, else the rota; a manager the daily shift; a
// shareholder Money), or the first of JOBS they may open; null with none.
const JOBS = Object.freeze([
  { path: '/daily', title: 'nav.daily', icon: 'daily', part: 'sky' },
  { path: '/cafe/count', title: 'nav.cafe_count', icon: 'cup', part: 'stock' },
  { path: '/money', title: 'sub.money', icon: 'money', part: 'money' },
  { path: '/rota', title: 'nav.rota', icon: 'clock' },
  { path: '/reports', title: 'nav.reports', icon: 'chart', part: 'other' },
]);
const FIRST_JOB = { 1: ['/cafe/count', '/rota'], 2: ['/daily'], 3: ['/money'] };

export function bottomFor(can, level) {
  const open = new Set(placesFor(can).map((p) => p.path));
  const path = [...FIRST_JOB[Math.min(Math.max(level, 1), 3)], ...JOBS.map((j) => j.path)].find((p) => open.has(p));
  return { tasks: open.has('/tasks'), job: JOBS.find((j) => j.path === path) || null };
}

// The + menu: what this person may add, from any page. `perm` here needs
// every permission named.
const ADD = Object.freeze([
  { href: '/money/new?kind=expense', title: 'add.money_out', perm: 'acc.entry' },
  { href: '/money/new?kind=income', title: 'add.money_in', perm: 'acc.entry' },
  { href: '/upload', title: 'nav.upload', perm: 'intake.upload' },
  { href: '/books/order', title: 'add.order', perm: 'books.order' },
  { href: '/tasks?give=1', title: 'add.task', perm: 'tasks.create|tasks.view_all' },
]);

export function addFor(can) {
  return ADD.filter((item) => item.perm.split('|').every(can));
}

// The settings pages a person may open, for the Setup page.
export function setupLinks(can) {
  return SETUP.filter((item) => shown(item, can));
}

// Whether a text has every typed word, in any order (Search, and Setup's
// "Find a setting"). A typed word also finds the shorter word it grows
// from ("opening" finds "open").
const STEM_MIN = 4;
export function finder(typed) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return (text) => {
    const body = text.toLowerCase();
    const stems = body.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
    return words.every((w) => body.includes(w) || stems.some((s) => s.length >= STEM_MIN && w.startsWith(s)));
  };
}

// The pages whose name, or else whose subject, hint or address, has every
// typed word; those found by name first. `t` gives a message's text.
export function findPages(can, typed, t) {
  if (!typed.trim()) return [];
  const has = finder(typed);
  const named = [];
  const rest = [];
  for (const p of placesFor(can)) {
    const name = `${t(p.title)} ${p.tab ? t(p.tab) : ''}`;
    if (has(name)) named.push(p);
    else if (has(`${name} ${p.subject ? t(p.subject) : ''} ${p.hint ? t(p.hint) : ''} ${p.path.replace(/[/-]/g, ' ')}`)) rest.push(p);
  }
  return [...named, ...rest];
}

