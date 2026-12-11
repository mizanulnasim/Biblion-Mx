// Plain web pages for the shop's catalogue, made to be found by search engines: one page per book and per
// language, pages that gather books (writer, publisher, subject, age, curated shelf), one page per event, which
// stays as a record when the event is over, a page of all events, a home page for the shop with its contact
// details, sitemap.xml, robots.txt and a 404 page. buildSite() returns a map of file path -> file text; the files can be
// published on any host under any base address. Nothing under a "private" key in the input is ever written out.

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const WHEN = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
const TITLE_MAX = 70;
const LINE_MAX = 160;
const WEEK = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const BY_DATE = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STOCK = { in: 'InStock', order: 'BackOrder', out: 'OutOfStock' };
const FORMAT = { hardcover: 'Hardcover', paperback: 'Paperback' };
const LOCALE = { bn: 'bn_BD', en: 'en_GB' };

// Text as it is stored and compared: composed Unicode (NFC), no control characters; "private" parts dropped.
const tidy = (v) => {
  if (typeof v === 'string') return v.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim();
  if (Array.isArray(v)) return v.map(tidy);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'private').map(([k, x]) => [k, tidy(x)]));
  return v;
};

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// For HTML text, HTML attributes and XML alike.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
// JSON that is safe inside a <script> element.
const scriptJson = (o) => JSON.stringify(o).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const len = (s) => [...s].length;
const clip = (s, max) => {
  if (len(s) <= max) return s;
  const cut = [...s].slice(0, Math.max(1, max - 1)).join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > cut.length / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—।-]+$/, '')}…`;
};

// Bangla letters to Latin ones, roughly as the words are said. Used only when a person has given no spelling.
const CONSONANT = { ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'ng', চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh', ঞ: 'n', ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n', ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n', প: 'p', ফ: 'ph', ব: 'b', ভ: 'bh', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 'sh', ষ: 'sh', স: 's', হ: 'h', ৎ: 't' };
const DOTTED = { ড: 'r', ঢ: 'rh', য: 'y' };
const VOWEL = { অ: 'o', আ: 'a', ই: 'i', ঈ: 'i', উ: 'u', ঊ: 'u', ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou' };
const SIGN = { 'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou' };
const MARK = { 'ং': 'ng', 'ঃ': 'h', 'ঁ': '', '্': '' };
const DIGITS = '০১২৩৪৫৬৭৮৯';
const romanise = (text) => {
  const c = [...text];
  const next = (i) => (c[i + 1] === '়' ? i + 2 : i + 1);
  const bare = (i) => c[i] in CONSONANT && !(c[next(i)] in SIGN) && !(c[next(i)] in MARK);
  const ends = (i) => !(c[next(i)] in CONSONANT) && !(c[next(i)] in VOWEL);
  let out = ''; let voiced = false;
  for (let i = 0; i < c.length; i += 1) {
    const ch = c[i];
    if (ch in CONSONANT) {
      const n = next(i);
      out += n - i === 2 ? DOTTED[ch] ?? CONSONANT[ch] : CONSONANT[ch];
      // The unwritten vowel is said in a word's first syllable and before a bare last letter, and not at the end.
      if (bare(i) && !ends(i) && (!voiced || (bare(n) && ends(n)))) { out += 'o'; voiced = true; }
      i = n - 1;
    } else if (ch in SIGN) { out += SIGN[ch]; voiced = true; }
    else if (ch in VOWEL) { out += VOWEL[ch]; voiced = true; }
    else if (ch in MARK) out += MARK[ch];
    else { out += DIGITS.includes(ch) ? DIGITS.indexOf(ch) : ch; voiced = false; }
  }
  return out;
};
const capitals = (s) => s.replace(/(^|[\s-])(\p{L})/gu, (m, gap, letter) => gap + letter.toUpperCase());

// The readable part of an address, in plain Latin letters whatever the language of the page: Bangla letters are
// spelled out, accents dropped.
const slug = (text) => {
  const words = romanise(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  const kept = [];
  for (const w of words) { if ([...kept, w].join('-').length > 60) break; kept.push(w); }
  return kept.join('-');
};

const W = tidy({
  en: {
    self: 'English', home: 'Home', books: 'Books', allBooks: 'All books', writers: 'Writers', publishers: 'Publishers', subjects: 'Subjects',
    ages: 'By age', shelves: 'Shelves', fresh: 'New on the shelves', events: 'Events', allEvents: 'All events', coming: 'Coming up',
    past: 'Past events', tookPlace: 'This event has taken place.', cancelled: 'This event was cancelled.', date: 'Date', time: 'Time', place: 'Place',
    aboutEvent: 'About this event', online: 'Find us online', visit: 'Visit the shop', hours: 'Opening hours',
    phone: 'Phone', email: 'Email', map: 'Open the map', about: 'About this book', details: 'Details', writer: 'Writer', translator: 'Translator',
    publisher: 'Publisher', isbn: 'ISBN', pages: 'Pages', language: 'Language', binding: 'Binding', size: 'Size', price: 'Price',
    stock: 'Availability', aka: 'Also known as', forWhom: 'Who it is for', age: 'Age', level: 'Level', onShelves: 'On these shelves',
    buy: 'Buy this book', order: 'Order this book', free: 'Free', soldOut: 'Sold out', entry: 'Entry', notFound: 'Page not found',
    notFoundText: 'There is nothing at this address. Please start again from the first page.', enter: 'Read in English',
    site: 'Site', crumbs: 'You are here', mm: 'mm', stop: '.',
    in: 'In the shop', onOrder: 'On order: 5–7 days', out: 'Not available now', hardcover: 'Hardcover', paperback: 'Paperback',
    languages: { bn: 'Bangla', en: 'English' },
    days: { Sunday: 'Sunday', Monday: 'Monday', Tuesday: 'Tuesday', Wednesday: 'Wednesday', Thursday: 'Thursday', Friday: 'Friday', Saturday: 'Saturday' },
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
  bn: {
    self: 'বাংলা', home: 'হোম', books: 'বই', allBooks: 'সব বই', writers: 'লেখক', publishers: 'প্রকাশক', subjects: 'বিষয়',
    ages: 'বয়স অনুযায়ী', shelves: 'বাছাই করা তাক', fresh: 'নতুন এসেছে', events: 'ইভেন্ট', allEvents: 'সব ইভেন্ট', coming: 'সামনে আসছে',
    past: 'আগের ইভেন্ট', tookPlace: 'ইভেন্টটি হয়ে গেছে।', cancelled: 'ইভেন্টটি বাতিল হয়েছে।', date: 'তারিখ', time: 'সময়', place: 'স্থান',
    aboutEvent: 'ইভেন্ট সম্পর্কে', online: 'অনলাইনে আমরা', visit: 'দোকানে আসুন', hours: 'খোলা থাকে',
    phone: 'ফোন', email: 'ইমেইল', map: 'ম্যাপে দেখুন', about: 'বইটি সম্পর্কে', details: 'বইয়ের তথ্য', writer: 'লেখক', translator: 'অনুবাদক',
    publisher: 'প্রকাশক', isbn: 'আইএসবিএন', pages: 'পৃষ্ঠা', language: 'ভাষা', binding: 'বাঁধাই', size: 'আকার', price: 'দাম',
    stock: 'মজুত', aka: 'অন্য নামে', forWhom: 'কাদের জন্য', age: 'বয়স', level: 'স্তর', onShelves: 'যে তাকে আছে',
    buy: 'বইটি কিনুন', order: 'বইটি অর্ডার করুন', free: 'ফ্রি', soldOut: 'সব সিট শেষ', entry: 'প্রবেশ', notFound: 'পাতাটি পাওয়া যায়নি',
    notFoundText: 'এই ঠিকানায় কিছু নেই। প্রথম পাতা থেকে আবার শুরু করুন।', enter: 'বাংলায় পড়ুন',
    site: 'সাইটের পাতা', crumbs: 'আপনি এখানে', mm: 'মিমি', stop: '।',
    in: 'দোকানে আছে', onOrder: 'অর্ডার করলে ৫–৭ দিনে আসবে', out: 'এখন নেই', hardcover: 'হার্ডকভার', paperback: 'পেপারব্যাক',
    languages: { bn: 'বাংলা', en: 'ইংরেজি' },
    days: { Sunday: 'রবিবার', Monday: 'সোমবার', Tuesday: 'মঙ্গলবার', Wednesday: 'বুধবার', Thursday: 'বৃহস্পতিবার', Friday: 'শুক্রবার', Saturday: 'শনিবার' },
    months: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
  },
});
// Sentences with a name or a number in them, per language.
const SAY = {
  en: {
    by: (who) => `by ${who}`, translatedBy: (who) => `translated by ${who}`, count: (n) => (n === 1 ? '1 book' : `${n} books`),
    span: (a, b) => `${a} to ${b}`, ageSpan: (a, b) => `Ages ${a} to ${b}`, coverAlt: (title, who) => `Cover of “${title}” by ${who}`,
    facts: (who, binding, pages, price) => `By ${who}. ${binding}, ${pages} pages, ${price}.`,
    writer: (name) => `Books by ${name}`, publisher: (name) => `Books from ${name}`, subject: (name) => `Books: ${name}`,
    allBooks: (shop, n) => `All ${n} books at ${shop}, by title`, allWriters: (shop) => `Writers whose books are at ${shop}`,
    allPublishers: (shop) => `Publishers whose books are at ${shop}`, allEvents: (shop) => `Readings, launches and evenings at ${shop}`,
    event: (kind, shop, day, time) => `${kind} at ${shop}, ${day}, ${time}.`,
  },
  bn: {
    by: (who) => `লেখক: ${who}`, translatedBy: (who) => `অনুবাদ: ${who}`, count: (n) => `${n}টি বই`,
    span: (a, b) => `${a} থেকে ${b}`, ageSpan: (a, b) => `${a} থেকে ${b} বছর`, coverAlt: (title, who) => `“${title}” বইয়ের প্রচ্ছদ, লেখক ${who}`,
    facts: (who, binding, pages, price) => `লেখক: ${who}। ${binding}, ${pages} পৃষ্ঠা, ${price}।`,
    writer: (name) => `${name}-এর বই`, publisher: (name) => `${name} থেকে প্রকাশিত বই`, subject: (name) => `বই: ${name}`,
    allBooks: (shop, n) => `${shop}-এর সব বই (${n}টি), নাম অনুযায়ী`, allWriters: (shop) => `${shop}-এ যাঁদের বই আছে`,
    allPublishers: (shop) => `${shop}-এ যেসব প্রকাশকের বই আছে`, allEvents: (shop) => `${shop}-এর পাঠ, প্রকাশনা আর সন্ধ্যার আয়োজন`,
    event: (kind, shop, day, time) => `${shop}-এ ${kind}: ${day}, ${time}।`,
  },
};
for (const [key, fn] of Object.entries(SAY.bn)) SAY.bn[key] = (...a) => fn(...a).normalize('NFC');
const DAY_PART = tidy([[6, 'ভোর'], [12, 'সকাল'], [15, 'দুপুর'], [18, 'বিকেল'], [20, 'সন্ধ্যা'], [24, 'রাত']]);

const num = (n, lang) => (lang === 'bn' ? String(n).replace(/\d/g, (d) => DIGITS[d]) : String(n));
const money = (n, lang) => `৳${num(String(n).replace(/\B(?=(\d{3})+$)/g, ','), lang)}`;
const clock = (hhmm, lang) => {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 || 12;
  if (lang === 'bn') return `${DAY_PART.find(([before]) => h < before)[1]} ${num(m ? `${h12}:${String(m).padStart(2, '0')}` : `${h12}টা`, lang)}`;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` : `${h12} ${h === 12 ? 'noon' : h < 12 ? 'am' : 'pm'}`;
};
const dayDate = (ymd, lang) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${num(d, lang)} ${W[lang].months[m - 1]} ${num(y, lang)}`;
};
const longDate = (ymd, lang) => `${W[lang].days[BY_DATE[new Date(`${ymd}T00:00Z`).getUTCDay()]]}, ${dayDate(ymd, lang)}`;
const daysLine = (days, lang) => {
  const at = days.map((d) => WEEK.indexOf(d)).sort((a, b) => a - b);
  const names = at.map((i) => W[lang].days[WEEK[i]]);
  return at.length > 2 && at.at(-1) - at[0] === at.length - 1 ? SAY[lang].span(names[0], names.at(-1)) : names.join(', ');
};

// A name in the page's language. A Bangla-only name is shown in Latin letters on an English page.
const say = (names, lang) => names[lang] ?? (lang === 'en' && names.bn ? capitals(romanise(names.bn)) : names.bn ?? names.en);
const bookName = (b, lang) => b.title[lang] ?? (lang === 'en' ? b.otherNames?.[0] : undefined) ?? say(b.title, lang);
// The words that go in an address. A Bangla page takes the Bangla name in Latin letters: the spelling a person
// gave when there is one, otherwise the Bangla name itself, which slug() spells out.
const bookWords = (b, lang) => (lang === 'bn' ? b.otherNames?.[0] ?? b.title.bn ?? b.title.en : bookName(b, lang));
const nameWords = (names) => names.en ?? names.bn;
const eventWords = (e, lang) => (lang === 'bn' ? e.spelling ?? e.name.bn ?? e.name.en : say(e.name, lang));

const plan = (books, events, languages, saved) => {
  const record = {};
  const add = (key, id, name) => {
    if (!ID.test(id)) throw new Error(`the id "${id}" must be small letters and digits, with single hyphens between`);
    record[key] = Object.fromEntries(languages.map((l) => {
      const stem = saved[key]?.[l] ?? [slug(name(l)), id].filter(Boolean).join('-');
      if (!ID.test(stem)) throw new Error(`the saved address "${stem}" for ${key} is not a plain address`);
      return [l, stem];
    }));
  };
  for (const b of books) {
    add(`book/${b.id}`, b.id, (l) => bookWords(b, l));
    for (const w of b.writers) if (!record[`writer/${w.id}`]) add(`writer/${w.id}`, w.id, () => nameWords(w.name));
    if (!record[`publisher/${b.publisher.id}`]) add(`publisher/${b.publisher.id}`, b.publisher.id, () => nameWords(b.publisher.name));
  }
  for (const e of events) add(`event/${e.id}`, e.id, (l) => eventWords(e, l));
  return record;
};

// The lasting addresses of books, writers, publishers and events: { 'book/<id>': { bn, en } }. Save the result and
// give it back as "addresses" at the next build, so that a retitled book or event or a renamed writer keeps the
// same address.
export const planAddresses = ({ books, events = [], languages = ['bn', 'en'], addresses = {} }) => plan(tidy(books), tidy(events), languages, tidy(addresses));

const CSS = ':root{--g:#f4f2ed;--p:#fff;--i:#262626;--m:#5b5b57;--a:#3f6b59;--l:#d9d6cc}*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}'
  + 'body{margin:0;font:1rem/1.5 system-ui,-apple-system,"Segoe UI","Noto Sans Bengali",sans-serif;color:var(--i);background:var(--g)}:lang(bn){line-height:1.65}'
  + 'header,main,footer,.crumbs{max-width:60rem;margin:0 auto;padding:.5rem 1rem}header{display:flex;flex-wrap:wrap;gap:.25rem 1rem;align-items:baseline;justify-content:space-between;border-bottom:1px solid var(--l)}'
  + 'header nav{display:flex;flex-wrap:wrap;gap:.25rem 1rem}.shop{font-size:1.25rem;font-weight:700;text-decoration:none}a{color:var(--a)}'
  + 'h1{font-size:1.6rem;line-height:1.25;margin:.25rem 0 .5rem}h2{font-size:1.15rem;margin:1.75rem 0 .5rem}h3{font-size:1rem;margin:0}p{margin:.5rem 0}'
  + 'img{display:block;max-width:100%;height:auto;background:var(--p)}ul,ol{margin:0;padding:0;list-style:none}.crumbs{font-size:.9rem;color:var(--m)}.crumbs li{display:inline}.crumbs li+li::before{content:" › "}'
  + '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr));gap:1.25rem 1rem}.grid a{display:block;font-weight:600;text-decoration:none}.grid img{width:100%;margin-bottom:.4rem}.grid span,.m{display:block;color:var(--m);font-size:.9rem}'
  + '.cover{width:min(100%,20rem);margin:0 auto 1rem}dl{display:grid;grid-template-columns:max-content 1fr;gap:.3rem 1rem;margin:0}dt{color:var(--m)}dd{margin:0}'
  + '.price{font-size:1.3rem;font-weight:700}.buy{display:inline-block;padding:.7rem 1.4rem;background:var(--a);color:#fff;border-radius:.3rem;font-weight:600;text-decoration:none}'
  + '.tags li{display:inline-block;margin:0 .4rem .5rem 0}.tags a{display:inline-block;padding:.3rem .8rem;border:1px solid var(--l);border-radius:1rem;background:var(--p);text-decoration:none}'
  + '.rows li{padding:.6rem 0;border-top:1px solid var(--l)}address{font-style:normal}footer{margin-top:2rem;border-top:1px solid var(--l);color:var(--m);font-size:.9rem}'
  + '@media(min-width:40rem){.book{display:grid;grid-template-columns:20rem 1fr;gap:2rem}.cover{margin:0}}';

export const buildSite = (input) => {
  const { languages = ['bn', 'en'], buy, addresses = {} } = input;
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  for (const l of languages) if (!W[l]) throw new Error(`no words for the language "${l}"`);
  const web = (address, also = []) => { try { return ['http:', 'https:', ...also].includes(new URL(address).protocol); } catch { return false; } };
  if (!web(input.base)) throw new Error('base must be a full web address, such as https://books.example/');
  if (buy !== undefined && !web(buy)) throw new Error('buy must be a full web address; {id} and {lang} in it are filled in');
  const shop = tidy(input.shop);
  if (shop.mapUrl && !web(shop.mapUrl, ['geo:'])) throw new Error('shop.mapUrl must be a web address or a geo: address');
  const social = shop.social ?? [];
  for (const x of social) if (!web(x.url)) throw new Error(`shop.social: "${x.url}" must be a full web address`);
  const tags = tidy(input.tags);
  const shelves = tidy(input.shelves);
  const books = input.books.map((b) => ({ ...tidy(b), stock: b.private?.stockCount > 0 ? 'in' : b.toOrder ? 'order' : 'out' }));
  const base = input.base.endsWith('/') ? input.base : `${input.base}/`;
  // A visitor with neither language is given English.
  const fallback = languages.includes('en') ? 'en' : languages[0];
  const fallbackFirst = [fallback, ...languages.filter((l) => l !== fallback)];

  const seen = new Set();
  for (const b of books) {
    if (seen.has(b.id)) throw new Error(`two books share the id ${b.id}`);
    seen.add(b.id);
    for (const s of b.tags.subjects) if (!tags.subjects[s]) throw new Error(`book ${b.id} has the unknown subject "${s}"`);
    if (!tags.levels[b.tags.level]) throw new Error(`book ${b.id} has the unknown level "${b.tags.level}"`);
  }
  for (const id of [...Object.keys(tags.subjects), ...tags.ages.map((a) => a.id), ...shelves.map((s) => s.id), ...shop.events.map((e) => e.id)]) {
    if (!ID.test(id)) throw new Error(`the id "${id}" must be small letters and digits, with single hyphens between`);
  }
  const stems = plan(books, shop.events, languages, tidy(addresses));

  // Addresses: a file path such as en/book/x.html; its full address for search engines; a relative link between pages.
  const tail = (path) => path.replace(/(^|\/)index\.html$/, '$1').split('/').map(encodeURIComponent).join('/');
  const abs = (path) => base + tail(path);
  const rel = (from) => (to) => {
    const a = from.split('/').slice(0, -1); const b = to.split('/');
    let same = 0;
    while (same < a.length && same < b.length - 1 && a[same] === b[same]) same += 1;
    return tail('../'.repeat(a.length - same) + b.slice(same).join('/')) || './';
  };
  const at = {
    root: 'index.html', home: (l) => `${l}/index.html`, books: (l) => `${l}/books.html`, writers: (l) => `${l}/writers.html`, publishers: (l) => `${l}/publishers.html`,
    book: (b, l) => `${l}/book/${stems[`book/${b.id}`][l]}.html`, writer: (w, l) => `${l}/writer/${stems[`writer/${w.id}`][l]}.html`,
    publisher: (p, l) => `${l}/publisher/${stems[`publisher/${p.id}`][l]}.html`, subject: (id, l) => `${l}/subject/${id}.html`,
    age: (id, l) => `${l}/age/${id}.html`, shelf: (id, l) => `${l}/shelf/${id}.html`,
    events: (l) => `${l}/events.html`, event: (e, l) => `${l}/event/${stems[`event/${e.id}`][l]}.html`,
  };

  // What gathers books.
  const group = (list, item, b) => { if (!list.has(item.id)) list.set(item.id, { id: item.id, name: item.name, books: [] }); list.get(item.id).books.push(b); };
  const writers = new Map(); const publishers = new Map();
  for (const b of books) {
    for (const w of b.writers) group(writers, w, b);
    group(publishers, b.publisher, b);
  }
  const full = (list) => list.filter((x) => x.books.length);
  const subjects = full(Object.entries(tags.subjects).map(([id, name]) => ({ id, name, books: books.filter((b) => b.tags.subjects.includes(id)) })));
  const overlaps = (b, from, to) => b.tags.age && b.tags.age[0] <= to && b.tags.age[1] >= from;
  const ages = full(tags.ages.map((a) => ({ ...a, books: books.filter((b) => overlaps(b, a.from, a.to)) })));
  const onShelf = (b, q) => (!q.subjects || q.subjects.some((s) => b.tags.subjects.includes(s))) && (!q.levels || q.levels.includes(b.tags.level))
    && (!q.age || overlaps(b, q.age[0], q.age[1])) && (!q.maxPages || b.pages <= q.maxPages);
  const curated = full(shelves.map((s) => ({ ...s, books: books.filter((b) => onShelf(b, s.where)) })));

  // Events, in the order they happen, each with the books and writers it names. One that ended before today is over.
  const named = (e, what, list, id) => {
    const found = list.find((x) => x.id === id);
    if (!found) throw new Error(`event ${e.id} names the unknown ${what} "${id}"`);
    return found;
  };
  const events = shop.events.map((e, i) => {
    if (shop.events.findIndex((x) => x.id === e.id) !== i) throw new Error(`two events share the id ${e.id}`);
    if (!WHEN.test(e.start) || !WHEN.test(e.end) || e.end < e.start) throw new Error(`event ${e.id} needs a start and an end written like 2026-12-12T18:30, the end not before the start`);
    return { ...e, over: e.end.slice(0, 10) < today, books: (e.books ?? []).map((id) => named(e, 'book', books, id)), writers: (e.writers ?? []).map((id) => named(e, 'writer', [...writers.values()], id)) };
  }).sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  const coming = events.filter((e) => !e.over);
  const past = events.filter((e) => e.over).reverse();
  const eventsWith = (key, x) => events.filter((e) => e[key].some((y) => y.id === x.id));

  const shopId = `${base}#shop`;
  const shopName = (l) => say(shop.name, l);
  const who = (b, l, role) => b.writers.filter((w) => w.role === role).map((w) => say(w.name, l));
  const authors = (b, l) => who(b, l, 'author').join(', ');
  const sorted = (list, l, name) => [...list].sort((a, b) => name(a).localeCompare(name(b), l) || a.id.localeCompare(b.id));
  const byTitle = (list, l) => sorted(list, l, (b) => bookName(b, l));
  const newest = (list, since = '') => list.reduce((max, b) => (b.updated > max ? b.updated : max), since);
  const coverAlt = (b, l) => b.cover.alt?.[l] ?? SAY[l].coverAlt(bookName(b, l), authors(b, l));
  // A picture to show or to share: a book's cover, or an event's own picture.
  const cover = (b, l) => ({ path: b.cover.path, width: b.cover.width, height: b.cover.height, alt: coverAlt(b, l) });
  const eventPicture = (e, l) => ({ ...e.image, alt: say(e.image.alt, l) });
  const otherNames = (b, l) => [...languages.filter((x) => x !== l && b.title[x]).map((x) => ({ name: b.title[x], lang: x })),
    ...(b.otherNames ?? []).map((name) => ({ name, lang: 'bn-Latn' }))].filter((x) => x.name !== bookName(b, l));
  const ageBands = (b) => ages.filter((a) => a.books.includes(b));
  const shelvesOf = (b) => curated.filter((s) => s.books.includes(b));

  // Title and description lines.
  const titleLine = (l, main, extra, mark = '') => {
    const end = ` | ${clip(shopName(l), 24)}`;
    const whole = `${main}${mark} – ${extra}${end}`;
    return extra && len(whole) <= TITLE_MAX ? whole : `${clip(main, TITLE_MAX - len(mark) - len(end))}${mark}${end}`;
  };
  const closed = (text, l) => (/[.!?।…]$/.test(text) ? text : text + W[l].stop);
  const listLine = (l, lead, names, mark = '') => {
    const end = ` ${closed(`${shopName(l)} – ${say(shop.tagline, l)}`, l)}${mark}`;
    return clip(closed(clip(`${lead} – ${names.join(', ')}`, Math.max(40, LINE_MAX - len(end) - 1)), l) + end, LINE_MAX);
  };

  // Structured data.
  const crumbData = (crumbs) => ({ '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })) });
  const listData = (list, l) => ({ '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(at.book(b, l)), name: bookName(b, l) })) });
  const person = (w, l) => ({ '@type': 'Person', name: say(w.name, l), url: abs(at.writer(w, l)) });
  const house = (p, l) => ({ '@type': 'Organization', name: say(p.name, l), url: abs(at.publisher(p, l)) });
  const offer = (price, availability, url) => ({ '@type': 'Offer', price: String(price), priceCurrency: 'BDT', ...(availability && { availability: `https://schema.org/${availability}` }), url });
  const bookData = (b, l) => {
    const url = abs(at.book(b, l)); const image = abs(b.cover.path); const translators = b.writers.filter((w) => w.role === 'translator');
    return [{
      '@type': 'Book', '@id': `${url}#book`, name: bookName(b, l), alternateName: otherNames(b, l).map((x) => x.name), url, image,
      description: say(b.description, l), inLanguage: b.language, author: b.writers.filter((w) => w.role === 'author').map((w) => person(w, l)),
      ...(translators.length && { translator: translators.map((w) => person(w, l)) }),
      genre: b.tags.subjects.map((s) => say(tags.subjects[s], l)), ...(b.tags.age && { typicalAgeRange: b.tags.age.join('-') }),
      workExample: { '@type': 'Book', '@id': `${url}#edition`, isbn: b.isbn, bookFormat: `https://schema.org/${FORMAT[b.binding]}`, inLanguage: b.language, numberOfPages: b.pages, publisher: house(b.publisher, l) },
    }, {
      '@type': 'Product', '@id': `${url}#product`, name: bookName(b, l), description: say(b.description, l), image, sku: b.id, gtin13: b.isbn,
      offers: { ...offer(b.price, STOCK[b.stock], url), itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'BookStore', '@id': shopId, name: shopName(l), url: abs(at.home(l)) } },
    }];
  };
  const stamp = (local) => `${local}:00${shop.utcOffset}`;
  const postal = (l) => ({ '@type': 'PostalAddress', streetAddress: say(shop.address.street, l), addressLocality: say(shop.address.locality, l), postalCode: shop.address.postalCode, addressCountry: shop.address.country });
  const shopData = (l) => [{
    '@type': ['BookStore', 'LocalBusiness'], '@id': shopId, name: shopName(l), alternateName: languages.filter((x) => x !== l).map(shopName),
    description: say(shop.about, l), url: abs(at.home(l)), telephone: shop.phone.replace(/[^+\d]/g, ''), email: shop.email, currenciesAccepted: 'BDT',
    address: postal(l), geo: { '@type': 'GeoCoordinates', ...shop.geo }, ...(shop.mapUrl && { hasMap: shop.mapUrl }),
    openingHoursSpecification: shop.hours.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
    ...(social.length && { sameAs: social.map((x) => x.url) }),
  }, { '@type': 'WebSite', '@id': `${base}#site`, name: shopName(l), url: abs(at.home(l)), inLanguage: l }];
  // Nothing is said to be on offer for an event that is over or cancelled; its price stays.
  const eventData = (e, l) => {
    const url = abs(at.event(e, l)); const open = !e.over && !e.cancelled;
    return {
      '@type': 'Event', '@id': `${url}#event`, name: say(e.name, l), description: say(e.about, l), url, inLanguage: l, startDate: stamp(e.start), endDate: stamp(e.end),
      eventStatus: `https://schema.org/${e.cancelled ? 'EventCancelled' : 'EventScheduled'}`, eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', '@id': shopId, name: shopName(l), url: abs(at.home(l)), address: postal(l) },
      organizer: { '@type': 'BookStore', '@id': shopId, name: shopName(l), url: abs(at.home(l)) },
      ...(e.image && { image: abs(e.image.path) }),
      ...(e.price !== undefined && { offers: offer(e.price, open && (e.soldOut ? 'SoldOut' : 'InStock'), url) }),
      ...(e.books.length && { about: e.books.map((x) => ({ '@type': 'Book', '@id': `${abs(at.book(x, l))}#book`, name: bookName(x, l), url: abs(at.book(x, l)) })) }),
      ...(e.writers.length && { performer: e.writers.map((w) => person(w, l)) }),
    };
  };

  // Pieces of a page. "link" turns a file path into the address to put in a link on that page.
  const spanIn = (text, textLang, l) => (textLang === l ? esc(text) : `<span lang="${textLang}">${esc(text)}</span>`);
  const picture = (p, link, extra) => `<img src="${esc(link(p.path))}" width="${p.width}" height="${p.height}" alt="${esc(p.alt)}" ${extra}>`;
  const grid = (list, l, link) => `<ul class="grid">${list.map((b) => `<li><a href="${esc(link(at.book(b, l)))}">${picture(cover(b, l), link, 'loading="lazy" decoding="async"')}${esc(bookName(b, l))}</a><span>${esc(authors(b, l))}</span><span>${money(b.price, l)}</span></li>`).join('')}</ul>`;
  const chips = (list, l, link, path) => `<ul class="tags">${list.map((x) => `<li><a href="${esc(link(path(x.id, l)))}">${esc(say(x.name, l))}</a></li>`).join('')}</ul>`;
  const links = (list, l, link, path) => list.map((x) => `<a href="${esc(link(path(x, l)))}">${esc(say(x.name, l))}</a>`).join(', ');
  const row = (label, value) => (value ? `<dt>${esc(label)}</dt><dd>${value}</dd>` : '');
  const eventLinks = (list, l, link) => (list.length ? `
<h2>${esc(W[l].events)}</h2>
<ul class="rows">${list.map((e) => `<li><a href="${esc(link(at.event(e, l)))}">${esc(say(e.name, l))}</a> <span class="m">${esc(longDate(e.start.slice(0, 10), l))}</span></li>`).join('')}</ul>` : '');

  const bookMain = (b, l, link) => {
    const w = W[l]; const role = (r) => links(b.writers.filter((x) => x.role === r), l, link, at.writer);
    const target = buy && b.stock !== 'out' ? buy.replaceAll('{id}', encodeURIComponent(b.id)).replaceAll('{lang}', l) : '';
    const bands = ageBands(b); const on = shelvesOf(b); const stock = w[b.stock === 'order' ? 'onOrder' : b.stock];
    return `<article class="book"><div>${picture(cover(b, l), link, 'class="cover" fetchpriority="high"')}</div><div>
<h1>${esc(bookName(b, l))}</h1>
<p>${SAY[l].by(role('author'))}${role('translator') && `; ${SAY[l].translatedBy(role('translator'))}`}</p>
<p><span class="price">${money(b.price, l)}</span> · ${esc(stock)}</p>${target && `
<p><a class="buy" href="${esc(target)}">${esc(b.stock === 'order' ? w.order : w.buy)}</a></p>`}
<h2>${esc(w.about)}</h2>
<p>${esc(say(b.description, l))}</p>
<h2>${esc(w.details)}</h2>
<dl>${row(w.writer, role('author'))}${row(w.translator, role('translator'))}${row(w.publisher, links([b.publisher], l, link, at.publisher))}${row(w.isbn, esc(b.isbn))}${row(w.pages, num(b.pages, l))}${row(w.language, esc(w.languages[b.language]))}${row(w.binding, esc(w[b.binding]))}${row(w.size, `${num(b.size.width, l)} × ${num(b.size.height, l)} ${esc(w.mm)}`)}${row(w.price, money(b.price, l))}${row(w.stock, esc(stock))}${row(w.aka, otherNames(b, l).map((x) => spanIn(x.name, x.lang, l)).join(', '))}</dl>
<h2>${esc(w.forWhom)}</h2>
<dl>${row(w.age, b.tags.age && `${esc(SAY[l].ageSpan(num(b.tags.age[0], l), num(b.tags.age[1], l)))}: ${links(bands, l, link, (a, x) => at.age(a.id, x))}`)}${row(w.level, esc(say(tags.levels[b.tags.level], l)))}${row(w.subjects, links(b.tags.subjects.map((id) => ({ id, name: tags.subjects[id] })), l, link, (s, x) => at.subject(s.id, x)))}</dl>${on.length ? `
<h2>${esc(w.onShelves)}</h2>
${chips(on, l, link, at.shelf)}` : ''}${eventLinks(eventsWith('books', b), l, link)}
</div></article>`;
  };

  // What is told of an event's price: nothing when none is given. "Sold out" is said only while the event is to come.
  const ticket = (e, l) => (e.price === undefined ? '' : [e.price ? money(e.price, l) : W[l].free, ...(e.soldOut && !e.over && !e.cancelled ? [W[l].soldOut] : [])].join(' · '));
  const hours = (e, l) => `<time datetime="${stamp(e.start)}">${esc(clock(e.start.slice(11), l))}</time> – <time datetime="${stamp(e.end)}">${esc(clock(e.end.slice(11), l))}</time>`;
  const eventItem = (e, l, link) => {
    const w = W[l]; const cost = ticket(e, l);
    return `<li><h3><a href="${esc(link(at.event(e, l)))}">${esc(say(e.name, l))}</a></h3><p class="m">${esc(say(e.kind, l))}</p>
<p>${esc(longDate(e.start.slice(0, 10), l))}, ${hours(e, l)}</p>
<p>${esc(say(e.about, l))}</p>${e.cancelled ? `<p><strong>${esc(w.cancelled)}</strong></p>` : ''}${cost && `<p>${esc(e.price ? `${w.entry}: ${cost}` : cost)}</p>`}</li>`;
  };
  const eventRows = (list, l, link) => `<ul class="rows">${list.map((e) => eventItem(e, l, link)).join('\n')}</ul>`;
  const addressLine = (l) => `${say(shop.address.street, l)}, ${say(shop.address.locality, l)} ${num(shop.address.postalCode, l)}`;
  const eventMain = (e, l, link) => {
    const w = W[l]; const day = e.start.slice(0, 10); const note = e.cancelled ? w.cancelled : e.over ? w.tookPlace : '';
    return `<article>
<h1>${esc(say(e.name, l))}</h1>
<p class="m">${esc(say(e.kind, l))}</p>${note && `
<p><strong>${esc(note)}</strong></p>`}${e.image ? `
${picture(eventPicture(e, l), link, 'fetchpriority="high"')}` : ''}
<dl>${row(w.date, `<time datetime="${day}">${esc(longDate(day, l))}</time>`)}${row(w.time, hours(e, l))}${row(w.place, `<a href="${esc(link(at.home(l)))}">${esc(shopName(l))}</a>, ${esc(addressLine(l))}`)}${row(w.entry, esc(ticket(e, l)))}</dl>
<h2>${esc(w.aboutEvent)}</h2>
<p>${esc(say(e.about, l))}</p>${e.books.length ? `
<h2>${esc(w.books)}</h2>
${grid(e.books, l, link)}` : ''}${e.writers.length ? `
<h2>${esc(w.writers)}</h2>
<p>${links(e.writers, l, link, at.writer)}</p>` : ''}
<p><a href="${esc(link(at.events(l)))}">${esc(w.allEvents)}</a></p>
</article>`;
  };
  const fresh = [...books].sort((a, b) => b.added.localeCompare(a.added) || a.id.localeCompare(b.id)).slice(0, 6);
  const homeMain = (l, link) => {
    const w = W[l];
    return `<h1>${esc(shopName(l))}</h1>
<p><strong>${esc(say(shop.tagline, l))}</strong></p>
<p>${esc(say(shop.about, l))}</p>
<section><h2>${esc(w.fresh)}</h2>
${grid(fresh, l, link)}
<p><a href="${esc(link(at.books(l)))}">${esc(w.allBooks)}</a> (${esc(SAY[l].count(num(books.length, l)))})</p></section>
<section><h2>${esc(w.shelves)}</h2>
${chips(curated, l, link, at.shelf)}</section>
<section><h2>${esc(w.subjects)}</h2>
${chips(subjects, l, link, at.subject)}</section>
<section><h2>${esc(w.ages)}</h2>
${chips(ages, l, link, at.age)}</section>${events.length ? `
<section><h2>${esc(w.events)}</h2>${coming.length ? `
${eventRows(coming, l, link)}` : ''}
<p><a href="${esc(link(at.events(l)))}">${esc(w.allEvents)}</a></p></section>` : ''}
<section><h2>${esc(w.visit)}</h2>
<address>${esc(addressLine(l))}</address>${shop.mapUrl ? `
<p><a href="${esc(shop.mapUrl)}">${esc(w.map)}</a></p>` : ''}
<h3>${esc(w.hours)}</h3>
<ul>${shop.hours.map((h) => `<li>${esc(`${daysLine(h.days, l)}, ${clock(h.opens, l)} – ${clock(h.closes, l)}`)}</li>`).join('')}</ul>
<p>${esc(w.phone)}: <a href="tel:${esc(shop.phone.replace(/[^+\d]/g, ''))}">${esc(num(shop.phone, l))}</a> · ${esc(w.email)}: <a href="mailto:${esc(shop.email)}">${esc(shop.email)}</a></p>${social.length ? `
<h3>${esc(w.online)}</h3>
<ul class="tags">${social.map((x) => `<li><a rel="me" href="${esc(x.url)}">${esc(say(x.name, l))}</a></li>`).join('')}</ul>` : ''}</section>`;
  };

  // Every page to make. "head" gives a page's own title and description lines; "mark" is true when another
  // page would otherwise have the same line, and adds what tells the two apart.
  const entries = [];
  const entry = (paths, lastmod, make) => entries.push({ paths, lastmod, make });
  const perLang = (path) => Object.fromEntries(languages.map((l) => [l, path(l)]));
  const listing = (x, path, back, lead) => {
    const told = x.events ?? [];
    entry(perLang(path), newest([...x.books, ...told]), (l, mark) => {
      const list = byTitle(x.books, l); const name = say(x.name, l); const [backName, backPath] = back(l);
      const label = lead(l, name); const tie = mark ? ` (${x.id})` : '';
      return {
        title: titleLine(l, label, '', tie), description: listLine(l, label, list.map((b) => bookName(b, l)), tie),
        crumbs: [[W[l].home, at.home(l)], ...(backPath === at.home(l) ? [] : [[backName, backPath]]), [name, path(l)]], image: cover(list[0], l),
        data: [listData(list, l), ...(x.about ? [x.about(l)] : [])],
        main: (link) => `<h1>${esc(name)}</h1>
<p>${esc(x.description ? say(x.description, l) : label)} · ${esc(SAY[l].count(num(list.length, l)))}</p>
${grid(list, l, link)}${eventLinks(told, l, link)}
<p><a href="${esc(link(backPath))}">${esc(backName)}</a></p>`,
      };
    });
  };
  const directory = (path, word, lead, items, itemPath) => entry(perLang(path), newest(books, shop.updated), (l) => {
    const list = sorted(items, l, (x) => say(x.name, l));
    return {
      title: titleLine(l, W[l][word], ''), description: listLine(l, lead(l), list.map((x) => say(x.name, l))),
      crumbs: [[W[l].home, at.home(l)], [W[l][word], path(l)]], image: cover(byTitle(list[0].books, l)[0], l), data: [],
      main: (link) => `<h1>${esc(W[l][word])}</h1>
<ul class="rows">${list.map((x) => `<li><a href="${esc(link(itemPath(x, l)))}">${esc(say(x.name, l))}</a> <span class="m">${esc(SAY[l].count(num(x.books.length, l)))}</span></li>`).join('')}</ul>`,
    };
  });

  entry(perLang(at.home), newest([...books, ...events], shop.updated), (l) => ({
    title: clip(`${shopName(l)} – ${say(shop.tagline, l)}`, TITLE_MAX), description: clip(say(shop.about, l), LINE_MAX), crumbs: [], image: cover(fresh[0], l), data: shopData(l),
    main: (link) => homeMain(l, link),
  }));
  entry(perLang(at.books), newest(books, shop.updated), (l) => {
    const list = byTitle(books, l);
    return {
      title: titleLine(l, W[l].allBooks, ''), description: listLine(l, SAY[l].allBooks(shopName(l), num(list.length, l)), list.map((b) => bookName(b, l))),
      crumbs: [[W[l].home, at.home(l)], [W[l].books, at.books(l)]], image: cover(list[0], l), data: [listData(list, l)],
      main: (link) => `<h1>${esc(W[l].allBooks)}</h1>
<p>${esc(SAY[l].count(num(list.length, l)))}</p>
${grid(list, l, link)}`,
    };
  });
  directory(at.writers, 'writers', (l) => SAY[l].allWriters(shopName(l)), [...writers.values()], at.writer);
  directory(at.publishers, 'publishers', (l) => SAY[l].allPublishers(shopName(l)), [...publishers.values()], at.publisher);
  for (const b of books) {
    entry(perLang((l) => at.book(b, l)), newest(eventsWith('books', b), b.updated), (l, mark) => {
      const name = bookName(b, l); const line = b.searchLine?.[l]; const tie = mark ? ` ISBN ${b.isbn}` : '';
      const facts = SAY[l].facts(authors(b, l), W[l][b.binding], num(b.pages, l), money(b.price, l));
      return {
        title: titleLine(l, name, authors(b, l), mark ? ` (ISBN ${b.isbn})` : ''),
        description: clip(line ? clip(line, LINE_MAX - len(tie)) + tie : `${closed(clip(say(b.description, l), Math.max(40, LINE_MAX - len(facts) - len(tie) - 1)), l)} ${facts}${tie}`, LINE_MAX),
        crumbs: [[W[l].home, at.home(l)], [W[l].books, at.books(l)], [name, at.book(b, l)]], image: cover(b, l), data: bookData(b, l), type: 'book', isbn: b.isbn,
        main: (link) => bookMain(b, l, link),
      };
    });
  }
  for (const w of writers.values()) listing({ ...w, events: eventsWith('writers', w), about: (l) => person(w, l) }, (l) => at.writer(w, l), (l) => [W[l].writers, at.writers(l)], (l, name) => SAY[l].writer(name));
  for (const p of publishers.values()) listing({ ...p, about: (l) => house(p, l) }, (l) => at.publisher(p, l), (l) => [W[l].publishers, at.publishers(l)], (l, name) => SAY[l].publisher(name));
  for (const s of subjects) listing(s, (l) => at.subject(s.id, l), (l) => [W[l].home, at.home(l)], (l, name) => SAY[l].subject(name));
  for (const a of ages) listing(a, (l) => at.age(a.id, l), (l) => [W[l].home, at.home(l)], (l, name) => SAY[l].subject(name));
  for (const s of curated) listing(s, (l) => at.shelf(s.id, l), (l) => [W[l].home, at.home(l)], (l, name) => name);
  if (events.length) {
    entry(perLang(at.events), newest(events, shop.updated), (l) => {
      const w = W[l]; const list = [...coming, ...past];
      const part = (word, some, link) => (some.length ? `
<section><h2>${esc(w[word])}</h2>
${eventRows(some, l, link)}</section>` : '');
      return {
        title: titleLine(l, w.events, ''), description: listLine(l, SAY[l].allEvents(shopName(l)), list.map((e) => say(e.name, l))),
        crumbs: [[w.home, at.home(l)], [w.events, at.events(l)]], image: cover(fresh[0], l),
        data: [{ '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(at.event(e, l)), name: say(e.name, l) })) }],
        main: (link) => `<h1>${esc(w.events)}</h1>${part('coming', coming, link)}${part('past', past, link)}`,
      };
    });
  }
  for (const e of events) {
    entry(perLang((l) => at.event(e, l)), e.updated, (l, mark) => {
      const name = say(e.name, l); const day = e.start.slice(0, 10); const tie = mark ? ` (${e.id})` : '';
      return {
        title: titleLine(l, name, dayDate(day, l), tie),
        description: clip(`${SAY[l].event(say(e.kind, l), shopName(l), longDate(day, l), clock(e.start.slice(11), l))}${tie} ${say(e.about, l)}`, LINE_MAX),
        crumbs: [[W[l].home, at.home(l)], [W[l].events, at.events(l)], [name, at.event(e, l)]],
        image: e.image ? eventPicture(e, l) : cover(e.books[0] ?? fresh[0], l), data: [eventData(e, l)],
        main: (link) => eventMain(e, l, link),
      };
    });
  }

  // The whole page around its main part.
  const shell = ({ l, title, head, body }) => `<!doctype html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${head}
<style>${CSS}</style>
</head>
<body>
${body}
<footer><p>${esc(shopName(l))} · ${esc(addressLine(l))}</p></footer>
</body>
</html>
`;
  const alternatesOf = (e) => [...languages.map((l) => [l, abs(e.paths[l])]), ['x-default', abs(e.paths[fallback])]];
  const seoHead = ({ l, path, title, description, image, type = 'website', data, isbn }, e) => {
    const m = (key, value, attr = 'property') => `<meta ${attr}="${key}" content="${esc(value)}">`;
    return [
      m('description', description, 'name'), `<link rel="canonical" href="${esc(abs(path))}">`,
      ...alternatesOf(e).map(([code, url]) => `<link rel="alternate" hreflang="${code}" href="${esc(url)}">`),
      m('og:type', type), m('og:title', title), m('og:description', description), m('og:url', abs(path)), m('og:site_name', shopName(l)), m('og:locale', LOCALE[l]),
      ...languages.filter((x) => x !== l).map((x) => m('og:locale:alternate', LOCALE[x])),
      m('og:image', abs(image.path)), m('og:image:width', image.width), m('og:image:height', image.height), m('og:image:alt', image.alt),
      ...(isbn ? [m('book:isbn', isbn)] : []),
      m('twitter:card', 'summary', 'name'), m('twitter:title', title, 'name'), m('twitter:description', description, 'name'), m('twitter:image', abs(image.path), 'name'), m('twitter:image:alt', image.alt, 'name'),
      `<script type="application/ld+json">${scriptJson({ '@context': 'https://schema.org', '@graph': data })}</script>`,
    ].join('\n');
  };

  const made = entries.flatMap((e) => languages.map((l) => ({ e, l, page: e.make(l, false) })));
  const count = (key) => made.reduce((n, x) => n.set(`${x.l} ${x.page[key]}`, (n.get(`${x.l} ${x.page[key]}`) ?? 0) + 1), new Map());
  const titles = count('title'); const lines = count('description');
  const files = {};
  // The root page: plain files cannot answer by language, so it sends on to the fallback language at once and
  // shows a link to each language for anyone the browser does not send on.
  const names = [...new Set(fallbackFirst.map(shopName))].join(' · ');
  files[at.root] = shell({
    l: fallback, title: names,
    head: `<meta http-equiv="refresh" content="0; url=${esc(tail(at.home(fallback)))}">
<link rel="canonical" href="${esc(abs(at.home(fallback)))}">`,
    body: `<main>
<h1>${esc(names)}</h1>
<ul class="rows">${fallbackFirst.map((l) => `<li><a href="${esc(tail(at.home(l)))}" hreflang="${l}" lang="${l}">${esc(W[l].enter)}</a></li>`).join('')}</ul>
</main>`,
  });
  for (const { e, l, page } of made) {
    const path = e.paths[l]; const link = rel(path); const w = W[l];
    const p = titles.get(`${l} ${page.title}`) > 1 || lines.get(`${l} ${page.description}`) > 1 ? e.make(l, true) : page;
    const crumbs = p.crumbs.map(([name, to], i) => (i === p.crumbs.length - 1 ? `<li aria-current="page">${esc(name)}</li>` : `<li><a href="${esc(link(to))}">${esc(name)}</a></li>`)).join('');
    const others = languages.filter((x) => x !== l).map((x) => `<a rel="alternate" hreflang="${x}" lang="${x}" href="${esc(link(e.paths[x]))}">${esc(W[x].self)}</a>`).join('');
    files[path] = shell({
      l, title: p.title,
      head: seoHead({ l, path, title: p.title, description: p.description, image: p.image, type: p.type, isbn: p.isbn,
        data: [...p.data, ...(p.crumbs.length ? [crumbData(p.crumbs)] : [])] }, e),
      body: `<header><a class="shop" href="${esc(link(at.home(l)))}">${esc(shopName(l))}</a>
<nav aria-label="${esc(w.site)}"><a href="${esc(link(at.books(l)))}">${esc(w.books)}</a><a href="${esc(link(at.writers(l)))}">${esc(w.writers)}</a><a href="${esc(link(at.publishers(l)))}">${esc(w.publishers)}</a>${events.length ? `<a href="${esc(link(at.events(l)))}">${esc(w.events)}</a>` : ''}${others}</nav></header>${crumbs && `
<nav class="crumbs" aria-label="${esc(w.crumbs)}"><ol>${crumbs}</ol></nav>`}
<main>
${p.main(link)}
</main>`,
    });
  }
  const lost = fallbackFirst.map((l) => W[l].notFound).join(' · ');
  files['404.html'] = shell({
    l: fallback, title: lost, head: '<meta name="robots" content="noindex">',
    body: `<main>
<h1>${esc(lost)}</h1>
${fallbackFirst.map((l) => `<p lang="${l}">${esc(W[l].notFoundText)} <a href="${esc(abs(at.home(l)))}">${esc(shopName(l))}</a></p>`).join('\n')}
</main>`,
  });

  const mapped = entries.flatMap((e) => languages.map((l) => ({ path: e.paths[l], e })));
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${mapped.map(({ path, e }) => `<url><loc>${esc(abs(path))}</loc><lastmod>${e.lastmod}</lastmod>${alternatesOf(e).map(([code, url]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${esc(url)}"/>`).join('')}</url>`).join('\n')}
</urlset>
`;
  files['robots.txt'] = `User-agent: *\nAllow: /\n\nSitemap: ${base}sitemap.xml\n`;
  return files;
};
