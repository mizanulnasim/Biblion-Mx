// Uploads on the real server bundle, with the stand-in for Drive's text reading.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');

function withSuppliers() {
  const s = shop();
  const id = (r) => r.data.record_id;
  s.ids.dairy = id(s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', status: 'active' }));
  s.ids.kathgolap = id(s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Kathgolap', commission: 25, pays_on: 'sale', status: 'active' }));
  s.ids.book = id(s.call(s.owner, 'books.save', { title: 'Pashan Nodir Ghat', publisher_id: s.ids.kathgolap, printed_price: 400, status: 'active' }));
  return s;
}

// A photo whose text the stand-in "reads".
function photo(s, name, text) {
  s.state.ocr[name] = text;
  return s.call(s.manager, 'intake.upload', { name, mime: 'image/jpeg', data: b64(`jpeg bytes of ${name}`) }).data;
}

const BILL = 'Shishir Milk\nMemo No: 5521\nDate 21/11/2026\nMilk 10 x 90 = 900\nCurd 2 x 120 = 240\nGrand Total 1140\nCOD';

test('a photo is kept, read, and prepared as the entry it is; the same file twice is refused', () => {
  const s = withSuppliers();
  const up = photo(s, 'bill.jpg', BILL);
  assert.equal(up.status, 'saved');
  // Told what it is with no question; nothing is recorded yet.
  assert.deepEqual([up.data.status, up.data.kind, up.data.amount], ['ready', 'vendor_bill', 1140]);
  assert.equal(s.call(s.owner, 'money.list', {}).data.items.length, 0);
  const doc = s.call(s.manager, 'intake.get', { id: up.record_id }).data;
  assert.deepEqual([doc.status, doc.file.mime, doc.text.includes('Memo No')], ['ready', 'image/jpeg', true]);
  const again = s.call(s.manager, 'intake.upload', { name: 'copy.jpg', mime: 'image/jpeg', data: b64('jpeg bytes of bill.jpg') }).data;
  assert.deepEqual(again.error.fields.data, { code: 'val.file_exists', params: { id: up.record_id } });
});

test('a vendor bill becomes a purchase paid now; Confirm files the document on it', () => {
  const s = withSuppliers();
  const id = photo(s, 'bill.jpg', BILL).record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'vendor_bill' });
  const { proposal } = s.call(s.manager, 'intake.get', { id }).data;
  assert.deepEqual(proposal.entry, { kind: 'vendor_purchase_paid', date: '2026-11-21', amount: 1140, party_id: s.ids.dairy, ref: '5521', note: '' });
  assert.equal(proposal.paid, 'now');
  assert.deepEqual(proposal.unsure, []);
  const r = s.call(s.manager, 'intake.confirm', { id, ...proposal.entry, account_id: s.ids.cash }).data;
  assert.equal(r.status, 'saved');
  const entryId = r.data.records[0].id;
  const entry = s.call(s.owner, 'money.get', { id: entryId }).data.entry;
  assert.ok(entry.file_id);
  const file = s.call(s.manager, 'files.get', { id: entry.file_id }).data;
  assert.equal(Buffer.from(file.data, 'base64').toString(), 'jpeg bytes of bill.jpg');
  assert.equal(s.call(s.manager, 'intake.get', { id }).data.status, 'confirmed');
});

test('a duplicate asks for a reason, and then waits for a shareholder; or the document is filed on the earlier entry', () => {
  const s = withSuppliers();
  s.call(s.manager, 'money.save', { kind: 'expense', date: '2026-11-20', amount: 600, account_id: s.ids.cash, category_id: s.ids.milk });
  const id = photo(s, 'receipt.jpg', 'Receipt\n20/11/2026\nMilk\nTotal 600').record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'expense' });
  const entry = { id, kind: 'expense', date: '2026-11-20', amount: 600, account_id: s.ids.cash, category_id: s.ids.milk };
  const ask = s.call(s.manager, 'intake.confirm', entry).data;
  assert.equal(ask.status, 'needs_input');
  const earlier = ask.prompt.warnings[0].existing[0].id;
  // Filed on the earlier entry instead.
  assert.equal(s.call(s.manager, 'intake.attach', { id, record_id: earlier }).data.status, 'saved');
  assert.ok(s.call(s.owner, 'money.get', { id: earlier }).data.entry.file_id);
  assert.equal(s.call(s.manager, 'intake.get', { id }).data.status, 'attached');
});

