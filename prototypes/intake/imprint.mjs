// A book's details from the text on its printed details page (the page with first edition, publisher, price and
// ISBN), as Google's text recognition gives it: plain rules, no outside service. Whatever the rules could not find
// or are not sure of is listed in `unsure`, and only then is the page worth sending on for a second reading.
const BN = '০১২৩৪৫৬৭৮৯';
const western = (s) => s.replace(/[০-৯]/g, (d) => BN.indexOf(d));
// Recognised text comes with a byte-order mark, Windows line ends, joiners nobody sees, and letters such as য় as one
// sign or as two: all of it is brought to one form before anything is compared.
const tidy = (s) => String(s ?? '').normalize('NFC').replace(/[​-‍⁠﻿]/g, '').replace(/\r\n?/g, '\n');
const rows = (text) => tidy(text).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
// What two spellings of one name share: letters with their vowel signs (without them নদী and নাদ are one word) and
// figures of one kind; spaces, case and punctuation are left out.
const plain = (s) => western(tidy(s)).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
const words = (s) => western(tidy(s)).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).join(' ');
// A person or a house is the same with a title, a town or a second name added, as long as whole words match; one
// word alone inside a longer name ("করিম") proves nothing.
const within = (a, b) => {
  const [short, long] = [words(a), words(b)].sort((x, y) => x.length - y.length);
  return short === long || (short.includes(' ') && ` ${long} `.includes(` ${short} `));
};
// The labels such pages use, in Bangla and English. A name that fills two places is written with a plus.
const LABELS = {
  author: ['লেখক', 'রচনা', 'author', 'written by'],
  translator: ['অনুবাদক', 'অনুবাদ', 'ভাষান্তর', 'translated by', 'translator', 'translation'],
  editor: ['সম্পাদনা', 'সম্পাদনায়', 'সম্পাদক', 'edited by', 'editor'],
  compiler: ['সংকলন', 'সংকলক', 'compiled by', 'compiler'],
  'cover+illustrator': ['প্রচ্ছদ ও অলংকরণ', 'প্রচ্ছদ ও অলঙ্করণ', 'cover and illustrations'],
  illustrator: ['অলংকরণ', 'অলঙ্করণ', 'illustrated by', 'illustrations', 'illustrator'],
  publisher: ['প্রকাশক', 'প্রকাশনা', 'প্রকাশনায়', 'প্রকাশনী', 'published by', 'publisher'],
  distributor: ['পরিবেশক', 'পরিবেশনা', 'পরিবেশনায়', 'distributed by', 'distributor'],
  first: ['প্রথম প্রকাশ', 'প্রথম মুদ্রণ', 'প্রথম সংস্করণ', 'প্রকাশকাল', 'প্রকাশ', 'first published', 'first edition'],
  cover: ['প্রচ্ছদ', 'cover design', 'cover'],
  printer: ['মুদ্রণ', 'মুদ্রণে', 'মুদ্রক', 'printed by', 'printer', 'printed at'],
  price: ['মূল্য', 'দাম', 'price'],
  pages: ['পৃষ্ঠা সংখ্যা', 'পৃষ্ঠাসংখ্যা', 'পৃষ্ঠা', 'pages'],
  rights: ['স্বত্ব', 'গ্রন্থস্বত্ব', 'copyright', '©'],
};
// Longest first, so that "প্রকাশ" does not answer for "প্রকাশনায়". The names hold nothing a pattern reads specially.
const NAMES = Object.entries(LABELS).flatMap(([k, names]) => names.map((n) => [tidy(n), k])).sort((a, b) => b[0].length - a[0].length);
const ALONE = new Map(NAMES);
// After a label: a colon, a visarga or a full stop of either script; or a dash, which must stand clear of the words
// ("লেখক-পরিচিতি" is a heading, not a writer).
const MARK = /^(?:\s*[:ঃः：।৷]|\s*[-–—](?=\s|$)|\s+[-–—])\s*/;
// A second label on the same line is believed only with a colon after it: a dash or a space is too common in names.
const SECOND = new RegExp(`\\s+(?=(?:${NAMES.map(([n]) => n).join('|')})\\s*[:ঃः：])`, 'i');
// A later printing or edition says so in its first words: "দ্বিতীয় মুদ্রণ", "Third edition", "2nd printing".
const LATER = new RegExp(tidy(/^(?:(?:দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম|পুনর্মুদ্রণ|পরিমার্জিত|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|revised|\d+(?:st|nd|rd|th)|[০-৯]+(?:য়|র্থ|ম))\s+(?:প্রকাশ|মুদ্রণ|সংস্করণ|edition|printing|impression)|reprint(?:ed)?\b|পুনর্মুদ্রণ)/.source), 'i');
// A line that is nothing but which volume or part this is: "দ্বিতীয় খণ্ড", "খণ্ড ২", "Volume 2", "Part One".
const VOLUME = /^(?:\S+ (?:খণ্ড|পর্ব)|(?:খণ্ড|পর্ব|volume|vol\.?|part)\s*[:\-]?\s*\S+)$/i;
// A line that only says what kind of book it is stands between the title and the writer and is neither.
const GENRE = new Set(['উপন্যাস', 'কিশোর উপন্যাস', 'গল্প', 'ছোটগল্প', 'গল্পগ্রন্থ', 'কবিতা', 'কাব্যগ্রন্থ', 'প্রবন্ধ', 'নাটক', 'a novel', 'novel', 'poems', 'stories', 'short stories', 'essays'].map(plain));
const labelled = (line) => {
  const low = line.toLowerCase();
  for (const [n, k] of NAMES) if (low.startsWith(n)) {
    const rest = line.slice(n.length), mark = rest.match(MARK);
    if (mark || n === '©') return [k, rest.slice(mark ? mark[0].length : 0).trim(), true];
    // A bare space is enough only where a title is unlikely to begin the same way: "… by", "… at", the rights line,
    // the first printing (but not the short "প্রকাশ"), and a price or page count that goes straight on to its number.
    const number = /^\s+(?:[\d০-৯৳]|টাকা|tk|taka|bdt)/i.test(rest);
    if (/^\s+\S/.test(rest) && (/ (?:by|at)$/.test(n) || k === 'rights' || (k === 'first' && n !== 'প্রকাশ') || ((k === 'price' || k === 'pages') && number))) return [k, rest.trim(), false];
  }
  return null;
};
// One line cut where a second label begins, the label or printing words at its own head left whole.
const parts = (line) => {
  const head = (line.match(LATER) || [NAMES.find(([n]) => line.toLowerCase().startsWith(n))?.[0] || ''])[0].length, cut = line.slice(head).match(SECOND);
  return cut ? [line.slice(0, head + cut.index), ...parts(line.slice(head + cut.index).trim())] : [line];
};
// An ISBN's own last digit proves the rest was read right. Thirteen digits begin 978 or 979; ten is the older form.
const isbnOk = (d) => (/^97[89]\d{10}$/.test(d) ? [...d].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10 === 0
  : /^\d{9}[\dX]$/.test(d) && [...d].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0);
