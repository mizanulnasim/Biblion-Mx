// Search by need ("a book for a 5 year old", "দর্শনের সহজ বই") over tags saved once per book. Plain code, no model.
//
// Each book is tagged once at intake (by a model or a person, confirmed by a person) with the fixed scheme below:
// who it is for, how hard it is, what it is about, how it is written, its language, its length and its mood. The
// website then answers a question in three steps, all here:
//   understand(query, known)  the question's words, by rules only, become filters; what the rules cannot place comes
//                             back as `unknown: true` with the left-over words, so the caller may ask a model to give
//                             the same filter shape (to be passed through checkFilters before it is used)
//   search(books, filters)    the books that pass the filters, best first, each with the filters it matched
//   shelves                   a few saved filters, shown as shelves
// A book is { id, title, writer, price (taka), pages, tags, also: [other spellings of title or writer] }; a book
// without tags is still found by its words and price.
// Filters are { age: { from, to }, maxPrice, minPrice, level, subjects: [all of], form, language, length,
// mood: [any of], text: [words that must be in the title or writer] }, every part optional.

export const ADULT = 18; // from this age on a reader is an adult; `ageTo: 'adult'` means no upper end

// The controlled values. Each has an English and a Bangla name and the other words people use for it, in their plain
// form: endings such as "s" or "ের" are taken off the question's words before they are looked up here.
export const LISTS = {
  level: {
    beginner: { en: 'Beginner', bn: 'প্রাথমিক', words: ['introduction', 'intro', 'introductory', 'basic', 'easy', 'simple', 'starter', 'primer', 'সহজ', 'শুরু', 'নতুনদের', 'হাতেখড়ি', 'পরিচিতি'] },
    general: { en: 'General', bn: 'সাধারণ', words: [] },
    advanced: { en: 'Advanced', bn: 'উচ্চতর', words: ['expert', 'scholarly', 'academic', 'গবেষণা', 'গবেষণামূলক'] },
  },
  subjects: {
    philosophy: { en: 'Philosophy', bn: 'দর্শন', words: ['philosophical', 'দার্শনিক'] },
    history: { en: 'History', bn: 'ইতিহাস', words: ['historical', 'ঐতিহাসিক'] },
    science: { en: 'Science', bn: 'বিজ্ঞান', words: ['physics', 'chemistry', 'biology', 'astronomy', 'পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান'] },
    mathematics: { en: 'Mathematics', bn: 'গণিত', words: ['math', 'maths', 'অঙ্ক', 'অংক'] },
    poetry: { en: 'Poetry', bn: 'কবিতা', words: ['poem', 'কাব্য'] },
    novel: { en: 'Novel', bn: 'উপন্যাস', words: [] },
    'short-stories': { en: 'Short stories', bn: 'ছোটগল্প', words: ['short story', 'story', 'ছোট গল্প', 'গল্প'] },
    'picture-book': { en: "Children's picture book", bn: 'ছবির বই', words: ['picture book', 'ছবির গল্প'] },
    'children-fiction': { en: "Children's stories", bn: 'শিশুসাহিত্য', words: ['chapter book', 'storybook', 'fairy tale', 'রূপকথা', 'শিশুতোষ গল্প'] },
    'science-fiction': { en: 'Science fiction', bn: 'কল্পবিজ্ঞান', words: ['sci fi', 'scifi', 'বিজ্ঞান কল্পকাহিনি', 'সায়েন্স ফিকশন'] },
    mystery: { en: 'Mystery', bn: 'রহস্য', words: ['detective', 'thriller', 'crime', 'গোয়েন্দা'] },
    religion: { en: 'Religion', bn: 'ধর্ম', words: ['religious', 'faith', 'spirituality', 'ধর্মীয়'] },
    biography: { en: 'Biography', bn: 'জীবনী', words: ['memoir', 'autobiography', 'আত্মজীবনী', 'স্মৃতিকথা'] },
    cooking: { en: 'Cooking', bn: 'রান্না', words: ['cookbook', 'cookery', 'recipe', 'রেসিপি', 'রন্ধন'] },
    'language-learning': { en: 'Language learning', bn: 'ভাষা শিক্ষা', words: ['grammar', 'learn english', 'english learning', 'spoken english', 'learn bangla', 'ব্যাকরণ', 'ইংরেজি শেখা', 'বাংলা শেখা', 'ভাষা শেখা'] },
    'exam-guide': { en: 'Exam guide', bn: 'পরীক্ষার গাইড', words: ['exam', 'guide', 'test prep', 'admission', 'পরীক্ষা', 'গাইড', 'ভর্তি', 'প্রস্তুতি'] },
    essays: { en: 'Essays', bn: 'প্রবন্ধ', words: ['criticism', 'সমালোচনা'] },
    politics: { en: 'Politics', bn: 'রাজনীতি', words: ['political', 'রাজনৈতিক'] },
    economics: { en: 'Economics and business', bn: 'অর্থনীতি', words: ['economics', 'economy', 'business', 'finance', 'ব্যবসা'] },
    'self-help': { en: 'Self-help', bn: 'আত্মউন্নয়ন', words: ['self improvement', 'habit', 'আত্মোন্নয়ন'] },
    travel: { en: 'Travel', bn: 'ভ্রমণ', words: ['travel guide', 'travelogue', 'ভ্রমণকাহিনি'] },
    art: { en: 'Art and music', bn: 'শিল্পকলা', words: ['art', 'music', 'painting', 'চিত্রকলা', 'সংগীত'] },
    health: { en: 'Health', bn: 'স্বাস্থ্য', words: ['medicine', 'fitness', 'চিকিৎসা'] },
    computing: { en: 'Computing', bn: 'কম্পিউটার', words: ['computer', 'programming', 'coding', 'প্রোগ্রামিং'] },
  },
  form: {
    prose: { en: 'Prose', bn: 'গদ্য', words: [] },
    verse: { en: 'Verse', bn: 'পদ্য', words: ['rhyme', 'ছড়া'] },
    pictures: { en: 'Mostly pictures', bn: 'ছবিপ্রধান', words: ['illustrated', 'সচিত্র'] },
    comics: { en: 'Comics', bn: 'কমিকস', words: ['comic', 'comic book', 'graphic novel', 'কমিক'] },
    drama: { en: 'Drama', bn: 'নাটক', words: ['stage play'] },
    reference: { en: 'Reference', bn: 'কোষগ্রন্থ', words: ['dictionary', 'encyclopedia', 'atlas', 'অভিধান', 'বিশ্বকোষ'] },
    workbook: { en: 'Workbook', bn: 'অনুশীলন বই', words: ['activity book', 'exercise book', 'অনুশীলনী'] },
  },
  language: {
    bn: { en: 'Bangla', bn: 'বাংলা', words: ['bengali'] },
    en: { en: 'English', bn: 'ইংরেজি', words: [] },
    bilingual: { en: 'Bilingual', bn: 'দ্বিভাষিক', words: ['two languages'] },
    other: { en: 'Other language', bn: 'অন্য ভাষা', words: [] },
  },
  length: {
    short: { en: 'Short', bn: 'ছোট', upTo: 120, words: ['brief', 'slim', 'thin', 'quick', 'ছোটো', 'পাতলা', 'চটি'] },
    medium: { en: 'Medium', bn: 'মাঝারি', upTo: 350, words: [] },
    long: { en: 'Long', bn: 'বড়', words: ['thick', 'lengthy', 'big', 'মোটা', 'দীর্ঘ'] },
  },
  mood: {
    light: { en: 'Light', bn: 'হালকা', words: ['lighthearted', 'breezy'] },
    funny: { en: 'Funny', bn: 'হাসির', words: ['humour', 'humor', 'humorous', 'hilarious', 'হাসি', 'মজা', 'রম্য'] },
    moving: { en: 'Moving', bn: 'মন ছোঁয়া', words: ['sad', 'emotional', 'touching', 'heartwarming', 'আবেগ', 'দুঃখ'] },
    dark: { en: 'Dark', bn: 'অন্ধকার', words: ['grim', 'bleak'] },
    thrilling: { en: 'Thrilling', bn: 'রোমাঞ্চকর', words: ['suspense', 'gripping', 'exciting', 'adventure', 'রোমাঞ্চ', 'অ্যাডভেঞ্চার'] },
    calm: { en: 'Calm', bn: 'শান্ত', words: ['gentle', 'soothing', 'bedtime', 'ঘুমপাড়ানি'] },
    inspiring: { en: 'Inspiring', bn: 'অনুপ্রেরণামূলক', words: ['inspirational', 'motivational', 'uplifting', 'অনুপ্রেরণা'] },
    serious: { en: 'Serious', bn: 'গম্ভীর', words: ['thoughtful', 'চিন্তাশীল'] },
  },
};

