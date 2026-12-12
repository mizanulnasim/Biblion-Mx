// node --test tags.test.mjs : search by need over saved tags. Every book, writer and title here is made up.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ADULT, LISTS, AGES, SCHEME, lengthOf, checkTags, checkFilters, plain, vocabularyOf, understand, search, shelves } from './tags.js';

const tag = (ageFrom, ageTo, level, subjects, form, language, length, mood) => ({ ageFrom, ageTo, level, subjects, form, language, length, mood });
const book = (id, title, writer, price, pages, tags) => ({ id, title, writer, price, pages, tags });
const BOOKS = [
  book('b01', 'The Moon Who Lost Her Hat', 'Tara Vellin', 180, 24, tag(3, 6, 'beginner', ['picture-book'], 'pictures', 'en', 'short', ['funny', 'calm'])),
  book('b02', 'চাঁদের টুপি', 'নীরা সোমলতা', 150, 20, tag(2, 5, 'beginner', ['picture-book'], 'pictures', 'bn', 'short', ['calm'])),
  book('b03', 'Pip and the Paper Boat', 'Oren Halvik', 220, 64, tag(6, 9, 'beginner', ['children-fiction'], 'prose', 'en', 'short', ['funny'])),
  book('b04', 'টুনির প্রথম অভিযান', 'রঞ্জু মেঘলা', 200, 72, tag(6, 9, 'beginner', ['children-fiction'], 'prose', 'bn', 'short', ['thrilling'])),
  book('b05', 'Thinking Out Loud: A First Book of Philosophy', 'Mira Dunlow', 450, 180, tag(15, 'adult', 'beginner', ['philosophy'], 'prose', 'en', 'medium', ['calm'])),
  book('b06', 'দর্শনের হাতেখড়ি', 'অনির্বাণ কুসুমপুর', 280, 140, tag(15, 'adult', 'beginner', ['philosophy'], 'prose', 'bn', 'medium', ['serious'])),
  book('b07', 'Being and Its Shadows', 'Calder Voss', 900, 520, tag(18, 'adult', 'advanced', ['philosophy'], 'prose', 'en', 'long', ['serious'])),
  book('b08', 'A Short History of Tides', 'Ines Marrow', 650, 410, tag(16, 'adult', 'general', ['history', 'science'], 'prose', 'en', 'long', ['serious'])),
  book('b09', 'নদীর ইতিহাস', 'শফিক আলপনা', 320, 260, tag(16, 'adult', 'general', ['history'], 'prose', 'bn', 'medium', ['serious'])),
  book('b10', 'Small Hours', 'Jonah Pell', 290, 110, tag(16, 'adult', 'general', ['novel'], 'prose', 'en', 'short', ['moving'])),
  book('b11', 'ছায়ার শহর', 'তানিয়া রোদ্দুর', 250, 96, tag(16, 'adult', 'general', ['novel'], 'prose', 'bn', 'short', ['dark'])),
  book('b12', 'The Long Road to Saltmere', 'Jonah Pell', 780, 640, tag(16, 'adult', 'general', ['novel'], 'prose', 'en', 'long', ['thrilling'])),
  book('b13', 'সাতটি বৃষ্টির গল্প', 'তানিয়া রোদ্দুর', 180, 120, tag(16, 'adult', 'general', ['short-stories'], 'prose', 'bn', 'short', ['moving'])),
  book('b14', 'Lanterns: Collected Poems', 'Asha Quill', 300, 88, tag(14, 'adult', 'general', ['poetry'], 'verse', 'en', 'short', ['calm'])),
  book('b15', 'মেঘের খাতা', 'নীরা সোমলতা', 160, 64, tag(14, 'adult', 'general', ['poetry'], 'verse', 'bn', 'short', ['moving'])),
  book('b16', 'Stars for Small Hands', 'Oren Halvik', 350, 96, tag(8, 12, 'beginner', ['science'], 'pictures', 'en', 'short', ['inspiring'])),
  book('b17', 'বিজ্ঞানের মজার খেলা', 'রঞ্জু মেঘলা', 240, 130, tag(9, 13, 'beginner', ['science'], 'prose', 'bn', 'medium', ['funny'])),
  book('b18', 'The Quiet Faiths', 'Ines Marrow', 500, 300, tag(16, 'adult', 'general', ['religion'], 'prose', 'en', 'medium', ['calm'])),
  book('b19', 'একজন মাঝির জীবন', 'শফিক আলপনা', 380, 340, tag(14, 'adult', 'general', ['biography'], 'prose', 'bn', 'medium', ['inspiring'])),
  book('b20', 'Rice, Fish and Fire', 'Tara Vellin', 720, 220, tag(14, 'adult', 'general', ['cooking'], 'reference', 'en', 'medium', ['light'])),
  book('b21', 'ঘরের রান্না ১০১', 'অনির্বাণ কুসুমপুর', 299, 150, tag(14, 'adult', 'beginner', ['cooking'], 'reference', 'bn', 'medium', [])),
  book('b22', 'English in 30 Days', 'Mira Dunlow', 260, 200, tag(12, 'adult', 'beginner', ['language-learning'], 'workbook', 'bilingual', 'medium', [])),
  book('b23', 'ভর্তি পরীক্ষার গণিত গাইড', 'শফিক আলপনা', 420, 480, tag(16, 'adult', 'general', ['exam-guide', 'mathematics'], 'workbook', 'bn', 'long', [])),
  book('b24', 'Captain Thimble and the Sky Pirates', 'Calder Voss', 330, 80, tag(9, 13, 'general', ['children-fiction'], 'comics', 'en', 'short', ['thrilling', 'funny'])),
  book('b25', 'The Harbour Murders', 'Asha Quill', 480, 330, tag(16, 'adult', 'general', ['novel', 'mystery'], 'prose', 'en', 'medium', ['dark', 'thrilling'])),
  { id: 'b26', title: 'A Ledger of Winds', writer: 'Jonah Pell', price: 210, pages: 150 },
];
const KNOWN = vocabularyOf(BOOKS);
const ids = (found) => found.map((r) => r.book.id);
const find = (q, opts = {}) => { const u = understand(q, KNOWN); return search(BOOKS, u.filters, { said: u.said, ...opts }); };

