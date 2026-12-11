// node --test imprint.test.mjs : made-up details pages, as text recognition might give them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readImprint } from './imprint.mjs';
test('a Bangla details page reads whole, with nothing unsure', () => {
  const r = readImprint('গলির শেষের চায়ের দোকান\nতানভীর আশরাফ মৃধা\n\nপ্রথম প্রকাশ: ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬\nপ্রকাশক: কাকচক্ষু প্রকাশন, ঢাকা\nপ্রচ্ছদ: বিবলিওন নকশা দল\nমুদ্রণ: নমুনা প্রিন্টার্স, ঢাকা\nমূল্য: ৪২০ টাকা\nISBN 9789849001126');
  assert.deepEqual(r, { title: 'গলির শেষের চায়ের দোকান', author: 'তানভীর আশরাফ মৃধা', first: 'ফাল্গুন ১৪৩২, ফেব্রুয়ারি ২০২৬', publisher: 'কাকচক্ষু প্রকাশন, ঢাকা', cover: 'বিবলিওন নকশা দল', printer: 'নমুনা প্রিন্টার্স, ঢাকা', price: 420, isbn: '9789849001126', year: 2026, unsure: [] });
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
