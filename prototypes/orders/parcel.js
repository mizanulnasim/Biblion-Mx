// Chooses the bag or box for an order's books and works out each parcel's weight and outer size.
//
// The stacking rule is simple on purpose: every book lies flat (its two longer sides down), the books make ONE
// stack with the largest at the bottom, and the stack must fit the packing's base and height and its weight limit.
// A bag is flat, so a stack inside it also uses up the bag's width and length by the stack's thickness.
//
// What this does not handle: books side by side or standing on edge, two stacks in one box, padding or bubble
// wrap (allow for it in the inner sizes in settings), a bag folded smaller round its books (a bag's outer size is
// given as its full flat size, so it is never understated), and the fewest possible parcels when an order must be
// split (it takes the books largest first and opens a new parcel only when a book fits in none already open).

export class ParcelError extends Error {
  constructor(message) { super(message); this.name = 'ParcelError'; }
}

const isWhole = (value) => Number.isSafeInteger(value) && value >= 1;
const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
const volume = (packing) => packing.inner.w * packing.inner.h * packing.inner.d;

// One entry for each copy, lying flat: long and short sides of its face, and its thickness.
const copiesOf = (items) => {
  if (!Array.isArray(items) || items.length < 1) throw new ParcelError('nothing to pack');
  const copies = [];
  for (const item of items) {
    const sides = [item.size?.w, item.size?.h, item.size?.d];
    if (!sides.every(isWhole)) throw new ParcelError(`${item.sku}: size in whole millimetres is needed`);
    if (!isWhole(item.qty)) throw new ParcelError(`${item.sku}: how many copies is needed`);
    const measured = isWhole(item.weightG);
    const weightG = measured ? item.weightG : item.expectedWeightG;
    if (!isWhole(weightG)) throw new ParcelError(`${item.sku}: no weight and no expected weight`);
    const [thick, short, long] = sides.sort((a, b) => a - b);
    for (let n = 0; n < item.qty; n += 1) copies.push({ sku: item.sku, long, short, thick, weightG, estimated: !measured });
  }
  return copies.sort((a, b) => b.long * b.short - a.long * a.short || b.thick - a.thick);
};

const checked = (packings) => {
  if (!Array.isArray(packings) || packings.length < 1) throw new ParcelError('no bags or boxes in settings');
  for (const packing of packings) {
    const numbers = [packing.inner?.w, packing.inner?.h, packing.inner?.d, packing.ownWeightG, packing.maxWeightG];
    if (!['bag', 'box'].includes(packing.kind) || !numbers.every(isWhole) || !Number.isSafeInteger(packing.wallMm) || packing.wallMm < 0) {
      throw new ParcelError(`packing ${packing.id}: kind, inner size, wall, own weight and most weight are needed`);
    }
  }
  return [...packings].sort((a, b) => volume(a) - volume(b) || a.ownWeightG - b.ownWeightG);
};

// maxWeightG is the most the packing may carry, its own weight not counted.
const fits = (stack, packing) => {
  const thick = sum(stack, (copy) => copy.thick);
  const wrap = packing.kind === 'bag' ? thick : 0;
  return Math.max(...stack.map((copy) => copy.long)) + wrap <= Math.max(packing.inner.w, packing.inner.h)
    && Math.max(...stack.map((copy) => copy.short)) + wrap <= Math.min(packing.inner.w, packing.inner.h)
    && thick <= packing.inner.d
    && sum(stack, (copy) => copy.weightG) <= packing.maxWeightG;
};

const parcelOf = (stack, packing) => {
  const items = [];
  for (const copy of stack) {
    const item = items.find((entry) => entry.sku === copy.sku);
    if (item) item.qty += 1; else items.push({ sku: copy.sku, qty: 1 });
  }
  const estimatedSkus = [...new Set(stack.filter((copy) => copy.estimated).map((copy) => copy.sku))];
  const wall = 2 * packing.wallMm;
  const height = packing.kind === 'bag' ? sum(stack, (copy) => copy.thick) : packing.inner.d;
  return {
    packing: packing.id,
    items,
    weightG: sum(stack, (copy) => copy.weightG) + packing.ownWeightG,
    outerMm: { w: packing.inner.w + wall, h: packing.inner.h + wall, d: height + wall },
    weightEstimated: estimatedSkus.length > 0,
    estimatedSkus,
  };
};

// items: [{ sku, qty, size: { w, h, d } in mm, weightG, expectedWeightG }]. A book whose weightG is missing is
// packed at its expectedWeightG and the parcel says so (weightEstimated, estimatedSkus), to be weighed before it
// goes. packings: [{ id, kind: 'bag' | 'box', inner: { w, h, d } in mm, wallMm, ownWeightG, maxWeightG }], where
// inner.d is how high the stack may be. Returns one parcel when a packing takes everything (the smallest such by
// inner volume), otherwise several.
export function planParcels(items, packings) {
  const copies = copiesOf(items);
  const bySize = checked(packings);
  const smallestFor = (stack) => bySize.find((packing) => fits(stack, packing));
  const stacks = [];
  for (const copy of copies) {
    const open = stacks.find((stack) => smallestFor([...stack, copy]));
    if (open) open.push(copy);
    else if (smallestFor([copy])) stacks.push([copy]);
    else throw new ParcelError(`${copy.sku}: no bag or box in settings takes this book`);
  }
  return stacks.map((stack) => parcelOf(stack, smallestFor(stack)));
}
