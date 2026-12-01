import { AppError } from '../../shared/contract/errors.js';

// Opening figures are as at the evening before the start date. They can be
// corrected, with the password, until the first month is closed; then they
// lock (closed figures rest on them). A new record's opening figure needs no
// password, but is refused once locked too.
export function openingFigure(ctx, field, isNew = false) {
  if (ctx.db.all('Month_Closings').some((c) => c.status === 'closed')) throw new AppError('VALIDATION', {}, { [field]: { code: 'val.opening_locked', params: {} } });
  if (!isNew) ctx.confirm();
}