// ---- The scheme. ----
test('every controlled value has an English name, a Bangla name and words', () => {
  for (const [list, values] of Object.entries({ ...LISTS, ages: AGES })) for (const [id, v] of Object.entries(values)) {
    assert.ok(v.en && /[a-z]/i.test(v.en), `${list}.${id} en`);
    assert.ok(v.bn && /[ঀ-৿]/.test(v.bn), `${list}.${id} bn`);
    assert.ok(Array.isArray(v.words), `${list}.${id} words`);
  }
  for (const s of ['philosophy', 'history', 'science', 'poetry', 'novel', 'short-stories', 'picture-book', 'religion', 'biography', 'cooking', 'language-learning', 'exam-guide']) assert.ok(LISTS.subjects[s], s);
});

test('no word or name stands for two different things', () => {
  const seen = new Map();
  for (const [list, values] of Object.entries({ ...LISTS, ages: AGES })) for (const [id, v] of Object.entries(values)) {
    for (const w of new Set([v.en, v.bn, ...v.words].map(plain))) {
      assert.ok(!seen.has(w), `"${w}" is both ${seen.get(w)} and ${list}.${id}`);
      seen.set(w, `${list}.${id}`);
    }
  }
});

test('the scheme names every field of a book\'s tags and can be handed over as plain data', () => {
  assert.deepEqual(Object.keys(SCHEME), ['ageFrom', 'ageTo', 'level', 'subjects', 'form', 'language', 'length', 'mood']);
  assert.deepEqual(JSON.parse(JSON.stringify(SCHEME)), SCHEME);
  assert.deepEqual(Object.keys(LISTS.level), ['beginner', 'general', 'advanced']);
  assert.deepEqual(Object.keys(LISTS.length), ['short', 'medium', 'long']);
  assert.equal(ADULT, 18);
});

test('length comes from the pages', () => {
  assert.deepEqual([1, 120, 121, 350, 351, 900].map(lengthOf), ['short', 'short', 'medium', 'medium', 'long', 'long']);
  assert.equal(lengthOf(0), null); assert.equal(lengthOf(undefined), null);
});

// ---- Checking filled tags. ----
test('all the made-up books carry tags the scheme accepts', () => {
  for (const b of BOOKS) if (b.tags) assert.deepEqual(checkTags(b.tags, b.pages), { ok: true, reasons: [] }, b.id);
});

