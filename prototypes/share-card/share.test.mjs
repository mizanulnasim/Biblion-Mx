// node --test share.test.mjs : the share card's layout, the share words, the page's tags and the settings' rules,
// with a made-up measure in place of a browser's and a context that only writes down what it is asked to draw.
import test from 'node:test'; import assert from 'node:assert/strict';
import { CARD, DEFAULTS, LIMITS, cardLayout, cleanSettings, drawCard, metaTags, shareText } from './share.js';

// Every letter is 0.55 of the font size wide.
const measure = (text, font) => [...text].length * Number(/(\d+)px/.exec(font)[1]) * 0.55;

const book = (over = {}) => ({
  id: 'b1', title: { en: 'Kite Season', bn: 'ঘুড়ির মৌসুম' }, address: { en: 'kite-season-b1', bn: 'ghurir-mousum-b1' },
  writers: [{ id: 'w1', name: { en: 'Pola Dighi', bn: 'পলা দীঘি' }, role: 'author' }, { id: 'w2', name: { en: 'Tin Pata', bn: 'তিন পাতা' }, role: 'translator' }],
  ...over,
});
const LONG = {
  en: 'A Short and Entirely Unreliable History of the Ferry Ghats, Tea Stalls and Borrowed Umbrellas of the Old Town, Told by Those Who Were Not There',
  bn: 'পুরান শহরের খেয়াঘাট, চায়ের দোকান আর ধার করা ছাতার একটি সংক্ষিপ্ত ও সম্পূর্ণ অনির্ভরযোগ্য ইতিহাস, যাঁরা সেখানে ছিলেন না তাঁদের মুখে শোনা',
};
const STILL = { still: { width: 1000, height: 1250 }, cover: { width: 1402, height: 2101 } };
const COVER = { cover: { width: 1402, height: 2101 } };
const CASES = { still: STILL, cover: COVER, plain: {} };
const LANGS = ['en', 'bn'];

const texts = (layout) => layout.items.filter((i) => i.type === 'text');
const lay = (b, lang, has, settings) => cardLayout(b, lang, settings, has, measure);
const words = (text) => text.split(/\s+/);

// Everything drawn is inside the card, every line fits its column, and no text sits on another or on the picture.
const sound = (layout) => {
  const right = CARD.width - 64, left = layout.kind === 'plain' ? 24 : 504;
  let foot = 0;
  for (const item of layout.items) {
    if (item.type === 'text') {
      assert.ok(item.x >= left, 'text starts on the picture');
      for (const line of item.lines) assert.ok(item.x + measure(line, item.font) <= right, `"${line}" runs past the edge`);
      const top = item.y - item.size, bottom = item.y + (item.lines.length - 1) * item.lineHeight + item.size * 0.45;
      assert.ok(top >= foot, 'two texts overlap');
      assert.ok(top >= 0 && bottom <= CARD.height, 'text leaves the card');
      foot = bottom;
    } else {
      assert.ok(item.x >= 0 && item.y >= 0 && item.x + item.w <= CARD.width && item.y + item.h <= CARD.height, `${item.type} leaves the card`);
    }
  }
};

test('the card uses the 3D still, else the flat cover, else no picture', () => {
  for (const lang of LANGS) for (const [kind, has] of Object.entries(CASES)) {
    const layout = lay(book(), lang, has);
    assert.equal(layout.kind, kind);
    assert.deepEqual([layout.width, layout.height, layout.lang], [1200, 630, lang]);
    assert.deepEqual(layout.items.filter((i) => i.type === 'image').map((i) => i.image), kind === 'plain' ? [] : [kind]);
    sound(layout);
  }
  assert.equal(lay(book(), 'en', undefined).kind, 'plain');
});

test('the card carries the title, the writer and the shop name in the language asked for', () => {
  for (const lang of LANGS) for (const has of Object.values(CASES)) {
    const b = book();
    assert.deepEqual(texts(lay(b, lang, has)).map((t) => t.lines.join(' ')), [b.title[lang], b.writers[0].name[lang], DEFAULTS.shopName[lang]]);
  }
  assert.equal(texts(lay(book({ title: { bn: 'ঘুড়ির মৌসুম' } }), 'en', {}))[0].lines[0], 'ঘুড়ির মৌসুম');
  assert.equal(lay(book(), 'fr', {}).lang, 'en');
});

