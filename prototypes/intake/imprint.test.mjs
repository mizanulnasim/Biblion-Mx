// node --test imprint.test.mjs : made-up details pages, as text recognition might give them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readImprint, settle } from './imprint.mjs';
test('a Bangla details page reads whole, with nothing unsure', () => {
  const r = readImprint('গলির শেষের চায়ের দোকান\nতানভীর আশরাফ মৃধা\n\nপ্রথম প্রকাশ: ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬\nপ্রকাশক: কাকচক্ষু প্রকাশন, ঢাকা\nপ্রচ্ছদ: বিবলিওন নকশা দল\nমুদ্রণ: নমুনা প্রিন্টার্স, ঢাকা\nমূল্য: ৪২০ টাকা\nISBN 9789849001126');
  assert.deepEqual(r, { title: 'গলির শেষের চায়ের দোকান', author: 'তানভীর আশরাফ মৃধা', first: 'ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬', publisher: 'কাকচক্ষু প্রকাশন, ঢাকা', cover: 'বিবলিওন নকশা দল', printer: 'নমুনা প্রিন্টার্স, ঢাকা', price: 420, isbn: '9789849001126', year: 2026, language: 'bn', unsure: [] });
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
test('the front cover settles an unsure title and writer; a different one unsettles it', () => {
  const r = readImprint('উৎসর্গ: মাকে\nএকটি বই\nএকজন লেখক\nপ্রকাশক: গ\nমূল্য: ৫০');
  assert.ok(r.unsure.includes('title'));
  const wrong = settle(r, { coverText: 'একটি বই\nএকজন লেখক' }); assert.ok(wrong.unsure.includes('title'));
  const ok = settle(readImprint('একটি বই\nএকজন লেখক\nসর্বস্বত্ব সংরক্ষিত\nপ্রকাশক: গ\nমূল্য: ৫০'), { coverText: 'একটি  বই\nএকজন লেখক\nগ' }); assert.deepEqual(ok.unsure, []);
});
test('the barcode gives or corrects the ISBN; a bad barcode is ignored; prices that differ are flagged', () => {
  const r = readImprint('ক\nখ\nপ্রকাশক: গ\nমূল্য: ১০০ টাকা\nISBN 9789849001127');
  assert.deepEqual(settle(r, { barcode: '9789849001126' }), { ...r, isbn: '9789849001126', unsure: [] });
  assert.deepEqual(settle(r, { barcode: '9789849001125' }).unsure, ['isbn']);
  assert.deepEqual(settle(r, { barcode: '9789849001126', backText: 'মূল্য: ১২০ টাকা' }).unsure, ['price']);
});
