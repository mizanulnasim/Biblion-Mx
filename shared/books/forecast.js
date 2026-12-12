// A title's sales forecast (rulebook M70): Croston's method on its last 12
// weeks of copies sold, good for books that sell now and then. A title
// needs at least 4 weeks since its first sale to be forecast; before that
// a requisition replaces what sold.

const WEEKS = 12;
const MIN_WEEKS = 4;
const ALPHA = 0.1;
const DAY_MS = 86400000;
// Copies are ordered to arrive in LEAD days and last COVER days after that.
export const LEAD_DAYS = 7;
const COVER_DAYS = 30;

const dayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);

// Copies sold each week, oldest first, the last week ending on `today`.
// sales: [{date, qty}] (qty positive).
export function weeklySales(sales, today, weeks = WEEKS) {
  const end = dayNumber(today);
  const out = new Array(weeks).fill(0);
  for (const s of sales) {
    const back = Math.floor((end - dayNumber(s.date)) / 7);
    if (back >= 0 && back < weeks) out[weeks - 1 - back] += s.qty;
  }
  return out;
}

// Croston: smooths the size of a week's sales and the weeks between them,
// starting from their averages; the forecast is copies a week. 0 when
// nothing sold.
export function croston(series, alpha = ALPHA) {
  const selling = series.filter(Boolean);
  if (!selling.length) return 0;
  let size = selling.reduce((a, b) => a + b, 0) / selling.length;
  let gap = series.length / selling.length;
  let since = 0;
  for (const qty of series) {
    since++;
    if (!qty) continue;
    size += alpha * (qty - size);
    gap += alpha * (since - gap);
    since = 0;
  }
  return size / gap;
}

// A title's forecast on `today`, or null when it hasn't sold for 4 weeks yet.
export function forecast(sales, today) {
  if (!sales.length) return null;
  const first = sales.reduce((min, s) => (s.date < min ? s.date : min), today);
  const days = dayNumber(today) - dayNumber(first);
  if (days < MIN_WEEKS * 7) return null;
  // Only the weeks since it first sold.
  return croston(weeklySales(sales, today, Math.min(WEEKS, Math.floor(days / 7) + 1)));
}

// Copies to order: enough for the lead and cover days, less what is in
// stock and still expected.
export function toOrder(weekly, onHand, expected) {
  return Math.max(0, Math.ceil((weekly / 7) * (LEAD_DAYS + COVER_DAYS) - Math.max(0, onHand) - expected));
}

// A title's selling speed in words that read well at any speed: copies a
// week, or one every so many weeks.
export function sellRate(weekly) {
  if (!(weekly > 0)) return null;
  return weekly >= 1 ? { t: 'books.rate_week', p: { weekly: Math.round(weekly * 10) / 10 } } : { t: 'books.rate_every', p: { weeks: Math.round(1 / weekly) } };
}