// Readers named as a group, and the age band each stands for in a question.
export const AGES = {
  baby: { en: 'Babies', bn: 'কোলের শিশু', from: 0, to: 2, words: ['baby'] },
  toddler: { en: 'Toddlers', bn: 'হাঁটি হাঁটি শিশু', from: 1, to: 3, words: ['toddler'] },
  children: { en: 'Children', bn: 'শিশু', from: 0, to: 12, words: ['child', 'kid', 'বাচ্চা', 'ছোটদের', 'শিশুতোষ', 'খুদে'] },
  teen: { en: 'Teenagers', bn: 'কিশোর', from: 13, to: 17, words: ['teen', 'teenager', 'young adult', 'কিশোরী', 'কিশোর কিশোরী'] },
  adult: { en: 'Adults', bn: 'প্রাপ্তবয়স্ক', from: ADULT, to: 'adult', words: ['adult', 'grown up', 'grownup', 'বড়দের'] },
};

// The tags of one book: every field must be there. A model or a person fills this; checkTags says whether it holds.
export const SCHEME = {
  ageFrom: { is: 'years', min: 0, max: ADULT },
  ageTo: { is: 'years', min: 0, max: ADULT, or: 'adult' },
  level: { is: 'one', of: LISTS.level },
  subjects: { is: 'some', of: LISTS.subjects, min: 1, max: 3 },
  form: { is: 'one', of: LISTS.form },
  language: { is: 'one', of: LISTS.language },
  length: { is: 'one', of: LISTS.length },
  mood: { is: 'some', of: LISTS.mood, min: 0, max: 2 },
};

