// The courier as a replaceable part. The rest of the app talks to "a courier" through five calls and never to a
// courier's own service; each courier is one adapter that meets them:
//
//   quote(parcel, from, to)  -> { courier, taka, zone, chargedG }     the delivery price, whole Taka
//   book(parcel, order)      -> { ref }                               asks for a pick-up; ref is the courier's number
//   track(ref)               -> { ref, word, state }                  word is the courier's own; state is one of
//                                                                     order.js STATES, or null for a word not known
//   cancel(ref)              -> { ref, cancelled }                    false when it is too late to stop
//   statement(period)        -> [{ ref, orderNo, collected, charge, paidOver }]   cash on delivery, whole Taka
//
// parcel is { weightG, outerMm: { w, h, d }, collectTaka, estimatedSkus }; from and to are { area, district };
// period is { from, to } as dates. estimatedSkus (as parcel.js gives them) are the books in the parcel that have
// never been weighed. Whatever the courier, a courier taken from the registry prices such a parcel on its expected
// weight and says so (weightEstimated and estimatedSkus on the quote), so the customer's checkout is not held up,
// and refuses to book it until the books have been on the scale. An adapter is made with two tools and holds nothing else:
//   secret(name)          gives a key by its name at the moment it is needed; keys are never written in this code
//   send(call, body, key) carries one request to the courier's service and returns its answer. Here it is always
//                         a stand-in: this prototype reaches no network.
// The two adapters below are for made-up couriers with different prices, words and answer shapes.

import { isTaka, unweighed } from './order.js';

export const COURIER_CALLS = Object.freeze(['quote', 'book', 'track', 'cancel', 'statement']);

export class CourierError extends Error {
  constructor(message) { super(message); this.name = 'CourierError'; }
}

// The couriers the app knows, by name. `use` makes the named one ready and refuses an adapter that lacks a call.
export function createRegistry() {
  const makers = new Map();
  return {
    add(name, make) {
      if (makers.has(name)) throw new CourierError(`courier ${name} is already listed`);
      makers.set(name, make);
    },
    names: () => [...makers.keys()],
    use(name, tools) {
      if (!makers.has(name)) throw new CourierError(`no courier called ${name}`);
      const adapter = makers.get(name)(tools);
      const lacking = COURIER_CALLS.filter((call) => typeof adapter[call] !== 'function');
      if (lacking.length) throw new CourierError(`courier ${name} lacks: ${lacking.join(', ')}`);
      return {
        ...adapter,
        quote(parcel, from, to) {
          const estimatedSkus = parcel?.estimatedSkus ?? [];
          return { ...adapter.quote(parcel, from, to), ...(estimatedSkus.length > 0 && { weightEstimated: true, estimatedSkus }) };
        },
        book(parcel, order) {
          const books = unweighed([parcel], order.lines);
          if (books.length) throw new CourierError(`weigh before the courier is booked: ${books.join(', ')}`);
          return adapter.book(parcel, order);
        },
      };
    },
  };
}

const isGrams = (value) => Number.isSafeInteger(value) && value >= 1;
const weightOf = (parcel) => {
  if (!isGrams(parcel?.weightG)) throw new CourierError('the parcel has no weight');
  return parcel.weightG;
};
const districtOf = (place, which) => {
  if (typeof place?.district !== 'string' || place.district === '') throw new CourierError(`the ${which} district is needed`);
  return place.district;
};
const collectOf = (parcel) => {
  if (!isTaka(parcel?.collectTaka)) throw new CourierError('what to collect must be whole Taka');
  return parcel.collectTaka;
};
// The first step of weight at the base price, each further step (or part of one) at the step price.
const priced = (grams, rule) => rule.base + Math.max(0, Math.ceil(grams / rule.stepG) - 1) * rule.step;
const stateOf = (words, word) => (Object.hasOwn(words, word) ? words[word] : null);
const takaOf = (value, what) => {
  const taka = Number(value);
  if (value === '' || value === null || !isTaka(taka)) throw new CourierError(`statement ${what} is not whole Taka: ${value}`);
  return taka;
};

