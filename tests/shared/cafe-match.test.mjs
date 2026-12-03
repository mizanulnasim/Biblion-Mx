// Finding a café item by any of its names, and a close one.

import test from 'node:test';
import assert from 'node:assert/strict';
import { matchItem, similarItem } from '../../shared/cafe/match.js';

const items = [{ id: 'A', name: 'Milk', name_bn: 'দুধ', aliases: 'Doodh, Fresh milk' }, { id: 'B', name: 'Sugar', name_bn: 'চিনি', aliases: '' }];

test('any of its names, ignoring case and spaces', () => {
  assert.equal(matchItem(items, ' fresh  MILK').id, 'A');
  assert.equal(matchItem(items, 'চিনি').id, 'B');
  assert.equal(matchItem(items, 'Salt'), null);
});

test('a slip or a longer form offers the close one; an unrelated name none', () => {
  assert.equal(similarItem(items, 'Suger').id, 'B');
  assert.equal(similarItem(items, 'Milk powder').id, 'A');
  assert.equal(similarItem(items, 'Paper cups'), null);
});