// What a filter may hold, in the order the reasons of a search are given.
const FILTERS = {
  age: { is: 'band' },
  maxPrice: { is: 'amount' },
  minPrice: { is: 'amount' },
  level: SCHEME.level,
  subjects: { ...SCHEME.subjects, min: 0, max: 99 },
  form: SCHEME.form,
  language: SCHEME.language,
  length: SCHEME.length,
  mood: { ...SCHEME.mood, max: 99 },
  text: { is: 'words' },
};
const BEND = ['level', 'form', 'length', 'mood']; // a near miss may fail these; never age, price, subject, language or text

// short | medium | long from the number of pages; null when the pages are not known.
export function lengthOf(pages) {
  if (!(pages > 0)) return null;
  return Object.keys(LISTS.length).find((id) => !(pages > LISTS.length[id].upTo));
}

// Why a value does not fit a rule of the scheme, in words; '' when it fits.
function misfit(rule, v) {
  const years = (x) => Number.isInteger(x) && x >= rule.min && x <= rule.max;
  const known = (x) => typeof x === 'string' && Object.hasOwn(rule.of, x);
  if (rule.is === 'years') return years(v) || (rule.or && v === rule.or) ? '' : `must be a whole number of years from ${rule.min} to ${rule.max}${rule.or ? ` or '${rule.or}'` : ''}, not ${JSON.stringify(v)}`;
  if (rule.is === 'one') return known(v) ? '' : `${JSON.stringify(v)} is not one of ${Object.keys(rule.of).join(', ')}`;
  if (rule.is === 'amount') return typeof v === 'number' && v >= 0 && Number.isFinite(v) ? '' : `must be an amount in taka, not ${JSON.stringify(v)}`;
  if (rule.is === 'words') return Array.isArray(v) && v.every((x) => typeof x === 'string' && plain(x)) ? '' : 'must be a list of words';
  if (rule.is === 'band') {
    const r = { min: 0, max: ADULT };
    if (!v || typeof v !== 'object' || misfit({ is: 'years', ...r }, v.from) || misfit({ is: 'years', ...r, or: 'adult' }, v.to)) return `must be { from, to } in years from 0 to ${ADULT}, to may be 'adult'`;
    return v.to !== 'adult' && v.to < v.from ? 'to is below from' : '';
  }
  if (!Array.isArray(v)) return 'must be a list';
  const odd = v.filter((x) => !known(x));
  if (odd.length) return `${odd.map((x) => JSON.stringify(x)).join(', ')} not among ${Object.keys(rule.of).join(', ')}`;
  if (new Set(v).size < v.length) return 'holds a value twice';
  return v.length < rule.min || v.length > rule.max ? `must hold ${rule.min} to ${rule.max} values, not ${v.length}` : '';
}

