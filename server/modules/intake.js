// Uploads ("Save a paper"; owner's choice, 8 Dec 2026). A document comes in
// (refused if the same file came before), is kept on Drive and its text
// read. The app's rules then decide what it is, with no question:
//   - an entry (a bill, receipt, slip, challan, report, list or card) is
//     prepared; on the check screen the person corrects it, and one Confirm
//     creates it under the normal checks (duplicate warnings, the approval
//     policy) and files the document on it. Nothing is recorded before that.
//   - a paper to keep is filed in the library at once, with what the rules
//     read from it (papers.js).
//   - one the rules can't tell stays in the library "to sort", with their
//     best guess, until someone chooses its kind or asks Gemini to read it.
// Gemini reads a paper to sort only when the person asks and says yes to
// the question, each time; that use is logged. A document can instead be
// filed on an existing record, or discarded with a reason.

import { AppError } from '../../shared/contract/errors.js';
import { accountOrder } from '../../shared/money/accounts.js';
import { saved } from '../../shared/contract/reply.js';
import { INTAKE_KINDS, MAX_UPLOAD_BYTES, filedAtOnce } from '../../shared/intake/kinds.js';
import { extract, findDate, readBkash, readShiftReport } from '../../shared/intake/extract.js';
import { decideKind } from '../../shared/intake/papers.js';
import { page } from '../kernel/paging.js';
import { setting } from '../kernel/settings.js';
import {
  base64ToBytes, readText, sha256Hex, trashFile,
} from '../platform.js';
import { prepareEntry, record } from './money.js';
import { placeStored, storeFile } from './files.js';
import { createDelivery, importItemList, importSales, saveSales } from './books.js';
import { sentRequisition } from './requisitions.js';
import { listOrder } from './cafe-orders.js';
import { addCard, customerFor, freeDrink } from './customers.js';
import { mobileOf } from '../../shared/lib/digits.js';
import { readCard, readLedger, readListLines } from '../../shared/intake/lists.js';
import { matchItem, similarItem } from '../../shared/cafe/match.js';
import { isBookCategory, loyverseKind, readItemList, readReceipts } from '../../shared/intake/loyverse.js';
import { readShiftCsv, shiftReportKind } from '../../shared/intake/shift-csv.js';
import { dhakaDate } from './requisitions.js';
import { createTask } from './tasks.js';
import { text } from '../kernel/i18n.js';
import { askGemini, hasGeminiKey } from '../kernel/gemini.js';
import { mayOpen, ownersOnly } from './file-access.js';
import { fileView } from './library.js';
import { paperFacts, releaseEarlier, reminderDays, replaceEarlier, replyTask, replyTaskOf } from './papers.js';

const fieldError = (fields) => new AppError('VALIDATION', {}, fields);
// Money, in whole Taka (owner's choice).
const CELL_TEXT = 45000;
const round = (n) => Math.round(n);
// Quantities, rates for one unit and percentages keep two decimals.
const dec2 = (n) => Math.round(n * 100) / 100;
const required = (name) => fieldError({ [name]: { code: 'val.required', params: {} } });
// Uploads left unconfirmed this long are set aside by the hourly job.
const SET_ASIDE_DAYS = 30;

const LOYVERSE_GUESS = { receipts: 'loyverse_receipts', items: 'loyverse_items', shifts: 'shift_report', summary: 'shift_report', payments: 'shift_report' };

// ---- Upload ------------------------------------------------------------------

// The text read from a stored file.
function textOf(file) {
  try {
    return readText(file.drive_id, file.mime);
  } catch (err) {
    // A file Drive can't read is still kept; the person fills the entries in.
    return '';
  }
}

// Keeps a file that came in (by upload, or by email with its sender),
// reads it and settles what it is. Returns the upload's id.
export function takeIn(ctx, { name, mime, data, thumb }, mailFrom = '') {
  const { db } = ctx;
  const bytes = base64ToBytes(data);
  if (bytes.length > MAX_UPLOAD_BYTES) throw fieldError({ data: { code: 'val.file_too_big', params: { mb: MAX_UPLOAD_BYTES / 1048576 } } });
  const checksum = sha256Hex(bytes);
  const same = db.all('Files').find((f) => f.checksum === checksum && (f.status === 'active' || f.status === 'replaced'));
  if (same) {
    const earlier = db.all('Intake_Docs').find((d) => d.file_id === same.id);
    // A private paper's upload isn't pointed to for those who can't open it.
    throw fieldError({ data: { code: 'val.file_exists', params: { id: earlier && mayOpen(ctx, same) ? earlier.id : '' } } });
  }
  const file = storeFile(ctx, { name, mime, data }, 'uploads');
  // Only a JPEG picture is kept (it is shown as an image).
  const jpeg = thumb && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb);
  if (jpeg || mailFrom) db.update('Files', file, { ...(jpeg ? { thumb } : {}), mail_from: mailFrom });
  const text = textOf(file);
  const loyverse = LOYVERSE_GUESS[loyverseKind(text) || shiftReportKind(text)];
  const guess = loyverse ? { kind: loyverse, sure: true } : decideKind(text);
  const doc = db.insert('Intake_Docs', {
    // A sheet cell holds 50,000 characters: a longer reading is cut (the
    // file itself is kept whole).
    file_id: file.id, status: 'to_sort', kind: '', guess: guess.kind, text: text.slice(0, CELL_TEXT), proposal: null, ai_used: false,
    result: null, discard_reason: '', confirmed_by: '', confirmed_at: '', uploaded_by: ctx.user.id,
  });
  if (guess.sure) settle(ctx, doc, guess.kind);
  return doc.id;
}

function upload(ctx, input) {
  const id = takeIn(ctx, input);
  return saved(id, outcome(ctx, id));
}

