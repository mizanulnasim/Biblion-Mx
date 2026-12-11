// A book's details from the text on its printed details page (the page with first edition, publisher, price and
// ISBN), as Google's text recognition gives it: plain rules, no outside service. Whatever the rules could not find
// or are not sure of is listed in `unsure`, and only then is the page worth sending on for a second reading.
const BN = '০১২৩৪৫৬৭৮৯';
const western = (s) => s.replace(/[০-৯]/g, (d) => BN.indexOf(d));
// The labels such pages use, in Bangla and English, each followed by a colon, a visarga, a dash or just a space.
const LABELS = {
  author: ['লেখক', 'রচনা', 'author', 'written by'],
  translator: ['অনুবাদক', 'অনুবাদ', 'ভাষান্তর', 'translated by', 'translator', 'translation'],
  editor: ['সম্পাদনা', 'সম্পাদক', 'edited by', 'editor'],
  illustrator: ['অলংকরণ', 'অলঙ্করণ', 'illustrated by', 'illustrations', 'illustrator'],
  publisher: ['প্রকাশক', 'প্রকাশনা', 'প্রকাশনী', 'published by', 'publisher'],
  first: ['প্রথম প্রকাশ', 'প্রকাশকাল', 'first published', 'first edition'],
  cover: ['প্রচ্ছদ', 'cover design', 'cover'],
  printer: ['মুদ্রণ', 'মুদ্রক', 'printed by', 'printer', 'printed at'],
  price: ['মূল্য', 'দাম', 'price'],
  pages: ['পৃষ্ঠা সংখ্যা', 'পৃষ্ঠাসংখ্যা', 'পৃষ্ঠা', 'pages'],
  rights: ['স্বত্ব', 'গ্রন্থস্বত্ব', 'copyright', '©'],
};
// A later printing or edition says so in its first words: "দ্বিতীয় মুদ্রণ", "Third edition", "2nd printing".
const LATER = /^(?:(?:দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম|পুনর্মুদ্রণ|পরিমার্জিত|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|revised|\d+(?:st|nd|rd|th)|[০-৯]+(?:য়|র্থ|ম))\s+(?:প্রকাশ|মুদ্রণ|সংস্করণ|edition|printing|impression)|reprint(?:ed)?\b|পুনর্মুদ্রণ)/i;
const ALONE = new Map(Object.entries(LABELS).flatMap(([k, names]) => names.map((n) => [n, k])));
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
// A printed year: the common one as it stands; a Bangla calendar year (14xx) turned into the common one, give or take one.
const yearIn = (t) => {
  const w = western(t), y = w.match(/(?:19|20)\d\d/), b = w.match(/1[34]\d\d/);
  return y ? { year: +y[0], sure: true } : b ? { year: +b[0] + 593, sure: false } : null;
};
// The price in taka: the number beside the taka word or sign when the line has one, else the line's first number.
const takaIn = (t) => {
  const w = western(t).replace(/,/g, ''), n = '(\\d+(?:\\.\\d+)?)', near = w.match(new RegExp('(?:৳|টাকা|tk\\.?|taka|bdt)\\s*' + n, 'i')) || w.match(new RegExp(n + '\\s*(?:৳|টাকা|tk\\b|taka|bdt|/[-=])', 'i')), any = near || w.match(new RegExp(n));
  return any ? Math.round(+any[1]) : null;
};
const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export function readImprint(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), out = {}, free = [], unsure = [];
  let open = null, seen = false;
  for (const line of lines) {
    if (/ISBN/i.test(line)) { open = null; continue; }
    if (LATER.test(line)) { out.latest = line; open = null; seen = true; continue; }
    const bare = ALONE.get(line.toLowerCase().replace(/\s*[:ঃ：]$/, '')), hit = labelled(line) || (bare ? [bare, ''] : null);
    // A label alone on its line has its words on the next line.
    if (hit) { seen = true; open = !(hit[0] in out) && !hit[1] ? hit[0] : null; if (!(hit[0] in out) && hit[1]) out[hit[0]] = hit[1]; }
    else if (open) { out[open] = line; open = null; }
    else if (!seen) free.push(line);
  }
  // The lines above the labelled ones that carry no label: the title first, then who wrote it.
  if (free[0]) out.title = free[0];
  const named = 'author' in out; if (!named && free[1]) out.author = free[1];
  const isbn = isbnIn(text); if (isbn) { out.isbn = isbn.isbn; if (!isbn.sure) unsure.push('isbn'); }
  if (out.price) { const n = takaIn(out.price); if (n) out.price = n; else delete out.price; }
  if (out.pages) { const n = western(out.pages).match(/\d+/); if (n) out.pages = +n[0]; else delete out.pages; }
  const y = yearIn(out.first || '') || yearIn(out.rights || ''); if (y) { out.year = y.year; if (!y.sure) unsure.push('year'); }
  if (out.title) out.language = /[\u0980-\u09FF]/.test(out.title) ? 'bn' : 'en';
  for (const k of ['title', 'author', 'publisher', 'price']) if (!(k in out)) unsure.push(k);
  // Title and author told only by their place on the page are sure only when the page has just those two lines.
  if (free.length > (named ? 1 : 2)) for (const k of named ? ['title'] : ['title', 'author']) if (!unsure.includes(k)) unsure.push(k);
  return { ...out, unsure };
}
// The shop's own record of the title (from its requisitions, deliveries and their checks): by ISBN, else by name.
export function mxBook(read, books) {
  const t = plain(read.title || '');
  return books.find((b) => b.isbn && b.isbn === read.isbn) || books.find((b) => t && [b.title, ...(b.aliases || '').split(',')].some((n) => plain(n) === t)) || null;
}
// Every detail is checked in every place that can know it, and each place is trusted as far as it deserves:
// 1. the shop's own record (`mx`: title, author, publisher, isbn, price) settles a field it agrees with, fills one
//    the book did not give, and where it differs both are kept for the person to choose;
// 2. the rest of the book (`texts`: recognised text of the cover, back, spine, flaps and other pages; `barcode`):
//    a title or writer printed there too is right, a price or ISBN printed there fills or checks the page's;
// 3. the internet (`web`: title, author, publisher, isbn) can agree, which settles, or fill an empty field, which
//    stays unsure; it never overrules the book or the shop.
export function settle(read, { texts = [], barcode = '', mx = null, web = null } = {}) {
  const out = { ...read }, unsure = new Set(read.unsure), differs = {}, all = plain(texts.join(' '));
  const same = (k, a, b) => (k === 'price' || k === 'isbn' ? String(a) === String(b) : plain(a) === plain(b) || (plain(a).length > 3 && plain(b).length > 3 && (plain(a).includes(plain(b)) || plain(b).includes(plain(a)))));
  const check = (k, v, from, fills) => {
    if (v === undefined || v === null || v === '') return;
    if (out[k] === undefined) { out[k] = v; if (fills) unsure.delete(k); else unsure.add(k); }
    else if (same(k, out[k], v)) unsure.delete(k);
    else if (from !== 'web') { unsure.add(k); (differs[k] ||= {})[from] = v; }
  };
  for (const k of ['title', 'author']) if (out[k] && all && all.includes(plain(out[k]))) unsure.delete(k);
  const code = barcode.replace(/[^0-9Xx]/g, '').toUpperCase();
  if (code && isbnOk(code)) { if (unsure.has('isbn')) { delete out.isbn; unsure.delete('isbn'); } check('isbn', code, 'barcode', true); }
  for (const t of texts) {
    const i = isbnIn(t); if (i && i.sure) { if (unsure.has('isbn') && !differs.isbn) delete out.isbn; check('isbn', i.isbn, 'book', true); }
    for (const l of t.split(/\r?\n/)) { const h = labelled(l.trim()); if (h && h[0] === 'price') check('price', takaIn(h[1]), 'book', true); }
  }
  const fields = ['title', 'author', 'publisher', 'isbn', 'price'];
  if (web) for (const k of fields) check(k, web[k], 'web', false);
  if (mx) for (const k of fields) check(k, mx[k], 'mx', true);
  return { ...out, unsure: [...unsure], differs };
}
