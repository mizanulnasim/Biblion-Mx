// Business papers kept in the library (licences, tax papers, deeds, bank
// and insurance papers, letters, warranties, certificates): telling which
// one a text is, by rules in English and Bangla, and reading its facts.
// Pure functions, tested on their own with made-up text.
//
// Each rule has a weight: 3 for a phrase that names the paper ("trade
// licence"), 2 for a word that usually does ("notice"), 1 for a word that
// only hints ("loan"). A kind whose words stand in the first lines (the
// heading) gets one more. The rules are sure when the best kind reaches 3
// and stands above the next; otherwise the best is only a guess.

import { latinDigits } from '../lib/digits.js';
import { findDate, findTotals, guessKind } from './extract.js';

const L = '\\p{L}\\p{M}';
// Bangla letters with a dot below are written two ways; both are matched.
const DOTTED = { ড: 'ড়', ঢ: 'ঢ়', য: 'য়' };
const bn = (source) => source.normalize('NFC').replace(/([ডঢয])়/g, (both, letter) => `(?:${both}|${DOTTED[letter]})`);
const word = (source, flags = 'iu') => new RegExp(`(?<![${L}])(?:${bn(source)})(?![${L}])`, flags);

// kind, the paper's name (for its title), weight, words.
const RULES = [
  ['licence', 'trade_licence', 3, 'trade licen[cs]e|ট্রেড লাইসেন্স'],
  ['licence', 'tin', 3, 'tin certificate|e-?tin|taxpayer.?s identification|টিআইএন|করদাতা শনাক্তকরণ'],
  ['licence', 'bin', 3, 'bin certificate|business identification number|vat registration|মূসক নিবন্ধন|ব্যবসায় শনাক্তকরণ'],
  ['licence', 'fire_licence', 3, 'fire licen[cs]e|ফায়ার লাইসেন্স'],
  ['licence', '', 1, 'licen[cs]e|registration certificate|bin|tin|লাইসেন্স|নিবন্ধন সনদ'],
  ['tax_paper', 'vat_return', 3, 'vat return|mushak[- ]?9\\.1|মূসক[- ]?9\\.1|দাখিলপত্র'],
  ['tax_paper', 'tax_return', 3, 'income tax return|tax return|return of income|tax clearance|assessment order|আয়কর রিটার্ন|কর নির্ধারণ'],
  ['tax_paper', '', 1, 'income tax|vat|nbr|treasury challan|মূসক|আয়কর|ট্রেজারি চালান'],
  ['deed', 'rent_agreement', 3, 'rent(?:al)? agreement|lease agreement|deed of (?:rent|lease)|tenancy agreement|ভাড়ার চুক্তি|ভাড়া চুক্তি|ভাড়ানামা'],
  ['deed', 'partnership_deed', 3, 'partnership deed|deed of partnership|অংশীদারি চুক্তি|অংশীদারী চুক্তি'],
  ['deed', 'agreement', 3, 'deed of agreement|this agreement is made|memorandum of understanding|চুক্তিপত্র|চুক্তিনামা'],
  ['deed', 'agreement', 1, 'deed|agreement|first party|চুক্তি|দলিল|প্রথম পক্ষ'],
  ['bank_paper', 'loan_sanction', 3, 'sanction letter|loan sanction|sanction advice|ঋণ মঞ্জুরি|মঞ্জুরিপত্র'],
  ['bank_paper', '', 3, 'loan agreement|bank guarantee|solvency certificate|ঋণ চুক্তি'],
  ['bank_paper', '', 1, 'loan|overdraft|instal?lments?|bank|ঋণ|কিস্তি|ব্যাংক'],
  ['insurance', 'insurance_policy', 3, 'insurance policy|policy schedule|cover note|certificate of insurance|বীমা পলিসি|বিমা পলিসি|বীমা দলিল'],
  ['insurance', 'insurance_policy', 1, 'insurance|insured|premium|বীমা|বিমা'],
  ['govt_letter', 'notice', 3, 'show cause|legal notice|demand notice|কারণ দর্শানো'],
  ['govt_letter', 'notice', 2, 'notice|নোটিশ|বিজ্ঞপ্তি'],
  ['govt_letter', '', 1, 'government of|city corporation|office of the|গণপ্রজাতন্ত্রী|সিটি কর্পোরেশন|কার্যালয়|স্মারক'],
  ['warranty', 'warranty', 3, 'warranty card|warranty certificate|guarantee card|ওয়ারেন্টি কার্ড'],
  ['warranty', 'warranty', 2, 'warranty|ওয়ারেন্টি'],
  ['warranty', '', 1, 'serial no|model no|user manual|মডেল নং'],
  ['certificate', 'certificate', 2, 'certificate|সনদ|সনদপত্র|প্রত্যয়নপত্র|প্রত্যয়ন পত্র'],
].map(([kind, name, weight, words]) => ({ kind, name, weight, re: word(words) }));

const HEADING_LINES = 5;
const SURE = 3;

const linesOf = (text) => latinDigits(String(text || '')).split(/\r?\n/).map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);

