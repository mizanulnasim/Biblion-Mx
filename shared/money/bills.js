// A vendor's bills and what paid them (rulebook 9.1): a payment or credit
// note pays the bill whose number it names ("MV-7", "mv 7" and "MV/7" are
// the same), else the oldest bill still open; what is left over pays the
// next oldest. Each bill is paid, part paid or open, with the day it is due
// by its vendor's terms (shared/money/terms.js) from the bill's date.

import { billKey } from '../rules/duplicates.js';
import { dueDate } from './terms.js';

// Money, in whole Taka (owner's choice).
const round = (n) => Math.round(n);

// bills: [{id, date, amount, ref}] oldest first; payments: [{amount, ref}].
export function allocate(vendor, bills, payments, today) {
  const open = bills.map((b) => ({ ...b, paid: 0 }));
  const pay = (bill, money) => {
    const take = Math.min(round(bill.amount - bill.paid), money);
    bill.paid = round(bill.paid + take);
    return round(money - take);
  };
  for (const p of payments) {
    let left = p.amount;
    const named = billKey(p.ref) ? open.find((b) => billKey(b.ref) === billKey(p.ref)) : null;
    if (named) left = pay(named, left);
    for (const b of open) {
      if (left <= 0) break;
      if (b.paid < b.amount) left = pay(b, left);
    }
  }
  return open.map((b) => {
    const left = round(b.amount - b.paid);
    const due = dueDate(vendor, b.date);
    return { ...b, left, status: !left ? 'paid' : b.paid ? 'part' : 'open', due_by: due, overdue: Boolean(due) && left > 0 && today > due };
  });
}
