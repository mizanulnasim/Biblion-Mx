// Café ordering arithmetic. Pure, so it is tested on its own.

const DAY_MS = 86400000;
const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

// What was used between two counts: the earlier count, plus what came in,
// less waste, expiry and the later count.
export function usedBetween(prevCounted, received, wasted, expired, counted) {
  return Math.max(0, prevCounted + received - wasted - expired - counted);
}

// How many days an order buys for: a number of days, the item's own
// default ('item'), or 'auto' (its shelf life, up to a month). Never more
// than the item's shelf life.
export function coverDays(item, choice) {
  let cover;
  if (choice === 'item') cover = item.cover_days || 14;
  else if (choice === 'auto') cover = item.shelf_life_days ? Math.min(item.shelf_life_days, 30) : 30;
  else cover = Number(choice);
  return item.shelf_life_days ? Math.min(cover, item.shelf_life_days) : cover;
}

// ---- The café forecast (rulebook 11.4): statistics, not AI ------------------

const HALF_LIFE = 14;
// How many spreads of daily use to keep as safety stock, by service level (%).
export const SERVICE_Z = { 80: 0.84, 85: 1.04, 90: 1.28, 95: 1.64, 98: 2.05, 99: 2.33 };
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const addDay = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const r2 = (n) => Math.round(n * 100) / 100;

// Use per day, recent periods counting more (half the weight every 14
// days); a count where the item had run out (counted 0) is left out, as its
// use was cut short. Also the spread of daily use and how many periods.
// counts: [{date, used, days, counted}].
export function weightedUse(counts, today, window) {
  const recent = counts.filter((c) => c.days > 0 && c.counted !== 0 && days(c.date, today) < window);
  let used = 0;
  let weight = 0;
  for (const c of recent) {
    const w = 0.5 ** (days(c.date, today) / HALF_LIFE);
    used += w * c.used;
    weight += w * c.days;
  }
  const rates = recent.map((c) => c.used / c.days);
  const mean = rates.reduce((s, x) => s + x, 0) / (rates.length || 1);
  const sd = rates.length > 1 ? Math.sqrt(rates.reduce((s, x) => s + (x - mean) ** 2, 0) / (rates.length - 1)) : 0;
  return { daily: weight ? used / weight : 0, sd, periods: recent.length, covered: recent.reduce((s, c) => s + c.days, 0) };
}

// Each weekday's use against the average (0 Sunday … 6 Saturday), from
// one-day counts. Slow sellers make chance patterns (one piece happened to
// go on a Tuesday), so each weekday leans towards the average as if 6 more
// units had gone at the average rate (little effect on a busy item), and a
// weekday with fewer than 3 units used stays within 0.8–1.19 (never
// "busier", never near nothing).
const PRIOR_UNITS = 6;
const MIN_UNITS = 3;
export function weekdayFactors(counts, today, window) {
  const one = counts.filter((c) => c.days === 1 && c.counted !== 0 && days(c.date, today) < window);
  const avg = one.reduce((s, c) => s + c.used, 0) / (one.length || 1);
  return Array.from({ length: 7 }, (_, wd) => {
    const mine = one.filter((c) => weekday(c.date) === wd);
    if (!avg || mine.length < 2) return 1;
    const used = mine.reduce((s, c) => s + c.used, 0);
    const factor = (used + PRIOR_UNITS) / (mine.length * avg + PRIOR_UNITS);
    return r2(used >= MIN_UNITS ? factor : Math.min(1.19, Math.max(0.8, factor)));
  });
}

// How fast something goes, in words that read well at any speed: so much
// a day, a week, or one every so many days.
export function useRate(daily, unit) {
  if (daily >= 1) return { t: 'cafe.why.use', p: { daily: r2(daily), unit } };
  if (daily * 7 >= 1) return { t: 'cafe.why.use_week', p: { weekly: Math.round(daily * 70) / 10, unit } };
  // Counted, but none used lately.
  if (!(daily > 0)) return { t: 'cafe.why.unused', p: {} };
  return { t: 'cafe.why.use_every', p: { days: Math.round(1 / daily), unit } };
}

// Use over `n` days from `start`, by weekday and planned events.
// eventFactor(date): 1, or more on an event's days.
function useOver(daily, factors, start, n, eventFactor = () => 1) {
  let total = 0;
  for (let k = 0; k < n; k++) {
    const date = addDay(start, k);
    total += daily * factors[weekday(date)] * eventFactor(date);
  }
  return total;
}

// A stock item's quantity to order, and why (each part a message):
//   f: {daily, sd, periods, factors} or null (too little history);
//   onHand, cover (days bought for, shelf life already capping it),
//   capped: whether shelf life cut it, z (service level), today,
//   eventFactor, extra: a share added instead of safety stock (supplies
//   with fewer than 3 periods known).
export function stockSuggestion(item, f, { onHand, cover, capped, z, today, eventFactor, extra = 0 }) {
  const why = [];
  if (!f) {
    if (!item.par_level) return { qty: null, why: [{ t: 'cafe.why.no_history', p: {} }] };
    return { qty: r2(Math.max(0, item.par_level - onHand)), why: [{ t: 'cafe.why.par', p: { level: item.par_level } }] };
  }
  const lead = item.lead_days || 0;
  const start = addDay(today, 1);
  const need = useOver(f.daily, f.factors, start, cover + lead, eventFactor);
  const safety = extra ? need * extra : z * f.sd * Math.sqrt(Math.max(1, lead));
  why.push(useRate(f.daily, item.unit));
  const busy = f.factors.map((x, wd) => (x >= 1.2 ? wd : null)).filter((x) => x !== null);
  if (busy.length) why.push({ t: 'cafe.why.busy', p: { days: busy } });
  if (lead) why.push({ t: 'cafe.why.lead', p: { days: lead } });
  if (extra) why.push({ t: 'cafe.why.extra', p: { percent: Math.round(extra * 100) } });
  else if (safety > 0) why.push({ t: 'cafe.why.safety', p: { qty: r2(safety), unit: item.unit } });
  if (useOver(f.daily, f.factors, start, cover + lead, eventFactor) > useOver(f.daily, f.factors, start, cover + lead) + 1e-9) why.push({ t: 'cafe.why.events', p: {} });
  if (capped) why.push({ t: 'cafe.why.shelf', p: { days: item.shelf_life_days } });
  const raw = need + safety - onHand;
  if (raw <= 0) return { qty: 0, why };
  const multiple = item.order_multiple || 1;
  let qty = Math.ceil(raw / multiple - 1e-9) * multiple;
  if (item.min_order && qty < item.min_order) qty = Math.ceil(item.min_order / multiple) * multiple;
  return { qty: r2(qty), why };
}
