// node --test : the order's moves, their guards, the stock calls and the checks on what is sent in.
import test from 'node:test'; import assert from 'node:assert/strict';
import { OrderError, STATES, followCourier, move, takeOrder, toCollect } from './order.js';
import { by, fakeStock, orderInput } from './fakes.mjs';

const T = (minute) => `2026-12-11T10:${String(minute).padStart(2, '0')}:00.000Z`;
const PARCELS = [{ packing: 'box-small', weightG: 1105 }];
const fields = (run) => {
  try { run(); } catch (error) {
    assert.ok(error instanceof OrderError, String(error));
    return error.problems.map((problem) => problem.field);
  }
  return assert.fail('nothing was refused');
};

// Takes a new order through the named moves, one minute apart.
const upTo = (stock, ...actions) => {
  const details = { pack: { parcels: PARCELS }, handOver: { courier: 'sample-a', refs: ['SA-0001'] } };
  return actions.reduce(
    (order, action, index) => move(order, action, { ...by('Tuli', T(index + 1)), ...details[action] }, stock),
    takeOrder(orderInput(), by('Tuli', T(0))),
  );
};

test('the happy path: taken to paid, each step with who and when', () => {
  const stock = fakeStock({ 'bk-kite': 5, 'bk-ferry': 1 });
  const order = upTo(stock, 'confirm', 'pick', 'pack', 'handOver', 'onTheWay', 'deliver');
  assert.equal(toCollect(order), 1250);
  const paid = move(order, 'pay', { ...by('Owner', T(30)), taka: 1237 }, stock);
  assert.equal(paid.state, 'paid');
  assert.equal(paid.received, 1237);
  assert.deepEqual(paid.steps.map((step) => step.state), ['taken', 'confirmed', 'picked', 'packed', 'handed_over', 'on_the_way', 'delivered', 'paid']);
  assert.deepEqual(paid.steps.at(-1), { move: 'pay', state: 'paid', by: 'Owner', at: T(30) });
  assert.ok(paid.steps.every((step) => STATES.includes(step.state)));
  assert.deepEqual(stock.calls, [['hold', 'B-1042'], ['leave', 'B-1042']]);
  assert.deepEqual(stock.free, { 'bk-kite': 3, 'bk-ferry': 0 });
  assert.deepEqual(stock.held, { 'bk-kite': 0, 'bk-ferry': 0 });
});

test('a move returns a new order and leaves the old one as it was', () => {
  const taken = takeOrder(orderInput(), by('Tuli', T(0)));
  const confirmed = move(taken, 'confirm', by('Tuli', T(1)), fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 }));
  assert.equal(taken.state, 'taken');
  assert.equal(taken.steps.length, 1);
  assert.equal(confirmed.state, 'confirmed');
});

test('stock is held on confirm; an order that cannot be held stays taken', () => {
  const stock = fakeStock({ 'bk-kite': 1, 'bk-ferry': 1 });
  const taken = takeOrder(orderInput(), by('Tuli', T(0)));
  assert.throws(() => move(taken, 'confirm', by('Tuli', T(1)), stock), /not enough copies of bk-kite/);
  assert.deepEqual(stock.calls, []);
  assert.deepEqual(stock.free, { 'bk-kite': 1, 'bk-ferry': 1 });
});

test('guards: steps cannot be skipped or made twice', () => {
  const stock = fakeStock({ 'bk-kite': 5, 'bk-ferry': 5 });
  const confirmed = upTo(stock, 'confirm');
  assert.deepEqual(fields(() => move(confirmed, 'pack', { ...by('Tuli', T(5)), parcels: PARCELS }, stock)), ['state']);
  assert.deepEqual(fields(() => move(confirmed, 'confirm', by('Tuli', T(5)), stock)), ['state']);
  assert.deepEqual(fields(() => move(confirmed, 'deliver', by('Tuli', T(5)), stock)), ['state']);
  assert.deepEqual(fields(() => move(confirmed, 'pay', { ...by('Tuli', T(5)), taka: 1250 }, stock)), ['state']);
  assert.deepEqual(fields(() => move(confirmed, 'fly', by('Tuli', T(5)), stock)), ['move']);
  assert.deepEqual(fields(() => move(confirmed, 'constructor', by('Tuli', T(5)), stock)), ['move']);
  const packed = upTo(fakeStock({ 'bk-kite': 5, 'bk-ferry': 5 }), 'confirm', 'pick', 'pack');
  assert.deepEqual(fields(() => move(packed, 'takeBack', { ...by('Tuli', T(9)), back: [] }, stock)), ['state']);
  assert.deepEqual(stock.calls, [['hold', 'B-1042']]);
});

