// The menu, by the working day. Each item shows only to people with its
// permission, and a section only when something in it shows. An item with
// `manage` is the person's own (My work) when they lack that permission:
// staff see their rota and leave there, managers under People. Staff see
// My work first. Setup is one item: the settings pages are listed on it
// (group 'setup'), not in the menu.

const NAV_GROUPS = Object.freeze([
  { id: 'top', label: '' },
  { id: 'mywork', label: 'nav.group.mywork' },
  { id: 'today', label: 'nav.group.today' },
  { id: 'books', label: 'nav.group.books' },
  { id: 'cafe', label: 'nav.group.cafe' },
  { id: 'customers', label: 'nav.group.customers' },
  { id: 'money', label: 'nav.group.money' },
  { id: 'people', label: 'nav.group.people' },
  { id: 'papers', label: 'nav.group.papers' },
  { id: 'end', label: '' },
]);

// Everyone who may change any setting, users, the activity log or devices.
const SETUP_PERM = 'settings.manage|setup.hr|setup.books|setup.tasks|acc.setup|users.manage|audit.view|attendance.manage|backup.manage';

const NAV = Object.freeze([
  { path: '/', group: 'top', title: 'nav.home', icon: 'home' },
  { path: '/tasks', group: 'top', title: 'nav.tasks', hint: 'nav.tasks_hint', icon: 'check', perm: 'tasks.view_all|self.staff' },
  { path: '/notices', group: 'top', title: 'nav.notices', hint: 'nav.notices_hint', icon: 'log' },
  { path: '/team', group: 'top', title: 'nav.team', hint: 'nav.team_hint', icon: 'users', perm: 'attendance.view' },
  { path: '/dashboard', group: 'top', title: 'nav.dashboard', hint: 'nav.dashboard_hint', icon: 'chart', perm: 'acc.view_all' },
  { path: '/reports', group: 'top', title: 'nav.reports', hint: 'nav.reports_hint', icon: 'log', perm: 'acc.view_all|payroll.view|closing.month|acc.shareholders|books.view|books.requisition|reports.view' },
  { path: '/stars', group: 'top', title: 'nav.stars', hint: 'nav.stars_hint', icon: 'star' },
  { path: '/me/attendance', group: 'mywork', title: 'nav.my_attendance', hint: 'nav.my_attendance_hint', icon: 'clock', perm: 'self.staff' },
  { path: '/me/pay', group: 'mywork', title: 'nav.my_pay', hint: 'nav.my_pay_hint', icon: 'wallet', perm: 'self.staff' },
  // Today, in the order the evening goes: bills in, café count, shift, closing.
  { path: '/upload', group: 'today', title: 'nav.upload', hint: 'nav.upload_hint', icon: 'upload', perm: 'intake.upload' },
  { path: '/cafe/count', group: 'today', title: 'nav.cafe_count', hint: 'nav.cafe_count_hint', icon: 'cup', perm: 'cafe.count' },
  { path: '/daily', group: 'today', title: 'nav.daily', hint: 'nav.daily_hint', icon: 'daily', perm: 'acc.daily' },
  { path: '/closing', group: 'today', title: 'nav.closing', hint: 'nav.closing_hint', icon: 'lock', perm: 'closing.day' },
  { path: '/books/sales', group: 'books', title: 'books.type_sales', hint: 'nav.book_sales_hint', icon: 'book', perm: 'books.sell' },
  { path: '/books/delivery', group: 'books', title: 'books.new_delivery', hint: 'nav.delivery_hint', icon: 'truck', perm: 'books.receive' },
  { path: '/books', group: 'books', title: 'nav.books', hint: 'nav.books_hint', icon: 'book', perm: 'books.view' },
  { path: '/books/order', group: 'books', title: 'order.new_title', hint: 'nav.order_hint', icon: 'book', perm: 'books.order' },
  { path: '/books/orders', group: 'books', title: 'nav.orders', hint: 'nav.orders_hint', icon: 'users', perm: 'books.orders' },
  { path: '/books/reqs', group: 'books', title: 'nav.requisitions', hint: 'nav.requisitions_hint', icon: 'truck', perm: 'books.requisition' },
  { path: '/books/moves', group: 'books', title: 'nav.stock_moves', hint: 'nav.stock_moves_hint', icon: 'log', perm: 'books.view' },
  { path: '/books/stocktake', group: 'books', title: 'nav.stocktake', hint: 'nav.stocktake_hint', icon: 'log', perm: 'books.adjust' },
  { path: '/cafe/orders', group: 'cafe', title: 'nav.cafe_orders', hint: 'nav.cafe_orders_hint', icon: 'truck', perm: 'cafe.view' },
  { path: '/cafe/items', group: 'cafe', title: 'nav.cafe_items', hint: 'nav.cafe_items_hint', icon: 'cup', perm: 'cafe.view' },
  { path: '/customers', group: 'customers', title: 'nav.customers', hint: 'nav.customers_hint', icon: 'users', perm: 'customers.view' },
  { path: '/shop-events', group: 'customers', title: 'nav.shop_events', hint: 'nav.shop_events_hint', icon: 'star' },
  { path: '/events', group: 'customers', title: 'nav.events', hint: 'nav.events_hint', icon: 'daily' },
  { path: '/promotions', group: 'customers', title: 'nav.promotions', hint: 'nav.promotions_hint', icon: 'mail', perm: 'customers.view' },
  { path: '/money', group: 'money', title: 'nav.money', hint: 'nav.money_hint', icon: 'money', perm: 'acc.entry' },
  { path: '/claims', group: 'money', manage: 'acc.expense', title: 'nav.claims', hint: 'nav.claims_hint', icon: 'wallet', perm: 'self.staff|acc.expense' },
  { path: '/pay', group: 'money', title: 'nav.pay', hint: 'nav.pay_hint', icon: 'wallet', perm: 'acc.staffpay|acc.vendor.pay' },
  { path: '/suppliers', group: 'money', title: 'nav.suppliers', hint: 'nav.suppliers_hint', icon: 'truck', perm: 'acc.view_all' },
  { path: '/statements', group: 'money', title: 'nav.statements', hint: 'nav.statements_hint', icon: 'log', perm: 'acc.view_all' },
  { path: '/shareholders', group: 'money', title: 'nav.shareholders', hint: 'nav.shareholders_hint', icon: 'badge', perm: 'acc.shareholders' },
  { path: '/closing/month', group: 'money', title: 'nav.month_closing', hint: 'nav.month_closing_hint', icon: 'lock', perm: 'closing.month' },
  { path: '/people', group: 'people', title: 'nav.people', hint: 'nav.people_hint', icon: 'users', perm: 'staff.view' },
  { path: '/staff', group: 'people', title: 'nav.staff', hint: 'nav.staff_hint', icon: 'badge', perm: 'staff.view' },
  { path: '/attendance', group: 'people', title: 'nav.attendance', hint: 'nav.attendance_hint', icon: 'clock', perm: 'attendance.view' },
  { path: '/rota', group: 'people', manage: 'schedule.view', title: 'nav.rota', hint: 'nav.rota_hint', icon: 'daily', perm: 'schedule.view|self.staff' },
  { path: '/leave', group: 'people', manage: 'leave.approve', title: 'nav.leave', hint: 'nav.leave_hint', icon: 'badge', perm: 'leave.approve|self.staff' },
  { path: '/payroll', group: 'people', title: 'nav.payroll', hint: 'nav.payroll_hint', icon: 'wallet', perm: 'payroll.view' },
  { path: '/reviews', group: 'people', manage: 'performance.manage', title: 'nav.reviews', hint: 'nav.reviews_hint', icon: 'badge', perm: 'performance.manage|self.staff' },
  { path: '/recruitment', group: 'people', title: 'nav.recruitment', hint: 'nav.recruitment_hint', icon: 'users', perm: 'recruitment.manage' },
  { path: '/leaving', group: 'people', title: 'nav.leaving', hint: 'nav.leaving_hint', icon: 'signout', perm: 'separation.manage' },
  { path: '/staff/former', group: 'people', title: 'nav.former_staff', hint: 'nav.former_staff_hint', icon: 'badge', perm: 'staff.view' },
  { path: '/staff/changes', group: 'people', title: 'nav.staff_changes', hint: 'nav.staff_changes_hint', icon: 'badge', perm: 'staff.edit' },
  { path: '/hr-records', group: 'people', title: 'nav.hr_records', hint: 'nav.hr_records_hint', icon: 'badge', perm: 'staff.edit' },
  { path: '/me/leaving', group: 'mywork', title: 'nav.my_leaving', hint: 'nav.my_leaving_hint', icon: 'signout', perm: 'self.staff' },
  { path: '/uploads', group: 'papers', title: 'nav.uploads', hint: 'nav.uploads_hint', icon: 'log', perm: 'intake.upload' },
  { path: '/documents', group: 'papers', title: 'nav.documents', hint: 'nav.documents_hint', icon: 'log', perm: 'intake.upload' },
  { path: '/setup', group: 'end', title: 'nav.setup', hint: 'nav.setup_hint', icon: 'settings', perm: SETUP_PERM },
  { path: '/me', group: 'end', title: 'nav.me', hint: 'nav.me_hint', icon: 'settings' },
  // Listed on the Setup page.
  { path: '/start', group: 'setup', title: 'nav.start', hint: 'nav.start_hint', icon: 'check', perm: 'acc.setup' },
  { path: '/setup/cafe', group: 'setup', title: 'nav.setup_cafe', hint: 'nav.setup_cafe_hint', icon: 'cup', perm: 'cafe.setup' },
  { path: '/setup/recurring', group: 'setup', title: 'lists.recurring', hint: 'nav.recurring_hint', icon: 'daily', perm: 'acc.setup' },
  { path: '/setup/money', group: 'setup', title: 'nav.setup_money', hint: 'nav.setup_money_hint', icon: 'wallet', perm: 'acc.setup' },
  { path: '/setup/hr', group: 'setup', title: 'nav.setup_hr', hint: 'nav.setup_hr_hint', icon: 'badge', perm: 'setup.hr' },
  { path: '/setup/tasks', group: 'setup', title: 'nav.setup_tasks', hint: 'nav.setup_tasks_hint', icon: 'check', perm: 'setup.tasks' },
  { path: '/settings/attendance', group: 'setup', title: 'hr.devices', hint: 'nav.devices_hint', icon: 'settings', perm: 'attendance.manage' },
  { path: '/settings/leave', group: 'setup', title: 'nav.leave_types', hint: 'nav.leave_types_hint', icon: 'settings', perm: 'setup.hr' },
  { path: '/settings/letters', group: 'setup', title: 'nav.settings_letters', hint: 'nav.settings_letters_hint', icon: 'settings', perm: 'setup.hr' },
  { path: '/settings/reviews', group: 'setup', title: 'nav.settings_reviews', hint: 'nav.settings_reviews_hint', icon: 'settings', perm: 'setup.hr' },
  { path: '/settings/onboarding', group: 'setup', title: 'nav.settings_onboarding', hint: 'nav.settings_onboarding_hint', icon: 'settings', perm: 'setup.hr' },
  { path: '/users', group: 'setup', title: 'nav.users', hint: 'nav.users_hint', icon: 'users', perm: 'users.manage' },
  { path: '/activity', group: 'setup', title: 'nav.activity', hint: 'nav.activity_hint', icon: 'log', perm: 'audit.view' },
  { path: '/backup', group: 'setup', title: 'nav.backup', hint: 'nav.backup_hint', icon: 'settings', perm: 'backup.manage' },
]);

