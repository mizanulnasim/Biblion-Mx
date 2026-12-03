// Attendance: punching in and out from the person's own phone (checked
// against the shop's position) or on a shop punch device (the person types
// their PIN and the device signs the punch), punches kept on a phone while
// offline, manager checks, and corrections.
//
// Everyone works with their own punches and corrections without a
// permission. attendance.view shows everyone's; attendance.manage decides
// checks and corrections. Nobody decides their own, and a manager's are
// decided by a shareholder.

import { forViewer } from '../kernel/overtime.js';
import { page } from '../kernel/paging.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import {
  COUNTED, OFFLINE_AFTER_MS, daySummary, dhakaDate, dhakaIso, dhakaMinutes, distanceM, nextTypes, outsideHours, punchMoment, punchText, timeMinutes,
} from '../../shared/hr/attendance.js';
import { personalSettings, setting } from '../kernel/settings.js';
import { timeText } from '../kernel/i18n.js';
import { tell } from '../kernel/notify.js';
import { newToken, sameHex, signHex } from '../kernel/crypto.js';
import { joinedOn, mayDecideFor, staffOfUser } from './staff.js';
import { planner, tomorrowChoice } from './rota.js';
import { datesBetween } from '../../shared/hr/plan.js';
import { assertMonthOpen } from '../kernel/locks.js';
import { alreadyDecided } from '../kernel/decided.js';

const DAY_MS = 86400000;
const MINUTE_MS = 60000;
// The longest a session may run past midnight and still belong to its day.
const OVERNIGHT_MS = 16 * 3600000;
// A shop device's request for its staff list is good for this long.
const DEVICE_READ_MS = 10 * MINUTE_MS;

const fieldError = (field, code, params = {}) => new AppError('VALIDATION', {}, { [field]: { code, params } });
// A punch's time ("9:02 am") in the words of the person who punched.
const timeSaid = (db, staff, ms) => {
  const m = dhakaMinutes(ms);
  return timeText(personalSettings(db, staff.user_id ? db.get('Users', staff.user_id) : null).lang, `${Math.floor(m / 60)}:${m % 60}`);
};

function attendanceRules(db) {
  const get = (key) => setting(db, key);
  return {
    lat: get('gps.lat'), lng: get('gps.lng'), radius_m: get('gps.radius_m'), max_accuracy_m: get('gps.max_accuracy_m'),
    exception: get('gps.exception'), late_grace: get('attendance.late_grace_min'), early_grace: get('attendance.early_grace_min'),
    incomplete_after: get('attendance.incomplete_after_min'), duplicate_window_sec: get('attendance.duplicate_window_sec'),
    clock_skew_flag_min: get('attendance.clock_skew_flag_min'), offline_max_age_days: get('attendance.offline_max_age_days'),
    offline_auto_validate: get('attendance.offline_auto_validate'),
    shop_open: get('attendance.shop_open'), shop_close: get('attendance.shop_close'),
    flex_mode: get('hours.flex_mode'), breaks_paid: get('breaks.paid'), break_mode: get('breaks.mode'), break_fixed: get('breaks.fixed_minutes'),
    break_after: get('breaks.min_work_for_fixed'), half_day_pct: get('attendance.half_day_pct'), required_basis: get('hours.required_basis'),
  };
}

// A person's own rules, from their designation (rulebook 16.4): its
// flexibility, a flexible start (no late or early), whether lateness
// counts, its planned break, and its required hours (when they decide).
function personRules(db, staff, rules) {
  const d = staff.designation_id ? db.get('Designations', staff.designation_id) : null;
  if (!d) return { flex: 0 };
  return {
    flex: Math.round((d.flex_hours || 0) * 60), flex_start: Boolean(d.flex_start), late_applies: d.late_applies !== false, break_planned: d.break_min || 0,
    required_min: rules.required_basis === 'designation' && d.hours_required ? Math.round(d.hours_required * 60) : 0,
  };
}

const counted = (p) => COUNTED.includes(p.status);
const asMoment = (p) => ({ type: p.type, at: Date.parse(p.at), status: p.status });

