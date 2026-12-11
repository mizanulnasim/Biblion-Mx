// Stand-ins used by the tests only: a stock that counts copies, the two made-up couriers' services, a made-up
// order and the shop's packings. Every person, address, title and number here is invented.

// A stock that keeps free, held and out counts for each book and writes down every call.
export function fakeStock(free) {
  const stock = { free: { ...free }, held: {}, places: {}, calls: [] };
  const each = (copies, change) => copies.forEach((copy) => change(copy.sku, copy.qty, copy.place));
  return Object.assign(stock, {
    hold(orderNo, copies) {
      const lacking = copies.find((copy) => (stock.free[copy.sku] ?? 0) < copy.qty);
      if (lacking) throw new Error(`not enough copies of ${lacking.sku}`);
      each(copies, (sku, qty) => { stock.free[sku] -= qty; stock.held[sku] = (stock.held[sku] ?? 0) + qty; });
      stock.calls.push(['hold', orderNo]);
    },
    release(orderNo, copies) {
      each(copies, (sku, qty) => { stock.free[sku] += qty; stock.held[sku] -= qty; });
      stock.calls.push(['release', orderNo]);
    },
    leave(orderNo, copies) {
      each(copies, (sku, qty) => { stock.held[sku] -= qty; });
      stock.calls.push(['leave', orderNo]);
    },
    putBack(orderNo, copies) {
      each(copies, (sku, qty, place) => {
        stock.places[place] = (stock.places[place] ?? 0) + qty;
        if (place !== 'damaged') stock.free[sku] += qty;
      });
      stock.calls.push(['putBack', orderNo]);
    },
  });
}

// The service of a made-up courier: answers each call from `answers` (a function of the request body) and writes
// down what it was sent and with which key.
export function fakeService(answers) {
  const seen = [];
  const send = (call, body, key) => {
    seen.push({ call, body, key });
    return answers[call](body);
  };
  return { send, seen };
}

// Keys by name, as the app's settings store would give them; writes down which names were asked for.
export function fakeSecrets(keys) {
  const asked = [];
  const secret = (name) => { asked.push(name); return keys[name]; };
  return { secret, asked };
}

export const SHOP = { area: 'Lalmatia', district: 'Dhaka' };

export const orderInput = (over = {}) => ({
  number: 'B-1042',
  source: 'website',
  customer: { name: 'Rumana Testwala', phone: '01700000000', language: 'bn' },
  address: { line: 'House 0, Road 0, Nowhere Lane', area: 'Kathalbagan', district: 'Dhaka' },
  lines: [
    { sku: 'bk-kite', title: 'Kite Season', qty: 2, price: 350 },
    { sku: 'bk-ferry', title: 'The Ferry That Waited', qty: 1, price: 480 },
  ],
  deliveryCharge: 70,
  ...over,
});

export const PACKINGS = [
  { id: 'bag-small', kind: 'bag', inner: { w: 200, h: 280, d: 40 }, wallMm: 0, ownWeightG: 8, maxWeightG: 1000 },
  { id: 'bag-large', kind: 'bag', inner: { w: 300, h: 400, d: 80 }, wallMm: 0, ownWeightG: 15, maxWeightG: 2500 },
  { id: 'box-small', kind: 'box', inner: { w: 230, h: 160, d: 100 }, wallMm: 3, ownWeightG: 120, maxWeightG: 4000 },
  { id: 'box-large', kind: 'box', inner: { w: 320, h: 240, d: 150 }, wallMm: 4, ownWeightG: 260, maxWeightG: 6000 },
];

export const BOOKS = {
  'bk-kite': { size: { w: 140, h: 215, d: 18 }, weightG: 310 },
  'bk-ferry': { size: { w: 130, h: 200, d: 25 }, weightG: 365 },
};

export const by = (name, at) => ({ by: name, at });
