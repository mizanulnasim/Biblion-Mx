// A made-up catalogue for the sample site: the books, writers, publishers, prices, ISBNs, address and events are
// all invented (the same made-up books as the website mock-up), and so are the phone number, the email address
// and the social pages, which are on the reserved example domain. Every ISBN has a wrong check digit on purpose,
// so that none can be a real book's. The "private" parts stand for what the shop knows but must never publish.

const W = (id, en, bn, role = 'author') => ({ id, name: { en, bn }, role });
const PUBLISHERS = {
  kak: { id: 'p1', name: { en: 'Kakchokkho Press', bn: 'কাকচক্ষু প্রকাশন' } },
  dui: { id: 'p2', name: { en: 'Dui Molat Books', bn: 'দুই মলাট' } },
  chil: { id: 'p3', name: { en: 'Chilekotha House', bn: 'চিলেকোঠা প্রকাশনী' } },
  ghu: { id: 'p4', name: { en: 'Ghuri Kids', bn: 'ঘুড়ি কিডস' } },
};

// The mock-up's picture for each front cover and each event picture, by the name it has in website-mockup/src/stills.
export const stills = { 'events/tea-stall-evening.webp': 'tea-stall-s1.webp' };

const book = (id, still, o) => {
  const cover = `covers/${still}.webp`;
  stills[cover] = `${still}-front.webp`;
  return { id, ...o, publisher: PUBLISHERS[o.publisher], cover: { path: cover, width: 1000, height: 1250 } };
};