test('every move needs who and when, and time does not run backwards', () => {
  const stock = fakeStock({ 'bk-kite': 5, 'bk-ferry': 5 });
  const confirmed = upTo(stock, 'confirm');
  assert.deepEqual(fields(() => move(confirmed, 'pick', undefined, stock)), ['by', 'at']);
  assert.deepEqual(fields(() => move(confirmed, 'pick', { by: ' ', at: 'yesterday' }, stock)), ['by', 'at']);
  assert.deepEqual(fields(() => move(confirmed, 'pick', by('Tuli', T(0)), stock)), ['at']);
});

test('pack and hand-over need their parcels and one courier number for each', () => {
  const stock = fakeStock({ 'bk-kite': 5, 'bk-ferry': 5 });
  const picked = upTo(stock, 'confirm', 'pick');
  assert.deepEqual(fields(() => move(picked, 'pack', by('Tuli', T(5)), stock)), ['parcels']);
  assert.deepEqual(fields(() => move(picked, 'pack', { ...by('Tuli', T(5)), parcels: [{ packing: 'box-small', weightG: 0.5 }] }, stock)), ['parcels[0].weightG']);
  const packed = move(picked, 'pack', { ...by('Tuli', T(5)), parcels: [...PARCELS, { packing: 'bag-small', weightG: 318 }] }, stock);
  assert.deepEqual(fields(() => move(packed, 'handOver', { ...by('Tuli', T(6)), courier: 'sample-a', refs: ['SA-0001'] }, stock)), ['refs']);
  assert.deepEqual(fields(() => move(packed, 'handOver', { ...by('Tuli', T(6)), courier: 'sample-a', refs: ['SA-0001', 'SA-0001'] }, stock)), ['refs']);
  assert.deepEqual(fields(() => move(packed, 'handOver', { ...by('Tuli', T(6)), refs: ['SA-0001', 'SA-0002'] }, stock)), ['courier']);
  assert.deepEqual(stock.calls, [['hold', 'B-1042']]);
  const out = move(packed, 'handOver', { ...by('Tuli', T(6)), courier: 'sample-a', refs: ['SA-0001', 'SA-0002'] }, stock);
  assert.deepEqual(out.shipment, { courier: 'sample-a', refs: ['SA-0001', 'SA-0002'] });
});

test('cancel before confirming touches no stock; cancel before hand-over releases the hold', () => {
  const untouched = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const early = move(takeOrder(orderInput(), by('Tuli', T(0))), 'cancel', by('Tuli', T(1)), untouched);
  assert.equal(early.state, 'cancelled');
  assert.deepEqual(untouched.calls, []);

  const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const packed = upTo(stock, 'confirm', 'pick', 'pack');
  assert.deepEqual(stock.free, { 'bk-kite': 0, 'bk-ferry': 0 });
  const cancelled = move(packed, 'cancel', by('Tuli', T(9)), stock);
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(toCollect(cancelled), 0);
  assert.deepEqual(stock.free, { 'bk-kite': 2, 'bk-ferry': 1 });
  assert.deepEqual(stock.calls.at(-1), ['release', 'B-1042']);
  assert.deepEqual(fields(() => move(cancelled, 'confirm', by('Tuli', T(10)), stock)), ['state']);
});

