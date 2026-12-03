// Reading a statement and matching it against an account's entries.

import test from 'node:test';
import assert from 'node:assert/strict';
import { matchStatement, readStatement } from '../../shared/money/statement.js';

test('a bank CSV with money out and in, a quoted detail and a closing balance line', () => {
  const csv = 'City Bank statement\nDate,Description,Ref,Withdrawal,Deposit,Balance\n02/11/2026,"Rent, November",CHQ101,"25,000.00",,10000\n03/11/2026,Cash deposit,,,"5,000",15000\n,Closing balance,,,,15000\n';
  assert.deepEqual(readStatement(csv).lines, [
    { date: '2026-11-02', amount: -25000, note: 'Rent, November', ref: 'CHQ101' },
    { date: '2026-11-03', amount: 5000, note: 'Cash deposit', ref: '' },
  ]);
});

test('a bKash CSV with one signed amount and TrxIDs; no date column means nothing read', () => {
  const csv = 'TrxID,Date,Amount,Details\nDA1234ABCD,2026-11-04,-1500,Send money\nDA9999ZZZZ,2026-11-05,(200),Cash out charge\n';
  assert.deepEqual(readStatement(csv).lines.map((l) => [l.ref, l.amount]), [['DA1234ABCD', -1500], ['DA9999ZZZZ', -200]]);
  assert.equal(readStatement('a,b\n1,2').columns, false);
});

test('matching: by reference, else the same amount within two days; each entry used once', () => {
  const lines = [
    { date: '2026-11-02', amount: -25000, note: 'Rent', ref: 'CHQ101' },
    { date: '2026-11-03', amount: 5000, note: 'Deposit', ref: '' },
    { date: '2026-11-04', amount: 5000, note: 'Deposit again', ref: '' },
    { date: '2026-11-20', amount: -700, note: 'Fee', ref: '' },
  ];
  const entries = [
    { id: 'A', date: '2026-11-01', effect: -25000, ref: 'chq101' },
    { id: 'B', date: '2026-11-05', effect: 5000, ref: '' },
    { id: 'C', date: '2026-11-12', effect: -300, ref: '' },
  ];
  const r = matchStatement(lines, entries);
  assert.deepEqual(r.matched.map((m) => [m.line.note, m.entry.id]), [['Rent', 'A'], ['Deposit', 'B']]);
  assert.deepEqual(r.missing.map((l) => l.note), ['Deposit again', 'Fee']);
  assert.deepEqual(r.extra.map((e) => e.id), ['C']);
});
