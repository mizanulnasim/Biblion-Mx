// A book's details from the text on its printed details page (the page with first edition, publisher, price and
// ISBN), as Google's text recognition gives it: plain rules, no outside service. Whatever the rules could not find
// or are not sure of is listed in `unsure`, and only then is the page worth sending on for a second reading.
const BN = '০১২৩৪৫৬৭৮৯';
const western = (s) => s.replace(/[০-৯]/g, (d) => BN.indexOf(d));
// The labels such pages use, in Bangla and English, each followed by a colon, a visarga, a dash or just a space.
const LABELS = {
  publisher: ['প্রকাশক', 'প্রকাশনা', 'প্রকাশনী', 'published by', 'publisher'],
  first: ['প্রথম প্রকাশ', 'প্রকাশকাল', 'first published', 'first edition'],
  cover: ['প্রচ্ছদ', 'cover design', 'cover'],
  printer: ['মুদ্রণ', 'মুদ্রক', 'printed by', 'printer', 'printed at'],
  price: ['মূল্য', 'দাম', 'price'],
  rights: ['স্বত্ব', 'গ্রন্থস্বত্ব', 'copyright', '©'],
};
const labelled = (line) => {
  const low = line.toLowerCase();
  for (const [k, names] of Object.entries(LABELS)) for (const n of names) if (low.startsWith(n)) {
    const rest = line.slice(n.length);
    if (n === '©' || /^\s*[:ঃ：\-–—]|^\s+\S/.test(rest)) return [k, rest.replace(/^\s*[:ঃ：\-–—]?\s*/, '').trim()];
  }
  return null;
};
// An ISBN's own last digit proves the rest was read right.
const isbnOk = (d) => (d.length === 13 ? [...d].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10 === 0
  : d.length === 10 && [...d].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0);
const isbnIn = (text) => {
  const m = western(text).match(/ISBN(?:[- ]?1[03])?\s*[:ঃ]?\s*([0-9OoXx][0-9OoXx \-–]{8,20})/i);
  if (!m) return null;
  // A letter O read for a zero is the commonest slip; it is put right only when the check digit then agrees.
  const raw = m[1].replace(/[ \-–]/g, '').toUpperCase(), fixed = raw.replace(/O/g, '0');
  return isbnOk(raw) ? { isbn: raw, sure: true } : isbnOk(fixed) ? { isbn: fixed, sure: true } : { isbn: fixed, sure: false };
};
export function readImprint(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), out = {}, free = [], unsure = [];
  for (const line of lines) {
    if (/ISBN/i.test(line)) continue;
    const hit = labelled(line);
    if (hit) { if (!(hit[0] in out) && hit[1]) out[hit[0]] = hit[1]; } else free.push(line);
  }
  // The lines above the labelled ones that carry no label: the title first, then who wrote it.
  if (free[0]) out.title = free[0]; if (free[1]) out.author = free[1];
  const isbn = isbnIn(text); if (isbn) { out.isbn = isbn.isbn; if (!isbn.sure) unsure.push('isbn'); }
  if (out.price) { const n = western(out.price).replace(/,/g, '').match(/\d+(?:\.\d+)?/); if (n) out.price = Math.round(+n[0]); else { delete out.price; } }
  if (out.first) { const y = western(out.first).match(/(?:19|20)\d\d/); if (y) out.year = +y[0]; }
  for (const k of ['title', 'author', 'publisher', 'price']) if (!(k in out)) unsure.push(k);
  // Title and author are told only by their place on the page, so they are sure only when the page has just those two.
  if (free.length > 2) for (const k of ['title', 'author']) if (!unsure.includes(k)) unsure.push(k);
  return { ...out, unsure };
}
