// What an uploaded document can be, and what Confirm makes of it.
//   group    where it shows on the "What is it?" step
//   code     its module and type in Drive's folders and file names
//   target   money: a money entry (its kind chosen on the check screen
//            from `kinds`); delivery: a book delivery; shift: the daily
//            shift form, filled from a Loyverse shift report;
//            loyverse_sales: book sales from "Receipts by item" (café items
//            compared with their use); loyverse_items: the item list's
//            names, SKUs and prices on the titles; file: kept in
//            the document library, filed on what `link` says
//   link     file: staff (with a document category), leave (a staff
//            member's leave), applicant, supplier, account, or nothing
//   sensitive file: opened only by those who may see staff papers (or
//            the applicant's), and each opening is logged
//   owners   file: a private business paper, opened only by shareholders
//            (file-access.js); filed at once, with no record to go on
//   renews   a newer one with the same title takes the earlier one's place
//            (a licence, not a letter); the same number always does
//   ai       the optional Gemini reading may be used by itself: true for
//            receipts and bills; 'card' and 'ledger' for handwriting on
//            customers' cards and the members ledger (rulebook M84). Any
//            other paper goes to Gemini only when the person asks and says
//            yes to the question, each time (owner's choice, 8 Dec 2026)
//   book_sale: our own bill to a customer as book sales; requisition: our
//            order list as a sent requisition; cafe_order: a shopping list
//            as a café order for any shop; member_card, free_drink,
//            members: a membership card, a full loyalty card, the ledger

