// The one list of API actions. The server's router, the client's API layer
// and the hygiene check all read it.
//   write    changes data; needs an op_id and is applied once per op_id
//   replay   false for writes whose reply must never be stored (sessions)
//   reauth   the person's password is asked again first (rulebook 2.4)
//   public   needs no sign-in
//   perm     permission the router checks before the handler runs
//   offline  may be queued on the phone when there is no connection
//   cache    a read whose last reply is kept on the phone, per user
//   area     live-update area whose change number the write moves
//   schema   payload rules (shared/lib/validate.js)

import { PERMISSIONS } from '../schema/permissions.js';
import { KINDS, KIND_TYPES, SCREEN_KINDS } from '../money/kinds.js';
import { CUSTOMER_TYPES, FAMILIES, LIST_SORTS } from '../lists/order.js';
import { UTILITIES } from '../money/utility.js';
import { SCHEDULES } from '../money/terms.js';
import { INTAKE_GROUPS, INTAKE_KINDS, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '../intake/kinds.js';
import { LETTER_KINDS } from '../hr/letters.js';
import { PUNCH_TYPES } from '../hr/attendance.js';
import { PRIORITIES, REPEATS, TASK_ROLES } from '../tasks/tasks.js';
import { REPORTS } from '../reports/reports.js';
import { LISTS, listSchema } from '../lists/lists.js';
import { PERSONAL_KEYS, SETTINGS, SETTING_AREAS, areaSchema, settingRule } from '../schema/settings.js';

// The parts of the app a notification belongs to.
export const NOTIFY_AREAS = Object.freeze(['tasks', 'accounts', 'books', 'cafe', 'events', 'hr', 'core']);

// Bumped whenever a request or reply changes shape. A client built for another
// contract is told to update itself (v1 bug S10).
export const CONTRACT = 1;

export const PAGE_SIZES = Object.freeze([25, 50, 100]);

const PAGED = {
  q: { type: 'text', max: 100 },
  offset: { type: 'int', min: 0 },
  limit: { type: 'enum', values: PAGE_SIZES },
};

const NAME = { type: 'text', required: true, max: 80 };
const STATUS = { type: 'enum', required: true, values: ['active', 'inactive'] };
const SETUP_BASE = { id: { type: 'id' }, version: { type: 'int', min: 1 }, name: NAME, status: STATUS };
const USERNAME = { type: 'username', required: true, min: 3, max: 40 };
const PUNCH_TYPE = { type: 'enum', required: true, values: PUNCH_TYPES };
const PLACE = {
  lat: { type: 'number', min: -90, max: 90 },
  lng: { type: 'number', min: -180, max: 180 },
  accuracy: { type: 'number', min: 0, max: 100000 },
};
const SIGNATURE = { type: 'text', required: true, max: 64 };
const BLOOD_GROUP = { type: 'enum', values: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] };
// A staff member's background rows (education, work before, training, references).
const BACKGROUND = {
  type: 'list', max: 20,
  of: { what: { type: 'text', max: 120 }, where: { type: 'text', max: 120 }, from: { type: 'text', max: 20 }, to: { type: 'text', max: 20 }, note: { type: 'text', max: 200 } },
};
// The columns of a Loyverse file that can be pointed out by hand.
const LOYVERSE_FIELDS = ['date', 'item', 'qty', 'net', 'category', 'sku', 'discount', 'type', 'price'];
// Who a promotional email goes to.
const AUDIENCE = {
  audience: { type: 'enum', required: true, values: ['all', 'members', 'members_ending', 'members_expired', 'loyalty', 'event', 'event_type', 'orders', 'picked'] },
  event_id: { type: 'id' }, type_id: { type: 'id' }, picked: { type: 'list', max: 500, of: { id: { type: 'id', required: true } } },
};
const SCORE_LINES = { type: 'list', max: 12, of: { score: { type: 'int', min: 1, max: 5 }, note: { type: 'text', max: 500 } } };
const LEAVE_DAYS = { type: 'number', min: 0, max: 365 };
const LETTER_TEXT = { type: 'text', required: true, max: 4000 };
const TASK_FIELDS = {
  title: { type: 'text', required: true, max: 120 },
  details: { type: 'text', max: 1000 },
  // Exactly one: a person (staff, or an owner by user_id), a role, a
  // position or a team; each: a task for every person of the role,
  // position or team.
  staff_id: { type: 'id' },
  user_id: { type: 'id' },
  role: { type: 'enum', values: TASK_ROLES },
  position: { type: 'text', max: 60 },
  team_id: { type: 'id' },
  each: { type: 'bool' },
  priority: { type: 'enum', values: PRIORITIES },
  due_time: { type: 'time' },
  link: { type: 'text', max: 40 },
  // Items to fill in when doing the task.
  checklist: {
    type: 'list', max: 20,
    of: {
      label: { type: 'text', required: true, max: 120 }, type: { type: 'enum', required: true, values: ['check', 'number', 'text', 'photo'] },
      required: { type: 'bool' }, min: { type: 'number' }, max: { type: 'number' }, unit: { type: 'text', max: 12 },
    },
  },
  // Photos before and after, or a note, the person must give.
  evidence_before: { type: 'bool' },
  evidence_after: { type: 'bool' },
  evidence_note: { type: 'bool' },
  // Whether it waits to be checked once done (empty: tasks.check_default).
  needs_check: { type: 'bool' },
};
// What a report is asked for: which, and its dates, party and people.
const REPORT_ASKED = {
  report: { type: 'enum', required: true, values: Object.keys(REPORTS) },
  date: { type: 'date' }, month: { type: 'month' }, from: { type: 'date' }, to: { type: 'date' }, party_id: { type: 'id' },
  who: { type: 'enum', values: ['current', 'former', 'all'] }, department_id: { type: 'id' }, designation_id: { type: 'id' }, staff_id: { type: 'id' },
};
const FILE_UPLOAD = {
  name: { type: 'text', required: true, max: 120 }, mime: { type: 'enum', required: true, values: UPLOAD_TYPES },
  data: { type: 'text', required: true, max: Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 4 },
};
// An email's title band is a picture of at most 300,000 bytes, sent as base64.
const BAND_CHARS = Math.ceil(300000 * 4 / 3) + 4;
const DECISION = {
  id: { type: 'id', required: true },
  decision: { type: 'enum', required: true, values: ['accept', 'reject'] },
  note: { type: 'text', max: 200 },
};

// Each setup list's actions: list.<key> reads it, .save adds or edits a
// record, .remove deletes an unused one (shareholders only).
function listActions() {
  const out = {};
  for (const key of Object.keys(LISTS)) {
    const { perm, group, area } = LISTS[key];
    out[`list.${key}`] = { perm };
    out[`list.${key}.save`] = { write: true, perm, area: area || group, schema: listSchema(key) };
    out[`list.${key}.remove`] = { write: true, perm, area: area || group, schema: { id: { type: 'id', required: true }, version: { type: 'int', required: true, min: 1 } } };
  }
  return out;
}

// Setup: every section the person may change, one save per section
// (shared/schema/settings.js), and a person's own value of a setting.
function settingActions() {
  const out = { 'settings.view': {} };
  for (const area of Object.keys(SETTING_AREAS)) {
    out[`settings.${area}.save`] = { write: true, perm: SETTING_AREAS[area].perm, area: 'core', schema: areaSchema(area), replay: area !== 'reading' };
  }
  out['settings.person.save'] = {
    write: true, perm: 'settings.manage', area: 'core',
    schema: { key: { type: 'enum', required: true, values: PERSONAL_KEYS.filter((k) => SETTINGS[k].area) }, user_id: { type: 'id', required: true }, value: { type: 'text', max: 40 } },
  };
  return out;
}