test('a challan becomes a delivery, titles matched; the same challan twice is refused', () => {
  const s = withSuppliers();
  const text = 'Kathgolap\nChallan No: 77\n21/11/2026\nPashan Nodir Ghat 2 400 800\nShondhyar Shohor 3 200 600\nTotal 1050';
  const id = photo(s, 'challan.jpg', text).record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'book_delivery' });
  const { delivery, unsure } = s.call(s.manager, 'intake.get', { id }).data.proposal;
  assert.deepEqual(delivery.lines.map((l) => [l.title, l.qty, l.printed_price, l.matched]), [['Pashan Nodir Ghat', 2, 400, true], ['Shondhyar Shohor', 3, 200, false]]);
  assert.equal(delivery.publisher_id, s.ids.kathgolap);
  assert.equal(delivery.discount, 350);
  assert.deepEqual(unsure, ['new_titles']);
  const lines = delivery.lines.map((l) => ({ book_id: l.book_id || null, title: l.book_id ? null : l.title, printed_price: l.printed_price, qty: l.qty }));
  const r = s.call(s.manager, 'intake.confirm', { id, date: delivery.date, publisher_id: delivery.publisher_id, challan: delivery.challan, lines }).data;
  assert.equal(r.status, 'saved');
  assert.equal(s.call(s.owner, 'books.list', { q: 'shondhyar' }).data.items[0].on_hand, 3);

  const id2 = photo(s, 'challan2.jpg', `${text}\n(copy)`).record_id;
  s.call(s.manager, 'intake.kind', { id: id2, kind: 'book_delivery' });
  const again = s.call(s.manager, 'intake.confirm', { id: id2, date: delivery.date, publisher_id: delivery.publisher_id, challan: '77', lines }).data;
  assert.deepEqual(again.error.fields.challan, { code: 'dup.challan', params: { id: r.data.records[0].id } });
});

test('a challan line read as another title or ISBN is checked before Confirm, and shown to whoever approves', () => {
  const s = withSuppliers();
  s.call(s.owner, 'books.save', { id: s.ids.book, version: 1, title: 'Pashan Nodir Ghat', isbn: '9789840000001', publisher_id: s.ids.kathgolap, printed_price: 400, status: 'active' });
  const text = 'Kathgolap\nChallan No: 78\n21/11/2026\nPashan Nodir Ghat (new edition) 2 400 800\nISBN 978-984-00-0009-9\nTotal 600';
  const id = photo(s, 'challan-check.jpg', text).record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'book_delivery' });
  const { delivery } = s.call(s.manager, 'intake.get', { id }).data.proposal;
  const line = delivery.lines[0];
  assert.deepEqual([line.book_id, line.read, line.isbn], [s.ids.book, 'Pashan Nodir Ghat (new edition)', '9789840000099']);
  const confirm = (more) => s.call(s.manager, 'intake.confirm', {
    id, date: delivery.date, publisher_id: delivery.publisher_id, challan: delivery.challan,
    lines: [{ book_id: line.book_id, printed_price: 400, qty: 2, read: line.read, isbn: line.isbn }], ...more,
  }).data;
  assert.equal(confirm({}).error.fields.accept_checks.code, 'val.lines_differ');
  const r = confirm({ accept_checks: true });
  assert.equal(r.status, 'saved');
  const saved = s.call(s.owner, 'books.delivery.get', { id: r.data.records[0].id }).data;
  assert.deepEqual(saved.checks.map((c) => [c.line, c.read, c.isbn, c.book_isbn]), [[1, 'Pashan Nodir Ghat (new edition)', '9789840000099', '9789840000001']]);
});

