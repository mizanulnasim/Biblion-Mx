// Reading a statement (a CSV or Excel download, or text read from a PDF or
// photo) and matching it against an account's entries. Made-up statements.

import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { matchStatement, readRows, readStatement } from '../../shared/money/statement.js';
import { readXlsx } from '../../shared/lib/xlsx-read.js';
import { xlsx } from '../../shared/lib/xlsx.js';

const brief = (r) => r.lines.map((l) => [l.date, l.amount, l.unsure]);

test('a bank CSV with money out and in, a quoted detail and a closing balance line', () => {
  const csv = 'Kadam Bank statement\nDate,Description,Ref,Withdrawal,Deposit,Balance\n02/11/2026,"Rent, November",CHQ101,"25,000.00",,10000\n03/11/2026,Cash deposit,,,"5,000",15000\n,Closing balance,,,,15000\n';
  assert.deepEqual(readStatement(csv).lines, [
    { date: '2026-11-02', amount: -25000, note: 'Rent, November', ref: 'CHQ101', unsure: false },
    { date: '2026-11-03', amount: 5000, note: 'Cash deposit', ref: '', unsure: false },
  ]);
});

test('a bKash CSV with one signed amount and TrxIDs; no date column means nothing read', () => {
  const csv = 'TrxID,Date,Amount,Details\nDA1234ABCD,2026-11-04,-1500,Send money\nDA9999ZZZZ,2026-11-05,(200),Cash out charge\n';
  assert.deepEqual(readStatement(csv).lines.map((l) => [l.ref, l.amount]), [['DA1234ABCD', -1500], ['DA9999ZZZZ', -200]]);
  assert.equal(readStatement('a,b\n1,2').columns, false);
});

test('one amount column with no minus: the balance\'s change gives the sign, else the words, else the line is unsure', () => {
  const csv = 'Date,Details,Amount,Balance\n2026-11-04,Payment,1500,8500\n2026-11-05,Something,200,8700\n2026-11-06,Who knows,300,\n';
  assert.deepEqual(brief(readStatement(csv)), [['2026-11-04', -1500, false], ['2026-11-05', 200, false], ['2026-11-06', 300, true]]);
  // Newest first: each balance is after its own line, the next line is older.
  const newest = 'Date\tDetails\tAmount\tBalance\n2026-11-05\tOne\t200\t8700\n2026-11-04\tTwo\t1500\t8500\n2026-11-03\tThree\t500\t10000\n';
  assert.deepEqual(brief(readStatement(newest)).slice(0, 2), [['2026-11-05', 200, false], ['2026-11-04', -1500, false]]);
});

test('text read from a PDF or photo: a date and figures on a line, the last one the balance', () => {
  const text = 'bKash statement for 01711000000\nOpening balance 10,000.00\n04/11/2026 10:30 AM Send money DA1234ABCD 1,500.00 8,500.00\n'
    + '০৫/১১/২০২৬ Cash in from agent 2,000.00 10,500.00\n06/11/2026 Something 700.00\n07/11/2026 Payment to shop 300\nPage 1 of 2';
  assert.deepEqual(readStatement(text).lines, [
    { date: '2026-11-04', amount: -1500, note: 'Send money', ref: 'DA1234ABCD', unsure: false },
    { date: '2026-11-05', amount: 2000, note: 'Cash in from agent', ref: '', unsure: false },
    { date: '2026-11-06', amount: 700, note: 'Something', ref: '', unsure: true },
    { date: '2026-11-07', amount: -300, note: 'Payment to shop', ref: '', unsure: false },
  ]);
});

test('an Excel download: its rows read (stored or deflated parts), a day written as Excel\'s day number', async () => {
  const rows = [['Date', 'Details', 'Debit', 'Credit', 'Balance'], [45962, 'Rent & co', 25000, null, 10000], [45963, 'Deposit', null, 5000, 15000]];
  const stored = await readXlsx(xlsx([{ name: 'Statement', rows }]));
  assert.deepEqual(stored[1], ['45962', 'Rent & co', '25000', '', '10000']);
  assert.deepEqual(brief(readRows(stored)), [['2025-11-01', -25000, false], ['2025-11-02', 5000, false]]);
  // The same parts deflated, with strings in a shared table, as Excel itself writes.
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>'
    + '<row r="2"><c r="A2" t="inlineStr"><is><t>2026-11-04</t></is></c><c r="C2"><v>-1500</v></c></row></sheetData></worksheet>';
  const strings = '<sst><si><t>Date</t></si><si><r><t>Am</t></r><r><t>ount</t></r></si></sst>';
  assert.deepEqual(await readXlsx(zip({ 'xl/worksheets/sheet1.xml': sheet, 'xl/sharedStrings.xml': strings })), [['Date', '', 'Amount'], ['2026-11-04', '', '-1500']]);
});

// A zip of deflated parts (enough of the format for the reader: local
// headers and the central directory).
function zip(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const data = zlib.deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    central.push(entry, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, dir, end]));
}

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
