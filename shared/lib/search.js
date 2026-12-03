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

// ---- Small spelling mistakes in names ----------------------------------------

// A typed word of this many letters may be one mistake away from a name's
// word; a longer one two. A mistake is a letter wrong, missing or extra, or
// two neighbouring letters swapped. Shorter words, and anything with a
// digit in it (numbers, dates, codes), are never forgiven.
const CLOSE_FROM = 4;
const CLOSER_FROM = 8;
const LETTERS = /^[\p{L}\p{M}]+$/u;

// Whether two words (arrays of code points) are within `most` mistakes.
function within(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return false;
  let before = null;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (same ? 0 : 1));
      if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, before[j - 2] + 1);
      next.push(cost);
      if (cost < least) least = cost;
    }
    if (least > most) return false;
    before = row;
    row = next;
  }
  return row[b.length] <= most;
}

// For when matcher() found nothing: a predicate over a name that forgives
// a small spelling mistake in each typed word long enough ("rahmna" finds
// Rahman). Every typed word must still be found, the others as matcher()
// finds them. Null when no typed word can be forgiven.
export function closeMatcher(query) {
  const terms = words(isoDates(normalise(query || ''))).map((term) => {
    const most = !LETTERS.test(term) ? 0 : [...term].length >= CLOSER_FROM ? 2 : [...term].length >= CLOSE_FROM ? 1 : 0;
    return { term, most, letters: [...term] };
  });
  if (!terms.some((t) => t.most)) return null;
  return (name) => {
    const text = normalise(name);
    const found = words(text);
    return terms.every(({ term, most, letters }) => (term.length >= 3 ? text.includes(term) : found.includes(term))
      || (most > 0 && found.some((word) => within(letters, [...word], most))));
  };
}

