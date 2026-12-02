// The data layer on the fake Google services: writes batched per request,
// undoing a failed write, and the table cache that reads use.

import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, gasGlobals } from '../../tools/gas-shim/index.mjs';

const state = emptyState();
Object.assign(globalThis, gasGlobals(state));
const { createDatabase, openDb } = await import('../../server/store/db.js');
createDatabase();

const rowsOf = (table) => openDb(new Date()).all(table).length;
const op = (id) => ({ op_id: id, user_id: 'USR-1', action: 'test', record_id: '', reply: {} });
const opsSheet = () => Object.values(state.books).find((b) => b.sheets.Ops).sheets.Ops;

test('writes wait for the flush, then go in one call per run of rows', () => {
  const before = rowsOf('Ops');
  let calls = 0;
  const real = globalThis.SpreadsheetApp.openById;
  globalThis.SpreadsheetApp.openById = (id) => {
    const book = real(id);
    const getSheetByName = book.getSheetByName;
    book.getSheetByName = (name) => {
      const sheet = getSheetByName(name);
      if (!sheet) return sheet;
      const getRange = sheet.getRange;
      sheet.getRange = (...args) => {
        const range = getRange(...args);
        const setValues = range.setValues;
        range.setValues = (v) => { calls++; return setValues(v); };
        return range;
      };
      return sheet;
    };
    return book;
  };
  try {
    const batch = openDb(new Date());
    for (let i = 0; i < 5; i++) batch.insert('Ops', op(`many-000${i}`));
    assert.equal(rowsOf('Ops'), before);
    batch.flush();
    // Five new rows in Ops (a log table, so no audit rows): one call.
    assert.equal(calls, 1);
    assert.equal(rowsOf('Ops'), before + 5);
  } finally {
    globalThis.SpreadsheetApp.openById = real;
  }
});

test('a write that fails part-way leaves nothing behind', () => {
  const db = openDb(new Date());
  const kept = db.insert('Ops', op('kept-0001'));
  db.flush();
  const before = { ops: rowsOf('Ops'), audit: rowsOf('Audit_Log') };

  const failing = openDb(new Date());
  failing.begin();
  failing.update('Ops', failing.get('Ops', kept.id), { action: 'changed' });
  failing.insert('Ops', op('gone-0001'));
  // A lookup that misses the request's memory writes the table first, so
  // some of the changes are already on the sheet when it fails.
  assert.equal(failing.findOne('Ops', 'op_id', 'nobody'), null);
  failing.insert('Ops', op('gone-0002'));
  failing.rollback();

  assert.equal(rowsOf('Ops'), before.ops);
  assert.equal(rowsOf('Audit_Log'), before.audit);
  assert.equal(openDb(new Date()).get('Ops', kept.id).action, 'test');
});

test('commit keeps the changes made so far', () => {
  const db = openDb(new Date());
  const before = rowsOf('Ops');
  db.begin();
  db.insert('Ops', op('kept-0002'));
  db.commit();
  db.insert('Ops', op('gone-0003'));
  db.rollback();
  assert.equal(rowsOf('Ops'), before + 1);
});

test('a read uses the cache, and never sees a table as it was before a write', () => {
  const reader = () => openDb(new Date(), { cache: true });
  const setup = openDb(new Date());
  setup.insert('Settings', { key: 'test.first', value: 1 });
  setup.flush();
  const count = reader().all('Settings').length;
  assert.ok(Object.keys(state.cache).some((k) => k.startsWith('T:Settings:')));

  // Served from the cache: a change made behind the app's back isn't seen…
  const sheet = Object.values(state.books).find((b) => b.sheets.Settings).sheets.Settings;
  sheet.cells.push(sheet.cells[sheet.cells.length - 1].slice());
  assert.equal(reader().all('Settings').length, count);
  sheet.cells.pop();

  // …but any write through the app gives the table a new version.
  const writer = openDb(new Date());
  writer.insert('Settings', { key: 'test.second', value: 2 });
  writer.flush();
  assert.equal(reader().all('Settings').length, count + 1);

  state.props.CACHE_OFF = '1';
  sheet.cells.push(sheet.cells[sheet.cells.length - 1].slice());
  assert.equal(reader().all('Settings').length, count + 2);
  sheet.cells.pop();
  delete state.props.CACHE_OFF;
});

test('the table of past saves is searched in the sheet, never read whole into the cache', () => {
  const db = openDb(new Date(), { cache: true });
  db.insert('Ops', op('find-0001'));
  db.flush();
  assert.equal(openDb(new Date(), { cache: true }).findOne('Ops', 'op_id', 'find-0001').action, 'test');
  assert.equal(openDb(new Date(), { cache: true }).findOne('Ops', 'op_id', 'find-none'), null);
  assert.ok(!Object.keys(state.cache).some((k) => k.startsWith('T:Ops:')));
});

test('text starting with "=" or an apostrophe is kept as written, never a formula', () => {
  const db = openDb(new Date());
  const texts = ['=SUM(1,2)', "'quoted", "''two", '=HYPERLINK("x")'];
  const ids = texts.map((t, i) => db.insert('Ops', { ...op(`eq-000${i}`), action: t }).id);
  db.flush();
  const fresh = openDb(new Date());
  assert.deepEqual(ids.map((id) => fresh.get('Ops', id).action), texts);
  assert.deepEqual(ids.map((id) => fresh.all('Ops').find((r) => r.id === id).action), texts);
});

test('a sheet grows past its first 1000 rows and 26 columns', () => {
  // Staff has more than 26 columns: its header alone needs a wider grid.
  const db = openDb(new Date());
  assert.equal(db.insert('Staff', { name: 'Made Up', status: 'active' }).name, 'Made Up');
  const before = rowsOf('Ops');
  for (let i = 0; i < 1100; i++) db.insert('Ops', op(`grow-${String(i).padStart(5, '0')}`));
  db.flush();
  assert.equal(rowsOf('Ops'), before + 1100);
  assert.equal(openDb(new Date()).get('Staff', db.all('Staff')[0].id).name, 'Made Up');
});

test('a read that made a row never overwrites one another request added meanwhile', () => {
  const reader = openDb(new Date());
  reader.insert('Settings', { key: 'race.reader', value: 1 });
  // Another request writes to the same table before the reader's row goes out.
  const writer = openDb(new Date());
  writer.insert('Settings', { key: 'race.writer', value: 2 });
  writer.flush();
  reader.flushAfterRead();
  const keys = openDb(new Date()).all('Settings').map((r) => r.key);
  assert.ok(keys.includes('race.reader') && keys.includes('race.writer'));
});

test('a large table is kept compressed in the cache and reads back the same', () => {
  const writer = openDb(new Date());
  const long = 'সংরক্ষণ '.repeat(40);
  for (let i = 0; i < 400; i++) writer.insert('Settings', { key: `big.${i}`, value: `${long}${i}` });
  writer.flush();
  const first = openDb(new Date(), { cache: true }).all('Settings');
  const heads = Object.entries(state.cache).filter(([k]) => /^T:Settings:[^:]+$/.test(k)).map(([, v]) => JSON.parse(v.value || v));
  assert.ok(heads.some((h) => h.packed));
  // From the cache now: the same rows, Bangla text intact.
  const sheet = Object.values(state.books).find((b) => b.sheets.Settings).sheets.Settings;
  const kept = sheet.cells;
  sheet.cells = [kept[0]];
  const again = openDb(new Date(), { cache: true }).all('Settings');
  sheet.cells = kept;
  assert.equal(again.length, first.length);
  assert.equal(again.find((r) => r.key === 'big.399').value, `${long}399`);
});