test('unknown values are refused, each with a reason', () => {
  const good = BOOKS[4].tags, bad = (change, pages) => checkTags({ ...good, ...change }, pages);
  const refused = (r, re) => { assert.equal(r.ok, false); assert.ok(r.reasons.some((x) => re.test(x)), JSON.stringify(r.reasons)); };
  refused(bad({ subjects: ['philosophy', 'astrology'] }), /subjects.*astrology/);
  refused(bad({ subjects: [] }), /subjects/);
  refused(bad({ subjects: 'philosophy' }), /subjects/);
  refused(bad({ subjects: ['history', 'science', 'novel', 'poetry'] }), /subjects/);
  refused(bad({ subjects: ['history', 'history'] }), /subjects.*twice/);
  refused(bad({ level: 'easy' }), /level.*easy/);
  refused(bad({ mood: ['calm', 'sleepy'] }), /mood.*sleepy/);
  refused(bad({ mood: ['calm', 'funny', 'dark'] }), /mood/);
  refused(bad({ form: 'scroll' }), /form.*scroll/);
  refused(bad({ language: 'bangla' }), /language.*bangla/);
  refused(bad({ length: 'huge' }), /length.*huge/);
  refused(bad({ ageFrom: 'adult' }), /ageFrom/);
  refused(bad({ ageFrom: 5.5 }), /ageFrom/);
  refused(bad({ ageFrom: -1 }), /ageFrom/);
  refused(bad({ ageTo: 40 }), /ageTo/);
  refused(bad({ ageFrom: 9, ageTo: 6 }), /ageTo.*ageFrom/);
  refused(bad({ colour: 'red' }), /colour/);
  refused(bad({ length: 'short' }, 180), /length.*180 pages.*medium/);
  const { mood, ...partial } = good;
  refused(checkTags(partial), /mood.*missing/);
  refused(checkTags(null), /tags/);
  assert.equal(bad({ subjects: ['astrology'], level: 'easy' }).reasons.length, 2);
  assert.equal(bad({ ageFrom: 0, ageTo: 'adult' }).ok, true);
});

test('filters are checked the same way, so a model\'s filters can be trusted no further than the rules', () => {
  assert.deepEqual(checkFilters({ age: { from: 5, to: 5 }, level: 'beginner', subjects: ['philosophy'], mood: ['calm'], maxPrice: 300, text: ['pell'] }), { ok: true, reasons: [] });
  assert.equal(checkFilters({ age: { from: 18, to: 'adult' } }).ok, true);
  assert.equal(checkFilters({}).ok, true);
  for (const f of [{ subjects: ['wizardry'] }, { age: 5 }, { age: { from: 9, to: 6 } }, { maxPrice: -1 }, { maxPrice: '300' }, { text: 'pell' }, { text: [''] }, { topic: 'x' }, { level: ['beginner'] }, null]) {
    const r = checkFilters(f); assert.equal(r.ok, false, JSON.stringify(f)); assert.ok(r.reasons.length > 0);
  }
});

// ---- Understanding a question by rules. ----
const placed = (q, filters, known) => { const u = understand(q, known); assert.deepEqual(u.filters, filters, q); assert.equal(u.unknown, false, q); assert.deepEqual(u.left, [], q); assert.equal(checkFilters(u.filters).ok, true, q); };

test('an age, in English and Bangla wording, digits and words', () => {
  for (const q of ['for 5 years old', 'a book for a 5 year old', '5-year-old', 'five year olds', 'age 5', 'for my 5yo', '৫ বছরের বাচ্চার জন্য', 'পাঁচ বছর বয়সী শিশুর বই', '৫ বছর', 'বয়স ৫']) placed(q, { age: { from: 5, to: 5 } });
  for (const q of ['ages 6-8', '6 to 8 years', 'six to eight year olds', 'between 6 and 8 years', '৬ থেকে ৮ বছর', '৬-৮ বছরের জন্য']) placed(q, { age: { from: 6, to: 8 } });
  placed('under 5 years', { age: { from: 0, to: 4 } });
  placed('for a 40 year old', { age: { from: 18, to: 'adult' } });
});

