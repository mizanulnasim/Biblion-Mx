// Permissions are added here only when a feature that checks them is built.
// Roles carry a level: owner/shareholder 3, manager 2, staff 1.
// A user can be granted extra permissions or have some taken away.

//   acc.entry         use the money screen (enter money and see own entries)
//   acc.expense …     enter that kind directly; without it, a manager may
//                     send the kind as a request for a shareholder
//   acc.daily         enter the daily shift
//   closing.day       close a day (reopening one is for shareholders: acc.approve)
//   acc.vendor.purchase / acc.vendor.pay / acc.publisher.pay   vendor and publisher kinds
//   books.view        see the book catalogue and stock
//   books.catalog     add and edit titles
//   books.receive     record deliveries
//   books.sell        type book sales
//   books.adjust      stock changes with a reason
//   books.requisition draft, send and close requisitions to publishers
//   books.order       take a customer's special order (staff too)
//   books.orders      see and follow up special orders (customer names and phones)
//   intake.upload     upload documents and confirm what they make
//   cafe.view         see café items, stock and orders
//   cafe.count        the daily café count and waste (staff too)
//   cafe.order        make café orders; cafe.approve approves them
//   cafe.receive      enter what an order brought (bills, expiry dates)
//   cafe.setup        café items and their ordering rules
//   setup.books       vendors and publishers and their terms; Setup: books
//   acc.view_all      see every money entry and the account balances
//   acc.approve       approve entries waiting for a shareholder
//   acc.setup         money accounts, categories, due contacts, shareholders
//   backup.manage     backups and storage (restore, reset and downloading
//                     one are for owners, with the password)
//   settings.manage   Setup: business (the shop, approvals, closing, café,
//                     reading documents, signing in, display)
//   setup.hr          Setup: HR policies (attendance, leave and rota,
//                     leaving, payroll), leave types and holidays, letters,
//                     reviews, onboarding; and the HR lists:
//                     departments, designations, employment types,
//                     document categories
//   setup.tasks       task categories
//   me.password       change one's own password (shareholders; others only
//                     when a shareholder allows it on their sign-in)
//   staff.view        see staff records (without the private parts below)
//   staff.edit        add and edit staff records, set their punch PIN
//   staff.identity    see and edit NID, date of birth and address
//   staff.emergency   see and edit emergency contacts
//   staff.family      see and edit family details
//   salary.view       see salaries; salary.edit changes them
//   attendance.view   everyone's attendance
//   attendance.manage check punches, decide corrections, add missing punches,
//                     and set up shop punch devices
//   schedule.view     everyone's rota
//   schedule.manage   set the rota and shifts; decide shift choices, swaps
//                     and day-off moves; public holidays
//   leave.approve     decide leave and record leave for someone
//   leave.adjust      change someone's leave balance, with a reason
//   payroll.view      everyone's payslips and pay accounts
//   payroll.manage    issue and cancel payslips, set starting pay balances
//   tasks.create      give someone a one-off task
//   tasks.manage      repeating tasks; move or cancel anyone's task
//   tasks.view_all    see everyone's tasks
//   tasks.verify      check tasks that need a check
//   customers.view    see customers and their cards, and the exported list
//                     (managers and shareholders)
//   customers.manage  add and edit customers, membership cards, free drinks
//   events.manage     add event bookings, confirm, mark done or cancel them
//   separation.manage record and accept someone leaving, hand over their
//                     tasks, complete it; issue experience and release letters
//   announcements.manage  write announcements and see who read them
//   responsibilities.manage  job descriptions and procedures, and who
//                     acknowledged them
//   performance.manage  performance reviews (a manager's are a shareholder's),
//                     improvement plans and recognitions
//   performance.sensitive  disciplinary records (warnings and actions)
//   recruitment.manage  applicants (names and phones) and onboarding
//   acc.staffpay      staff pay kinds on the money screen (salary, food
//                     allowance, bonus, advance, deduction)
// Everyone works with their own punches, corrections, rota requests, leave,
// payslips, tasks, reviews, and reading what is addressed to them without a
// permission.
export const PERMISSIONS = Object.freeze([
  'users.manage', 'audit.view', 'backup.manage', 'settings.manage', 'me.password', 'setup.hr', 'setup.tasks',
  'acc.entry', 'acc.expense', 'acc.income', 'acc.dues', 'acc.loans', 'acc.transfer', 'acc.shareholders',
  'acc.daily', 'closing.day', 'closing.month', 'acc.view_all', 'acc.approve', 'acc.setup',
  'acc.vendor.purchase', 'acc.vendor.pay', 'acc.publisher.pay',
  'books.view', 'books.catalog', 'books.receive', 'books.sell', 'books.adjust', 'setup.books',
  'books.requisition', 'books.order', 'books.orders', 'intake.upload',
  'cafe.view', 'cafe.count', 'cafe.order', 'cafe.approve', 'cafe.receive', 'cafe.setup',
  'staff.view', 'staff.edit', 'staff.identity', 'staff.emergency', 'staff.family', 'salary.view', 'salary.edit',
  'attendance.view', 'attendance.manage', 'schedule.view', 'schedule.manage', 'leave.approve', 'leave.adjust',
  'payroll.view', 'payroll.manage', 'acc.staffpay', 'reports.view',
  'tasks.create', 'tasks.manage', 'tasks.view_all', 'tasks.verify', 'separation.manage',
  'announcements.manage', 'responsibilities.manage', 'performance.manage', 'performance.sensitive', 'recruitment.manage',
  'customers.view', 'customers.manage', 'events.manage',
]);

