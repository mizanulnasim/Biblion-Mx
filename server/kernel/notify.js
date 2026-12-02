// Making a notification (server/modules/notifications.js has the rest).
// Kept apart so any module can tell someone without importing the
// modules that work out approvals.
//
// A person can mute parts of the app (notify.muted); what waits for them
// (high) and urgent alerts always arrive.

import { roleById } from '../../shared/schema/permissions.js';
import { mailQuota, sendMail } from '../platform.js';
import { setting } from './settings.js';
import { text } from './i18n.js';

const ALWAYS = ['high', 'urgent'];

export function notify(db, userId, { area, key = '', text: message, link = '', priority = 'normal' }) {
  if (key && db.all('Notifications').some((n) => n.user_id === userId && n.key === key && !n.done)) return false;
  const user = db.get('Users', userId);
  if (!ALWAYS.includes(priority) && user && setting(db, 'notify.muted', user).includes(area)) return false;
  db.insert('Notifications', { user_id: userId, area, priority, key, text: message, link, read_at: '', done: null, hidden: false, emailed_at: '' });
  return true;
}

// An event for one person, in a part of the app.
export function tell(ctx, userId, area, id, params = {}, link = '') {
  if (!userId || userId === ctx.user.id || !ctx.db.get('Users', userId)) return;
  notify(ctx.db, userId, { area, text: { t: id, p: params }, link });
}

// An urgent system alert: to every active shareholder, and by email at
// once to the owner alert address (notify.owner_email), in the shop's
// starting language. key: made only once.
export function alertOwners(db, { key, id, params = {}, link = '' }) {
  if (db.all('Notifications').some((n) => n.key === key)) return;
  for (const u of db.all('Users').filter((x) => x.status === 'active' && (roleById(x.role_id) || { level: 0 }).level === 3)) {
    notify(db, u.id, { area: 'core', key, priority: 'urgent', text: { t: id, p: params }, link });
  }
  const to = setting(db, 'notify.owner_email');
  const lang = setting(db, 'lang');
  // The alert is already on every shareholder's screen; the email is extra,
  // and the day's email limit being spent must not stop what follows.
  if (to && mailQuota() > 0) sendMail(to, text(lang, 'ntf.alert_subject'), text(lang, id, params));
}
