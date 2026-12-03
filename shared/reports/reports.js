// The printable reports: who may see each, and what it is asked for (a
// date, an accounting month, a range of dates, or a publisher or vendor and
// a range). Each is built on the
// server as one model (server/modules/reports.js) that the screen, print
// and Excel all show.
export const REPORTS = Object.freeze({
  daily: { perm: 'acc.view_all', input: 'date' },
  monthly: { perm: 'closing.month', input: 'month' },
  shareholders: { perm: 'acc.shareholders', input: 'month' },
  salary: { perm: 'payroll.view', input: 'month' },
  payroll: { perm: 'payroll.view', input: 'month' },
  loans: { perm: 'acc.view_all', input: 'month' },
  dues: { perm: 'acc.view_all', input: 'date' },
  all_money: { perm: 'acc.view_all', input: 'range' },
  books_monthly: { perm: 'acc.view_all', input: 'month' },
  publisher_statement: { perm: 'acc.view_all', input: 'publisher' },
  tracker: { perm: 'acc.view_all', input: 'date' },
  vendors: { perm: 'acc.view_all', input: 'range' },
  vendor_tracker: { perm: 'acc.view_all', input: 'date' },
  vendor_purchases: { perm: 'acc.view_all', input: 'range' },
  vendor_statement: { perm: 'acc.view_all', input: 'vendor' },
  payables: { perm: 'acc.view_all', input: 'range' },
  utilities: { perm: 'acc.view_all', input: 'range' },
  events_result: { perm: 'acc.view_all', input: 'range' },
  book_stock: { perm: 'acc.view_all', input: 'date' },
  book_selling: { perm: 'books.view', input: 'range' },
  book_discrepancies: { perm: 'acc.view_all', input: 'range' },
  book_movements: { perm: 'acc.view_all', input: 'range' },
  book_low: { perm: 'books.view', input: 'date' },
  requisitions: { perm: 'books.requisition', input: 'range' },
  // HR (M106): narrowed by department, designation, current or former staff.
  hr_attendance: { perm: 'reports.view', input: 'hr_date' },
  hr_hours: { perm: 'reports.view', input: 'hr_range' },
  hr_leave: { perm: 'reports.view', input: 'hr_range' },
  hr_weekly: { perm: 'reports.view', input: 'hr_range' },
  hr_schedule: { perm: 'reports.view', input: 'hr_range' },
  hr_tasks: { perm: 'reports.view', input: 'hr_range' },
  hr_performance: { perm: 'reports.view', input: 'hr_range' },
  hr_staff: { perm: 'reports.view', input: 'hr_date' },
  hr_employment: { perm: 'reports.view', input: 'hr_range' },
});
