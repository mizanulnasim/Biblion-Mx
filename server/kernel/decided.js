// A second decision on something already decided is refused, saying who
// decided it and when (rulebook 3.5), in the person's language.

import { AppError } from '../../shared/contract/errors.js';
import { whenText } from './i18n.js';
import { personalSettings } from './settings.js';

export function alreadyDecided(ctx, row, by = 'decided_by', at = 'decided_at') {
  const user = row[by] ? ctx.db.get('Users', row[by]) : null;
  if (!user || !row[at]) return new AppError('CONFLICT', { by: '' });
  return new AppError('ALREADY_DECIDED', { name: user.display_name, at: whenText(personalSettings(ctx.db, ctx.user).lang, row[at]) });
}
