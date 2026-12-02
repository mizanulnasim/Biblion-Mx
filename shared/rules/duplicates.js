// The one duplicate service. Typed entries use it now; uploads, imports and
// the nightly check use the same guards when they are built.
//
//   findDuplicates(entry, others, suppliers) → warnings[]
//
// `others` are the entries that still count: cancelled and replaced ones
// are left out by the caller (v1 forgot "removed"), and so is the entry
// being corrected. A warning is
//   {code, params, existing: [ids], fix?: {kind, …figures}, blocks?: field}
// Saving past a warning needs a reason, and the entry then waits for a
// shareholder. A warning with `blocks` can't be saved past: it is shown on
// that field. `suppliers` are the vendors and publishers ({id, kind, name}),
// for spotting an expense that is really a vendor or publisher entry.

const DAY_MS = 86400000;
const TWIN_DAYS = 7;
// A word start is any non-letter, so Bangla words match too (\b does not see Bangla letters).
const TRANSFER_WORDS = /(?:^|[^\p{L}\p{M}])(bkash|bank|cash ?out|deposit|বিকাশ|ব্যাংক)/iu;

function daysApart(a, b) {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
}

// What an entry is "about", for comparing like with like.
function partyKey(e) {
  if (e.kind === 'transfer') return `${e.account_id}>${e.to_account_id}`;
  return e.category_id || e.party_id || e.account_id || '';
}

// A. Same kind, same party or category, same amount, within 7 days.
function twins(entry, others) {
  const found = others.filter((o) => o.kind === entry.kind && o.amount === entry.amount
    && partyKey(o) === partyKey(entry) && daysApart(o.date, entry.date) <= TWIN_DAYS);
  return found.length ? [{ code: 'dup.twin', params: { days: TWIN_DAYS }, existing: found.map((o) => o.id) }] : [];
}

// I. An expense and an income of the same amount on the same day in two of
// the shop's accounts is probably one transfer entered twice.
function transferPair(entry, others) {
  const opposite = { expense: 'income', income: 'expense' }[entry.kind];
  if (!opposite) return [];
  const pair = others.find((o) => o.kind === opposite && o.amount === entry.amount && o.date === entry.date && o.account_id !== entry.account_id);
  if (!pair) return [];
  const [from, to] = entry.kind === 'expense' ? [entry.account_id, pair.account_id] : [pair.account_id, entry.account_id];
  return [{
    code: 'dup.transfer_pair',
    params: {},
    existing: [pair.id],
    fix: { kind: 'transfer', date: entry.date, amount: entry.amount, account_id: from, to_account_id: to, pair_id: pair.id },
  }];
}

// I. An expense or income whose note mentions bKash, a bank, cash out or a
// deposit may be money moving between the shop's own accounts.
function transferWords(entry) {
  if ((entry.kind !== 'expense' && entry.kind !== 'income') || !TRANSFER_WORDS.test(entry.note || '')) return [];
  const fix = { kind: 'transfer', date: entry.date, amount: entry.amount };
  if (entry.kind === 'expense') fix.account_id = entry.account_id;
  else fix.to_account_id = entry.account_id;
  return [{ code: 'dup.transfer_words', params: {}, existing: [], fix }];
}

// F. A due already in a daily shift, and a separate "Due taken" for the
// same person, amount and day: warned both ways.
function dueTwice(entry, others) {
  const sameDue = (shift, partyId, amount) => shift.kind === 'daily_shift' && shift.date === entry.date
    && shift.details.dues.some((d) => d.party_id === partyId && d.amount === amount);
  if (entry.kind === 'due_taken') {
    const found = others.filter((o) => sameDue(o, entry.party_id, entry.amount));
    return found.length ? [{ code: 'dup.due_in_shift', params: {}, existing: found.map((o) => o.id) }] : [];
  }
  if (entry.kind !== 'daily_shift') return [];
  const found = others.filter((o) => o.kind === 'due_taken' && o.date === entry.date
    && entry.details.dues.some((d) => d.party_id === o.party_id && d.amount === o.amount));
  return found.length ? [{ code: 'dup.due_entered', params: {}, existing: found.map((o) => o.id) }] : [];
}

