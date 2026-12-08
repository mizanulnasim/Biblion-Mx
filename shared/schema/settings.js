// Every setting, described once. From these come the Setup page
// (client/src/pages/setup.js), its save actions and their checks
// (shared/contract/actions.js, server/modules/settings.js), and the
// starting values the server falls back to (server/kernel/settings.js).
//
//   area     the Setup section it is shown in (SETTING_AREAS); a setting
//            without one is changed on its own page (letters, reviews,
//            onboarding, Getting started)
//   kind     text | long | bool | int | number | money | choice | set (any
//            of the choices) | time | date | email | color | rates (dated
//            amounts a day) |
//            secret (kept in Script Properties, never sent back)
//   start    the starting value
//   min, max, choices (value → message id), label, help: message ids
//   personal one person can have their own value (kept on their sign-in);
//            Setup lists those and can set or reset them
//   required the value can't be left empty

import { DAY_STEPS, MONTH_STEPS } from '../steps/checklists.js';

export const SETTING_AREAS = Object.freeze({
  shop: { title: 'set.area.shop', perm: 'settings.manage' },
  display: { title: 'me.display', perm: 'settings.manage' },
  security: { title: 'set.area.security', perm: 'settings.manage' },
  approvals: { title: 'nav.approvals', perm: 'settings.manage', intro: 'approvals.intro' },
  closing: { title: 'set.area.closing', perm: 'settings.manage', intro: 'set.area.closing_intro' },
  books: { title: 'set.area.books', perm: 'setup.books' },
  cafe: { title: 'set.area.cafe', perm: 'settings.manage' },
  customers: { title: 'set.area.customers', perm: 'settings.manage' },
  events: { title: 'set.area.events', perm: 'settings.manage', intro: 'set.area.events_intro' },
  tasks: { title: 'set.area.tasks', perm: 'setup.tasks' },
  attendance: { title: 'set.area.attendance', perm: 'setup.hr' },
  leave: { title: 'set.area.leave', perm: 'setup.hr' },
  payroll: { title: 'set.area.payroll', perm: 'setup.hr' },
  leaving: { title: 'set.area.leaving', perm: 'setup.hr' },
  stars: { title: 'set.area.stars', perm: 'setup.hr', intro: 'set.area.stars_intro' },
  reading: { title: 'set.area.reading', perm: 'settings.manage', intro: 'settings.intake_intro' },
  backup: { title: 'set.area.backup', perm: 'backup.manage' },
});

const APPROVE = Object.freeze({ final: 'approvals.final', shareholder: 'approvals.shareholder' });
// A money kind's switch: like "other money entries" (to start), or its own.
const rule = (label) => ({ area: 'approvals', kind: 'choice', choices: { same: 'approvals.same', ...APPROVE }, start: 'same', label });
const minutes = (start, max, label, help) => ({ area: 'attendance', kind: 'int', min: 0, max, start, label, help });
const BRAND_ACCENT = '#0f3d34';
const SHOP_COLOUR = '#5b8b77';