// Saves one punch after every check. p: {type, device_ts, lat, lng,
// accuracy, reason}; source: phone or device.
function recordPunch(ctx, staff, p, source, deviceId) {
  const { db } = ctx;
  const rules = attendanceRules(db);
  const now = db.now.getTime();
  const { at, skewMs } = punchMoment(Date.parse(p.device_ts), ctx.clientNow ? Date.parse(ctx.clientNow) : null, now);
  const offline = now - at > OFFLINE_AFTER_MS;
  if (now - at > rules.offline_max_age_days * DAY_MS) throw new AppError('TOO_OLD', { days: rules.offline_max_age_days });
  const mine = db.all('Punches').filter((x) => x.staff_id === staff.id && counted(x));
  // An overnight session belongs to the day it started (rulebook 16.4):
  // a break, back or out after midnight, with yesterday's session still
  // open and nothing punched today, goes with yesterday.
  let date = dhakaDate(at);
  const earlier = mine.filter((x) => Date.parse(x.at) < at).sort((a, b) => (a.at < b.at ? -1 : 1)).pop();
  if (p.type !== 'in' && earlier && earlier.date < date && earlier.type !== 'out' && at - Date.parse(earlier.at) <= OVERNIGHT_MS) date = earlier.date;

  // The same punch sent twice (a double tap, or two phones) is one punch:
  // the person's latest punch, of the same kind, moments apart.
  const twin = mine.reduce((latest, x) => (!latest || x.at > latest.at ? x : latest), null);
  if (twin && twin.type === p.type && Math.abs(Date.parse(twin.at) - at) <= rules.duplicate_window_sec * 1000) {
    return saved(twin.id, { duplicate: true, type: twin.type, at: twin.at, status: twin.status });
  }

  // In, (break, back,) out. A punch kept on a phone is checked instead.
  if (!offline) {
    const day = mine.filter((x) => x.date === date).map(asMoment).sort((a, b) => a.at - b.at);
    const last = day[day.length - 1];
    if (!nextTypes(day).includes(p.type)) {
      if (last && last.type === 'break') throw new AppError('ON_BREAK', { time: timeSaid(db, staff, last.at) });
      if (p.type === 'in') throw new AppError('SEQUENCE', { time: timeSaid(db, staff, last.at) });
      throw new AppError(p.type === 'back' ? 'NOT_ON_BREAK' : 'NOT_IN');
    }
  }

  const flags = [];
  let distance = null;
  if (source === 'phone' && rules.lat !== null && rules.lng !== null) {
    if (p.lat === null || p.lng === null) {
      if (!offline) throw new AppError('LOCATION_REQUIRED');
      flags.push('no_location');
    } else {
      distance = distanceM({ lat: rules.lat, lng: rules.lng }, { lat: p.lat, lng: p.lng });
      const vague = p.accuracy !== null && p.accuracy > rules.max_accuracy_m;
      if (distance > rules.radius_m || vague) {
        flags.push('outside');
        if (!offline && rules.exception === 'block') throw new AppError('OUTSIDE', { distance });
        if (!offline && !p.reason) throw fieldError('reason', vague ? 'val.vague_location' : 'val.outside', { distance, accuracy: p.accuracy || 0 });
      }
    }
  }
  if (offline) flags.push('offline');
  if (Math.abs(skewMs) > rules.clock_skew_flag_min * MINUTE_MS) flags.push('skew');
  // Outside the shop's hours: a manager checks it.
  if (outsideHours(at, rules.shop_open, rules.shop_close)) flags.push('hours');
  // Out straight from a break before the shift's end: a manager checks it.
  if (p.type === 'out') {
    const before = mine.filter((x) => x.date === date && Date.parse(x.at) <= at).sort((a, b) => (a.at < b.at ? -1 : 1));
    const plan = planner(db).plan(staff, date);
    const early = plan.kind === 'work' && plan.end && date === dhakaDate(at) && dhakaMinutes(at) < timeMinutes(plan.end);
    if (before.length && before[before.length - 1].type === 'break' && early) flags.push('break_out');
  }
  const check = ['outside', 'no_location', 'hours', 'break_out'].some((f) => flags.includes(f)) || (offline && !rules.offline_auto_validate);
  const row = db.insert('Punches', {
    staff_id: staff.id, date, type: p.type, at: new Date(at).toISOString(), device_ts: p.device_ts, source, device_id: deviceId || '',
    lat: p.lat, lng: p.lng, accuracy: p.accuracy, distance_m: distance, flags, reason: p.reason || '', status: check ? 'check' : 'ok',
    decided_by: '', decided_at: '', decide_note: '', fix_id: '', entered_by: ctx.user ? ctx.user.id : deviceId,
  });
  // Punched out: tomorrow's shift to choose, when it is still to choose.
  const choose = p.type === 'out' && source === 'phone' ? tomorrowChoice(db, staff) : null;
  return saved(row.id, { duplicate: false, type: row.type, at: row.at, status: row.status, choose_tomorrow: choose });
}