// Which business paper a text is: {kind, name, sure}; kind '' when no rule
// matches. name is the paper's own name where the words give it.
export function classifyPaper(text) {
  const all = linesOf(text);
  const body = all.join('\n');
  const head = all.slice(0, HEADING_LINES).join('\n');
  const scores = new Map();
  for (const rule of RULES) {
    if (!rule.re.test(body)) continue;
    const s = scores.get(rule.kind) || { kind: rule.kind, score: 0, name: '', best: 0, headed: false };
    s.score += rule.weight;
    if (rule.name && rule.weight > s.best) Object.assign(s, { name: rule.name, best: rule.weight });
    if (!s.headed && rule.re.test(head)) Object.assign(s, { headed: true, score: s.score + 1 });
    scores.set(rule.kind, s);
  }
  const ranked = [...scores.values()].sort((a, b) => b.score - a.score);
  if (!ranked.length) return { kind: '', name: '', sure: false };
  const [first, second] = ranked;
  return { kind: first.kind, name: first.name, sure: first.score >= SURE && (!second || first.score > second.score) };
}

// Entries told by what only they carry (a shift report's figures, a
// transaction id, a courier's consignment): these stay entries even when
// the text also reads like a paper.
const HARD_ENTRIES = new Set(['shift_report', 'courier_slip', 'book_delivery', 'payment_receipt']);
const BILL_WORDS = word('invoice|bill|memo|cash memo|receipt|বিল|মেমো|রসিদ');

// What an uploaded text is, and whether the rules are sure: a business
// paper, or an entry (a bill, receipt, slip, challan or shift report). A
// plain bill is sure when it has a printed total.
export function decideKind(text) {
  const entry = guessKind(text);
  const paper = classifyPaper(text);
  if (HARD_ENTRIES.has(entry) && !(paper.sure && entry === 'payment_receipt' && !/trx|transaction|ট্রানজেকশন/i.test(String(text)))) return { kind: entry, sure: true };
  if (paper.sure) return { kind: paper.kind, sure: true };
  const total = findTotals(text).total !== null;
  if (entry === 'utility_bill' || (entry === 'vendor_bill' && total) || (entry === 'expense' && total && BILL_WORDS.test(String(text)))) return { kind: entry, sure: true };
  if (paper.kind) return { kind: paper.kind, sure: false };
  // "expense" is only what is left when nothing else fits: no guess at all.
  return { kind: entry === 'expense' ? '' : entry, sure: false };
}

// ---- A paper's facts ----------------------------------------------------------

const SEPARATOR = bn('\\s+(?:to|till|until|upto|up to)\\s+|\\s*[–—]\\s*|\\s+(?:থেকে|হইতে|হতে)\\s+');
const PERIOD = new RegExp(`^(.*?\\d.*?)(?:${SEPARATOR})(.*\\d.*)$`, 'iu');

// "from 1 January 2026 to 31 December 2028", "১ জানুয়ারি ২০২৬ থেকে ৩১ ডিসেম্বর ২০২৮ পর্যন্ত".
function periodIn(line) {
  const m = PERIOD.exec(line);
  if (!m) return null;
  const from = findDate(m[1]);
  const to = findDate(m[2]);
  return from && to && to > from ? { from, to } : null;
}

const EXPIRY = new RegExp(bn('valid\\s*(?:until|till|up\\s*to|upto|through)|expir\\w*|date of expiry|মেয়াদ(?:োত্তীর্ণ)?(?:\\s*(?:শেষ|উত্তীর্ণ)\\w*)?|বৈধতা'), 'iu');
const VALID_TILL_BN = new RegExp(bn('পর্যন্ত\\s*(?:বৈধ|কার্যকর|বলবৎ)'), 'u');

// The date after a label on its line, or on the next line when the label
// stands alone.
function dateAfter(all, i, label) {
  const m = label.exec(all[i]);
  const rest = all[i].slice(m.index + m[0].length);
  return findDate(rest) || (!/\d/.test(rest) && i + 1 < all.length ? findDate(all[i + 1]) : '');
}

function expiryOf(all) {
  for (let i = 0; i < all.length; i++) {
    if (VALID_TILL_BN.test(all[i]) && findDate(all[i])) return (periodIn(all[i]) || { to: findDate(all[i]) }).to;
    if (!EXPIRY.test(all[i])) continue;
    const period = periodIn(all[i]);
    const date = period ? period.to : dateAfter(all, i, EXPIRY);
    if (date) return date;
  }
  return '';
}

const NUMBER = new RegExp(
  `(?<![${L}])(?:${bn('licen[cs]e|registration|reg\\.?|reference|ref\\.?|memo|policy|certificate|e-?tin|tin|bin|serial|deed|লাইসেন্স|নিবন্ধন|স্মারক|সূত্র|পলিসি|সনদ|দলিল')})`
  + `\\s*(?:no\\.?|number|নং|নম্বর|#)?\\s*[:#.-]?\\s*(?=[A-Za-z0-9./-]*\\d)([A-Za-z0-9][A-Za-z0-9./-]{2,30})`, 'iu',
);

