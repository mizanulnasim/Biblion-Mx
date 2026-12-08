// Every action's handler, by action name. The router refuses an action that
// is in the contract but has no handler here, and the hygiene check refuses
// a handler that is not in the contract.

import { areaVersions } from '../kernel/areas.js';
import { AUDIT_HANDLERS } from './audit.js';
import { BACKUP_HANDLERS } from './backup.js';
import { YEAR_ARCHIVE_HANDLERS } from './year-archive.js';
import { CLEANUP_HANDLERS } from './cleanup.js';
import { ATTENDANCE_HANDLERS } from './attendance.js';
import { AUTH_HANDLERS } from './auth.js';
import { BOOK_HANDLERS } from './books.js';
import { CUSTOMER_HANDLERS } from './customers.js';
import { BOOKING_HANDLERS } from './bookings.js';
import { STARS_HANDLERS } from './stars.js';
import { SHOP_EVENT_HANDLERS } from './shop-events.js';
import { PROMOTION_HANDLERS } from './promotions.js';
import { LIBRARY_HANDLERS } from './library.js';
import { PAPER_HANDLERS } from './papers.js';
import { STAFF_FILE_HANDLERS } from './staff-files.js';
import { WEB_LOOKUP_HANDLERS } from './web-lookup.js';
import { CAFE_HANDLERS } from './cafe.js';
import { CAFE_ORDER_HANDLERS } from './cafe-orders.js';
import { CLOSING_HANDLERS } from './closing.js';
import { INTAKE_HANDLERS } from './intake.js';
import { META_HANDLERS } from './meta.js';
import { MONEY_HANDLERS } from './money.js';
import { SETTINGS_HANDLERS } from './settings.js';
import { SETUP_MONEY_HANDLERS } from './setup-money.js';
import { LIST_HANDLERS } from './lists.js';
import { REQUISITION_HANDLERS } from './requisitions.js';
import { SHIFT_HANDLERS } from './shift.js';
import { SPECIAL_ORDER_HANDLERS } from './special-orders.js';
import { STOCKTAKE_HANDLERS } from './stocktake.js';
import { SUPPLIER_HANDLERS } from './suppliers.js';
import { SETUP_HANDLERS } from './setup.js';
import { STAFF_HANDLERS } from './staff.js';
import { ROTA_HANDLERS } from './rota.js';
import { LEAVE_HANDLERS } from './leave.js';
import { PAYROLL_HANDLERS } from './payroll.js';
import { PAY_HANDLERS } from './pay.js';
import { TASK_HANDLERS } from './tasks.js';
import { SEPARATION_HANDLERS } from './separation.js';
import { DOC_HANDLERS } from './docs.js';
import { PERFORMANCE_HANDLERS } from './performance.js';
import { HOME_HANDLERS } from './home.js';
import { RECRUITMENT_HANDLERS } from './recruitment.js';
import { HR_RECORD_HANDLERS } from './hr-records.js';
import { PEOPLE_HANDLERS } from './people.js';
import { USER_HANDLERS } from './users.js';
import { MONTH_HANDLERS } from './month.js';
import { START_HANDLERS } from './start.js';
import { REPORT_HANDLERS } from './reports.js';
import { NOTIFICATION_HANDLERS } from './notifications.js';
import { STEPS_HANDLERS } from './steps.js';
import { FILE_HANDLERS } from './file-access.js';
import { ATTACH_HANDLERS } from './attach.js';
import { REPORT_FILE_HANDLERS } from './report-files.js';
import { TEAM_HANDLERS } from './team.js';
import { DASHBOARD_HANDLERS } from './dashboard.js';
import { CLAIM_HANDLERS } from './claims.js';
import { ADVANCE_HANDLERS } from './advances.js';
import { CHECK_HANDLERS } from './checks.js';
import { SHARE_CHANGE_HANDLERS } from './share-changes.js';
import { SEARCH_HANDLERS } from './search.js';
import { STATEMENT_HANDLERS } from './statements.js';

export const HANDLERS = Object.freeze({
  ...BACKUP_HANDLERS,
  ...YEAR_ARCHIVE_HANDLERS,
  ...CLEANUP_HANDLERS,
  ...SETUP_HANDLERS,
  ...AUTH_HANDLERS,
  ...META_HANDLERS,
  ...USER_HANDLERS,
  ...MONTH_HANDLERS,
  ...START_HANDLERS,
  ...REPORT_HANDLERS,
  ...NOTIFICATION_HANDLERS,
  ...STEPS_HANDLERS,
  ...FILE_HANDLERS,
  ...ATTACH_HANDLERS,
  ...REPORT_FILE_HANDLERS,
  ...TEAM_HANDLERS,
  ...DASHBOARD_HANDLERS,
  ...CLAIM_HANDLERS,
  ...ADVANCE_HANDLERS,
  ...CHECK_HANDLERS,
  ...SHARE_CHANGE_HANDLERS,
  ...AUDIT_HANDLERS,
  ...SETTINGS_HANDLERS,
  ...SETUP_MONEY_HANDLERS,
  ...LIST_HANDLERS,
  ...MONEY_HANDLERS,
  ...SHIFT_HANDLERS,
  ...CLOSING_HANDLERS,
  ...SUPPLIER_HANDLERS,
  ...BOOK_HANDLERS,
  ...CUSTOMER_HANDLERS,
  ...BOOKING_HANDLERS,
  ...STARS_HANDLERS,
  ...SHOP_EVENT_HANDLERS,
  ...PROMOTION_HANDLERS,
  ...LIBRARY_HANDLERS,
  ...PAPER_HANDLERS,
  ...STAFF_FILE_HANDLERS,
  ...WEB_LOOKUP_HANDLERS,
  ...REQUISITION_HANDLERS,
  ...SPECIAL_ORDER_HANDLERS,
  ...STOCKTAKE_HANDLERS,
  ...INTAKE_HANDLERS,
  ...CAFE_HANDLERS,
  ...CAFE_ORDER_HANDLERS,
  ...STAFF_HANDLERS,
  ...ATTENDANCE_HANDLERS,
  ...ROTA_HANDLERS,
  ...LEAVE_HANDLERS,
  ...PAYROLL_HANDLERS,
  ...PAY_HANDLERS,
  ...TASK_HANDLERS,
  ...SEPARATION_HANDLERS,
  ...DOC_HANDLERS,
  ...PERFORMANCE_HANDLERS,
  ...HOME_HANDLERS,
  ...RECRUITMENT_HANDLERS,
  ...HR_RECORD_HANDLERS,
  ...PEOPLE_HANDLERS,
  ...SEARCH_HANDLERS,
  ...STATEMENT_HANDLERS,
  'sync.version': () => ({ areas: areaVersions() }),
});