function ownStaff(ctx) {
  const mine = staffOfUser(ctx.db, ctx.user.id);
  if (!mine) throw new AppError('NO_STAFF');
  return mine;
}

const mayDecide = (ctx, staff) => mayDecideFor(ctx, staff, 'attendance.manage');

function punchView(p) {
  return {
    id: p.id, type: p.type, at: p.at, source: p.source, status: p.status, flags: p.flags || [], reason: p.reason,
    distance_m: p.distance_m, decide_note: p.decide_note,
  };
}

// Day summaries of one person for the dates given.
function daysFor(db, staff, dates, p = planner(db)) {
  const shop = attendanceRules(db);
  const rules = { ...shop, ...personRules(db, staff, shop) };
  const now = db.now.getTime();
  const byDate = new Map(dates.map((d) => [d, []]));
  for (const p of db.all('Punches')) if (p.staff_id === staff.id && byDate.has(p.date)) byDate.get(p.date).push(p);
  // Days with a correction still waiting (shown as "correction pending").
  const fixing = new Set(db.all('Attendance_Fixes').filter((f) => f.staff_id === staff.id && f.status === 'waiting').map((f) => f.date));
  return dates.map((date) => {
    const punches = byDate.get(date).sort((a, b) => (a.at < b.at ? -1 : 1));
    const summary = daySummary({ date, plan: p.plan(staff, date), punches: punches.filter(counted).map(asMoment), nowMs: now, rules });
    return { ...summary, correction_pending: fixing.has(date), first_in: summary.first_in && new Date(summary.first_in).toISOString(), last_out: summary.last_out && new Date(summary.last_out).toISOString(), punches: punches.map(punchView) };
  });
}

function monthDates(month, today) {
  const out = [];
  for (let d = new Date(`${month}-01T00:00:00Z`); d.toISOString().slice(0, 7) === month; d = new Date(d.getTime() + DAY_MS)) {
    const date = d.toISOString().slice(0, 10);
    if (date > today) break;
    out.push(date);
  }
  return out.reverse();
}

function staffHeader(s) {
  return { id: s.id, name: s.name, name_bn: s.name_bn, work_start: s.work_start, work_end: s.work_end, days_off: s.days_off || [], pin_set: Boolean(s.pin_hash) };
}

function fixView(db, f) {
  const replaced = f.replaces ? db.get('Punches', f.replaces) : null;
  return {
    id: f.id, staff_id: f.staff_id, date: f.date, type: f.type, time: f.time, reason: f.reason, status: f.status,
    decide_note: f.decide_note, replaces_at: replaced ? replaced.at : '', created_at: f.created_at,
  };
}

// Every correction asked for, a page at a time, newest first; searched by
// person, date, kind, state and reason (rulebook 20.4).
function fixes(ctx, query) {
  const { db } = ctx;
  const names = new Map(db.all('Staff').map((s) => [s.id, s.name]));
  const rows = db.all('Attendance_Fixes').filter((f) => !query.status || f.status === query.status);
  const result = page(rows, query, (f) => `${names.get(f.staff_id) || ''} ${f.date} ${f.type} ${f.status} ${f.reason}`, (f) => `${f.date} ${f.created_at}`);
  return { ...result, items: result.items.map((f) => ({ ...fixView(db, f), staff_name: names.get(f.staff_id) || '' })) };
}

