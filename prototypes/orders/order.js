// One order from the first message to the money received: its states, the moves between them and what each move
// needs. Logic only: nothing here reads a sheet or the network. Every move returns a new order and leaves the one
// it was given untouched. Stock is reached only through the small `stock` part handed in:
//   hold(orderNo, copies)     the copies are kept for this order (throws if they cannot be)
//   release(orderNo, copies)  the hold is dropped; the copies can be sold again
//   leave(orderNo, copies)    the held copies have left the shop with the courier
//   putBack(orderNo, copies)  copies that came back, each with the named place it now lies at
// where copies is [{ sku, qty }] (and `place` for putBack). Stock is called last in a move, after every check, so
// a move that is refused has changed nothing.

export const STATES = Object.freeze([
  'taken', 'confirmed', 'picked', 'packed', 'handed_over', 'on_the_way', 'delivered', 'paid',
  'cancelled', 'refused', 'returned', 'part_delivered',
]);
export const SOURCES = Object.freeze(['website', 'phone', 'social', 'shop']);
export const LANGUAGES = Object.freeze(['en', 'bn']);

// What is wrong with an order or a move: `problems` is [{ field, problem }], all of them, not only the first.
export class OrderError extends Error {
  constructor(problems) {
    super(problems.map((p) => `${p.field}: ${p.problem}`).join('; '));
    this.name = 'OrderError';
    this.problems = problems;
  }
}

// Money is whole Taka: a counting number, never a fraction.
export const isTaka = (value) => Number.isSafeInteger(value) && value >= 0;

const CONTROL = /[\u0000-\u001f\u007f]/;
const isText = (value, min, max) => {
  if (typeof value !== 'string' || CONTROL.test(value)) return false;
  const length = value.trim().length;
  return length >= min && length <= max;
};
const isCount = (value, max) => Number.isSafeInteger(value) && value >= 1 && value <= max;

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
// A Bangladeshi mobile number as 11 digits (01XXXXXXXXX), however it was typed: Bangla digits, spaces, hyphens
// and a leading +88 are allowed. Anything else: null.
const phoneOf = (value) => {
  if (typeof value !== 'string') return null;
  const digits = value
    .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
    .replace(/[\s-]/g, '')
    .replace(/^\+?88(?=01)/, '');
  return /^01[3-9][0-9]{8}$/.test(digits) ? digits : null;
};

// Who made a move and when. The time may not be earlier than the order's last step.
const stepOf = (action, state, info, last, problems) => {
  const by = info?.by;
  const at = info?.at;
  if (!isText(by, 1, 60)) problems.push({ field: 'by', problem: 'who did this is needed' });
  const time = typeof at === 'string' ? Date.parse(at) : NaN;
  if (Number.isNaN(time)) {
    problems.push({ field: 'at', problem: 'when this was done is needed, as a date and time' });
    return null;
  }
  const iso = new Date(time).toISOString();
  if (last && iso < last.at) problems.push({ field: 'at', problem: 'earlier than the step before it' });
  return { move: action, state, by: typeof by === 'string' ? by.trim() : by, at: iso };
};

const lineOf = (raw, index, seen, problems) => {
  const line = raw ?? {};
  const field = (name) => `lines[${index}].${name}`;
  if (!isText(line.sku, 1, 40)) problems.push({ field: field('sku'), problem: 'the book is needed' });
  else if (seen.has(line.sku)) problems.push({ field: field('sku'), problem: 'the same book is on two lines' });
  else seen.add(line.sku);
  if (!isText(line.title, 1, 200)) problems.push({ field: field('title'), problem: 'a title of 1 to 200 letters' });
  if (!isCount(line.qty, 99)) problems.push({ field: field('qty'), problem: 'a whole number from 1 to 99' });
  if (!isTaka(line.price)) problems.push({ field: field('price'), problem: 'whole Taka' });
  return { sku: line.sku, title: line.title, qty: line.qty, price: line.price, delivered: null, back: 0 };
};