test('a discarded upload lets the same file come again; the same bKash TrxID is refused', () => {
  const s = withSuppliers();
  const id = photo(s, 'slip.jpg', 'bKash\nTrxID AB12CD34EF\nTk 500\n21/11/2026').record_id;
  assert.equal(s.call(s.manager, 'intake.discard', { id, reason: 'Blurry' }).data.status, 'saved');
  const again = photo(s, 'slip.jpg', 'bKash\nTrxID AB12CD34EF\nTk 500\n21/11/2026');
  assert.equal(again.status, 'saved');
  s.call(s.owner, 'money.save', { kind: 'income', date: '2026-11-21', amount: 500, account_id: s.ids.bkash, ref: 'AB12CD34EF' });
  s.call(s.manager, 'intake.kind', { id: again.record_id, kind: 'payment_receipt' });
  const { entry } = s.call(s.manager, 'intake.get', { id: again.record_id }).data.proposal;
  assert.equal(entry.ref, 'AB12CD34EF');
  const r = s.call(s.manager, 'intake.confirm', { id: again.record_id, kind: 'expense', date: entry.date, amount: entry.amount, ref: entry.ref, account_id: s.ids.bkash, category_id: s.ids.milk }).data;
  assert.equal(r.error.fields.ref.code, 'dup.trx_id');
});

test('the optional Gemini reading fills what the text didn\'t; the key is never shown', () => {
  const s = withSuppliers();
  assert.equal(s.call(s.manager, 'settings.reading.save', { 'intake.ai': 'always' }).error.code, 'FORBIDDEN');
  setSettings(s, 'reading', { 'intake.ai': 'always', 'intake.gemini_key': 'secret-key-123', 'intake.gemini_model': 'gemini-old-name' });
  const shown = s.call(s.owner, 'settings.view');
  const reading = Object.fromEntries(shown.data.areas.reading.map((i) => [i.key, i.value]));
  assert.deepEqual([reading['intake.ai'], reading['intake.gemini_key'], reading['intake.gemini_model']], ['always', true, 'gemini-old-name']);
  assert.ok(!JSON.stringify(shown).includes('secret-key-123'));
  // The chosen model doesn't answer (no reply set up for it): the lighter one is asked.
  s.state.fetch['https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:'] = {
    candidates: [{ content: { parts: [{ text: JSON.stringify({ date: '2026-11-19', total: 777, bill_no: 'X9', seller: 'Shishir Milk Ltd' }) }] } }],
  };
  const id = photo(s, 'faded.jpg', 'faded text').record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'vendor_bill' });
  const doc = s.call(s.manager, 'intake.get', { id }).data;
  assert.equal(doc.ai_used, true);
  assert.deepEqual([doc.proposal.entry.date, doc.proposal.entry.amount, doc.proposal.entry.party_id], ['2026-11-19', 777, s.ids.dairy]);
  assert.ok(!JSON.stringify(s.call(s.owner, 'audit.list', { limit: 100 }).data).includes('secret-key-123'));
});

test('staff can\'t upload', () => {
  const s = withSuppliers();
  assert.equal(s.call(s.staff, 'intake.upload', { name: 'a.jpg', mime: 'image/jpeg', data: b64('x') }).error.code, 'FORBIDDEN');
});

// Proposals from the owner's kinds of documents (made-up details).

const slip = (title) => `${title}\n01800000000\nপ্রেরক\n013*****111\nসময়\n3:10 PM 04/11/26\nট্রানজেকশন আইডি\nDA1234ABCD\nসর্বমোট\n৳1,000.00\nবিকাশ`;
const propose = (s, name, text, kind) => {
  const id = photo(s, name, text).record_id;
  s.call(s.manager, 'intake.kind', { id, kind });
  return { id, proposal: s.call(s.manager, 'intake.get', { id }).data.proposal };
};

