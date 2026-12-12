// Cash on delivery: what each delivered order should bring, set against the courier's statement. Whole Taka
// throughout. Nothing is changed here; the result is a list for a person to look at.

import { isTaka, toCollect } from './order.js';

export class CodError extends Error {
  constructor(message) { super(message); this.name = 'CodError'; }
}

// The orders whose money the courier still holds: delivered or part-delivered, not yet paid, with cash to bring.
export function expectedFrom(orders) {
  return orders
    .filter((order) => ['delivered', 'part_delivered'].includes(order.state) && toCollect(order) > 0)
    .map((order) => ({ orderNo: order.number, taka: toCollect(order) }));
}

const checkTaka = (value, what) => {
  if (!isTaka(value)) throw new CodError(`${what} is not whole Taka: ${value}`);
};

// expected: [{ orderNo, taka }]. lines: the statement as a courier adapter gives it,
// [{ ref, orderNo, collected, charge, paidOver }]. Each order should be paid over what it was to bring, less the
// courier's charge. Every row gets a kind:
//   matched  collected what was expected and paid over exactly that less the charge
//   short    less collected or less paid over than that (difference below zero)
//   over     more collected or more paid over
//   missing  an expected order the statement does not mention
//   unknown  a statement line for no expected order, or a second line for the same order
// `difference` is what was paid over less what should have been.
export function matchCod(expected, lines) {
  const waiting = new Map();
  for (const item of expected) {
    checkTaka(item.taka, `expected for ${item.orderNo}`);
    if (waiting.has(item.orderNo)) throw new CodError(`order ${item.orderNo} is expected twice`);
    waiting.set(item.orderNo, item.taka);
  }
  const rows = [];
  for (const line of lines) {
    for (const name of ['collected', 'charge', 'paidOver']) checkTaka(line[name], `${name} for ${line.orderNo}`);
    const money = { collected: line.collected, charge: line.charge, paidOver: line.paidOver };
    if (!waiting.has(line.orderNo)) {
      rows.push({ kind: 'unknown', orderNo: line.orderNo, ref: line.ref, expected: 0, ...money, difference: line.paidOver });
      continue;
    }
    const taka = waiting.get(line.orderNo);
    waiting.delete(line.orderNo);
    const difference = line.paidOver - (taka - line.charge);
    const gap = difference || line.collected - taka;
    const kind = gap === 0 ? 'matched' : gap < 0 ? 'short' : 'over';
    rows.push({ kind, orderNo: line.orderNo, ref: line.ref, expected: taka, ...money, difference });
  }
  for (const [orderNo, taka] of waiting) {
    rows.push({ kind: 'missing', orderNo, ref: null, expected: taka, collected: 0, charge: 0, paidOver: 0, difference: -taka });
  }
  const totals = { expected: 0, collected: 0, charge: 0, paidOver: 0, difference: 0 };
  const counts = { matched: 0, short: 0, over: 0, missing: 0, unknown: 0 };
  for (const row of rows) {
    for (const name of Object.keys(totals)) totals[name] += row[name];
    counts[row.kind] += 1;
  }
  return { rows, totals, counts };
}
