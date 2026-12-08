// Salary payment receipts (rulebook 16.6): each Salary paid makes a
// one-page PDF on the letterhead (who, the month, the amount, how it was
// paid, the date), kept in the person's staff file and listed in My pay,
// in the person's language. A corrected payment's receipt gives way to the
// new one's; a cancelled payment's is taken out.

import { pageHtml, textOf } from '../kernel/doc-page.js';
import { personalSettings } from '../kernel/settings.js';
import { folderFor, htmlToPdf, saveFile, sha256Hex } from '../platform.js';
import { shopDetails } from './meta.js';

const KIND = 'pay_receipt';

function receiptDoc(db, entry, staff) {
  const account = db.get('Money_Accounts', entry.account_id);
  return {
    title: { t: 'pay.receipt' },
    sub: [{ s: [staff.name, staff.number, staff.position].filter(Boolean).join(' · ') }],
    blocks: [
      {
        kind: 'kv',
        rows: [
          { label: { t: 'pay.receipt_for' }, value: { mo: entry.period } },
          { label: { t: 'pay.receipt_paid_on' }, value: { dy: entry.date } },
          { label: { t: 'pay.receipt_how' }, value: account ? account.name : '' },
          ...(entry.ref ? [{ label: { t: 'money.field.ref' }, value: entry.ref }] : []),
          { label: { t: 'pay.receipt_amount' }, value: entry.amount, total: true },
        ],
      },
      { kind: 'sign', labels: [{ t: 'pay.sign_issued' }, { t: 'pay.sign_received' }] },
    ],
  };
}

// Takes out the receipt of a payment no longer counted.
export function dropReceipt(db, entryId) {
  for (const f of db.all('Files').filter((x) => x.kind === KIND && x.status === 'active' && (x.record_ids || []).includes(entryId))) db.update('Files', f, { status: 'removed' });
}

// Makes and keeps a Salary paid entry's receipt.
export function keepReceipt(ctx, entry) {
  const { db } = ctx;
  const staff = db.get('Staff', entry.party_id);
  if (!staff) return;
  const user = staff.user_id ? db.get('Users', staff.user_id) : null;
  const lang = personalSettings(db, user || ctx.user).lang;
  const doc = receiptDoc(db, entry, staff);
  const title = textOf(lang)(doc.title);
  const name = `${title} ${staff.name} ${entry.period} ${entry.date}.pdf`;
  const bytes = htmlToPdf(pageHtml(doc, lang, shopDetails(db)), name.slice(0, -4));
  db.insert('Files', {
    drive_id: saveFile(folderFor(`HR/Salary receipts/${entry.date.slice(0, 4)}`), name, 'application/pdf', bytes), name, mime: 'application/pdf', size: bytes.length,
    checksum: sha256Hex(bytes), sensitive: true, uploaded_by: ctx.user.id, status: 'active', record_ids: [staff.id, entry.id], kind: KIND, title, doc_date: entry.date,
  });
}

export const isReceipt = (file) => file.kind === KIND;

// A receipt is the person's own, or for those who see everyone's pay.
export function mayOpenReceipt(ctx, file) {
  const staff = ctx.db.get('Staff', file.record_ids[0]);
  return Boolean(staff && staff.user_id === ctx.user.id) || ctx.can('payroll.view');
}

// A person's receipts, by their payment's id.
export function receiptsOf(db, staffId) {
  return new Map(db.all('Files').filter((f) => f.kind === KIND && f.status === 'active' && f.record_ids[0] === staffId).map((f) => [f.record_ids[1], f.id]));
}