test('cancel after hand-over becomes a return, and ends when the copies are back', () => {
  const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const out = upTo(stock, 'confirm', 'pick', 'pack', 'handOver');
  assert.deepEqual(fields(() => move(out, 'takeBack', { ...by('Tuli', T(9)), back: [] }, stock)), ['state']);
  const asked = move(out, 'cancel', by('Tuli', T(10)), stock);
  assert.equal(asked.state, 'handed_over');
  assert.equal(asked.returnAsked, true);
  assert.ok(!stock.calls.some(([call]) => call === 'release'));
  assert.deepEqual(fields(() => move(asked, 'cancel', by('Tuli', T(11)), stock)), ['state']);
  const back = [{ sku: 'bk-kite', qty: 2, place: 'R1-C2-S3' }, { sku: 'bk-ferry', qty: 1, place: 'R1-C2-S4' }];
  const returned = move(asked, 'takeBack', { ...by('Tuli', T(20)), back }, stock);
  assert.equal(returned.state, 'returned');
  assert.equal(toCollect(returned), 0);
  assert.deepEqual(stock.free, { 'bk-kite': 2, 'bk-ferry': 1 });
});

test('refused at the door: back into stock at a named place, a damaged copy kept apart', () => {
  const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const refused = move(upTo(stock, 'confirm', 'pick', 'pack', 'handOver', 'onTheWay'), 'refuse', by('sample-a', T(10)), stock);
  assert.equal(refused.state, 'refused');
  assert.equal(toCollect(refused), 0);
  assert.deepEqual(fields(() => move(refused, 'pay', { ...by('Owner', T(11)), taka: 0 }, stock)), ['state']);
  const short = [{ sku: 'bk-kite', qty: 1, place: 'R1-C2-S3' }, { sku: 'bk-ferry', qty: 1, place: 'R1-C2-S4' }];
  assert.deepEqual(fields(() => move(refused, 'takeBack', { ...by('Tuli', T(12)), back: short }, stock)), ['back']);
  const noPlace = [{ sku: 'bk-kite', qty: 2 }, { sku: 'bk-ferry', qty: 1, place: 'R1-C2-S4' }];
  assert.deepEqual(fields(() => move(refused, 'takeBack', { ...by('Tuli', T(12)), back: noPlace }, stock)), ['back[0].place']);
  const back = [
    { sku: 'bk-kite', qty: 1, place: 'R1-C2-S3' }, { sku: 'bk-kite', qty: 1, place: 'damaged' },
    { sku: 'bk-ferry', qty: 1, place: 'R1-C2-S4' },
  ];
  const returned = move(refused, 'takeBack', { ...by('Tuli', T(12)), back }, stock);
  assert.equal(returned.state, 'returned');
  assert.deepEqual(stock.free, { 'bk-kite': 1, 'bk-ferry': 1 });
  assert.deepEqual(stock.places, { 'R1-C2-S3': 1, damaged: 1, 'R1-C2-S4': 1 });
  assert.deepEqual(fields(() => move(returned, 'takeBack', { ...by('Tuli', T(13)), back }, stock)), ['state']);
});

test('part delivery: the customer pays for what was kept; the rest comes back, even after the money', () => {
  const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const out = upTo(stock, 'confirm', 'pick', 'pack', 'handOver', 'onTheWay');
  const all = [{ sku: 'bk-kite', qty: 2 }, { sku: 'bk-ferry', qty: 1 }];
  assert.deepEqual(fields(() => move(out, 'partDeliver', { ...by('Tuli', T(10)), delivered: all }, stock)), ['delivered']);
  assert.deepEqual(fields(() => move(out, 'partDeliver', { ...by('Tuli', T(10)), delivered: [] }, stock)), ['delivered']);
  assert.deepEqual(fields(() => move(out, 'partDeliver', { ...by('Tuli', T(10)), delivered: [{ sku: 'bk-kite', qty: 3 }] }, stock)), ['delivered[0].qty']);
  assert.deepEqual(fields(() => move(out, 'partDeliver', { ...by('Tuli', T(10)), delivered: [{ sku: 'bk-moon', qty: 1 }] }, stock)), ['delivered[0].sku']);
  const part = move(out, 'partDeliver', { ...by('Tuli', T(10)), delivered: [{ sku: 'bk-kite', qty: 1 }] }, stock);
  assert.equal(part.state, 'part_delivered');
  assert.equal(toCollect(part), 350 + 70);
  const paid = move(part, 'pay', { ...by('Owner', T(20)), taka: 410 }, stock);
  assert.equal(toCollect(paid), 420);
  const back = [{ sku: 'bk-kite', qty: 1, place: 'R1-C2-S3' }, { sku: 'bk-ferry', qty: 1, place: 'R1-C2-S4' }];
  const settled = move(paid, 'takeBack', { ...by('Tuli', T(30)), back }, stock);
  assert.equal(settled.state, 'paid');
  assert.deepEqual(settled.lines.map((line) => [line.delivered, line.back]), [[1, 1], [0, 1]]);
  assert.deepEqual(stock.free, { 'bk-kite': 1, 'bk-ferry': 1 });
  assert.deepEqual(fields(() => move(settled, 'takeBack', { ...by('Tuli', T(31)), back }, stock)), ['state']);
});

