// How many copies. The number is said, typed, or every copy's barcode is scanned; it is then set against the
// delivery note's line, and, where the pile is put on the scale, against the pile's weight.
import { BANGLA_NUMBERS } from '../intake/weight.js';
import { bangla, plain, say, western } from './text.js';

// The words that go with a number of copies.
const COPIES = /\s*(?:copies|copy|books?|pieces?|pcs|কপি|খানা|বই|টি|টা)$/iu;
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
// Bangla number words as looked up: the nasal sign is often dropped in speech-to-text and ঊ comes as উ.
const loose = (word) => plain(word).replace(/ঁ/g, '').replace(/ঊ/g, 'উ');
const BANGLA = BANGLA_NUMBERS.map((names) => names.split('|').map(loose));

// "twelve", "twenty five copies", "বারো কপি", "১২টি" -> the number; figures of any size, words up to 99 (the
// Bangla ones are those weight.js knows). Anything else, a weight included, -> null.
const heard = (text) => {
  const said = loose(String(text).normalize('NFC').trim().replace(COPIES, ''));
  if (/^\d+$/.test(said)) return Number(said) || null;
  const bn = BANGLA.findIndex((names) => names.includes(said));
  if (bn >= 0) return bn || null;
  const [first, second, ...more] = said.split(' ');
  const tens = TENS.indexOf(first);
  const ones = ONES.indexOf(tens >= 0 ? second ?? 'zero' : first);
  if (more.length || ones < 0 || (tens >= 0 ? ones > 9 : second !== undefined)) return null;
  return (tens >= 0 ? (tens + 2) * 10 : 0) + ones || null;
};

// { scans: [barcodes] } | { typed: 12 } | { said: 'twelve' } for one edition -> { copies, by } and, for scans,
// the barcodes in the pile that are not this edition's (`strays`: another book has got in). When no number can
// be made of it, copies is null and `ask` says what is wanted.
export function readCount({ said, typed, scans }, record = {}) {
  if (scans) {
    const codes = scans.map((scan) => western(scan).replace(/\D/g, ''));
    if (!record.barcode) return { copies: null, by: 'scan', ask: say('This edition has no barcode on record. Say or type the number.', 'এই সংস্করণের বারকোড রেকর্ডে নেই। সংখ্যাটি বলুন বা লিখুন।') };
    const strays = codes.filter((code) => code !== record.barcode);
    return { copies: codes.length - strays.length, by: 'scan', ...(strays.length ? { strays } : {}) };
  }
  const copies = typed !== undefined ? (Number.isInteger(typed) && typed >= 1 ? typed : null) : said !== undefined ? heard(said) : null;
  const by = typed !== undefined ? 'typed' : 'said';
  return copies ? { copies, by } : { copies: null, by, ask: say('How many copies? Say or type the number.', 'কত কপি? সংখ্যাটি বলুন বা লিখুন।') };
}

// The count beside the note's line: 'as-noted', 'short' or 'extra', and by how many.
export function againstNote(copies, quantity) {
  const by = Math.abs(copies - quantity);
  const verdict = copies === quantity ? 'as-noted' : copies < quantity ? 'short' : 'extra';
  const words = {
    'as-noted': say(`${copies} copies, as on the note.`, `${bangla(copies)} কপি, চালানের সঙ্গে মিলেছে।`),
    short: say(`${copies} copies; the note says ${quantity}: ${by} short.`, `${bangla(copies)} কপি; চালানে ${bangla(quantity)}: ${bangla(by)} কপি কম।`),
    extra: say(`${copies} copies; the note says ${quantity}: ${by} extra.`, `${bangla(copies)} কপি; চালানে ${bangla(quantity)}: ${bangla(by)} কপি বেশি।`),
  };
  return { verdict, by, words: words[verdict] };
}