// Whether filled tags hold to the scheme: every field there, no other field, every value a known one, the ages in
// order and, when the pages are given, the length the one the pages give. One reason for each field that is wrong.
export function checkTags(tags, pages) {
  if (!tags || typeof tags !== 'object') return { ok: false, reasons: ['tags: must be an object with the fields of the scheme'] };
  const reasons = [];
  for (const [field, rule] of Object.entries(SCHEME)) {
    const why = Object.hasOwn(tags, field) ? misfit(rule, tags[field]) : 'missing';
    if (why) reasons.push(`${field}: ${why}`);
  }
  for (const field of Object.keys(tags)) if (!Object.hasOwn(SCHEME, field)) reasons.push(`${field}: not a field of the scheme`);
  if (!reasons.length && tags.ageTo !== 'adult' && tags.ageTo < tags.ageFrom) reasons.push('ageTo: below ageFrom');
  if (!reasons.length && lengthOf(pages) && tags.length !== lengthOf(pages)) reasons.push(`length: ${pages} pages is ${lengthOf(pages)}, not ${tags.length}`);
  return { ok: !reasons.length, reasons };
}

// The same for filters, whoever made them: the rules here or a model.
export function checkFilters(filters) {
  if (!filters || typeof filters !== 'object') return { ok: false, reasons: ['filters: must be an object'] };
  const reasons = [];
  for (const [field, v] of Object.entries(filters)) {
    const why = Object.hasOwn(FILTERS, field) ? misfit(FILTERS[field], v) : 'not a filter';
    if (why) reasons.push(`${field}: ${why}`);
  }
  return { ok: !reasons.length, reasons };
}