test('an age and upward has no upper end', () => {
  for (const q of ['ages 4+', '4+', 'age 4 and up', '4 and up', '4 years and up', 'for 4 year olds and above', '4 or older', '4+ years', '৪ বছর ও তার বেশি', '৪ বছর বা তার বেশি', '৪+ বছর', 'বয়স ৪+']) placed(q, { age: { from: 4, to: 'adult' } });
  placed('picture books 4+', { age: { from: 4, to: 'adult' }, subjects: ['picture-book'] });
  placed('নয় বছরের জন্য', { age: { from: 9, to: 9 } });
  assert.deepEqual(ids(find('ages 14+ poetry')), ['b14', 'b15']);
  const up = ids(find('4 and up'));
  assert.ok(up.includes('b01') && up.includes('b12'));
});

test('a group of readers stands for an age band', () => {
  for (const q of ['books for children', 'kids', "children's books", 'শিশুদের বই', 'ছোটদের জন্য', 'বাচ্চাদের বই']) placed(q, { age: { from: 0, to: 12 } });
  for (const q of ['teens', 'for teenagers', 'কিশোরদের জন্য']) placed(q, { age: { from: 13, to: 17 } });
  placed('toddler books', { age: { from: 1, to: 3 } });
  placed('বড়দের উপন্যাস', { age: { from: 18, to: 'adult' }, subjects: ['novel'] });
});

test('level and subject', () => {
  for (const q of ['beginner philosophy', "a beginner's book of philosophy", 'introduction to philosophy', 'easy philosophy books', 'দর্শনের সহজ বই', 'দর্শন শুরুর বই', 'সহজ দর্শন']) placed(q, { level: 'beginner', subjects: ['philosophy'] });
  placed('advanced mathematics', { level: 'advanced', subjects: ['mathematics'] });
  placed('history of science', { subjects: ['history', 'science'] });
  placed('science fiction', { subjects: ['science-fiction'] });
  placed('রান্নার বই', { subjects: ['cooking'] });
  placed('cookbooks', { subjects: ['cooking'] });
  placed('biographies', { subjects: ['biography'] });
  placed('ভর্তি পরীক্ষার গাইড', { subjects: ['exam-guide'] });
  placed('ধর্মীয় বই', { subjects: ['religion'] });
});

test('length, and the word "short" inside the name of a subject', () => {
  for (const q of ['short novels', 'a short novel', 'ছোট উপন্যাস']) placed(q, { length: 'short', subjects: ['novel'] });
  for (const q of ['short stories', 'short story books', 'ছোটগল্প', 'ছোট গল্পের বই']) placed(q, { subjects: ['short-stories'] });
  placed('short short stories', { length: 'short', subjects: ['short-stories'] });
  placed('long history books', { length: 'long', subjects: ['history'] });
  placed('মোটা উপন্যাস', { length: 'long', subjects: ['novel'] });
});

test('a price limit in taka', () => {
  for (const q of ['under 300 taka', 'below 300 tk', 'less than 300 Taka', 'up to 300 BDT', '300 taka or less', '৩০০ টাকার নিচে', '৩০০ টাকার মধ্যে', '৩০০ টাকার কম', '৳300', '৳ ৩০০', 'tk 300', '300tk']) placed(q, { maxPrice: 300 });
  for (const q of ['over 500 taka', 'more than 500 tk', '৫০০ টাকার বেশি']) placed(q, { minPrice: 500 });
  for (const q of ['200 to 400 taka', 'between 200 and 400 taka', '২০০ থেকে ৪০০ টাকা', '200-400 tk']) placed(q, { minPrice: 200, maxPrice: 400 });
  placed('under 1,200 taka', { maxPrice: 1200 });
  placed('৩০০ টাকার মধ্যে কবিতার বই', { maxPrice: 300, subjects: ['poetry'] });
  placed('সাত বছরের মেয়ের জন্য গল্পের বই ২০০ টাকার মধ্যে', { age: { from: 7, to: 7 }, maxPrice: 200, subjects: ['short-stories'] });
  placed('poetry for a 15 year old under 300 taka', { age: { from: 15, to: 15 }, maxPrice: 300, subjects: ['poetry'] });
});