// A new order in the state "taken". Only the fields named here are kept; anything else sent in is dropped.
export function takeOrder(input, info) {
  const problems = [];
  const raw = input ?? {};
  const customer = raw.customer ?? {};
  const address = raw.address ?? {};
  const step = stepOf('take', 'taken', info, null, problems);

  if (!isText(raw.number, 1, 20)) problems.push({ field: 'number', problem: 'an order number of 1 to 20 letters' });
  if (!SOURCES.includes(raw.source)) problems.push({ field: 'source', problem: `one of ${SOURCES.join(', ')}` });
  if (!isText(customer.name, 2, 80)) problems.push({ field: 'customer.name', problem: 'a name of 2 to 80 letters' });
  const phone = phoneOf(customer.phone);
  if (!phone) problems.push({ field: 'customer.phone', problem: 'a mobile number of 11 digits starting 01' });
  if (!LANGUAGES.includes(customer.language)) problems.push({ field: 'customer.language', problem: 'en or bn' });
  if (!isText(address.line, 5, 200)) problems.push({ field: 'address.line', problem: 'house and road, 5 to 200 letters' });
  if (!isText(address.area, 2, 60)) problems.push({ field: 'address.area', problem: 'the area is needed' });
  if (!isText(address.district, 2, 60)) problems.push({ field: 'address.district', problem: 'the district is needed' });

  const rawLines = Array.isArray(raw.lines) ? raw.lines : [];
  if (rawLines.length < 1 || rawLines.length > 50) problems.push({ field: 'lines', problem: '1 to 50 lines' });
  const seen = new Set();
  const lines = rawLines.map((line, index) => lineOf(line, index, seen, problems));

  const deliveryCharge = raw.deliveryCharge ?? 0;
  const advance = raw.advance ?? 0;
  if (!isTaka(deliveryCharge)) problems.push({ field: 'deliveryCharge', problem: 'whole Taka' });
  if (!isTaka(advance)) problems.push({ field: 'advance', problem: 'whole Taka' });
  const note = raw.note ?? '';
  if (note !== '' && !isText(note, 1, 300)) problems.push({ field: 'note', problem: 'at most 300 letters' });

  if (problems.length) throw new OrderError(problems);
  const total = lines.reduce((sum, line) => sum + line.qty * line.price, deliveryCharge);
  if (advance > total) throw new OrderError([{ field: 'advance', problem: 'more than the order comes to' }]);

  return {
    number: raw.number.trim(),
    source: raw.source,
    state: 'taken',
    customer: { name: customer.name.trim(), phone, language: customer.language },
    address: { line: address.line.trim(), area: address.area.trim(), district: address.district.trim() },
    lines,
    deliveryCharge,
    advance,
    note: note.trim(),
    parcels: [],
    shipment: null,
    returnAsked: false,
    received: null,
    steps: [step],
  };
}

const copiesOf = (order) => order.lines.map((line) => ({ sku: line.sku, qty: line.qty }));
const withCourier = (order) => order.lines.reduce((sum, line) => sum + line.qty - (line.delivered ?? 0) - line.back, 0);
const fail = (field, problem) => { throw new OrderError([{ field, problem }]); };

// How many copies of each line the customer kept, from [{ sku, qty }]. Some, not all and not none.
const partOf = (order, delivered) => {
  const problems = [];
  const kept = new Map();
  for (const [index, raw] of (Array.isArray(delivered) ? delivered : []).entries()) {
    const line = order.lines.find((l) => l.sku === raw?.sku);
    if (!line || kept.has(line.sku)) problems.push({ field: `delivered[${index}].sku`, problem: 'a book of this order, once' });
    else if (!Number.isSafeInteger(raw.qty) || raw.qty < 0 || raw.qty > line.qty) {
      problems.push({ field: `delivered[${index}].qty`, problem: `a whole number from 0 to ${line.qty}` });
    } else kept.set(line.sku, raw.qty);
  }
  if (problems.length) throw new OrderError(problems);
  const count = [...kept.values()].reduce((sum, qty) => sum + qty, 0);
  const all = order.lines.reduce((sum, line) => sum + line.qty, 0);
  if (count < 1 || count >= all) fail('delivered', 'some copies but not all; otherwise deliver or refuse');
  return order.lines.map((line) => ({ ...line, delivered: kept.get(line.sku) ?? 0 }));
};

