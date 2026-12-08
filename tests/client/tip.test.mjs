// Help behind an (i): it opens and closes, says so to screen readers, and
// its words stay in the page for the field they describe.

import test from 'node:test';
import assert from 'node:assert/strict';
import { headed, mostSaid, tips, watchTips } from '../../client/src/ui/tip.js';

// The form's code reads the address when it loads.
globalThis.location = { hash: '' };
const { fieldView } = await import('../../client/src/ui/form.js');

// A page with (i) buttons and their boxes, and the events a browser sends.
function page(ids) {
  const listeners = {};
  const boxes = Object.fromEntries(ids.map((id) => [id, { hidden: true }]));
  const buttons = ids.map((id) => {
    const attrs = { 'aria-expanded': 'false', 'aria-controls': id };
    const b = {
      getAttribute: (k) => attrs[k],
      setAttribute: (k, v) => {
        attrs[k] = v;
      },
      closest: () => b,
      contains: (x) => x === b,
    };
    return b;
  });
  const doc = {
    addEventListener: (type, fn) => {
      listeners[type] = [...(listeners[type] || []), fn];
    },
    getElementById: (id) => boxes[id],
    querySelectorAll: () => buttons.filter((b) => b.getAttribute('aria-expanded') === 'true'),
  };
  watchTips(doc);
  // Sends an event; says whether it was stopped from reaching the page.
  const send = (type, target, more = {}) => {
    const e = { type, target: target || { closest: () => null }, stopped: false, prevented: false, ...more };
    e.preventDefault = () => {
      e.prevented = true;
    };
    e.stopPropagation = () => {
      e.stopped = true;
    };
    for (const fn of listeners[type] || []) fn(e);
    return e;
  };
  const open = (i) => buttons[i].getAttribute('aria-expanded') === 'true' && !boxes[ids[i]].hidden;
  const closed = (i) => buttons[i].getAttribute('aria-expanded') === 'false' && boxes[ids[i]].hidden;
  return { buttons, send, open, closed };
}
const tap = (p, b) => {
  p.send('pointerdown', b, { pointerType: 'touch' });
  p.send('pointerover', b, { pointerType: 'touch' });
  p.send('focusin', b);
  return p.send('click', b, { pointerType: 'touch' });
};

test('the (i) is a button that names its box, and the box starts closed', () => {
  const [button, box] = tips('Why this waits', 'why');
  assert.match(button.text, /^<button type="button" class="tip" aria-expanded="false" aria-controls="why" aria-label="[^"]+">/);
  assert.equal(box.text, '<p class="tip-text" id="why" hidden>Why this waits</p>');
  const [a] = tips('one');
  const [b] = tips('two');
  assert.notEqual(a.text.match(/aria-controls="([^"]+)"/)[1], b.text.match(/aria-controls="([^"]+)"/)[1]);
});

test('a heading carries its (i), and the words follow it', () => {
  assert.match(headed('Accounts', 'Where money is kept').text, /^<h2 class="section-title">Accounts<button[^]*<\/button><\/h2><p class="tip-text" id="[^"]+" hidden>Where money is kept<\/p>$/);
  assert.match(headed('More', 'Extra', true).text, /^<h3 class="kind-group">More<button/);
});

test('a field stays described by its help while the help is closed', () => {
  const field = fieldView({ name: 'status', label: 'Status', required: true, help: 'A draft counts nowhere.' }, '').text;
  assert.match(field, /<input id="f-status"[^>]*aria-describedby="f-status-help f-status-err"/);
  assert.match(field, /<label for="f-status">Status<\/label><button type="button" class="tip" aria-expanded="false" aria-controls="f-status-help"/);
  assert.match(field, /<p class="tip-text" id="f-status-help" hidden>A draft counts nowhere\.<\/p>\s*<p class="field-error" id="f-status-err">/);
  assert.doesNotMatch(fieldView({ name: 'note', label: 'Note' }, '').text, /class="tip"/);
});

test('a tap opens it, the next tap closes it, and the tap never reaches the row', () => {
  const p = page(['a']);
  const first = tap(p, p.buttons[0]);
  assert.ok(p.open(0));
  assert.ok(first.stopped && first.prevented);
  tap(p, p.buttons[0]);
  assert.ok(p.closed(0));
});

test('opening one closes the other; a tap elsewhere and Escape close it', () => {
  const p = page(['a', 'b']);
  tap(p, p.buttons[0]);
  tap(p, p.buttons[1]);
  assert.ok(p.closed(0) && p.open(1));
  const outside = p.send('click');
  assert.ok(p.closed(1));
  assert.ok(!outside.stopped && !outside.prevented);
  tap(p, p.buttons[0]);
  assert.ok(p.send('keydown', null, { key: 'Escape' }).prevented);
  assert.ok(p.closed(0));
  // With nothing open, Escape is left to what is under it.
  assert.ok(!p.send('keydown', null, { key: 'Escape' }).prevented);
});

test('a mouse over it opens it and leaving closes it; a click while over keeps it open', () => {
  const p = page(['a']);
  p.send('pointerover', p.buttons[0], { pointerType: 'mouse' });
  assert.ok(p.open(0));
  p.send('click', p.buttons[0], { pointerType: 'mouse' });
  assert.ok(p.open(0));
  p.send('pointerout', p.buttons[0], { pointerType: 'mouse', relatedTarget: {} });
  assert.ok(p.closed(0));
});

test('the keyboard opens it on focus and closes it on leaving; a finger\'s focus does neither', () => {
  const p = page(['a']);
  p.send('keydown', null, { key: 'Tab' });
  p.send('focusin', p.buttons[0]);
  assert.ok(p.open(0));
  p.send('focusout', p.buttons[0], { relatedTarget: {} });
  assert.ok(p.closed(0));
  p.send('pointerdown', p.buttons[0], { pointerType: 'touch' });
  p.send('focusin', p.buttons[0]);
  assert.ok(p.closed(0));
});

test('the reason most rows share is said once; a row that says another keeps its own', () => {
  assert.equal(mostSaid(['A request', 'A request', 'Over the limit']), 'A request');
  assert.equal(mostSaid(['Over the limit', 'A request', 'A request']), 'A request');
  // On a tie the first row's; with no rows, nothing.
  assert.equal(mostSaid(['One', 'Two']), 'One');
  assert.equal(mostSaid([]), '');
});