// What became of an upload, for the "Just uploaded" list: its state and
// kind; for an entry its amount; for a filed paper its library row, the
// reminders to come and the task made, but only for a person who may open
// it (an uploader who is not a shareholder is told a private paper is
// saved, and its kind, and no more); for one to sort, the rules' guess and
// whether Gemini can be asked.
function outcome(ctx, id) {
  const { db } = ctx;
  const doc = db.get('Intake_Docs', id);
  const file = db.get('Files', doc.file_id);
  const out = { status: doc.status, kind: doc.kind, mime: file.mime, thumb: file.thumb || '' };
  if (doc.status === 'to_sort') return { ...out, guess: doc.guess, can_ai: hasGeminiKey() };
  if (doc.status === 'ready') return { ...out, amount: (doc.proposal.entry || {}).amount || 0 };
  if (doc.status !== 'confirmed' || !filedAtOnce(doc.kind) || !mayOpen(ctx, file)) return out;
  return { ...out, file: fileView(ctx, file), reminders: reminderDays(db, file), task: replyTaskOf(db, file), replaced: (doc.result || {}).replaced || 0 };
}

// By the person who uploaded it, or anyone who may open its paper.
function result(ctx, { id }) {
  const doc = ctx.db.get('Intake_Docs', id);
  if (!doc || (doc.uploaded_by !== ctx.user.id && hidden(ctx, doc))) throw new AppError('NOT_FOUND');
  return outcome(ctx, id);
}

// ---- Preparing entries ------------------------------------------------------------

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

function matchBook(books, name) {
  const n = norm(name);
  if (n.length < 3) return null;
  return books.find((b) => norm(b.title) === n)
    || books.find((b) => String(b.aliases || '').split(',').some((a) => norm(a) === n))
    || books.find((b) => norm(b.title).length >= 5 && (n.includes(norm(b.title)) || norm(b.title).includes(n)))
    || null;
}

// What Gemini is asked, by what the document is.
const AI_ASK = {
  bill: 'Read this receipt or bill. Reply with JSON only: {"date":"YYYY-MM-DD","total":number,"bill_no":"","seller":""}. Use "" or null when not shown.',
  card: 'Read this customer card (it may be handwritten, in English or Bangla). Reply with JSON only: {"number":number,"name":"","mobile":"","date":"YYYY-MM-DD"}. Use "" or null when not shown.',
  ledger: 'Read this handwritten list of members (English or Bangla). Reply with JSON only: {"rows":[{"name":"","mobile":"","number":number,"date":"YYYY-MM-DD"}]}, one row for each line. Use "" or null when not shown.',
};

// The optional Gemini reading: for receipts and bills, and handwriting on
// customers' cards and the ledger; when the free reading left something
// unsure, for every one, or never (intake.ai).
function readWithAi(db, file, unsure, ask = 'bill') {
  const mode = setting(db, 'intake.ai');
  // Customers' handwriting: only when Setup → Customer cards allows it (members.ai).
  if (ask !== 'bill' && !setting(db, 'members.ai')) return null;
  if (mode === 'never' || (mode === 'hard' && !unsure)) return null;
  return askGemini(db, file, AI_ASK[ask]);
}

const firstAccount = (db, kind) => (db.all('Money_Accounts').find((a) => a.status === 'active' && a.kind === kind) || {}).id || '';

// The money entry a document suggests. A bKash slip says what moved: cash
// out (bKash to the cash drawer) and bKash to Bank are transfers, cash in
// is a transfer the other way, money received is income, and a payment or
// send money is paid from bKash. A courier slip is an expense paid on
// arrival, in a shipping or courier category if there is one.
function moneyProposal(db, kind, found, date) {
  const def = INTAKE_KINDS[kind];
  const party = found.party_id ? db.get('Suppliers', found.party_id) : null;
  const entry = { kind: def.kinds[0], date, amount: found.amount, party_id: found.party_id, ref: found.trx_id || found.bill_no, note: '' };
  if (kind === 'vendor_bill') entry.kind = found.paid === 'now' ? 'vendor_purchase_paid' : 'vendor_purchase_credit';
  // A payment to a known vendor or publisher pays what is owed; anything else is an expense.
  if (kind === 'payment_receipt') entry.kind = party ? (party.kind === 'vendor' ? 'vendor_payment' : 'publisher_payment') : 'expense';
  const via = { bkash: firstAccount(db, 'bkash'), bank: firstAccount(db, 'bank'), cash: firstAccount(db, 'drawer') }[found.via] || '';
  if (via && entry.kind !== 'vendor_purchase_credit') entry.account_id = via;
  const bkash = kind === 'payment_receipt' ? readBkash(found.text) : null;
  if (bkash) {
    entry.account_id = firstAccount(db, 'bkash');
    if (bkash.type === 'cash_out') Object.assign(entry, { kind: 'transfer', to_account_id: firstAccount(db, 'drawer') });
    if (bkash.type === 'to_bank') Object.assign(entry, { kind: 'transfer', to_account_id: firstAccount(db, 'bank') });
    if (bkash.type === 'cash_in') Object.assign(entry, { kind: 'transfer', account_id: firstAccount(db, 'drawer'), to_account_id: firstAccount(db, 'bkash') });
    if (bkash.type === 'received') entry.kind = 'income';
    if (bkash.amount) entry.amount = bkash.amount;
    entry.note = [bkash.party, bkash.reference].filter(Boolean).join(' · ');
  }
  if (kind === 'courier_slip') {
    const shipping = db.all('Expense_Categories').find((c) => c.status === 'active' && /ship|courier|deliver|parcel|পরিবহন|কুরিয়ার/i.test(c.name));
    if (shipping) entry.category_id = shipping.id;
    const from = /from\s*:?\s*([^\n]+)/i.exec(found.text);
    if (from) entry.note = from[1].trim();
  }
  return {
    target: 'money', entry,
    // What the document says about payment ("now", "later" or unknown), shown to the person.
    paid: found.paid, via: found.via, bkash_type: bkash ? bkash.type : '',
    // A bKash slip read whole has its amount and TrxID for sure.
    unsure: bkash && bkash.amount && bkash.trx_id ? found.unsure.filter((u) => u !== 'amount' && u !== 'ref') : found.unsure,
  };
}

// The title a Loyverse line is: by its SKU, its Loyverse name, else its name.
function loyverseBook(books, sku, name) {
  return (sku && books.find((b) => b.loyverse_sku && b.loyverse_sku === sku))
    || books.find((b) => b.loyverse_name && norm(b.loyverse_name) === norm(name))
    || matchBook(books, name);
}

