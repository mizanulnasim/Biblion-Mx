// Sign-in, sign-out, password change and session lookup.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { KDF_ITERATIONS, hashPassword, newSalt, newToken, sameHex, tokenHash } from '../kernel/crypto.js';
import { setting } from '../kernel/settings.js';
import { uuid } from '../platform.js';
import { mailNow } from '../kernel/mail.js';
import { text } from '../kernel/i18n.js';
import { roleById } from '../../shared/schema/permissions.js';
import { metaFor } from './meta.js';
import { setOwnPin } from './staff.js';

const DAY_MS = 86400000;
const MINUTE_MS = 60000;
const HOUR_MS = 3600000;
const CODE_MINUTES = 15;
const CODE_TRIES = 5;

export function passwordFields(password) {
  const salt = newSalt();
  return { pass_hash: hashPassword(password, salt, KDF_ITERATIONS), kdf_salt: salt, kdf_iter: KDF_ITERATIONS };
}

export function passwordMatches(user, password) {
  return sameHex(hashPassword(password, user.kdf_salt, user.kdf_iter), user.pass_hash);
}

// Returns the signed-in user for a token, or null.
export function resolveSession(db, token) {
  if (typeof token !== 'string' || token.length < 32) return null;
  const session = db.findOne('Sessions', 'token_hash', tokenHash(token));
  if (!session || session.revoked || session.expires_at <= db.nowIso) return null;
  const user = db.get('Users', session.user_id);
  if (!user || user.status !== 'active') return null;
  // When it was last used, to the hour (Active sign-ins).
  if (!session.last_used_at || db.now.getTime() - Date.parse(session.last_used_at) >= HOUR_MS) {
    return { user, session: db.update('Sessions', session, { last_used_at: db.nowIso }) };
  }
  return { user, session };
}

const isOwner = (user) => (roleById(user.role_id) || { level: 0 }).level === 3;

// Owners confirm a new device with a code sent to their email (their own,
// else the owner alert address). Without either, nothing can be sent, so
// none is asked. Returns when the device may sign in; throws DEVICE_CODE
// after sending a code, or when the code given is wrong.
function confirmDevice(ctx, user, deviceHash, code) {
  const { db } = ctx;
  const trusted = db.all('Trusted_Devices').some((d) => d.user_id === user.id && d.device_hash === deviceHash && !d.revoked && d.expires_at > db.nowIso);
  if (trusted) return;
  const to = setting(db, 'notify.email', user) || setting(db, 'notify.owner_email');
  if (!to) return;
  const waiting = db.all('Device_Codes').filter((c) => c.user_id === user.id && c.device_hash === deviceHash && !c.used && c.expires_at > db.nowIso && c.tries < CODE_TRIES).pop();
  const masked = to.replace(/^(.)[^@]*/, '$1…');
  if (code && waiting) {
    if (sameHex(tokenHash(code), waiting.code_hash)) {
      db.update('Device_Codes', waiting, { used: true });
      db.insert('Trusted_Devices', { user_id: user.id, device_hash: deviceHash, expires_at: new Date(db.now.getTime() + setting(db, 'auth.session_days') * DAY_MS).toISOString(), revoked: false });
      return;
    }
    db.update('Device_Codes', waiting, { tries: waiting.tries + 1 });
    db.commit();
    throw new AppError('DEVICE_CODE', { to: masked, wrong: 1 });
  }
  // A fresh code (six digits).
  const fresh = String(parseInt(uuid().replace(/-/g, '').slice(0, 12), 16) % 1000000).padStart(6, '0');
  const lang = setting(db, 'lang', user);
  // A code goes at once or not at all (it lasts minutes): with the day's
  // email allowance spent, the sign-in says so plainly.
  if (mailNow('code', { to, subject: text(lang, 'auth.code_subject'), body: text(lang, 'auth.code_body', { code: fresh, minutes: CODE_MINUTES }) }) !== 'sent') throw new AppError('MAIL_LIMIT');
  if (waiting) db.update('Device_Codes', waiting, { used: true });
  db.insert('Device_Codes', { user_id: user.id, device_hash: deviceHash, code_hash: tokenHash(fresh), expires_at: new Date(db.now.getTime() + CODE_MINUTES * MINUTE_MS).toISOString(), tries: 0, used: false });
  db.commit();
  throw new AppError('DEVICE_CODE', { to: masked, wrong: 0 });
}