export const books = [
  book('b1001', 'tea-stall', {
    title: { en: 'The Tea Stall at the End of the Lane', bn: 'গলির শেষের চায়ের দোকান' }, otherNames: ['Golir Shesher Chayer Dokan'],
    writers: [W('w01', 'Tanvir Ashraf Mridha', 'তানভীর আশরাফ মৃধা')], publisher: 'kak', isbn: '9789849001121',
    pages: 208, language: 'bn', binding: 'paperback', size: { width: 140, height: 210 }, price: 420, toOrder: true,
    description: {
      en: 'One winter, one lane in old Mirpur, and the tea stall where everybody’s story ends up sooner or later. A warm, funny first novel.',
      bn: 'এক শীতকাল, মিরপুরের এক পুরোনো গলি, আর একটা চায়ের দোকান। পাড়ার সবার গল্প শেষ পর্যন্ত সেখানেই এসে জমে। হাসি আর মায়ায় ভরা প্রথম উপন্যাস।',
    },
    searchLine: {
      en: 'A warm, funny first novel set at a tea stall in an old Mirpur lane, by Tanvir Ashraf Mridha. Paperback, 208 pages, in Bangla.',
      bn: 'মিরপুরের পুরোনো গলির এক চায়ের দোকান নিয়ে তানভীর আশরাফ মৃধার হাসি আর মায়ায় ভরা প্রথম উপন্যাস। পেপারব্যাক, ২০৮ পৃষ্ঠা।',
    },
    tags: { age: null, level: 'general', subjects: ['novels', 'dhaka'] }, added: '2026-12-08', updated: '2026-12-09',
    private: { costPrice: 281.4, supplier: 'Kakchokkho trade counter', stockCount: 14 },
  }),
  book('b1002', 'seventeen', {
    title: { en: 'Seventeen Ways to Say Evening', bn: 'সন্ধ্যা বলার সতেরো উপায়' }, otherNames: ['Sondhya Bolar Sotero Upay'],
    writers: [W('w02', 'Rudro Anwar', 'রুদ্র আনোয়ার')], publisher: 'dui', isbn: '9789849101371',
    pages: 96, language: 'bn', binding: 'paperback', size: { width: 128, height: 192 }, price: 250, toOrder: true,
    description: {
      en: 'Short poems about rooftops, load-shedding and the hour when the city changes its mind.',
      bn: 'ছাদ, লোডশেডিং আর শহরের সন্ধ্যা নামার সময়টা নিয়ে লেখা ছোট ছোট কবিতা।',
    },
    tags: { age: null, level: 'general', subjects: ['poetry', 'dhaka'] }, added: '2026-12-07', updated: '2026-12-07',
    private: { costPrice: 167.5, supplier: 'Dui Molat, direct', stockCount: 9 },
  }),
  book('b1003', 'night-train', {
    title: { en: 'Notes from a Night Train', bn: 'রাতের ট্রেনের নোট' }, otherNames: ['Rater Trainer Note'],
    writers: [W('w03', 'Sabbir Mahtab Joy', 'সাব্বির মাহতাব জয়')], publisher: 'chil', isbn: '9789849102743',
    pages: 184, language: 'bn', binding: 'hardcover', size: { width: 140, height: 210 }, price: 400, toOrder: true,
    description: {
      en: 'Twelve journeys across the country by the slowest trains, written in a notebook between stations.',
      bn: 'দেশের সবচেয়ে ধীর ট্রেনগুলোতে বারোটা যাত্রা। এক স্টেশন থেকে আরেক স্টেশনের ফাঁকে নোটবুকে লেখা।',
    },
    tags: { age: null, level: 'beginner', subjects: ['travel'] }, added: '2026-12-06', updated: '2026-12-10',
    private: { costPrice: 268, supplier: 'Chilekotha House, direct', stockCount: 2 },
  }),
  book('b1004', 'cat-stars', {
    title: { en: 'The Cat Who Counted Stars', bn: 'যে বিড়াল তারা গুনত' }, otherNames: ['Je Biral Tara Gunto'],
    writers: [W('w04', 'Rumana Haque Bithi', 'রুমানা হক বীথি')], publisher: 'ghu', isbn: '9789849003415',
    pages: 40, language: 'bn', binding: 'hardcover', size: { width: 200, height: 300 }, price: 300, toOrder: true,
    description: {
      en: 'Mini the cat cannot sleep until she has counted every star. A picture book for ages 3 to 7.',
      bn: 'সব তারা না গুনে মিনি বিড়ালের ঘুম আসে না। ৩ থেকে ৭ বছরের বাচ্চাদের জন্য ছবির বই।',
    },
    tags: { age: [3, 7], level: 'read-aloud', subjects: ['picture-books'] }, added: '2026-12-05', updated: '2026-12-05',
    private: { costPrice: 201, supplier: 'Ghuri Kids, direct', stockCount: 11 },
  }),
  book('b1005', 'lighthouse', {
    title: { en: 'The Lighthouse Keeper’s Almanac', bn: 'বাতিঘরের দিনপঞ্জি' }, otherNames: ['Batighorer Dinponji'],
    writers: [W('w05', 'Elin Marovar', 'এলিন মারোভার'), W('w06', 'Shafkat Reza Pavel', 'শাফকাত রেজা পাভেল', 'translator')],
    publisher: 'dui', isbn: '9789849105485',
    pages: 264, language: 'bn', binding: 'hardcover', size: { width: 140, height: 210 }, price: 550, toOrder: true,
    description: {
      en: 'A year on a small northern island, told month by month by the last keeper of its light. Translated into Bangla.',
      bn: 'উত্তরের এক ছোট দ্বীপে এক বছর। বাতিঘরের শেষ রক্ষক মাস ধরে ধরে সেই গল্প বলছেন। বাংলা অনুবাদ।',
    },
    tags: { age: null, level: 'general', subjects: ['novels', 'translations'] }, added: '2026-12-04', updated: '2026-12-04',
    private: { costPrice: 368.5, supplier: 'Dui Molat, direct', stockCount: 6 },
  }),
  book('b1006', 'nine-windows', {
    title: { en: 'A House with Nine Windows', bn: 'নয় জানালার বাড়ি' }, otherNames: ['Noy Janalar Bari'],
    writers: [W('w07', 'Shaila Parvin Dipa', 'শায়লা পারভীন দীপা')], publisher: 'chil', isbn: '9789849106857',
    pages: 312, language: 'bn', binding: 'hardcover', size: { width: 140, height: 210 }, price: 520, toOrder: true,
    description: {
      en: 'Three generations in one house, and what each of them sees from a different window.',
      bn: 'এক বাড়িতে তিন প্রজন্ম। প্রত্যেকে আলাদা জানালা দিয়ে আলাদা কিছু দেখে।',
    },
    tags: { age: null, level: 'general', subjects: ['novels', 'family'] }, added: '2026-12-03', updated: '2026-12-03',
    private: { costPrice: 348.4, supplier: 'Chilekotha House, direct', stockCount: 5 },
  }),
  book('b1007', 'last-bus', {
    title: { en: 'The Last Bus to Gabtoli', bn: 'গাবতলীর শেষ বাস' }, otherNames: ['Gabtolir Shesh Bus'],
    writers: [W('w08', 'Imran Kabir Sohag', 'ইমরান কবির সোহাগ')], publisher: 'kak', isbn: '9789849108226',
    pages: 176, language: 'bn', binding: 'hardcover', size: { width: 140, height: 210 }, price: 380, toOrder: false,
    description: {
      en: 'Nine strangers, one late bus and a night that will not end. Linked short stories.',
      bn: 'নয়জন অচেনা মানুষ, রাতের শেষ বাস, আর একটা রাত যেটা শেষই হতে চায় না। একসঙ্গে গাঁথা কয়েকটি ছোটগল্প।',
    },
    tags: { age: null, level: 'general', subjects: ['short-stories', 'dhaka'] }, added: '2026-11-20', updated: '2026-12-10',
    private: { costPrice: 254.6, supplier: 'Kakchokkho trade counter', stockCount: 0 },
  }),
  book('b1008', 'monsoon-ledger', {
    title: { en: 'Monsoon Ledger', bn: 'বর্ষার হিসাবখাতা' }, otherNames: ['Borshar Hisabkhata'],
    writers: [W('w09', 'Nusaiba Rahman Toma', 'নুসাইবা রহমান তমা')], publisher: 'dui', isbn: '9789849004573',
    pages: 240, language: 'en', binding: 'paperback', size: { width: 135, height: 203 }, price: 450, toOrder: true,
    description: {
      en: 'A young accountant returns to her family’s rice mill in the rainy season and finds the books do not add up. Written in English.',
      bn: 'বর্ষায় এক তরুণ হিসাবরক্ষক ফিরে আসে পরিবারের চালকলে। এসে দেখে হিসাব মিলছে না। ইংরেজিতে লেখা উপন্যাস।',
    },
    tags: { age: null, level: 'general', subjects: ['novels', 'family'] }, added: '2026-11-18', updated: '2026-11-18',
    private: { costPrice: 301.5, supplier: 'Dui Molat, direct', stockCount: 0 },
  }),
  book('b1009', 'letters', {
    title: { en: 'Letters Not Sent', bn: 'না-পাঠানো চিঠি' }, otherNames: ['Na-Pathano Chithi'],
    writers: [W('w10', 'Mehnaz Sultana Oishi', 'মেহনাজ সুলতানা ঐশী')], publisher: 'kak', isbn: '9789849110960',
    pages: 80, language: 'bn', binding: 'paperback', size: { width: 128, height: 192 }, price: 220, toOrder: true,
    description: {
      en: 'Forty poems written as letters to people who will never read them.',
      bn: 'চল্লিশটি কবিতা, চিঠির মতো করে লেখা। যাদের লেখা, তারা কোনোদিন পড়বে না।',
    },
    tags: { age: null, level: 'general', subjects: ['poetry'] }, added: '2026-11-15', updated: '2026-12-02',
    private: { costPrice: 147.4, supplier: 'Kakchokkho trade counter', stockCount: 3 },
  }),
  book('b1010', 'dhaka-wait', {
    title: { en: 'How Dhaka Learned to Wait', bn: 'ঢাকা যেভাবে অপেক্ষা করতে শিখল' }, otherNames: ['Dhaka Jebhabe Opekkha Korte Shikhlo'],
    writers: [W('w11', 'Zubair Hasnat Ripon', 'জুবায়ের হাসনাত রিপন')], publisher: 'dui', isbn: '9789849113701',
    pages: 336, language: 'bn', binding: 'hardcover', size: { width: 140, height: 210 }, price: 650, toOrder: true,
    description: {
      en: 'Queues, traffic signals and ferry ghats: a city’s history told through the places where it stands still.',
      bn: 'লাইন, সিগন্যাল আর ফেরিঘাট। শহরটা যেসব জায়গায় থেমে থাকে, সেখান থেকেই লেখা ঢাকার ইতিহাস।',
    },
    tags: { age: null, level: 'beginner', subjects: ['history', 'dhaka'] }, added: '2026-11-12', updated: '2026-11-12',
    private: { costPrice: 435.5, supplier: 'Dui Molat, direct', stockCount: 7 },
  }),
  book('b1011', 'paper-boat', {
    title: { en: 'Pipli and the Paper Boat', bn: 'পিপলি আর কাগজের নৌকা' }, otherNames: ['Pipli Ar Kagojer Nouka'],
    writers: [W('w12', 'Ashik Mostafa Rana', 'আশিক মোস্তফা রানা')], publisher: 'ghu', isbn: '9789849116443',
    pages: 36, language: 'bn', binding: 'hardcover', size: { width: 180, height: 270 }, price: 280, toOrder: true,
    description: {
      en: 'It rains for three days, the lane becomes a river, and Pipli sets sail. Ages 4 to 8.',
      bn: 'টানা তিন দিন বৃষ্টি। গলি হয়ে গেল নদী, আর পিপলি ভাসাল তার নৌকা। ৪ থেকে ৮ বছরের জন্য।',
    },
    tags: { age: [4, 8], level: 'read-aloud', subjects: ['picture-books'] }, added: '2026-11-10', updated: '2026-11-10',
    private: { costPrice: 187.6, supplier: 'Ghuri Kids, direct', stockCount: 8 },
  }),
  book('b1012', 'moon-rickshaw', {
    title: { en: 'Why the Moon Follows Our Rickshaw', bn: 'চাঁদ কেন আমাদের রিকশার পিছু নেয়' }, otherNames: ['Chand Keno Amader Rikshar Pichu Ney'],
    writers: [W('w13', 'Laboni Sarker Mou', 'লাবণী সরকার মৌ')], publisher: 'ghu', isbn: '9789849117815',
    pages: 44, language: 'bn', binding: 'hardcover', size: { width: 180, height: 270 }, price: 320, toOrder: true,
    description: {
      en: 'A bedtime question, and a grandfather’s seven different answers, one short chapter each. Ages 5 to 9.',
      bn: 'ঘুমের আগে একটা প্রশ্ন, আর দাদুর সাত রকম উত্তর। প্রতিটি উত্তর একটি ছোট অধ্যায়। ৫ থেকে ৯ বছরের জন্য।',
    },
    tags: { age: [5, 9], level: 'first-chapter', subjects: ['picture-books', 'family'] }, added: '2026-11-08', updated: '2026-12-01',
    private: { costPrice: 214.4, supplier: 'Ghuri Kids, direct', stockCount: 3 },
  }),
];

