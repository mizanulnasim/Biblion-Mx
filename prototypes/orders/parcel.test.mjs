// node --test : choosing the bag or box, the parcel's weight and outer size, missing weights and splitting.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ParcelError, planParcels } from './parcel.js';
import { BOOKS, PACKINGS } from './fakes.mjs';

const item = (sku, qty, over = {}) => ({ sku, qty, ...BOOKS[sku], ...over });
const BIG = { size: { w: 220, h: 300, d: 40 }, weightG: 900 };

test('one thin book goes in the small bag', () => {
  assert.deepEqual(planParcels([item('bk-kite', 1)], PACKINGS), [{
    packing: 'bag-small', items: [{ sku: 'bk-kite', qty: 1 }], weightG: 310 + 8,
    outerMm: { w: 200, h: 280, d: 18 }, weightEstimated: false, estimatedSkus: [],
  }]);
});

test('three books: the smallest packing that takes the stack, with its own weight and walls added', () => {
  const [parcel, ...more] = planParcels([item('bk-ferry', 1), item('bk-kite', 2)], PACKINGS);
  assert.equal(more.length, 0);
  assert.equal(parcel.packing, 'box-small');
  assert.deepEqual(parcel.items, [{ sku: 'bk-kite', qty: 2 }, { sku: 'bk-ferry', qty: 1 }]);
  assert.equal(parcel.weightG, 310 + 310 + 365 + 120);
  assert.deepEqual(parcel.outerMm, { w: 236, h: 166, d: 106 });
});

test('a book however it was measured lies flat: the thinnest side is the thickness', () => {
  const upright = planParcels([item('bk-kite', 1, { size: { w: 18, h: 215, d: 140 } })], PACKINGS);
  assert.equal(upright[0].packing, 'bag-small');
});

test('a bag loses room to the thickness of what is in it', () => {
  const wide = { size: { w: 190, h: 270, d: 12 }, weightG: 300 };
  assert.equal(planParcels([{ sku: 'bk-atlas', qty: 1, ...wide }], PACKINGS)[0].packing, 'bag-large');
});

test('the weight limit counts as much as the size', () => {
  const heavy = planParcels([item('bk-kite', 1, { weightG: 1001 })], PACKINGS);
  assert.equal(heavy[0].packing, 'box-small');
});

test('a book with missing weight is packed at its expected weight and flagged', () => {
  const [parcel] = planParcels([item('bk-kite', 2), item('bk-ferry', 1, { weightG: undefined, expectedWeightG: 350 })], PACKINGS);
  assert.equal(parcel.weightG, 310 + 310 + 350 + 120);
  assert.equal(parcel.weightEstimated, true);
  assert.deepEqual(parcel.estimatedSkus, ['bk-ferry']);
  assert.throws(() => planParcels([item('bk-ferry', 1, { weightG: null })], PACKINGS), /bk-ferry: no weight and no expected weight/);
});

test('an order that fits nothing whole is split into several parcels', () => {
  const parcels = planParcels([{ sku: 'bk-album', qty: 7, ...BIG }], PACKINGS);
  assert.deepEqual(parcels.map((parcel) => parcel.packing), ['box-large', 'box-large', 'bag-large']);
  assert.deepEqual(parcels.map((parcel) => parcel.items[0].qty), [3, 3, 1]);
  assert.deepEqual(parcels.map((parcel) => parcel.weightG), [2960, 2960, 915]);
  assert.deepEqual(parcels[0].outerMm, { w: 328, h: 248, d: 158 });
});

test('a split by weight, and smaller books filling the room left in an open parcel', () => {
  const bricks = planParcels([{ sku: 'bk-brick', qty: 3, size: { w: 200, h: 300, d: 30 }, weightG: 2500 }, item('bk-kite', 1)], PACKINGS);
  assert.deepEqual(bricks.map((parcel) => parcel.items), [
    [{ sku: 'bk-brick', qty: 2 }, { sku: 'bk-kite', qty: 1 }],
    [{ sku: 'bk-brick', qty: 1 }],
  ]);
});

test('what cannot be packed is refused with the book named', () => {
  assert.throws(() => planParcels([{ sku: 'bk-map', qty: 1, size: { w: 500, h: 700, d: 10 }, weightG: 400 }], PACKINGS), (error) => error instanceof ParcelError && /bk-map/.test(error.message));
  assert.throws(() => planParcels([item('bk-kite', 1, { size: { w: 140, h: 215 } })], PACKINGS), /bk-kite: size/);
  assert.throws(() => planParcels([item('bk-kite', 0)], PACKINGS), /bk-kite: how many/);
  assert.throws(() => planParcels([], PACKINGS), /nothing to pack/);
  assert.throws(() => planParcels([item('bk-kite', 1)], []), /no bags or boxes/);
  assert.throws(() => planParcels([item('bk-kite', 1)], [{ ...PACKINGS[0], kind: 'crate' }]), /packing bag-small/);
});
