// The one order money accounts are listed in: the cash drawer, mobile
// money, bank accounts, then money held by a person; by name within each.
const KIND_ORDER = Object.freeze(['drawer', 'bkash', 'bank', 'owner']);

export const accountOrder = (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name);
