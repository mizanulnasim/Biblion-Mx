// The weekly owner digest (rulebook 4, 22): Saturday morning, last week's
// sales, profit so far this month, money on hand, what is owed, the top
// books and the café's waste. Every shareholder gets it in their
// notifications, and by email when they turned email on. In their language.

import { roleById } from '../../shared/schema/permissions.js';
import { dhakaDate } from '../../shared/hr/attendance.js';
import { addDays } from '../../shared/hr/plan.js';
import { periodKey } from '../../shared/hr/pay.js';
import { getProp, setProp } from '../platform.js';
import { queueMail } from '../kernel/mail.js';
import { personalSettings, setting, monthStarts } from '../kernel/settings.js';
import { notify } from '../kernel/notify.js';
import { dayText, figureText, moneyText, text } from '../kernel/i18n.js';
import { balancesOn } from './reports.js';
import { supplierBalances } from './suppliers.js';
import { withShares } from './month.js';

const LAST = 'WEEKLY_DIGEST_DAY';
const SATURDAY = 6;
const FROM_HOUR = 9;
const TOP = 5;
// Money, in whole Taka (owner's choice).
const r2 = (n) => Math.round(n);
// Quantities, rates for one unit and percentages keep two decimals.
const dec2 = (n) => Math.round(n * 100) / 100;

// The week's figures: the seven days to Friday.
function figures(db, today) {
  const to = addDays(today, -1);
  const from = addDays(today, -7);
  const shifts = db.all('Transactions').filter((e) => e.kind === 'daily_shift' && e.status === 'active' && e.date >= from && e.date <= to);
  const sales = r2(shifts.reduce((a, e) => a + e.amount, 0));
  const books = r2(shifts.reduce((a, e) => a + (e.details.books_sales || 0), 0));
  const sold = new Map();
  for (const m of db.all('Stock_Movements').filter((x) => x.status === 'active' && x.kind === 'sale' && x.date >= from && x.date <= to)) sold.set(m.book_id, (sold.get(m.book_id) || 0) - m.qty);
  const top = [...sold].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([id, qty]) => ({ title: (db.get('Books', id) || {}).title || '', qty }));
  const items = new Map(db.all('Cafe_Items').map((i) => [i.id, i]));
  const waste = new Map();
  for (const c of db.since('Cafe_Counts', from).filter((x) => x.date >= from && x.date <= to && (x.wasted || x.expired))) waste.set(c.item_id, (waste.get(c.item_id) || 0) + (c.wasted || 0) + (c.expired || 0));
  const month = periodKey(today, monthStarts(db));
  return {
    from, to, sales, books, cafe: r2(sales - books), days: shifts.length,
    profit: withShares(db, month).profit,
    on_hand: r2(balancesOn(db, to).reduce((a, b) => a + b.balance, 0)),
    owed: r2([...supplierBalances(db).values()].reduce((a, n) => a + Math.max(0, n), 0)),
    top,
    waste: [...waste].map(([id, qty]) => ({ name: (items.get(id) || {}).name || '', unit: (items.get(id) || {}).unit || '', qty: dec2(qty) })),
  };
}

function lines(lang, f) {
  const out = [
    text(lang, 'digest.sales', { from: dayText(lang, f.from), to: dayText(lang, f.to), amount: moneyText(lang, f.sales), books: moneyText(lang, f.books), cafe: moneyText(lang, f.cafe), days: f.days }),
    text(lang, 'digest.profit', { amount: moneyText(lang, f.profit) }),
    text(lang, 'digest.on_hand', { amount: moneyText(lang, f.on_hand) }),
    text(lang, 'digest.owed', { amount: moneyText(lang, f.owed) }),
  ];
  if (f.top.length) out.push(text(lang, 'digest.top', { list: f.top.map((b) => `${b.title} (${figureText(lang, b.qty)})`).join(', ') }));
  if (f.waste.length) out.push(text(lang, 'digest.waste', { list: f.waste.map((w) => `${w.name} ${figureText(lang, w.qty)} ${w.unit}`).join(', ') }));
  return out;
}

// Hourly: on Saturday from 09:00, once.
export function weeklyDigest(db) {
  const nowMs = db.now.getTime();
  const today = dhakaDate(nowMs);
  const local = new Date(nowMs + 6 * 3600000);
  if (local.getUTCDay() !== SATURDAY || local.getUTCHours() < FROM_HOUR || getProp(LAST) === today) return 0;
  setProp(LAST, today);
  const f = figures(db, today);
  const shop = setting(db, 'shop.name');
  let sent = 0;
  for (const user of db.all('Users').filter((u) => u.status === 'active' && (roleById(u.role_id) || { level: 0 }).level === 3)) {
    notify(db, user.id, { area: 'accounts', key: `digest:${today}`, series: 'digest:', text: { t: 'ntf.digest', p: { sales: f.sales, profit: f.profit } }, link: '/dashboard' });
    const mine = personalSettings(db, user);
    if (!mine['notify.email_enabled'] || !mine['notify.email']) continue;
    const { lang } = mine;
    queueMail(db, 'digest', {
      to: mine['notify.email'], subject: text(lang, 'digest.subject', { shop, date: dayText(lang, today) }),
      body: `${text(lang, 'mail.greeting', { name: user.display_name })}\n\n${lines(lang, f).map((l) => `• ${l}`).join('\n')}\n\n${text(lang, 'digest.footer', { shop })}\n`,
    });
    sent++;
  }
  return sent + 1;
}
