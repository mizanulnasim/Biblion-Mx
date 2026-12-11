// node --test imprint.test.mjs : made-up details pages, as text recognition might give them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readImprint, settle, mxBook } from './imprint.mjs';
test('a Bangla details page reads whole, with nothing unsure', () => {
  const r = readImprint('গলির শেষের চায়ের দোকান\nতানভীর আশরাফ মৃধা\n\nপ্রথম প্রকাশ: ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬\nপ্রকাশক: কাকচক্ষু প্রকাশন, ঢাকা\nপ্রচ্ছদ: বিবলিওন নকশা দল\nমুদ্রণ: নমুনা প্রিন্টার্স, ঢাকা\nমূল্য: ৪২০ টাকা\nISBN 9789849001126');
  assert.deepEqual(r, { title: 'গলির শেষের চায়ের দোকান', author: 'তানভীর আশরাফ মৃধা', first: 'ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬', firstBn: 'ফাল্গুন ১৪৩২', publisher: 'কাকচক্ষু প্রকাশন, ঢাকা', cover: 'বিবলিওন নকশা দল', printer: 'নমুনা প্রিন্টার্স, ঢাকা', price: 420, isbn: '9789849001126', year: 2026, language: 'bn', unsure: [] });
});
test('an English page, other punctuation, a hyphenated ISBN', () => {
  const r = readImprint('The Lighthouse Keeper’s Almanac\nElin Marovar\nFirst published 2025\nPublished by - Ghuri Books, Dhaka\nPrice : Tk 1,250.00\nISBN-13: 978-984-9001-12-6');
  assert.equal(r.publisher, 'Ghuri Books, Dhaka'); assert.equal(r.price, 1250); assert.equal(r.year, 2025); assert.equal(r.isbn, '9789849001126'); assert.deepEqual(r.unsure, []);
});
test('a letter O read for a zero in the ISBN is put right by the check digit', () => {
  const r = readImprint('ক\nখ\nপ্রকাশকঃ গ\nমূল্য ১০০\nISBN 97898490O1126'); assert.equal(r.isbn, '9789849001126'); assert.deepEqual(r.unsure, []);
});
test('a misread ISBN digit is kept but marked unsure', () => {
  const r = readImprint('ক\nখ\nপ্রকাশক: গ\nমূল্য: ১০০ টাকা\nISBN 9789849001127'); assert.deepEqual(r.unsure, ['isbn']);
});
test('what is missing is listed, so the page can be read a second way', () => {
  const r = readImprint('একটি বই\nপ্রথম প্রকাশ: ২০২৪'); assert.deepEqual(r.unsure, ['author', 'publisher', 'price']);
});
test('extra unlabelled lines make the title and author unsure', () => {
  const r = readImprint('উৎসর্গ: মাকে\nএকটি বই\nএকজন লেখক\nসর্বস্বত্ব সংরক্ষিত\nপ্রকাশক: গ\nমূল্য: ৫০'); assert.ok(r.unsure.includes('title') && r.unsure.includes('author')); assert.equal(r.price, 50);
});
test('a label word that only begins a title is not taken for a label', () => {
  const r = readImprint('প্রচ্ছদের গল্প\nএকজন লেখক\nপ্রকাশক: গ\nমূল্য: ৫০'); assert.equal(r.title, 'প্রচ্ছদের গল্প'); assert.equal(r.cover, undefined);
});
test('translator, editor, pictures, a later printing, pages, and a label alone on its line', () => {
  const r = readImprint('দূরের নদী\nমূল: ইলিন মারোভার\nঅনুবাদ: সাবিহা নূর\nসম্পাদনা: রাফি কবির\nঅলংকরণ: তিথি দাশ\nপ্রথম প্রকাশ: একুশে বইমেলা ২০২৩\nদ্বিতীয় মুদ্রণ: মার্চ ২০২৫\nপ্রকাশক\nঘুড়ি বুকস\n৩৮ নমুনা সড়ক, ঢাকা\nপৃষ্ঠা: ১৭৬\nমূল্য: ৩৫০ টাকা (US $ 12)');
  assert.equal(r.translator, 'সাবিহা নূর'); assert.equal(r.editor, 'রাফি কবির'); assert.equal(r.illustrator, 'তিথি দাশ'); assert.equal(r.latest, 'দ্বিতীয় মুদ্রণ: মার্চ ২০২৫');
  assert.equal(r.publisher, 'ঘুড়ি বুকস'); assert.equal(r.pages, 176); assert.equal(r.price, 350); assert.equal(r.year, 2023);
});
test('the taka price is taken, not the foreign one before it', () => {
  assert.equal(readImprint('ক\nখ\nপ্রকাশক: গ\nPrice: US$ 15, Tk. 480.00 only').price, 480);
});
test('only a Bangla calendar year: turned into the common year and marked unsure', () => {
  const r = readImprint('ক\nখ\nপ্রকাশক: গ\nমূল্য: ৮০\nপ্রথম প্রকাশ: বৈশাখ ১৪৩১'); assert.equal(r.year, 2024); assert.deepEqual(r.unsure, ['year']);
});
test('a writer named by a label is sure even with other loose lines', () => {
  const r = readImprint('একটি বই\nলেখক: একজন লেখক\nপ্রকাশক: গ\nমূল্য: ৫০'); assert.equal(r.author, 'একজন লেখক'); assert.deepEqual(r.unsure, []);
});
const loose = 'একটি বই\nএকজন লেখক\nসর্বস্বত্ব সংরক্ষিত\nপ্রকাশক: গ\nমূল্য: ৫০';
test('words printed elsewhere on the book settle an unsure title and writer; a dedication read as title stays unsure', () => {
  assert.deepEqual(settle(readImprint(loose), { texts: ['একটি  বই\nএকজন লেখক', 'গ'] }).unsure, []);
  assert.ok(settle(readImprint('উৎসর্গ: মাকে\n' + loose), { texts: ['একটি বই\nএকজন লেখক'] }).unsure.includes('title'));
});
test('the barcode gives or corrects the ISBN; a bad barcode is ignored', () => {
  const r = readImprint('ক\nখ\nপ্রকাশক: গ\nমূল্য: ১০০ টাকা\nISBN 9789849001127');
  const ok = settle(r, { barcode: '9789849001126' }); assert.equal(ok.isbn, '9789849001126'); assert.deepEqual(ok.unsure, []);
  assert.deepEqual(settle(r, { barcode: '9789849001125' }).unsure, ['isbn']);
});
test('a price printed only on a flap is found; one that differs from the page is shown for the person', () => {
  const none = settle(readImprint('ক\nখ\nপ্রকাশক: গ'), { texts: ['লেখক পরিচিতি\nমূল্য: ২৫০ টাকা'] }); assert.equal(none.price, 250); assert.deepEqual(none.unsure, []);
  const two = settle(readImprint('ক\nখ\nপ্রকাশক: গ\nমূল্য: ১০০'), { texts: ['মূল্য: ১২০ টাকা'] }); assert.deepEqual(two.unsure, ['price']); assert.deepEqual(two.differs, { price: { read: 100, book: 120 } });
});
test('the shop record settles what agrees, fills what is missing, and shows what differs', () => {
  const books = [{ title: 'অন্য বই', isbn: '9789849001126' }, { title: 'Ekti Boi', aliases: 'একটি বই', author: 'একজন লেখক', publisher: 'গ', price: 60 }];
  const r = readImprint(loose), { book: mx, by } = mxBook(r, books); assert.equal(mx.title, 'Ekti Boi'); assert.equal(by, 'name');
  const s = settle(r, { mx: { author: mx.author, publisher: mx.publisher, price: mx.price }, by });
  assert.deepEqual(s.unsure.sort(), ['author', 'price', 'title']); assert.deepEqual(s.differs, { price: { read: 50, mx: 60 } });
  assert.equal(settle(readImprint('ক\nখ\nমূল্য: ৫০'), { mx: { publisher: 'গ' } }).publisher, 'গ');
});
test('the internet can agree or fill, never overrule', () => {
  const r = readImprint(loose);
  assert.deepEqual(settle(r, { web: { title: 'একটি বই', author: 'একজন লেখক' } }).unsure, []);
  const off = settle(r, { web: { title: 'আরেকটি বই', isbn: '9789849001126' } }); assert.equal(off.title, 'একটি বই'); assert.deepEqual(off.differs, { title: { read: 'একটি বই', web: 'আরেকটি বই' } }); assert.ok(off.unsure.includes('isbn') && off.unsure.includes('title'));
});
// Made-up ISBNs whose check digits are right: A and B are two books, TEN is A in its older ten-digit form.
const A = '9789849000013', B = '9789849000020', TEN = '9849000015';
const page = (rest) => readImprint('মাটির গান\nরহিম করিম\nপ্রকাশক: আলো প্রকাশ\n' + rest);
test('names are compared with their vowel signs, in one letter form, and with either kind of digit', () => {
  assert.equal(mxBook({ title: 'নদী' }, [{ title: 'নাদ' }]), null);
  assert.equal(mxBook({ title: 'পাহাড়' }, [{ title: 'পাহাড়' }]).by, 'name');
  assert.equal(mxBook({ title: 'খণ্ড ২' }, [{ title: 'খণ্ড 2' }]).by, 'name');
  assert.deepEqual(settle({ title: 'মাটি', unsure: [] }, { mx: { title: 'মোটা' } }).differs, { title: { read: 'মাটি', mx: 'মোটা' } });
  assert.deepEqual(settle({ title: 'হৃদয়', unsure: [] }, { mx: { title: 'হৃদয়' } }).unsure, []);
});
test('a title must be the same title, not part of one; a person or house may carry extra whole words', () => {
  assert.deepEqual(settle({ title: 'গল্পসমগ্র', unsure: [] }, { mx: { title: 'গল্পসমগ্র ২' } }).unsure, ['title']);
  assert.deepEqual(settle({ title: 'রচনাবলি ১', unsure: [] }, { mx: { title: 'রচনাবলি ১০' } }).unsure, ['title']);
  assert.deepEqual(settle({ author: 'রহিম করিম', unsure: [] }, { mx: { author: 'ড. রহিম করিম' } }).unsure, []);
  assert.deepEqual(settle({ author: 'করিম', unsure: [] }, { mx: { author: 'আব্দুল করিম চৌধুরী' } }).unsure, ['author']);
  assert.deepEqual(settle({ publisher: 'আলো প্রকাশ, ঢাকা', unsure: [] }, { mx: { publisher: 'আলো প্রকাশ' } }).unsure, []);
});
test('the shop record is found by ISBN in either form, else by name and writer, and says which', () => {
  assert.deepEqual(mxBook({ title: 'ক', isbn: A, unsure: [] }, [{ title: 'খ', isbn: TEN }]), { book: { title: 'খ', isbn: TEN }, by: 'isbn' });
  assert.equal(mxBook({ title: 'ক', isbn: '9789849000010', unsure: ['isbn'] }, [{ title: 'খ', isbn: '9789849000010' }]), null);
  assert.equal(mxBook({ title: 'শ্রেষ্ঠ গল্প', author: 'রহিম করিম' }, [{ title: 'শ্রেষ্ঠ গল্প', author: 'সাবিহা নূর' }]), null);
  assert.equal(mxBook({ title: 'শ্রেষ্ঠ গল্প', author: 'রহিম করিম' }, [{ title: 'শ্রেষ্ঠ গল্প', author: 'সাবিহা নূর' }, { title: 'শ্রেষ্ঠ গল্প', author: 'রহিম করিম' }]).book.author, 'রহিম করিম');
  assert.equal(mxBook({ title: 'ক' }, [{ title: null, aliases: null, isbn: null }, { title: 'খ' }]), null);
  for (const aliases of ['Neel Pahar; Nil Pahar', 'Neel Pahar، Nil Pahar', 'Neel Pahar\nNil Pahar']) assert.equal(mxBook({ title: 'Nil Pahar' }, [{ title: 'নীল', aliases }]).by, 'name');
});
test('words elsewhere on the book confirm only as a whole line; a genre word is not the writer', () => {
  assert.deepEqual(settle({ title: 'মা', author: 'ক', unsure: ['title', 'author'] }, { texts: ['আমার কথা মানুষের জন্য'] }).unsure, ['title', 'author']);
  const r = readImprint('মাটির গান\nউপন্যাস\nরহিম করিম\nপ্রকাশক: আলো\nমূল্য: ২০০'); assert.equal(r.author, 'রহিম করিম'); assert.deepEqual(r.unsure, []);
});
test('where the loose lines are too many, the cover says which are the title and the writer', () => {
  const s = settle(readImprint('ধারাবাহিক নাম\nআসল বই\nএকজন লেখক\nপ্রকাশক: গ\nমূল্য: ৫০'), { texts: ['একজন লেখক\nআসল বই'] });
  assert.equal(s.title, 'আসল বই'); assert.equal(s.author, 'একজন লেখক'); assert.deepEqual(s.unsure, ['title', 'author']);
  const odd = settle(readImprint('আসল বই\nরহস্য কাহিনি\nএকজন লেখক\nপ্রকাশক: গ\nমূল্য: ৫০'), { texts: ['আসল বই\nরহস্য কাহিনি\nএকজন লেখক'] });
  assert.deepEqual(odd.unsure, ['author']);
});
test('two labels on one line, labels in other forms, other separators, hidden characters', () => {
  const two = page('প্রচ্ছদ: তিথি দাশ মূল্য: ২৫০ টাকা'); assert.equal(two.cover, 'তিথি দাশ'); assert.equal(two.price, 250); assert.deepEqual(two.unsure, []);
  const r = readImprint('﻿মাটির গান\r\nরহিম করিম\r\nপ্রকাশনায়: আলো প্রকাশ\r\nপ্রচ্ছদ ও অলংকরণ: তিথি দাশ\r\nমুদ্রণে: নমুনা প্রিন্টার্স\r\nপ্রকাশ: ফেব্রুয়ারি ২০২৪\r\nপ্র‌কাশক ः আলো\r\nমূ‍ল্য । ২০০ টাকা\r\n');
  assert.equal(r.title, 'মাটির গান'); assert.equal(r.publisher, 'আলো প্রকাশ'); assert.equal(r.cover, 'তিথি দাশ'); assert.equal(r.illustrator, 'তিথি দাশ'); assert.equal(r.printer, 'নমুনা প্রিন্টার্স');
  assert.equal(r.year, 2024); assert.equal(r.price, 200); assert.deepEqual(r.unsure, []);
  assert.equal(readImprint('ক\nখ\nপ্রকাশক ः আলো').publisher, 'আলো'); assert.equal(readImprint('ক\nখ\nপ্রকাশক । আলো').publisher, 'আলো');
});
test('a title that begins with a label word stays the title', () => {
  const r = readImprint('লেখক ও তার সময়\nরহিম করিম\nমূল্য: ২০০'); assert.equal(r.title, 'লেখক ও তার সময়'); assert.equal(r.author, 'রহিম করিম');
  const e = readImprint('Cover Stories\nA B Writer\nPublished by Lamp Press\nPrice: 200'); assert.equal(e.title, 'Cover Stories'); assert.equal(e.cover, undefined); assert.equal(e.publisher, 'Lamp Press');
  assert.equal(readImprint('লেখক-পরিচিতি\nক\nমূল্য: ২০০').author, 'ক');
});
const base = { title: 'মাটির গান', author: 'রহিম করিম', publisher: 'আলো প্রকাশ', price: 250, isbn: A, unsure: [] };
const shop = { title: 'মাটির গান', author: 'রহিম করিম', publisher: 'আলো প্রকাশ', printed_price: 250, publisher_id: 'p7', isbn: TEN };
test('the book and the shop record weigh the same: agreeing is sure, differing keeps both for the person', () => {
  const s = settle({ ...base, unsure: ['title', 'author'] }, { mx: shop, by: 'isbn' }); assert.deepEqual(s.unsure, []); assert.deepEqual(s.differs, {}); assert.equal(s.mxBy, 'isbn');
  const d = settle(base, { mx: { ...shop, title: 'মোটা গান', printed_price: 200 } });
  assert.equal(d.title, 'মাটির গান'); assert.equal(d.price, 250); assert.deepEqual(d.unsure, ['title', 'price']); assert.deepEqual(d.differs, { title: { read: 'মাটির গান', mx: 'মোটা গান' }, price: { read: 250, mx: 200 } });
});
test('a detail only one of the two has is sure only when something further confirms it', () => {
  const noIsbn = { ...shop, isbn: '' };
  assert.deepEqual(settle(base, { mx: noIsbn }).unsure, []);
  assert.deepEqual(settle({ ...base, unsure: ['publisher'] }, { mx: { ...shop, publisher: '' }, by: 'isbn' }).unsure, ['publisher']);
  const read = { ...base, author: undefined, unsure: ['author'] };
  const lone = settle(read, { mx: shop }); assert.equal(lone.author, 'রহিম করিম'); assert.deepEqual(lone.unsure, ['author']);
  assert.deepEqual(settle(read, { mx: shop, web: { author: 'রহিম করিম' } }).unsure, []);
  assert.deepEqual(settle(read, { mx: shop, texts: ['মাটির গান\nরহিম করিম'] }).unsure, []);
  assert.deepEqual(settle(read, { mx: shop, by: 'isbn' }).unsure, []);
  assert.deepEqual(settle(read, { mx: { ...shop, web: ['author'] }, by: 'isbn' }).unsure, ['author']);
  const bare = { ...base, isbn: null, unsure: [] };
  assert.deepEqual(settle(bare, { mx: shop, by: 'name' }).unsure, ['isbn']);
  assert.deepEqual(settle(bare, { mx: shop, by: 'name', barcode: A + '00250' }).unsure, []);
  assert.deepEqual(settle(bare, { mx: shop, by: 'name', web: { isbn: A } }).unsure, []);
  assert.deepEqual(settle(bare, { mx: shop, by: 'name', texts: ['ISBN 978-984-90000-1-3'] }).unsure, []);
});
test('a record found by its name does not confirm that name, nor the writer the match leaned on', () => {
  const guessed = { ...base, unsure: ['title', 'author', 'publisher'] };
  assert.deepEqual(settle(guessed, { mx: shop, by: 'name' }).unsure, ['title', 'author']);
  assert.deepEqual(settle(guessed, { mx: shop, by: 'isbn' }).unsure, []);
  assert.deepEqual(settle(guessed, { mx: shop, by: 'name', web: { title: 'মাটির গান' }, texts: ['রহিম করিম'] }).unsure, []);
  assert.deepEqual(settle(base, { mx: { ...shop, author: 'সাবিহা নূর' }, by: 'name' }).differs, { author: { read: 'রহিম করিম', mx: 'সাবিহা নূর' } });
});
test('a price is never made sure from the shop or the internet; the internet cannot outvote either', () => {
  const s = settle({ ...base, price: undefined, unsure: ['price'] }, { mx: { ...shop, printed_price: 200 }, web: { price: 200 } }); assert.equal(s.price, 200); assert.deepEqual(s.unsure, ['price']);
  const w = settle(base, { mx: { ...shop, title: 'মোটা গান' }, web: { title: 'মোটা গান' } });
  assert.equal(w.title, 'মাটির গান'); assert.deepEqual(w.unsure, ['title']); assert.deepEqual(w.differs, { title: { read: 'মাটির গান', mx: 'মোটা গান', web: 'মোটা গান' } });
  assert.deepEqual(settle({ unsure: ['title'] }, { web: { title: 'জালের নাম' } }).unsure, ['title']);
});
test('what the shop itself took from the internet counts as the internet', () => {
  const s = settle(base, { mx: { ...shop, author: 'অন্য নাম', web: ['author'] } });
  assert.deepEqual(s.differs, { author: { read: 'রহিম করিম', web: 'অন্য নাম' } }); assert.deepEqual(s.unsure, []);
  assert.deepEqual(settle(base, { mx: { ...shop, web: ['author'] }, texts: ['রহিম করিম'] }).unsure, []);
});
test('only taka is the price: a foreign price, a price in words, two prices, a letter O', () => {
  const usd = page('Price: $10.00'); assert.equal(usd.price, undefined); assert.equal(usd.priceOther, '$10.00'); assert.deepEqual(usd.unsure, ['price']);
  const words = page('মূল্য : দুইশত টাকা'); assert.equal(words.price, undefined); assert.equal(words.priceText, 'দুইশত টাকা'); assert.deepEqual(words.unsure, ['price']);
  const two = page('মূল্য: ২৫০ টাকা (পেপারব্যাক), ৪০০ টাকা (হার্ডকভার)'); assert.equal(two.price, undefined); assert.deepEqual(two.unsure, ['price']);
  assert.deepEqual(two.prices, [{ price: 250, text: '২৫০ টাকা (পেপারব্যাক)', binding: 'পেপারব্যাক' }, { price: 400, text: '৪০০ টাকা (হার্ডকভার)', binding: 'হার্ডকভার' }]);
  const oh = page('Price: Tk 25O'); assert.equal(oh.price, 250); assert.deepEqual(oh.unsure, ['price']);
  for (const [text, n] of [['মূল্য: ২৫০.০০ টাকা', 250], ['মূল্য: ৳ ২৫০/-', 250], ['Price: Tk. 250 only', 250], ['মূল্য: ১,২০০ টাকা', 1200], ['মূল্য\n২৫০ টাকা', 250], ['মূল্য— ২০০ টাকা', 200]]) assert.equal(page(text).price, n, text);
  const hard = page('মূল্য: ৪০০ টাকা (হার্ডকভার)'); assert.equal(hard.price, 400); assert.equal(hard.binding, 'হার্ডকভার');
});
test('a price elsewhere on the book counts only after a price label, a separator and a taka amount', () => {
  const s = settle(base, { texts: ['Price of freedom 1971\nমূল্য বোধের ৩ অধ্যায়\nPrice: US$ 12'] }); assert.deepEqual(s.unsure, []); assert.deepEqual(s.differs, {});
});
test('ISBNs: split over lines, long or spaced dashes, a year after it, other labels, the rest of the line', () => {
  for (const text of ['ISBN 978-984-\n90000-1-3', 'ISBN : 978 - 984 - 90000 - 1 - 3', 'ISBN 978—984—90000—1—3', 'ISBN 978-984-90000-1-3 2024', 'আইএসবিএন: ৯৭৮-৯৮৪-৯০০০০-১-৩', 'I.S.B.N. 978.984.90000.1.3', 'ISBN\n978-984-90000-1-3', 'ISBN-10: 984-90000-1-5\nISBN-13: 978-984-90000-1-3', 'ISBN 984-90000-1-5']) {
    const r = page('মূল্য: ২০০\n' + text); assert.equal(r.isbn, A, text); assert.deepEqual(r.unsure, [], text); assert.equal(r.title, 'মাটির গান', text);
  }
  const rest = page('ISBN 978-984-90000-1-3 Price: Tk 300'); assert.equal(rest.isbn, A); assert.equal(rest.price, 300);
  assert.equal(page('মূল্য: ২০০\nISBN 1234567890128').unsure.includes('isbn'), true);
});
test('no ISBN at all is said plainly; two different ISBNs are left for the person', () => {
  const none = page('মূল্য: ২০০'); assert.equal(none.isbn, null); assert.equal(none.noIsbn, true); assert.deepEqual(none.unsure, []);
  const two = page(`মূল্য: ২০০\nISBN ${A} (hb)\nISBN ${B} (pb)`); assert.equal(two.isbn, null); assert.equal(two.noIsbn, undefined); assert.deepEqual(two.isbns, [A, B]); assert.deepEqual(two.unsure, ['isbn']);
  const s = settle(two, { barcode: B }); assert.equal(s.isbn, B); assert.deepEqual(s.unsure, []);
});
test('a barcode is an ISBN only when it begins 978 or 979; an ISBN from another page is never sure by itself', () => {
  const r = page('মূল্য: ২০০'); assert.equal(settle(r, { barcode: '8901234567894' }).isbn, null);
  const filled = settle(r, { barcode: A + ' 00250' }); assert.equal(filled.isbn, A); assert.equal(filled.noIsbn, undefined); assert.deepEqual(filled.unsure, []);
  const bad = page('মূল্য: ২০০\nISBN 9789849000010'), ad = settle(bad, { texts: [`একই লেখকের অন্য বই\nISBN ${B}`] }); assert.equal(ad.isbn, B); assert.deepEqual(ad.unsure, ['isbn']);
  assert.deepEqual(settle(bad, { texts: [`ISBN ${B}`], barcode: A }).unsure, []);
  assert.deepEqual(settle(base, { texts: [`ISBN ${B} (set)\nISBN ${A}`] }).unsure, []);
});
test('later printings are all kept, in order, in either form of the letter য়', () => {
  const r = page('মূল্য: ২০০\nপ্রথম প্রকাশ: ২০২০\nদ্বিতীয় মুদ্রণ: ২০২২\nতৃতীয় মুদ্রণ: মার্চ ২০২৩');
  assert.deepEqual(r.printings.map((p) => p.year), [2022, 2023]); assert.equal(r.latest, r.printings[1].text); assert.equal(r.year, 2020); assert.deepEqual(r.unsure, []);
});
test('pages given as a sum, a year known only from the rights line, a two-figure year', () => {
  const p = page('মূল্য: ২০০\nপৃষ্ঠা: ১৬+২৪০'); assert.equal(p.pages, 256); assert.deepEqual(p.pagesParts, [16, 240]);
  const c = page('মূল্য: ২০০\n© 2021 আলো'); assert.equal(c.year, 2021); assert.deepEqual(c.unsure, ['year']);
  const f = page('মূল্য: ২০০\nপ্রথম প্রকাশ: বইমেলা ২৪'); assert.equal(f.year, 2024); assert.deepEqual(f.unsure, ['year']);
});
test('volume, distributor, compiler, joint writers and the Bangla date, where the page names them', () => {
  const r = readImprint('মাটির গান\nদ্বিতীয় খণ্ড\nলেখক: রহিম করিম ও সাবিহা নূর\nসংকলন: রাফি কবির\nপরিবেশক: ঘুড়ি বুকস\nপ্রকাশক: আলো প্রকাশ\nপ্রথম প্রকাশ: ১লা বৈশাখ ১৪৩১\nমূল্য: ২০০ টাকা');
  assert.equal(r.title, 'মাটির গান'); assert.equal(r.volume, 'দ্বিতীয় খণ্ড'); assert.equal(r.author, 'রহিম করিম ও সাবিহা নূর'); assert.deepEqual(r.authors, ['রহিম করিম', 'সাবিহা নূর']);
  assert.equal(r.compiler, 'রাফি কবির'); assert.equal(r.distributor, 'ঘুড়ি বুকস'); assert.equal(r.firstBn, '১লা বৈশাখ ১৪৩১'); assert.deepEqual(r.unsure, ['year']);
  assert.equal(readImprint('The Blue Hill\nVolume 2\nA. B. Writer\nPrice: Tk 200').volume, 'Volume 2');
});