// Book sales by title and day (what typed sales they replace), and café
// items sold beside their use from the daily counts over the same days.
function prepareReceipts(db, doc, columns) {
  const read = readReceipts(doc.text, { dateOrder: setting(db, 'pos.date_order'), columns });
  const cats = setting(db, 'pos.book_categories');
  const books = db.all('Books').filter((b) => b.status === 'active');
  const hasCategory = read.col.category !== undefined;
  const sold = db.all('Stock_Movements').filter((m) => m.kind === 'sale' && (m.status === 'active' || m.status === 'waiting'));
  const byKey = new Map();
  const cafe = new Map();
  for (const r of read.rows) {
    const book = hasCategory && !isBookCategory(r.category, cats) ? null : loyverseBook(books, r.sku, r.item);
    if (hasCategory ? isBookCategory(r.category, cats) : book) {
      const key = `${r.date}|${r.item}`;
      const line = byKey.get(key) || { date: r.date, item: r.item, sku: r.sku, qty: 0, amount: 0, discount: 0, book_id: book ? book.id : '' };
      Object.assign(line, { qty: line.qty + r.qty, amount: round(line.amount + r.net), discount: round(line.discount + r.discount) });
      byKey.set(key, line);
    } else {
      const c = cafe.get(r.item) || { name: r.item, sold: 0 };
      c.sold += r.qty;
      cafe.set(r.item, c);
    }
  }
  const lines = [...byKey.values()].filter((l) => l.qty !== 0).sort((a, b) => (a.date + a.item < b.date + b.item ? -1 : 1)).map((l) => ({
    ...l, typed: l.book_id ? -sold.filter((m) => m.book_id === l.book_id && m.date === l.date).reduce((s, m) => s + m.qty, 0) : 0,
  }));
  // Café: what Loyverse sold beside what the counts say was used, those days.
  const items = db.all('Cafe_Items').filter((i) => i.status === 'active');
  const counts = db.since('Cafe_Counts', read.from).filter((c) => c.date >= read.from && c.date <= read.to);
  const compare = [];
  for (const c of cafe.values()) {
    const item = items.find((i) => [i.loyverse_name, i.name, i.name_bn, ...String(i.aliases || '').split(',')].some((n) => n && norm(n) === norm(c.name)));
    if (!item) continue;
    const mine = counts.filter((x) => x.item_id === item.id);
    const used = dec2(mine.reduce((s, x) => s + (x.used || 0), 0));
    // A gap: more than 2 apart and more than a fifth of the larger.
    const gap = mine.length > 0 && Math.abs(c.sold - used) > Math.max(2, Math.max(c.sold, used) * 0.2);
    compare.push({ item_id: item.id, name: item.name, sold: c.sold, used, counted: mine.length > 0, gap });
  }
  const unsure = [];
  if (read.missing.length) unsure.push('columns');
  if (lines.some((l) => !l.book_id)) unsure.push('new_titles');
  return {
    target: 'loyverse_sales', header: read.header, col: read.col, missing: read.missing, from: read.from, to: read.to, lines,
    cafe: compare.sort((a, b) => Number(b.gap) - Number(a.gap) || a.name.localeCompare(b.name)), cafe_unknown: cafe.size - compare.length, unsure,
  };
}

// The item list's book lines, each matched to a title where it can be.
function prepareItems(db, doc, columns) {
  const read = readItemList(doc.text, { columns });
  const cats = setting(db, 'pos.book_categories');
  const books = db.all('Books').filter((b) => b.status === 'active');
  const hasCategory = read.col.category !== undefined;
  const lines = read.rows.filter((r) => !hasCategory || isBookCategory(r.category, cats)).map((r) => {
    const book = loyverseBook(books, r.sku, r.item);
    return { item: r.item, sku: r.sku, price: r.price, book_id: book ? book.id : '' };
  });
  return { target: 'loyverse_items', header: read.header, col: read.col, missing: read.missing, lines, unsure: read.missing.length ? ['columns'] : [] };
}

// The customer already kept with this mobile, if any.
const customerOf = (db, mobile) => (mobile ? db.all('Customers').find((c) => c.mobile === mobile && c.status === 'active') : null);

// Lists, bills and cards: what the free reading (or Gemini, for
// handwriting) found, line by line, to check.
function prepareList(db, doc, def) {
  const books = db.all('Books').filter((b) => b.status === 'active');
  const date = findDate(doc.text) || dhakaDate(db.now);
  if (def.target === 'book_sale') {
    const found = extract(doc.text, 'book_delivery', []);
    const gross = found.items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const pct = found.discount && gross ? dec2((found.discount / gross) * 100) : 0;
    const to = /(?:bill to|customer|to|নাম)\s*[:：-]\s*([^\n]{2,60})/i.exec(doc.text);
    const lines = found.items.map((i) => {
      const book = matchBook(books, i.name);
      return { name: i.name, book_id: book ? book.id : '', qty: i.qty, price: i.price, amount: round(i.price * i.qty * (1 - pct / 100)) };
    });
    return { target: def.target, date, bill_to: to ? to[1].trim() : '', discount_pct: pct, lines, unsure: lines.some((l) => !l.book_id) ? ['new_titles'] : [] };
  }
  if (def.target === 'requisition') {
    const publishers = db.all('Suppliers').filter((x) => x.status === 'active' && x.kind === 'publisher');
    const publisher = extract(doc.text, 'book_delivery', publishers).party_id || '';
    const own = publisher ? books.filter((b) => b.publisher_id === publisher) : books;
    const lines = readListLines(doc.text).map((l) => {
      const book = matchBook(own, l.name) || matchBook(books, l.name);
      return { name: l.name, book_id: book ? book.id : '', qty: l.qty };
    });
    return { target: def.target, date, publisher_id: publisher, lines, unsure: publisher ? [] : ['party'] };
  }
  if (def.target === 'cafe_order') {
    const items = db.all('Cafe_Items').filter((i) => i.status === 'active');
    const lines = readListLines(doc.text).map((l) => {
      const item = matchItem(items, l.name) || similarItem(items, l.name);
      return { name: l.name, item_id: item ? item.id : '', qty: l.qty, unit: l.unit };
    });
    return { target: def.target, lines, unsure: [] };
  }
  const file = db.get('Files', doc.file_id);
  if (def.target === 'members') {
    let rows = readLedger(doc.text);
    const ai = readWithAi(db, file, rows.length === 0, 'ledger');
    if (ai && Array.isArray(ai.rows) && ai.rows.length) rows = ai.rows.map((r) => ({ name: r.name || '', mobile: mobileOf(r.mobile), number: Number(r.number) || null, issued_on: r.date || '' }));
    return {
      target: def.target, ai: Boolean(ai), unsure: [],
      rows: rows.map((r) => ({ ...r, customer_id: (customerOf(db, r.mobile) || {}).id || '' })),
    };
  }
  let card = readCard(doc.text);
  const ai = readWithAi(db, file, !card.mobile || (def.target === 'member_card' && !card.number), 'card');
  if (ai) card = { number: card.number || Number(ai.number) || null, name: card.name || ai.name || '', mobile: card.mobile || mobileOf(ai.mobile), date: card.date || ai.date || '' };
  const known = customerOf(db, card.mobile);
  return {
    target: def.target, ai: Boolean(ai), card: { ...card, date: card.date || dhakaDate(db.now), customer_id: known ? known.id : '', known_name: known ? known.name : '' },
    unsure: [!card.mobile && 'mobile', def.target === 'member_card' && !card.number && 'number'].filter(Boolean),
  };
}