// The copies that came back, from [{ sku, qty, place }]: every copy still out must be given a place. One book may
// go to two places (two to the shelf, one to "damaged").
const backOf = (order, back) => {
  const problems = [];
  const counted = new Map();
  const list = Array.isArray(back) ? back : [];
  for (const [index, raw] of list.entries()) {
    const line = order.lines.find((l) => l.sku === raw?.sku);
    if (!line) problems.push({ field: `back[${index}].sku`, problem: 'a book of this order' });
    else if (!isCount(raw.qty, line.qty)) problems.push({ field: `back[${index}].qty`, problem: `a whole number from 1 to ${line.qty}` });
    else counted.set(line.sku, (counted.get(line.sku) ?? 0) + raw.qty);
    if (!isText(raw?.place, 1, 40)) problems.push({ field: `back[${index}].place`, problem: 'the place the copy now lies at' });
  }
  for (const line of order.lines) {
    const out = line.qty - (line.delivered ?? 0) - line.back;
    if (!problems.length && (counted.get(line.sku) ?? 0) !== out) {
      problems.push({ field: 'back', problem: `${line.sku}: ${out} to come back, ${counted.get(line.sku) ?? 0} given` });
    }
  }
  if (problems.length) throw new OrderError(problems);
  return {
    copies: list.map((raw) => ({ sku: raw.sku, qty: raw.qty, place: raw.place.trim() })),
    lines: order.lines.map((line) => ({ ...line, back: line.back + (counted.get(line.sku) ?? 0) })),
  };
};

// A parcel as the order keeps it. estimatedSkus (as parcel.js gives them) are the books in it that have never
// been on the scale: their expected weight was used, and they are to be weighed before the courier is booked.
const parcelsOf = (order, parcels) => {
  if (!Array.isArray(parcels) || parcels.length < 1) fail('parcels', 'at least one parcel');
  return parcels.map((parcel, index) => {
    if (!isText(parcel?.packing, 1, 40)) fail(`parcels[${index}].packing`, 'the bag or box used');
    if (!isCount(parcel.weightG, 100000)) fail(`parcels[${index}].weightG`, 'the weight in whole grams');
    const estimatedSkus = parcel.estimatedSkus ?? [];
    if (!Array.isArray(estimatedSkus) || !estimatedSkus.every((sku) => order.lines.some((line) => line.sku === sku))) {
      fail(`parcels[${index}].estimatedSkus`, 'books of this order');
    }
    return { packing: parcel.packing, weightG: parcel.weightG, estimatedSkus: [...estimatedSkus] };
  });
};

// The books in these parcels that have never been weighed, each once, by title: ["Kite Season (bk-kite)"].
export const unweighed = (parcels, lines) => [...new Set(parcels.flatMap((parcel) => parcel.estimatedSkus ?? []))]
  .map((sku) => `${lines.find((line) => line.sku === sku)?.title ?? 'a book not on this order'} (${sku})`);

// The courier charges by weight, so a parcel leaves only on weights from the scale.
const weighedOnly = (parcels, lines) => {
  const books = unweighed(parcels, lines);
  if (books.length) fail('parcels', `weigh before the courier is booked: ${books.join(', ')}`);
  return parcels;
};

const shipmentOf = (order, info) => {
  if (!isText(info.courier, 1, 40)) fail('courier', 'which courier took it');
  const refs = Array.isArray(info.refs) ? info.refs : [];
  if (refs.length !== order.parcels.length || new Set(refs).size !== refs.length || !refs.every((ref) => isText(ref, 1, 60))) {
    fail('refs', `one courier number for each of the ${order.parcels.length} parcels`);
  }
  return { courier: info.courier, refs: [...refs] };
};

const LEFT_THE_SHOP = ['handed_over', 'on_the_way'];