function login(ctx, input) {
  const { db } = ctx;
  const user = db.findOne('Users', 'username', input.username);
  if (!user || user.status !== 'active') throw new AppError('AUTH_FAILED');
  db.setActor(user);
  if (user.locked_until && user.locked_until > db.nowIso) {
    const minutes = Math.ceil((Date.parse(user.locked_until) - db.now.getTime()) / MINUTE_MS);
    throw new AppError('LOCKED_OUT', { minutes });
  }
  if (!passwordMatches(user, input.password)) {
    const failed = (user.failed_attempts || 0) + 1;
    const lock = failed >= setting(db, 'auth.max_failed');
    db.update('Users', user, {
      failed_attempts: lock ? 0 : failed,
      locked_until: lock ? new Date(db.now.getTime() + setting(db, 'auth.lock_minutes') * MINUTE_MS).toISOString() : '',
    });
    db.commit();
    throw new AppError('AUTH_FAILED');
  }
  const deviceHash = input.device_id ? tokenHash(input.device_id) : '';
  if (isOwner(user)) confirmDevice(ctx, user, deviceHash, input.code);
  const current = db.update('Users', user, { failed_attempts: 0, locked_until: '', last_login_at: db.nowIso });
  const token = newToken();
  db.insert('Sessions', {
    user_id: user.id,
    token_hash: tokenHash(token),
    expires_at: new Date(db.now.getTime() + setting(db, 'auth.session_days') * DAY_MS).toISOString(),
    revoked: false,
    device: input.device || '',
    device_hash: deviceHash,
    last_used_at: db.nowIso,
  });
  return saved(user.id, { token, meta: metaFor(current, db) });
}

// Ending a sign-in also forgets the device: an owner's next sign-in there
// asks for a code again.
function end(db, session) {
  db.update('Sessions', session, { revoked: true });
  for (const d of db.all('Trusted_Devices').filter((x) => x.user_id === session.user_id && session.device_hash && x.device_hash === session.device_hash && !x.revoked)) {
    db.update('Trusted_Devices', d, { revoked: true });
  }
}

function logout(ctx) {
  end(ctx.db, ctx.session);
  return saved(ctx.session.id);
}

const live = (db, s) => !s.revoked && s.expires_at > db.nowIso;

// Where a person is signed in: their own, or (owners) anyone's.
function listSessions(ctx, { user_id: userId }) {
  const { db } = ctx;
  const who = userId || ctx.user.id;
  if (who !== ctx.user.id && ctx.level < 3) throw new AppError('FORBIDDEN');
  return db.all('Sessions').filter((s) => s.user_id === who && live(db, s))
    .sort((a, b) => ((a.last_used_at || a.created_at) < (b.last_used_at || b.created_at) ? 1 : -1))
    .map((s) => ({ id: s.id, device: s.device, signed_in: s.created_at, last_used: s.last_used_at || s.created_at, current: s.id === ctx.session.id }));
}

// Signing out another device: one's own, or (owners) anyone's.
function endSession(ctx, { id }) {
  const { db } = ctx;
  const s = db.get('Sessions', id);
  if (!s || !live(db, s)) throw new AppError('NOT_FOUND');
  if (s.user_id !== ctx.user.id && ctx.level < 3) throw new AppError('FORBIDDEN');
  end(db, s);
  return saved(s.id);
}

function changePassword(ctx, input) {
  if (!passwordMatches(ctx.user, input.current)) {
    throw new AppError('VALIDATION', {}, { current: { code: 'val.wrong_password', params: {} } });
  }
  ctx.db.update('Users', ctx.user, passwordFields(input.next));
  return saved(ctx.user.id);
}

// A temporary password replaced by the person's own (needs no
// permission), with their punch PIN if they have a staff record.
function firstPassword(ctx, { next, pin }) {
  const { db } = ctx;
  if (!ctx.user.must_change) throw new AppError('CONFLICT', { by: '' });
  if (passwordMatches(ctx.user, next)) throw new AppError('VALIDATION', {}, { next: { code: 'val.same_password', params: {} } });
  db.update('Users', ctx.user, { ...passwordFields(next), must_change: false });
  if (pin) setOwnPin(ctx, pin);
  return saved(ctx.user.id);
}

export const AUTH_HANDLERS = {
  'auth.first_password': firstPassword,
  'auth.login': login,
  'auth.logout': logout,
  'auth.password': changePassword,
  'sessions.list': listSessions,
  'sessions.end': endSession,
};
