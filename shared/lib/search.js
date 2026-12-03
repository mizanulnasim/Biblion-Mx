// The list search used by every paged list.
//   - words of 3 or more characters match anywhere
//   - shorter words match whole words only
//   - an ISO date (2026-11-21) counts as one word; a date typed as the
//     app shows it ("21 Nov 2026", "Sat 21 Nov", "২১ নভে ২০২৬") is read
//     as that date (without a year: that day of any year)
//   - Bangla digits are read as Latin digits
//   - a comma between digits is a thousands separator: "3,250" is 3250
//   - Bangla vowel signs are part of a word, never a separator

const BN_ZERO = 0x09e6;

export function latinDigits(text) {
  return String(text).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - BN_ZERO));
}

function normalise(text) {
  return latinDigits(text).replace(/(\d),(?=\d)/g, '$1').toLowerCase();
}

// A month, and a day of the week, by its name or the start of it (3
// letters or more), in English or Bangla.
const MONTHS = [
  ['january', 'জানুয়ারি'], ['february', 'ফেব্রুয়ারি'], ['march', 'মার্চ'], ['april', 'এপ্রিল'], ['may', 'মে'], ['june', 'জুন'],
  ['july', 'জুলাই'], ['august', 'আগস্ট'], ['september', 'সেপ্টেম্বর'], ['october', 'অক্টোবর'], ['november', 'নভেম্বর'], ['december', 'ডিসেম্বর'],
];
const WEEKDAYS = [['sunday', 'রবিবার'], ['monday', 'সোমবার'], ['tuesday', 'মঙ্গলবার'], ['wednesday', 'বুধবার'], ['thursday', 'বৃহস্পতিবার'], ['friday', 'শুক্রবার'], ['saturday', 'শনিবার']];
const named = (list, word) => list.findIndex((names) => names.some((name) => name.startsWith(word) && word.length >= Math.min(3, name.length))) + 1;
const SHOWN_DATE = /(?:([\p{L}\p{M}]+)\s+)?(\d{1,2})\s+([\p{L}\p{M}]+)(?:\s+(\d{4}))?(?![\p{L}\p{M}\p{N}])/gu;
// The year of a date typed without one: found in any year.
const ANY_YEAR = '0000';

// A date typed as the app shows it ("21 nov 2026", "sat 21 nov") as
// 2026-11-21 (0000-11-21 without a year); anything else stays as typed.
function isoDates(text) {
  return text.replace(SHOWN_DATE, (typed, before, day, word, year) => {
    const month = named(MONTHS, word);
    if (!month || Number(day) > 31) return typed;
    return `${before && !named(WEEKDAYS, before) ? `${before} ` : ''}${year || ANY_YEAR}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
  });
}

const ISO_DATE = /\d{4}-\d{2}-\d{2}/g;
// Letters, digits and combining marks (Bangla vowel signs, hasanta) make words.
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

function words(text) {
  const dates = text.match(ISO_DATE) || [];
  const rest = text.replace(ISO_DATE, ' ').match(WORD) || [];
  return [...dates, ...rest];
}

// Returns a predicate over a row's searchable text, or null when the query is empty.
export function matcher(query) {
  const terms = words(isoDates(normalise(query || '')));
  if (!terms.length) return null;
  return (haystack) => {
    const text = normalise(haystack);
    let wordSet = null;
    return terms.every((term) => {
      if (term.startsWith(`${ANY_YEAR}-`)) return text.includes(term.slice(ANY_YEAR.length));
      if (term.length >= 3) return text.includes(term);
      if (!wordSet) wordSet = new Set(words(text));
      return wordSet.has(term);
    });
  };
}