// The pile on the scale as a check on the count, without counting twice.
//   pileGrams   what the scale shows for the whole pile
//   copyGrams   one copy's weight, from first intake
//   scaleGrams  how far the scale may be out on any one weighing (a kitchen scale: 1 to 5 g)
//   spread      how far one copy may differ from another of the same printing, as a share of its weight
//   maxGrams    what the scale takes
// A count of n fits when the pile is within n copies' worth of variation of n × copyGrams: each copy may differ
// by copyGrams × spread, and the one copy weighed at intake may itself have been read scaleGrams out, which
// counts n times; the pile's own reading adds scaleGrams once.
//   agrees         only the counted number fits
//   differs        the counted number does not fit; `fits` holds the numbers that do (none: another book or
//                  other paper is in the pile, and one copy should be weighed)
//   cannot-decide  no copy weight on record, the pile is more than the scale takes, or the pile is so large
//                  that its variation is more than one copy, so the neighbouring numbers fit as well
// The defaults are assumptions until piles have been weighed in the shop.
export function pileCheck({ pileGrams, copyGrams, counted, scaleGrams = 2, spread = 0.02, maxGrams = 5000 }) {
  const undecided = (reason, words) => ({ verdict: 'cannot-decide', reason, fits: [], words });
  if (!(copyGrams > 0)) return undecided('no-weight', say('This book has no weight on record, so the pile cannot check the count.', 'এই বইয়ের ওজন রেকর্ডে নেই, তাই স্তূপের ওজন দিয়ে গোনা মেলানো যাচ্ছে না।'));
  if (!(pileGrams > 0)) return undecided('no-pile', say('The pile was not weighed.', 'স্তূপটি ওজন করা হয়নি।'));
  if (pileGrams > maxGrams) return undecided('over-scale', say('The pile is more than the scale takes. Weigh it in two parts.', 'স্তূপটি পাল্লার সীমার চেয়ে ভারী। দুই ভাগে ওজন করুন।'));
  const estimate = pileGrams / copyGrams;
  const fit = (n) => Math.abs(pileGrams - n * copyGrams) <= scaleGrams + n * (copyGrams * spread + scaleGrams);
  const fits = [];
  for (let n = Math.max(1, Math.floor(estimate * 0.8)); n <= Math.ceil(estimate * 1.2) + 1; n += 1) if (fit(n)) fits.push(n);
  const base = { estimate: Math.round(estimate * 10) / 10, fits };
  if (fits.includes(counted) && fits.length === 1) return { verdict: 'agrees', reason: 'fits', ...base, words: say(`The pile's weight agrees: ${counted} copies.`, `স্তূপের ওজন মিলেছে: ${bangla(counted)} কপি।`) };
  if (fits.includes(counted)) {
    return { verdict: 'cannot-decide', reason: 'pile-too-large', ...base, words: say(`The pile is too large for its weight to tell ${fits[0]} from ${fits.at(-1)} copies. Weigh it in smaller piles to check.`, `স্তূপ এত বড় যে ওজন দিয়ে ${bangla(fits[0])} আর ${bangla(fits.at(-1))} কপি আলাদা করা যায় না। মেলাতে চাইলে ছোট ছোট স্তূপে ওজন করুন।`) };
  }
  if (!fits.length) return { verdict: 'differs', reason: 'no-count-fits', ...base, words: say('The pile fits no whole number of copies. Another book or other paper may be in it: weigh one copy.', 'স্তূপের ওজন কোনো পূর্ণ সংখ্যক কপির সঙ্গে মেলে না। অন্য বই বা অন্য কাগজ থাকতে পারে: একটি কপি ওজন করুন।') };
  const range = fits.length === 1 ? say(String(fits[0]), bangla(fits[0])) : say(`${fits[0]} to ${fits.at(-1)}`, `${bangla(fits[0])} থেকে ${bangla(fits.at(-1))}`);
  return { verdict: 'differs', reason: 'miscount', ...base, words: say(`You gave ${counted}; the pile weighs like ${range.en}. Count again.`, `আপনি দিয়েছেন ${bangla(counted)}; স্তূপের ওজন ${range.bn} কপির মতো। আবার গুনুন।`) };
}
