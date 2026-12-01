// What waits for the signed-in person, for Home: attendance checks, rota
// requests (to agree to or decide), leave to decide, tasks to check, their
// reviews, announcements and procedures to read, salaries overdue, and
// changes to people's own contact details; for shareholders, Getting
// started steps left, the opening stock to approve and profit shares
// overdue; publisher payments overdue; what to order today; and their
// unread notifications.

import { waitingChecks } from './attendance.js';
import { docsWaiting } from './docs.js';
import { leaveWaiting } from './leave.js';
import { reviewsWaiting } from './performance.js';
import { rotaWaiting } from './rota.js';
import { tasksToCheck } from './tasks.js';
import { salaryOverdue } from './payroll.js';
import { detailsWaiting } from './staff.js';
import { startLeft } from './start.js';
import { openingWaiting } from './stocktake.js';
import { profitOverdue } from './month.js';
import { overCreditLimit, publishersOverdue } from './suppliers.js';
import { unread } from './notifications.js';
import { toOrder } from './to-order.js';
import { upcomingBookings } from './bookings.js';
import { starsHome } from './stars.js';
import { probationsDue } from './staff.js';

function waiting(ctx) {
  const checks = ctx.can('attendance.manage') ? waitingChecks(ctx) : null;
  return {
    checks: checks ? checks.punches.length + checks.fixes.length : 0,
    rota: rotaWaiting(ctx).length,
    leave: leaveWaiting(ctx).length,
    tasks: tasksToCheck(ctx).length,
    reviews: reviewsWaiting(ctx),
    docs: docsWaiting(ctx),
    salary: salaryOverdue(ctx),
    details: detailsWaiting(ctx).length,
    start: startLeft(ctx),
    opening_stock: openingWaiting(ctx) ? 1 : 0,
    profit_overdue: profitOverdue(ctx),
    publishers: publishersOverdue(ctx),
    over_limit: overCreditLimit(ctx),
    notifications: unread(ctx),
    // Biblion Stars: this month's top three and the person's place.
    stars: starsHome(ctx),
    // Probations ending within a week (or past), for those who decide them.
    probations: probationsDue(ctx),
    // Event bookings in the next week (everyone).
    bookings: upcomingBookings(ctx),
    // How many café items and titles to order today.
    to_order: (({ cafe, books }) => ({ cafe: cafe.length, books: books.length }))(toOrder(ctx)),
  };
}

export const WAITING_HANDLERS = {
  'people.waiting': waiting,
};