test('an advance is taken off what the courier collects', () => {
  const order = takeOrder(orderInput({ advance: 500 }), by('Tuli', T(0)));
  assert.equal(toCollect(order), 750);
  assert.equal(toCollect(takeOrder(orderInput({ advance: 1250 }), by('Tuli', T(0)))), 0);
});

test('followCourier makes only the moves a courier can report, and is safe to repeat', () => {
  const stock = fakeStock({ 'bk-kite': 2, 'bk-ferry': 1 });
  const out = upTo(stock, 'confirm', 'pick', 'pack', 'handOver');
  assert.equal(followCourier(out, 'handed_over', by('sample-a', T(10))), out);
  const moving = followCourier(out, 'on_the_way', by('sample-a', T(11)));
  assert.equal(moving.state, 'on_the_way');
  assert.equal(followCourier(moving, 'on_the_way', by('sample-a', T(12))), moving);
  assert.equal(followCourier(moving, 'part_delivered', by('sample-a', T(12))), moving);
  assert.equal(followCourier(moving, 'returned', by('sample-a', T(12))), moving);
  assert.equal(followCourier(moving, null, by('sample-a', T(12))), moving);
  const done = followCourier(moving, 'delivered', by('sample-a', T(13)));
  assert.equal(done.state, 'delivered');
  assert.equal(followCourier(done, 'on_the_way', by('sample-a', T(14))), done);
});

test('a good order is cleaned: phone as 11 digits, spaces trimmed, unknown fields dropped', () => {
  const order = takeOrder(orderInput({
    customer: { name: '  Rumana Testwala ', phone: '+88 ০১৭০০-০০০০০০', language: 'bn', admin: true },
    state: 'paid', received: 99999,
  }), by('Tuli', T(0)));
  assert.equal(order.customer.phone, '01700000000');
  assert.deepEqual(order.customer, { name: 'Rumana Testwala', phone: '01700000000', language: 'bn' });
  assert.equal(order.state, 'taken');
  assert.equal(order.received, null);
  assert.equal(order.deliveryCharge, 70);
  assert.equal(order.advance, 0);
});

test('bad input is rejected, with every problem named', () => {
  const taken = (over) => fields(() => takeOrder(orderInput(over), by('Tuli', T(0))));
  assert.deepEqual(taken({ customer: { name: 'R', phone: '0170000000', language: 'fr' } }), ['customer.name', 'customer.phone', 'customer.language']);
  assert.deepEqual(taken({ customer: { name: 'Rumana\u0000Testwala', phone: '02700000000', language: 'en' } }), ['customer.name', 'customer.phone']);
  assert.deepEqual(taken({ customer: { name: 'Rumana Testwala', phone: 1700000000, language: 'en' } }), ['customer.phone']);
  assert.deepEqual(taken({ address: { line: 'x', area: '', district: 7 } }), ['address.line', 'address.area', 'address.district']);
  assert.deepEqual(taken({ address: null }), ['address.line', 'address.area', 'address.district']);
  assert.deepEqual(taken({ lines: [] }), ['lines']);
  assert.deepEqual(taken({ lines: 'two books' }), ['lines']);
  assert.deepEqual(taken({ lines: [{ sku: 'bk-kite', title: 'Kite Season', qty: 0, price: 350 }] }), ['lines[0].qty']);
  assert.deepEqual(taken({ lines: [{ sku: 'bk-kite', title: 'Kite Season', qty: 1.5, price: 349.5 }] }), ['lines[0].qty', 'lines[0].price']);
  assert.deepEqual(taken({ lines: [{ sku: 'bk-kite', title: 'Kite Season', qty: '2', price: -1 }] }), ['lines[0].qty', 'lines[0].price']);
  assert.deepEqual(taken({ lines: [null] }), ['lines[0].sku', 'lines[0].title', 'lines[0].qty', 'lines[0].price']);
  const twice = { sku: 'bk-kite', title: 'Kite Season', qty: 1, price: 350 };
  assert.deepEqual(taken({ lines: [twice, twice] }), ['lines[1].sku']);
  assert.deepEqual(taken({ deliveryCharge: 70.5, advance: '100' }), ['deliveryCharge', 'advance']);
  assert.deepEqual(taken({ advance: 1251 }), ['advance']);
  assert.deepEqual(taken({ number: '', source: 'carrier pigeon' }), ['number', 'source']);
  assert.deepEqual(taken({ note: 'x'.repeat(301) }), ['note']);
  assert.deepEqual(fields(() => takeOrder(null, by('Tuli', T(0)))).slice(0, 2), ['number', 'source']);
  assert.deepEqual(fields(() => takeOrder(orderInput(), { by: 'Tuli' })), ['at']);
});