test('"light" before a subject of study is the level, before stories the mood; where neither is clear it is unknown', () => {
  for (const q of ['light physics', 'হালকা পদার্থবিজ্ঞান']) placed(q, { level: 'beginner', subjects: ['science'] });
  placed('easy maths', { level: 'beginner', subjects: ['mathematics'] });
  placed('simple history', { level: 'beginner', subjects: ['history'] });
  placed('a light history of science', { level: 'beginner', subjects: ['history', 'science'] });
  for (const q of ['light novels', 'হালকা উপন্যাস']) placed(q, { mood: ['light'], subjects: ['novel'] });
  for (const q of ['light', 'light reading', 'something light to read', 'হালকা বই']) placed(q, { mood: ['light'] });
  placed('light funny short stories', { mood: ['light', 'funny'], subjects: ['short-stories'] });
  for (const known of [undefined, KNOWN, new Set(['light'])]) {
    assert.deepEqual(understand('light biography', known), { filters: { subjects: ['biography'] }, unknown: true, left: ['light'], said: ['light', 'biography'] });
  }
  const clash = understand('advanced light physics', KNOWN);
  assert.deepEqual([clash.filters, clash.unknown, clash.left], [{ level: 'advanced', subjects: ['science'] }, true, ['light']]);
});

test('"medium" beside a language or a school word is a school, not a length: unknown', () => {
  const school = (q, filters, left, known = KNOWN) => { const u = understand(q, known); assert.deepEqual([u.filters, u.unknown, u.left], [filters, true, left], q); };
  school('bangla medium', {}, ['bangla', 'medium']);
  school('English medium school', {}, ['english', 'medium', 'school']);
  school('bangla medium class 3', {}, ['bangla', 'medium', 'class', '3']);
  school('medium class 5 books', {}, ['medium', 'class', '5']);
  school('school medium bangla science', { subjects: ['science'] }, ['school', 'medium', 'bangla']);
  school('bangla medium', {}, ['bangla', 'medium'], new Set(['medium', 'bangla']));
  school('english medium novels', { subjects: ['novel'] }, ['english', 'medium']);
  placed('medium novels', { length: 'medium', subjects: ['novel'] });
  placed('মাঝারি উপন্যাস', { length: 'medium', subjects: ['novel'] });
  placed('medium length novels in Bangla', { length: 'medium', subjects: ['novel'], language: 'bn' });
});

test('what is asked not to be there is never in the filters', () => {
  const not = (q, filters, left) => { const u = understand(q, KNOWN); assert.deepEqual([u.filters, u.unknown], [filters, true], q); if (left) assert.deepEqual(u.left, left, q); };
  not('no poetry', {}, ['no', 'poetry']);
  not('not too sad novels', { subjects: ['novel'] }, ['not', 'too', 'sad']);
  not('novels that are not sad', { subjects: ['novel'] }, ['not', 'sad']);
  not('history but not politics', { subjects: ['history'] }, ['but', 'not', 'politics']);
  not('no poetry or novels', {}, ['no', 'poetry', 'novels']);
  not('novels without short stories', { subjects: ['novel'] }, ['without', 'short', 'stories']);
  not('not for kids', {}, ['not', 'kids']);
  not('funny books, not picture books, for a 6 year old', { mood: ['funny'], age: { from: 6, to: 6 } }, ['not', 'picture', 'books']);
  not('novels not for 5 year olds', { subjects: ['novel'] }, ['not', '5', 'year', 'olds']);
  not('poetry not under 300 taka', { subjects: ['poetry'] }, ['not', 'under', '300', 'taka']);
  not("don't want horror or poetry", {}, ['dont', 'horror', 'poetry']);
  not('nothing dark', {}, ['nothing', 'dark']);
  not('never advanced', {}, ['never', 'advanced']);
  not('not in English', {}, ['not', 'english']);
  not('কবিতা নয়', {}, ['কবিতা', 'নয়'].map(plain));
  not('কবিতার বই নয়', {}, ['কবিতার', 'নয়'].map(plain));
  not('কবিতা ছাড়া বাংলা বই', { language: 'bn' }, ['কবিতা', 'ছাড়া'].map(plain));
  not('দুঃখের গল্প না', {}, ['দুঃখের', 'গল্প', 'না']);
  not('উপন্যাস, তবে ৫ বছরের জন্য নয়', { subjects: ['novel'] });
  not('৩০০ টাকার বেশি নয়', {});
  const title = understand('no poetry', new Set(['no', 'poetry']));
  assert.deepEqual([title.filters, title.unknown, title.left], [{}, true, ['no', 'poetry']]);
  assert.deepEqual(search(BOOKS, understand('no poetry', KNOWN).filters), []);
});