// What each permission allows, its area and its kind (rulebook S2), for
// Users: [area, kind, message id].
export const PERMISSION_INFO = Object.freeze({
  'users.manage': ['admin', 'manage', 'perm.users_manage'],
  'audit.view': ['admin', 'view', 'perm.audit_view'],
  'backup.manage': ['admin', 'manage', 'perm.backup_manage'],
  'settings.manage': ['admin', 'manage', 'perm.settings_manage'],
  'me.password': ['admin', 'edit', 'perm.me_password'],
  'setup.hr': ['admin', 'manage', 'perm.setup_hr'],
  'setup.tasks': ['admin', 'manage', 'perm.setup_tasks'],
  'acc.entry': ['accounts', 'create', 'perm.acc_entry'],
  'acc.expense': ['accounts', 'create', 'perm.acc_expense'],
  'acc.income': ['accounts', 'create', 'perm.acc_income'],
  'acc.dues': ['accounts', 'create', 'perm.acc_dues'],
  'acc.loans': ['accounts', 'create', 'perm.acc_loans'],
  'acc.transfer': ['accounts', 'create', 'perm.acc_transfer'],
  'acc.shareholders': ['accounts', 'manage', 'perm.acc_shareholders'],
  'acc.daily': ['accounts', 'create', 'perm.acc_daily'],
  'closing.day': ['closing', 'manage', 'perm.closing_day'],
  'closing.month': ['closing', 'manage', 'perm.closing_month'],
  'acc.view_all': ['accounts', 'view', 'perm.acc_view_all'],
  'acc.approve': ['accounts', 'approve', 'perm.acc_approve'],
  'acc.setup': ['accounts', 'manage', 'perm.acc_setup'],
  'acc.vendor.purchase': ['accounts', 'create', 'perm.acc_vendor_purchase'],
  'acc.vendor.pay': ['accounts', 'manage', 'perm.acc_vendor_pay'],
  'acc.publisher.pay': ['accounts', 'manage', 'perm.acc_publisher_pay'],
  'books.view': ['books', 'view', 'perm.books_view'],
  'books.catalog': ['books', 'edit', 'perm.books_catalog'],
  'books.receive': ['books', 'create', 'perm.books_receive'],
  'books.sell': ['books', 'create', 'perm.books_sell'],
  'books.adjust': ['books', 'edit', 'perm.books_adjust'],
  'setup.books': ['admin', 'manage', 'perm.setup_books'],
  'books.requisition': ['books', 'create', 'perm.books_requisition'],
  'books.order': ['books', 'create', 'perm.books_order'],
  'books.orders': ['books', 'view', 'perm.books_orders'],
  'intake.upload': ['admin', 'create', 'perm.intake_upload'],
  'cafe.view': ['cafe', 'view', 'perm.cafe_view'],
  'cafe.count': ['cafe', 'create', 'perm.cafe_count'],
  'cafe.order': ['cafe', 'create', 'perm.cafe_order'],
  'cafe.approve': ['cafe', 'approve', 'perm.cafe_approve'],
  'cafe.receive': ['cafe', 'create', 'perm.cafe_receive'],
  'cafe.setup': ['cafe', 'manage', 'perm.cafe_setup'],
  'staff.view': ['hr', 'view', 'perm.staff_view'],
  'staff.edit': ['hr', 'manage', 'perm.staff_edit'],
  'staff.identity': ['hr', 'view', 'perm.staff_identity'],
  'staff.emergency': ['hr', 'view', 'perm.staff_emergency'],
  'staff.family': ['hr', 'view', 'perm.staff_family'],
  'salary.view': ['hr', 'view', 'perm.salary_view'],
  'salary.edit': ['hr', 'manage', 'perm.salary_edit'],
  'attendance.view': ['hr', 'view', 'perm.attendance_view'],
  'attendance.manage': ['hr', 'manage', 'perm.attendance_manage'],
  'schedule.view': ['hr', 'view', 'perm.schedule_view'],
  'schedule.manage': ['hr', 'manage', 'perm.schedule_manage'],
  'leave.approve': ['hr', 'approve', 'perm.leave_approve'],
  'leave.adjust': ['hr', 'edit', 'perm.leave_adjust'],
  'payroll.view': ['hr', 'view', 'perm.payroll_view'],
  'payroll.manage': ['hr', 'manage', 'perm.payroll_manage'],
  'acc.staffpay': ['accounts', 'manage', 'perm.acc_staffpay'],
  'tasks.create': ['tasks', 'create', 'perm.tasks_create'],
  'tasks.manage': ['tasks', 'manage', 'perm.tasks_manage'],
  'tasks.view_all': ['tasks', 'view', 'perm.tasks_view_all'],
  'tasks.verify': ['tasks', 'approve', 'perm.tasks_verify'],
  'separation.manage': ['hr', 'manage', 'perm.separation_manage'],
  'announcements.manage': ['hr', 'manage', 'perm.announcements_manage'],
  'responsibilities.manage': ['hr', 'manage', 'perm.responsibilities_manage'],
  'performance.manage': ['hr', 'manage', 'perm.performance_manage'],
  'reports.view': ['hr', 'view', 'perm.reports_view'],
  'performance.sensitive': ['hr', 'manage', 'perm.performance_sensitive'],
  'recruitment.manage': ['hr', 'manage', 'perm.recruitment_manage'],
  'customers.view': ['customers', 'view', 'perm.customers_view'],
  'customers.manage': ['customers', 'manage', 'perm.customers_manage'],
  'events.manage': ['customers', 'manage', 'perm.events_manage'],
});
export const PERMISSION_AREAS = Object.freeze({
  admin: 'perm.area.admin', accounts: 'perm.area.accounts', customers: 'perm.area.customers', books: 'perm.area.books', cafe: 'perm.area.cafe', closing: 'perm.area.closing', hr: 'perm.area.hr', tasks: 'perm.area.tasks',
});
export const PERMISSION_KINDS = Object.freeze({ view: 'perm.kind.view', create: 'perm.kind.create', edit: 'perm.kind.edit', approve: 'perm.kind.approve', manage: 'perm.kind.manage' });

