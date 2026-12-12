// node --test : the parts together. One order goes from the first message to the money matched, and the same
// steps are run with each courier: only the courier's name changes, never the order code.
import test from 'node:test'; import assert from 'node:assert/strict';
import { expectedFrom, matchCod } from './cod.js';
import { createRegistry, sampleA, sampleB } from './courier.js';
import { TELLS_BY_DEFAULT, message } from './notify.js';
import { followCourier, move, takeOrder, toCollect } from './order.js';
import { planParcels } from './parcel.js';
import { BOOKS, PACKINGS, SHOP, by, fakeSecrets, fakeService, fakeStock, orderInput } from './fakes.mjs';

const T = (minute) => `2026-12-11T10:${String(minute).padStart(2, '0')}:00.000Z`;
const couriers = createRegistry();
couriers.add('sample-a', sampleA);
couriers.add('sample-b', sampleB);

// What each made-up courier's service answers: its own number for the parcel, its own words in turn, and a
// statement that pays over what it collected less a charge of 13 Taka.
const services = (wordsA, wordsB) => ({
  'sample-a': fakeService({
    create: () => ({ consignment: 'SA-0001' }),
    status: () => ({ status: wordsA.shift() }),
    cancel: () => ({ ok: true }),
    payout: () => ({ rows: [{ consignment: 'SA-0001', merchant_order: 'B-1042', collected: 1250, fee: 13, paid: 1237 }] }),
  }),
  'sample-b': fakeService({
    'shipments.new': () => ({ tracking_no: 'SB/77' }),
    'shipments.state': () => ({ state: wordsB.shift() }),
    'shipments.stop': () => ({ result: 'stopped' }),
    remittance: () => ({ entries: [{ tracking_no: 'SB/77', reference: 'B-1042', cash: '1250.00', service: '13.00', remitted: '1237.00' }] }),
  }),
});

// From a new order to its parcel booked and handed to the named courier.
const sendOut = (courierName, service, stock, sent) => {
  const courier = couriers.use(courierName, { secret: fakeSecrets({ SAMPLE_A_KEY: 'key-for-a', SAMPLE_B_TOKEN: 'token-for-b' }).secret, send: service.send });
  const step = (order, action, minute, details) => {
    const next = move(order, action, { ...by('Tuli', T(minute)), ...details }, stock);
    if (TELLS_BY_DEFAULT[next.state] && next.state !== order.state) sent.push(message(next.state, next.customer.language, next.number));
    return next;
  };
  let order = takeOrder(orderInput(), by('Tuli', T(0)));
  order = step(order, 'confirm', 1);
  order = step(order, 'pick', 2);
  const parcels = planParcels(order.lines.map((line) => ({ sku: line.sku, qty: line.qty, ...BOOKS[line.sku] })), PACKINGS);
  order = step(order, 'pack', 3, { parcels });
  const price = courier.quote(parcels[0], SHOP, order.address);
  const { ref } = courier.book({ ...parcels[0], collectTaka: toCollect(order) }, order);
  order = step(order, 'handOver', 4, { courier: courierName, refs: [ref] });
  return { courier, order, ref, price };
};

