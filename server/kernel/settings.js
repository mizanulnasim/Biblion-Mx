// Settings: the starting values in shared/schema/settings.js, overridden by
// rows in the Settings table, and for a personal setting by the person's
// own value (kept on their sign-in).

import { BUSINESS_DEFAULTS, PERSONAL_KEYS, SETTINGS } from '../../shared/schema/settings.js';
import { APPROVAL_RULES } from '../../shared/rules/approval.js';

// user: whose own value counts, for a personal setting.
export function setting(db, key, user) {
  const own = user && SETTINGS[key].personal && user.settings ? user.settings[key] : undefined;
  if (own !== undefined) return own;
  const row = db.findOne('Settings', 'key', key);
  return row ? row.value : BUSINESS_DEFAULTS[key];
}

// The accounting month's start day, with its history when it was changed
// after months were closed (shared/hr/pay.js periodOf).
const MONTH_STARTS = 'accounting.month_starts';
export function monthStarts(db) {
  const row = db.findOne('Settings', 'key', MONTH_STARTS);
  return row && row.value.length ? row.value : setting(db, 'accounting.month_start_day');
}

// A new start day counts for the months after `after` ('' for all months:
// nothing is closed yet, so the history is dropped).
export function monthStartsWith(db, day, after) {
  const now = monthStarts(db);
  const history = typeof now === 'number' ? [{ after: '', day: now }] : now;
  return after ? [...history.filter((s) => s.after < after), { after, day }] : [];
}

export function saveMonthStart(db, day, after) {
  const value = monthStartsWith(db, day, after);
  const row = db.findOne('Settings', 'key', MONTH_STARTS);
  if (row) db.update('Settings', row, { value });
  else if (value.length) db.insert('Settings', { key: MONTH_STARTS, value });
}

export function saveSetting(db, key, value) {
  const row = db.findOne('Settings', 'key', key);
  if (!row) db.insert('Settings', { key, value });
  else if (row.value !== value) db.update('Settings', row, { value });
}

// Every personal setting as it applies to one person.
export function personalSettings(db, user) {
  const out = {};
  for (const key of PERSONAL_KEYS) out[key] = setting(db, key, user);
  return out;
}

export function approvalSettings(db) {
  const rules = {};
  const other = setting(db, 'approve.rule.other');
  for (const rule of APPROVAL_RULES) {
    const value = setting(db, `approve.rule.${rule}`);
    rules[rule] = value === 'same' ? other : value;
  }
  return { limit: setting(db, 'approve.money_limit'), rules };
}
