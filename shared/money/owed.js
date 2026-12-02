// The status of something owed (rulebook 6.10): Paid, Pending, Partly
// paid, or Overdue with the days late; always with the amount left.

const DAY_MS = 86400000;
// Money, in whole Taka (owner's choice).
const round = (n) => Math.round(n);

export function owedStatus({ amount, paid, dueBy, today }) {
  const left = Math.max(0, round(amount - paid));
  if (amount <= 0) return { status: 'none', left: 0, days_late: 0 };
  if (!left) return { status: 'paid', left: 0, days_late: 0 };
  if (dueBy && today > dueBy) return { status: 'overdue', left, days_late: Math.round((Date.parse(today) - Date.parse(dueBy)) / DAY_MS) };
  return { status: paid > 0 ? 'partial' : 'pending', left, days_late: 0 };
}