export const SETTINGS = Object.freeze({
  // ---- The shop ----
  'shop.name': { area: 'shop', kind: 'text', max: 80, required: true, start: 'Biblion', label: 'shop.name' },
  // The name, description and address as customers reading Bangla see them
  // (events page, tickets, emails); where empty, the English ones.
  'shop.name_bn': { area: 'shop', kind: 'text', max: 80, start: 'বিবলিওন', label: 'shop.name_bn', help: 'shop.bn_help' },
  'shop.tagline': { area: 'shop', kind: 'text', max: 120, start: 'Bookstore café and cultural space', label: 'shop.tagline', help: 'shop.tagline_help' },
  'shop.tagline_bn': { area: 'shop', kind: 'text', max: 120, start: 'বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র', label: 'shop.tagline_bn', help: 'shop.bn_help' },
  'shop.address': { area: 'shop', kind: 'long', max: 300, start: 'House# 1/2, Block# A (Ja), Avenue# 5, Section# 6, Mirpur, Dhaka 1216', label: 'shop.address' },
  'shop.address_bn': { area: 'shop', kind: 'long', max: 300, start: '', label: 'shop.address_bn', help: 'shop.bn_help' },
  'shop.phone': { area: 'shop', kind: 'text', max: 40, start: '+880 1339-697905', label: 'shop.phone' },
  'shop.email': { area: 'shop', kind: 'email', start: 'biblion.bacc@gmail.com', label: 'shop.email' },
  // The shop's colour on customer pages, tickets, emails, posters and
  // letterheads; an event can have its own.
  // About the shop and its opening hours, in each language, for the
  // customer pages; shown there only when written.
  'shop.about': { area: 'shop', kind: 'long', max: 600, start: '', label: 'shop.about', help: 'shop.about_help' },
  'shop.about_bn': { area: 'shop', kind: 'long', max: 600, start: '', label: 'shop.about_bn', help: 'shop.about_help' },
  'shop.hours': { area: 'shop', kind: 'long', max: 300, start: '', label: 'shop.hours', help: 'shop.hours_help' },
  'shop.hours_bn': { area: 'shop', kind: 'long', max: 300, start: '', label: 'shop.hours_bn', help: 'shop.hours_help' },
  'shop.colour': { area: 'shop', kind: 'color', start: SHOP_COLOUR, label: 'shop.colour', help: 'shop.colour_help' },
  // The days the shop is open (0 Sunday … 6 Saturday): repeating tasks set
  // to "weekdays" fall on these.
  'org.open_days': {
    area: 'shop', kind: 'set', start: ['0', '1', '2', '3', '4', '5', '6'], label: 'set.org.open_days',
    choices: { 6: 'date.wd.sat', 0: 'date.wd.sun', 1: 'date.wd.mon', 2: 'date.wd.tue', 3: 'date.wd.wed', 4: 'date.wd.thu', 5: 'date.wd.fri' },
  },
  'staff.number_prefix': { area: 'shop', kind: 'text', max: 6, required: true, start: 'BIB', label: 'shop.number_prefix', help: 'shop.number_help' },
  'staff.number_digits': { area: 'shop', kind: 'int', min: 1, max: 8, required: true, start: 4, label: 'shop.number_digits' },
  // The staff ID card is valid this many years from when it is printed.
  'staff.card_years': { area: 'shop', kind: 'int', min: 1, max: 10, required: true, start: 2, label: 'set.staff.card_years' },
  'staff.self_edit': { area: 'shop', kind: 'bool', personal: true, start: true, label: 'shop.self_edit', help: 'shop.self_edit_help' },
  // Whether a new sign-in may change its own password (each person's own can be changed in Users).
  'users.own_password': { area: 'shop', kind: 'bool', start: false, label: 'set.users.own_password', help: 'set.users.own_password.help' },
  // Urgent system alerts (a job that failed, an override) by email at once.
  'notify.owner_email': { area: 'shop', kind: 'email', start: '', label: 'set.notify.owner_email', help: 'set.notify.owner_email.help' },

  // ---- Money approvals: a manager's entry above the limit waits for a
  // shareholder; each kind is final for a manager or a shareholder confirms,
  // and to start follows "other money entries", which a shareholder confirms.
  'approve.money_limit': { area: 'approvals', kind: 'money', required: true, start: 2000, label: 'approvals.limit', help: 'approvals.limit_help' },
  // The money accounts people without full money access may use, unless
  // set for the person in Users.
  'acc.limited_account_kinds': {
    area: 'approvals', kind: 'set', start: ['drawer', 'bkash'], label: 'set.acc.limited_account_kinds', help: 'set.acc.limited_account_kinds.help',
    choices: { drawer: 'setup.account.drawer', bkash: 'setup.account.bkash', bank: 'setup.account.bank' },
  },
  // An entry waiting longer than this many days is reminded to shareholders.
  'approve.waiting_days': { area: 'approvals', kind: 'int', min: 1, max: 30, required: true, start: 1, label: 'set.approve.waiting_days' },
  'approve.rule.expense': rule('approvals.expense'),
  'approve.rule.income': rule('approvals.income'),
  'approve.rule.transfer': rule('approvals.transfer'),
  'approve.rule.daily': rule('approvals.daily'),
  'approve.rule.vendor': rule('approvals.vendor'),
  'approve.rule.publisher': rule('approvals.publisher'),
  'approve.rule.other': { area: 'approvals', kind: 'choice', choices: APPROVE, start: 'shareholder', label: 'approvals.other' },

  // ---- Day and month closing: the steps that must be done; the others
  // are shown as warnings. Going ahead without a required step needs a
  // reason, kept on the closing.
  'closing.day_steps': { area: 'closing', kind: 'set', choices: DAY_STEPS, start: Object.keys(DAY_STEPS), label: 'set.closing.day_steps' },
  'closing.month_steps': { area: 'closing', kind: 'set', choices: MONTH_STEPS, start: Object.keys(MONTH_STEPS), label: 'set.closing.month_steps' },

  // ---- Payroll. The accounting month starts on the 11th (owner decision);
  // payroll, payslips and month reports follow it. A day's pay is the
  // salary ÷ the days in that accounting month or ÷ 30. The food allowance
  // is a rate a day from each date on, earned on every day employed, every
  // day but unpaid leave, or only the days the person punched in.
  'accounting.month_start_day': { area: 'payroll', kind: 'int', min: 1, max: 28, required: true, start: 11, label: 'pay.set.month_start', help: 'pay.set.month_start_help' },
  'payroll.overdue_days': { area: 'payroll', kind: 'int', min: 0, max: 60, required: true, start: 7, label: 'pay.set.overdue_days' },
  'payroll.unpaid_divisor': {
    area: 'payroll', kind: 'choice', start: 'period_days', label: 'pay.set.divisor', help: 'pay.set.divisor_help',
    choices: { period_days: 'pay.set.divisor_month', fixed_30: 'pay.set.divisor_30', none: 'pay.set.divisor_none' },
  },
  // Overtime is paid only when the shop allows it (and it is on for the person).
  'payroll.overtime_paid': { area: 'payroll', kind: 'bool', start: false, label: 'pay.set.overtime_paid', help: 'pay.set.overtime_paid_help' },
  'food.unpaid_rule': {
    area: 'payroll', kind: 'choice', start: 'every_day', label: 'pay.set.food_rule',
    choices: { every_day: 'pay.set.food_every', skip_unpaid: 'pay.set.food_skip_unpaid', skip_unpaid_absent: 'pay.set.food_skip_absent', worked_days: 'pay.set.food_worked' },
  },
  // The day a food allowance week starts on (6: Saturday).
  'food.week_start': {
    area: 'payroll', kind: 'choice', start: '6', label: 'pay.set.food_week_start',
    choices: { 6: 'date.wd.sat', 0: 'date.wd.sun', 1: 'date.wd.mon', 2: 'date.wd.tue', 3: 'date.wd.wed', 4: 'date.wd.thu', 5: 'date.wd.fri' },
  },
  'food.rates': { area: 'payroll', kind: 'rates', max: 20, start: [{ from: '2000-01-01', amount: 100 }], label: 'pay.set.rates', help: 'pay.set.rates_help' },
  // The day the app's records start (opening figures are as of then);
  // empty: the day the app was set up. Changed in Getting started.
  'accounting.start_date': { kind: 'date', start: '' },

  // ---- Attendance. The shop's position (empty: no location check), how
  // far from it a phone may punch, and the least precise position accepted.
  // A punch from further away is checked by a manager (with the person's
  // reason) or not allowed.
  'gps.lat': { area: 'attendance', kind: 'number', min: -90, max: 90, start: null, label: 'hr.shop_lat', help: 'hr.shop_place_help' },
  'gps.lng': { area: 'attendance', kind: 'number', min: -180, max: 180, start: null, label: 'hr.shop_lng' },
  'gps.radius_m': { area: 'attendance', kind: 'int', min: 10, max: 5000, required: true, start: 50, label: 'hr.radius', help: 'hr.radius_help' },
  'gps.max_accuracy_m': { area: 'attendance', kind: 'int', min: 10, max: 5000, required: true, start: 100, label: 'hr.max_accuracy', help: 'hr.max_accuracy_help' },
  'gps.exception': { area: 'attendance', kind: 'choice', start: 'check', label: 'hr.exception', choices: { check: 'hr.exception.check', block: 'hr.exception.block' } },
  // The shop's hours: a punch outside them waits for a manager's check.
  'attendance.shop_open': { area: 'attendance', kind: 'time', required: true, start: '11:00', label: 'hr.shop_open', help: 'hr.shop_hours_help' },
  'attendance.shop_close': { area: 'attendance', kind: 'time', required: true, start: '23:00', label: 'hr.shop_close' },
  // Minutes of grace before a punch counts as late or early, and after the
  // end of work before a missing "out" counts as incomplete.
  'attendance.late_grace_min': minutes(0, 240, 'hr.late_grace'),
  'attendance.early_grace_min': minutes(0, 240, 'hr.early_grace'),
  'attendance.incomplete_after_min': minutes(120, 1440, 'hr.incomplete_after', 'hr.incomplete_after_help'),
  // What a designation's flexibility (its ± hours) means (rulebook 16.4).
  'hours.flex_mode': {
    area: 'attendance', kind: 'choice', start: 'informational', label: 'hr.flex_mode', help: 'hr.flex_mode_help',
    choices: { informational: 'hr.flex.informational', within: 'hr.flex.within', beyond: 'hr.flex.beyond', window: 'hr.flex.window' },
  },
  // A shift outside opening hours (or on a closed day): approved by a manager
  // setting it, waits for a shareholder, or needs nothing.
  'hours.outside_hours_approval': {
    area: 'attendance', kind: 'choice', start: 'manager', label: 'hr.outside_hours', help: 'hr.outside_hours_help',
    choices: { manager: 'hr.outside.manager', owner: 'hr.outside.owner', none: 'hr.outside.none' },
  },
  // Required hours: the designation's, or the shift's length.
  'hours.required_basis': { area: 'attendance', kind: 'choice', start: 'designation', label: 'hr.required_basis', choices: { designation: 'hr.basis.designation', shift: 'hr.basis.shift' } },
  // Breaks: paid (nothing taken off) to start; otherwise what is taken off.
  'breaks.paid': { area: 'attendance', kind: 'bool', start: true, label: 'hr.breaks_paid' },
  'breaks.mode': {
    area: 'attendance', kind: 'choice', start: 'recorded', label: 'hr.breaks_mode', help: 'hr.breaks_mode_help',
    choices: { none: 'hr.breaks.none', recorded: 'hr.breaks.recorded', fixed: 'hr.breaks.fixed', scheduled: 'hr.breaks.scheduled' },
  },
  'breaks.fixed_minutes': minutes(0, 240, 'hr.breaks_fixed'),
  'breaks.min_work_for_fixed': minutes(360, 1440, 'hr.breaks_after'),
  // A day worked under this % of its required hours is a half day (0: none).
  'attendance.half_day_pct': { area: 'attendance', kind: 'int', min: 0, max: 99, required: true, start: 0, label: 'hr.half_day_pct', help: 'hr.half_day_pct_help' },
  // The same punch twice within this many seconds is one punch; a phone
  // clock this many minutes wrong is marked on the punch.
  'attendance.duplicate_window_sec': { area: 'attendance', kind: 'int', min: 0, max: 3600, required: true, start: 120, label: 'hr.duplicate_window', help: 'hr.duplicate_window_help' },
  'attendance.clock_skew_flag_min': { area: 'attendance', kind: 'int', min: 1, max: 1440, required: true, start: 5, label: 'hr.clock_skew', help: 'hr.clock_skew_help' },
  // Punches kept on a phone: refused when older than this many days, and
  // checked by a manager unless accepted automatically.
  'attendance.offline_max_age_days': { area: 'attendance', kind: 'int', min: 1, max: 60, required: true, start: 7, label: 'hr.offline_max_age', help: 'hr.offline_max_age_help' },
  'attendance.offline_auto_validate': { area: 'attendance', kind: 'bool', start: false, label: 'hr.offline_auto', help: 'hr.offline_auto_help' },
  // The shop's punch device (a shared tablet with PINs): off until a
  // shareholder turns it on (owner decision).
  'attendance.device_enabled': { area: 'attendance', kind: 'bool', start: false, label: 'hr.device_enabled', help: 'hr.device_enabled_help' },
  // The shareholders' daily warnings email goes this many minutes after the
  // shop closes.
  'notify.after_close_min': minutes(60, 360, 'hr.email_after', 'hr.email_after_help'),

  // ---- Leave is earned after probation: `rate` days a month, by calendar
  // month with the first part month counted by its days (owner decision),
  // or by full month of service; counted in working days or calendar days.
  'leave.probation_months': { area: 'leave', kind: 'int', min: 0, max: 24, required: true, start: 3, label: 'leave.set.probation', help: 'leave.set.probation_help' },
  'leave.rate': { area: 'leave', kind: 'number', min: 0, max: 10, required: true, start: 1.5, label: 'leave.set.rate', help: 'leave.set.rate_help' },
  'leave.timing': {
    area: 'leave', kind: 'choice', start: 'calendar_month', label: 'leave.set.timing',
    choices: { service_month: 'leave.set.timing_service', calendar_month: 'leave.set.timing_calendar' },
  },
  'leave.partial': {
    area: 'leave', kind: 'choice', start: 'prorate_days', label: 'leave.set.partial', help: 'leave.set.partial_help',
    choices: { prorate_days: 'leave.set.partial_prorate', full: 'leave.set.partial_full', none: 'leave.set.partial_none' },
  },
  'leave.day_counting': {
    area: 'leave', kind: 'choice', start: 'working', label: 'leave.set.counting',
    choices: { working: 'leave.set.counting_working', calendar: 'leave.set.counting_calendar' },
  },
  'leave.allow_negative': { area: 'leave', kind: 'bool', start: false, label: 'leave.set.negative', help: 'leave.set.negative_help' },
  // Public holidays: the shop closed (nobody is expected) or open, with the
  // people on the rota working.
  'holidays.treatment': {
    area: 'leave', kind: 'choice', start: 'open_scheduled', label: 'leave.set.holidays',
    choices: { open_scheduled: 'leave.set.holidays_open', closed: 'leave.set.holidays_closed' },
  },
  // Rota requests: choosing a shift up to this many days ahead (if people
  // may choose at all), with at least this many hours' rest between days;
  // a day-off move asked at least this many days before.
  'rota.self_select': { area: 'leave', kind: 'bool', start: true, label: 'leave.set.self_select', help: 'leave.set.self_select_help' },
  'selection.advance_days': { area: 'leave', kind: 'int', min: 1, max: 60, required: true, start: 7, label: 'leave.set.advance' },
  // Missing choices of tomorrow's shift are told to managers after this time.
  'selection.reminder_time': { area: 'leave', kind: 'time', required: true, start: '23:30', label: 'leave.set.reminder_time' },
  'selection.min_rest_hours': { area: 'leave', kind: 'int', min: 0, max: 24, required: true, start: 8, label: 'leave.set.rest' },
  'exchange.min_notice_days': { area: 'leave', kind: 'int', min: 0, max: 30, required: true, start: 1, label: 'leave.set.notice', help: 'leave.set.notice_help' },
  // Staff may mark the days they can't work.
  'rota.self_unavailable': { area: 'leave', kind: 'bool', personal: true, start: true, label: 'set.rota.self_unavailable' },

  // ---- Leaving: the notice expected (days), whether notice short of it is
  // taken from the final pay, and whether unused leave is paid out (a
  // shareholder decides each time, or always, or never).
  'separation.notice_days': { area: 'leaving', kind: 'int', min: 0, max: 180, required: true, start: 30, label: 'set.separation.notice_days' },
  'separation.notice_deduct': { area: 'leaving', kind: 'bool', start: true, label: 'set.separation.notice_deduct', help: 'set.separation.notice_deduct.help' },
  'separation.leave_encash': {
    area: 'leaving', kind: 'choice', start: 'ask', label: 'set.separation.leave_encash',
    choices: { ask: 'set.separation.leave_encash.ask', never: 'set.separation.leave_encash.never', always: 'set.separation.leave_encash.always' },
  },

  // ---- Customer cards: a membership card with a purchase of this much,
  // its discounts (given in Loyverse), how long it lasts; a free drink after
  // this many on a loyalty card.
  'members.min_purchase': { area: 'customers', kind: 'money', required: true, start: 2000, label: 'set.members.min_purchase' },
  'members.discount_books': { area: 'customers', kind: 'int', min: 0, max: 100, required: true, start: 5, label: 'set.members.discount_books' },
  'members.discount_food': { area: 'customers', kind: 'int', min: 0, max: 100, required: true, start: 7, label: 'set.members.discount_food' },
  'members.discount_drinks': { area: 'customers', kind: 'int', min: 0, max: 100, required: true, start: 10, label: 'set.members.discount_drinks' },
  // Gemini may read the handwriting on customers' cards and the members ledger.
  'members.ai': { area: 'customers', kind: 'bool', start: true, label: 'set.members.ai', help: 'set.members.ai_help' },
  'members.valid_years': { area: 'customers', kind: 'int', min: 1, max: 10, required: true, start: 2, label: 'set.members.valid_years', help: 'set.members.valid_years_help' },
  'loyalty.drinks_per_free': { area: 'customers', kind: 'int', min: 2, max: 50, required: true, start: 10, label: 'set.loyalty.drinks_per_free' },

  // ---- Biblion Stars: points for each task done (and more on time), each
  // working day (on time or late), each absent day taken away, and a
  // shared review's average score.
  'stars.task': { area: 'stars', kind: 'int', min: 0, max: 100, required: true, start: 10, label: 'set.stars.task' },
  'stars.on_time': { area: 'stars', kind: 'int', min: 0, max: 100, required: true, start: 5, label: 'set.stars.on_time' },
  'stars.day_on_time': { area: 'stars', kind: 'int', min: 0, max: 50, required: true, start: 3, label: 'set.stars.day_on_time' },
  'stars.day_late': { area: 'stars', kind: 'int', min: 0, max: 50, required: true, start: 1, label: 'set.stars.day_late' },
  'stars.absent': { area: 'stars', kind: 'int', min: 0, max: 50, required: true, start: 5, label: 'set.stars.absent' },
  'stars.review': { area: 'stars', kind: 'int', min: 0, max: 100, required: true, start: 10, label: 'set.stars.review', help: 'set.stars.review_help' },

  // ---- The shop's events: the public events pages on or off; how customers
  // pay (only what is filled in is offered); places one person may take.
  'events.public': { area: 'events', kind: 'bool', start: false, label: 'set.events.public', help: 'set.events.public_help' },
  'events.intro': { area: 'events', kind: 'text', max: 200, start: '', label: 'set.events.intro', help: 'set.events.intro_help' },
  'events.intro_bn': { area: 'events', kind: 'text', max: 200, start: '', label: 'set.events.intro_bn', help: 'set.events.intro_help' },
  'events.max_seats': { area: 'events', kind: 'int', min: 1, max: 50, required: true, start: 5, label: 'set.events.max_seats' },
  'events.hold_hours': { area: 'events', kind: 'int', min: 1, max: 72, required: true, start: 24, label: 'set.events.hold_hours', help: 'set.events.hold_hours_help' },
  // Customers pay with the Payment option in the bKash app, to this merchant number.
  'events.bkash_number': { area: 'events', kind: 'text', max: 20, start: '', label: 'set.events.bkash_number', help: 'set.events.bkash_number_help' },
  'events.bank_name': { area: 'events', kind: 'text', max: 80, start: '', label: 'set.events.bank_name' },
  'events.bank_account_name': { area: 'events', kind: 'text', max: 80, start: '', label: 'set.events.bank_account_name' },
  'events.bank_account_no': { area: 'events', kind: 'text', max: 40, start: '', label: 'set.events.bank_account_no' },
  'events.bank_branch': { area: 'events', kind: 'text', max: 80, start: '', label: 'set.events.bank_branch' },
  'events.bank_routing': { area: 'events', kind: 'text', max: 20, start: '', label: 'set.events.bank_routing' },
  // In Bangla, where a customer reads them on the Bangla page.
  'events.bank_name_bn': { area: 'events', kind: 'text', max: 80, start: '', label: 'set.events.bank_name_bn', help: 'shop.bn_help' },
  'events.bank_account_name_bn': { area: 'events', kind: 'text', max: 80, start: '', label: 'set.events.bank_account_name_bn', help: 'shop.bn_help' },
  'events.bank_branch_bn': { area: 'events', kind: 'text', max: 80, start: '', label: 'set.events.bank_branch_bn', help: 'shop.bn_help' },
  // The payment steps customers see, a line each ([number] the bKash
  // number, or in the bank's steps the account number; [amount] what to
  // pay); blank: the standard steps.
  'events.bkash_steps': { area: 'events', kind: 'long', max: 1000, start: '', label: 'set.events.bkash_steps', help: 'set.events.steps_help' },
  'events.bkash_steps_bn': { area: 'events', kind: 'long', max: 1000, start: '', label: 'set.events.bkash_steps_bn', help: 'set.events.steps_help' },
  'events.bank_steps': { area: 'events', kind: 'long', max: 1000, start: '', label: 'set.events.bank_steps', help: 'set.events.bank_steps_help' },
  'events.bank_steps_bn': { area: 'events', kind: 'long', max: 1000, start: '', label: 'set.events.bank_steps_bn', help: 'set.events.bank_steps_help' },

  // ---- Café: an order by a manager is final, or a shareholder confirms
  // it; expiry is warned this many days ahead; suggestions need this many
  // days of counts, from the last 28.
  'approve.cafe_order': { area: 'cafe', kind: 'choice', choices: APPROVE, start: 'final', label: 'settings.cafe_approve' },
  // The café forecast: safety stock for this service level (%), the delivery
  // charge kept within this share of an order (%), and how long supplies
  // are bought for when an item doesn't say.
  'cafe.service_level': { area: 'cafe', kind: 'choice', start: '90', label: 'settings.cafe_service_level', help: 'settings.cafe_service_level_help', choices: { 80: 'settings.pct80', 85: 'settings.pct85', 90: 'settings.pct90', 95: 'settings.pct95', 98: 'settings.pct98', 99: 'settings.pct99' } },
  'cafe.max_delivery_share': { area: 'cafe', kind: 'int', min: 1, max: 50, required: true, start: 10, label: 'settings.cafe_delivery_share', help: 'settings.cafe_delivery_share_help' },
  'cafe.supply_cover_days': { area: 'cafe', kind: 'int', min: 7, max: 120, required: true, start: 30, label: 'settings.cafe_supply_cover' },
  'cafe.expiry_warn_days': { area: 'cafe', kind: 'int', min: 0, max: 30, required: true, start: 2, label: 'settings.cafe_warn', help: 'settings.cafe_warn_help' },
  'cafe.min_history_days': { area: 'cafe', kind: 'int', min: 3, max: 28, required: true, start: 14, label: 'settings.cafe_history', help: 'settings.cafe_history_help' },

  // ---- Books: a manager's delivery, stock change or typed sale counts at
  // once, or waits for a shareholder; requisitions drafted automatically each week, each month,
  // or not at all; a first requisition looks back this many days of sales.
  'approve.book_delivery': { area: 'books', kind: 'choice', choices: APPROVE, start: 'final', label: 'set.approve.book_delivery' },
  'approve.book_stock': { area: 'books', kind: 'choice', choices: APPROVE, start: 'final', label: 'set.approve.book_stock' },
  'approve.book_sale': { area: 'books', kind: 'choice', choices: APPROVE, start: 'final', label: 'set.approve.book_sale' },
  // Titles' empty authors and ISBNs filled from the web each hour.
  'books.web_lookup': { area: 'books', kind: 'bool', start: true, label: 'set.books.web_lookup', help: 'set.books.web_lookup.help' },
  'books.req_auto': {
    area: 'books', kind: 'choice', start: 'off', label: 'settings.req_auto', help: 'settings.req_auto_help',
    choices: { off: 'settings.req_off', weekly: 'settings.req_weekly', fortnightly: 'settings.req_fortnightly', monthly: 'settings.req_monthly' },
  },
  // Low stock at this many copies or fewer (a title may have its own); slow
  // sellers: unsold this many days; the shop's discount to customers when a
  // publisher has none of its own.
  'books.low_stock': { area: 'books', kind: 'int', min: 0, max: 100, required: true, start: 1, label: 'settings.low_stock' },
  'books.slow_days': { area: 'books', kind: 'int', min: 7, max: 730, required: true, start: 90, label: 'settings.slow_days' },
  'books.sell_discount': { area: 'books', kind: 'int', min: 0, max: 100, required: true, start: 0, label: 'settings.sell_discount', help: 'settings.sell_discount_help' },
  // A title's Loyverse price more than this % off what it should sell at is listed to change.
  'books.price_check_pct': { area: 'books', kind: 'int', min: 0, max: 50, required: true, start: 2, label: 'set.books.price_check_pct' },
  'books.req_days': { area: 'books', kind: 'int', min: 7, max: 365, required: true, start: 30, label: 'settings.req_days', help: 'settings.req_days_help' },

  // ---- Repeating tasks are made this many days ahead (besides today).
  'tasks.days_ahead': { area: 'tasks', kind: 'int', min: 0, max: 14, required: true, start: 1, label: 'set.tasks.days_ahead' },
  // Whether a new task waits to be checked once done (set on each task).
  'tasks.check_default': { area: 'tasks', kind: 'bool', start: true, label: 'set.tasks.check_default', help: 'set.tasks.check_default.help' },

  // ---- Reading documents: the optional Gemini key reads a receipt or bill
  // when the free reading left something unsure ('hard'), every one, or none.
  'intake.ai': {
    area: 'reading', kind: 'choice', start: 'hard', label: 'settings.ai', help: 'settings.ai_help',
    choices: { hard: 'settings.ai_hard', always: 'settings.ai_always', never: 'settings.ai_never' },
  },
  'intake.gemini_key': { area: 'reading', kind: 'secret', max: 200, prop: 'GEMINI_KEY', start: '', label: 'settings.ai_key', help: 'settings.ai_key_help' },
  // Loyverse files: which categories are books, and the order of day and
  // month in their dates (worked out from the file when 'auto').
  'pos.book_categories': { area: 'reading', kind: 'text', max: 200, required: true, start: 'Books, Book', label: 'set.pos.book_categories', help: 'set.pos.book_categories.help' },
  'pos.date_order': {
    area: 'reading', kind: 'choice', start: 'auto', label: 'set.pos.date_order',
    choices: { auto: 'set.pos.date_auto', dmy: 'set.pos.date_dmy', mdy: 'set.pos.date_mdy' },
  },
  // The document library: the hourly job reads the text of stored files
  // (never sensitive ones); files expiring within this many days are reminded.
  'files.read_text': { area: 'reading', kind: 'bool', start: true, label: 'set.files.read_text', help: 'set.files.read_text.help' },
  'docs.expiry_warn_days': { area: 'reading', kind: 'int', min: 1, max: 365, required: true, start: 30, label: 'set.docs.expiry_warn_days' },
  // Papers forwarded by email (owner's choice, 8 Dec 2026): off to start;
  // when on, the hourly job files the attachments of the threads carrying
  // this label in the shop's own Gmail.
  'intake.mail': { area: 'reading', kind: 'bool', start: false, label: 'set.intake.mail', help: 'set.intake.mail.help' },
  'intake.mail_label': { area: 'reading', kind: 'text', max: 60, required: true, start: 'Biblion papers', label: 'set.intake.mail_label', help: 'set.intake.mail_label.help' },
  // Sent with web look-ups, as the services ask, so they can reach the shop.
  'intake.contact_email': { area: 'reading', kind: 'email', start: '', label: 'set.intake.contact_email', help: 'set.intake.contact_email.help' },
  // The Gemini model asked first (a lighter one is tried when it doesn't answer).
  'intake.gemini_model': { area: 'reading', kind: 'text', max: 60, required: true, start: 'gemini-flash-latest', label: 'settings.ai_model', help: 'settings.ai_model_help' },

  // ---- Signing in: how long a sign-in lasts, and how many wrong passwords
  // (or punch PINs) in a row lock it, for how long.
  'auth.session_days': { area: 'security', kind: 'int', min: 1, max: 365, required: true, start: 30, label: 'set.auth.session_days' },
  'auth.max_failed': { area: 'security', kind: 'int', min: 3, max: 20, required: true, start: 5, label: 'set.auth.max_failed' },
  'auth.lock_minutes': { area: 'security', kind: 'int', min: 1, max: 1440, required: true, start: 15, label: 'set.auth.lock_minutes' },

  // ---- Backups (rulebook 23.1): the changed tables every few hours (kept
  // two days), daily after an hour, weekly on a day after 03:00, monthly on
  // the 11th after 04:00; how many of each are kept.
  'backup.incremental_hours': { area: 'backup', kind: 'int', min: 1, max: 24, required: true, start: 6, label: 'set.backup.incremental_hours', help: 'set.backup.incremental_hours.help' },
  'backup.daily_hour': { area: 'backup', kind: 'int', min: 0, max: 23, required: true, start: 2, label: 'set.backup.daily_hour' },
  'backup.weekly_day': {
    area: 'backup', kind: 'choice', start: '5', label: 'set.backup.weekly_day',
    choices: { 6: 'date.wd.sat', 0: 'date.wd.sun', 1: 'date.wd.mon', 2: 'date.wd.tue', 3: 'date.wd.wed', 4: 'date.wd.thu', 5: 'date.wd.fri' },
  },
  'backup.keep_daily': { area: 'backup', kind: 'int', min: 1, max: 60, required: true, start: 14, label: 'set.backup.keep_daily' },
  'backup.keep_weekly': { area: 'backup', kind: 'int', min: 1, max: 52, required: true, start: 8, label: 'set.backup.keep_weekly' },
  'backup.keep_monthly': { area: 'backup', kind: 'int', min: 1, max: 60, required: true, start: 12, label: 'set.backup.keep_monthly' },
  // Activity older than this is moved to a checked file on Drive each month.
  'audit.archive_years': { area: 'backup', kind: 'int', min: 1, max: 20, required: true, start: 2, label: 'set.audit.archive_years' },
  // What the nightly clean-up clears (server/modules/cleanup.js): each rule
  // has its own switch (owner's choice, 3 Dec 2026).
  'cleanup.codes': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.codes', help: 'set.cleanup.codes.help' },
  'cleanup.signins': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.signins', help: 'set.cleanup.signins.help' },
  'cleanup.upload_text': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.upload_text', help: 'set.cleanup.upload_text.help' },
  'cleanup.notifications': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.notifications', help: 'set.cleanup.notifications.help' },
  'cleanup.stock_counts': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.stock_counts', help: 'set.cleanup.stock_counts.help' },
  'cleanup.night_checks': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.night_checks' },
  'cleanup.day_ticks': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.day_ticks', help: 'set.cleanup.day_ticks.help' },
  'cleanup.exports': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.exports', help: 'set.cleanup.exports.help' },
  'cleanup.announcement_reads': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.announcement_reads', help: 'set.cleanup.announcement_reads.help' },
  'cleanup.applicants': { area: 'backup', kind: 'bool', start: true, label: 'set.cleanup.applicants', help: 'set.cleanup.applicants.help' },

  // ---- Display: everyone's starting choice; each person changes their own
  // in My settings.
  lang: { area: 'display', kind: 'choice', personal: true, start: 'en', label: 'me.language', choices: { en: 'set.lang.en', bn: 'set.lang.bn' } },
  theme: { area: 'display', kind: 'choice', personal: true, start: 'system', label: 'me.theme', choices: { system: 'me.theme_system', light: 'me.theme_light', dark: 'me.theme_dark' } },
  accent: { area: 'display', kind: 'color', personal: true, start: BRAND_ACCENT, label: 'me.accent', help: 'me.accent_help' },
  // Email: on or off, and where to. It carries new notifications every
  // hour, and for shareholders the daily warnings and the month's reports.
  'notify.email_enabled': { kind: 'bool', personal: true, start: false },
  'notify.email': { kind: 'email', personal: true, start: '' },
  // Parts of the app whose notifications are not made (what waits for the
  // person and urgent alerts always arrive).
  'notify.muted': { kind: 'set', personal: true, start: [], choices: { accounts: 'ntf.area.accounts', books: 'ntf.area.books', cafe: 'ntf.area.cafe', hr: 'ntf.area.hr', tasks: 'ntf.area.tasks', events: 'ntf.area.events' } },
  // Hours before a task is due to be reminded (0: never).
  'tasks.remind_hours': { kind: 'int', personal: true, min: 0, max: 168, start: 24 },
  // Home: the blocks a person hides (the tasks are always there), and the punch buttons.
  'home.hidden': { kind: 'set', personal: true, start: [], choices: { notifications: 'home.part.notifications', waiting: 'home.part.waiting', start: 'home.part.start' } },
  'attendance.home_controls': { kind: 'bool', personal: true, start: true },

  // ---- Changed on their own pages ----
  // Performance reviews: what each person is scored on (1–5), and whether
  // they give their own view first.
  'performance.criteria': {
    kind: 'list',
    start: ['Punctuality', 'Task completion', 'Work quality', 'Responsibility', 'Customer interaction', 'Teamwork', 'Communication', 'Policy compliance'],
  },
  'performance.self_assessment': { kind: 'bool', start: true },
  // A new person's onboarding checklist.
  'onboarding.steps': {
    kind: 'list',
    start: [
      'Copy of NID received',
      'Appointment letter signed',
      'Sign-in made and linked to the staff record',
      'Punch PIN set',
      'Job description and procedures read',
      'Shown around the shop and the café',
      'First week working beside a colleague',
    ],
  },
  // Letters (shared/hr/letters.js): the four templates and the conduct
  // sentence, edited in Settings → Letters.
  'letters.offer': { kind: 'long', start: 'Offer of employment\n\nDate: {{today}}\n\nDear {{name}},\n\nWe are pleased to offer you the position of {{position}} at Biblion, starting on {{joined_on}}, at a monthly salary of {{salary}}. Your working hours will be {{hours}}.\n\nThe first three months are a probation period.\n\nPlease sign and return a copy of this letter to accept the offer.\n\nFor Biblion' },
  'letters.appointment': { kind: 'long', start: 'Appointment letter\n\nDate: {{today}}\n\nTo {{name}}\n{{address}}\n\nYou are appointed as {{position}} at Biblion from {{joined_on}}. Your monthly salary is {{salary}}, and your working hours are {{hours}}, with the weekly day off set in the rota.\n\nLeave is earned and taken as set out in the shop\'s rules. Either side may end this appointment with written notice.\n\nFor Biblion' },
  'letters.experience': { kind: 'long', start: 'Experience certificate\n\nDate: {{today}}\n\nThis is to certify that {{name}} worked at Biblion as {{position}} from {{joined_on}} to {{left_on}}.\n\n{{conduct}}\n\nWe wish them every success.\n\nFor Biblion' },
  'letters.experience_conduct': { kind: 'long', start: 'During this time, their conduct was satisfactory.' },
  'letters.release': { kind: 'long', start: 'Release letter\n\nDate: {{today}}\n\nTo {{name}}\n\nThis is to confirm that you are released from your work as {{position}} at Biblion with effect from {{left_on}}. Your dues have been settled.\n\nThank you for your work with us.\n\nFor Biblion' },
  'letters.clearance': { kind: 'long', start: 'Clearance certificate\n\nDate: {{today}}\n\nThis is to certify that {{name}}, {{position}} at Biblion until {{left_on}}, has returned the shop\'s equipment, documents, keys and access, and that their accounts with the shop are settled.\n\nFor Biblion' },
});