// A Loyverse report for the daily shift (a shift report, the sales summary
// or the payment types), read with the others uploaded for the same day and
// not used yet: each fills what this one lacks. A payment types report has
// no date of its own (unless its file's name has one): it is for the day of
// the latest dated report waiting, else today, to check. `with`: the others.
function prepareShiftCsv(db, doc, read) {
  const others = db.all('Intake_Docs').filter((d) => d.id !== doc.id && d.status === 'ready' && d.kind === 'shift_report' && d.proposal && d.proposal.read)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const date = read.date || (others.find((d) => d.proposal.read.date) || { proposal: { read: {} } }).proposal.read.date || dhakaDate(db.now);
  // A dateless one goes with the day's others when uploaded within a day.
  const lately = new Date(db.now.getTime() - 86400000).toISOString();
  const same = others.filter((d) => d.proposal.read.date === date || (!d.proposal.read.date && d.created_at > lately));
  // Where two reports give a figure, the shift report's counts, then the
  // sales summary's, whichever was opened.
  const rank = { shifts: 0, summary: 1, payments: 2 };
  const shift = { date, others: [] };
  for (const r of [read, ...same.map((d) => d.proposal.read)].sort((a, b) => rank[a.report] - rank[b.report])) {
    for (const [k, v] of Object.entries(r)) if (shift[k] === undefined) shift[k] = v;
    if (!shift.others.length) shift.others = r.others;
  }
  const reports = [...new Set([read.report, ...same.map((d) => d.proposal.read.report)])];
  const unsure = [...['net_sales', 'cash', 'actual_cash'].filter((f) => shift[f] === undefined), ...(read.date || same.length ? [] : ['date'])];
  return { target: 'shift', shift: { ...shift, reports }, read, with: same.map((d) => d.id), unsure };
}

const LIST_TARGETS = new Set(['book_sale', 'requisition', 'cafe_order', 'member_card', 'free_drink', 'members']);

function prepare(db, doc, kind, columns = {}) {
  const def = INTAKE_KINDS[kind];
  if (LIST_TARGETS.has(def.target)) {
    const proposal = prepareList(db, doc, def);
    return { aiUsed: Boolean(proposal.ai), proposal };
  }
  if (def.target === 'loyverse_sales') return { aiUsed: false, proposal: prepareReceipts(db, doc, columns) };
  if (def.target === 'loyverse_items') return { aiUsed: false, proposal: prepareItems(db, doc, columns) };
  const csv = def.target === 'shift' ? readShiftCsv(doc.text, { dateOrder: setting(db, 'pos.date_order'), name: db.get('Files', doc.file_id).name }) : null;
  if (csv) return { aiUsed: false, proposal: prepareShiftCsv(db, doc, csv) };
  const supplierKind = kind === 'book_delivery' ? 'publisher' : kind === 'vendor_bill' ? 'vendor' : null;
  const suppliers = db.all('Suppliers').filter((s) => s.status === 'active' && (!supplierKind || s.kind === supplierKind));
  const found = { ...extract(doc.text, kind, suppliers), text: doc.text };
  let aiUsed = false;
  if (def.ai) {
    const ai = readWithAi(db, db.get('Files', doc.file_id), found.unsure.length > 0);
    if (ai) {
      aiUsed = true;
      if (ai.date && !found.date) found.date = ai.date;
      if (ai.total && found.unsure.includes('amount')) found.amount = ai.total;
      if (ai.bill_no && !found.bill_no) found.bill_no = ai.bill_no;
      const seller = ai.seller ? suppliers.find((s) => norm(ai.seller).includes(norm(s.name))) : null;
      if (seller && !found.party_id) found.party_id = seller.id;
      found.unsure = found.unsure.filter((u) => !(u === 'date' && found.date) && !(u === 'amount' && ai.total) && !(u === 'party' && found.party_id));
    }
  }
  const date = found.date || dhakaDate(db.now);
  if (def.target === 'delivery') {
    const books = db.all('Books').filter((b) => b.status === 'active');
    const own = found.party_id ? books.filter((b) => b.publisher_id === found.party_id) : books;
    const lines = found.items.map((item) => {
      const book = matchBook(own, item.name) || matchBook(books, item.name);
      // A row with its own commission ("price, commission %, copies, amount") costs what it says.
      const unitCost = item.discount_pct !== undefined && item.qty ? Math.round((item.amount / item.qty) * 100) / 100 : null;
      return { book_id: book ? book.id : '', title: book ? book.title : item.name, printed_price: item.price, qty: item.qty, unit_cost: unitCost, matched: Boolean(book), read: item.name, isbn: item.isbn || '' };
    });
    const unsure = [...found.unsure];
    if (!lines.length) unsure.push('lines');
    if (lines.some((l) => !l.matched)) unsure.push('new_titles');
    return { aiUsed, proposal: { target: 'delivery', delivery: { date, publisher_id: found.party_id, challan: found.bill_no, lines, discount: found.discount }, unsure } };
  }
  if (def.target === 'shift') {
    const figures = readShiftReport(doc.text) || {};
    const unsure = ['net_sales', 'cash', 'actual_cash'].filter((f) => figures[f] === undefined);
    return { aiUsed, proposal: { target: 'shift', shift: { ...figures, date: figures.date || date }, unsure } };
  }
  if (def.target === 'money') {
    return { aiUsed, proposal: moneyProposal(db, kind, found, date) };
  }
  // A paper for the library: what the free reading found, to check.
  return { aiUsed, proposal: { target: 'file', file: { doc_date: found.date || '', doc_no: found.bill_no || '', amount: found.amount || null, party_id: found.party_id || '' }, unsure: [] } };
}