// One person's month of days with totals (also used by payroll).
// input: {month} (a calendar month), or {from, to} (an accounting month).
export function attendanceMonth(db, staff, input) {
  const today = dhakaDate(db.now.getTime());
  const m = input.month || today.slice(0, 7);
  const dates = input.from ? datesBetween(input.from, input.to < today ? input.to : today).reverse() : monthDates(m, today);
  // Only the days employed: none before joining or after the last day.
  const days = daysFor(db, staff, dates.filter((d) => d >= joinedOn(staff) && (!staff.left_on || d <= staff.left_on)));
  const totals = { worked_min: 0, short_min: 0, overtime_min: 0, late_days: 0, absent_days: 0, incomplete_days: 0, leave_days: 0 };
  for (const d of days) {
    totals.worked_min += d.worked_min;
    totals.short_min += d.short_min;
    totals.overtime_min += d.overtime_min;
    if (d.late_min) totals.late_days++;
    if (d.state === 'absent') totals.absent_days++;
    if (d.state === 'incomplete') totals.incomplete_days++;
    if (d.state === 'leave') totals.leave_days++;
  }
  const inRange = (d) => (input.from ? d >= input.from && d <= input.to : d.slice(0, 7) === m);
  const fixes = db.all('Attendance_Fixes').filter((f) => f.staff_id === staff.id && inRange(f.date)).map((f) => fixView(db, f));
  return { staff: staffHeader(staff), month: m, days, totals, fixes };
}

function today(ctx) {
  const { db } = ctx;
  const mine = staffOfUser(db, ctx.user.id);
  if (!mine) return { staff: null };
  const [day] = daysFor(db, mine, [dhakaDate(db.now.getTime())]);
  const todays = day.punches.filter(counted).map((p) => ({ type: p.type, at: Date.parse(p.at) }));
  return { staff: staffHeader(mine), day, next: nextTypes(todays) };
}

export function board(ctx, { date }) {
  const { db } = ctx;
  const day = date || dhakaDate(db.now.getTime());
  const p = planner(db);
  const rows = db.all('Staff').filter((s) => s.status === 'active' && joinedOn(s) <= day)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => ({ staff: staffHeader(s), ...daysFor(db, s, [day], p)[0] }));
  return { date: day, rows };
}

export function waitingChecks(ctx) {
  const { db } = ctx;
  const staff = new Map(db.all('Staff').map((s) => [s.id, s]));
  const allowed = (id) => staff.has(id) && mayDecide(ctx, staff.get(id));
  const name = (id) => staff.get(id).name;
  const punches = db.live('Punches').filter((p) => p.status === 'check' && allowed(p.staff_id))
    .map((p) => ({ ...punchView(p), staff_id: p.staff_id, staff_name: name(p.staff_id), date: p.date }));
  const fixes = db.live('Attendance_Fixes').filter((f) => f.status === 'waiting' && allowed(f.staff_id))
    .map((f) => ({ ...fixView(db, f), staff_name: name(f.staff_id) }));
  return { punches, fixes };
}

function applyFix(ctx, fix) {
  const { db } = ctx;
  if (fix.replaces) {
    const old = db.get('Punches', fix.replaces);
    if (old && counted(old)) db.update('Punches', old, { status: 'replaced' });
  }
  db.insert('Punches', {
    staff_id: fix.staff_id, date: fix.date, type: fix.type, at: dhakaIso(fix.date, fix.time), device_ts: '', source: 'fix', device_id: '',
    lat: null, lng: null, accuracy: null, distance_m: null, flags: [], reason: fix.reason, status: 'ok',
    decided_by: ctx.user.id, decided_at: db.nowIso, decide_note: '', fix_id: fix.id, entered_by: fix.asked_by,
  });
  return db.update('Attendance_Fixes', fix, { status: 'approved', decided_by: ctx.user.id, decided_at: db.nowIso });
}

// A correction: the person's own (waits for a manager, or a shareholder for
// a manager; a shareholder's own is final), or one a manager adds for
// someone else (final when they may decide it).
function askFix(ctx, input) {
  const { db } = ctx;
  assertMonthOpen(ctx.db, input.date, 'date');
  const own = staffOfUser(db, ctx.user.id);
  const staff = input.staff_id ? db.get('Staff', input.staff_id) : own;
  if (!staff) throw new AppError(input.staff_id ? 'NOT_FOUND' : 'NO_STAFF');
  const forSelf = own && staff.id === own.id;
  if (!forSelf && !ctx.can('attendance.manage')) throw new AppError('FORBIDDEN');
  if (input.date > dhakaDate(db.now.getTime())) throw fieldError('date', 'val.not_future');
  if (input.replaces) {
    const old = db.get('Punches', input.replaces);
    if (!old || old.staff_id !== staff.id || old.date !== input.date || !counted(old)) throw fieldError('replaces', 'val.not_found');
  }
  const fix = db.insert('Attendance_Fixes', {
    staff_id: staff.id, date: input.date, type: input.type, time: input.time, replaces: input.replaces || '', reason: input.reason,
    status: 'waiting', decided_by: '', decided_at: '', decide_note: '', asked_by: ctx.user.id,
  });
  const final = forSelf ? ctx.level === 3 : mayDecide(ctx, staff);
  if (final) applyFix(ctx, fix);
  return saved(fix.id, { final });
}