// The words a person may pick from when tagging a book at intake.
export const tags = {
  subjects: {
    novels: { en: 'Novels', bn: 'উপন্যাস' },
    'short-stories': { en: 'Short stories', bn: 'ছোটগল্প' },
    poetry: { en: 'Poetry', bn: 'কবিতা' },
    travel: { en: 'Travel', bn: 'ভ্রমণ' },
    history: { en: 'History', bn: 'ইতিহাস' },
    dhaka: { en: 'Dhaka', bn: 'ঢাকা' },
    family: { en: 'Family', bn: 'পরিবার' },
    translations: { en: 'Translations', bn: 'অনুবাদ' },
    'picture-books': { en: 'Picture books', bn: 'ছবির বই' },
    philosophy: { en: 'Philosophy', bn: 'দর্শন' },
  },
  levels: {
    'read-aloud': { en: 'To read aloud to a child', bn: 'বাচ্চাকে পড়ে শোনানোর জন্য' },
    'first-chapter': { en: 'First chapter book', bn: 'প্রথম অধ্যায়-ভাগ করা বই' },
    beginner: { en: 'Easy start for a new subject', bn: 'নতুন বিষয়ে সহজ শুরু' },
    general: { en: 'For any grown-up reader', bn: 'বড়দের সবার জন্য' },
  },
  ages: [
    { id: 'ages-3-5', from: 3, to: 5, name: { en: 'Ages 3 to 5', bn: '৩ থেকে ৫ বছর' } },
    { id: 'ages-6-8', from: 6, to: 8, name: { en: 'Ages 6 to 8', bn: '৬ থেকে ৮ বছর' } },
    { id: 'ages-9-12', from: 9, to: 12, name: { en: 'Ages 9 to 12', bn: '৯ থেকে ১২ বছর' } },
  ],
};