// A paper filed by itself goes back to being an unfiled upload (its kind
// is being changed): its details are emptied, an earlier copy it replaced
// is the paper again, and the tasks made for it are closed.
function unfile(db, doc) {
  const file = db.get('Files', doc.file_id);
  releaseEarlier(db, file);
  db.update('Files', file, { kind: '', sensitive: false, title: '', doc_date: '', doc_no: '', party: '', expires_on: '', period_from: '', reply_by: '', reminders: [] });
}

// Files a paper that goes on no record, at once: named and placed in
// Drive, with what the rules read (and what Gemini read, when asked).
function filePaper(ctx, doc, kind, ai) {
  const { db } = ctx;
  const { named, ...facts } = paperFacts(db, doc, kind, ai);
  const file = db.update('Files', db.get('Files', doc.file_id), { ...facts, kind, sensitive: Boolean(INTAKE_KINDS[kind].sensitive), category_id: '', reminders: [] });
  const replaced = replaceEarlier(db, file, named);
  replyTask(db, file);
  fileOn(ctx, db.update('Intake_Docs', doc, { kind, proposal: null }), [], 'confirmed', null, { date: facts.doc_date, no: facts.doc_no, party: facts.party });
  if (replaced) db.update('Intake_Docs', db.get('Intake_Docs', doc.id), { result: { records: [], next: null, replaced } });
}

// Settles what an upload is: a paper that goes on no record is filed at
// once; anything else is prepared for the check screen. ai: what Gemini
// read, when the person asked for it.
function settle(ctx, given, kind, columns = {}, ai = null) {
  const { db } = ctx;
  if (given.status === 'confirmed') unfile(db, given);
  const doc = db.get('Intake_Docs', given.id);
  if (filedAtOnce(kind)) {
    filePaper(ctx, doc, kind, ai);
    return;
  }
  const { proposal, aiUsed } = prepare(db, doc, kind, columns);
  db.update('Intake_Docs', doc, { kind, status: 'ready', proposal, ai_used: aiUsed || Boolean(ai), result: null });
}

// columns: for a Loyverse file, which column is which ({field, index}),
// where its header wasn't recognised. A paper filed by itself can be given
// another kind (an entry's kind makes it a prepared entry).
function setKind(ctx, { id, kind, columns }) {
  const doc = openDoc(ctx, id, ['needs_kind', 'ready', 'to_sort', 'confirmed']);
  if (doc.status === 'confirmed' && !filedAtOnce(doc.kind)) throw new AppError('CONFLICT', { by: '' });
  settle(ctx, doc, kind, Object.fromEntries((columns || []).map((c) => [c.field, c.index])));
  return saved(doc.id, outcome(ctx, doc.id));
}

// What Gemini is asked about a paper the rules couldn't tell.
const PAPER_ASK = `What is this paper? Reply with JSON only: {"kind":"","title":"","date":"YYYY-MM-DD","number":"","party":"","expires_on":"YYYY-MM-DD","reply_by":"YYYY-MM-DD"}. `
  + `kind is one of: ${Object.keys(INTAKE_KINDS).join(', ')} (other when none fits). title: a short name for the paper. number: its licence, reference or bill number. `
  + 'party: who issued it or the other side. reply_by: the day an answer is due. Use "" when not shown.';

// "Read with Gemini" for a paper to sort: only with the person's yes to the
// question, given with this very call (private papers and staff papers
// alike; owner's choice, 8 Dec 2026). The use is written in the activity log.
function readAi(ctx, { id, consent }) {
  const { db } = ctx;
  const doc = openDoc(ctx, id, ['to_sort']);
  if (consent !== true) throw required('consent');
  if (!hasGeminiKey()) throw new AppError('CONFLICT', { by: '' });
  const file = db.get('Files', doc.file_id);
  db.insert('Audit_Log', {
    user_id: ctx.user.id, user_name: ctx.user.display_name, action: 'gemini', table_name: 'Files', record_id: file.id, before: null, after: null, reason: file.name, op_id: '',
  });
  const ai = askGemini(db, file, PAPER_ASK);
  const read = Boolean(ai && INTAKE_KINDS[ai.kind]);
  if (read) settle(ctx, db.update('Intake_Docs', doc, { ai_used: true }), ai.kind, {}, ai);
  return saved(doc.id, { ...outcome(ctx, doc.id), ai_read: read });
}

// An upload in one of these states, for a person who may open its paper
// (a private one looks as if it isn't there).
function openDoc(ctx, id, states) {
  const doc = ctx.db.get('Intake_Docs', id);
  if (!doc || hidden(ctx, doc)) throw new AppError('NOT_FOUND');
  if (!states.includes(doc.status)) throw new AppError('CONFLICT', { by: '' });
  return doc;
}

// A private business paper's upload, for anyone but a shareholder.
function hidden(ctx, doc) {
  const file = ctx.db.get('Files', doc.file_id);
  return Boolean(file && ownersOnly(file) && ctx.level < 3);
}

// ---- Reading ---------------------------------------------------------------------

function docView(db, d) {
  const file = db.get('Files', d.file_id);
  const user = db.get('Users', d.uploaded_by);
  return {
    id: d.id, status: d.status, kind: d.kind, guess: d.guess, text: d.text, proposal: d.proposal, ai_used: d.ai_used,
    // One that came by email has no uploader's name.
    result: d.result, discard_reason: d.discard_reason, created_at: d.created_at, uploaded_by: user ? user.display_name : '',
    file: file ? { id: file.id, name: file.name, mime: file.mime, size: file.size } : null,
  };
}