function decide(ctx, { kind, id, decision, note }) {
  const { db } = ctx;
  const row = db.get(kind === 'punch' ? 'Punches' : 'Attendance_Fixes', id);
  if (!row) throw new AppError('NOT_FOUND');
  assertMonthOpen(db, row.date, 'id');
  if (row.status !== (kind === 'punch' ? 'check' : 'waiting')) throw alreadyDecided(ctx, row);
  const staff = db.get('Staff', row.staff_id);
  if (staff.user_id === ctx.user.id) throw new AppError('OWN_ENTRY');
  if (!mayDecide(ctx, staff)) throw new AppError('FORBIDDEN');
  if (decision === 'reject' && !note) throw fieldError('note', 'val.required');
  if (note) db.setReason(note);
  const stamp = { decided_by: ctx.user.id, decided_at: db.nowIso, decide_note: note || '' };
  if (kind === 'punch') db.update('Punches', row, { ...stamp, status: decision === 'accept' ? 'ok' : 'rejected' });
  else if (decision === 'accept') applyFix(ctx, db.update('Attendance_Fixes', row, stamp));
  else db.update('Attendance_Fixes', row, { ...stamp, status: 'declined' });
  const message = kind === 'punch' ? (decision === 'accept' ? 'msg.punch_accepted' : 'msg.punch_rejected') : (decision === 'accept' ? 'msg.fix_approved' : 'msg.fix_declined');
  tell(ctx, staff.user_id, 'hr', message, { date: { d: row.date }, note: note || '' }, '/me/attendance');
  return saved(row.id);
}

function withdrawFix(ctx, { id }) {
  const { db } = ctx;
  const fix = db.get('Attendance_Fixes', id);
  if (!fix || fix.asked_by !== ctx.user.id) throw new AppError('NOT_FOUND');
  if (fix.status !== 'waiting') throw new AppError('CONFLICT', { by: '' });
  db.update('Attendance_Fixes', fix, { status: 'withdrawn' });
  return saved(fix.id);
}

// ---- Shop punch devices -----------------------------------------------------

// The shop's punch device works only when a shareholder has turned it on.
const devicesOn = (db) => setting(db, 'attendance.device_enabled');

function register(ctx, { name }) {
  if (!devicesOn(ctx.db)) throw new AppError('DEVICE_OFF');
  const secret = newToken();
  const row = ctx.db.insert('Punch_Devices', { name, secret, status: 'active' });
  // The only time the secret leaves the server. This reply is never stored.
  return saved(row.id, { device_id: row.id, name, secret });
}

// Each device with the time of the last punch made on it.
function devices(ctx) {
  const last = new Map();
  for (const p of ctx.db.all('Punches')) if (p.device_id && (!last.has(p.device_id) || p.at > last.get(p.device_id))) last.set(p.device_id, p.at);
  return { items: ctx.db.all('Punch_Devices').map((d) => ({ id: d.id, version: d.version, name: d.name, status: d.status, last_punch_at: last.get(d.id) || '', created_at: d.created_at })) };
}

function saveDevice(ctx, input) {
  const row = ctx.db.get('Punch_Devices', input.id);
  if (!row) throw new AppError('NOT_FOUND');
  ctx.db.update('Punch_Devices', row, { name: input.name, status: input.status }, input.version);
  return saved(row.id);
}

function activeDevice(db, id) {
  const dev = db.get('Punch_Devices', id);
  // No key (a restored backup leaves them out): the device is set up again.
  if (!devicesOn(db) || !dev || dev.status !== 'active' || !dev.secret) throw new AppError('DEVICE');
  return dev;
}