// D. The same bill number for the same vendor is blocked. Case, spaces and
// punctuation are ignored: "MV-7", "mv 7" and "MV/7" are one bill.
export const billKey = (ref) => String(ref || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const BILL_KINDS = new Set(['vendor_purchase_credit', 'vendor_purchase_paid']);

function vendorBill(entry, others) {
  if (!BILL_KINDS.has(entry.kind) || !billKey(entry.ref)) return [];
  const found = others.filter((o) => BILL_KINDS.has(o.kind) && o.party_id === entry.party_id && billKey(o.ref) === billKey(entry.ref));
  return found.length ? [{ code: 'dup.vendor_bill', params: { id: found[0].id }, existing: found.map((o) => o.id), blocks: 'ref' }] : [];
}

// Does the note name this supplier? Names of 4 letters or more, as words.
function names(note, supplier) {
  const name = supplier.name.toLowerCase().trim();
  if (name.length < 4) return false;
  const text = ` ${String(note || '').toLowerCase()} `;
  return text.includes(` ${name} `) || text.includes(` ${name},`) || text.includes(` ${name}.`);
}

// B. An expense that matches a vendor bill within 7 days, or names a vendor.
// C. An expense that names a publisher.
function supplierExpense(entry, others, suppliers) {
  if (entry.kind !== 'expense') return [];
  const out = [];
  const asVendor = (vendorId) => ({ kind: 'vendor_purchase_paid', date: entry.date, amount: entry.amount, account_id: entry.account_id, party_id: vendorId, note: entry.note });
  const bill = others.find((o) => BILL_KINDS.has(o.kind) && o.amount === entry.amount && daysApart(o.date, entry.date) <= TWIN_DAYS);
  if (bill) out.push({ code: 'dup.vendor_bill_match', params: { days: TWIN_DAYS }, existing: [bill.id], fix: asVendor(bill.party_id) });
  for (const s of suppliers) {
    if (!names(entry.note, s) || (bill && bill.party_id === s.id)) continue;
    out.push(s.kind === 'vendor'
      ? { code: 'dup.names_vendor', params: { name: s.name }, existing: [], fix: asVendor(s.id) }
      : { code: 'dup.names_publisher', params: { name: s.name }, existing: [], fix: { kind: 'publisher_payment', date: entry.date, amount: entry.amount, account_id: entry.account_id, party_id: s.id, note: entry.note } });
  }
  return out;
}

// E. The same bKash transaction id twice is refused: one transaction, one
// entry. A TrxID is 10 letters and digits; vendor bills have their own check.
const TRX_ID = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10}$/;

function trxTwice(entry, others) {
  const ref = String(entry.ref || '').trim().toUpperCase();
  if (!TRX_ID.test(ref) || BILL_KINDS.has(entry.kind)) return [];
  const found = others.filter((o) => String(o.ref || '').trim().toUpperCase() === ref);
  return found.length ? [{ code: 'dup.trx_id', params: { id: found[0].id }, existing: found.map((o) => o.id), blocks: 'ref' }] : [];
}

// What an entry leaves behind for checks that look at all of history: its
// vendor bill number (guard D), its bKash TrxID (guard E) and the items it
// bought (price memory). Kept per closed year, so a save reads a closed
// year's entries only when one of these says it must.
export function entryMarks(o) {
  if (o.status !== 'active') return [];
  const out = [];
  if (BILL_KINDS.has(o.kind) && billKey(o.ref)) out.push([`b|${o.party_id}|${billKey(o.ref)}`, 1]);
  const ref = String(o.ref || '').trim().toUpperCase();
  if (TRX_ID.test(ref)) out.push([`x|${ref}`, 1]);
  for (const l of (o.details && o.details.items) || []) if (l.item_id) out.push([`i|${l.item_id}|${l.unit}`, 1]);
  return out;
}

export function findDuplicates(entry, others, suppliers = []) {
  if (entry.kind === 'daily_shift') return dueTwice(entry, others);
  return [
    ...trxTwice(entry, others),
    ...vendorBill(entry, others),
    ...twins(entry, others),
    ...transferPair(entry, others),
    ...transferWords(entry),
    ...dueTwice(entry, others),
    ...supplierExpense(entry, others, suppliers),
  ];
}

// An unusual amount (rulebook 6.2), warned like a duplicate: far from the
// usual for the same kind and category or person (over 5 times, or under a
// fifth of, the middle of their last 10 in a year; at least 3 needed).
// (A date far back or ahead is asked about on the form.)
const USUAL_LAST = 10;
const USUAL_MIN = 3;
const FAR_FACTOR = 5;

export function findUnusual(entry, others) {
  const key = entry.category_id || entry.party_id;
  if (!key || entry.kind === 'daily_shift') return [];
  const year = new Date(Date.parse(`${entry.date}T00:00:00Z`) - 365 * DAY_MS).toISOString().slice(0, 10);
  const like = others.filter((o) => o.kind === entry.kind && (o.category_id || o.party_id) === key && o.date >= year && o.date <= entry.date)
    .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, USUAL_LAST).map((o) => o.amount).sort((a, b) => a - b);
  if (like.length < USUAL_MIN) return [];
  const usual = like[Math.floor(like.length / 2)];
  return entry.amount > usual * FAR_FACTOR || entry.amount * FAR_FACTOR < usual ? [{ code: 'warn.amount', params: { amount: entry.amount, usual }, existing: [] }] : [];
}
