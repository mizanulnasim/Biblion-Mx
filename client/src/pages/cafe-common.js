// Pieces shared by the café pages.

import { getLang, localDigits, t } from '../core/i18n.js';
import { dateShort } from '../core/format.js';
import { facts } from '../ui/feedback.js';

// An item's name in the reader's language, when it has one.
export function itemName(item) {
  return getLang() === 'bn' && item.name_bn ? item.name_bn : item.name;
}

const WEEKDAYS = ['date.wd.sun', 'date.wd.mon', 'date.wd.tue', 'date.wd.wed', 'date.wd.thu', 'date.wd.fri', 'date.wd.sat'];
// Weekday numbers (0 Sunday) as names: "Fri, Sat".
export const weekdayNames = (days) => days.map((d) => t(WEEKDAYS[d])).join(', ');

// An item's current forecast, each fact whole: use a day, busy weekdays, how
// long what is on hand lasts and the day to order by; '' with none yet.
export function forecastLine(f, unit) {
  if (!f) return '';
  return facts([
    // How fast it goes, worded by the server: "2 litre a day", "1 every 8 days".
    t('cafe.fc.label', { rate: t(f.rate.t, f.rate.p) }),
    f.busy.length ? t('cafe.why.busy', { days: weekdayNames(f.busy) }) : '',
    t('cafe.fc.lasts', { days: f.lasts }),
    t('cafe.fc.order_by', { date: dateShort(f.order_by) }),
  ].filter(Boolean).join(' · '));
}

// A quantity with its unit: "2.5 kg".
export function qtyUnit(qty, unit) {
  return `${localDigits(Math.round(qty * 100) / 100)} ${unit}`;
}