test('the still fills its panel without being stretched, and the cover is shown whole', () => {
  const still = lay(book(), 'en', STILL).items.find((i) => i.type === 'image');
  assert.deepEqual(still.source, { x: 0, y: 0, w: 1000, h: 1250 });
  assert.deepEqual([still.x, still.y, still.w, still.h], [0, 0, 504, 630]);
  const wide = lay(book(), 'en', { still: { width: 1500, height: 1000 } }).items.find((i) => i.type === 'image');
  assert.ok(Math.abs(wide.source.w / wide.source.h - 504 / 630) < 1e-9);
  assert.deepEqual([wide.source.x, wide.source.y, wide.source.h], [350, 0, 1000]);
  const cover = lay(book(), 'en', COVER).items.find((i) => i.type === 'image');
  assert.deepEqual(cover.source, { x: 0, y: 0, w: 1402, h: 2101 });
  assert.ok(Math.abs(cover.w / cover.h - 1402 / 2101) < 0.005);
  assert.ok(cover.x >= 64 && cover.y >= 64 && cover.x + cover.w <= 504 - 64 && cover.y + cover.h <= 630 - 64);
});

test('a short title is set at the largest size on one line', () => {
  for (const [kind, size] of [['still', 64], ['plain', 84]]) {
    const [title] = texts(lay(book(), 'en', CASES[kind]));
    assert.deepEqual([title.size, title.lines], [size, ['Kite Season']]);
  }
});

test('a longer title shrinks before it takes a third line', () => {
  const b = book({ title: { en: 'The Tea Stall at the End of the Lane', bn: 'গলির শেষের চায়ের দোকান' } });
  const [en] = texts(lay(b, 'en', STILL));
  assert.deepEqual([en.size, en.lines], [48, ['The Tea Stall at the', 'End of the Lane']]);
  const [plain] = texts(lay(b, 'en', {}));
  assert.deepEqual([plain.size, plain.lines], [84, ['The Tea Stall at the', 'End of the Lane']]);
  sound(lay(b, 'bn', STILL));
});

test('a very long title is at most three lines of whole words and ends with an ellipsis', () => {
  for (const lang of LANGS) for (const has of Object.values(CASES)) {
    const layout = lay(book({ title: LONG }), lang, has);
    const [title] = texts(layout);
    assert.equal(title.lines.length, 3);
    assert.equal(title.size, has === CASES.plain ? 50 : 42);
    assert.ok(title.lines[2].endsWith('…'));
    const shown = words(title.lines.join(' ').slice(0, -1));
    assert.deepEqual(shown, words(LONG[lang]).slice(0, shown.length), 'a word was split or changed');
    assert.ok(shown.length < words(LONG[lang]).length);
    sound(layout);
  }
});

test('a Bangla word wider than the column is kept whole and the text made smaller', () => {
  const word = 'অনির্ভরযোগ্যতা'.repeat(4);
  const layout = lay(book({ title: { bn: `${word} ইতিহাস` } }), 'bn', STILL);
  const [title] = texts(layout);
  assert.deepEqual(title.lines, [word, 'ইতিহাস']);
  assert.ok(title.size < 42);
  sound(layout);
});

test('Bangla lines are taller than English ones', () => {
  const [en] = texts(lay(book(), 'en', STILL)), [bn] = texts(lay(book(), 'bn', STILL));
  assert.ok(bn.lineHeight / bn.size > en.lineHeight / en.size);
});

test('a book with no writer has no writer line and no empty gap', () => {
  for (const lang of LANGS) for (const has of Object.values(CASES)) {
    for (const writers of [undefined, []]) {
      const layout = lay(book({ writers }), lang, has);
      assert.deepEqual(texts(layout).map((t) => t.lines.join(' ')), [book().title[lang], DEFAULTS.shopName[lang]]);
      sound(layout);
    }
  }
  assert.equal(shareText(book({ writers: [] }), 'en').title, 'Kite Season');
  assert.equal(metaTags(book({ writers: [] }), 'bn').find(([k]) => k === 'og:title')[1], 'ঘুড়ির মৌসুম');
});

test('the writer line names the authors, or whoever is named when there is no author', () => {
  const two = book({ writers: [{ name: { en: 'Pola Dighi' } }, { name: { en: 'Rui Katla' }, role: 'author' }, { name: { en: 'Tin Pata' }, role: 'translator' }] });
  assert.equal(texts(lay(two, 'en', {}))[1].lines.join(' '), 'Pola Dighi, Rui Katla');
  assert.equal(shareText(book({ writers: [{ name: { en: 'Tin Pata' }, role: 'translator' }] }), 'en').title, 'Kite Season – Tin Pata');
});

