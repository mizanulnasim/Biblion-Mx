// node --test lookalike.test.mjs : which spines could be confused, from hand-written descriptors, and why.
import test from 'node:test'; import assert from 'node:assert/strict';
import { alike, groups, lookalikesOf } from './lookalike.js';

const spine = (id, words, over = {}) => ({ id, heightMm: 215, thickMm: 22, colours: ['teal', 'cream'], words, ...over });
const SALT = { title: 'The Salt Road', writer: 'Mirza Anwar Testwala', publisher: 'Heron Gate' };
const SALT_1 = spine('salt-road-1', { ...SALT, volume: '1' });
const SALT_2 = spine('salt-road-2', { ...SALT, volume: 'II' }, { thickMm: 41 });
const SALT_3 = spine('salt-road-3', { ...SALT, volume: 'Vol. 3' });
const KITE = spine('kite-season', { title: 'Kite Season', writer: 'Pola Dishari', publisher: 'Heron Gate' });
const KITE_REPRINT = spine('kite-season-2nd', { title: 'KITE SEASON', writer: 'Pola Dishari', publisher: 'Heron Gate.' }, { heightMm: 216, thickMm: 24 });
const KITE_OTHER_HOUSE = spine('kite-season-lantern', { title: 'Kite Season', writer: 'Pola Dishari', publisher: 'Lantern Yard' });
const BLANK_A = { id: 'ledger-grey-a', heightMm: 180, thickMm: 6, colours: ['grey'] };
const BLANK_B = { id: 'ledger-grey-b', heightMm: 181, thickMm: 7, colours: ['Grey'] };

test('volumes of one work are look-alikes however the number is written and however thick each is', () => {
  assert.equal(alike(SALT_1, SALT_2), 'volume');
  assert.equal(alike(SALT_2, SALT_3), 'volume');
  assert.equal(alike(spine('a', { ...SALT, volume: '২' }), spine('b', { ...SALT, volume: 2 })), 'printing');
  assert.equal(alike(spine('a', { title: 'Tin Roof 1' }), spine('b', { title: 'Tin Roof 2' })), 'volume');
  assert.equal(alike(spine('a', { title: 'Tin Roof' }), spine('b', { title: 'Tin Roof 2' })), 'volume');
});

test('the same words at the same size and colours are look-alikes: a reprint, a new price, a twin', () => {
  assert.equal(alike(KITE, KITE_REPRINT), 'printing');
  assert.deepEqual(lookalikesOf(KITE_REPRINT, [KITE, SALT_1]), [
    { id: 'kite-season', why: 'printing', words: 'The same words, size and colours: a reprint, a new price or a twin binding.' },
  ]);
});

test('another publisher, another writer, another size or other colours tell two spines apart', () => {
  assert.equal(alike(KITE, KITE_OTHER_HOUSE), null);
  assert.equal(alike(KITE, spine('x', { ...KITE.words, writer: 'Tin Dishari' })), null);
  assert.equal(alike(KITE, spine('x', KITE.words, { heightMm: 219 })), null);
  assert.equal(alike(KITE, spine('x', KITE.words, { thickMm: 26 })), null);
  assert.equal(alike(KITE, spine('x', KITE.words, { colours: ['cream', 'teal'] })), null);
  assert.equal(alike(SALT_1, spine('x', { ...SALT, volume: '2' }, { heightMm: 240 })), null);
  assert.equal(alike(KITE, SALT_1), null);
});

test('spines with nothing to read are look-alikes only when colours and size are the same', () => {
  assert.equal(alike(BLANK_A, BLANK_B), 'no-words');
  assert.equal(alike(BLANK_A, { ...BLANK_B, colours: ['brown'] }), null);
  assert.equal(alike(BLANK_A, { ...BLANK_B, thickMm: 12 }), null);
  assert.equal(alike(BLANK_A, { id: 'no-colours', heightMm: 180, thickMm: 6 }), null);
  assert.equal(alike(BLANK_A, spine('x', { title: 'Grey Ledger' }, { heightMm: 180, thickMm: 6, colours: ['grey'] })), null);
});

test('a measure or colours not known cannot clear a pair', () => {
  assert.equal(alike(KITE, { id: 'x', words: KITE.words }), 'printing');
  assert.equal(alike({ id: 'x', colours: ['grey'] }, { id: 'y', colours: ['grey'] }), 'no-words');
});

test('the answer is the same whichever spine is given first', () => {
  const all = [SALT_1, SALT_2, SALT_3, KITE, KITE_REPRINT, KITE_OTHER_HOUSE, BLANK_A, BLANK_B];
  for (const a of all) for (const b of all) assert.equal(alike(a, b), alike(b, a), `${a.id} ${b.id}`);
});

test('a new edition is compared with every other, and not with itself', () => {
  assert.deepEqual(lookalikesOf(SALT_3, [SALT_1, KITE, SALT_2, SALT_3]).map(({ id, why }) => [id, why]), [['salt-road-1', 'volume'], ['salt-road-2', 'volume']]);
  assert.deepEqual(lookalikesOf(KITE_OTHER_HOUSE, [KITE, KITE_REPRINT, SALT_1]), []);
});

test('groups join everything linked by pairs and leave out editions with no look-alike', () => {
  assert.deepEqual(groups([KITE_REPRINT, SALT_3, BLANK_A, KITE_OTHER_HOUSE, SALT_1, KITE, BLANK_B, SALT_2]), [
    ['kite-season', 'kite-season-2nd'], ['ledger-grey-a', 'ledger-grey-b'], ['salt-road-1', 'salt-road-2', 'salt-road-3'],
  ]);
  const chain = [spine('a', KITE.words, { heightMm: 210 }), spine('b', KITE.words, { heightMm: 213 }), spine('c', KITE.words, { heightMm: 216 })];
  assert.equal(alike(chain[0], chain[2]), null);
  assert.deepEqual(groups(chain), [['a', 'b', 'c']]);
  assert.deepEqual(groups([KITE, SALT_1]), []);
});

test('a spine without its edition, or an edition described twice, is refused', () => {
  assert.throws(() => groups([KITE, { words: KITE.words }]), /needs its edition/);
  assert.throws(() => groups([KITE, { ...KITE_REPRINT, id: 'kite-season' }]), /one spine descriptor/);
  assert.throws(() => lookalikesOf({ id: '' }, [KITE]), /needs its edition/);
});
