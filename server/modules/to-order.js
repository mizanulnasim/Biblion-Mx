// What to order today, from the forecasts: café items whose stock won't
// last past the time an order takes to arrive, and book titles likewise.
// For the Dashboard and Home; each person sees the parts they can order.

import { forecastSummary } from './cafe-forecast.js';
import { onHand } from './cafe.js';
import { titlesToOrder } from './books.js';

export function toOrder(ctx) {
  const { db } = ctx;
  const today = new Date(db.now.getTime() + 6 * 3600000).toISOString().slice(0, 10);
  const cafe = ctx.can('cafe.order') ? db.all('Cafe_Items').filter((i) => i.status === 'active').map((i) => {
    const stock = onHand(db, i.id);
    const f = forecastSummary(db, i, stock);
    return f && f.order_by <= today ? { id: i.id, name: i.name, unit: i.unit, on_hand: stock, ...f } : null;
  }).filter(Boolean).sort((a, b) => a.lasts - b.lasts) : [];
  return { cafe, books: ctx.can('books.requisition') ? titlesToOrder(db, today) : [] };
}
