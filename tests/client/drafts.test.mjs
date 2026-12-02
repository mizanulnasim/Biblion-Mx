// A draft's rules: whose it is and what it is of, and when it is dropped.

import test from 'node:test';
import assert from 'node:assert/strict';
import { draftKey, isFresh } from '../../client/src/offline/draft-rules.js';

const DAY = 86400000;

test('a draft is one form\'s, about one thing', () => {
  const expense = draftKey('USR-1', '/money/new', { kind: 'expense' });
  assert.notEqual(expense, draftKey('USR-1', '/money/new', { kind: 'income' }));
  assert.notEqual(expense, draftKey('USR-1', '/books/delivery', { kind: 'expense' }));
  assert.notEqual(draftKey('USR-1', '/daily', { date: '2026-12-02' }), draftKey('USR-1', '/daily', { date: '2026-12-03' }));
  assert.notEqual(draftKey('USR-1', '/money/new', { kind: 'expense', task: 'TSK-1' }), expense);
});

test('the order of what the address names, and what it leaves empty, make no difference', () => {
  assert.equal(draftKey('USR-1', '/money/new', { kind: 'salary_paid', party_id: 'STF-2', period: '2026-11' }), draftKey('USR-1', '/money/new', { period: '2026-11', party_id: 'STF-2', kind: 'salary_paid' }));
  assert.equal(draftKey('USR-1', '/daily', { date: '2026-12-02', edit: undefined, replaces: '' }), draftKey('USR-1', '/daily', { date: '2026-12-02' }));
});

test('each person has their own', () => {
  assert.notEqual(draftKey('USR-1', '/cafe/count', { date: '2026-12-02' }), draftKey('USR-2', '/cafe/count', { date: '2026-12-02' }));
  // Kept with the person's copies of lists, which start with their id and
  // are removed when they sign out; never mistaken for a copy of a list.
  assert.ok(draftKey('USR-1', '/cafe/count', {}).startsWith('USR-1|draft|'));
});

test('a draft is dropped after seven days', () => {
  const now = Date.parse('2026-12-10T10:00:00Z');
  assert.equal(isFresh({ saved_at: now - 60000 }, now), true);
  assert.equal(isFresh({ saved_at: now - 7 * DAY }, now), true);
  assert.equal(isFresh({ saved_at: now - 7 * DAY - 1 }, now), false);
});