test('many writers are cut to two lines', () => {
  const writers = Array.from({ length: 12 }, (_, i) => ({ name: { en: `Writer Number${i}`, bn: `লেখক নম্বর${i}` } }));
  for (const lang of LANGS) {
    const layout = lay(book({ writers }), lang, STILL);
    const line = texts(layout)[1];
    assert.equal(line.lines.length, 2);
    assert.ok(line.lines[1].endsWith('…'));
    sound(layout);
  }
});

test('drawCard draws the items in order with the pictures it was given', () => {
  const record = () => {
    const calls = [], state = {};
    const ctx = new Proxy(state, { get: (t, k) => (k in t ? t[k] : (...args) => calls.push([k, ...args, ...(k === 'fillText' ? [t.font, t.fillStyle] : k === 'fillRect' ? [t.fillStyle] : k === 'drawImage' ? [t.shadowBlur ?? 0] : [])])) });
    return { ctx, calls };
  };
  for (const lang of LANGS) for (const [kind, has] of Object.entries(CASES)) {
    const layout = lay(book(), lang, has), { ctx, calls } = record(), images = { still: { name: 'still' }, cover: { name: 'cover' } };
    drawCard(ctx, layout, images);
    const drawn = calls.filter(([k]) => ['fillRect', 'drawImage', 'fillText'].includes(k));
    const wanted = layout.items.flatMap((i) => (i.type === 'rect' ? [['fillRect', i.x, i.y, i.w, i.h, i.fill]]
      : i.type === 'image' ? [['drawImage', images[i.image], i.source.x, i.source.y, i.source.w, i.source.h, i.x, i.y, i.w, i.h, i.shadow?.blur ?? 0]]
        : i.lines.map((line, n) => ['fillText', line, i.x, i.y + n * i.lineHeight, i.font, i.fill])));
    assert.deepEqual(drawn, wanted);
    assert.deepEqual(drawn[0], ['fillRect', 0, 0, 1200, 630, '#f1ede3']);
    assert.equal(calls.filter(([k]) => k === 'save').length, calls.filter(([k]) => k === 'restore').length);
    assert.equal(drawn.filter(([k]) => k === 'drawImage').length, kind === 'plain' ? 0 : 1);
  }
});

test('the share words are the title and writer, the passage with the link words, and the page link', () => {
  assert.deepEqual(shareText(book(), 'en'), {
    title: 'Kite Season – Pola Dighi',
    text: `${DEFAULTS.passage.en}\n${DEFAULTS.linkText.en}`,
    url: 'https://biblion.example/en/book/kite-season-b1.html',
  });
  const settings = { siteUrl: 'https://books.example/shop', passage: { bn: 'দোকানে আসুন।' }, linkText: { bn: 'বইটি দেখুন' } };
  assert.deepEqual(shareText(book(), 'bn', settings), {
    title: 'ঘুড়ির মৌসুম – পলা দীঘি', text: 'দোকানে আসুন।\nবইটি দেখুন', url: 'https://books.example/shop/bn/book/ghurir-mousum-b1.html',
  });
  assert.equal(shareText(book(), 'en', settings).text, `${DEFAULTS.passage.en}\n${DEFAULTS.linkText.en}`);
});

test('a book without a plain Latin address is refused', () => {
  for (const address of [undefined, {}, { en: 'Kite Season' }, { en: '../admin' }, { en: 'ঘুড়ি' }, { en: 'a"onload="x' }]) {
    assert.throws(() => shareText(book({ address }), 'en'), /Latin address/);
    assert.throws(() => metaTags(book({ address }), 'en'), /Latin address/);
  }
});

