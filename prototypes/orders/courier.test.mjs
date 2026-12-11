// node --test : the courier interface, the registry and the two made-up couriers' prices, words and keys.
import test from 'node:test'; import assert from 'node:assert/strict';
import { COURIER_CALLS, CourierError, SAMPLE_A_WORDS, SAMPLE_B_WORDS, createRegistry, sampleA, sampleB } from './courier.js';
import { STATES, takeOrder } from './order.js';
import { SHOP, by, fakeSecrets, fakeService, orderInput } from './fakes.mjs';

const KEYS = { SAMPLE_A_KEY: 'key-for-a', SAMPLE_B_TOKEN: 'token-for-b' };
const PARCEL = { weightG: 1105, outerMm: { w: 236, h: 166, d: 106 }, collectTaka: 1250 };
const BULKY = { weightG: 400, outerMm: { w: 328, h: 248, d: 158 }, collectTaka: 0 };
const DHAKA = { area: 'Kathalbagan', district: 'Dhaka' };
const RAJSHAHI = { area: 'Shaheb Bazar', district: 'Rajshahi' };
const order = takeOrder(orderInput(), by('Tuli', '2026-12-11T10:00:00Z'));
const quiet = { secret: fakeSecrets(KEYS).secret, send: fakeService({}).send };

test('the registry gives a courier by name and refuses one that lacks a call', () => {
  const couriers = createRegistry();
  couriers.add('sample-a', sampleA);
  couriers.add('sample-b', sampleB);
  couriers.add('half', () => ({ quote() {}, book() {} }));
  assert.deepEqual(couriers.names(), ['sample-a', 'sample-b', 'half']);
  for (const name of ['sample-a', 'sample-b']) {
    const adapter = couriers.use(name, quiet);
    assert.deepEqual(Object.keys(adapter).sort(), [...COURIER_CALLS].sort());
  }
  assert.throws(() => couriers.use('half', quiet), (error) => error instanceof CourierError && /lacks: track, cancel, statement/.test(error.message));
  assert.throws(() => couriers.use('sample-c', quiet), /no courier called sample-c/);
  assert.throws(() => couriers.add('sample-a', sampleB), /already listed/);
});

test('sample-a prices by same or other district, in 500 g steps of real weight', () => {
  const a = sampleA(quiet);
  assert.deepEqual(a.quote(PARCEL, SHOP, DHAKA), { courier: 'sample-a', taka: 90, zone: 'same', chargedG: 1105 });
  assert.equal(a.quote(PARCEL, SHOP, RAJSHAHI).taka, 170);
  assert.equal(a.quote({ ...PARCEL, weightG: 500 }, SHOP, DHAKA).taka, 60);
  assert.equal(a.quote({ ...PARCEL, weightG: 501 }, SHOP, DHAKA).taka, 75);
  assert.equal(a.quote(BULKY, SHOP, DHAKA).taka, 60);
});

test('sample-b prices by metro or country, in 1 kg steps, and counts a bulky parcel by its size', () => {
  const b = sampleB(quiet);
  assert.deepEqual(b.quote(PARCEL, SHOP, DHAKA), { courier: 'sample-b', taka: 90, zone: 'metro', chargedG: 1105 });
  assert.equal(b.quote(PARCEL, SHOP, RAJSHAHI).taka, 140);
  assert.deepEqual(b.quote(BULKY, SHOP, RAJSHAHI), { courier: 'sample-b', taka: 170, zone: 'country', chargedG: 2571 });
  assert.equal(b.quote(BULKY, SHOP, DHAKA).taka, 110);
});

test('a quote is always whole Taka and needs weight, size where used, and both districts', () => {
  for (const adapter of [sampleA(quiet), sampleB(quiet)]) {
    for (let weightG = 1; weightG <= 6000; weightG += 137) {
      assert.ok(Number.isSafeInteger(adapter.quote({ ...PARCEL, weightG }, SHOP, RAJSHAHI).taka));
    }
    assert.throws(() => adapter.quote({ ...PARCEL, weightG: undefined }, SHOP, DHAKA), /no weight/);
    assert.throws(() => adapter.quote(PARCEL, SHOP, { area: 'Kathalbagan' }), /receiving district/);
    assert.throws(() => adapter.quote(PARCEL, {}, DHAKA), /sending district/);
  }
  assert.throws(() => sampleB(quiet).quote({ weightG: 400 }, SHOP, DHAKA), /no size/);
});

test('booking sends each courier its own shape, with the key asked for by name at that moment', () => {
  const secrets = fakeSecrets(KEYS);
  const serviceA = fakeService({ create: () => ({ consignment: 'SA-0001' }) });
  const a = sampleA({ secret: secrets.secret, send: serviceA.send });
  assert.deepEqual(secrets.asked, []);
  assert.deepEqual(a.book(PARCEL, order), { ref: 'SA-0001' });
  assert.deepEqual(secrets.asked, ['SAMPLE_A_KEY']);
  assert.deepEqual(serviceA.seen, [{
    call: 'create', key: 'key-for-a',
    body: {
      merchant_order: 'B-1042', name: 'Rumana Testwala', phone: '01700000000',
      address: 'House 0, Road 0, Nowhere Lane, Kathalbagan, Dhaka', grams: 1105, cod: 1250,
    },
  }]);

  const serviceB = fakeService({ 'shipments.new': () => ({ tracking_no: 'SB/77' }) });
  const b = sampleB({ secret: secrets.secret, send: serviceB.send });
  assert.deepEqual(b.book(PARCEL, order), { ref: 'SB/77' });
  assert.equal(serviceB.seen[0].key, 'token-for-b');
  assert.equal(serviceB.seen[0].body.kg, 1.105);
  assert.equal(serviceB.seen[0].body.cash, '1250.00');
  assert.throws(() => b.book({ ...PARCEL, collectTaka: 12.5 }, order), /whole Taka/);
  assert.throws(() => a.book({ weightG: 1105 }, order), /whole Taka/);
});