const ISSUE_DATE = new RegExp(bn('date of issue|issue date|issued on|dated|date|ইস্যুর তারিখ|তারিখ'), 'iu');
const NOT_ISSUE = new RegExp(bn('valid|expir|renew|due|within|before|পর্যন্ত|মেয়াদ|মধ্যে'), 'iu');

// The paper's own date: a labelled one, else the first date that is not an
// expiry, a period or a deadline.
function issueDate(all) {
  for (let i = 0; i < all.length; i++) {
    if (ISSUE_DATE.test(all[i]) && !NOT_ISSUE.test(all[i])) {
      const date = dateAfter(all, i, ISSUE_DATE);
      if (date) return date;
    }
  }
  const plain = all.find((l) => !NOT_ISSUE.test(l) && !periodIn(l) && findDate(l));
  return plain ? findDate(plain) : '';
}

const PARTY_LABEL = new RegExp(
  `(?<![${L}])(?:${bn('issued by|issuing authority|issuing office|from|landlord|lessor|lender|insurer|প্রেরক|ইস্যুকারী|প্রদানকারী|বাড়িওয়ালা|বাড়ির মালিক')})\\s*[:：-]\\s*([^\\n]{2,60})`, 'iu',
);
const BETWEEN = new RegExp(`between\\s+(.{2,60}?)\\s+and\\s+(.{2,60}?)(?:[,.(]|$)`, 'iu');
const OFFICE = word('office|authority|corporation|board|bank|insurance|commission|ministry|department|directorate|circle|zone|council|limited|ltd|কার্যালয়|অফিস|কর্পোরেশন|ব্যাংক|বোর্ড|অধিদপ্তর|মন্ত্রণালয়|কর অঞ্চল|পৌরসভা|কমিশন');
const tidy = (name) => name.replace(/\s+/g, ' ').replace(/[\s,.;:–—-]+$/, '').trim().slice(0, 60);

// Who the paper is from (or with): a labelled name, the other side of
// "between … and …", else an office named in the heading. own: the shop's
// name, which is never the other party.
function partyOf(all, own) {
  const mine = (name) => Boolean(own) && name.toLowerCase().includes(own.toLowerCase());
  const body = all.join('\n');
  const labelled = PARTY_LABEL.exec(body);
  if (labelled && !mine(labelled[1])) return tidy(labelled[1]);
  const sides = BETWEEN.exec(body);
  if (sides) return tidy(mine(sides[1]) ? sides[2] : sides[1]);
  const office = all.slice(0, 3).find((l) => OFFICE.test(l) && !/\d{3}/.test(l) && !mine(l));
  return office ? tidy(office) : '';
}

const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const BY_DATE = new RegExp(bn('on or before|not later than|no later than|latest by|(?:reply|respond|submit|pay|appear)\\s+by'), 'iu');
const BY_DATE_BN = new RegExp(bn('তারিখের মধ্যে|এর মধ্যে'), 'u');
const WITHIN = new RegExp(bn('within\\s+(\\d{1,3})\\s*(?:\\(\\w+\\)\\s*)?(?:working\\s+|calendar\\s+)?days|(\\d{1,3})\\s*(?:কার্য\\s*)?(?:দিনের|দিবসের)\\s*মধ্যে'), 'iu');

// The day a letter must be answered by: a date it names ("on or before
// 22 December 2026", "২২ ডিসেম্বর ২০২৬ তারিখের মধ্যে"), else so many days
// ("within 15 days", "১৫ দিনের মধ্যে") counted from the letter's own date.
function replyBy(all, from) {
  for (let i = 0; i < all.length; i++) {
    if (BY_DATE.test(all[i])) {
      const date = dateAfter(all, i, BY_DATE);
      if (date) return date;
    }
    if (BY_DATE_BN.test(all[i]) && findDate(all[i])) return findDate(all[i]);
  }
  const days = WITHIN.exec(all.join('\n'));
  return days && from ? addDays(from, Number(days[1] || days[2])) : '';
}

// Letters that ask for an answer by a day.
const ASKS_REPLY = new Set(['govt_letter', 'tax_paper', 'bank_paper']);

// What a business paper says. today: the day it came, from which "within
// 15 days" is counted when the paper has no date of its own.
//   {name, date, number, party, expires_on, period_from, reply_by}
export function readPaper(text, kind, { own = '', today = '' } = {}) {
  const all = linesOf(text);
  const paper = classifyPaper(text);
  const period = all.map(periodIn).find(Boolean) || null;
  const date = issueDate(all);
  const number = NUMBER.exec(all.join('\n'));
  return {
    name: paper.kind === kind ? paper.name : '',
    date,
    number: number ? number[1].replace(/[./-]+$/, '') : '',
    party: partyOf(all, own),
    expires_on: expiryOf(all) || (period ? period.to : ''),
    period_from: period ? period.from : '',
    reply_by: ASKS_REPLY.has(kind) ? replyBy(all, date || today) : '',
  };
}