test('a bKash cash out is a transfer from bKash to the cash drawer; a payment is paid from bKash', () => {
  const s = withSuppliers();
  const out = propose(s, 'cashout.jpg', slip('এজেন্ট ক্যাশ আউট'), 'payment_receipt').proposal;
  assert.deepEqual([out.entry.kind, out.entry.account_id, out.entry.to_account_id, out.entry.amount, out.entry.ref, out.bkash_type],
    ['transfer', s.ids.bkash, s.ids.cash, 1000, 'DA1234ABCD', 'cash_out']);
  const pay = propose(s, 'pay.jpg', slip('মার্চেন্ট পেমেন্ট').replace('DA1234ABCD', 'DA9999ZZZZ'), 'payment_receipt').proposal;
  assert.deepEqual([pay.entry.kind, pay.entry.account_id], ['expense', s.ids.bkash]);
});

test('a courier slip is an expense in the shipping category, paid on arrival', () => {
  const s = withSuppliers();
  // The starting "Transport & delivery" category.
  const ship = s.call(s.owner, 'setup.money').data.categories.find((c) => c.name === 'Transport & delivery').id;
  const p = propose(s, 'courier.jpg', 'Sundarban Express\nConsignment No. 900100002000111/1\nBooking Date: 11-Oct-2026\nFrom: SOME PROKASHONI\nTo-Pay Payable : 150.00', 'courier_slip').proposal;
  assert.deepEqual([p.entry.kind, p.entry.category_id, p.entry.amount, p.entry.note, p.paid], ['expense', ship, 150, 'SOME PROKASHONI', 'now']);
});

test('a shift report fills the daily shift; saving the shift files the report on it', () => {
  const s = withSuppliers();
  const { id, proposal } = propose(s, 'shift.jpg', 'Shift report\nShift number: 77\nOwner 15/11/2026 11:00 am\nActual cash amount Tk9,000.00\nNet sales Tk14,500.00\nCash Tk9,000.00\nBkash Tk5,500.00', 'shift_report');
  assert.deepEqual([proposal.target, proposal.shift.net_sales, proposal.shift.cash, proposal.shift.bkash, proposal.shift.actual_cash, proposal.shift.date], ['shift', 14500, 9000, 5500, 9000, '2026-11-15']);
  const shift = s.call(s.manager, 'shift.save', { date: '2026-11-15', net_sales: 14500, cash: 9000, bkash: 5500, actual_cash: 9000, bkash_account_id: s.ids.bkash, dues: [] }).data;
  assert.equal(s.call(s.manager, 'intake.attach', { id, record_id: shift.record_id }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'intake.get', { id }).data.status, 'attached');
});

test('a publisher row with its own commission costs what it says', () => {
  const s = withSuppliers();
  const { proposal } = propose(s, 'challan.jpg', 'Kathgolap\nসকল বই ৪০%\n৩ রহিম উদ্দিন নদীর গল্প উপন্যাস ৪০০ ৪০ ২ ৪৮০\nতারিখ: ১০.১১.২০২৬', 'book_delivery');
  assert.deepEqual(proposal.delivery.lines.map((l) => [l.printed_price, l.qty, l.unit_cost]), [[400, 2, 240]]);
});

test('guard H: typing an entry a paper was uploaded and read for, but not entered, offers to open the upload', () => {
  const s = withSuppliers();
  const id = photo(s, 'bill.jpg', 'Shishir Milk\nBill No: 5521\nDate: 21/11/2026\nTotal 1,140\nPaid').record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'vendor_bill' });
  const ask = s.call(s.manager, 'money.save', { kind: 'vendor_purchase_paid', date: '2026-11-21', amount: 1140, account_id: s.ids.cash, party_id: s.ids.dairy }).data;
  assert.equal(ask.status, 'needs_input');
  assert.deepEqual(ask.prompt.warnings.map((w) => [w.code, w.uploads]), [['dup.uploaded', [id]]]);
  // Entered from the upload itself: no warning about it.
  const { proposal } = s.call(s.manager, 'intake.get', { id }).data;
  assert.equal(s.call(s.manager, 'intake.confirm', { id, ...proposal.entry, account_id: s.ids.cash }).data.status, 'saved');
});