export const ACTIONS = Object.freeze({
  ...listActions(),
  ...settingActions(),
  'ping': { public: true },
  'setup.status': { public: true },
  'setup.owner': {
    public: true, write: true, area: 'core',
    schema: {
      code: { type: 'text', required: true, max: 40 },
      display_name: NAME,
      username: USERNAME,
      password: { type: 'password', required: true },
    },
  },
  'auth.login': {
    public: true, write: true, replay: false,
    schema: {
      username: { type: 'username', required: true, max: 40 }, password: { type: 'text', required: true },
      // The app's random id for this device and what it is; an owner's new
      // device also sends the code emailed to them.
      device_id: { type: 'text', max: 64 }, device: { type: 'text', max: 60 }, code: { type: 'text', max: 6 },
    },
  },
  // Where a person is signed in (their own; an owner's for anyone), and
  // ending one (their own; owners anyone's).
  'sessions.list': { schema: { user_id: { type: 'id' } } },
  'sessions.end': { write: true, area: 'core', schema: { id: { type: 'id', required: true } } },
  'auth.logout': { write: true, replay: false },
  // Replacing a temporary password; the punch PIN can be set with it.
  'auth.first_password': { write: true, replay: false, schema: { next: { type: 'password', required: true }, pin: { type: 'pin' } } },
  'auth.password': {
    write: true, replay: false, perm: 'me.password',
    schema: { current: { type: 'text', required: true }, next: { type: 'password', required: true } },
  },
  'meta.get': {},
  'me.settings': {
    write: true, area: 'core',
    schema: {
      lang: { type: 'enum', values: ['en', 'bn'] },
      theme: { type: 'enum', values: ['light', 'dark', 'system'] },
      accent: { type: 'color' },
      'home.hidden': settingRule('home.hidden'),
      'attendance.home_controls': { type: 'bool' },
    },
  },
  'sync.version': {},
  // Search everything: the records found, by kind (the pages and settings
  // are found on the phone).
  'search.all': { schema: { q: { type: 'text', required: true, max: 100 } } },
  // Email on or off and the address, muted parts and task reminders.
  'me.notify': {
    write: true, area: 'core',
    schema: { email: { type: 'email' }, enabled: { type: 'bool' }, muted: settingRule('notify.muted'), remind_hours: settingRule('tasks.remind_hours') },
  },
  // Notifications: history (newest first, 30 at a time), the unread count,
  // marking read (one, or all with no id), and dismissing one.
  // area: the type shown (a notification's type is its part of the app).
  'notify.list': {
    schema: { offset: { type: 'int', min: 0 }, area: { type: 'enum', values: NOTIFY_AREAS }, unread: { type: 'bool' }, q: { type: 'text', max: 100 }, sort: { type: 'enum', values: LIST_SORTS.notifications } },
  },
  'notify.count': {},
  'notify.read': { write: true, area: 'core', schema: { id: { type: 'id' } } },
  'notify.dismiss': { write: true, area: 'core', schema: { id: { type: 'id', required: true } } },
  'users.list': { perm: 'users.manage', cache: true, schema: PAGED },
  'users.save': {
    write: true, perm: 'users.manage', area: 'core',
    schema: {
      id: { type: 'text', max: 40 },
      version: { type: 'int', min: 1 },
      display_name: NAME,
      username: USERNAME,
      // A built-in or custom role (custom roles are checked on the server).
      role_id: { type: 'id', required: true },
      status: { type: 'enum', required: true, values: ['active', 'inactive'] },
      password: { type: 'password' },
      own_password: { type: 'bool' },
      // Extra permissions given, and permissions taken away.
      grants: { type: 'list', max: 80, of: { perm: { type: 'enum', required: true, values: PERMISSIONS } } },
      denies: { type: 'list', max: 80, of: { perm: { type: 'enum', required: true, values: PERMISSIONS } } },
      // The money accounts the person may use (none chosen: by the setting).
      accounts: { type: 'list', max: 30, of: { id: { type: 'id', required: true } } },
      shareholder_id: { type: 'id' },
    },
  },
  'users.options': { perm: 'users.manage' },
  'roles.save': {
    write: true, perm: 'users.manage', area: 'core',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, name: NAME, level: { type: 'int', required: true, min: 1, max: 2 },
      permissions: { type: 'list', max: 80, of: { perm: { type: 'enum', required: true, values: PERMISSIONS } } },
      status: { type: 'enum', required: true, values: ['active', 'inactive'] },
    },
  },
  // The activity log, or one archive of it (older entries moved to Drive).
  'audit.list': { perm: 'audit.view', schema: { ...PAGED, archive: { type: 'id' } } },
  'audit.archives': { perm: 'audit.view' },
  // An entry saved on the phone and removed before it was sent: why, for
  // the activity log (rulebook 18.4); itself saved on the phone if offline.
  'saved.removed': {
    write: true, offline: true, schema: {
      reason: { type: 'text', required: true, max: 500 }, label: { type: 'text', max: 120 }, action: { type: 'text', max: 60 }, op_id: { type: 'text', max: 64 },
    },
  },

  // Backups, restore, reset and storage (rulebook 23). Restore, reset and
  // downloading a backup are for owners, with the password. The download
  // reply holds the whole file, so it is never stored.
  'backup.view': { perm: 'backup.manage' },
  'backup.now': { write: true, perm: 'backup.manage', area: 'core' },
  'backup.download': { write: true, reauth: true, replay: false, perm: 'backup.manage', schema: { id: { type: 'id', required: true } } },
  'backup.restore': {
    write: true, reauth: true, replay: false, perm: 'backup.manage', area: 'core',
    schema: { id: { type: 'id' }, file: { type: 'text', max: 40000000 }, reason: { type: 'text', required: true, max: 300 }, confirm: { type: 'text', required: true, max: 10 } },
  },
  'backup.reset': {
    write: true, reauth: true, replay: false, perm: 'backup.manage', area: 'core',
    schema: {
      parts: { type: 'list', max: 6, of: { part: { type: 'enum', required: true, values: ['money', 'books', 'cafe', 'customers', 'staff', 'other'] } } },
      // Their setup lists too, not only their records.
      lists: { type: 'bool' }, confirm: { type: 'text', required: true, max: 10 },
    },
  },
  'backup.storage': { write: true, perm: 'backup.manage' },
  // Closed years moved to their archive (rulebook 23.4); one as Excel.
  'archive.years': { perm: 'backup.manage' },
  'archive.download': { perm: 'backup.manage', schema: { year: { type: 'int', required: true, min: 2000, max: 2200 } } },
  'cleanup.last': { perm: 'backup.manage' },

  // Home, by role: every block the person may see, in one reply.
  'home.view': { cache: true },

  'setup.money': { perm: 'acc.setup' },
  // A shareholder deletes a setup item nothing refers to.
  'setup.item.remove': {
    write: true, perm: 'acc.setup', area: 'money',
    schema: { table: { type: 'enum', required: true, values: ['Money_Accounts', 'Expense_Categories', 'Due_Contacts', 'Shareholders', 'Suppliers'] }, id: { type: 'id', required: true }, version: { type: 'int', required: true, min: 1 } },
  },
  'setup.account.save': {
    write: true, perm: 'acc.setup', area: 'money',
    schema: { ...SETUP_BASE, kind: { type: 'enum', required: true, values: ['drawer', 'bkash', 'bank', 'owner'] }, opening: { type: 'int', min: 0 }, shareholder_id: { type: 'id' } },
  },
  'setup.category.save': {
    write: true, perm: 'acc.setup', area: 'money',
    schema: { ...SETUP_BASE, area: { type: 'enum', required: true, values: ['books', 'cafe', 'shared'] }, needs_shareholder: { type: 'bool' }, confirm_similar: { type: 'bool' } },
  },
  'setup.contact.save': {
    write: true, perm: 'acc.setup', area: 'money',
    schema: { ...SETUP_BASE, phone: { type: 'text', max: 20 }, opening_due: { type: 'int', min: 0 }, staff_id: { type: 'id' }, shareholder_id: { type: 'id' } },
  },
  'setup.shareholder.save': {
    write: true, perm: 'acc.setup', area: 'money',
    schema: {
      ...SETUP_BASE, phone: { type: 'text', max: 20 }, salary: { type: 'money', zero: true }, salary_from: { type: 'date' },
      opening_owed: { type: 'money', zero: true }, opening_owes: { type: 'money', zero: true },
    },
  },
  // ---- Month closing and shareholders ----
  'month.view': { perm: 'closing.month', schema: { month: { type: 'month' } } },
  'month.close': {
    write: true, perm: 'closing.month', area: 'money',
    schema: { month: { type: 'month', required: true }, note: { type: 'text', max: 300 }, skip_reason: { type: 'text', max: 300 } },
  },
  'month.reopen': { write: true, reauth: true, perm: 'closing.month', area: 'money', schema: { month: { type: 'month', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'shareholders.view': { perm: 'acc.shareholders' },
  // A change of shares: proposed and confirmed by different shareholders.
  'shares.changes': { perm: 'acc.shareholders' },
  'shares.change.propose': {
    write: true, perm: 'acc.shareholders', area: 'money',
    schema: {
      kind: { type: 'enum', required: true, values: ['join', 'leave', 'transfer'] },
      shareholder_id: { type: 'id' }, new_name: { type: 'text', max: 80 }, date: { type: 'date', required: true },
      // "new" stands for the one joining.
      shares: { type: 'list', required: true, max: 20, of: { shareholder_id: { type: 'text', required: true, max: 30 }, percent: { type: 'number', required: true, min: 0, max: 100 } } },
      buyout_how: { type: 'enum', values: ['now', 'parts', 'private'] }, buyout_amount: { type: 'money', zero: true }, buyer_note: { type: 'text', max: 300 }, note: { type: 'text', max: 300 },
    },
  },
  'shares.change.confirm': { write: true, reauth: true, perm: 'acc.shareholders', area: 'money', schema: { id: { type: 'id', required: true } } },
  'shares.change.cancel': { write: true, perm: 'acc.shareholders', area: 'money', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'shares.change.complete': { write: true, perm: 'acc.shareholders', area: 'money', schema: { id: { type: 'id', required: true } } },
  'shareholders.shares.save': {
    write: true, reauth: true, perm: 'closing.month', area: 'money',
    schema: {
      from: { type: 'date', required: true },
      shares: { type: 'list', required: true, max: 20, of: { shareholder_id: { type: 'id', required: true }, percent: { type: 'number', required: true, min: 0, max: 100 } } },
      note: { type: 'text', max: 300 },
    },
  },
  // Names the loan of a loan entry that has none.
  'shareholders.loan.link': { write: true, perm: 'acc.loans', area: 'money', schema: { id: { type: 'id', required: true }, loan_id: { type: 'id', required: true } } },
  'shareholders.loan.save': {
    write: true, perm: 'acc.loans', area: 'money',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, shareholder_id: { type: 'id', required: true },
      direction: { type: 'enum', required: true, values: ['taken', 'given'] }, rate: { type: 'number', min: 0, max: 100 },
      opened: { type: 'date', required: true }, note: { type: 'text', max: 300 }, status: { type: 'enum', required: true, values: ['open', 'closed'] },
      // Owed on it when records start.
      opening: { type: 'money', zero: true },
    },
  },

  'money.boot': { perm: 'acc.entry', cache: true },
  'money.list': {
    perm: 'acc.entry', cache: true,
    schema: {
      ...PAGED, kind: { type: 'enum', values: Object.keys(KINDS) }, state: { type: 'enum', values: ['waiting', 'final', 'cancelled'] },
      type: { type: 'enum', values: KIND_TYPES }, sort: { type: 'enum', values: LIST_SORTS.money },
    },
  },
  'money.get': { perm: 'acc.entry', schema: { id: { type: 'id', required: true } } },
  // Saved offline too. `reason` answers a duplicate warning; `replaces`
  // makes this a correction of an earlier entry; `pair_id` cancels the
  // other half when an expense and income are turned into one transfer.
  'money.save': {
    write: true, perm: 'acc.entry', offline: true, area: 'money',
    schema: {
      kind: { type: 'enum', required: true, values: SCREEN_KINDS },
      date: { type: 'date', required: true },
      amount: { type: 'money', required: true },
      account_id: { type: 'id' },
      to_account_id: { type: 'id' },
      category_id: { type: 'id' },
      party_id: { type: 'id' },
      direction: { type: 'enum', values: ['in', 'out'] },
      note: { type: 'text', max: 300 },
      ref: { type: 'text', max: 60 },
      covers_up_to: { type: 'date' },
      period: { type: 'month' },
      instalment: { type: 'money' },
      loan_id: { type: 'id' },
      replaces: { type: 'id' },
      pair_id: { type: 'id' },
      // An approved expense claim this expense pays.
      claim_id: { type: 'id' },
      // A refund of an event registration this expense pays (To pay).
      refund_id: { type: 'id' },
      // An approved advance this pays.
      advance_id: { type: 'id' },
      // "For event": the shop's event this cost (or other income) is for.
      event_id: { type: 'id' },
      // A vendor purchase's lines: a café item (or any item by name), quantity, unit, rate, expiry.
      items: { type: 'list', max: 50, of: { item_id: { type: 'id' }, name: { type: 'text', max: 120 }, alias: { type: 'text', max: 120 }, qty: { type: 'number', required: true, min: 0.001, max: 1000000 }, unit: { type: 'text', max: 20 }, rate: { type: 'money', exact: true, zero: true, required: true }, expiry: { type: 'date' } } },
      // A purchase's delivery charge: on the vendor's bill, a delivery
      // service's own linked bill (paid now from an account, or owed), or none.
      delivery_mode: { type: 'enum', values: ['vendor', 'service', 'none'] }, delivery_amount: { type: 'money', zero: true },
      delivery_service_id: { type: 'id' }, delivery_paid: { type: 'enum', values: ['now', 'later'] }, delivery_account_id: { type: 'id' },
      // A utility bill's details (an expense).
      utility: { type: 'enum', values: Object.keys(UTILITIES) },
      bill_month: { type: 'month' },
      units: { type: 'number', min: 0, max: 100000000 },
      meter: { type: 'number', min: 0, max: 1000000000 },
      late_fee: { type: 'money', zero: true },
      due_date: { type: 'date' },
      reason: { type: 'text', max: 500 },
    },
  },
  // Expense claims: a staff member's own (sent with the receipt, withdrawn
  // while waiting), and those this person may decide or pay.
  'claims.mine': {},
  'claims.send': {
    write: true, area: 'money',
    schema: {
      date: { type: 'date', required: true }, category_id: { type: 'id', required: true }, amount: { type: 'money', required: true }, note: { type: 'text', max: 300 },
    },
  },
  'claims.withdraw': { write: true, area: 'money', schema: { id: { type: 'id', required: true } } },
  'claims.list': { perm: 'acc.expense' },
  'claims.decide': { write: true, perm: 'acc.expense', area: 'money', schema: { id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['accept', 'reject'] }, note: { type: 'text', max: 300 } } },
  // A bank, bKash or Nagad statement's lines matched against an account.
  'statements.match': {
    perm: 'acc.view_all',
    schema: {
      account_id: { type: 'id', required: true },
      lines: { type: 'list', max: 2000, of: { date: { type: 'date', required: true }, amount: { type: 'number', required: true, min: -100000000, max: 100000000 }, note: { type: 'text', max: 300 }, ref: { type: 'text', max: 60 } } },
    },
  },
  // A statement's PDF or photo read into lines (nothing is kept); with
  // consent, the person's yes given with this very call, read by Gemini.
  'statements.read': { perm: 'acc.view_all', schema: { ...FILE_UPLOAD, consent: { type: 'bool' } } },
  'money.cancel': {
    write: true, perm: 'acc.entry', area: 'money',
    schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 500 } },
  },
  'money.approve': { write: true, perm: 'acc.approve', area: 'money', schema: { id: { type: 'id', required: true } } },
  // A final entry flagged for a shareholder, and a shareholder looking at it.
  'money.flag': { write: true, perm: 'acc.entry', area: 'money', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'money.flag.look': { write: true, perm: 'acc.approve', area: 'money', schema: { id: { type: 'id', required: true } } },

  // The daily shift: what the form needs for a date, and saving it (also
  // offline; on sending, the one-per-date rule and the guards run again).
  'shift.prepare': { perm: 'acc.daily', cache: true, schema: { date: { type: 'date', required: true } } },
  'shift.save': {
    write: true, perm: 'acc.daily', offline: true, area: 'money',
    schema: {
      date: { type: 'date', required: true },
      net_sales: { type: 'money', required: true },
      books_sales: { type: 'money', zero: true },
      cash: { type: 'money', zero: true },
      bkash: { type: 'money', zero: true },
      card: { type: 'money', zero: true },
      dues: { type: 'list', max: 30, of: { party_id: { type: 'id', required: true }, amount: { type: 'money', required: true } } },
      handed: { type: 'money', zero: true },
      handed_to: { type: 'id' },
      bkash_account_id: { type: 'id' },
      card_account_id: { type: 'id' },
      actual_cash: { type: 'money', zero: true, required: true },
      // The cash counted by notes and coins (how many of each), which must
      // add up to actual_cash.
      notes: { type: 'list', max: 10, of: { value: { type: 'int', required: true, min: 1, max: 1000 }, count: { type: 'int', required: true, min: 0, max: 100000 } } },
      // Loyverse's own expected cash, shown beside the app's (owner decision:
      // the app's figure counts).
      pos_expected: { type: 'money', zero: true },
      note: { type: 'text', max: 300 },
      replaces: { type: 'id' },
      reason: { type: 'text', max: 500 },
    },
  },

  // Vendors and publishers: their terms, what is owed, and statements.
  'setup.supplier.save': {
    write: true, perm: 'setup.books', area: 'books',
    schema: {
      ...SETUP_BASE,
      kind: { type: 'enum', required: true, values: ['vendor', 'publisher'] },
      phone: { type: 'text', max: 20 },
      commission: { type: 'int', min: 0, max: 100 },
      sell_discount: { type: 'int', min: 0, max: 100 },
      pays_on: { type: 'enum', values: ['sale', 'delivery'] },
      pay_every: { type: 'int', min: 0, max: 24 },
      area: { type: 'enum', values: ['books', 'cafe', 'shared'] },
      opening_due: { type: 'int', min: 0 },
      contact: { type: 'text', max: 80 }, email: { type: 'email' }, address: { type: 'text', max: 300 }, supplies: { type: 'text', max: 200 },
      category_id: { type: 'id' }, discount: { type: 'number', min: 0, max: 100 }, terms: { type: 'text', max: 500 }, credit_limit: { type: 'money', zero: true }, opening_since: { type: 'date' },
      schedule: { type: 'enum', values: SCHEDULES }, pay_days: { type: 'int', min: 1, max: 365 }, delivery_service: { type: 'bool' },
      pay_months: { type: 'list', max: 12, of: { month: { type: 'int', required: true, min: 1, max: 12 } } },
      pay_day_from: { type: 'int', min: 1, max: 31 }, pay_day_to: { type: 'int', min: 1, max: 31 },
    },
  },
  // What the shop owes is for people who see all money (shareholders).
  'suppliers.list': { perm: 'acc.view_all', schema: { ...PAGED, kind: { type: 'enum', values: ['publisher', 'vendor'] } } },
  'supplier.statement': { perm: 'acc.view_all', schema: { id: { type: 'id', required: true } } },
  'publisher.suggest': { perm: 'acc.view_all', schema: { id: { type: 'id', required: true }, amount: { type: 'money', zero: true } } },

  // Books: the catalogue, stock, deliveries and typed sales.
  'books.boot': { perm: 'books.view', cache: true },
  'books.list': { perm: 'books.view', cache: true, schema: { ...PAGED, publisher_id: { type: 'id' }, stock: { type: 'enum', values: ['in', 'out', 'low', 'slow', 'waiting'] } } },
  'books.save': {
    write: true, perm: 'books.catalog', area: 'books',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      title: { type: 'text', required: true, max: 200 },
      author: { type: 'text', max: 120 },
      isbn: { type: 'text', max: 20 },
      publisher_id: { type: 'id', required: true },
      printed_price: { type: 'money', required: true },
      sell_price: { type: 'money' },
      aliases: { type: 'text', max: 300 },
      low_stock: { type: 'int', min: 0, max: 1000 },
      loyverse_name: { type: 'text', max: 200 }, loyverse_sku: { type: 'text', max: 60 }, loyverse_price: { type: 'money' }, notes: { type: 'text', max: 1000 },
      status: STATUS,
    },
  },
  'books.adjust': {
    write: true, perm: 'books.adjust', area: 'books',
    schema: {
      book_id: { type: 'id', required: true },
      date: { type: 'date', required: true },
      kind: { type: 'enum', required: true, values: ['damaged', 'lost', 'found', 'fewer', 'returned'] },
      qty: { type: 'int', required: true, min: 1, max: 10000 },
      reason: { type: 'text', required: true, max: 300 },
      // The copies' printed price, when the title has more than one in stock.
      printed_price: { type: 'money' },
    },
  },
  'books.moves': { perm: 'books.view', schema: { book_id: { type: 'id', required: true } } },
  'books.moves.all': { perm: 'books.view', schema: { ...PAGED, kind: { type: 'enum', values: ['receive', 'sale', 'damaged', 'lost', 'found', 'fewer', 'customer_return', 'returned', 'count', 'opening'] } } },
  // Who may cancel depends on the kind (a sale: books.sell), checked in the handler.
  'books.move.cancel': { write: true, perm: 'books.view', area: 'books', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'books.delivery.save': {
    write: true, perm: 'books.receive', area: 'books',
    schema: {
      date: { type: 'date', required: true },
      publisher_id: { type: 'id', required: true },
      challan: { type: 'text', max: 60 },
      lines: {
        type: 'list', max: 300,
        of: {
          book_id: { type: 'id' },
          title: { type: 'text', max: 200 },
          author: { type: 'text', max: 120 },
          printed_price: { type: 'money', required: true },
          qty: { type: 'int', required: true, min: 1, max: 10000 },
          // The title and ISBN as read on an uploaded challan.
          read: { type: 'text', max: 200 }, isbn: { type: 'text', max: 20 },
          damaged: { type: 'int', min: 0, max: 10000 },
          // Damaged copies: sent back, or kept at full or a lower cost.
          damaged_action: { type: 'enum', values: ['return', 'keep', 'keep_lower'] },
          damaged_cost: { type: 'money', exact: true, zero: true },
          unit_cost: { type: 'money', exact: true, zero: true },
          // Its own % off the printed price (when no price per copy is given).
          discount_pct: { type: 'number', min: 0, max: 100 },
          // Against a requisition: its line, and what happens to copies short or extra.
          req_line: { type: 'text', max: 20 },
          short_action: { type: 'enum', values: ['expected', 'not_coming'] },
          extra_action: { type: 'enum', values: ['keep', 'return'] },
        },
      },
      requisition_id: { type: 'id' },
      // The challan's discount on all titles (%), or an amount less on its total.
      discount_pct: { type: 'number', min: 0, max: 100 },
      less: { type: 'money' },
      // Prices more than 2 points off the usual commission, checked and accepted;
      // titles or ISBNs not as read, checked.
      accept_prices: { type: 'bool' }, accept_checks: { type: 'bool' },
      paid: { type: 'money', zero: true },
      // Bought with cash: paid in full on the spot.
      paid_in_full: { type: 'bool' },
      paid_account_id: { type: 'id' },
      charge: { type: 'money', zero: true },
      charge_account_id: { type: 'id' },
      charge_category_id: { type: 'id' },
      note: { type: 'text', max: 300 },
    },
  },
  'books.deliveries': { perm: 'books.view', schema: PAGED },
  // A title's empty author or ISBN filled from the web (Open Library, Google Books).
  'books.web.lookup': { write: true, perm: 'books.catalog', area: 'books', schema: { id: { type: 'id', required: true } } },
  'books.move.approve': { write: true, perm: 'books.view', area: 'books', schema: { id: { type: 'id', required: true } } },
  // A payment made on delivery, recorded by someone who records money.
  'books.delivery.pay': { write: true, perm: 'acc.entry', area: 'books', schema: { id: { type: 'id', required: true }, account_id: { type: 'id', required: true } } },
  'books.delivery.approve': { write: true, perm: 'books.receive', area: 'books', schema: { id: { type: 'id', required: true } } },
  'books.delivery.reject': { write: true, perm: 'books.receive', area: 'books', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'books.delivery.get': { perm: 'books.view', schema: { id: { type: 'id', required: true } } },
  'books.sales.save': {
    write: true, perm: 'books.sell', offline: true, area: 'books',
    schema: {
      date: { type: 'date', required: true },
      // alias: what was typed for a title matched by hand, learnt as another name.
      lines: { type: 'list', max: 200, of: { book_id: { type: 'id', required: true }, qty: { type: 'int', required: true, min: 1, max: 10000 }, amount: { type: 'money', zero: true, required: true }, discount: { type: 'money', zero: true }, alias: { type: 'text', max: 200 }, printed_price: { type: 'money' } } },
      // Why sales are typed for a day already uploaded from Loyverse.
      reason: { type: 'text', max: 300 },
    },
  },
  // A customer's return: copies back, the refund from an account or set against a new sale.
  'books.return': {
    write: true, perm: 'books.sell', area: 'books',
    schema: {
      date: { type: 'date', required: true }, book_id: { type: 'id', required: true }, qty: { type: 'int', required: true, min: 1, max: 10000 },
      amount: { type: 'money', zero: true, required: true }, refund: { type: 'enum', required: true, values: ['cash', 'new_sale'] }, account_id: { type: 'id' }, reason: { type: 'text', max: 300 },
      printed_price: { type: 'money' },
    },
  },
  // Copies sold with none in stock, added as opening stock (at the publisher's cost).
  'books.sales.opening': { write: true, perm: 'books.adjust', area: 'books', schema: { book_id: { type: 'id', required: true }, qty: { type: 'int', required: true, min: 1, max: 10000 }, date: { type: 'date', required: true } } },
  'books.sales.day': { perm: 'books.view', schema: { date: { type: 'date', required: true } } },

  // Requisitions to publishers.
  'books.reqs': { perm: 'books.view', schema: { ...PAGED, status: { type: 'enum', values: ['draft', 'sent', 'part', 'received', 'closed'] } } },
  'books.req.get': { perm: 'books.view', schema: { id: { type: 'id', required: true } } },
  'books.req.build': { write: true, perm: 'books.requisition', area: 'books', schema: { publisher_id: { type: 'id', required: true } } },
  'books.req.save': {
    write: true, perm: 'books.requisition', area: 'books',
    schema: {
      id: { type: 'id', required: true },
      version: { type: 'int', required: true, min: 1 },
      lines: { type: 'list', max: 300, of: { key: { type: 'text', max: 20 }, book_id: { type: 'id' }, title: { type: 'text', max: 200 }, qty: { type: 'int', required: true, min: 0, max: 10000 } } },
      note: { type: 'text', max: 300 },
    },
  },
  'books.req.send': { write: true, perm: 'books.requisition', area: 'books', schema: { id: { type: 'id', required: true } } },
  // Emailed to the publisher with its PDF and Excel (kept in Drive).
  'books.req.email': { write: true, perm: 'books.requisition', area: 'books', schema: { id: { type: 'id', required: true } } },
  'books.req.close': { write: true, perm: 'books.requisition', area: 'books', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },

  // Special orders from customers. Staff may take one; following them up
  // shows customers' names and phones, so it needs books.orders.
  'books.order.save': {
    write: true, perm: 'books.order', offline: true, area: 'books',
    schema: {
      customer_name: { type: 'text', required: true, max: 80 },
      phone: { type: 'text', required: true, max: 20 },
      book_id: { type: 'id' },
      title: { type: 'text', max: 200 },
      publisher_id: { type: 'id' },
      qty: { type: 'int', required: true, min: 1, max: 50 },
      advance: { type: 'money', zero: true },
      note: { type: 'text', max: 300 },
    },
  },
  'books.orders': { perm: 'books.orders', schema: { ...PAGED, status: { type: 'enum', values: ['active', 'open', 'arrived', 'done'] } } },
  'books.order.act': {
    write: true, perm: 'books.orders', area: 'books',
    schema: { id: { type: 'id', required: true }, act: { type: 'enum', required: true, values: ['told', 'collected', 'cancel'] }, reason: { type: 'text', max: 300 } },
  },

  // Full stock-take: start, count (in several sittings), apply.
  'books.stocktake': { perm: 'books.adjust' },
  'books.stocktake.start': { write: true, perm: 'books.adjust', area: 'books', schema: { publisher_id: { type: 'id' }, opening: { type: 'bool' } } },
  'books.stocktake.save': {
    write: true, perm: 'books.adjust', area: 'books',
    schema: { id: { type: 'id', required: true }, counts: { type: 'list', max: 5000, of: { book_id: { type: 'id', required: true }, counted: { type: 'int', min: 0, max: 100000 }, printed_price: { type: 'money' } } } },
  },
  // uncounted: titles not counted are left as they are, or taken as none left.
  'books.stocktake.apply': { write: true, perm: 'books.adjust', area: 'books', schema: { id: { type: 'id', required: true }, uncounted: { type: 'enum', values: ['leave', 'zero'] } } },
  'books.stocktake.cancel': { write: true, perm: 'books.adjust', area: 'books', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  // The opening stock, sent for approval: approved by a shareholder who
  // didn't count or send it, or sent back with a reason.
  'books.opening.decide': {
    write: true, perm: 'acc.approve', area: 'books',
    schema: { id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['approve', 'send_back'] }, reason: { type: 'text', max: 300 } },
  },
  // Getting started: the start date and the opening-figures checklist.
  'start.view': { perm: 'acc.setup' },
  'start.date.save': { write: true, reauth: true, perm: 'acc.setup', area: 'money', schema: { start_date: { type: 'date', required: true } } },

  // Uploads: a document comes in, is read, is told what it is, and its
  // entries are checked and confirmed in one go (or it is filed on an
  // existing record, or discarded).
  'intake.upload': {
    write: true, perm: 'intake.upload', area: 'intake',
    schema: {
      name: { type: 'text', required: true, max: 120 },
      mime: { type: 'enum', required: true, values: UPLOAD_TYPES },
      data: { type: 'text', required: true, max: Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 4 },
      // A photo's small picture for the library (a JPEG data URL made on the phone).
      thumb: { type: 'text', max: 40000 },
    },
  },
  'intake.kind': {
    write: true, perm: 'intake.upload', area: 'intake',
    schema: {
      id: { type: 'id', required: true }, kind: { type: 'enum', required: true, values: Object.keys(INTAKE_KINDS) },
      // A Loyverse file's columns, where its headers weren't recognised.
      columns: { type: 'list', max: 20, of: { field: { type: 'enum', required: true, values: LOYVERSE_FIELDS }, index: { type: 'int', required: true, min: 0, max: 100 } } },
    },
  },
  // "Read with Gemini" for a paper to sort: the person's yes to the
  // question, asked every time, comes with the call.
  'intake.read_ai': { write: true, perm: 'intake.upload', area: 'intake', schema: { id: { type: 'id', required: true }, consent: { type: 'bool' } } },
  'intake.get': { perm: 'intake.upload', schema: { id: { type: 'id', required: true } } },
  // What became of an upload (the "Just uploaded" list).
  'intake.result': { perm: 'intake.upload', schema: { id: { type: 'id', required: true } } },
  'intake.list': { perm: 'intake.upload', schema: { ...PAGED, status: { type: 'enum', values: ['open', 'done', 'set_aside'] } } },
  'intake.confirm': {
    write: true, perm: 'intake.upload', area: 'money',
    schema: {
      id: { type: 'id', required: true },
      // A money entry …
      kind: { type: 'enum', values: SCREEN_KINDS },
      date: { type: 'date', required: true },
      amount: { type: 'money' },
      account_id: { type: 'id' },
      to_account_id: { type: 'id' },
      category_id: { type: 'id' },
      party_id: { type: 'id' },
      ref: { type: 'text', max: 60 },
      note: { type: 'text', max: 300 },
      // … or a book delivery.
      publisher_id: { type: 'id' },
      challan: { type: 'text', max: 60 },
      lines: {
        type: 'list', max: 300,
        of: { book_id: { type: 'id' }, title: { type: 'text', max: 200 }, printed_price: { type: 'money', required: true }, qty: { type: 'int', required: true, min: 1, max: 10000 }, unit_cost: { type: 'money', exact: true, zero: true }, read: { type: 'text', max: 200 }, isbn: { type: 'text', max: 20 } },
      },
      // Prices off the usual rule, and titles or ISBNs not as read, checked.
      accept_prices: { type: 'bool' }, accept_checks: { type: 'bool' },
      paid: { type: 'money', zero: true },
      paid_account_id: { type: 'id' },
      reason: { type: 'text', max: 500 },
      // … or a paper for the library (the date is the paper's own, ref its number).
      staff_id: { type: 'id' }, category_id: { type: 'id' }, leave_id: { type: 'id' }, applicant_id: { type: 'id' },
      expires_on: { type: 'date' }, title: { type: 'text', max: 120 }, make_task: { type: 'bool' },
      // … or Loyverse book sales (a title a day; more refunded than sold: a
      // negative qty, the amounts as they are), or its item list's book lines.
      sales: { type: 'list', max: 3000, of: { date: { type: 'date', required: true }, book_id: { type: 'id', required: true }, qty: { type: 'int', required: true, min: -10000, max: 10000 }, amount: { type: 'money', zero: true }, discount: { type: 'money', zero: true }, alias: { type: 'text', max: 200 } } },
      items: { type: 'list', max: 3000, of: { book_id: { type: 'id' }, item: { type: 'text', required: true, max: 200 }, sku: { type: 'text', max: 60 }, price: { type: 'money', zero: true, required: true } } },
      // … or our bill to a customer (sales, bill_to), our order list
      // (titles), a shopping list (order), a card (customer_id, or name and
      // mobile; its number), or the members ledger (members).
      bill_to: { type: 'text', max: 120 },
      titles: { type: 'list', max: 500, of: { book_id: { type: 'id' }, title: { type: 'text', max: 200 }, qty: { type: 'int', required: true, min: 1, max: 10000 } } },
      order: { type: 'list', max: 300, of: { item_id: { type: 'id' }, name: { type: 'text', required: true, max: 120 }, qty: { type: 'number', required: true, min: 0.01, max: 100000 }, unit: { type: 'text', max: 20 } } },
      customer_id: { type: 'id' }, name: { type: 'text', max: 80 }, mobile: { type: 'text', max: 20 }, number: { type: 'int', min: 1, max: 999999 }, confirm_same_day: { type: 'bool' },
      members: { type: 'list', max: 1000, of: { customer_id: { type: 'id' }, name: { type: 'text', max: 80 }, mobile: { type: 'text', max: 20 }, number: { type: 'int', min: 1, max: 999999 }, issued_on: { type: 'date' } } },
    },
  },
  'intake.file_choices': { perm: 'intake.upload' },
  'intake.bring_back': { write: true, perm: 'intake.upload', area: 'intake', schema: { id: { type: 'id', required: true } } },
  'intake.attach': { write: true, perm: 'intake.upload', area: 'intake', schema: { id: { type: 'id', required: true }, record_id: { type: 'id', required: true } } },
  'intake.discard': { write: true, perm: 'intake.upload', area: 'intake', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  // Who may open it is decided by the records it is filed on.
  'files.get': { schema: { id: { type: 'id', required: true } } },
  // The document library: every file the person may open, its details,
  // emailing one, and removing one with a reason.
  'files.list': {
    schema: {
      ...PAGED, kind: { type: 'enum', values: Object.keys(INTAKE_KINDS) }, linked: { type: 'enum', values: ['no', 'expiring', 'to_sort'] },
      type: { type: 'enum', values: Object.keys(INTAKE_GROUPS) }, sort: { type: 'enum', values: LIST_SORTS.documents },
    },
  },
  'files.update': {
    write: true, area: 'intake',
    schema: {
      id: { type: 'id', required: true }, version: { type: 'int', min: 1 }, kind: { type: 'enum', values: Object.keys(INTAKE_KINDS) }, title: { type: 'text', max: 120 },
      doc_date: { type: 'date' }, doc_no: { type: 'text', max: 60 }, amount: { type: 'money', zero: true }, expires_on: { type: 'date' }, note: { type: 'text', max: 500 },
      // Who it is from, where the original is kept, and pinned to the top.
      party: { type: 'text', max: 60 }, original_at: { type: 'text', max: 80 }, pinned: { type: 'bool' },
    },
  },
  // "Not the same paper": an earlier copy is its own paper again.
  'files.not_same': { write: true, area: 'intake', schema: { id: { type: 'id', required: true } } },
  'files.remove': { write: true, area: 'intake', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'files.email': { write: true, area: 'intake', schema: { id: { type: 'id', required: true }, to: { type: 'email', required: true }, message: { type: 'text', max: 1000 } } },
  // A paper picked in a form (kept until the form is saved), linking papers
  // to a record, and the records of a kind one can go on (server/modules/attach.js).
  'files.stage': { write: true, area: 'intake', schema: { name: { type: 'text', required: true, max: 120 }, mime: { type: 'enum', required: true, values: UPLOAD_TYPES }, data: { type: 'text', required: true, max: Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 4 }, thumb: { type: 'text', max: 40000 } } },
  'files.link': { write: true, area: 'intake', schema: { record_id: { type: 'id', required: true }, files: { type: 'list', max: 20, of: { id: { type: 'id', required: true } } } } },
  'files.choices': { schema: { kind: { type: 'enum', required: true, values: ['money', 'delivery', 'claim'] }, q: { type: 'text', max: 100 }, file_id: { type: 'id' } } },

  // Biblion Stars: the month's board for everyone; a shareholder decides
  // what a month's winner gets.
  'stars.board': { schema: { month: { type: 'month' } } },
  'stars.decide': {
    write: true, perm: 'acc.approve', area: 'hr',
    schema: { month: { type: 'month', required: true }, decision: { type: 'enum', required: true, values: ['recognition', 'bonus', 'gift'] }, amount: { type: 'money' }, note: { type: 'text', max: 300 } },
  },

  // The shop's own events: types with their preparation tasks, events (with
  // repeats), registrations and their money, the participants list.
  'event_types.list': { perm: 'events.manage' },
  'event_types.save': {
    write: true, perm: 'events.manage', area: 'core',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, name: NAME, name_bn: { type: 'text', max: 80 }, description: { type: 'text', max: 2000 },
      price: { type: 'money', zero: true }, capacity: { type: 'int', min: 0, max: 10000 }, status: STATUS,
      tasks: { type: 'list', max: 30, of: { title: { type: 'text', required: true, max: 120 }, days_before: { type: 'int', min: 0, max: 60 }, role: { type: 'enum', values: ['manager', 'staff'] }, details: { type: 'text', max: 500 } } },
    },
  },
  'shop_events.list': { schema: { ...PAGED, when: { type: 'enum', values: ['upcoming', 'earlier'] } } },
  'shop_events.get': { schema: { id: { type: 'id', required: true } } },
  'shop_events.save': {
    write: true, perm: 'events.manage', area: 'core',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, type_id: { type: 'id', required: true }, title: { type: 'text', required: true, max: 120 },
      description: { type: 'text', max: 4000 }, date: { type: 'date', required: true }, start: { type: 'time', required: true }, end: { type: 'time', required: true },
      // In Bangla, for customers reading Bangla (each optional).
      title_bn: { type: 'text', max: 120 }, venue_bn: { type: 'text', max: 120 }, description_bn: { type: 'text', max: 4000 },
      // One short line for the events list (optional), and in Bangla.
      blurb: { type: 'text', max: 120 }, blurb_bn: { type: 'text', max: 120 },
      // The places: always set beforehand.
      venue: { type: 'text', max: 120 }, capacity: { type: 'int', required: true, min: 1, max: 10000 }, price: { type: 'money', zero: true }, listed: { type: 'bool' }, publish: { type: 'bool' },
      // How customers pay for this event (shop: cash at the entrance), with
      // its own bKash number, bank account and one line above the steps.
      pay_methods: { type: 'list', max: 3, of: { method: { type: 'enum', required: true, values: ['bkash', 'bank', 'shop'] } } },
      bkash_number: { type: 'text', max: 20 }, bank_name: { type: 'text', max: 80 }, bank_account_name: { type: 'text', max: 80 }, bank_account_no: { type: 'text', max: 40 },
      bank_branch: { type: 'text', max: 80 }, bank_routing: { type: 'text', max: 20 }, bank_name_bn: { type: 'text', max: 80 }, bank_account_name_bn: { type: 'text', max: 80 },
      bank_branch_bn: { type: 'text', max: 80 }, pay_note: { type: 'text', max: 160 }, pay_note_bn: { type: 'text', max: 160 },
      // The event's own colour; the shop's colour means none of its own.
      colour: { type: 'color' },
      // Its co-hosts (saved partners, in order) and how they are introduced:
      // one of the usual words, or the event's own in English and Bangla.
      cohosts: { type: 'list', max: 100, of: { id: { type: 'id', required: true } } },
      cohost_intro: { type: 'enum', values: ['with', 'association', 'hosted', 'own'] }, cohost_words: { type: 'text', max: 60 }, cohost_words_bn: { type: 'text', max: 60 },
      // This event's preparation tasks (its type's, as changed); a staff member or a role each.
      tasks: { type: 'list', max: 30, of: { title: { type: 'text', required: true, max: 120 }, days_before: { type: 'int', min: 0, max: 60 }, role: { type: 'enum', values: ['manager', 'staff'] }, staff_id: { type: 'id' }, details: { type: 'text', max: 500 } } },
      // The same event each week or month, `count` times in all.
      no_tasks: { type: 'bool' },
      repeat_every: { type: 'enum', values: ['week', 'month'] },
      repeat_count: { type: 'int', min: 2, max: 26 },
    },
  },
  'shop_events.status': {
    write: true, perm: 'events.manage', area: 'core',
    schema: { id: { type: 'id', required: true }, status: { type: 'enum', required: true, values: ['draft', 'published', 'done', 'cancelled'] }, reason: { type: 'text', max: 300 } },
  },
  // Its registrations as a letterhead PDF and Excel, kept as sensitive.
  // One event's money: collected by way of paying, waiting, refunded, what
  // was spent on it and what it made or lost.
  'shop_events.money': { perm: 'events.manage', schema: { id: { type: 'id', required: true } } },
  'shop_events.export': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true } } },
  'shop_events.photo': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true }, ...FILE_UPLOAD } },
  'shop_events.photo_remove': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true } } },
  // The emails' title band, drawn by the browser in the title lettering:
  // a picture in English and one in Bangla, for the words `key` stands for.
  'shop_events.band': {
    write: true, perm: 'events.manage', area: 'core',
    schema: { id: { type: 'id', required: true }, key: { type: 'text', required: true, max: 64 }, en: { type: 'text', required: true, max: BAND_CHARS }, bn: { type: 'text', required: true, max: BAND_CHARS } },
  },
  // An event's words for its poster and picture for sharing, and its tickets to print.
  'shop_events.print': { schema: { id: { type: 'id', required: true }, lang: { type: 'enum', values: ['en', 'bn'] } } },
  'registrations.add': {
    write: true, perm: 'events.manage', area: 'core',
    schema: {
      event_id: { type: 'id', required: true }, name: NAME, phone: { type: 'text', required: true, max: 20 }, email: { type: 'email' }, seats: { type: 'int', min: 1, max: 50 },
      method: { type: 'enum', values: ['bkash', 'bank', 'shop'] }, txn_id: { type: 'text', max: 40 }, payer: { type: 'text', max: 20 }, note: { type: 'text', max: 300 },
      // Paid at the counter now: into this account.
      account_id: { type: 'id' },
      // The app's own address, for the ticket's link.
      site: { type: 'text', max: 300 },
    },
  },
  'registrations.paid': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true }, account_id: { type: 'id', required: true } } },
  'registrations.cancel': {
    write: true, perm: 'events.manage', area: 'core',
    schema: {
      id: { type: 'id', required: true },
      // The reason the customer is told, from a short list; the note is staff's own.
      cancel_kind: { type: 'enum', required: true, values: ['customer', 'event_changed', 'other'] }, note: { type: 'text', max: 300 },
      // keep the payment (the rule), refund it in this case, or none: a
      // payment never checked of which nothing was received.
      money: { type: 'enum', values: ['keep', 'refund', 'none'] },
      // A refund: how much (all of it when empty), the account it will be
      // paid from, and for a payment never checked, the account it came into.
      amount: { type: 'money' }, account_id: { type: 'id' }, paid_into: { type: 'id' },
    },
  },
  'registrations.refund': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true }, account_id: { type: 'id', required: true } } },
  // A shareholder decides a refund a manager asked for.
  'registrations.refund_decide': { write: true, perm: 'acc.approve', area: 'core', schema: { id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['approve', 'refuse'] } } },
  // The ticket email again.
  'registrations.resend': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true } } },
  // Who came: one registration (id), or every one with a ticket of an event.
  'registrations.came': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id' }, event_id: { type: 'id' }, came: { type: 'bool', required: true } } },
  // The gate, for everyone signed in, on an event's day (server/modules/gate.js):
  // today's events and one event's list; a scanned ticket; the tick beside a name.
  'gate.list': { schema: { event_id: { type: 'id' } } },
  'gate.check': { write: true, area: 'core', schema: { event_id: { type: 'id' }, t: { type: 'text', required: true, max: 400 } } },
  'gate.came': { write: true, area: 'core', schema: { id: { type: 'id', required: true }, came: { type: 'bool', required: true } } },
  'participants.list': { perm: 'customers.view', schema: { ...PAGED, group: { type: 'enum', values: ['members', 'loyalty', 'all'] } } },
  // The public events pages (no sign-in, when Setup turns them on).
  'public.events': { public: true },
  'public.event': { public: true, schema: { id: { type: 'id', required: true } } },
  'public.photo': { public: true, schema: { id: { type: 'id', required: true }, t: { type: 'text', max: 20 } } },
  // Its co-hosts' logos, in their order (as the photo: a listed event's, or a ticket's event's).
  'public.logos': { public: true, schema: { id: { type: 'id', required: true }, t: { type: 'text', max: 20 } } },
  // A customer's own ticket, by its code and check (shared/lib/ticket.js).
  'public.ticket': { public: true, schema: { t: { type: 'text', required: true, max: 20 }, lang: { type: 'enum', values: ['en', 'bn'] } } },
  'public.register': {
    public: true, write: true, replay: false, area: 'core',
    schema: {
      event_id: { type: 'id', required: true }, name: NAME, phone: { type: 'text', required: true, max: 20 }, email: { type: 'email' }, seats: { type: 'int', min: 1, max: 50 },
      method: { type: 'enum', values: ['bkash', 'bank', 'shop'] }, txn_id: { type: 'text', max: 40 }, payer: { type: 'text', max: 20 }, note: { type: 'text', max: 300 },
      // Left empty by people; a robot fills it.
      website: { type: 'text', max: 200 },
      // The page's language, for the emails; its address, for the ticket's link.
      lang: { type: 'enum', values: ['en', 'bn'] },
      site: { type: 'text', max: 300 },
    },
  },

  // Promotional emails: a manager writes, a shareholder approves (and may
  // change the words); the public unsubscribe link.
  'promotions.list': { perm: 'customers.view', schema: { ...PAGED, state: { type: 'enum', values: ['open', 'done'] } } },
  'promotions.get': { perm: 'customers.view', schema: { id: { type: 'id', required: true } } },
  'promotions.count': { perm: 'customers.view', schema: AUDIENCE },
  'promotions.save': {
    write: true, perm: 'customers.view', area: 'core',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, subject: { type: 'text', required: true, max: 150 }, body: { type: 'text', required: true, max: 5000 },
      lang: { type: 'enum', values: ['en', 'bn'] }, link_event_id: { type: 'id' }, ...AUDIENCE,
    },
  },
  // site: the address of the app's public pages, for the links in the emails.
  'promotions.submit': { write: true, perm: 'customers.manage', area: 'core', schema: { id: { type: 'id', required: true }, site: { type: 'text', max: 300 } } },
  'promotions.decide': {
    write: true, perm: 'acc.approve', area: 'core',
    schema: { id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['approve', 'send_back'] }, reason: { type: 'text', max: 300 }, site: { type: 'text', max: 300 } },
  },
  'promotions.cancel': { write: true, perm: 'customers.manage', area: 'core', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'public.unsubscribe': { public: true, write: true, replay: false, area: 'core', schema: { token: { type: 'text', required: true, max: 80 } } },

  // Customers and their cards (managers and shareholders only).
  'customers.list': {
    perm: 'customers.view',
    schema: { ...PAGED, type: { type: 'enum', values: CUSTOMER_TYPES }, sort: { type: 'enum', values: LIST_SORTS.customers }, state: { type: 'enum', values: ['active', 'ending', 'expired'] } },
  },
  'customers.get': { perm: 'customers.view', schema: { id: { type: 'id', required: true } } },
  'customers.save': {
    write: true, perm: 'customers.manage', area: 'core',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, name: NAME, mobile: { type: 'text', required: true, max: 20 }, email: { type: 'email' },
      note: { type: 'text', max: 300 }, status: { type: 'enum', values: ['active', 'inactive'] },
      // Saved although another customer has this email (a family's shared address).
      different_person: { type: 'bool' },
    },
  },
  // The list as a letterhead PDF and Excel, kept in Drive as sensitive.
  'customers.export': { write: true, perm: 'customers.view', area: 'core' },
  'members.next': { perm: 'customers.manage' },
  'members.add': {
    write: true, perm: 'customers.manage', area: 'core',
    // purchase: what the card was given for; below_min: a shareholder gives it under the minimum anyway.
    schema: { customer_id: { type: 'id', required: true }, number: { type: 'int', required: true, min: 1, max: 999999 }, issued_on: { type: 'date' }, file_id: { type: 'id' }, purchase: { type: 'money', required: true, zero: true }, below_min: { type: 'bool' } },
  },
  'members.renew': { write: true, perm: 'customers.manage', area: 'core', schema: { id: { type: 'id', required: true }, on: { type: 'date' } } },
  'members.cancel': { write: true, perm: 'customers.manage', area: 'core', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'loyalty.free': {
    write: true, perm: 'customers.manage', area: 'core',
    schema: { customer_id: { type: 'id', required: true }, date: { type: 'date' }, file_id: { type: 'id' }, confirm_same_day: { type: 'bool' } },
  },
  'loyalty.cancel': { write: true, perm: 'customers.manage', area: 'core', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },

  // Events and bookings: everyone sees upcoming ones; events.manage runs them.
  'bookings.list': { schema: { ...PAGED, when: { type: 'enum', values: ['upcoming', 'earlier'] } } },
  'bookings.save': {
    write: true, perm: 'events.manage', area: 'core',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, date: { type: 'date', required: true }, start: { type: 'time', required: true }, end: { type: 'time', required: true },
      title: { type: 'text', required: true, max: 120 }, kind: { type: 'text', max: 60 }, organiser: { type: 'text', max: 80 }, phone: { type: 'text', max: 20 },
      email: { type: 'email' }, people: { type: 'int', min: 0, max: 10000 }, fee: { type: 'money', zero: true }, deposit: { type: 'money', zero: true }, note: { type: 'text', max: 500 },
    },
  },
  'bookings.confirm': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true }, account_id: { type: 'id' } } },
  'bookings.done': { write: true, perm: 'events.manage', area: 'core', schema: { id: { type: 'id', required: true }, account_id: { type: 'id' } } },
  'bookings.cancel': {
    write: true, perm: 'events.manage', area: 'core',
    schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 }, refund: { type: 'money', zero: true }, account_id: { type: 'id' } },
  },

  // Café: items, the daily count, expiry, and orders.
  'cafe.items': { perm: 'cafe.view', cache: true },
  // Names bought on purchases that are no café item, and linking one to an item.
  'cafe.unlisted': { perm: 'cafe.setup' },
  'cafe.unlisted.link': { write: true, perm: 'cafe.setup', area: 'cafe', schema: { name: { type: 'text', required: true, max: 120 }, item_id: { type: 'id', required: true } } },
  'cafe.item.save': {
    write: true, perm: 'cafe.setup', area: 'cafe',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      name: NAME,
      name_bn: { type: 'text', max: 80 },
      aliases: { type: 'text', max: 300 },
      kind: { type: 'enum', required: true, values: ['stock', 'supply'] },
      unit: { type: 'text', required: true, max: 20 },
      vendor_id: { type: 'id' },
      shelf_life_days: { type: 'int', min: 0, max: 3650 },
      cover_days: { type: 'int', min: 1, max: 120 },
      lead_days: { type: 'int', min: 0, max: 60 },
      min_order: { type: 'int', min: 0, max: 100000 },
      order_multiple: { type: 'int', min: 1, max: 10000 },
      category: { type: 'text', max: 40 },
      // The usual stock level: an order tops up to it when there is no use to go on.
      par_level: { type: 'number', min: 0, max: 100000 },
      sell_price: { type: 'money', zero: true },
      loyverse_name: { type: 'text', max: 120 },
      // Counted at the daily closing (stock items).
      daily: { type: 'bool' },
      notes: { type: 'text', max: 500 },
      sort: { type: 'int', min: 0, max: 9999 },
      // Bought whole and used in pieces: what it is bought as, and the pieces in each.
      buy_unit: { type: 'text', max: 20 },
      pieces_per: { type: 'int', min: 0, max: 200 },
      status: STATUS,
    },
  },
  'cafe.starter.add': { write: true, perm: 'cafe.setup', area: 'cafe', schema: { keys: { type: 'list', max: 60, of: { key: { type: 'text', required: true, max: 20 } } } } },
  'cafe.count.get': { perm: 'cafe.count', cache: true, schema: { date: { type: 'date', required: true } } },
  'cafe.count.save': {
    write: true, perm: 'cafe.count', offline: true, area: 'cafe',
    schema: {
      date: { type: 'date', required: true },
      lines: {
        type: 'list', max: 200,
        of: {
          item_id: { type: 'id', required: true },
          counted: { type: 'money', exact: true, zero: true, required: true },
          wasted: { type: 'money', exact: true, zero: true },
          waste_reason: { type: 'text', max: 100 },
          expired: { type: 'money', exact: true, zero: true },
        },
      },
    },
  },
  'cafe.expiry': { perm: 'cafe.view' },
  'cafe.waste': { perm: 'cafe.view', schema: { month: { type: 'month' } } },
  'cafe.orders': { perm: 'cafe.view', schema: { ...PAGED, status: { type: 'enum', values: ['draft', 'waiting', 'approved', 'part', 'bought', 'closed'] } } },
  'cafe.order.get': { perm: 'cafe.view', schema: { id: { type: 'id', required: true } } },
  'cafe.order.new': { write: true, perm: 'cafe.order', area: 'cafe', schema: { vendor_id: { type: 'id' }, cover: { type: 'enum', required: true, values: ['auto', 'item', '7', '14', '30', '60', '90'] } } },
  'cafe.order.save': {
    write: true, perm: 'cafe.order', area: 'cafe',
    schema: {
      id: { type: 'id', required: true },
      version: { type: 'int', required: true, min: 1 },
      // A line is an item, or a name typed for one not in the list (with its unit).
      lines: { type: 'list', max: 200, of: { item_id: { type: 'id' }, name: { type: 'text', max: 120 }, unit: { type: 'text', max: 20 }, on_hand: { type: 'money', exact: true, zero: true }, qty: { type: 'money', exact: true, zero: true, required: true }, reason: { type: 'text', max: 200 } } },
      note: { type: 'text', max: 300 },
    },
  },
  'cafe.order.submit': { write: true, perm: 'cafe.order', area: 'cafe', schema: { id: { type: 'id', required: true } } },
  'cafe.order.approve': { write: true, perm: 'cafe.approve', area: 'cafe', schema: { id: { type: 'id', required: true } } },
  'cafe.order.receive': {
    write: true, perm: 'cafe.receive', area: 'cafe',
    schema: {
      id: { type: 'id', required: true },
      date: { type: 'date', required: true },
      vendor_id: { type: 'id', required: true },
      bill_no: { type: 'text', max: 60 },
      paid: { type: 'enum', required: true, values: ['now', 'later'] },
      account_id: { type: 'id' },
      lines: { type: 'list', max: 200, of: { item_id: { type: 'id', required: true }, qty: { type: 'money', exact: true, required: true }, cost: { type: 'money', exact: true, zero: true, required: true }, expiry: { type: 'date' } } },
      reason: { type: 'text', max: 500 },
    },
  },
  'cafe.order.close': { write: true, perm: 'cafe.order', area: 'cafe', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },


  // Day closing: the checklist for a date, closing it, and reopening it.
  'closing.day': { perm: 'closing.day', schema: { date: { type: 'date', required: true } } },
  'closing.day.close': {
    write: true, perm: 'closing.day', area: 'money',
    schema: {
      date: { type: 'date', required: true }, note: { type: 'text', max: 300 }, skip_reason: { type: 'text', max: 300 },
      // The balance each bKash and bank account's own app shows.
      balances: { type: 'list', max: 20, of: { account_id: { type: 'id', required: true }, shown: { type: 'money', zero: true, required: true } } },
    },
  },
  // A step of a checklist ticked or unticked (server/kernel/steps.js):
  // ref is what the checklist is for (a date, a month, an onboarding).
  'steps.tick': {
    write: true, area: 'core',
    schema: {
      list: { type: 'enum', required: true, values: ['day', 'month', 'start', 'policies', 'onboarding', 'clearance'] },
      ref: { type: 'text', max: 40 }, step: { type: 'text', required: true, max: 40 }, done: { type: 'bool' },
    },
  },
  'closing.day.reopen': {
    write: true, perm: 'acc.approve', area: 'money',
    schema: { date: { type: 'date', required: true }, reason: { type: 'text', required: true, max: 500 } },
  },
  // ---- Staff and attendance ----
  'staff.list': { perm: 'staff.view', schema: { ...PAGED, status: { type: 'enum', values: ['active', 'left'] } } },
  'staff.save': {
    write: true, perm: 'staff.edit', area: 'hr',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      name: NAME,
      name_bn: { type: 'text', max: 80 },
      phone: { type: 'text', max: 20 },
      email: { type: 'email' },
      position: { type: 'text', max: 60 },
      user_id: { type: 'id' },
      joined_on: { type: 'date' },
      left_on: { type: 'date' },
      // draft: details still being gathered (counts nowhere until activated).
      status: { type: 'enum', required: true, values: ['draft', 'active', 'left'] },
      // Registered as active with details missing: a shareholder's reason.
      reason: { type: 'text', max: 300 },
      father_name: { type: 'text', max: 80 }, mother_name: { type: 'text', max: 80 }, gender: { type: 'enum', values: ['female', 'male', 'other'] },
      blood_group: BLOOD_GROUP, marital_status: { type: 'enum', values: ['single', 'married', 'other'] },
      permanent_address: { type: 'text', max: 300 }, phone2: { type: 'text', max: 20 }, photo_id: { type: 'id' },
      skills: { type: 'text', max: 500 }, languages: { type: 'text', max: 200 }, computer_skills: { type: 'text', max: 300 },
      department_id: { type: 'id' }, designation_id: { type: 'id' }, employment_type_id: { type: 'id' }, supervisor_id: { type: 'id' },
      // Background: education, work before, training, references.
      education: BACKGROUND, employment: BACKGROUND, training: BACKGROUND, references: BACKGROUND,
      // How pay is given and to which account (with salary.edit).
      pay_method: { type: 'enum', values: ['cash', 'bkash', 'nagad', 'bank'] }, pay_account: { type: 'text', max: 60 },
      work_start: { type: 'time' },
      work_end: { type: 'time' },
      days_off: { type: 'list', max: 7, of: { day: { type: 'int', required: true, min: 0, max: 6 } } },
      // The shifts the person may choose; empty: any.
      shift_ids: { type: 'list', max: 30, of: { id: { type: 'id', required: true } } },
      nid: { type: 'text', max: 30 },
      birth_date: { type: 'date' },
      address: { type: 'text', max: 300 },
      emergency: { type: 'list', max: 3, of: { name: { type: 'text', max: 80 }, relation: { type: 'text', max: 40 }, phone: { type: 'text', max: 20 } } },
      family: { type: 'text', max: 500 },
      salary: { type: 'money', zero: true },
      overtime_rate: { type: 'money', zero: true },
      pin: { type: 'pin' },
    },
  },
  'attendance.pin': { write: true, area: 'hr', schema: { pin: { type: 'pin', required: true } } },
  // One staff member's record in full; a document of a category (replacing
  // the earlier, kept as a version); the photo.
  'staff.get': { perm: 'staff.view', schema: { id: { type: 'id', required: true } } },
  'staff.doc_categories': { perm: 'staff.edit' },
  'staff.doc.add': {
    write: true, perm: 'staff.edit', area: 'hr',
    schema: { staff_id: { type: 'id', required: true }, category_id: { type: 'id', required: true }, ...FILE_UPLOAD, doc_date: { type: 'date' }, expires_on: { type: 'date' }, note: { type: 'text', max: 300 } },
  },
  'staff.photo': { write: true, perm: 'staff.edit', area: 'hr', schema: { id: { type: 'id', required: true }, ...FILE_UPLOAD, thumb: { type: 'text', max: 40000 } } },
  // A draft made active (details missing: a shareholder, with a reason);
  // probation decided; the person's own second phone and skills.
  'staff.activate': { write: true, perm: 'staff.edit', area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', max: 300 } } },
  'staff.probation': {
    write: true, perm: 'staff.edit', area: 'hr',
    schema: {
      id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['confirm', 'extend', 'not_confirmed'] }, months: { type: 'int', min: 1, max: 12 },
      reason: { type: 'text', max: 300 },
      // A confirmation decided late: the day probation ended.
      on: { type: 'date' },
    },
  },
  'staff.my_extras': {
    write: true, area: 'hr',
    schema: { phone2: { type: 'text', max: 20 }, skills: { type: 'text', max: 500 }, languages: { type: 'text', max: 200 }, computer_skills: { type: 'text', max: 300 } },
  },
  // The person's own phone, email and address: a change waits for a manager.
  'staff.my_details': { cache: true },
  'staff.my_details.save': {
    write: true, offline: true, area: 'hr',
    schema: { phone: { type: 'text', max: 20 }, email: { type: 'email' }, address: { type: 'text', max: 300 } },
  },
  'staff.details.waiting': { perm: 'staff.edit' },
  'staff.details.decide': { write: true, perm: 'staff.edit', area: 'hr', schema: DECISION },
  'attendance.punch': {
    write: true, offline: true, area: 'hr',
    schema: { type: PUNCH_TYPE, device_ts: { type: 'instant', required: true }, ...PLACE, reason: { type: 'text', max: 200 } },
  },
  'attendance.today': { cache: true },
  'attendance.mine': { cache: true, schema: { month: { type: 'month' } } },
  'attendance.staff': { perm: 'attendance.view', schema: { staff_id: { type: 'id', required: true }, month: { type: 'month' } } },
  'attendance.board': { perm: 'attendance.view', schema: { date: { type: 'date' } } },
  // Today's team: where everyone is, the day's checklist and tasks to check.
  'team.today': { perm: 'attendance.view' },
  'people.overview': { perm: 'staff.view' },
  // The Dashboard's figures.
  'dashboard.get': { perm: 'acc.view_all' },
  // The nightly check's last findings, and running it now.
  'checks.view': { perm: 'acc.view_all' },
  'checks.run': { write: true, replay: false, perm: 'acc.view_all', area: 'core' },
  'attendance.checks': { perm: 'attendance.manage' },
  'attendance.fixes': { perm: 'attendance.manage', schema: { ...PAGED, status: { type: 'enum', values: ['waiting', 'approved', 'declined', 'withdrawn'] } } },
  'attendance.fix': {
    write: true, area: 'hr',
    schema: {
      staff_id: { type: 'id' },
      date: { type: 'date', required: true },
      type: PUNCH_TYPE,
      time: { type: 'time', required: true },
      replaces: { type: 'id' },
      reason: { type: 'text', required: true, max: 200 },
    },
  },
  'attendance.fix.withdraw': { write: true, area: 'hr', schema: { id: { type: 'id', required: true } } },
  'attendance.decide': {
    write: true, perm: 'attendance.manage', area: 'hr',
    schema: {
      kind: { type: 'enum', required: true, values: ['punch', 'fix'] },
      id: { type: 'id', required: true },
      decision: { type: 'enum', required: true, values: ['accept', 'reject'] },
      note: { type: 'text', max: 200 },
    },
  },
  // The reply holds the device's secret, so it is never stored.
  'attendance.device.register': { write: true, replay: false, perm: 'attendance.manage', area: 'hr', schema: { name: NAME } },
  'attendance.devices': { perm: 'attendance.manage' },
  'attendance.device.save': {
    write: true, perm: 'attendance.manage', area: 'hr',
    schema: { id: { type: 'id', required: true }, version: { type: 'int', required: true, min: 1 }, name: NAME, status: STATUS },
  },
  // A shop punch device proves itself with its signature, not a sign-in.
  'attendance.device.staff': {
    public: true,
    schema: { device_id: { type: 'id', required: true }, ts: { type: 'instant', required: true }, sig: SIGNATURE },
  },
  // A punch the device couldn't send, removed there with a reason, which
  // the activity log keeps (owner's choice).
  'attendance.device.removed': {
    public: true, write: true, area: 'hr',
    schema: {
      device_id: { type: 'id', required: true }, ts: { type: 'instant', required: true }, sig: SIGNATURE,
      reason: { type: 'text', required: true, max: 500 }, label: { type: 'text', max: 120 }, punch_id: { type: 'text', max: 40 },
    },
  },
  'attendance.device.punch': {
    public: true, write: true, offline: true, area: 'hr',
    schema: {
      punch_id: { type: 'text', required: true, max: 40 },
      staff_id: { type: 'id', required: true },
      type: PUNCH_TYPE,
      device_ts: { type: 'instant', required: true },
      ...PLACE,
      device_id: { type: 'id', required: true },
      sig: SIGNATURE,
    },
  },
  // ---- Rota, holidays and leave ----
  'rota.week': { cache: true, schema: { from: { type: 'date' } } },
  // A shift outside opening hours, approved or declined by a shareholder.
  'rota.outside.decide': { write: true, perm: 'schedule.manage', area: 'hr', schema: { id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['approve', 'decline'] } } },
  'rota.set': {
    write: true, perm: 'schedule.manage', area: 'hr',
    // value: 'usual', 'off', or a shift's id
    schema: { staff_id: { type: 'id', required: true }, date: { type: 'date', required: true }, value: { type: 'text', required: true, max: 30 }, reason: { type: 'text', max: 200 } },
  },
  // A week's values (from Sunday) filling the rota.
  'rota.pattern': {
    write: true, perm: 'schedule.manage', area: 'hr',
    schema: {
      staff_id: { type: 'id', required: true }, from: { type: 'date', required: true }, to: { type: 'date', required: true },
      days: { type: 'list', required: true, max: 7, of: { value: { type: 'text', max: 30 } } }, overwrite: { type: 'bool' },
    },
  },
  // A day off owed: given on a date, or settled.
  'rota.owed': { write: true, perm: 'schedule.manage', area: 'hr', schema: { id: { type: 'id', required: true }, date: { type: 'date' }, note: { type: 'text', max: 200 } } },
  // What a day's setting would bring: short-rest warnings, notes for the
  // manager, what refuses it (staff: only their own).
  'rota.check': { schema: { staff_id: { type: 'id' }, date: { type: 'date', required: true }, value: { type: 'text', required: true, max: 30 } } },
  'rota.shift.save': {
    write: true, perm: 'schedule.manage', area: 'hr',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      name: NAME,
      name_bn: { type: 'text', max: 80 },
      start: { type: 'time', required: true },
      end: { type: 'time', required: true },
      places: { type: 'int', min: 0, max: 99 },
      // Comma-separated positions; empty: anyone.
      positions: { type: 'text', max: 200 },
      status: STATUS,
    },
  },
  'rota.unavailable': { schema: { staff_id: { type: 'id' } } },
  'rota.unavailable.save': {
    write: true, area: 'hr',
    schema: { staff_id: { type: 'id' }, date: { type: 'date' }, weekday: { type: 'int', min: 0, max: 6 }, note: { type: 'text', max: 120 }, start: { type: 'time' }, end: { type: 'time' } },
  },
  'rota.unavailable.remove': { write: true, area: 'hr', schema: { id: { type: 'id', required: true } } },
  'rota.request': {
    write: true, area: 'hr',
    schema: {
      kind: { type: 'enum', required: true, values: ['shift', 'swap', 'dayoff', 'owed'] },
      date: { type: 'date', required: true },
      other_date: { type: 'date' },
      partner_id: { type: 'id' },
      shift_id: { type: 'id' },
      reason: { type: 'text', max: 200 },
    },
  },
  'rota.answer': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, answer: { type: 'enum', required: true, values: ['accept', 'decline'] } } },
  'rota.decide': { write: true, perm: 'schedule.manage', area: 'hr', schema: DECISION },
  'rota.withdraw': { write: true, area: 'hr', schema: { id: { type: 'id', required: true } } },
  'holidays.list': { perm: 'setup.hr', schema: { year: { type: 'int', min: 2000, max: 2100 } } },
  'holidays.save': {
    write: true, perm: 'setup.hr', area: 'hr',
    schema: { id: { type: 'id' }, version: { type: 'int', min: 1 }, date: { type: 'date', required: true }, name: NAME, name_bn: { type: 'text', max: 80 }, status: STATUS },
  },
  'leave.mine': { cache: true },
  'leave.preview': { schema: { staff_id: { type: 'id' }, from: { type: 'date', required: true }, to: { type: 'date', required: true }, half: { type: 'enum', values: ['first', 'second'] } } },
  'leave.apply': {
    write: true, area: 'hr',
    schema: {
      staff_id: { type: 'id' },
      // paid, unpaid, or a kind a shareholder added (its id)
      kind: { type: 'text', required: true, max: 20 },
      half: { type: 'enum', values: ['first', 'second'] },
      from: { type: 'date', required: true },
      to: { type: 'date', required: true },
      reason: { type: 'text', required: true, max: 300 },
      // A paper with it (a kind may need one, such as a medical certificate).
      paper_name: { type: 'text', max: 120 }, paper_mime: { type: 'enum', values: UPLOAD_TYPES }, paper_data: { type: 'text', max: Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 4 },
    },
  },
  // A shareholder changes a decision already made, with a reason.
  'leave.override': { write: true, perm: 'leave.approve', area: 'hr', schema: { id: { type: 'id', required: true }, decision: { type: 'enum', required: true, values: ['approve', 'decline'] }, reason: { type: 'text', required: true, max: 300 } } },
  'leave.calendar': { perm: 'leave.approve', schema: { month: { type: 'month' } } },
  // One person's whole leave record (their own, or anyone's for those who approve leave).
  'leave.record': { schema: { staff_id: { type: 'id' } } },
  'leave.decide': { write: true, perm: 'leave.approve', area: 'hr', schema: DECISION },
  'leave.cancel': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 200 } } },
  'leave.overview': { perm: 'leave.approve' },
  'leave.list': { perm: 'leave.approve', schema: { ...PAGED, status: { type: 'enum', values: ['waiting', 'approved', 'declined', 'cancelled'] } } },
  'leave.adjust': {
    write: true, perm: 'leave.adjust', area: 'hr',
    schema: { staff_id: { type: 'id', required: true }, days: { type: 'number', required: true, min: -365, max: 365 }, reason: { type: 'text', required: true, max: 200 } },
  },
  'leave.types': { perm: 'setup.hr' },
  'leave.type.save': {
    write: true, perm: 'setup.hr', area: 'hr',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      name: NAME,
      name_bn: { type: 'text', max: 80 },
      needs_paper: { type: 'bool' },
      paid: { type: 'bool' },
      from_balance: { type: 'bool' },
      half_days: { type: 'bool' },
      status: { type: 'enum', required: true, values: ['active', 'inactive'] },
    },
  },
  // ---- Payroll ----
  'payroll.month': { perm: 'payroll.view', schema: { month: { type: 'month' } } },
  // To pay: one list of what is owed, each kind for those who may pay it.
  'pay.list': { perm: 'acc.entry', cache: true },
  'payroll.issue': {
    write: true, perm: 'payroll.manage', area: 'hr',
    schema: {
      staff_id: { type: 'id', required: true },
      month: { type: 'month', required: true },
      // The unpaid leave and absent days to cut, chosen when paying.
      unpaid_leave_days: LEAVE_DAYS,
      unpaid_absent_days: { type: 'int', required: true, min: 0, max: 31 },
      // The overtime hours to pay (for people overtime is paid to).
      overtime_hours: { type: 'number', min: 0, max: 744 },
      note: { type: 'text', max: 300 },
    },
  },
  // Salary history: each change in parts, from a date.
  'salary.history': { perm: 'salary.view', schema: { staff_id: { type: 'id', required: true } } },
  // A salary change a manager made, decided by a shareholder.
  'salary.decide': { write: true, perm: 'salary.edit', area: 'hr', schema: DECISION },
  'salary.change': {
    write: true, perm: 'salary.edit', area: 'hr',
    schema: {
      staff_id: { type: 'id', required: true },
      from: { type: 'date', required: true },
      parts: { type: 'list', required: true, max: 8, of: { name: { type: 'text', max: 40 }, amount: { type: 'money', required: true } } },
      food_rate: { type: 'money', zero: true },
      note: { type: 'text', max: 300 },
    },
  },
  'payroll.cancel': { write: true, perm: 'payroll.manage', area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 200 } } },
  // The month's drafts issued at once.
  'payroll.issue_all': { write: true, perm: 'payroll.manage', area: 'hr', schema: { month: { type: 'month', required: true } } },
  'advance.ask': { write: true, area: 'hr', schema: { amount: { type: 'money', required: true }, instalment: { type: 'money' }, reason: { type: 'text', required: true, max: 300 } } },
  'advance.decide': { write: true, perm: 'acc.staffpay', area: 'hr', schema: DECISION },
  'payroll.payslip': { cache: true, schema: { id: { type: 'id', required: true } } },
  'payroll.mine': { cache: true, schema: { staff_id: { type: 'id' } } },
  'payroll.opening.save': {
    write: true, reauth: true, perm: 'payroll.manage', area: 'hr',
    schema: { staff_id: { type: 'id', required: true }, owed: { type: 'money', zero: true }, advance: { type: 'money', zero: true } },
  },
  // ---- Tasks ----
  'tasks.mine': { cache: true },
  'tasks.list': { perm: 'tasks.view_all', schema: { date: { type: 'date' }, staff_id: { type: 'id' } } },
  'tasks.history': {
    schema: { ...PAGED, which: { type: 'enum', required: true, values: ['done', 'given', 'team'] }, type: { type: 'enum', values: FAMILIES }, sort: { type: 'enum', values: LIST_SORTS.task_history } },
  },
  'tasks.create': {
    write: true, perm: 'tasks.create', area: 'hr',
    schema: { ...TASK_FIELDS, due_date: { type: 'date', required: true } },
  },
  'tasks.complete': {
    write: true, offline: true, area: 'hr',
    schema: { id: { type: 'id', required: true }, note: { type: 'text', max: 300 }, record_id: { type: 'id' }, answers: { type: 'list', max: 20, of: { item: { type: 'text', required: true, max: 20 }, value: { type: 'text', max: 300 } } } },
  },
  // A linked task's record: tied when saved from the task, or picked.
  'tasks.record': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, record_id: { type: 'id', required: true } } },
  'tasks.records': { schema: { id: { type: 'id', required: true } } },
  // A report was printed; who may print it is checked by the report.
  'reports.printed': { write: true, area: 'hr', schema: { report: { type: 'enum', required: true, values: Object.keys(REPORTS) }, ref: { type: 'text', max: 40 } } },
  // A report's model, for the screen, print and Excel, and the addresses it
  // can be emailed to; who may see it is checked by the report.
  'reports.get': { schema: REPORT_ASKED },
  // A report emailed as its PDF (and its Excel when asked) to an address
  // typed or picked; who may see the report is checked by the report. The
  // files are kept in Drive for the outbox, the sending in the activity log.
  'reports.email': {
    write: true, area: 'intake',
    schema: { ...REPORT_ASKED, address: { type: 'email', required: true }, excel: { type: 'bool' }, message: { type: 'text', max: 1000 } },
  },
  // A photo for a task: before, after, a receipt, or a checklist item's.
  'tasks.attach': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, slot: { type: 'text', required: true, max: 20 }, ...FILE_UPLOAD } },
  'tasks.photo.remove': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, file_id: { type: 'id', required: true } } },
  // Pictures or files showing what to do, on a task or a repeating task.
  'tasks.guide.add': { write: true, perm: 'tasks.manage', area: 'hr', schema: { id: { type: 'id' }, template_id: { type: 'id' }, ...FILE_UPLOAD } },
  'tasks.guide.remove': { write: true, perm: 'tasks.manage', area: 'hr', schema: { id: { type: 'id' }, template_id: { type: 'id' }, file_id: { type: 'id', required: true } } },
  'tasks.start': { write: true, offline: true, area: 'hr', schema: { id: { type: 'id', required: true } } },
  'tasks.not_done': { write: true, offline: true, area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 300 } } },
  'tasks.comment': { write: true, offline: true, area: 'hr', schema: { id: { type: 'id', required: true }, text: { type: 'text', required: true, max: 500 } } },
  'tasks.verify': { write: true, perm: 'tasks.verify', area: 'hr', schema: DECISION },
  'tasks.reassign': {
    write: true, perm: 'tasks.manage', area: 'hr',
    schema: { id: { type: 'id', required: true }, staff_id: { type: 'id', required: true }, due_date: { type: 'date' } },
  },
  // A linked task done without its record: a manager allows it, with a reason.
  'tasks.allow': { write: true, perm: 'tasks.manage', area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 200 } } },
  'tasks.cancel': { write: true, perm: 'tasks.manage', area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 200 } } },
  'tasks.templates': { perm: 'tasks.manage' },
  'tasks.team.save': {
    write: true, perm: 'tasks.manage', area: 'hr',
    schema: { id: { type: 'id' }, version: { type: 'int', min: 1 }, name: NAME, members: { type: 'list', max: 50, of: { id: { type: 'id', required: true } } }, status: STATUS },
  },
  'tasks.template.save': {
    write: true, perm: 'tasks.manage', area: 'hr',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      ...TASK_FIELDS,
      repeat: { type: 'enum', required: true, values: REPEATS },
      every: { type: 'int', min: 1, max: 365 },
      days: { type: 'list', max: 7, of: { day: { type: 'int', required: true, min: 0, max: 6 } } },
      day_of_month: { type: 'int', min: 1, max: 31 },
      dates: { type: 'list', max: 60, of: { date: { type: 'date', required: true } } },
      start_date: { type: 'date', required: true },
      end_date: { type: 'date' },
      status: { type: 'enum', required: true, values: ['active', 'paused', 'ended'] },
    },
  },
  // ---- Leaving and letters ----
  'separation.list': { perm: 'separation.manage' },
  'separation.mine': {},
  'separation.submit': {
    write: true, area: 'hr',
    schema: {
      staff_id: { type: 'id' },
      kind: { type: 'enum', required: true, values: ['resignation', 'termination', 'end_of_contract', 'retirement', 'other'] },
      notice_date: { type: 'date' },
      last_day: { type: 'date', required: true },
      reason: { type: 'text', required: true, max: 500 },
    },
  },
  'separation.accept': { write: true, perm: 'separation.manage', area: 'hr', schema: { id: { type: 'id', required: true }, last_day: { type: 'date' } } },
  'separation.withdraw': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 200 } } },
  'separation.handover': {
    write: true, perm: 'separation.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true },
      items: {
        type: 'list', required: true, max: 200,
        of: {
          kind: { type: 'enum', required: true, values: ['task', 'template'] }, ref: { type: 'id', required: true },
          to: { type: 'enum', required: true, values: ['person', 'role', 'team', 'hold', 'cancel'] },
          staff_id: { type: 'id' }, role: { type: 'enum', values: ['manager', 'staff'] }, team_id: { type: 'id' }, reason: { type: 'text', max: 200 },
        },
      },
    },
  },
  'separation.settlement': { perm: 'payroll.view', schema: { id: { type: 'id', required: true }, leave_days: LEAVE_DAYS } },
  'separation.confirm': { write: true, perm: 'payroll.manage', area: 'hr', schema: { id: { type: 'id', required: true }, leave_days: LEAVE_DAYS, leave_reason: { type: 'text', max: 300 } } },
  'separation.waive': { write: true, perm: 'separation.manage', area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', max: 300 }, undo: { type: 'bool' } } },
  'separation.adjust': {
    write: true, perm: 'separation.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true },
      adjustments: {
        type: 'list', max: 10,
        of: { label: { type: 'text', required: true, max: 80 }, kind: { type: 'enum', required: true, values: ['add', 'deduct'] }, amount: { type: 'money', required: true }, reason: { type: 'text', max: 300 } },
      },
    },
  },
  'separation.exit_interview': {
    write: true, perm: 'separation.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true }, date: { type: 'date', required: true }, reasons: { type: 'text', max: 1000 }, liked: { type: 'text', max: 1000 },
      improve: { type: 'text', max: 1000 }, would_return: { type: 'enum', values: ['yes', 'maybe', 'no'] },
    },
  },
  'separation.reopen': { write: true, perm: 'payroll.manage', area: 'hr', schema: { id: { type: 'id', required: true }, reason: { type: 'text', required: true, max: 200 } } },
  'separation.complete': { write: true, perm: 'separation.manage', area: 'hr', schema: { id: { type: 'id', required: true } } },
  'letters.list': { perm: 'staff.view', schema: { staff_id: { type: 'id', required: true } } },
  'letters.issue': {
    write: true, area: 'hr',
    schema: { staff_id: { type: 'id', required: true }, kind: { type: 'enum', required: true, values: LETTER_KINDS } },
  },
  'letters.get': { cache: true, schema: { id: { type: 'id', required: true } } },
  'settings.letters': { perm: 'setup.hr' },
  'settings.letters.save': {
    write: true, perm: 'setup.hr', area: 'hr',
    schema: {
      offer: LETTER_TEXT, appointment: LETTER_TEXT, experience: LETTER_TEXT, release: LETTER_TEXT, clearance: LETTER_TEXT,
      conduct: { type: 'text', max: 500 },
    },
  },
  // The shop's details on the letterhead.
  // ---- Announcements, procedures, reviews ----
  'docs.mine': { cache: true },
  'docs.mark': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, ack: { type: 'bool' } } },
  'docs.manage': { schema: { ...PAGED, kind: { type: 'enum', required: true, values: ['announcement', 'procedures'] } } },
  'docs.save': {
    write: true, area: 'hr',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      kind: { type: 'enum', required: true, values: ['announcement', 'jd', 'sop'] },
      title: { type: 'text', required: true, max: 150 },
      body: { type: 'text', required: true, max: 8000 },
      audience: { type: 'enum', required: true, values: ['everyone', 'staff', 'managers', 'people'] },
      staff_ids: { type: 'list', max: 100, of: { id: { type: 'id', required: true } } },
      needs_ack: { type: 'bool' },
      show_until: { type: 'date' },
      status: { type: 'enum', required: true, values: ['active', 'archived'] },
    },
  },
  'reviews.list': {},
  'reviews.start': {
    write: true, perm: 'performance.manage', area: 'hr',
    schema: { staff_id: { type: 'id', required: true }, from: { type: 'date', required: true }, to: { type: 'date', required: true } },
  },
  'reviews.self': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, lines: SCORE_LINES } },
  'reviews.score': {
    write: true, perm: 'performance.manage', area: 'hr',
    schema: { id: { type: 'id', required: true }, version: { type: 'int', min: 1 }, lines: SCORE_LINES, summary: { type: 'text', max: 2000 }, share: { type: 'bool' } },
  },
  'reviews.ack': { write: true, area: 'hr', schema: { id: { type: 'id', required: true }, comment: { type: 'text', max: 1000 } } },
  'staff_records.list': { schema: { staff_id: { type: 'id' } } },
  'staff_records.save': {
    write: true, area: 'hr',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, staff_id: { type: 'id' },
      kind: { type: 'enum', values: ['plan', 'recognition', 'disciplinary', 'note'] },
      date: { type: 'date', required: true }, title: { type: 'text', required: true, max: 120 }, details: { type: 'text', max: 2000 },
      goals: { type: 'list', max: 12, of: { goal: { type: 'text', max: 200 }, by: { type: 'date' }, done: { type: 'bool' } } },
      action: { type: 'enum', values: ['verbal_warning', 'written_warning', 'final_warning', 'suspension', 'other'] },
      status: { type: 'enum', values: ['open', 'closed'] },
    },
  },
  'incidents.list': { perm: 'staff.edit', schema: { ...PAGED, kind: { type: 'enum', values: ['incident', 'complaint'] }, status: { type: 'enum', values: ['open', 'closed'] } } },
  'incidents.save': {
    write: true, perm: 'staff.edit', area: 'hr',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, date: { type: 'date', required: true },
      kind: { type: 'enum', required: true, values: ['incident', 'complaint'] }, title: { type: 'text', required: true, max: 120 },
      details: { type: 'text', max: 2000 }, customer: { type: 'text', max: 120 },
      staff: { type: 'list', max: 20, of: { id: { type: 'id', required: true } } },
      severity: { type: 'enum', required: true, values: ['low', 'medium', 'high'] }, actions: { type: 'text', max: 2000 },
      status: { type: 'enum', values: ['open', 'closed'] },
    },
  },
  'trainings.list': { perm: 'staff.edit', schema: { ...PAGED } },
  'trainings.save': {
    write: true, perm: 'staff.edit', area: 'hr',
    schema: {
      id: { type: 'id' }, version: { type: 'int', min: 1 }, date: { type: 'date', required: true }, title: { type: 'text', required: true, max: 120 },
      trainer: { type: 'text', max: 80 }, note: { type: 'text', max: 2000 },
      attendees: { type: 'list', max: 60, of: { id: { type: 'id', required: true } } },
    },
  },
  'settings.reviews': { perm: 'setup.hr' },
  'settings.reviews.save': {
    write: true, perm: 'setup.hr', area: 'hr',
    schema: { criteria: { type: 'list', max: 12, of: { name: { type: 'text', max: 60 } } }, self_assessment: { type: 'bool' } },
  },
  // ---- Recruitment and onboarding ----
  'applicants.list': { perm: 'recruitment.manage', schema: { ...PAGED, stage: { type: 'enum', values: ['open', 'hired', 'rejected', 'withdrawn'] } } },
  'applicants.save': {
    write: true, perm: 'recruitment.manage', area: 'hr',
    schema: {
      id: { type: 'id' },
      version: { type: 'int', min: 1 },
      name: NAME,
      phone: { type: 'text', max: 20 },
      vacancy_id: { type: 'id' },
      // The job: the vacancy's title when one is chosen.
      position: { type: 'text', max: 60 },
      source: { type: 'text', max: 80 },
      notes: { type: 'text', max: 1000 },
      email: { type: 'email' },
      // Asked when recruiting: on the staff record and the ID card once hired.
      blood_group: BLOOD_GROUP,
      education: { type: 'text', max: 200 },
      experience: { type: 'text', max: 300 },
      current_job: { type: 'text', max: 120 },
      skills: { type: 'text', max: 300 },
      languages: { type: 'text', max: 120 },
      expected_salary: { type: 'money' },
      available_from: { type: 'date' },
    },
  },
  'applicants.stage': {
    write: true, perm: 'recruitment.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true },
      stage: { type: 'enum', required: true, values: ['screening', 'interview', 'reference_check', 'selected', 'approved', 'onboarding', 'rejected', 'withdrawn'] },
      offer_salary: { type: 'money' },
      start_date: { type: 'date' },
      note: { type: 'text', max: 500 },
    },
  },
  'applicants.interview': {
    write: true, perm: 'recruitment.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true },
      at: { type: 'date', required: true },
      mode: { type: 'enum', required: true, values: ['in_person', 'phone', 'video'] },
      interviewers: { type: 'text', max: 200 },
      skills: { type: 'int', required: true, min: 1, max: 5 },
      communication: { type: 'int', required: true, min: 1, max: 5 },
      attitude: { type: 'int', required: true, min: 1, max: 5 },
      recommendation: { type: 'enum', required: true, values: ['hire', 'maybe', 'no'] },
      note: { type: 'text', max: 1000 },
    },
  },
  'applicants.reference': {
    write: true, perm: 'recruitment.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true },
      referee: { type: 'text', required: true, max: 80 },
      relation: { type: 'text', max: 80 },
      phone: { type: 'text', max: 20 },
      outcome: { type: 'enum', required: true, values: ['positive', 'mixed', 'negative', 'no_answer'] },
      note: { type: 'text', max: 1000 },
    },
  },
  'applicants.cv': {
    write: true, perm: 'recruitment.manage', area: 'hr',
    schema: {
      id: { type: 'id', required: true },
      ...FILE_UPLOAD,
      // Whether Gemini may read this CV (rulebook 14.2).
      ai_ok: { type: 'bool' },
    },
  },
  'onboarding.list': { perm: 'recruitment.manage' },
  'settings.onboarding': { perm: 'setup.hr' },
  'settings.onboarding.save': {
    write: true, perm: 'setup.hr', area: 'hr',
    schema: { steps: { type: 'list', max: 20, of: { label: { type: 'text', max: 120 } } } },
  },
});
