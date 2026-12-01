// A vendor's bills paid by name, else oldest first.

import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate } from '../../shared/money/bills.js';

test('a payment pays the bill it names, else the oldest; each bill paid, part paid or open, due by its terms', () => {
  const vendor = { schedule: 'within', pay_days: 7 };
  const bills = [
    { id: 'A', date: '2026-11-01', amount: 1000, ref: 'MV-7' },
    { id: 'B', date: '2026-11-05', amount: 500, ref: 'MV-8' },
    { id: 'C', date: '2026-11-20', amount: 300, ref: 'MV-9' },
  ];
  const r = allocate(vendor, bills, [{ amount: 500, ref: 'mv 8' }, { amount: 600, ref: '' }], '2026-11-25');
  assert.deepEqual(r.map((b) => [b.id, b.paid, b.status, b.due_by, b.overdue]), [
    ['A', 600, 'part', '2026-11-08', true],
    ['B', 500, 'paid', '2026-11-12', false],
    ['C', 0, 'open', '2026-11-27', false],
  ]);
});
