// The one month lock (rulebook 4.4): a closed accounting month locks its
// days everywhere (money, books, café, HR, tasks); it is reopened, with a
// reason, to change them. Kept apart from the modules so any can use it.

import { AppError } from '../../shared/contract/errors.js';

export function isMonthClosed(db, date) {
  return db.all('Month_Closings').some((c) => c.status === 'closed' && c.figures.period_from <= date && c.figures.period_to >= date);
}

// Nothing dated in a closed month is entered, changed or decided.
export function assertMonthOpen(db, dates, field) {
  for (const date of [].concat(dates).filter(Boolean)) {
    if (isMonthClosed(db, date)) throw new AppError('VALIDATION', {}, { [field]: { code: 'val.month_locked', params: { date } } });
  }
}