// Curated shelves are saved tag searches: a book is on the shelf when it matches every line of "where".
export const shelves = [
  { id: 'first-chapter-books', name: { en: 'First chapter books', bn: 'প্রথম অধ্যায়-ভাগ করা বই' },
    description: { en: 'Short chapters and many pictures, for a child who has just started reading alone.', bn: 'ছোট ছোট অধ্যায় আর অনেক ছবি। যে বাচ্চা সবে নিজে নিজে পড়তে শুরু করেছে, তার জন্য।' },
    where: { levels: ['first-chapter'] } },
  { id: 'bedtime-picture-books', name: { en: 'Picture books for bedtime, ages 3 to 6', bn: 'ঘুমের আগের ছবির বই, ৩ থেকে ৬ বছর' },
    description: { en: 'Picture books to read aloud to a child of three to six before sleep.', bn: 'তিন থেকে ছয় বছরের বাচ্চাকে ঘুমের আগে পড়ে শোনানোর ছবির বই।' },
    where: { subjects: ['picture-books'], age: [3, 6] } },
  { id: 'short-reads', name: { en: 'Short reads: under 100 pages', bn: 'ছোট বই: ১০০ পৃষ্ঠার কম' },
    description: { en: 'Books for grown-ups that can be finished in one evening.', bn: 'বড়দের বই, এক সন্ধ্যায় পড়ে শেষ করা যায়।' },
    where: { levels: ['general', 'beginner'], maxPages: 99 } },
  { id: 'dhaka-in-books', name: { en: 'Dhaka in books', bn: 'বইয়ের পাতায় ঢাকা' },
    description: { en: 'Novels, poems and history in which the city itself is a character.', bn: 'উপন্যাস, কবিতা আর ইতিহাস, যেখানে শহরটা নিজেই একটা চরিত্র।' },
    where: { subjects: ['dhaka'] } },
  { id: 'beginner-philosophy', name: { en: 'Philosophy for beginners', bn: 'নতুনদের জন্য দর্শন' },
    description: { en: 'An easy start in philosophy. No book in this sample matches, so no page is made for this shelf.', bn: 'দর্শনের সহজ শুরু। এই নমুনায় এমন বই নেই, তাই এই তাকের পাতা তৈরি হয় না।' },
    where: { subjects: ['philosophy'], levels: ['beginner'] } },
];