function get(ctx, { id }) {
  const d = ctx.db.get('Intake_Docs', id);
  if (!d || hidden(ctx, d)) throw new AppError('NOT_FOUND');
  // A Loyverse shift CSV: the day's other reports may have come since, merged afresh.
  const fresh = d.status === 'ready' && d.proposal && d.proposal.target === 'shift' && d.proposal.read;
  return { ...docView(ctx.db, d), ...(fresh ? { proposal: prepareShiftCsv(ctx.db, d, d.proposal.read) } : {}), can_ai: hasGeminiKey() };
}

// Waiting to be confirmed (and set aside when left too long).
const OPEN = new Set(['reading', 'needs_kind', 'ready']);
// Still to do something with: those, and papers to sort (which are kept).
const TO_DO = new Set([...OPEN, 'to_sort']);

// For Home: how many uploaded papers are still to check.
export const papersOpen = (db) => db.all('Intake_Docs').filter((d) => TO_DO.has(d.status)).length;

function list(ctx, query) {
  const { db } = ctx;
  let rows = db.all('Intake_Docs').filter((d) => !hidden(ctx, d));
  if (query.status === 'open') rows = rows.filter((d) => TO_DO.has(d.status));
  if (query.status === 'done') rows = rows.filter((d) => !TO_DO.has(d.status) && d.status !== 'set_aside' && d.status !== 'discarded');
  if (query.status === 'set_aside') rows = rows.filter((d) => d.status === 'set_aside' || d.status === 'discarded');
  const items = rows.map((d) => {
    const v = docView(db, d);
    return { id: v.id, status: v.status, kind: v.kind, name: v.file ? v.file.name : '', uploaded_by: v.uploaded_by, created_at: d.created_at, _row: d._row };
  });
  const result = page(items, query, (d) => `${d.name} ${d.kind} ${d.status} ${d.uploaded_by}`);
  return { ...result, items: result.items.map(({ _row, ...d }) => d) };
}


// ---- Confirm, attach, discard -------------------------------------------------------

// next: what is left to do, shown after Confirm ({text, to}); facts: the
// paper's date, number, party and amount, for the library and Drive.
function fileOn(ctx, doc, records, status, next = null, facts = {}) {
  const { db } = ctx;
  const file = db.get('Files', doc.file_id);
  const name = placeStored(file, doc.kind, facts);
  db.update('Files', file, {
    record_ids: [...file.record_ids, ...records.map((r) => r.id)], name, kind: file.kind || doc.kind,
    doc_date: file.doc_date || facts.date || '', doc_no: file.doc_no || facts.no || '', amount: file.amount || facts.amount || 0,
  });
  db.update('Intake_Docs', doc, { status, result: { records, next }, confirmed_by: ctx.user.id, confirmed_at: db.nowIso });
}

function confirm(ctx, input) {
  const { db } = ctx;
  const doc = openDoc(ctx, input.id, ['ready']);
  const def = INTAKE_KINDS[doc.kind];
  if (def.target === 'money') {
    if (!def.kinds.includes(input.kind)) throw fieldError({ kind: { code: 'val.choice', params: {} } });
    const entry = { ...prepareEntry(ctx, input), file_id: doc.file_id };
    const reply = record(ctx, entry, input);
    if (reply.status !== 'saved') return reply;
    const party = input.party_id ? db.get('Suppliers', input.party_id) : null;
    fileOn(ctx, doc, [{ type: 'money', id: reply.record_id }], 'confirmed', null, { date: input.date, no: input.ref, party: party && party.name, amount: input.amount });
    return saved(doc.id, { records: [{ type: 'money', id: reply.record_id, approval: reply.data.approval }] });
  }
  if (def.target === 'delivery') {
    const reply = createDelivery(ctx, {
      date: input.date, publisher_id: input.publisher_id, challan: input.challan, lines: input.lines || [],
      paid: input.paid, paid_account_id: input.paid_account_id, note: input.note,
      // Prices off the usual rule and titles not as read are checked on the screen.
      accept_prices: input.accept_prices, accept_checks: input.accept_checks,
    }, doc.file_id);
    const publisher = db.get('Suppliers', input.publisher_id);
    fileOn(ctx, doc, [{ type: 'delivery', id: reply.record_id }], 'confirmed', null, { date: input.date, no: input.challan, party: publisher && publisher.name, amount: reply.data.total_cost });
    return saved(doc.id, { records: [{ type: 'delivery', id: reply.record_id }] });
  }
  if (LIST_TARGETS.has(def.target)) return confirmList(ctx, doc, def, input);
  if (def.target === 'loyverse_sales') {
    if (!ctx.can('books.sell')) throw new AppError('FORBIDDEN');
    // Amounts follow the sign of the copies (refunds outweighing sales).
    const lines = (input.sales || []).filter((l) => l.qty).map((l) => ({ ...l, amount: Math.sign(l.qty) * (l.amount || 0), discount: Math.sign(l.qty) * (l.discount || 0) }));
    if (!lines.length) throw fieldError({ sales: { code: 'val.no_lines', params: {} } });
    const done = importSales(ctx, lines, doc.id);
    fileOn(ctx, doc, [], 'confirmed', null);
    db.update('Intake_Docs', db.get('Intake_Docs', doc.id), { result: { records: [], sales: done } });
    return saved(doc.id, done);
  }
  if (def.target === 'loyverse_items') {
    if (!ctx.can('books.catalog')) throw new AppError('FORBIDDEN');
    const done = importItemList(ctx, (input.items || []).filter((l) => l.book_id));
    fileOn(ctx, doc, [], 'confirmed', null);
    db.update('Intake_Docs', db.get('Intake_Docs', doc.id), { result: { records: [], items: done } });
    return saved(doc.id, done);
  }
  return fileDoc(ctx, doc, def, input);
}

// ---- Lists, bills and cards --------------------------------------------------------