// Staff never enter money, so the Staff role has no money permission.
const ROLES = Object.freeze([
  { id: 'ROL-OWNER', key: 'owner', name: 'role.owner', level: 3, permissions: PERMISSIONS },
  { id: 'ROL-MANAGER', key: 'manager', name: 'role.manager', level: 2, permissions: [
    'acc.entry', 'acc.expense', 'acc.transfer', 'acc.daily', 'closing.day', 'acc.vendor.purchase',
    'books.view', 'books.catalog', 'books.receive', 'books.sell', 'books.adjust',
    'books.requisition', 'books.order', 'books.orders', 'intake.upload',
    'cafe.view', 'cafe.count', 'cafe.order', 'cafe.approve', 'cafe.receive',
    'staff.view', 'staff.edit', 'staff.emergency', 'attendance.view', 'attendance.manage',
    'schedule.view', 'schedule.manage', 'leave.approve', 'reports.view',
    'tasks.create', 'tasks.manage', 'tasks.view_all', 'tasks.verify', 'separation.manage',
    'announcements.manage', 'responsibilities.manage', 'performance.manage', 'recruitment.manage',
    'customers.view', 'customers.manage', 'events.manage',
  ] },
  { id: 'ROL-STAFF', key: 'staff', name: 'role.staff', level: 1, permissions: ['books.order', 'books.view', 'cafe.count'] },
]);

// Custom roles (level 1 or 2, their own permissions) from the Roles table,
// set by the server at the start of each request. A custom role counts as
// staff or manager by its level (for tasks given to "any manager").
let custom = [];

export function useCustomRoles(rows) {
  custom = rows.map((r) => ({
    id: r.id, key: r.level === 2 ? 'manager' : 'staff', name: r.name, level: r.level, custom: true, status: r.status,
    permissions: (r.permissions || []).filter((p) => PERMISSIONS.includes(p)),
  }));
}

export const allRoles = () => [...ROLES, ...custom];

export function roleById(id) {
  return allRoles().find((r) => r.id === id) || null;
}

// The role's permissions, plus the person's grants, less their denies; an
// owner never loses any.
export function effectivePermissions(user) {
  const role = roleById(user.role_id);
  const set = new Set(role ? role.permissions : []);
  for (const p of user.perm_grants || []) if (PERMISSIONS.includes(p)) set.add(p);
  if (!role || role.level < 3) for (const p of user.perm_denies || []) set.delete(p);
  return [...set].sort();
}
