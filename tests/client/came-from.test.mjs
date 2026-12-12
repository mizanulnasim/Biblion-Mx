// Where the person came from: a form returns to the page it was opened
// from, the menu opens a page directly, and a tab or date kept in the
// address doesn't change where a page came from.

import test from 'node:test';
import assert from 'node:assert/strict';
import { originOf, pathOf, remember } from '../../client/src/core/came-from.js';

// The memory after a walk through addresses; one written {menu: address}
// was opened from the menu.
const walk = (...steps) => {
  let memory = {};
  let at = steps[0];
  for (const step of steps.slice(1)) {
    const to = step.menu || step;
    memory = remember(memory, at, to, Boolean(step.menu));
    at = to;
  }
  return memory;
};

test('an address is a page whatever its query', () => {
  assert.equal(pathOf('#/money/new?kind=expense&amount=5'), '/money/new');
  assert.equal(pathOf('#/'), '/');
  assert.equal(pathOf(''), '/');
});

test('a form knows the page it was opened from, with that page\'s tab', () => {
  const memory = walk('#/', '#/suppliers?kind=publisher', '#/money/new?kind=publisher_payment&party_id=SUP-1');
  assert.equal(originOf(memory, '#/money/new?kind=publisher_payment&party_id=SUP-1'), '#/suppliers?kind=publisher');
  assert.equal(originOf(memory, '#/suppliers?kind=publisher'), '#/');
});

test('a page opened from the menu, or in a tab of its own, came from nowhere', () => {
  assert.equal(originOf(walk('#/books', { menu: '#/cafe/count' }), '#/cafe/count'), '');
  assert.equal(originOf({}, '#/money/new'), '');
  // Opened from the menu after an earlier visit from a page: that visit is forgotten.
  assert.equal(originOf(walk('#/closing', '#/daily', { menu: '#/' }, { menu: '#/daily' }), '#/daily'), '');
});

test('another date or tab of the same page is the same visit', () => {
  const memory = walk('#/closing?date=2026-12-01', '#/daily?date=2026-12-01', '#/daily?date=2026-11-30');
  assert.equal(originOf(memory, '#/daily?date=2026-11-30'), '#/closing?date=2026-12-01');
});

test('going back ends the visit and leaves the first page as it was', () => {
  const memory = walk('#/', '#/pay?who=vendor', '#/money/new?kind=vendor_payment', '#/pay?who=vendor');
  assert.equal(originOf(memory, '#/money/new'), '');
  // To pay was opened from Home, not from the form it got back from.
  assert.equal(originOf(memory, '#/pay'), '#/');
});

test('a form opened from a form returns to it, and that one to its own start', () => {
  const memory = walk('#/tasks', '#/books/delivery?task=T1', '#/money/new?kind=expense');
  assert.equal(originOf(memory, '#/money/new'), '#/books/delivery?task=T1');
  assert.equal(originOf(remember(memory, '#/money/new?kind=expense', '#/books/delivery?task=T1', false), '#/books/delivery'), '#/tasks');
});

test('the memory given is never changed', () => {
  const memory = Object.freeze({ '/daily': '#/closing' });
  assert.deepEqual(remember(memory, '#/daily', '#/money/new', false), { '/daily': '#/closing', '/money/new': '#/daily' });
  assert.deepEqual(remember(memory, '#/daily', '#/closing', false), {});
});