// The starting value of every setting.
export const BUSINESS_DEFAULTS = Object.freeze(Object.fromEntries(Object.entries(SETTINGS).map(([key, s]) => [key, s.start])));

export const PERSONAL_KEYS = Object.freeze(Object.keys(SETTINGS).filter((key) => SETTINGS[key].personal));

// The settings shown in one Setup section, in order.
export function areaKeys(area) {
  return Object.keys(SETTINGS).filter((key) => SETTINGS[key].area === area);
}

const VALIDATOR = {
  text: (s) => ({ type: 'text', max: s.max }),
  long: (s) => ({ type: 'text', max: s.max }),
  secret: (s) => ({ type: 'text', max: s.max }),
  bool: () => ({ type: 'bool' }),
  int: (s) => ({ type: 'int', min: s.min, max: s.max }),
  number: (s) => ({ type: 'number', min: s.min, max: s.max }),
  money: () => ({ type: 'money', zero: true }),
  choice: (s) => ({ type: 'enum', values: Object.keys(s.choices) }),
  set: (s) => ({ type: 'set', values: Object.keys(s.choices) }),
  time: () => ({ type: 'time' }),
  date: () => ({ type: 'date' }),
  email: () => ({ type: 'email' }),
  color: () => ({ type: 'color' }),
  rates: (s) => ({ type: 'list', max: s.max, of: { from: { type: 'date', required: true }, amount: { type: 'money', zero: true, required: true } } }),
};

// The payload rules for one setting (shared/lib/validate.js). A choice
// always has a value.
export function settingRule(key) {
  const s = SETTINGS[key];
  return { ...VALIDATOR[s.kind](s), required: Boolean(s.required || s.kind === 'choice') };
}

// The save action's payload rules for a Setup section.
export function areaSchema(area) {
  const schema = {};
  for (const key of areaKeys(area)) schema[key] = settingRule(key);
  if (areaKeys(area).some((key) => SETTINGS[key].kind === 'secret')) schema.forget = { type: 'bool' };
  // The answer to "the month's start day changes from this month: go on?".
  if (area === 'payroll') schema.month_start_ok = { type: 'bool' };
  return schema;
}