export const INTAKE_KINDS = Object.freeze({
  expense: { group: 'money', code: ['ACC', 'EXP'], label: 'intake.kind.expense', target: 'money', kinds: ['expense'], ai: true },
  utility_bill: { group: 'money', code: ['ACC', 'UTIL'], label: 'intake.kind.utility_bill', target: 'money', kinds: ['expense'], ai: true },
  vendor_bill: { group: 'money', code: ['ACC', 'BILL'], label: 'intake.kind.vendor_bill', target: 'money', kinds: ['vendor_purchase_credit', 'vendor_purchase_paid'], ai: true },
  payment_receipt: { group: 'money', code: ['ACC', 'RCPT'], label: 'intake.kind.payment_receipt', target: 'money', kinds: ['vendor_payment', 'publisher_payment', 'expense', 'income', 'transfer'], ai: true },
  courier_slip: { group: 'money', code: ['ACC', 'COURIER'], label: 'intake.kind.courier_slip', target: 'money', kinds: ['expense'], ai: true },
  account_statement: { group: 'money', code: ['ACC', 'STMT'], label: 'intake.kind.account_statement', target: 'file', link: 'account', kinds: [], ai: false },
  supplier_statement: { group: 'money', code: ['ACC', 'SUPSTMT'], label: 'intake.kind.supplier_statement', target: 'file', link: 'supplier', kinds: [], ai: false },
  agreement: { group: 'money', code: ['ACC', 'AGREE'], label: 'intake.kind.agreement', target: 'file', link: 'supplier', kinds: [], ai: false },
  quotation: { group: 'money', code: ['ACC', 'QUOTE'], label: 'intake.kind.quotation', target: 'file', link: 'supplier', kinds: [], ai: false },
  book_delivery: { group: 'shop', code: ['BOOK', 'CHALLAN'], label: 'intake.kind.book_delivery', target: 'delivery', kinds: [], ai: false },
  order_list: { group: 'shop', code: ['BOOK', 'ORDER'], label: 'intake.kind.order_list', target: 'requisition', kinds: [], ai: false },
  customer_bill: { group: 'shop', code: ['BOOK', 'SALEBILL'], label: 'intake.kind.customer_bill', target: 'book_sale', kinds: [], ai: false },
  shopping_list: { group: 'shop', code: ['CAFE', 'LIST'], label: 'intake.kind.shopping_list', target: 'cafe_order', kinds: [], ai: false },
  shift_report: { group: 'shop', code: ['ACC', 'SHIFT'], label: 'intake.kind.shift_report', target: 'shift', kinds: [], ai: false },
  loyverse_receipts: { group: 'shop', code: ['BOOK', 'LOYVERSE'], label: 'intake.kind.loyverse_receipts', target: 'loyverse_sales', kinds: [], ai: false },
  loyverse_items: { group: 'shop', code: ['BOOK', 'ITEMLIST'], label: 'intake.kind.loyverse_items', target: 'loyverse_items', kinds: [], ai: false },
  membership_card: { group: 'customers', code: ['CUST', 'CARD'], label: 'intake.kind.membership_card', target: 'member_card', kinds: [], ai: 'card' },
  loyalty_card: { group: 'customers', code: ['CUST', 'LOYALTY'], label: 'intake.kind.loyalty_card', target: 'free_drink', kinds: [], ai: 'card' },
  members_ledger: { group: 'customers', code: ['CUST', 'LEDGER'], label: 'intake.kind.members_ledger', target: 'members', kinds: [], ai: 'ledger' },
  staff_doc: { group: 'staff', code: ['HR', 'DOC'], label: 'intake.kind.staff_doc', target: 'file', link: 'staff', kinds: [], ai: false },
  leave_paper: { group: 'staff', code: ['HR', 'LEAVE'], label: 'intake.kind.leave_paper', target: 'file', link: 'leave', sensitive: true, kinds: [], ai: false },
  resignation: { group: 'staff', code: ['HR', 'RESIGN'], label: 'intake.kind.resignation', target: 'file', link: 'staff', kinds: [], ai: false },
  cv: { group: 'staff', code: ['HR', 'CV'], label: 'intake.kind.cv', target: 'file', link: 'applicant', sensitive: true, kinds: [], ai: false },
  licence: { group: 'legal', code: ['LEGAL', 'LICENCE'], label: 'intake.kind.licence', target: 'file', sensitive: true, owners: true, renews: true, kinds: [], ai: false },
  tax_paper: { group: 'legal', code: ['LEGAL', 'TAX'], label: 'intake.kind.tax_paper', target: 'file', sensitive: true, owners: true, kinds: [], ai: false },
  deed: { group: 'legal', code: ['LEGAL', 'DEED'], label: 'intake.kind.deed', target: 'file', sensitive: true, owners: true, renews: true, kinds: [], ai: false },
  bank_paper: { group: 'legal', code: ['LEGAL', 'BANK'], label: 'intake.kind.bank_paper', target: 'file', sensitive: true, owners: true, kinds: [], ai: false },
  insurance: { group: 'legal', code: ['LEGAL', 'INSURE'], label: 'intake.kind.insurance', target: 'file', sensitive: true, owners: true, renews: true, kinds: [], ai: false },
  govt_letter: { group: 'legal', code: ['LEGAL', 'LETTER'], label: 'intake.kind.govt_letter', target: 'file', sensitive: true, owners: true, kinds: [], ai: false },
  warranty: { group: 'legal', code: ['LEGAL', 'WARRANTY'], label: 'intake.kind.warranty', target: 'file', sensitive: true, owners: true, kinds: [], ai: false },
  certificate: { group: 'legal', code: ['LEGAL', 'CERT'], label: 'intake.kind.certificate', target: 'file', sensitive: true, owners: true, kinds: [], ai: false },
  other: { group: 'other', code: ['DOC', 'OTHER'], label: 'intake.kind.other', target: 'file', kinds: [], ai: false },
});

export const INTAKE_GROUPS = Object.freeze({
  money: 'intake.group.money', shop: 'intake.group.shop', customers: 'intake.group.customers', staff: 'intake.group.staff', legal: 'intake.group.legal', other: 'intake.group.other',
});

export const UPLOAD_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv', 'text/plain']);

// The largest file the server takes: a 10 MB PDF, sent as base64.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// Without these a Loyverse "Receipts by item" file can't be used (date,
// what, how many, for how much): here, so the check screen needn't load
// the file's reader (loyverse.js).
export const RECEIPT_NEEDS = ['date', 'item', 'qty', 'net'];

// A paper kept as it is, on no record: filed the moment its kind is known.
export const filedAtOnce = (kind) => Boolean(INTAKE_KINDS[kind] && INTAKE_KINDS[kind].target === 'file' && !INTAKE_KINDS[kind].link);
