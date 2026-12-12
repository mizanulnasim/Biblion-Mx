// Telling business papers apart and reading their facts, on made-up text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPaper, decideKind, readPaper } from '../../shared/intake/papers.js';

const LICENCE = 'Northtown City Office\nTRADE LICENCE\nLicence No: 04-118726\nDate of issue: 1 July 2026\nName of business: Made-up Books\nValid until 30 June 2027';
const NOTICE = 'Office of the Tax Circle 9\nRef: TC9/2026/441\nDate: 7 December 2026\nNOTICE\nYou are asked to submit the papers within 15 days of this letter.';
const DEED = 'DEED OF AGREEMENT\nThis rent agreement is made between Lakeview Estates and Made-up Books.\nThe term is from 1 January 2026 to 31 December 2028.\nMonthly rent Tk 40,000';
const BILL = 'Fresh Dairy\nMemo No: 5521\nDate 21/11/2026\nMilk 10 x 90 = 900\nGrand Total 900\nVAT 0\nBIN 000111222-0101';

test('each kind of business paper is told by its words, in English and Bangla', () => {
  const kind = (text) => [classifyPaper(text).kind, classifyPaper(text).sure];
  assert.deepEqual(kind(LICENCE), ['licence', true]);
  assert.deepEqual(kind('ট্রেড লাইসেন্স\nলাইসেন্স নং ১২৩৪৫'), ['licence', true]);
  assert.deepEqual(kind('TIN Certificate\nTIN: 123456789012'), ['licence', true]);
  assert.deepEqual(kind('BIN Certificate\nBusiness Identification Number 000111222-0101'), ['licence', true]);
  assert.deepEqual(kind('VAT return for November 2026\nMushak-9.1'), ['tax_paper', true]);
  assert.deepEqual(kind('মূসক-৯.১\nদাখিলপত্র'), ['tax_paper', true]);
  assert.deepEqual(kind(DEED), ['deed', true]);
  assert.deepEqual(kind('চুক্তিপত্র\nপ্রথম পক্ষ: লেকভিউ এস্টেট'), ['deed', true]);
  assert.deepEqual(kind('দোকান ভাড়ার চুক্তি'), ['deed', true]);
  assert.deepEqual(kind('Sanction letter\nWe are pleased to sanction a loan of Tk 500,000'), ['bank_paper', true]);
  assert.deepEqual(kind('Insurance policy\nPolicy No: FP-2026-77\nSum insured Tk 1,000,000'), ['insurance', true]);
  assert.deepEqual(kind('অগ্নি বীমা পলিসি'), ['insurance', true]);
  assert.deepEqual(kind(NOTICE), ['govt_letter', true]);
  assert.deepEqual(kind('নোটিশ\nসিটি কর্পোরেশন'), ['govt_letter', true]);
  assert.deepEqual(kind('Warranty card\nModel No: X-200\nSerial No: 99812'), ['warranty', true]);
  assert.deepEqual(kind('Certificate\nThis is to certify that the premises were inspected.'), ['certificate', true]);
});

test('a word that only hints is a guess, not sure; no word at all is nothing', () => {
  assert.deepEqual(classifyPaper('We met on Tuesday.\nIt was mentioned.\nMore was said.\nAnd more.\nThen this.\nAbout the loan we spoke of last week'), { kind: 'bank_paper', name: '', sure: false });
  assert.deepEqual(classifyPaper('Hello there'), { kind: '', name: '', sure: false });
});

test('a bill stays an entry even with a BIN and VAT printed on it; a paper is a paper', () => {
  assert.deepEqual(decideKind(BILL), { kind: 'vendor_bill', sure: true });
  assert.deepEqual(decideKind('Receipt\n20/11/2026\nMilk\nTotal 600'), { kind: 'expense', sure: true });
  assert.deepEqual(decideKind('Shift report\nShift number: 12\nNet sales Tk1,000'), { kind: 'shift_report', sure: true });
  assert.deepEqual(decideKind('bKash\nTrxID AB12CD34EF\nTotal 500'), { kind: 'payment_receipt', sure: true });
  assert.deepEqual(decideKind(LICENCE), { kind: 'licence', sure: true });
  assert.deepEqual(decideKind(NOTICE), { kind: 'govt_letter', sure: true });
  // A notice about an unpaid bill is still a notice.
  assert.deepEqual(decideKind('DEMAND NOTICE\nYour electricity bill of Tk 4,000 is unpaid.'), { kind: 'govt_letter', sure: true });
});