// ---- Papers for the library, setting aside ----------------------------------------

// Changes one stored cell (a row made long ago), as if written then.
function backdate(s, table, id, column, value) {
  for (const book of Object.values(s.state.books)) {
    const sheet = book.sheets[table];
    if (!sheet) continue;
    const col = sheet.cells[0].indexOf(column);
    const row = sheet.cells.find((r) => r[0] === id);
    row[col] = value;
  }
  s.state.cache = {};
}

function withStaff() {
  const s = withSuppliers();
  s.ids.rina = s.call(s.owner, 'staff.save', { reason: 'Registered for the test', name: 'Rina', phone: '01711000001', status: 'active', joined_on: '2025-01-01', days_off: [] }).data.record_id;
  const cats = s.call(s.manager, 'intake.file_choices').data.categories;
  s.ids.nid = cats.find((c) => c.name === 'NID (front)').id;
  return s;
}

const fileAs = (s, kind, fields, who = s.manager) => {
  const id = photo(s, `${kind}-${Math.random()}.jpg`, 'a paper').record_id;
  s.call(who, 'intake.kind', { id, kind });
  return { id, reply: s.call(who, 'intake.confirm', { id, date: '2026-11-20', ...fields }).data };
};

// A paper on no record: filed the moment its kind is chosen, its details
// filled in afterwards. Returns the file's id.
const keep = (s, fields, who = s.manager) => {
  const id = photo(s, `kept-${Math.random()}.jpg`, 'a paper').record_id;
  const filed = s.call(who, 'intake.kind', { id, kind: 'other' }).data;
  assert.equal(filed.data.status, 'confirmed');
  assert.equal(s.call(who, 'files.update', { id: filed.data.file.id, version: filed.data.file.version, kind: 'other', ...fields }).data.status, 'saved');
  return filed.data.file.id;
};

test('a staff paper is filed on the staff record; a sensitive one opens only for those who see identity papers', () => {
  const s = withStaff();
  const { id, reply } = fileAs(s, 'staff_doc', { staff_id: s.ids.rina, category_id: s.ids.nid, expires_on: '2030-01-01' });
  assert.deepEqual(reply.data.records, [{ type: 'stf', id: s.ids.rina }]);
  assert.equal(fileAs(s, 'staff_doc', { staff_id: s.ids.rina }).reply.error.fields.category_id.code, 'val.required');
  const fileId = s.call(s.manager, 'intake.get', { id }).data.file.id;
  // Named and filed in Drive as the library has it: date_MODULE_TYPE_number_party.
  assert.equal(s.call(s.owner, 'files.get', { id: fileId }).data.name, '2026-11-20_HR_DOC_Rina.jpg');
  // Not the uploader, no staff identity papers: as if it isn't there.
  assert.equal(s.call(s.staff, 'files.get', { id: fileId }).error.code, 'NOT_FOUND');
  // Staff papers are never sent for the Gemini reading.
  assert.equal(s.call(s.manager, 'intake.get', { id }).data.ai_used, false);
});

test('statements and agreements say what to do next; a quotation can be a task for the shareholders', () => {
  const s = withStaff();
  const stmt = fileAs(s, 'account_statement', { account_id: s.ids.bkash }).reply;
  assert.equal(stmt.data.next.to, `/statements?account=${s.ids.bkash}&doc=${stmt.record_id}`);
  assert.equal(fileAs(s, 'supplier_statement', { party_id: s.ids.kathgolap }).reply.data.next.to, `/reports?report=publisher_statement&party_id=${s.ids.kathgolap}`);
  assert.equal(fileAs(s, 'resignation', { staff_id: s.ids.rina }).reply.data.next.to, '/leaving');
  const quote = fileAs(s, 'quotation', { title: 'New coffee machine', amount: 85000, make_task: true }).reply;
  const task = quote.data.records.find((r) => r.type === 'tsk');
  const tasks = s.call(s.owner, 'tasks.list', { scope: 'all' }).data;
  assert.ok(JSON.stringify(tasks).includes('New coffee machine'));
  assert.ok(task);
  // Anything else: kept with a title and an expiry date.
  assert.ok(keep(s, { title: 'Fire licence', expires_on: '2027-06-30' }));
});