for (const courierName of ['sample-a', 'sample-b']) {
  test(`from order to money with ${courierName}: the same order code, another courier`, () => {
    const service = services(['PICKED', 'IN_TRANSIT', 'IN_TRANSIT', 'DELIVERED'], ['collected', 'hub', 'out-for-delivery', 'done'])[courierName];
    const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
    const sent = [];
    const out = sendOut(courierName, service, stock, sent);
    assert.equal(out.price.taka, 90);

    let order = out.order;
    const seen = [];
    for (let minute = 10; minute < 14; minute += 1) {
      order = followCourier(order, out.courier.track(out.ref).state, by(courierName, T(minute)));
      seen.push(order.state);
    }
    assert.deepEqual(seen, courierName === 'sample-a'
      ? ['handed_over', 'on_the_way', 'on_the_way', 'delivered']
      : ['handed_over', 'handed_over', 'on_the_way', 'delivered']);

    const result = matchCod(expectedFrom([order]), out.courier.statement({ from: '2026-12-08', to: '2026-12-14' }));
    assert.deepEqual(result.counts, { matched: 1, short: 0, over: 0, missing: 0, unknown: 0 });
    order = move(order, 'pay', { ...by('Owner', T(40)), taka: result.rows[0].paidOver }, stock);
    assert.equal(order.state, 'paid');
    assert.equal(order.received, 1237);
    assert.equal(order.shipment.courier, courierName);
    assert.deepEqual(expectedFrom([order]), []);
    assert.deepEqual(stock.free, { 'bk-kite': 0, 'bk-ferry': 0 });
    assert.deepEqual(sent, [
      'বিবলিওন: অর্ডার B-1042 নিশ্চিত হয়েছে। বই গোছানো হচ্ছে।',
      'বিবলিওন: অর্ডার B-1042 কুরিয়ারকে দেওয়া হয়েছে।',
    ]);
  });

  test(`a cancel after hand-over with ${courierName}: the courier is told, the books come back`, () => {
    const service = services([], [])[courierName];
    const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
    const out = sendOut(courierName, service, stock, []);
    let order = move(out.order, 'cancel', by('Tuli', T(10)), stock);
    assert.equal(order.returnAsked, true);
    assert.deepEqual(out.courier.cancel(out.ref), { ref: out.ref, cancelled: true });
    const back = [{ sku: 'bk-kite', qty: 2, place: 'R1-C2-S3' }, { sku: 'bk-ferry', qty: 1, place: 'R1-C2-S4' }];
    order = move(order, 'takeBack', { ...by('Tuli', T(50)), back }, stock);
    assert.equal(order.state, 'returned');
    assert.deepEqual(stock.free, { 'bk-kite': 2, 'bk-ferry': 1 });
    assert.deepEqual(expectedFrom([order]), []);
  });
}

test('a book never weighed: the checkout is quoted on its expected weight, the courier is booked only after the scale', () => {
  const service = services([], [])['sample-a'];
  const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const courier = couriers.use('sample-a', { secret: fakeSecrets({ SAMPLE_A_KEY: 'key-for-a' }).secret, send: service.send });
  const items = (ferry) => orderInput().lines.map((line) => ({ sku: line.sku, qty: line.qty, ...BOOKS[line.sku], ...(line.sku === 'bk-ferry' && ferry) }));
  const guessed = planParcels(items({ weightG: undefined, expectedWeightG: 540 }), PACKINGS);
  const checkout = courier.quote(guessed[0], SHOP, orderInput().address);
  assert.deepEqual([checkout.taka, checkout.weightEstimated, checkout.estimatedSkus], [90, true, ['bk-ferry']]);

  let order = takeOrder(orderInput(), by('Tuli', T(0)));
  for (const [minute, action] of ['confirm', 'pick'].entries()) order = move(order, action, by('Tuli', T(minute + 1)), stock);
  order = move(order, 'pack', { ...by('Tuli', T(3)), parcels: guessed }, stock);
  assert.throws(() => courier.book({ ...guessed[0], collectTaka: toCollect(order) }, order), /weigh before the courier is booked: The Ferry That Waited \(bk-ferry\)/);
  assert.throws(() => move(order, 'handOver', { ...by('Tuli', T(4)), courier: 'sample-a', refs: ['SA-0001'] }, stock), /weigh before the courier is booked/);
  assert.deepEqual([service.seen, order.state], [[], 'packed']);

  const weighed = planParcels(items({ weightG: 365 }), PACKINGS);
  order = move(order, 'weigh', { ...by('Tuli', T(5)), parcels: weighed }, stock);
  assert.equal(courier.quote(weighed[0], SHOP, order.address).weightEstimated, undefined);
  const { ref } = courier.book({ ...weighed[0], collectTaka: toCollect(order) }, order);
  order = move(order, 'handOver', { ...by('Tuli', T(6)), courier: 'sample-a', refs: [ref] }, stock);
  assert.deepEqual([order.state, service.seen.map((sent) => sent.body.grams)], ['handed_over', [1105]]);
});