// What a shop device shows: everyone with a PIN, and each one's next punch.
// The salt lets the device turn a typed PIN into the signing key; the PIN
// itself, and its hash, never leave the server.
function deviceStaff(ctx, { device_id, ts, sig }) {
  const { db } = ctx;
  const dev = activeDevice(db, device_id);
  if (Math.abs(Date.parse(ts) - db.now.getTime()) > DEVICE_READ_MS || !sameHex(sig, signHex(`${device_id}|${ts}`, dev.secret))) throw new AppError('DEVICE');
  const today = dhakaDate(db.now.getTime());
  const punches = db.all('Punches').filter((p) => p.date === today && counted(p));
  const staff = db.all('Staff').filter((s) => s.status === 'active' && s.pin_hash).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({
    id: s.id, name: s.name, name_bn: s.name_bn, pin_salt: s.pin_salt, pin_iter: s.pin_iter,
    next: nextTypes(punches.filter((p) => p.staff_id === s.id).map((p) => ({ type: p.type, at: Date.parse(p.at) }))),
  }));
  return { device: { id: dev.id, name: dev.name }, staff };
}

function deviceRemoved(ctx, { device_id, ts, sig, reason, label, punch_id }) {
  const { db } = ctx;
  const dev = activeDevice(db, device_id);
  if (Math.abs(Date.parse(ts) - db.now.getTime()) > DEVICE_READ_MS || !sameHex(sig, signHex(`${device_id}|${ts}|${punch_id || ''}|${reason}`, dev.secret))) throw new AppError('DEVICE');
  db.setActor({ id: dev.id, display_name: dev.name });
  const row = db.insert('Audit_Log', {
    user_id: dev.id, user_name: dev.name, action: 'saved.removed', table_name: '', record_id: punch_id || '',
    before: null, after: { label: label || '', action: 'attendance.device.punch' }, reason, op_id: '',
  });
  return saved(row.id);
}

function devicePunch(ctx, input) {
  const { db } = ctx;
  const dev = activeDevice(db, input.device_id);
  db.setActor({ id: dev.id, display_name: dev.name });
  const staff = db.get('Staff', input.staff_id);
  if (!staff || staff.status !== 'active' || !staff.pin_hash) throw new AppError('NOT_FOUND');
  if (staff.pin_locked_until && staff.pin_locked_until > db.nowIso) {
    throw new AppError('PIN_LOCKED', { minutes: Math.ceil((Date.parse(staff.pin_locked_until) - db.now.getTime()) / MINUTE_MS) });
  }
  // Signed with the device's secret and the key made from the person's PIN.
  const expected = signHex(punchText(input), `${dev.secret}${staff.pin_hash}`);
  if (!sameHex(input.sig, expected)) {
    const failed = (staff.pin_failed || 0) + 1;
    const lock = failed >= setting(db, 'auth.max_failed');
    db.update('Staff', staff, {
      pin_failed: lock ? 0 : failed,
      pin_locked_until: lock ? new Date(db.now.getTime() + setting(db, 'auth.lock_minutes') * MINUTE_MS).toISOString() : '',
    });
    db.commit();
    throw new AppError('PIN_WRONG');
  }
  if (staff.pin_failed) db.update('Staff', staff, { pin_failed: 0 });
  return recordPunch(ctx, staff, { ...input, reason: '' }, 'device', dev.id);
}

export const ATTENDANCE_HANDLERS = {
  'attendance.fixes': fixes,
  'attendance.punch': (ctx, input) => recordPunch(ctx, ownStaff(ctx), input, 'phone', ''),
  'attendance.today': (ctx) => forViewer(ctx, today(ctx)),
  'attendance.mine': (ctx, input) => forViewer(ctx, attendanceMonth(ctx.db, ownStaff(ctx), input)),
  'attendance.staff': (ctx, input) => {
    const staff = ctx.db.get('Staff', input.staff_id);
    if (!staff) throw new AppError('NOT_FOUND');
    return forViewer(ctx, attendanceMonth(ctx.db, staff, input));
  },
  'attendance.board': (ctx, input) => forViewer(ctx, board(ctx, input)),
  'attendance.checks': waitingChecks,
  'attendance.fix': askFix,
  'attendance.fix.withdraw': withdrawFix,
  'attendance.decide': decide,
  'attendance.device.register': register,
  'attendance.devices': devices,
  'attendance.device.save': saveDevice,
  'attendance.device.staff': deviceStaff,
  'attendance.device.punch': devicePunch,
  'attendance.device.removed': deviceRemoved,
};