const PERM = { book_sale: 'books.sell', requisition: 'books.requisition', cafe_order: 'cafe.order', member_card: 'customers.manage', free_drink: 'customers.manage', members: 'customers.manage' };

// The customer a card is for: one already kept, or made from its name and mobile.
function cardCustomer(db, input) {
  if (input.customer_id) {
    if (!db.get('Customers', input.customer_id)) throw fieldError({ customer_id: { code: 'val.not_found', params: {} } });
    return input.customer_id;
  }
  const mobile = mobileOf(input.mobile);
  if (!mobile) throw fieldError({ mobile: { code: 'val.mobile', params: {} } });
  if (!input.name) throw required('name');
  return customerFor(db, input.name.trim(), mobile, '');
}

function confirmList(ctx, doc, def, input) {
  const { db } = ctx;
  if (!ctx.can(PERM[def.target])) throw new AppError('FORBIDDEN');
  let records = [];
  let extra = {};
  if (def.target === 'book_sale') {
    const lines = (input.sales || []).filter((l) => l.qty > 0).map((l) => ({ book_id: l.book_id, qty: l.qty, amount: l.amount, discount: l.discount, alias: l.alias }));
    const reply = saveSales(ctx, { date: input.date, lines, reason: input.reason, bill_to: input.bill_to });
    records = [{ type: 'sales', id: reply.record_id }];
    extra = reply.data;
  } else if (def.target === 'requisition') {
    const lines = (input.titles || []).map((l) => ({ book_id: l.book_id, title: l.title, qty: l.qty }));
    const r = sentRequisition(ctx, { publisher_id: input.publisher_id, date: input.date, lines, note: input.note });
    records = [{ type: 'rqn', id: r.id }];
  } else if (def.target === 'cafe_order') {
    const reply = listOrder(ctx, (input.order || []).map((l) => ({ item_id: l.item_id, name: l.name, qty: l.qty, unit: l.unit })), input.note);
    records = [{ type: 'cor', id: reply.record_id }];
    extra = reply.data;
  } else if (def.target === 'member_card') {
    const customerId = cardCustomer(db, input);
    const reply = addCard(ctx, { customer_id: customerId, number: input.number, issued_on: input.date, file_id: doc.file_id });
    records = [{ type: 'cus', id: customerId }, { type: 'mcd', id: reply.record_id }];
  } else if (def.target === 'free_drink') {
    const customerId = cardCustomer(db, input);
    const reply = freeDrink(ctx, { customer_id: customerId, date: input.date, file_id: doc.file_id, confirm_same_day: input.confirm_same_day });
    records = [{ type: 'cus', id: customerId }, { type: 'fdr', id: reply.record_id }];
  } else {
    // The ledger, a member at a time: a line that can't be taken is listed
    // with why, and the others are kept.
    const skipped = [];
    let made = 0;
    for (const [i, r] of (input.members || []).entries()) {
      try {
        const customerId = cardCustomer(db, r);
        if (r.number) addCard(ctx, { customer_id: customerId, number: r.number, issued_on: r.issued_on, file_id: doc.file_id });
        made++;
      } catch (err) {
        if (!(err instanceof AppError) || !err.fields) throw err;
        const [field, why] = Object.entries(err.fields)[0];
        skipped.push({ line: i + 1, name: r.name, field, code: why.code, params: why.params });
      }
    }
    extra = { made, skipped };
  }
  fileOn(ctx, doc, records, 'confirmed', null, { date: input.date, party: input.bill_to || input.name });
  db.update('Intake_Docs', db.get('Intake_Docs', doc.id), { result: { records, list: extra } });
  return saved(doc.id, { records, ...extra });
}

// ---- Papers for the library ----------------------------------------------------------

// What a paper is filed on, who may file it there, and what is left to do.
const LINKS = {
  staff: { perm: 'staff.edit', field: 'staff_id', table: 'Staff' },
  leave: { perm: 'leave.approve', field: 'staff_id', table: 'Staff' },
  applicant: { perm: 'recruitment.manage', field: 'applicant_id', table: 'Applicants' },
  supplier: { perm: 'acc.entry', field: 'party_id', table: 'Suppliers' },
  account: { perm: 'acc.entry', field: 'account_id', table: 'Money_Accounts' },
};

// The record a paper goes on, checked.
function linkFor(ctx, kind, def, input) {
  const { db } = ctx;
  const link = LINKS[def.link];
  if (!link) return [];
  if (!ctx.can(link.perm)) throw new AppError('FORBIDDEN');
  const id = input[link.field];
  // A quotation may come from someone not yet a supplier.
  if (!id && kind === 'quotation') return [];
  const row = id ? db.get(link.table, id) : null;
  if (!row) throw required(link.field);
  const records = [row];
  if (def.link === 'leave' && input.leave_id) {
    const leave = db.get('Leaves', input.leave_id);
    if (!leave || leave.staff_id !== row.id) throw fieldError({ leave_id: { code: 'val.not_found', params: {} } });
    records.push(leave);
  }
  return records;
}

// What to do next, shown after Confirm.
function nextFor(doc, rows) {
  const first = rows[0];
  // perm: who may open where it leads (others are told it's for them).
  if (doc.kind === 'resignation') return { text: 'intake.next.resignation', to: '/leaving', perm: 'separation.manage' };
  if (doc.kind === 'account_statement') return { text: 'intake.next.statement', to: `/statements?account=${first.id}&doc=${doc.id}`, perm: 'acc.view_all' };
  if (doc.kind === 'supplier_statement') {
    return { text: 'intake.next.supplier_statement', to: `/reports?report=${first.kind === 'publisher' ? 'publisher_statement' : 'vendor_statement'}&party_id=${first.id}`, perm: 'acc.view_all' };
  }
  if (doc.kind === 'agreement') return { text: 'intake.next.agreement', to: '/suppliers', perm: 'acc.view_all' };
  return null;
}