// ---- Words. ----
// Text as it is compared: composed the standard way (NFC), small letters, Bangla digits as Latin ones, joiners and
// apostrophes dropped, everything that is not a letter, a mark or a digit turned to a space. Bangla vowel signs are
// marks and stay: কলি and কালি are different words.
export function plain(s) {
  return String(s ?? '').normalize('NFC').toLowerCase()
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[​-‍'’‘`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}
const wordsOf = (s) => plain(s).split(' ').filter(Boolean);

const ENDINGS = ['গুলোর', 'গুলো', 'গুলি', 'দের', 'য়ের', 'ের', 'টির', 'টি', 'টা', 'তে', 'কে', 'য়', 'র', 'ে', 'ies', 'es', 's'].map(plain);
// A word and what is left of it without a common ending (English plural, Bangla case and plural), at least two
// letters or signs long.
function forms(w) {
  const out = [w];
  for (const e of ENDINGS) if (w.endsWith(e) && [...w].length - [...e].length >= 2) out.push(w.slice(0, -e.length) + (e === 'ies' ? 'y' : ''));
  return out;
}

// Whether a word of a question and a word of a book are the same word: equal, or equal once an ending is taken off
// either, or the question's word (three letters or more) is the beginning of the book's.
function alike(q, b) {
  if (q === b) return 3;
  return forms(q).includes(b) || forms(b).includes(q) || ([...q].length >= 3 && b.startsWith(q)) ? 2 : 0;
}

const namesOf = (book) => wordsOf([book.title, book.writer, ...(book.also ?? [])].join(' '));

// Every word of the catalogue's titles and writers, for understand() to tell a name from a meaning.
export function vocabularyOf(books) {
  return new Set(books.flatMap(namesOf));
}

// Every word and name of the lists above, to what it stands for.
const MEANS = new Map();
let LONGEST = 1;
for (const [list, values] of Object.entries({ ...LISTS, ages: AGES })) for (const [id, v] of Object.entries(values)) {
  for (const w of [v.en, v.bn, ...v.words].map(plain)) { MEANS.set(w, [list, id]); LONGEST = Math.max(LONGEST, w.split(' ').length); }
}
// What some words in a row stand for, the last one also tried without its ending.
function meaning(row) {
  for (const last of forms(row.at(-1))) { const m = MEANS.get([...row.slice(0, -1), last].join(' ')); if (m) return m; }
  return null;
}

// Words that say nothing about which book.
const STOP = new Set(wordsOf(`a an the for of in on at with about by and or to from book read reading something anything some any me my i we want need
  looking find good best nice please show give suggest recommend that this which is are suitable written writer author title called named who can you between son daughter boy girl length
  বই জন্য একটি একটা কিছু চাই দরকার খুঁজছি ভালো ভাল দেখান দাও নিয়ে উপর সম্পর্কে বিষয়ে লেখা লেখক ও এবং আর আমার আমি কি কী কোন এর উপযোগী উপযুক্ত পড়া ছেলে মেয়ে`));
const isStop = (w) => forms(w).some((x) => STOP.has(x));

const NUMBERS = [
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
  'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ বিশ',
].map(wordsOf);
// The number a word is, written in digits or as a word up to twenty; else null.
function num(w) {
  if (w === undefined) return null;
  if (/^\d+$/.test(w)) return Number(w);
  for (const names of NUMBERS) if (names.includes(w)) return names.indexOf(w);
  return null;
}

const among = (list) => { const set = new Set(wordsOf(list)); return (w) => w !== undefined && forms(w).some((x) => set.has(x)); };
const isYear = among('year yr yo বছর'), isOld = among('old বয়সী বয়সি বয়স'), isAged = among('age aged বয়স বয়সী');
const isTo = among('to থেকে'), isAnd = (x) => isTo(x) || x === 'and', isTaka = among('taka tk bdt টাকা'), isBelow = among('under below');
const LESS = ['under', 'below', 'within', 'max', 'maximum', 'upto', 'up to', 'less than', 'no more than', 'not more than', 'or less', 'নিচে', 'নীচে', 'কম', 'কমে', 'মধ্যে', 'ভিতরে', 'ভেতরে', 'পর্যন্ত'].map(plain);
const UP = ['plus', 'and up', 'and above', 'and over', 'and older', 'or older', 'or above', 'or over', 'upwards', 'ও তার বেশি', 'বা তার বেশি', 'এবং তার বেশি', 'ও তার উপরে', 'বা তার উপরে'].map((p) => wordsOf(p));
const MORE = ['over', 'above', 'min', 'minimum', 'more than', 'at least', 'or more', 'বেশি', 'উপরে', 'ওপরে'].map(plain);

// An age band as a filter holds it: anything above the adult age is "adult".
const band = (from, to) => (from >= ADULT ? { from: ADULT, to: 'adult' } : { from, to: to > ADULT ? 'adult' : to });

// How many words from place k on say "and upward" ("4+", "and up", "or older", "ও তার বেশি"); 0 when none do.
const upward = (w, k) => Math.max(0, ...UP.filter((p) => p.every((x, j) => w[k + j] === x)).map((p) => p.length));

// Ages said in years: "5 year old", "6 to 8 years", "between 6 and 8 years", "age 5", "under 5 years", "৫ বছরের",
// "৬ থেকে ৮ বছর", "বয়স ৫"; with "4+", "4 and up", "৪ বছর ও তার বেশি" the band has no upper end. The words used are
// marked 'age' so that nothing else reads them again.
function takeAges(w, used, f) {
  const take = (a, b, from, to) => {
    const up = upward(w, b);
    f.age ??= band(from, up ? Infinity : to);
    for (let k = a; k < b + up; k++) used[k] = 'age';
  };
  for (let i = 0; i < w.length; i++) {
    const n = num(w[i]), m = num(w[i + 2]);
    if (used[i] || n === null) continue;
    const after = (k) => k + (isOld(w[k]) ? 1 : 0);
    if (isAnd(w[i + 1]) && m !== null && isYear(w[i + 3])) take(i, after(i + 4), n, m);
    else if (isYear(w[i + 1]) && isBelow(w[i - 1])) take(i - 1, after(i + 2), 0, n - 1);
    else if (isYear(w[i + 1])) take(i, after(i + 2), n, n);
    else if (w[i + 1] === 'plus' && isYear(w[i + 2])) take(i, after(i + 3), n, Infinity);
    else if (isAged(w[i - 1]) && isTo(w[i + 1]) && m !== null) take(i - 1, i + 3, n, m);
    else if (isAged(w[i - 1])) take(i - 1, i + 1, n, n);
    else if (n <= ADULT && upward(w, i + 1)) take(i, i + 1, n, n);
  }
}

// Prices in taka: "under 300 taka", "300 taka or less", "tk 300", "৩০০ টাকার নিচে", "over 500 tk", "200 to 400
// taka". A bare "300 taka" is taken as the most the buyer will pay. Limits include the amount itself. The words used
// are marked 'price'.
function takePrices(w, used, f) {
  for (let i = 0; i < w.length; i++) {
    if (used[i] || !isTaka(w[i])) continue;
    if (num(w[i - 1]) === null && num(w[i + 1]) !== null && !used[i + 1]) [w[i], w[i + 1]] = [w[i + 1], w[i]], i++;
    const n = num(w[i - 1]);
    if (n === null || used[i - 1]) continue;
    let start = i - 1, end = i + 1, more = false;
    const low = num(w[i - 3]);
    if (low !== null && isAnd(w[i - 2])) {
      start = w[i - 4] === 'between' ? i - 4 : i - 3;
      f.minPrice = low; f.maxPrice = n;
    } else {
      for (const [list, sense] of [[LESS, false], [MORE, true]]) for (const p of list) {
        const len = p.split(' ').length;
        if (start === i - 1 && w.slice(i - 1 - len, i - 1).join(' ') === p) { start = i - 1 - len; more = sense; }
        if (end === i + 1 && w.slice(i + 1, i + 1 + len).join(' ') === p) { end = i + 1 + len; more = sense; }
      }
      f[more ? 'minPrice' : 'maxPrice'] = n;
    }
    for (let k = Math.max(0, start); k < end; k++) used[k] = 'price';
  }
}

// One meaning into the filters. False when it cannot go in: a second, different level, form, language or length.
function place(f, [list, id]) {
  if (list === 'ages') f.age ??= band(AGES[id].from, AGES[id].to === 'adult' ? ADULT + 1 : AGES[id].to);
  else if (list === 'subjects' || list === 'mood') { f[list] ??= []; if (!f[list].includes(id)) f[list].push(id); }
  else if (f[list] === undefined) f[list] = id;
  else return f[list] === id;
  return true;
}

// A meaning out of the filters again.
function unplace(f, [list, id]) {
  if (list === 'ages') delete f.age;
  else if (Array.isArray(f[list])) { f[list] = f[list].filter((x) => x !== id); if (!f[list].length) delete f[list]; }
  else delete f[list];
}

// "light" may be a mood or mean "easy": before a subject of study it is the level, before stories the mood, before
// any other subject nobody can tell.
const isSoft = among('light হালকা'), isSchool = among('class school');
const STORY = ['novel', 'short-stories', 'poetry', 'picture-book', 'children-fiction', 'science-fiction', 'mystery'];
const STUDY = ['philosophy', 'history', 'science', 'mathematics', 'economics', 'politics', 'computing', 'language-learning', 'religion', 'health'];
// Words that turn what follows into "not this" (English), and what stands before (Bangla).
const NOT = new Set(wordsOf("no not without except excluding exclude non never nothing neither nor avoid don't isn't aren't"));
const NOT_AFTER = new Set(wordsOf('নয় না ছাড়া বাদে বাদ নেই'));

// A question's words into filters, by rules only. Ages and prices first, then the longest run of words the lists
// know, then words that say nothing are dropped. What is left is a name or a meaning the rules do not have:
// given `known` (vocabularyOf the catalogue), left-over words found in a title or writer become `text` and the others
// come back in `left` with `unknown: true`; without it nobody can tell, and all of them are both.
// Three things are never guessed, and their words always come back in `left`:
//   what is asked not to be there ("no poetry", "not too sad", "কবিতা নয়"): the filters do not hold it at all;
//   "medium" beside a language or "class"/"school" ("bangla medium"): a school, which the scheme does not have;
//   "light" before a subject where it could be mood or level ("light biography").
// `said` is every word of the question that says something, for search() to find a title that says the same.
export function understand(query, known) {
  const w = wordsOf(String(query ?? '')
    .replace(/৳\s*(\p{Nd}+)/gu, '$1 taka ')
    .replace(/(\p{Nd}),(?=\p{Nd}{3})/gu, '$1')
    .replace(/(\p{Nd})\s*\+/gu, '$1 plus ')
    .replace(/(\p{Nd})\s*[-–—]\s*(?=\p{Nd})/gu, '$1 to ')
    .replace(/(\p{Nd})(?=\p{L})/gu, '$1 '));
  const used = w.map(() => ''), filters = {}, rest = [];
  const said = w.filter((x) => !isStop(x));
  const doubt = (a, b = a + 1) => { for (let k = a; k < b; k++) rest.push([w[k], true]); };
  // The longest run of free words from place i that the lists know, as [meaning, how many words].
  const read = (i) => {
    for (let n = Math.min(LONGEST, w.length - i); n > 0; n--) {
      const m = !used.slice(i, i + n).some(Boolean) && meaning(w.slice(i, i + n));
      if (m) return [m, n];
    }
    return [null, 1];
  };
  takeAges(w, used, filters);
  takePrices(w, used, filters);
  const isLanguage = (x) => x !== undefined && meaning([x])?.[0] === 'language';
  for (let i = 0; i < w.length; i++) {
    const beside = [i - 1, i + 1].filter((k) => isLanguage(w[k]) || isSchool(w[k]));
    if (w[i] === 'medium' && beside.length) for (const k of [i, ...beside.filter((k) => isLanguage(w[k]))]) used[k] ||= 'out';
  }
  // neg: how many more empty words a "not" reaches over to find its value; words not understood do not stop it.
  // run: what was placed since the last word that broke the row, for a Bangla "নয়" after it to take out again.
  let neg = 0, run = [];
  for (let i = 0; i < w.length; i++) {
    if (used[i] === 'out') { doubt(i); run = []; continue; }
    if (used[i]) {
      const tag = used[i], from = i, keys = tag === 'age' ? ['age'] : ['maxPrice', 'minPrice'];
      while (used[i + 1] === tag) i++;
      const undo = () => { for (const k of keys) delete filters[k]; doubt(from, i + 1); };
      if (neg) { undo(); neg = 0; } else run.push(undo);
      continue;
    }
    if (NOT_AFTER.has(w[i])) { for (const undo of run) undo(); doubt(i); run = []; continue; }
    if (NOT.has(w[i])) { doubt(i); neg = 3; run = []; continue; }
    let [m, n] = read(i);
    if (m?.[0] === 'mood' && n === 1 && isSoft(w[i]) && !used[i + 1]) {
      const next = read(i + 1)[0];
      if (next?.[0] === 'subjects') m = STUDY.includes(next[1]) ? ['level', 'beginner'] : STORY.includes(next[1]) ? m : 'doubt';
    }
    if (m === 'doubt') { doubt(i); run = []; continue; }
    if (m && neg) { doubt(i, i + n); i += n - 1; neg = w[i + 1] === 'or' || w[i + 1] === 'nor' ? 2 : 0; continue; }
    if (m && place(filters, m)) {
      const from = i, meant = m;
      run.push(() => { unplace(filters, meant); doubt(from, from + n); });
      i += n - 1; continue;
    }
    if (!isStop(w[i])) { rest.push([w[i], false]); run = []; } else if (neg) neg--;
  }
  const inCatalogue = (x) => [...known].some((b) => alike(x, b));
  const isLeft = ([x, sure]) => sure || !known || !inCatalogue(x);
  const left = rest.filter(isLeft).map(([x]) => x);
  const text = rest.filter((r) => !r[1] && (!known || !isLeft(r))).map(([x]) => x);
  if (text.length) filters.text = text;
  return { filters, unknown: left.length > 0, left, said };
}

// ---- Searching. ----
// For each filter: what a book shows for it, as reasons; an empty list when the book does not pass.
const TESTS = {
  age: (b, v) => (b.tags && b.tags.ageFrom <= (v.to === 'adult' ? Infinity : v.to) && (b.tags.ageTo === 'adult' || b.tags.ageTo >= v.from) ? ['age'] : []),
  maxPrice: (b, v) => (typeof b.price === 'number' && b.price <= v ? ['maxPrice'] : []),
  minPrice: (b, v) => (typeof b.price === 'number' && b.price >= v ? ['minPrice'] : []),
  level: (b, v) => (b.tags?.level === v ? [`level:${v}`] : []),
  subjects: (b, v) => (v.every((s) => b.tags?.subjects.includes(s)) ? v.map((s) => `subjects:${s}`) : []),
  form: (b, v) => (b.tags?.form === v ? [`form:${v}`] : []),
  language: (b, v) => (b.tags && (b.tags.language === v || (b.tags.language === 'bilingual' && v !== 'other')) ? [`language:${v}`] : []),
  length: (b, v) => (b.tags?.length === v ? [`length:${v}`] : []),
  mood: (b, v) => v.filter((m) => b.tags?.mood.includes(m)).map((m) => `mood:${m}`),
  text: (b, v, names) => (v.every((q) => names.some((n) => alike(plain(q), n))) ? v.map((q) => `text:${plain(q)}`) : []),
};

// The books that pass every filter, best first, as { book, score, why: [what matched], missed: [filters failed] }.
// near: n also lets through books failing up to n of level, form, length and mood, after the full matches.
// said: the question's words (from understand); a book whose title and writer hold every one comes first whatever
// its tags, marked 'said'.
// Order: the score, then the title, then the id, so the same question always gives the same list. The score is 10
// for each filter passed, a little more for an exact word, a main subject, each further mood and a narrow age band,
// and 100 for 'said'.
export function search(books, filters, { near = 0, said = [] } = {}) {
  const asked = Object.keys(FILTERS).filter((k) => filters[k] !== undefined && filters[k].length !== 0);
  if (!asked.length) return [];
  const found = [];
  for (const book of books) {
    const names = namesOf(book), why = [], missed = [];
    let score = 0;
    for (const k of asked) {
      const got = TESTS[k](book, filters[k], names);
      if (got.length) { why.push(...got); score += 10; } else missed.push(k);
    }
    const title = said.length > 0 && said.every((q) => names.some((n) => alike(plain(q), n)));
    if (!title && (missed.length > near || missed.some((k) => !BEND.includes(k)))) continue;
    if (title) { why.push('said'); score += 100; }
    if (!missed.includes('text')) for (const q of filters.text ?? []) score += Math.max(...names.map((n) => alike(plain(q), n)));
    if (why.includes(`subjects:${book.tags?.subjects[0]}`)) score += 2;
    score += Math.max(0, why.filter((x) => x.startsWith('mood:')).length - 1);
    if (why.includes('age') && book.tags.ageTo !== 'adult') score += book.tags.ageTo - book.tags.ageFrom <= 4 ? 2 : 1;
    found.push({ book, score, why, missed, key: [plain(book.title), String(book.id)] });
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  found.sort((a, b) => b.score - a.score || cmp(a.key[0], b.key[0]) || cmp(a.key[1], b.key[1]));
  return found.map(({ key, ...r }) => r);
}

// Shelves: saved filters with a name in both languages.
export const shelves = [
  { id: 'first-chapter-books', en: 'First chapter books', bn: 'নিজে পড়ার প্রথম বই', filters: { age: { from: 6, to: 9 }, level: 'beginner', subjects: ['children-fiction'] } },
  { id: 'start-here-philosophy', en: 'Start here: philosophy', bn: 'এখান থেকে শুরু: দর্শন', filters: { level: 'beginner', subjects: ['philosophy'] } },
  { id: 'picture-books-under-five', en: 'Picture books for under-fives', bn: 'পাঁচের নিচে: ছবির বই', filters: { age: { from: 0, to: 4 }, subjects: ['picture-book'] } },
  { id: 'short-bangla-novels', en: 'Short Bangla novels', bn: 'ছোট বাংলা উপন্যাস', filters: { subjects: ['novel'], language: 'bn', length: 'short' } },
  { id: 'exam-season', en: 'Exam season', bn: 'পরীক্ষার প্রস্তুতি', filters: { subjects: ['exam-guide'] } },
];