const shown = (item, can) => !item.perm || item.perm.split('|').some(can);
const groupOf = (item, can) => (item.manage && !can(item.manage) ? 'mywork' : item.group);

// The menu's sections for a person: [{id, label, items}], My work first
// for people at the staff level.
export function menuFor(can, level) {
  const order = level <= 1 ? ['top', 'mywork', ...NAV_GROUPS.map((g) => g.id).filter((id) => id !== 'top' && id !== 'mywork')] : NAV_GROUPS.map((g) => g.id);
  return order.map((id) => ({ ...NAV_GROUPS.find((g) => g.id === id), items: NAV.filter((item) => groupOf(item, can) === id && shown(item, can)) }))
    .filter((g) => g.items.length);
}

// The phone's bottom bar: staff Home, Tasks, Schedule, Count; managers and
// shareholders Home, Dashboard, Tasks and their first daily job.
const BOTTOM = { staff: ['/', '/tasks', '/rota', '/cafe/count'], others: ['/', '/dashboard', '/tasks', '/daily', '/cafe/count', '/money'] };

export function bottomFor(can, level) {
  return BOTTOM[level <= 1 ? 'staff' : 'others'].map((path) => NAV.find((item) => item.path === path)).filter((item) => shown(item, can)).slice(0, 4);
}

// The settings pages a person may open, for the Setup page.
export function setupLinks(can) {
  return NAV.filter((item) => item.group === 'setup' && shown(item, can));
}

// A person's usual places for Home: the pages they open most on this
// device, first those their role starts with.
const STARTING = {
  staff: ['/tasks', '/me/attendance', '/rota', '/cafe/count'],
  manager: ['/daily', '/money', '/cafe/count', '/closing'],
  owner: ['/dashboard', '/money', '/reports', '/team'],
};
const PLACES = 4;

export function usualPlaces(can, level, visits) {
  const start = STARTING[level >= 3 ? 'owner' : level === 2 ? 'manager' : 'staff'];
  const rank = (item) => (visits[item.path] || 0) * 100 + (start.includes(item.path) ? PLACES - start.indexOf(item.path) : 0);
  return NAV.filter((item) => item.path !== '/' && item.group !== 'end' && shown(item, can) && rank(item) > 0)
    .sort((a, b) => rank(b) - rank(a)).slice(0, PLACES);
}