function fileDoc(ctx, doc, def, input) {
  const { db } = ctx;
  const rows = linkFor(ctx, doc.kind, def, input);
  let sensitive = Boolean(def.sensitive);
  let category = null;
  if (def.link === 'staff' && doc.kind === 'staff_doc') {
    category = db.get('Doc_Categories', input.category_id);
    if (!category) throw required('category_id');
    sensitive = Boolean(category.sensitive);
  }
  const file = db.get('Files', doc.file_id);
  db.update('Files', file, {
    kind: doc.kind, category_id: category ? category.id : '', sensitive, doc_date: input.date || '', doc_no: input.ref || '', amount: input.amount || 0,
    expires_on: input.expires_on || '', title: input.title || '', note: input.note || '',
  });
  const records = rows.map((r) => ({ type: r.id.split('-')[0].toLowerCase(), id: r.id }));
  // A quotation can become a task for the shareholders to look at it.
  if (doc.kind === 'quotation' && input.make_task) {
    const party = rows[0] ? rows[0].name : (input.title || '—');
    // The app gives it (as for a shareholder), whoever uploaded the quotation.
    const task = createTask({ ...ctx, level: 3 }, {
      title: text(setting(db, 'lang'), 'intake.quotation_task', { party, amount: input.amount || 0 }), details: input.note || '', role: 'owner', due_date: dhakaDate(db.now), link: '',
    });
    records.push({ type: 'tsk', id: task.record_id });
  }
  const next = nextFor(doc, rows);
  fileOn(ctx, doc, records, 'confirmed', next, { date: input.date, no: input.ref, party: rows[0] && rows[0].name, amount: input.amount });
  return saved(doc.id, { records, next });
}

// What a paper can be filed on, as far as this person may file there.
function fileChoices(ctx) {
  const { db } = ctx;
  const named = (rows) => rows.map((r) => ({ id: r.id, name: r.name }));
  const staff = db.all('Staff').filter((x) => x.status === 'active');
  const since = new Date(db.now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
  return {
    staff: ctx.can('staff.edit') || ctx.can('leave.approve') ? named(staff) : [],
    categories: ctx.can('staff.edit') ? db.all('Doc_Categories').filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name, name_bn: c.name_bn, has_expiry: Boolean(c.has_expiry) })) : [],
    leaves: ctx.can('leave.approve') ? db.all('Leaves').filter((l) => l.to >= since && l.status !== 'cancelled').map((l) => ({ id: l.id, staff_id: l.staff_id, from: l.from, to: l.to })) : [],
    applicants: ctx.can('recruitment.manage') ? named(db.all('Applicants').filter((a) => !a.staff_id)) : [],
    suppliers: ctx.can('acc.entry') ? db.all('Suppliers').filter((x) => x.status === 'active').map((x) => ({ id: x.id, name: x.name, kind: x.kind })) : [],
    accounts: ctx.can('acc.entry') ? named(db.all('Money_Accounts').filter((a) => a.status === 'active').sort(accountOrder)) : [],
  };
}

// ---- Setting aside ------------------------------------------------------------------

// The hourly job: uploads never confirmed are set aside after 30 days, the
// file moved to Drive's bin (recoverable there for 30 days more). A paper
// to sort is not one of them: it is kept.
export function setAsideOld(db) {
  const before = new Date(db.now.getTime() - SET_ASIDE_DAYS * 86400000).toISOString();
  let n = 0;
  for (const doc of db.all('Intake_Docs').filter((d) => OPEN.has(d.status) && d.created_at < before)) {
    db.update('Intake_Docs', doc, { status: 'set_aside', discard_reason: `Not confirmed in ${SET_ASIDE_DAYS} days` });
    const file = db.get('Files', doc.file_id);
    if (file) {
      trashFile(file.drive_id, true);
      db.update('Files', file, { status: 'set_aside' });
    }
    n++;
  }
  return n;
}

// Brings back an upload set aside (by the job or by hand): out of the bin,
// to be checked again. One whose text and prepared entries the nightly
// clean-up has emptied is read again, and the person says what it is.
function bringBack(ctx, { id }) {
  const { db } = ctx;
  const doc = openDoc(ctx, id, ['set_aside', 'discarded']);
  const file = db.get('Files', doc.file_id);
  if (db.all('Files').some((f) => f.id !== file.id && f.checksum === file.checksum && f.status === 'active')) throw fieldError({ id: { code: 'val.file_exists', params: { id: '' } } });
  try {
    trashFile(file.drive_id, false);
  } catch (err) {
    // Emptied from the bin: gone for good.
    throw new AppError('NOT_FOUND');
  }
  db.update('Files', file, { status: 'active' });
  db.update('Intake_Docs', doc, { status: doc.proposal ? 'ready' : 'to_sort', text: doc.text || textOf(file).slice(0, CELL_TEXT), discard_reason: '' });
  return saved(doc.id);
}

// Files the document on a record that already exists (instead of a duplicate).
function attach(ctx, { id, record_id: recordId }) {
  const { db } = ctx;
  const doc = openDoc(ctx, id, ['needs_kind', 'ready', 'to_sort']);
  const table = recordId.startsWith('TRX-') ? 'Transactions' : recordId.startsWith('DLV-') ? 'Deliveries' : null;
  const row = table ? db.get(table, recordId) : null;
  if (!row) throw fieldError({ record_id: { code: 'val.not_found', params: {} } });
  db.update(table, row, { file_id: doc.file_id });
  fileOn(ctx, doc, [{ type: table === 'Transactions' ? 'money' : 'delivery', id: recordId }], 'attached');
  return saved(doc.id);
}

function discard(ctx, { id, reason }) {
  const { db } = ctx;
  const doc = openDoc(ctx, id, ['needs_kind', 'ready', 'to_sort']);
  db.setReason(reason);
  db.update('Intake_Docs', doc, { status: 'discarded', discard_reason: reason });
  // The same file may be uploaded again later.
  const file = db.get('Files', doc.file_id);
  trashFile(file.drive_id, true);
  db.update('Files', file, { status: 'discarded' });
  return saved(doc.id);
}

export const INTAKE_HANDLERS = {
  'intake.upload': upload,
  'intake.result': result,
  'intake.kind': setKind,
  'intake.read_ai': readAi,
  'intake.get': get,
  'intake.list': list,
  'intake.confirm': confirm,
  'intake.attach': attach,
  'intake.discard': discard,
  'intake.bring_back': bringBack,
  'intake.file_choices': fileChoices,
};
