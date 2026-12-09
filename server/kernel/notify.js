// Making a notification (server/modules/notifications.js has the rest).
// Kept apart so any module can tell someone without importing the
// modules that work out approvals.
//
// A person can mute parts of the app (notify.muted); what waits for them
// (high) and urgent alerts always arrive.

import { roleById } from '../../shared/schema/permissions.js';
import { queueMail } from './mail.js';
import { setting } from './settings.js';
import { messageText, text } from './i18n.js';

const ALWAYS = ['high', 'urgent'];

// key: made once for this person. Raised again while still unread, the
// one there takes the new words and time instead of a second being added.
// series: the start of the keys of one repeating reminder (a new key each
// day); the unread one of the series is replaced the same way.
export function notify(db, userId, { area, key = '', series = '', text: message, link = '', priority = 'normal' }) {
  const open = key ? db.all('Notifications').filter((n) => n.user_id === userId && !n.done && (n.key === key || (series && n.key.startsWith(series)))) : [];
  const unread = open.find((n) => !n.read_at && !n.hidden);
  const same = open.some((n) => n.key === key);
  if (unread && (!same || unread.key === key)) {
    if (unread.key !== key || JSON.stringify(unread.text) !== JSON.stringify(message)) {
      db.update('Notifications', unread, { key, text: message, link, priority, created_at: db.nowIso, emailed_at: '' });
    }
    return false;
  }
  if (same) return false;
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
  // The alert is already on every shareholder's screen; the email is extra:
  // with the day's email allowance spent it waits in the outbox.
  if (to) queueMail(db, 'operational', { to, subject: text(lang, 'ntf.alert_subject'), body: messageText(lang, { t: id, p: params }) });
}