test('a book never weighed is packed on its expected weight, and must be weighed before hand-over', () => {
  const stock = fakeStock({ 'bk-kite': 5, 'bk-ferry': 5 });
  const picked = upTo(stock, 'confirm', 'pick');
  const guessed = [{ packing: 'box-small', weightG: 1090, estimatedSkus: ['bk-ferry'] }];
  const packed = move(picked, 'pack', { ...by('Tuli', T(5)), parcels: guessed }, stock);
  assert.deepEqual(packed.parcels, [{ packing: 'box-small', weightG: 1090, estimatedSkus: ['bk-ferry'] }]);
  const handOver = { ...by('Tuli', T(7)), courier: 'sample-a', refs: ['SA-0001'] };
  assert.throws(() => move(packed, 'handOver', handOver, stock), (error) => error instanceof OrderError
    && error.message === 'parcels: weigh before the courier is booked: The Ferry That Waited (bk-ferry)');
  assert.deepEqual(stock.calls, [['hold', 'B-1042']]);
  assert.deepEqual(fields(() => move(packed, 'weigh', { ...by('Tuli', T(6)), parcels: guessed }, stock)), ['parcels']);
  const weighed = move(packed, 'weigh', { ...by('Tuli', T(6)), parcels: PARCELS }, stock);
  assert.deepEqual(weighed.parcels, [{ packing: 'box-small', weightG: 1105, estimatedSkus: [] }]);
  assert.deepEqual(weighed.steps.at(-1), { move: 'weigh', state: 'packed', by: 'Tuli', at: T(6) });
  assert.equal(move(weighed, 'handOver', handOver, stock).state, 'handed_over');
});

test('several unweighed books are all named, each once; a book of another order is refused; only a packed order is weighed', () => {
  const stock = fakeStock({ 'bk-kite': 5, 'bk-ferry': 5 });
  const picked = upTo(stock, 'confirm', 'pick');
  const parcels = [{ packing: 'bag-small', weightG: 600, estimatedSkus: ['bk-kite'] }, { packing: 'bag-small', weightG: 660, estimatedSkus: ['bk-kite', 'bk-ferry'] }];
  const packed = move(picked, 'pack', { ...by('Tuli', T(5)), parcels }, stock);
  assert.throws(() => move(packed, 'handOver', { ...by('Tuli', T(6)), courier: 'sample-a', refs: ['SA-1', 'SA-2'] }, stock),
    /weigh before the courier is booked: Kite Season \(bk-kite\), The Ferry That Waited \(bk-ferry\)$/);
  assert.deepEqual(fields(() => move(picked, 'pack', { ...by('Tuli', T(5)), parcels: [{ ...PARCELS[0], estimatedSkus: ['bk-atlas'] }] }, stock)), ['parcels[0].estimatedSkus']);
  assert.deepEqual(fields(() => move(picked, 'pack', { ...by('Tuli', T(5)), parcels: [{ ...PARCELS[0], estimatedSkus: 'bk-kite' }] }, stock)), ['parcels[0].estimatedSkus']);
  assert.deepEqual(fields(() => move(picked, 'weigh', { ...by('Tuli', T(5)), parcels: PARCELS }, stock)), ['state']);
});