// sample-a: priced by whether the parcel stays in the sender's district, in steps of 500 g of real weight.
const A_PRICES = { same: { base: 60, stepG: 500, step: 15 }, other: { base: 120, stepG: 500, step: 25 } };
export const SAMPLE_A_WORDS = Object.freeze({
  PICKED: 'handed_over', IN_TRANSIT: 'on_the_way', DELIVERED: 'delivered', PARTIAL: 'part_delivered',
  CUSTOMER_REFUSED: 'refused', RTN_DONE: 'returned',
});

export function sampleA({ secret, send }) {
  const ask = (call, body) => send(call, body, secret('SAMPLE_A_KEY'));
  return {
    quote(parcel, from, to) {
      const zone = districtOf(from, 'sending') === districtOf(to, 'receiving') ? 'same' : 'other';
      const chargedG = weightOf(parcel);
      return { courier: 'sample-a', taka: priced(chargedG, A_PRICES[zone]), zone, chargedG };
    },
    book(parcel, order) {
      const { line, area, district } = order.address;
      const answer = ask('create', {
        merchant_order: order.number, name: order.customer.name, phone: order.customer.phone,
        address: `${line}, ${area}, ${district}`, grams: weightOf(parcel), cod: collectOf(parcel),
      });
      return { ref: answer.consignment };
    },
    track(ref) {
      const word = ask('status', { consignment: ref }).status;
      return { ref, word, state: stateOf(SAMPLE_A_WORDS, word) };
    },
    cancel(ref) {
      return { ref, cancelled: ask('cancel', { consignment: ref }).ok === true };
    },
    statement(period) {
      return ask('payout', { from: period.from, to: period.to }).rows.map((row) => ({
        ref: row.consignment,
        orderNo: row.merchant_order,
        collected: takaOf(row.collected, 'collected'),
        charge: takaOf(row.fee, 'charge'),
        paidOver: takaOf(row.paid, 'paid over'),
      }));
    },
  };
}

// sample-b: priced by whether the receiving district is one of its "metro" districts, in steps of 1 kg, on the
// greater of the real weight and the weight its size counts for (1 g for every 5 cubic centimetres). It speaks in
// kilograms and in money written with two decimals.
const B_METRO = ['Dhaka', 'Chattogram'];
const B_PRICES = { metro: { base: 70, stepG: 1000, step: 20 }, country: { base: 110, stepG: 1000, step: 30 } };
export const SAMPLE_B_WORDS = Object.freeze({
  collected: 'handed_over', hub: 'handed_over', 'out-for-delivery': 'on_the_way', done: 'delivered',
  'part-done': 'part_delivered', 'door-refusal': 'refused', 'back-at-merchant': 'returned',
});

export function sampleB({ secret, send }) {
  const ask = (call, body) => send(call, body, secret('SAMPLE_B_TOKEN'));
  return {
    quote(parcel, from, to) {
      districtOf(from, 'sending');
      const zone = B_METRO.includes(districtOf(to, 'receiving')) ? 'metro' : 'country';
      const { w, h, d } = parcel.outerMm ?? {};
      if (![w, h, d].every(isGrams)) throw new CourierError('the parcel has no size');
      const chargedG = Math.max(weightOf(parcel), Math.ceil((w * h * d) / 5000));
      return { courier: 'sample-b', taka: priced(chargedG, B_PRICES[zone]), zone, chargedG };
    },
    book(parcel, order) {
      const answer = ask('shipments.new', {
        reference: order.number,
        recipient: { name: order.customer.name, mobile: order.customer.phone, ...order.address },
        kg: weightOf(parcel) / 1000,
        cash: `${collectOf(parcel)}.00`,
      });
      return { ref: answer.tracking_no };
    },
    track(ref) {
      const word = ask('shipments.state', { tracking_no: ref }).state;
      return { ref, word, state: stateOf(SAMPLE_B_WORDS, word) };
    },
    cancel(ref) {
      return { ref, cancelled: ask('shipments.stop', { tracking_no: ref }).result === 'stopped' };
    },
    statement(period) {
      return ask('remittance', { since: period.from, until: period.to }).entries.map((entry) => ({
        ref: entry.tracking_no,
        orderNo: entry.reference,
        collected: takaOf(entry.cash, 'collected'),
        charge: takaOf(entry.service, 'charge'),
        paidOver: takaOf(entry.remitted, 'paid over'),
      }));
    },
  };
}
