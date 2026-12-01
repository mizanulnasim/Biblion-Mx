// What an uploaded document can be, and what Confirm makes of it.
//   group    where it shows on the "What is it?" step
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
//   ai       the optional Gemini reading may be used (receipts and bills
//            only; never staff or customer papers)

export const INTAKE_KINDS = Object.freeze({
  expense: { group: 'money', label: 'intake.kind.expense', target: 'money', kinds: ['expense'], ai: true },
  utility_bill: { group: 'money', label: 'intake.kind.utility_bill', target: 'money', kinds: ['expense'], ai: true },
  vendor_bill: { group: 'money', label: 'intake.kind.vendor_bill', target: 'money', kinds: ['vendor_purchase_credit', 'vendor_purchase_paid'], ai: true },
  payment_receipt: { group: 'money', label: 'intake.kind.payment_receipt', target: 'money', kinds: ['vendor_payment', 'publisher_payment', 'expense', 'income', 'transfer'], ai: true },
  courier_slip: { group: 'money', label: 'intake.kind.courier_slip', target: 'money', kinds: ['expense'], ai: true },
  account_statement: { group: 'money', label: 'intake.kind.account_statement', target: 'file', link: 'account', kinds: [], ai: false },
  supplier_statement: { group: 'money', label: 'intake.kind.supplier_statement', target: 'file', link: 'supplier', kinds: [], ai: false },
  agreement: { group: 'money', label: 'intake.kind.agreement', target: 'file', link: 'supplier', kinds: [], ai: false },
  quotation: { group: 'money', label: 'intake.kind.quotation', target: 'file', link: 'supplier', kinds: [], ai: false },
  shift_report: { group: 'shop', label: 'intake.kind.shift_report', target: 'shift', kinds: [], ai: false },
  book_delivery: { group: 'shop', label: 'intake.kind.book_delivery', target: 'delivery', kinds: [], ai: false },
  loyverse_receipts: { group: 'shop', label: 'intake.kind.loyverse_receipts', target: 'loyverse_sales', kinds: [], ai: false },
  loyverse_items: { group: 'shop', label: 'intake.kind.loyverse_items', target: 'loyverse_items', kinds: [], ai: false },
  staff_doc: { group: 'staff', label: 'intake.kind.staff_doc', target: 'file', link: 'staff', kinds: [], ai: false },
  leave_paper: { group: 'staff', label: 'intake.kind.leave_paper', target: 'file', link: 'leave', sensitive: true, kinds: [], ai: false },
  resignation: { group: 'staff', label: 'intake.kind.resignation', target: 'file', link: 'staff', kinds: [], ai: false },
  cv: { group: 'staff', label: 'intake.kind.cv', target: 'file', link: 'applicant', sensitive: true, kinds: [], ai: false },
  other: { group: 'other', label: 'intake.kind.other', target: 'file', kinds: [], ai: false },
});

export const INTAKE_GROUPS = Object.freeze({ money: 'intake.group.money', shop: 'intake.group.shop', staff: 'intake.group.staff', other: 'intake.group.other' });

export const UPLOAD_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv', 'text/plain']);

// The largest file the server takes: a 10 MB PDF, sent as base64.
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