test('an upload left unconfirmed for 30 days is set aside (its file in the bin) and can be brought back', () => {
  const s = withStaff();
  const id = photo(s, 'forgotten.jpg', 'Receipt\nTea 2 x 300\nTotal 600').record_id;
  // A paper the rules can't tell is kept "to sort", however long it waits.
  const unsure = photo(s, 'unsure.jpg', 'something').record_id;
  assert.equal(s.server.job().uploads_tidy, 0);
  for (const old of [id, unsure]) backdate(s, 'Intake_Docs', old, 'created_at', new Date(Date.now() - 31 * 86400000).toISOString());
  assert.equal(s.server.job().uploads_tidy, 1);
  assert.equal(s.call(s.manager, 'intake.get', { id: unsure }).data.status, 'to_sort');
  assert.equal(Object.values(s.state.files).find((f) => f.name === 'unsure.jpg').trashed, false);
  const doc = s.call(s.manager, 'intake.get', { id }).data;
  assert.equal(doc.status, 'set_aside');
  assert.equal(Object.values(s.state.files).find((f) => f.name === 'forgotten.jpg').trashed, true);
  assert.equal(s.call(s.manager, 'intake.list', { status: 'set_aside' }).data.items[0].id, id);
  assert.equal(s.call(s.manager, 'intake.bring_back', { id }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'intake.get', { id }).data.status, 'ready');
  assert.equal(Object.values(s.state.files).find((f) => f.name === 'forgotten.jpg').trashed, false);
});

// ---- Lists, bills and cards ---------------------------------------------------------

const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