test('the page tags point to the card picture and the page, in both languages', () => {
  for (const lang of LANGS) {
    const tags = metaTags(book(), lang), get = (key) => tags.find(([k]) => k === key)[1];
    const stem = book().address[lang], title = `${book().title[lang]} – ${book().writers[0].name[lang]}`;
    assert.equal(new Set(tags.map(([k]) => k)).size, tags.length);
    assert.ok(tags.every(([k, v]) => typeof k === 'string' && typeof v === 'string' && v.length > 0));
    assert.equal(get('og:image'), `https://biblion.example/cards/${lang}/${stem}.png`);
    assert.equal(get('twitter:image'), get('og:image'));
    assert.deepEqual([get('og:image:width'), get('og:image:height'), get('twitter:card')], ['1200', '630', 'summary_large_image']);
    assert.equal(get('og:url'), `https://biblion.example/${lang}/book/${stem}.html`);
    assert.deepEqual([get('og:title'), get('twitter:title')], [title, title]);
    assert.deepEqual([get('og:description'), get('twitter:description')], [DEFAULTS.passage[lang], DEFAULTS.passage[lang]]);
    assert.equal(get('og:site_name'), DEFAULTS.shopName[lang]);
    assert.equal(get('og:image:alt'), `${title} | ${DEFAULTS.shopName[lang]}`);
  }
});

test('missing or wrong settings fall back to the defaults', () => {
  for (const input of [undefined, null, 'x', 7, [], {}, { siteUrl: 5, passage: 'text', linkText: { en: 9, bn: null }, shopName: { en: '   ', bn: '<b></b>' } }]) {
    assert.deepEqual(cleanSettings(input), DEFAULTS);
  }
});

test('the site address must be a plain https address', () => {
  for (const bad of ['http://biblion.example/', 'javascript:alert(1)', 'ftp://biblion.example', 'biblion.example', '//biblion.example', '', 'https://user:pass@biblion.example/', ['https://a.example/']]) {
    assert.equal(cleanSettings({ siteUrl: bad }).siteUrl, DEFAULTS.siteUrl, String(bad));
  }
  assert.equal(cleanSettings({ siteUrl: 'https://books.example' }).siteUrl, 'https://books.example/');
  assert.equal(cleanSettings({ siteUrl: 'https://Books.Example/shop//?a=1#top' }).siteUrl, 'https://books.example/shop/');
  assert.equal(cleanSettings({ siteUrl: 'https://books.example/"><script>' }).siteUrl, 'https://books.example/%22%3E%3Cscript%3E/');
});

test('markup, control characters and direction overrides are taken out of the words', () => {
  const s = cleanSettings({
    passage: { en: 'Order <b>now</b><script>alert(1)</script>\n\nat  the\tshop <img src=x onerror=y> 2 > 1', bn: 'দোকানে‮ আসুন\u0000।' },
    linkText: { en: '<a href="https://bad.example">See</a> the book', bn: 'ক্‌ষ ও র‍্য দেখুন' },
  });
  assert.equal(s.passage.en, 'Order now alert(1) at the shop 2 1');
  assert.equal(s.passage.bn, 'দোকানে আসুন ।');
  assert.equal(s.linkText.en, 'See the book');
  assert.equal(s.linkText.bn, 'ক্‌ষ ও র‍্য দেখুন', 'the joiners Bangla needs are kept');
  for (const value of Object.values(s).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v)))) assert.doesNotMatch(value, /[<>]/);
});

test('long words are cut to the limit between letters, never inside one', () => {
  const s = cleanSettings({ passage: { en: 'word '.repeat(200), bn: 'স্ত্রী'.repeat(500) }, linkText: { en: 'x'.repeat(500), bn: '👩‍👧'.repeat(100) }, shopName: { en: 'B'.repeat(99) } });
  assert.equal(s.passage.en.length, LIMITS.passage - 1);
  assert.equal(s.passage.bn, 'স্ত্রী'.repeat(LIMITS.passage));
  assert.equal(s.linkText.en.length, LIMITS.linkText);
  assert.equal(s.linkText.bn, '👩‍👧'.repeat(LIMITS.linkText));
  assert.equal(s.shopName.en.length, LIMITS.shopName);
});

test('cleaned settings reach the card, the share words and the tags', () => {
  const settings = { siteUrl: 'http://evil.example/', shopName: { en: '<i>Biblion</i> Books' }, passage: { en: '<p>Come in.</p>' }, linkText: { en: 'Look <here>' } };
  assert.equal(texts(lay(book(), 'en', {}, settings)).at(-1).lines[0], 'Biblion Books');
  assert.deepEqual(shareText(book(), 'en', settings), { title: 'Kite Season – Pola Dighi', text: 'Come in.\nLook', url: 'https://biblion.example/en/book/kite-season-b1.html' });
  const tags = Object.fromEntries(metaTags(book(), 'en', settings));
  assert.deepEqual([tags['og:site_name'], tags['og:description'], tags['og:image']], ['Biblion Books', 'Come in.', 'https://biblion.example/cards/en/kite-season-b1.png']);
});