// Each move: the states it may start from, and what it changes. `run` checks what the move needs, calls stock
// last, and returns the fields that change.
const MOVES = {
  confirm: {
    from: ['taken'],
    run: (order, info, stock) => { stock.hold(order.number, copiesOf(order)); return { state: 'confirmed' }; },
  },
  pick: { from: ['confirmed'], run: () => ({ state: 'picked' }) },
  // Packing is allowed on an expected weight, so that the order is not held up while a scale is found.
  pack: { from: ['picked'], run: (order, info) => ({ state: 'packed', parcels: parcelsOf(order, info.parcels) }) },
  // The books that were packed on an expected weight have been on the scale: the parcels are given again, now
  // with every weight measured.
  weigh: {
    from: ['packed'],
    run: (order, info) => ({ state: 'packed', parcels: weighedOnly(parcelsOf(order, info.parcels), order.lines) }),
  },
  handOver: {
    from: ['packed'],
    run: (order, info, stock) => {
      weighedOnly(order.parcels, order.lines);
      const shipment = shipmentOf(order, info);
      stock.leave(order.number, copiesOf(order));
      return { state: 'handed_over', shipment };
    },
  },
  onTheWay: { from: ['handed_over'], run: () => ({ state: 'on_the_way' }) },
  deliver: {
    from: LEFT_THE_SHOP,
    run: (order) => ({ state: 'delivered', lines: order.lines.map((line) => ({ ...line, delivered: line.qty })) }),
  },
  partDeliver: {
    from: LEFT_THE_SHOP,
    run: (order, info) => ({ state: 'part_delivered', lines: partOf(order, info.delivered) }),
  },
  refuse: {
    from: LEFT_THE_SHOP,
    run: (order) => ({ state: 'refused', lines: order.lines.map((line) => ({ ...line, delivered: 0 })) }),
  },
  // Copies come back into the shop: a refused parcel, a parcel called back after a cancel, or the rest of a part
  // delivery (which may arrive after the money, so "paid" is allowed too). A whole parcel back ends the order as
  // "returned"; the rest of a part delivery leaves the state as it was.
  takeBack: {
    from: ['refused', 'part_delivered', 'paid', ...LEFT_THE_SHOP],
    run: (order, info, stock) => {
      if (LEFT_THE_SHOP.includes(order.state) && !order.returnAsked) fail('state', 'the parcel has not been called back or refused');
      if (withCourier(order) === 0) fail('state', 'no copy of this order is still out');
      const { copies, lines } = backOf(order, info.back);
      stock.putBack(order.number, copies);
      return { state: ['part_delivered', 'paid'].includes(order.state) ? order.state : 'returned', lines };
    },
  },
  pay: {
    from: ['delivered', 'part_delivered'],
    run: (order, info) => {
      if (!isTaka(info.taka)) fail('taka', 'the money received, in whole Taka');
      return { state: 'paid', received: info.taka };
    },
  },
  // Before hand-over a cancel ends the order and frees its held copies. After hand-over the books are out of the
  // shop, so a cancel becomes a return: the order is marked "return asked" (the courier is then told to bring the
  // parcel back) and ends as "returned" when takeBack records the copies.
  cancel: {
    from: ['taken', 'confirmed', 'picked', 'packed', ...LEFT_THE_SHOP],
    run: (order, info, stock) => {
      if (LEFT_THE_SHOP.includes(order.state)) {
        if (order.returnAsked) fail('state', 'the return has already been asked for');
        return { state: order.state, returnAsked: true };
      }
      if (order.state !== 'taken') stock.release(order.number, copiesOf(order));
      return { state: 'cancelled' };
    },
  },
};

// Makes one move. `info` carries who and when ({ by, at }) and whatever the move needs:
//   pack { parcels: [{ packing, weightG, estimatedSkus }] }   weigh { parcels, as for pack, none estimated }
//   handOver { courier, refs }   partDeliver { delivered: [{ sku, qty }] }
//   takeBack { back: [{ sku, qty, place }] }   pay { taka }
export function move(order, action, info, stock) {
  const rule = Object.hasOwn(MOVES, action) ? MOVES[action] : null;
  if (!rule) fail('move', `no such move: ${action}`);
  if (!rule.from.includes(order.state)) fail('state', `cannot ${action} an order that is ${order.state}`);
  const problems = [];
  const step = stepOf(action, order.state, info, order.steps.at(-1), problems);
  if (problems.length) throw new OrderError(problems);
  const change = rule.run(order, info, stock);
  return { ...order, ...change, steps: [...order.steps, { ...step, state: change.state }] };
}

const COURIER_MOVES = { on_the_way: 'onTheWay', delivered: 'deliver', refused: 'refuse' };

// Brings the order up to what the courier reports, where that can be done without a person: on the way,
// delivered, refused. `state` is one of this module's states, as every courier adapter gives it. Anything else
// (already there, a step back, a part delivery, a parcel back at the shop) returns the same order unchanged,
// because those need a person to say which copies and which place.
export function followCourier(order, state, info) {
  const action = COURIER_MOVES[state];
  if (!action || !MOVES[action].from.includes(order.state)) return order;
  return move(order, action, info);
}

// What the courier should bring for this order, in whole Taka: the copies the customer keeps and the delivery
// charge, less what was paid in advance. Nothing for an order that was cancelled, refused or returned.
export function toCollect(order) {
  if (['cancelled', 'refused', 'returned'].includes(order.state)) return 0;
  const goods = order.lines.reduce((sum, line) => sum + (line.delivered ?? line.qty) * line.price, 0);
  return Math.max(0, goods + order.deliveryCharge - order.advance);
}