test('mood, form and language', () => {
  placed('funny picture books in Bangla', { mood: ['funny'], subjects: ['picture-book'], language: 'bn' });
  placed('বাংলায় হাসির গল্প', { language: 'bn', mood: ['funny'], subjects: ['short-stories'] });
  placed('English novels', { language: 'en', subjects: ['novel'] });
  placed('ইংরেজি শেখার বই', { subjects: ['language-learning'] });
  placed('comics for kids', { form: 'comics', age: { from: 0, to: 12 } });
  placed('calm bedtime picture book', { mood: ['calm'], subjects: ['picture-book'] });
  placed('dark thrilling mystery', { mood: ['dark', 'thrilling'], subjects: ['mystery'] });
});

test('writer and title words are left as free text', () => {
  placed('Jonah Pell', { text: ['jonah', 'pell'] }, KNOWN);
  placed('novels by Jonah Pell', { subjects: ['novel'], text: ['jonah', 'pell'] }, KNOWN);
  placed('তানিয়া রোদ্দুরের উপন্যাস', { text: ['তানিয়া', 'রোদ্দুরের'], subjects: ['novel'] }, KNOWN);
  placed('saltmere', { text: ['saltmere'] }, KNOWN);
});

test('what the rules cannot place is handed back as unknown, with the words', () => {
  const a = understand('books about loneliness for teens', KNOWN);
  assert.deepEqual(a, { filters: { age: { from: 13, to: 17 } }, unknown: true, left: ['loneliness'], said: ['loneliness', 'teens'] });
  const b = understand('something like a warm blanket', KNOWN);
  assert.deepEqual([b.filters, b.unknown, b.left], [{}, true, ['like', 'warm', 'blanket']]);
  const c = understand('মন খারাপের দিনে পড়ার বই', KNOWN);
  assert.equal(c.unknown, true); assert.deepEqual(c.left, ['মন', 'খারাপের', 'দিনে']);
  for (const q of ['under 200 pages', 'cheap books', 'fiction', 'no poetry', 'not too sad novels', 'for class 5 students', '18 months old', 'পাঁচশো টাকার মধ্যে', 'under 5', 'English to Bangla dictionary']) assert.equal(understand(q, KNOWN).unknown, true, q);
});

test('without the catalogue\'s words the rules cannot tell a name from a meaning: both text and unknown', () => {
  assert.deepEqual(understand('Jonah Pell'), { filters: { text: ['jonah', 'pell'] }, unknown: true, left: ['jonah', 'pell'], said: ['jonah', 'pell'] });
});

test('nothing asked, nothing understood, nothing unknown', () => {
  for (const q of ['', '   ', null, undefined, '?!']) assert.deepEqual(understand(q, KNOWN), { filters: {}, unknown: false, left: [], said: [] });
});

// ---- Searching. ----
test('search by need finds the books and says why', () => {
  assert.deepEqual(ids(find('for 5 years old')), ['b01', 'b02']);
  assert.deepEqual(ids(find('৫ বছরের বাচ্চার জন্য')), ['b01', 'b02']);
  const phil = find('beginner philosophy');
  assert.deepEqual(ids(phil), ['b05', 'b06']);
  assert.deepEqual(phil[1].why, ['level:beginner', 'subjects:philosophy']);
  assert.deepEqual(phil[1].missed, []);
  assert.deepEqual(ids(find('দর্শনের সহজ বই')), ['b05', 'b06']);
  assert.deepEqual(ids(find('short novels')), ['b10', 'b11']);
  assert.deepEqual(ids(find('৩০০ টাকার মধ্যে কবিতার বই')), ['b14', 'b15']);
  assert.deepEqual(find('under 300 taka poetry')[0].why, ['maxPrice', 'subjects:poetry']);
  assert.deepEqual(ids(find('funny books for a 10 year old')), ['b24', 'b17']);
});

test('language: a book in two languages answers for either', () => {
  assert.deepEqual(ids(search(BOOKS, { subjects: ['language-learning'], language: 'bn' })), ['b22']);
  assert.deepEqual(ids(search(BOOKS, { subjects: ['language-learning'], language: 'en' })), ['b22']);
  assert.deepEqual(ids(search(BOOKS, { subjects: ['novel'], language: 'bn' })), ['b11']);
});

