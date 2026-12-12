// The printable reports: who may see each, and what it is asked for (a
// date, an accounting month, a range of dates, or a publisher or vendor and
// a range). Each is built on the
// server as one model (server/modules/reports.js) that the screen, print
// and Excel all show. They are listed in this order, under their group
// (REPORT_GROUPS), where one is chosen.
export const REPORT_GROUPS = Object.freeze(['money', 'buying', 'books', 'events', 'staff']);
export const REPORTS = Object.freeze({
  daily: { group: 'money', perm: 'acc.view_all', input: 'date' },
  monthly: { group: 'money', perm: 'closing.month', input: 'month' },
  shareholders: { group: 'money', perm: 'acc.shareholders', input: 'month' },
  all_money: { group: 'money', perm: 'acc.view_all', input: 'range' },
  loans: { group: 'money', perm: 'acc.view_all', input: 'month' },
  dues: { group: 'money', perm: 'acc.view_all', input: 'date' },
  payables: { group: 'money', perm: 'acc.view_all', input: 'range' },
  utilities: { group: 'money', perm: 'acc.view_all', input: 'range' },
  publisher_statement: { group: 'buying', perm: 'acc.view_all', input: 'publisher' },
  tracker: { group: 'buying', perm: 'acc.view_all', input: 'date' },
  vendor_statement: { group: 'buying', perm: 'acc.view_all', input: 'vendor' },
  vendor_tracker: { group: 'buying', perm: 'acc.view_all', input: 'date' },
  vendor_purchases: { group: 'buying', perm: 'acc.view_all', input: 'range' },
  vendors: { group: 'buying', perm: 'acc.view_all', input: 'range' },
  books_monthly: { group: 'books', perm: 'acc.view_all', input: 'month' },
  book_stock: { group: 'books', perm: 'acc.view_all', input: 'date' },
  book_selling: { group: 'books', perm: 'books.view', input: 'range' },
  book_low: { group: 'books', perm: 'books.view', input: 'date' },
  book_movements: { group: 'books', perm: 'acc.view_all', input: 'range' },
  book_discrepancies: { group: 'books', perm: 'acc.view_all', input: 'range' },
  requisitions: { group: 'books', perm: 'books.requisition', input: 'range' },
  events_result: { group: 'events', perm: 'acc.view_all', input: 'range' },
  salary: { group: 'staff', perm: 'payroll.view', input: 'month' },
  payroll: { group: 'staff', perm: 'payroll.view', input: 'month' },
  // HR (M106): narrowed by department, designation, current or former staff.
  hr_attendance: { group: 'staff', perm: 'reports.view', input: 'hr_date' },
  hr_hours: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
  hr_leave: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
  hr_weekly: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
  hr_schedule: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
  hr_tasks: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
  hr_performance: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
  hr_staff: { group: 'staff', perm: 'reports.view', input: 'hr_date' },
  hr_employment: { group: 'staff', perm: 'reports.view', input: 'hr_range' },
});
