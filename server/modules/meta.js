// What the app needs to draw itself for the signed-in person, and their
// personal settings.

import { saved } from '../../shared/contract/reply.js';
import { AppError } from '../../shared/contract/errors.js';
import { CONTRACT } from '../../shared/contract/actions.js';
import { effectivePermissions, roleById } from '../../shared/schema/permissions.js';
import { personalSettings, setting } from '../kernel/settings.js';
import { staffOfUser } from './staff.js';

// The shop's details, for the letterhead (in Bangla too, for what is
// printed in Bangla).
const SHOP_KEYS = Object.freeze({ name: 'shop.name', name_bn: 'shop.name_bn', tagline: 'shop.tagline', tagline_bn: 'shop.tagline_bn', address: 'shop.address', address_bn: 'shop.address_bn', phone: 'shop.phone', email: 'shop.email', colour: 'shop.colour' });

export function shopDetails(db) {
  const out = {};
  for (const [name, key] of Object.entries(SHOP_KEYS)) out[name] = setting(db, key);
  return out;
}

// staff: the person's own staff record, if they have one (for punching);
// shop: the shop's details, for the letterhead.
export function metaFor(user, db) {
  const role = roleById(user.role_id);
  const staff = staffOfUser(db, user.id);
  return {
    contract: CONTRACT,
    user: {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      role_id: user.role_id,
      level: role ? role.level : 0,
      must_change: Boolean(user.must_change),
    },
    staff: staff ? { id: staff.id, name: staff.name } : null,
    permissions: effectivePermissions(user),
    settings: personalSettings(db, user),
    shop: shopDetails(db),
  };
}

function saveSettings(ctx, input) {
  const next = { ...(ctx.user.settings || {}) };
  for (const key of Object.keys(input)) if (input[key] !== null) next[key] = input[key];
  const user = ctx.db.update('Users', ctx.user, { settings: next });
  return saved(user.id, metaFor(user, ctx.db));
}

// Email on or off and the address, the muted parts of the app, and how
// many hours before a task is due to be reminded (left as they are when
// not given).
function saveNotify(ctx, { email, enabled, muted, remind_hours: hours }) {
  if (enabled && !email) throw new AppError('VALIDATION', {}, { email: { code: 'val.required', params: {} } });
  const mine = { 'notify.email': email || '', 'notify.email_enabled': enabled };
  if (muted) mine['notify.muted'] = muted;
  if (hours !== null) mine['tasks.remind_hours'] = hours;
  const user = ctx.db.update('Users', ctx.user, { settings: { ...(ctx.user.settings || {}), ...mine } });
  return saved(user.id, metaFor(user, ctx.db));
}

export const META_HANDLERS = {
  'meta.get': (ctx) => metaFor(ctx.user, ctx.db),
  'me.settings': saveSettings,
  'me.notify': saveNotify,
};