test('what the rules cannot tell is not sure: a guess, or nothing', () => {
  assert.deepEqual(decideKind(''), { kind: '', sure: false });
  assert.deepEqual(decideKind('faded text'), { kind: '', sure: false });
  assert.deepEqual(decideKind('Something about a loan'), { kind: 'bank_paper', sure: false });
  // A bill with no printed total.
  assert.deepEqual(decideKind('Invoice\nsome goods'), { kind: 'vendor_bill', sure: false });
});

test('a licence: its name, number, date, who gave it and when it runs out', () => {
  assert.deepEqual(readPaper(LICENCE, 'licence', { own: 'Made-up Books' }), {
    name: 'trade_licence', date: '2026-07-01', number: '04-118726', party: 'Northtown City Office', expires_on: '2027-06-30', period_from: '', reply_by: '',
  });
  const bangla = readPaper('ট্রেড লাইসেন্স\nলাইসেন্স নং: ০৪-১১৮৭২৬\nতারিখ: ০১/০৭/২০২৬\nমেয়াদ: ৩০ জুন ২০২৭', 'licence');
  assert.deepEqual([bangla.name, bangla.number, bangla.date, bangla.expires_on], ['trade_licence', '04-118726', '2026-07-01', '2027-06-30']);
  assert.equal(readPaper('ফায়ার লাইসেন্স\n৩০ জুন ২০২৭ পর্যন্ত বৈধ', 'licence').expires_on, '2027-06-30');
  assert.equal(readPaper('Fire licence\nExpiry date\n30/06/2027', 'licence').expires_on, '2027-06-30');
  assert.equal(readPaper('Trade licence\nValid up to: 30-06-2027', 'licence').expires_on, '2027-06-30');
});

test('a deed: the other party and its period; the period\'s end is when it runs out', () => {
  const deed = readPaper(DEED, 'deed', { own: 'Made-up Books' });
  assert.deepEqual([deed.name, deed.party, deed.period_from, deed.expires_on, deed.date], ['rent_agreement', 'Lakeview Estates', '2026-01-01', '2028-12-31', '']);
  const bangla = readPaper('ভাড়ার চুক্তি\nমেয়াদ: ১ জুন ২০২৬ থেকে ৩১ মে ২০২৯ পর্যন্ত', 'deed');
  assert.deepEqual([bangla.period_from, bangla.expires_on], ['2026-06-01', '2029-05-31']);
});

test('a letter\'s reply day: a date it names, or so many days from its own date', () => {
  const notice = readPaper(NOTICE, 'govt_letter');
  assert.deepEqual([notice.name, notice.number, notice.date, notice.party, notice.reply_by], ['notice', 'TC9/2026/441', '2026-12-07', 'Office of the Tax Circle 9', '2026-12-22']);
  assert.equal(readPaper('Notice\nReply on or before 22 December 2026.', 'govt_letter').reply_by, '2026-12-22');
  assert.equal(readPaper('নোটিশ\n২২/১২/২০২৬ তারিখের মধ্যে জবাব দিন', 'govt_letter').reply_by, '2026-12-22');
  assert.equal(readPaper('নোটিশ\nতারিখ: ০৭/১২/২০২৬\n১৫ দিনের মধ্যে জবাব দিন', 'govt_letter').reply_by, '2026-12-22');
  // With no date of its own, counted from the day it came.
  assert.equal(readPaper('Notice\nReply within 7 days.', 'govt_letter', { today: '2026-12-08' }).reply_by, '2026-12-15');
  // "Within 30 days" on a warranty is not a letter to answer.
  assert.equal(readPaper('Warranty card\nClaims within 30 days\nDate: 01/12/2026', 'warranty').reply_by, '');
});
