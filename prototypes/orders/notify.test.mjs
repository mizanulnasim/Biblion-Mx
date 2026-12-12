// node --test : the customer's messages, in both languages, for every state an order can be in.
import test from 'node:test'; import assert from 'node:assert/strict';
import { TELLS_BY_DEFAULT, message } from './notify.js';
import { STATES } from './order.js';

test('every state has a message in English and Bangla that carries the order number and fits one text', () => {
  for (const state of STATES) {
    const en = message(state, 'en', 'B-10420000');
    const bn = message(state, 'bn', 'B-10420000');
    assert.ok(en.startsWith('Biblion: ') && en.includes('B-10420000') && en.length <= 160, en);
    assert.ok(bn.startsWith('বিবলিওন: ') && bn.includes('B-10420000') && bn.length <= 70, `${bn} (${bn.length})`);
    assert.ok(!/[A-Za-z{}]/.test(bn.replace('B-10420000', '')), bn);
    assert.ok(!/[{}]/.test(en), en);
  }
});

test('the wording of two messages', () => {
  assert.equal(message('confirmed', 'en', 'B-1042'), 'Biblion: order B-1042 is confirmed. We are getting your books ready.');
  assert.equal(message('delivered', 'bn', 'B-1042'), 'বিবলিওন: অর্ডার B-1042 পৌঁছে গেছে। ধন্যবাদ।');
});

test('the default table covers every state and keeps the shop\'s own steps quiet', () => {
  assert.deepEqual(Object.keys(TELLS_BY_DEFAULT).sort(), [...STATES].sort());
  const told = STATES.filter((state) => TELLS_BY_DEFAULT[state]);
  assert.deepEqual(told, ['taken', 'confirmed', 'handed_over', 'on_the_way', 'delivered', 'cancelled', 'refused', 'part_delivered']);
});

test('an unknown step, language or a missing number is refused', () => {
  assert.throws(() => message('lost', 'en', 'B-1042'), /no message for step: lost/);
  assert.throws(() => message('taken', 'fr', 'B-1042'), /no messages in language: fr/);
  assert.throws(() => message('taken', 'constructor', 'B-1042'), RangeError);
  assert.throws(() => message('taken', 'bn', ''), /order number/);
});