// The one form ISBNs are kept and compared in: thirteen digits, a right ten-digit one turned into it.
const isbn13 = (v) => {
  const d = String(v).replace(/[\s-]/g, '').toUpperCase(), body = '978' + d.slice(0, 9);
  return d.length === 10 && isbnOk(d) ? body + (10 - [...body].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10) % 10 : d;
};
// The label, then the digits in groups; the groups may run on to the next line when that line is nothing else.
const ISBN = /(?:I\s?\.?\s?S\s?\.?\s?B\s?\.?\s?N\.?|আইএসবিএন)(?:[- ]?1[03](?!\d))?[ \t]*[:ঃः：\-–—]?\s*([0-9OoXx][0-9OoXx .\-–—]*)(\n[0-9OoXx][0-9OoXx .\-–—]*(?=\n|$))?/gi;
// Every ISBN a text holds: `found` the ones whose check digit is right, `odd` what was printed as one but is not,
// `text` the same text with them blanked, so that the rest of such a line can still be read for other labels.
const isbnsIn = (text) => {
  const found = [], odd = [];
  let left = tidy(text);
  for (const m of western(left).matchAll(ISBN)) {
    const groups = (s) => s.toUpperCase().split(/[ .\-–—\n]+/).filter(Boolean), here = groups(m[1]), all = [...here, ...groups(m[2] || '')];
    // Whatever is printed after the number (a year, a price) is in a group of its own, so the number is sought group
    // by group: thirteen digits first, then ten. A letter O read for a zero is the commonest slip and is put right
    // only when the check digit then agrees.
    let ok = null, used = 0;
    for (const size of [13, 10]) for (let n = 1, d = ''; n <= all.length && !ok; n++) {
      d += all[n - 1];
      const hit = d.length === size && [d, d.replace(/O/g, '0')].find(isbnOk);
      if (hit) { ok = isbn13(hit); used = n; }
    }
    if (ok) { if (!found.includes(ok)) found.push(ok); } else odd.push(here.join('').replace(/O/g, '0').slice(0, 13));
    const end = m.index + m[0].length - (used > here.length ? 0 : (m[2] || '').length);
    left = left.slice(0, m.index) + left.slice(m.index, end).replace(/[^\n]/g, ' ') + left.slice(end);
  }
  return { found, odd, text: left };
};
// A printed year: the common one as it stands; a Bangla calendar year (13xx, 14xx) turned into the common one, give
// or take one; two figures at the end ("বইমেলা ২৪") taken for the nearest such year not in the future. Only the
// first is sure.
const yearIn = (t) => {
  const w = western(t), y = w.match(/(?<!\d)(?:19|20)\d\d(?!\d)/), b = w.match(/(?<!\d)1[34]\d\d(?!\d)/), two = w.match(/(?<!\d)\d\d$/);
  if (y) return { year: +y[0], sure: true };
  if (b) return { year: +b[0] + 593, sure: false };
  return two ? { year: +two[0] + (+two[0] > new Date().getFullYear() % 100 ? 1900 : 2000), sure: false } : null;
};
const BN_DATE = new RegExp(tidy('(?:(?:[\\d০-৯]{1,2}\\s*(?:লা|রা|ঠা|ই|শে)?\\s+)?(?:বৈশাখ|জ্যৈষ্ঠ|আষাঢ়|শ্রাবণ|ভাদ্র|আশ্বিন|কার্তিক|অগ্রহায়ণ|পৌষ|মাঘ|ফাল্গুন|চৈত্র)\\s+)?(?<![\\d০-৯])[1১][34৩৪][\\d০-৯]{2}(?![\\d০-৯])(?:\\s*বঙ্গাব্দ)?'));
// Prices. Only taka is the shop's price: a number tied to another currency is set aside as it is printed.
const FOREIGN = /(?:US\s*\$|\$|USD|£|€|₹|(?<![a-z])Rs\.?|INR)\s*\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s*(?:USD|dollars?|rupees|\$)/gi;
const TAKA = /(?:৳|টাকা|tk\.?|taka|bdt)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:৳|টাকা|tk\b|taka|bdt|\/[-=])/gi;
const BINDING = /হার্ডকভার|পেপারব্যাক|বোর্ড বাঁধাই|hard ?cover|hardback|paperback/i;
// What a price line says: `amounts`, each taka amount with the stretch of the line it stands in (a line may give one
// for each binding) and the binding named there; `other`, foreign prices; `marked`, whether taka is named at all (if
// not, the line's first number is taken); `mended`, whether a letter O beside figures was read as a zero.
const takaOf = (t) => {
  const other = [], amounts = [], num = (s) => Math.round(+s.replace(/,/g, '')), bound = (s) => { const b = s.match(BINDING); return b ? { binding: b[0] } : {}; };
  const w = western(t).replace(FOREIGN, (m, i) => { other.push(t.slice(i, i + m.length).trim()); return ' '.repeat(m.length); });
  const mended = w.replace(/(?<=\d)[Oo](?![a-z])|(?<![A-Za-z])[Oo](?=\d)/g, '0');
  let at = 0;
  for (const piece of mended.split(/(?<=[,;،](?!\d))/)) {
    const text = t.slice(at, at += piece.length).replace(/[\s,;،]+$/, '').trim();
    for (const m of piece.matchAll(TAKA)) amounts.push({ price: num(m[1] || m[2]), text, ...bound(text) });
  }
  const marked = amounts.length > 0, bare = marked ? null : mended.match(/\d[\d,]*(?:\.\d+)?/);
  if (bare) amounts.push({ price: num(bare[0]), text: t.trim(), ...bound(t) });
  return { amounts: amounts.filter((a) => a.price > 0), other, marked, mended: mended !== w };
};
export function readImprint(text) {
  const isbns = isbnsIn(text), out = {}, free = [], unsure = [], priced = [], printings = [];
  const put = (kinds, v) => { for (const k of kinds.split('+')) if (k === 'price') priced.push(v); else if (!(k in out)) out[k] = v; };
  let open = null, seen = false;
  for (const line of rows(isbns.text).flatMap(parts)) {
    if (LATER.test(line)) { printings.push({ text: line, year: yearIn(line)?.year ?? null }); open = null; seen = true; continue; }
    if (VOLUME.test(line)) { put('volume', line); open = null; continue; }
    const bare = ALONE.get(line.toLowerCase().replace(/\s*[:ঃः：\-–—।৷]$/, '')), hit = labelled(line) || (bare ? [bare, ''] : null);
    // A label alone on its line has its words on the next line.
    if (hit) { seen = true; open = hit[1] ? null : hit[0]; if (hit[1]) put(hit[0], hit[1]); }
    else if (open) { put(open, line); open = null; }
    else if (!seen && !GENRE.has(plain(line))) free.push(line);
  }
  // The lines above the labelled ones that carry no label: the title first, then who wrote it.
  if (free[0]) out.title = free[0];
  const named = 'author' in out; if (!named && free[1]) out.author = free[1];
  const joint = (out.author || '').split(/\s+(?:ও|এবং|and|&)\s+|\s*[,،]\s*/).filter(Boolean); if (joint.length > 1) out.authors = joint;
  // No ISBN at all is common and is said plainly; one printed but wrong, or two different ones, is for the person.
  if (isbns.found.length === 1) out.isbn = isbns.found[0];
  else { out.isbn = isbns.found.length ? null : isbns.odd[0] ?? null; if (isbns.found.length) out.isbns = isbns.found; if (out.isbn || out.isbns) unsure.push('isbn'); else out.noIsbn = true; }
  // One taka price is the price; several (one for each binding) are all given and the person chooses; a price only in
  // words or only in another currency is kept as printed for the second reading.
  const paid = priced.map(takaOf), amounts = paid.flatMap((p) => p.amounts).filter((a, i, all) => all.findIndex((b) => b.price === a.price) === i), abroad = paid.flatMap((p) => p.other);
  if (abroad.length) out.priceOther = abroad.join('; ');
  if (amounts.length === 1) { out.price = amounts[0].price; if (amounts[0].binding) out.binding = amounts[0].binding; }
  else if (amounts.length) out.prices = amounts;
  else if (priced.length && !abroad.length) out.priceText = priced.join('; ');
  // "১৬+২৪০": the pages before the text and the text's own, counted together.
  if (out.pages) {
    const w = western(out.pages), sum = w.match(/\d+(?:\s*\+\s*\d+)+/), n = w.match(/\d+/);
    if (sum) { out.pagesParts = sum[0].split('+').map(Number); out.pages = out.pagesParts.reduce((a, b) => a + b); } else if (n) out.pages = +n[0]; else delete out.pages;
  }
  if (printings.length) { out.printings = printings; out.latest = printings.at(-1).text; }
  // The year of first publication: from its own line, else from the rights line, which may be a later printing's.
  const bn = (out.first || '').match(BN_DATE); if (bn) out.firstBn = bn[0];
  const own = yearIn(out.first || ''), y = own || yearIn(out.rights || ''); if (y) { out.year = y.year; if (!own || !y.sure) unsure.push('year'); }
  if (out.title) out.language = /[ঀ-৿]/.test(out.title) ? 'bn' : 'en';
  for (const k of ['title', 'author', 'publisher', 'price']) if (!(k in out) || (k === 'price' && paid.some((p) => p.mended))) unsure.push(k);
  // Title and author told only by their place on the page are sure only when the page has just those two lines;
  // otherwise the loose lines go along, so that the cover can say which of them they are.
  if (free.length > (named ? 1 : 2)) { out.loose = free; for (const k of named ? ['title'] : ['title', 'author']) if (!unsure.includes(k)) unsure.push(k); }
  return { ...out, unsure };
}
// The shop's own record of the title (from its requisitions, deliveries and their checks) and how it was found: by an
// ISBN that was read surely, in either form; else by the name or one of its other names, and then only if the writer,
// where both have one, is the same (many books are called "শ্রেষ্ঠ গল্প").
export function mxBook(read, books) {
  const isbn = read.isbn && !(read.unsure || []).includes('isbn') ? isbn13(read.isbn) : '', t = plain(read.title);
  const coded = isbn && books.find((b) => b.isbn && isbn13(b.isbn) === isbn);
  if (coded) return { book: coded, by: 'isbn' };
  const called = t && books.find((b) => [b.title, ...tidy(b.aliases).split(/[,;،\n]/)].some((n) => plain(n) === t) && (!read.author || !b.author || within(read.author, b.author)));
  return called ? { book: called, by: 'name' } : null;
}
const FIELDS = ['title', 'author', 'publisher', 'isbn', 'price'];
// A title must be the same title ("গল্পসমগ্র" is not "গল্পসমগ্র ২"); a person or house may carry extra whole words.
const same = (k, a, b) => (k === 'price' ? Number(a) === Number(b) : k === 'isbn' ? isbn13(a) === isbn13(b) : k === 'title' ? plain(a) === plain(b) : within(a, b));
// Every detail is checked in every place that can know it:
// 1. the rest of the book (`texts`: recognised text of the cover, back, spine, flaps and other pages; `barcode`): a
//    title or writer printed there as a line of its own is right, and where the page left loose lines the cover says
//    which are the title and the writer; a price or ISBN printed there fills or checks the page's, but an ISBN from
//    another page alone is never sure (it may be another book's, in a list) and a barcode outweighs it;
// 2. the shop's own record (`mx`, as mxBook found it, `by` ISBN or name; the app's printed_price is its price) weighs
//    the same as the book: where both give a detail and agree it is sure (but a record found by name does not confirm
//    the name it was found by); where they differ the book's is shown, the detail is unsure and both are in `differs`;
//    what only the book gives stays as sure as the page made it; what only the record gives is sure if the record
//    was found by ISBN, else only once the rest of the book, the barcode or the internet confirms it. What the record
//    itself took from the internet (listed in its `web`) counts as the internet;
// 3. the internet (`web`) can agree, which confirms, or fill an empty detail, which stays unsure; where it differs
//    that is shown in `differs` and changes nothing. A price is never made sure by the shop or the internet: stock is
//    kept by title and printed price, and a new printing has a new price.
export function settle(read, { texts = [], barcode = '', mx = null, by = '', web = null } = {}) {
  const out = { ...read }, unsure = new Set(read.unsure), differs = {}, backed = new Set(), waiting = new Set();
  const lines = new Set(texts.flatMap(rows).map(plain)), inBook = (v) => v != null && lines.has(plain(v));
  const differ = (k, from, v) => { unsure.add(k); differs[k] = { read: out[k], ...differs[k], [from]: v }; };
  // Title and writer. Loose lines found on the cover, when they are just as many as are wanted, are the title and the
  // writer in that order; they are sure only if the title is where the page put it.
  const named = !(read.loose && unsure.has('author'));
  if (read.loose) {
    const found = read.loose.filter((l) => inBook(l) && plain(l) !== plain(out.publisher)), fits = found.length === (named ? 1 : 2);
    if (fits) { out.title = found[0]; if (!named) out.author = found[1]; }
    if (found[0] === read.loose[0]) { backed.add('title'); if (fits && !named) backed.add('author'); }
  } else if (inBook(out.title)) backed.add('title');
  for (const k of ['author', 'publisher']) if ((named || k === 'publisher') && inBook(out[k])) backed.add(k);
  // The ISBN: a barcode beginning 978 or 979 (its first thirteen digits; a price may follow) settles it.
  const code = barcode.replace(/\D/g, '').slice(0, 13), printed = [...new Set(texts.flatMap((t) => isbnsIn(t).found))], open = out.isbn == null || unsure.has('isbn');
  if (isbnOk(code)) { if (open) out.isbn = code; if (out.isbn === code) backed.add('isbn'); else differ('isbn', 'barcode', code); }
  else if (printed.includes(out.isbn)) backed.add('isbn');
  else if (printed.length) { if (!open) differ('isbn', 'book', printed[0]); else if (printed.length === 1) out.isbn = printed[0]; unsure.add('isbn'); }
  if (out.isbn) delete out.noIsbn;
  // A price elsewhere on the book counts only after a price label, a separator and a taka amount.
  for (const line of texts.flatMap(rows).flatMap(parts)) {
    const h = labelled(line), p = h && h[0] === 'price' && h[2] ? takaOf(h[1]) : null;
    if (!p || !p.marked || p.mended || p.amounts.length !== 1) continue;
    if (out.price == null) { out.price = p.amounts[0].price; unsure.delete('price'); } else if (out.price === p.amounts[0].price) backed.add('price'); else differ('price', 'book', p.amounts[0].price);
  }
  for (const k of backed) if (!differs[k]) unsure.delete(k);
  // The shop's record, detail by detail beside the book's.
  const lent = mx && out.price == null, taken = (mx && mx.web) || [], shop = mx ? { ...mx, price: mx.price ?? mx.printed_price } : {};
  if (mx) for (const k of FIELDS) {
    const m = taken.includes(k) || k === 'publisher' && typeof shop[k] !== 'string' ? null : shop[k] || null;
    // A record found by its name agrees with that name (and the writer the match leaned on) by the way it was found:
    // that confirms nothing.
    const leaned = by !== 'isbn' && (k === 'title' || k === 'author');
    if (out[k] != null && m != null) { if (!same(k, out[k], m)) differ(k, 'mx', m); else if (!differs[k] && !leaned) unsure.delete(k); }
    if (out[k] != null || m == null) continue;
    out[k] = k === 'isbn' ? isbn13(m) : m;
    if (k !== 'price' && (by === 'isbn' || (k === 'isbn' ? printed.includes(out[k]) : inBook(m)))) unsure.delete(k); else waiting.add(k);
  }
  for (const k of FIELDS) for (const w of [taken.includes(k) && mx[k], web && web[k]].filter(Boolean)) {
    if (out[k] == null) { out[k] = k === 'isbn' ? isbn13(w) : w; unsure.add(k); }
    else if (!same(k, out[k], w)) differs[k] = { read: out[k], ...differs[k], web: w };
    else if (!differs[k] && !(k === 'price' && lent)) { waiting.delete(k); unsure.delete(k); }
  }
  for (const k of waiting) unsure.add(k);
  if (out.isbn) delete out.noIsbn;
  return { ...out, ...(mx && by ? { mxBy: by } : {}), unsure: [...unsure], differs };
}