test('free text matches title and writer in both scripts, whatever the case, digits or composed form', () => {
  assert.deepEqual(ids(find('Jonah Pell')), ['b26', 'b10', 'b12']);
  assert.deepEqual(ids(search(BOOKS, { text: ['JONAH', 'pell'] })), ['b26', 'b10', 'b12']);
  assert.deepEqual(ids(find('তানিয়া রোদ্দুরের উপন্যাস')), ['b11']);
  assert.deepEqual(ids(search(BOOKS, { text: ['101'] })), ['b21']);
  assert.deepEqual(ids(search(BOOKS, { text: ['১০১'] })), ['b21']);
  assert.deepEqual(ids(search(BOOKS, { text: ['৩০'] })), ['b22']);
  assert.deepEqual(ids(search(BOOKS, { text: ['salt'] })), ['b12']);
  const ya = 'তানিয়া', yb = 'তানিয়া';
  assert.notEqual(ya, yb);
  assert.deepEqual(ids(search(BOOKS, { text: [ya] })), ids(search(BOOKS, { text: [yb] })));
  const cafe = [{ id: 1, title: 'Café Nights', writer: 'Lo Ren' }];
  assert.deepEqual(ids(search(cafe, { text: ['café'] })), [1]);
});

test('Bangla vowel signs are kept: a different sign is a different word', () => {
  const two = [{ id: 'k1', title: 'কলি', writer: 'ক' }, { id: 'k2', title: 'কালি', writer: 'খ' }];
  assert.deepEqual(ids(search(two, { text: ['কালি'] })), ['k2']);
  assert.deepEqual(ids(search(two, { text: ['কলি'] })), ['k1']);
  assert.equal(plain('কালি ও কলম'), 'কালি ও কলম');
});

test('a book whose title says the very words comes first, whatever its tags', () => {
  const found = find('short history of tides');
  assert.equal(found[0].book.id, 'b08');
  assert.ok(found[0].why.includes('said'));
  assert.deepEqual(found[0].missed, ['length']);
});

test('near misses are shown only when asked for, after the full matches, with what they miss', () => {
  const f = { level: 'beginner', subjects: ['philosophy'], length: 'short' };
  assert.deepEqual(search(BOOKS, f), []);
  const near = search(BOOKS, f, { near: 1 });
  assert.deepEqual(ids(near), ['b05', 'b06']);
  assert.deepEqual(near[0].missed, ['length']);
  const mixed = search(BOOKS, { subjects: ['novel'], length: 'short', mood: ['dark'] }, { near: 1 });
  assert.deepEqual(ids(mixed), ['b11', 'b10', 'b25']);
  assert.deepEqual(search(BOOKS, { subjects: ['cooking'], maxPrice: 100 }, { near: 3 }), []);
});

test('a book not yet tagged is found by its words and price only', () => {
  assert.ok(!ids(search(BOOKS, { length: 'medium' })).includes('b26'));
  assert.ok(ids(search(BOOKS, { text: ['ledger'], maxPrice: 250 })).includes('b26'));
});

test('the order does not depend on the order the books come in', () => {
  const back = [...BOOKS].reverse(), odd = [...BOOKS.slice(13), ...BOOKS.slice(0, 13)];
  for (const f of [{ maxPrice: 300 }, { age: { from: 10, to: 10 } }, { language: 'bn' }, { mood: ['calm', 'funny'] }]) {
    const want = ids(search(BOOKS, f));
    assert.ok(want.length > 2);
    assert.deepEqual(ids(search(back, f)), want); assert.deepEqual(ids(search(odd, f)), want);
    assert.deepEqual(ids(search(BOOKS, f)), want);
  }
});

test('no filters, no books; and the books are not changed', () => {
  const before = JSON.stringify(BOOKS);
  assert.deepEqual(search(BOOKS, {}), []);
  assert.deepEqual(search(BOOKS, { subjects: [], text: [] }), []);
  find('funny picture books in Bangla under 300 taka');
  assert.equal(JSON.stringify(BOOKS), before);
});

// ---- Shelves. ----
test('shelves are saved filters that the scheme accepts and that find books', () => {
  const by = Object.fromEntries(shelves.map((s) => [s.id, s]));
  assert.ok(shelves.length >= 4);
  for (const s of shelves) {
    assert.ok(s.en && s.bn, s.id);
    assert.deepEqual(checkFilters(s.filters), { ok: true, reasons: [] }, s.id);
    assert.ok(search(BOOKS, s.filters).length > 0, s.id);
  }
  assert.deepEqual(ids(search(BOOKS, by['first-chapter-books'].filters)), ['b03', 'b04']);
  assert.deepEqual(ids(search(BOOKS, by['start-here-philosophy'].filters)), ['b05', 'b06']);
});
