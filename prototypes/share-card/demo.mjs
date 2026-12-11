// Draws the share card of three made-up books in both languages, with the words that go with each share.
// The page must be served (modules do not load from a file): node shots.mjs does that, or serve prototypes/.
import { CARD, canvasMeasure, cardLayout, drawCard, shareText } from './share.js';

// Every book, person and address here is made up. The pictures are the mock-up's still and the scan drawn for it.
const BOOKS = [
  { id: 'b1001', title: { en: 'The Tea Stall at the End of the Lane', bn: 'গলির শেষের চায়ের দোকান' },
    address: { en: 'the-tea-stall-at-the-end-of-the-lane-b1001', bn: 'golir-shesher-chayer-dokan-b1001' },
    writers: [{ name: { en: 'Tanvir Ashraf Mridha', bn: 'তানভীর আশরাফ মৃধা' }, role: 'author' }],
    pictures: { still: '../website-mockup/src/stills/tea-stall-front.webp' } },
  { id: 'b1005', title: { en: 'The Lighthouse Keeper’s Almanac', bn: 'বাতিঘরের দিনপঞ্জি' },
    address: { en: 'the-lighthouse-keepers-almanac-b1005', bn: 'batighorer-dinponji-b1005' },
    writers: [{ name: { en: 'Elin Marovar', bn: 'এলিন মারোভার' }, role: 'author' }, { name: { en: 'Shafkat Reza Pavel', bn: 'শাফকাত রেজা পাভেল' }, role: 'translator' }],
    pictures: { cover: '../stills/in/lighthouse/front.png' } },
  { id: 'b1090', title: {
    en: 'A Short and Entirely Unreliable History of the Ferry Ghats, Tea Stalls and Borrowed Umbrellas of the Old Town',
    bn: 'পুরান শহরের খেয়াঘাট, চায়ের দোকান আর ধার করা ছাতার একটি সংক্ষিপ্ত ও সম্পূর্ণ অনির্ভরযোগ্য ইতিহাস' },
    address: { en: 'a-short-and-entirely-unreliable-history-b1090', bn: 'puran-shohorer-kheyaghat-b1090' },
    writers: [{ name: { en: 'Tahmid Rupsha Osmani', bn: 'তাহমিদ রূপসা ওসমানী' }, role: 'author' }],
    pictures: {} },
];
const KIND = { still: '3D still', cover: 'Flat cover', plain: 'No picture' };

const load = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error(`could not load ${src}`));
  img.src = src;
});
const add = (parent, tag, text, className) => {
  const el = parent.appendChild(document.createElement(tag));
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
};

// The canvas measures and draws with the page's fonts, so they must be there first.
await Promise.all(['400', '700'].map((weight) => document.fonts.load(`${weight} 40px "Noto Sans Bengali"`, 'ক')));

const cards = document.getElementById('cards');
for (const book of BOOKS) {
  const images = Object.fromEntries(await Promise.all(Object.entries(book.pictures).map(async ([key, src]) => [key, await load(src)])));
  const has = Object.fromEntries(Object.entries(images).map(([key, img]) => [key, { width: img.naturalWidth, height: img.naturalHeight }]));
  for (const lang of ['en', 'bn']) {
    const figure = add(cards, 'figure');
    const canvas = add(figure, 'canvas');
    Object.assign(canvas, CARD, { id: `card-${book.id}-${lang}` });
    const ctx = canvas.getContext('2d');
    const layout = cardLayout(book, lang, undefined, has, canvasMeasure(ctx));
    drawCard(ctx, layout, images);
    const share = shareText(book, lang);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', share.title);
    const caption = add(figure, 'figcaption');
    caption.lang = lang;
    add(caption, 'p', `${KIND[layout.kind]} · ${lang === 'bn' ? 'Bangla' : 'English'}`, 'kind').lang = 'en';
    add(caption, 'p', share.title).style.fontWeight = '700';
    for (const line of share.text.split('\n')) add(caption, 'p', line);
    add(caption, 'p', share.url, 'url');
  }
}
document.documentElement.dataset.ready = 'yes';
