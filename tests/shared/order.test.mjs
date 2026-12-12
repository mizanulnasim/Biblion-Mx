// The orders of a mixed list and its type counts (shared/lists/order.js).

import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, LIST_SORTS, SORTS, arrange, typeCounts } from '../../shared/lists/order.js';

const rows = [
  { id: 'a', type: 'staff', urgent: 0, at: '2026-12-03T10:00:00Z', amount: 500, person: 'Rafi', due: '2026-12-09 10:00', unread: false, name: 'Leave' },
  { id: 'b', type: 'money', urgent: 2, at: '2026-12-01T10:00:00Z', amount: 90, person: 'sumi', due: '2026-12-08 ', unread: true, name: 'expense' },
  { id: 'c', type: 'tasks', urgent: 1, at: '2026-12-05T10:00:00Z', person: '', due: '', unread: true, name: 'Dust the shelves' },
  { id: 'd', type: 'money', urgent: 2, at: '2026-12-02T10:00:00Z', amount: 0, person: 'Anis', unread: false, name: 'Bill' },
];
const ids = (list) => list.map((r) => r.id).join('');

test('each order puts the right row first; rows that tie keep the order they came in', () => {
  assert.equal(ids(arrange(rows, 'urgent')), 'bdca');
  assert.equal(ids(arrange(rows, 'newest')), 'cadb');
  assert.equal(ids(arrange(rows, 'waiting')), 'bdac');
  assert.equal(ids(arrange(rows, 'type')), 'cbda');
  assert.equal(ids(arrange(rows, 'unread')), 'bcad');
});

test('a row without the fact a sort needs comes last, whichever way it runs; an amount of nothing is still an amount', () => {
  assert.equal(ids(arrange(rows, 'largest')), 'abdc');
  assert.equal(ids(arrange(rows, 'smallest')), 'dbac');
  assert.equal(ids(arrange(rows, 'due')), 'bacd');
});

test('names and people are put in order whatever their capitals', () => {
  assert.equal(ids(arrange(rows, 'person')), 'dabc');
  assert.equal(ids(arrange(rows, 'name')), 'dcba');
});

test('an order that is not one leaves the rows as they are, and the rows given are never changed', () => {
  assert.equal(ids(arrange(rows, 'sideways')), 'abcd');
  assert.equal(ids(arrange(rows, undefined)), 'abcd');
  arrange(rows, 'newest');
  assert.equal(ids(rows), 'abcd');
});

test('a list gives its own facts and its own types: by type follows the list\'s order, unknown types last', () => {
  const of = (r) => ({ type: r.kind });
  const list = [{ id: 'x', kind: 'other' }, { id: 'y', kind: 'hr' }, { id: 'z', kind: 'accounts' }];
  assert.equal(ids(arrange(list, 'type', of, ['accounts', 'hr'])), 'zyx');
  assert.deepEqual(typeCounts(list, of, ['accounts', 'hr']), [{ id: 'accounts', count: 1 }, { id: 'hr', count: 1 }]);
});

test('type counts: only the types present, in the families\' order', () => {
  assert.deepEqual(typeCounts(rows), [{ id: 'tasks', count: 1 }, { id: 'money', count: 2 }, { id: 'staff', count: 1 }]);
  assert.deepEqual(typeCounts([]), []);
  assert.equal(FAMILIES.length, 6);
});

test('every list offers only known orders, its usual one first', () => {
  for (const sorts of Object.values(LIST_SORTS)) for (const s of sorts) assert.ok(SORTS.includes(s), s);
  assert.equal(LIST_SORTS.waiting[0], 'urgent');
  assert.equal(LIST_SORTS.tasks[0], 'urgent');
});