test('our order list becomes a sent requisition, titles not in the catalogue by name', () => {
  const s = withSuppliers();
  const { id } = { id: photo(s, 'order.jpg', 'Kathgolap\nRequisition\nSL Title Author Qty\n1 Pashan Nodir Ghat Moinul 5\n2 Lalpata 3').record_id };
  s.call(s.manager, 'intake.kind', { id, kind: 'order_list' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  assert.equal(p.publisher_id, s.ids.kathgolap);
  assert.deepEqual(p.lines.map((l) => [l.name, l.qty, Boolean(l.book_id)]), [['Pashan Nodir Ghat Moinul', 5, true], ['Lalpata', 3, false]]);
  const reply = s.call(s.manager, 'intake.confirm', { id, date: today(), publisher_id: s.ids.kathgolap, titles: p.lines.map((l) => ({ book_id: l.book_id || null, title: l.name, qty: l.qty })) }).data;
  const rqn = reply.data.records[0].id;
  const req = s.call(s.manager, 'books.req.get', { id: rqn }).data;
  assert.deepEqual([req.status, req.lines.map((l) => [l.title, l.qty])], ['sent', [['Pashan Nodir Ghat', 5], ['Lalpata', 3]]]);
});

test('a shopping list becomes a café order for any shop; names not in the list become supply items when approved', () => {
  const s = withSuppliers();
  s.call(s.owner, 'cafe.starter.add', { keys: [{ key: 'milk' }, { key: 'sugar' }] });
  const id = photo(s, 'list.jpg', 'Shopping list\n1. Milk 10 L\n২. চিনি ২ কেজি\n3. Tissue box 3').record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'shopping_list' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  assert.deepEqual(p.lines.map((l) => [l.name, l.qty, Boolean(l.item_id)]), [['Milk', 10, true], ['চিনি', 2, true], ['Tissue box', 3, false]]);
  const reply = s.call(s.manager, 'intake.confirm', { id, date: today(), order: p.lines.map((l) => ({ item_id: l.item_id || null, name: l.name, qty: l.qty, unit: l.unit || null })) }).data;
  const order = s.call(s.manager, 'cafe.order.get', { id: reply.data.records[0].id }).data;
  assert.equal(order.vendor_id, '');
  assert.deepEqual(order.lines.map((l) => [l.name, l.qty, Boolean(l.item_id)]), [['Milk', 10, true], ['Sugar', 2, true], ['Tissue box', 3, reply.data.status === 'approved']]);
});

test('our bill to a customer: book sales with the customer\'s discount', () => {
  const s = withSuppliers();
  const id = photo(s, 'bill.jpg', `Biblion\nBill To: Sunrise School\nDate ${today().split('-').reverse().join('/')}\nPashan Nodir Ghat 10 x 400 = 4000\nDiscount 800\nTotal 3200`).record_id;
  s.call(s.manager, 'intake.kind', { id, kind: 'customer_bill' });
  const p = s.call(s.manager, 'intake.get', { id }).data.proposal;
  assert.deepEqual([p.bill_to, p.discount_pct, p.lines[0].qty, p.lines[0].amount], ['Sunrise School', 20, 10, 3200]);
  s.call(s.manager, 'intake.confirm', { id, date: p.date, bill_to: p.bill_to, sales: [{ date: p.date, book_id: p.lines[0].book_id, qty: 10, amount: 3200, discount: 800 }] });
  const day = s.call(s.manager, 'books.sales.day', { date: p.date }).data;
  assert.deepEqual(day.items.map((m) => [m.title, m.qty, m.amount, m.discount]), [['Pashan Nodir Ghat', 10, 3200, 800]]);
});

test('cards: a membership card makes the member (customer by mobile), a full loyalty card a free drink; the ledger line by line', () => {
  const s = withSuppliers();
  const card = photo(s, 'card.jpg', 'BIBLION MEMBERSHIP CARD\nCard No: 106\nName: Nadia Rahman\nMobile: 01711-222333').record_id;
  s.call(s.manager, 'intake.kind', { id: card, kind: 'membership_card' });
  const c = s.call(s.manager, 'intake.get', { id: card }).data.proposal.card;
  assert.deepEqual([c.number, c.name, c.mobile, c.customer_id], [106, 'Nadia Rahman', '01711222333', '']);
  const made = s.call(s.manager, 'intake.confirm', { id: card, date: today(), name: c.name, mobile: c.mobile, number: c.number }).data;
  const customer = made.data.records.find((r) => r.type === 'cus').id;
  assert.equal(s.call(s.manager, 'customers.get', { id: customer }).data.member.number, 106);
  // The card's photo opens for those who see customers.
  const fileId = s.call(s.manager, 'intake.get', { id: card }).data.file.id;
  assert.match(s.call(s.owner, 'files.get', { id: fileId }).data.name, /^\d{4}-\d\d-\d\d_CUST_CARD_NadiaRahman\.jpg$/);
  const loyal = photo(s, 'loyalty.jpg', 'Loyalty card\n01711222333\n10 stamps').record_id;
  s.call(s.manager, 'intake.kind', { id: loyal, kind: 'loyalty_card' });
  assert.equal(s.call(s.manager, 'intake.get', { id: loyal }).data.proposal.card.customer_id, customer);
  s.call(s.manager, 'intake.confirm', { id: loyal, date: today(), customer_id: customer });
  assert.equal(s.call(s.manager, 'customers.get', { id: customer }).data.loyalty.free, 1);
  const ledger = photo(s, 'ledger.jpg', 'Members\n1 Arif Hossain 01811000001 107 21/11/2025\n2 Mitu Akter 01911000002 106\n3 Lima 01611000003').record_id;
  s.call(s.manager, 'intake.kind', { id: ledger, kind: 'members_ledger' });
  const rows = s.call(s.manager, 'intake.get', { id: ledger }).data.proposal.rows;
  assert.deepEqual(rows.map((r) => [r.name, r.number]), [['Arif Hossain', 107], ['Mitu Akter', 106], ['Lima', null]]);
  const done = s.call(s.manager, 'intake.confirm', { id: ledger, date: today(), members: rows.map(({ name, mobile, number, issued_on: on }) => ({ name, mobile, number, issued_on: on || null })) }).data;
  // Card 106 is Nadia's already: that line is listed, the others kept.
  assert.deepEqual([done.data.made, done.data.skipped.map((x) => [x.line, x.code])], [2, [[2, 'val.number_taken']]]);
});

// ---- The document library ------------------------------------------------------------

test('the library lists what each person may open, finds any word on the scan, and keeps a removed file\'s row', () => {
  const s = withStaff();
  const bill = photo(s, 'milk.jpg', BILL).record_id;
  s.call(s.manager, 'intake.kind', { id: bill, kind: 'vendor_bill' });
  const e = s.call(s.manager, 'intake.get', { id: bill }).data.proposal.entry;
  s.call(s.manager, 'intake.confirm', { id: bill, kind: e.kind, date: e.date, amount: e.amount, party_id: e.party_id, ref: e.ref, account_id: s.ids.cash });
  fileAs(s, 'staff_doc', { staff_id: s.ids.rina, category_id: s.ids.nid });
  const other = keep(s, { title: 'Trade licence', expires_on: '2026-12-15' });
  const owner = s.call(s.owner, 'files.list', {}).data.items;
  assert.equal(owner.length, 3);
  const milk = owner.find((f) => f.kind === 'vendor_bill');
  // Its name, number, party and amount from the entry it is filed on.
  assert.deepEqual([milk.name, milk.doc_no, milk.amount, milk.records[0].label.includes('Shishir Milk')], ['2026-11-21_ACC_BILL_5521_ShishirMilk_Tk1140.jpg', '5521', 1140, true]);
  // Any word read from the scan finds it.
  assert.deepEqual(s.call(s.owner, 'files.list', { q: 'curd' }).data.items.map((f) => f.id), [milk.id]);
  // The staff member sees none of these; the NID only for those who see identity papers.
  assert.equal(s.call(s.staff, 'files.list', {}).data.items.length, 0);
  assert.equal(s.call(s.manager, 'files.list', { kind: 'staff_doc' }).data.items.length, 1);
  assert.equal(s.call(s.owner, 'files.list', { linked: 'no' }).data.items[0].title, 'Trade licence');
  // Details filled in later; removing needs a reason and keeps the row out of the list.
  const licence = s.call(s.owner, 'files.list', { q: 'licence' }).data.items[0];
  assert.equal(s.call(s.manager, 'files.update', { id: licence.id, version: licence.version, title: 'Trade licence 2026', doc_no: 'TL-77' }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'files.remove', { id: licence.id }).data.error.fields.reason.code, 'val.required');
  s.call(s.manager, 'files.remove', { id: licence.id, reason: 'Renewed; the new one is uploaded' });
  assert.equal(s.call(s.owner, 'files.list', {}).data.items.length, 2);
  assert.equal(s.call(s.owner, 'files.get', { id: licence.id }).error.code, 'NOT_FOUND');
  assert.ok(other);
});

test('staff papers expiring soon are reminded once; a file can be emailed', () => {
  const s = withStaff();
  const soon = new Date(Date.now() + 6 * 3600000 + 10 * 86400000).toISOString().slice(0, 10);
  fileAs(s, 'staff_doc', { staff_id: s.ids.rina, category_id: s.ids.nid, expires_on: soon });
  // A business paper gets a task for the shareholders instead (papers.test.mjs).
  keep(s, { title: 'Fire licence', expires_on: soon });
  const remind = () => s.server.job().files_expiry;
  assert.ok(remind() >= 1);
  s.server.job();
  const bell = s.call(s.owner, 'notify.list', {}).data.items.filter((n) => n.text.t === 'ntf.file_expiring');
  assert.equal(bell.length, 1);
  const f = s.call(s.owner, 'files.list', { q: 'fire' }).data.items[0];
  assert.equal(s.call(s.owner, 'files.email', { id: f.id, to: 'accountant@example.com', message: 'For the file' }).data.status, 'saved');
  const mail = s.state.mails.find((m) => m.to === 'accountant@example.com');
  assert.deepEqual([mail.subject.includes('Fire licence'), mail.attachments.length], [true, 1]);
});