test('each courier\'s own words are turned into the order\'s states; an unknown word gives no state', () => {
  for (const words of [SAMPLE_A_WORDS, SAMPLE_B_WORDS]) {
    assert.ok(Object.values(words).every((state) => STATES.includes(state)));
  }
  const a = sampleA({ ...quiet, send: fakeService({ status: (body) => ({ status: body.consignment }) }).send });
  assert.deepEqual(a.track('IN_TRANSIT'), { ref: 'IN_TRANSIT', word: 'IN_TRANSIT', state: 'on_the_way' });
  assert.equal(a.track('CUSTOMER_REFUSED').state, 'refused');
  assert.equal(a.track('ON_HOLD').state, null);
  assert.equal(a.track('toString').state, null);
  const b = sampleB({ ...quiet, send: fakeService({ 'shipments.state': (body) => ({ state: body.tracking_no }) }).send });
  assert.deepEqual(b.track('out-for-delivery'), { ref: 'out-for-delivery', word: 'out-for-delivery', state: 'on_the_way' });
  assert.equal(b.track('door-refusal').state, 'refused');
  assert.equal(b.track('hub').state, 'handed_over');
  assert.equal(b.track('IN_TRANSIT').state, null);
});

test('cancel says whether the courier could still stop the parcel', () => {
  const a = sampleA({ ...quiet, send: fakeService({ cancel: (body) => ({ ok: body.consignment === 'SA-0001' }) }).send });
  assert.deepEqual(a.cancel('SA-0001'), { ref: 'SA-0001', cancelled: true });
  assert.deepEqual(a.cancel('SA-0002'), { ref: 'SA-0002', cancelled: false });
  const b = sampleB({ ...quiet, send: fakeService({ 'shipments.stop': () => ({ result: 'too-late' }) }).send });
  assert.deepEqual(b.cancel('SB/77'), { ref: 'SB/77', cancelled: false });
});

test('both statements come out in one shape, in whole Taka', () => {
  const period = { from: '2026-12-01', to: '2026-12-07' };
  const line = { ref: 'X-1', orderNo: 'B-1042', collected: 1250, charge: 13, paidOver: 1237 };
  const serviceA = fakeService({ payout: () => ({ rows: [{ consignment: 'X-1', merchant_order: 'B-1042', collected: 1250, fee: 13, paid: 1237 }] }) });
  assert.deepEqual(sampleA({ ...quiet, send: serviceA.send }).statement(period), [line]);
  assert.deepEqual(serviceA.seen[0].body, period);
  const entry = { tracking_no: 'X-1', reference: 'B-1042', cash: '1250.00', service: '13.00', remitted: '1237.00' };
  const serviceB = fakeService({ remittance: () => ({ entries: [entry] }) });
  assert.deepEqual(sampleB({ ...quiet, send: serviceB.send }).statement(period), [line]);
  assert.deepEqual(serviceB.seen[0].body, { since: '2026-12-01', until: '2026-12-07' });
  const paisa = fakeService({ remittance: () => ({ entries: [{ ...entry, service: '12.50' }] }) });
  assert.throws(() => sampleB({ ...quiet, send: paisa.send }).statement(period), /charge is not whole Taka: 12.50/);
  const blank = fakeService({ payout: () => ({ rows: [{ consignment: 'X-1', merchant_order: 'B-1042', collected: 1250, fee: 13 }] }) });
  assert.throws(() => sampleA({ ...quiet, send: blank.send }).statement(period), /paid over is not whole Taka/);
});

test('a parcel with a book never weighed is priced, flagged, and not booked with any courier', () => {
  const couriers = createRegistry();
  couriers.add('sample-a', sampleA);
  couriers.add('sample-b', sampleB);
  const guessed = { ...PARCEL, estimatedSkus: ['bk-ferry'] };
  for (const name of couriers.names()) {
    const service = fakeService({ create: () => ({ consignment: 'SA-0001' }), 'shipments.new': () => ({ tracking_no: 'SB/77' }) });
    const courier = couriers.use(name, { secret: fakeSecrets(KEYS).secret, send: service.send });
    assert.deepEqual(courier.quote(guessed, SHOP, DHAKA), { ...courier.quote(PARCEL, SHOP, DHAKA), weightEstimated: true, estimatedSkus: ['bk-ferry'] });
    assert.deepEqual(Object.keys(courier.quote({ ...PARCEL, estimatedSkus: [] }, SHOP, DHAKA)), ['courier', 'taka', 'zone', 'chargedG']);
    assert.throws(() => courier.book(guessed, order), (error) => error instanceof CourierError
      && error.message === 'weigh before the courier is booked: The Ferry That Waited (bk-ferry)');
    assert.deepEqual(service.seen, []);
    assert.ok(courier.book({ ...PARCEL, estimatedSkus: [] }, order).ref);
    assert.equal(service.seen.length, 1);
  }
});