export const shop = {
  name: { en: 'Biblion', bn: 'বিবলিওন' },
  tagline: { en: 'Bookshop and café in Mirpur, Dhaka', bn: 'মিরপুর, ঢাকার বইয়ের দোকান ও ক্যাফে' },
  about: {
    en: 'Biblion is a neighbourhood bookshop in Mirpur, Dhaka. We keep the books we would read ourselves, make coffee beside them, and open the room upstairs for evenings of poetry, film and talk.',
    bn: 'বিবলিওন ঢাকার মিরপুরের পাড়ার বইয়ের দোকান। নিজেরা যে বই পড়তে চাই সেগুলোই রাখি, পাশে কফি বানাই, আর দোতলার ঘরে কবিতা, সিনেমা ও আড্ডার সন্ধ্যা হয়।',
  },
  address: {
    street: { en: 'House 1/2, Block A (Ja), Avenue 5, Section 6, Mirpur', bn: 'বাড়ি ১/২, ব্লক এ (জ), অ্যাভিনিউ ৫, সেকশন ৬, মিরপুর' },
    locality: { en: 'Dhaka', bn: 'ঢাকা' }, postalCode: '1216', country: 'BD',
  },
  geo: { latitude: 23.8069, longitude: 90.3687 },
  mapUrl: 'geo:23.8069,90.3687',
  phone: '+880 1700-000000',
  email: 'hello@biblion.example',
  utcOffset: '+06:00',
  hours: [
    { days: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'], opens: '10:00', closes: '21:00' },
    { days: ['Friday'], opens: '15:00', closes: '21:00' },
  ],
  // The shop's public pages elsewhere. The names are plain words, not brands.
  social: [
    { name: { en: 'Photo page', bn: 'ছবির পাতা' }, url: 'https://photos.example/biblion' },
    { name: { en: 'Video channel', bn: 'ভিডিও চ্যানেল' }, url: 'https://videos.example/biblion' },
    { name: { en: 'Community page', bn: 'কমিউনিটি পাতা' }, url: 'https://community.example/biblion' },
  ],
  // An event names the books and writers it involves by their ids. "price" is left out when no ticket price is
  // told (0 means free); "spelling" is the usual Latin spelling of the Bangla name, for the Bangla page's address.
  events: [
    { id: 'story-november', kind: { en: 'Story hour', bn: 'ছোটদের জন্য' }, name: { en: 'Stories for a Rainy Morning', bn: 'বৃষ্টির সকালের গল্প' },
      about: { en: 'An hour of stories read aloud for small children, starting with the cat who cannot sleep until she has counted every star.', bn: 'ছোটদের জন্য এক ঘণ্টা গল্প পড়ে শোনানো। শুরুতে সেই বিড়ালের গল্প, সব তারা না গুনে যার ঘুম আসে না।' },
      start: '2026-11-21T11:00', end: '2026-11-21T12:00', price: 0, books: ['b1004'], updated: '2026-11-10' },
    { id: 'film', kind: { en: 'Film night', bn: 'মুভি নাইট' }, name: { en: 'Winter Film Night', bn: 'শীতের রাতে সিনেমা' },
      about: { en: 'A classic on the big wall upstairs, with tea and a winter snack.', bn: 'দোতলার বড় দেয়ালে ক্লাসিক সিনেমা। সঙ্গে চা আর নাস্তা।' },
      start: '2026-12-12T18:30', end: '2026-12-12T21:00', price: 300, updated: '2026-12-01' },
    { id: 'poetry', kind: { en: 'Poetry evening', bn: 'কবিতার সন্ধ্যা' }, name: { en: 'New Poets on a Winter Evening', bn: 'শীতের সন্ধ্যায় নতুন কবিদের কবিতা' },
      spelling: 'Shiter Sondhyay Notun Kobider Kobita',
      about: { en: 'Rudro Anwar and Mehnaz Sultana Oishi read from their books, and four new poets read from their first notebooks.', bn: 'রুদ্র আনোয়ার ও মেহনাজ সুলতানা ঐশী নিজেদের বই থেকে পড়বেন। সঙ্গে চারজন নতুন কবি পড়বেন তাঁদের প্রথম খাতা থেকে।' },
      start: '2026-12-18T17:00', end: '2026-12-18T19:00', price: 0, books: ['b1002', 'b1009'], writers: ['w02', 'w10'], updated: '2026-12-02' },
    { id: 'launch', kind: { en: 'Book launch', bn: 'মোড়ক উন্মোচন' }, name: { en: 'An Evening at the Tea Stall', bn: 'চায়ের দোকানে এক সন্ধ্যা' },
      spelling: 'Chayer Dokane Ek Sondhya',
      about: { en: 'Tanvir Ashraf Mridha reads from his first novel, answers questions and signs copies. Tea is on the house.', bn: 'তানভীর আশরাফ মৃধা তাঁর প্রথম উপন্যাস থেকে পড়বেন, প্রশ্নের উত্তর দেবেন আর বইয়ে সই করবেন। চা আমাদের পক্ষ থেকে।' },
      start: '2026-12-26T16:00', end: '2026-12-26T18:00', price: 100, soldOut: true, books: ['b1001'], writers: ['w01'],
      image: { path: 'events/tea-stall-evening.webp', width: 1500, height: 1000, alt: { en: 'The novel lying open at its first chapter', bn: 'প্রথম অধ্যায়ে খোলা উপন্যাসটি' } },
      updated: '2026-12-09' },
    { id: 'story', kind: { en: 'Story hour', bn: 'ছোটদের জন্য' }, name: { en: 'Stories for Small Listeners', bn: 'ছোটদের গল্পের আসর' },
      about: { en: 'An hour of stories read aloud for children of four to eight, with a paper boat to fold at the end.', bn: 'চার থেকে আট বছরের বাচ্চাদের জন্য এক ঘণ্টা গল্প পড়ে শোনানো। শেষে সবাই মিলে কাগজের নৌকা বানানো।' },
      start: '2027-01-16T11:00', end: '2027-01-16T12:00', books: ['b1011'], updated: '2026-12-03' },
  ],
  updated: '2026-12-10',
  private: { ownerPhone: '+880 1800-000000', paymentNumber: '01700-000000', seatsLeft: { film: 6 } },
};
