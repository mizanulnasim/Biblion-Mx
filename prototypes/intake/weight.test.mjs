// node --test weight.test.mjs : a book's weight, said or typed, checked and summed. Every book here is made up.
import test from 'node:test'; import assert from 'node:assert/strict';
import { MIN_GRAMS, MAX_GRAMS, PAPER, COVER, BANGLA_NUMBERS, expectedWeight, parseWeight, checkWeight, parcelWeight } from './weight.js';

const grams = (text, lang) => parseWeight(text, lang)?.grams ?? null;
const each = (cases, lang) => { for (const [text, want] of cases) assert.equal(grams(text, lang), want, text); };

// Made-up books
const NOVEL = { id: 'n1', W: 140, H: 215, D: 18, pages: 300, binding: 'paper', paper: 'offset' }; // "Small Hours"
const HARD = { ...NOVEL, id: 'h1', binding: 'hard' };
const PICTURES = { id: 'p1', W: 210, H: 210, D: 4, pages: 24, binding: 'paper', paper: 'art' }; // "চাঁদের টুপি"

// ---- expectedWeight ----

test('expected: a 300-page offset paperback is about 340 g, inside honest bounds', () => {
  const e = expectedWeight(NOVEL);
  assert.equal(e.from, 'pages');
  assert.ok(e.grams > 320 && e.grams < 360, String(e.grams));
  assert.ok(e.low < e.grams && e.grams < e.high);
  assert.ok(e.low > 240 && e.high < 500, `${e.low} to ${e.high}`);
});

test('expected: the formula, by hand, for the usual figure', () => {
  const block = 0.140 * 0.215 * 150 * PAPER.offset.gsm[1] * 1.02;
  const cover = (2 * 0.140 + 0.018) * 0.215 * COVER.paper.gsm[1];
  assert.equal(expectedWeight(NOVEL).grams, Math.round(block + cover));
});

test('expected: a hard cover weighs more than a paper one', () => {
  const paper = expectedWeight(NOVEL), hard = expectedWeight(HARD);
  assert.ok(hard.grams > paper.grams + 80);
  assert.ok(hard.low > paper.low && hard.high > paper.high);
});

test('expected: paper kinds differ: newsprint lightest, art heaviest', () => {
  const of = (paper) => expectedWeight({ ...NOVEL, paper }).grams;
  assert.ok(of('newsprint') < of('offset') && of('offset') < of('art'));
});

test('expected: the less is known, the wider the bounds', () => {
  const width = (book) => { const e = expectedWeight(book); return e.high / e.low; };
  const { paper, ...noPaper } = NOVEL;
  const { binding, ...noBinding } = noPaper;
  assert.ok(width(noPaper) > width(NOVEL) * 1.5);
  assert.ok(width(noBinding) > width(noPaper));
  const known = expectedWeight(NOVEL), unknown = expectedWeight(noBinding);
  assert.ok(unknown.low <= known.low && unknown.high >= known.high);
});

test('expected: pages unknown, the thickness is used', () => {
  const { pages, ...thick } = NOVEL;
  const e = expectedWeight(thick);
  assert.equal(e.from, 'thickness');
  assert.ok(e.low < 340 && 340 < e.high, `${e.low} to ${e.high}`);
  const byHand = 0.140 * 0.215 * (18 - 2 * COVER.paper.mm[1]) * PAPER.offset.density[1] * 1000 + (2 * 0.140 + 0.018) * 0.215 * COVER.paper.gsm[1];
  assert.equal(e.grams, Math.round(byHand));
});

test('expected: pages known and D missing still gives a weight; pages win over D when both are known', () => {
  const { D, ...noD } = NOVEL;
  assert.equal(expectedWeight(noD).from, 'pages');
  assert.ok(Math.abs(expectedWeight(noD).grams - expectedWeight(NOVEL).grams) < 3);
  assert.equal(expectedWeight({ ...NOVEL, D: 60 }).from, 'pages');
});

test('expected: a thin book never comes out at nothing, even with a cover thicker than the book', () => {
  const e = expectedWeight({ W: 200, H: 200, D: 3, binding: 'hard' });
  assert.ok(e.low > 0 && e.low <= e.grams && e.grams <= e.high);
});

test('expected: null when there is too little to go on', () => {
  assert.equal(expectedWeight({ W: 140, H: 215 }), null);
  assert.equal(expectedWeight({ H: 215, pages: 300 }), null);
  assert.equal(expectedWeight({ W: 140, pages: 300 }), null);
  assert.equal(expectedWeight({}), null);
  assert.equal(expectedWeight(), null);
});

// ---- parseWeight: typed ----

test('typed: Latin digits, with and without a unit', () => {
  each([['340', 340], ['340 grams', 340], ['340g', 340], ['340 gm', 340], ['340 G', 340], [' 340 g. ', 340],
    ['1.2 kg', 1200], ['1.2kg', 1200], ['1.25 kilos', 1250], ['0.5 kg', 500], ['.5 kg', 500], ['1,200 g', 1200],
    ['1 kg 200 g', 1200], ['1 kg 200', 1200], ['2 kg 50 g', 2050], ['1 kg 5 g', 1005], ['340.4 g', 340], ['1.2', 1200]]);
});

test('typed: Bangla digits, with and without a unit', () => {
  each([['৩৪০', 340], ['৩৪০ গ্রাম', 340], ['৩৪০গ্রাম', 340], ['১.২ কেজি', 1200], ['১ কেজি ২০০ গ্রাম', 1200],
    ['১ কেজি ২০০', 1200], ['১,২০০ গ্রাম', 1200], ['০.৫ কেজি', 500], ['৩৪০ গ্রাম।', 340], ['২ কিলো', 2000]], 'bn');
});

// ---- parseWeight: spoken English ----

test('English: hundreds and thousands in full', () => {
  each([['three hundred forty', 340], ['three hundred and forty', 340], ['three hundred forty grams', 340],
    ['Three hundred and forty-two grams', 342], ['a hundred fifty', 150], ['one hundred', 100], ['nine hundred ninety nine', 999],
    ['one thousand two hundred', 1200], ['one thousand and fifty grams', 1050], ['twelve hundred', 1200],
    ['two thousand', 2000], ['eighty five', 85], ['fifteen grams', 15], ['ten thousand', 10000]]);
});

test('English: the short ways of saying a number', () => {
  each([['three forty', 340], ['three fourteen', 314], ['three forty two', 342], ['two fifty grams', 250], ['one twenty', 120],
    ['twelve fifty', 1250], ['three four zero', 340], ['three oh five', 305], ['3 4 0', 340], ['3:40', 340], ['3 40', 340]]);
});

test('English: kilos', () => {
  each([['one point two kilos', 1200], ['one point two five kilos', 1250], ['one point twenty five kg', 1250],
    ['zero point five kilos', 500], ['one point two', 1200], ['one kilo two hundred', 1200], ['one kilo two hundred grams', 1200],
    ['one kilo and two hundred grams', 1200], ['two kilograms', 2000], ['a kilo', 1000], ['half a kilo', 500],
    ['one and a half kilos', 1500], ['a kilo and a half', 1500], ['two and a quarter kilos', 2250], ['one kilo fifty', 1050]]);
});

// ---- parseWeight: spoken Bangla ----

test('Bangla: every number word from 5 to 99, alone and after a hundred', () => {
  assert.equal(BANGLA_NUMBERS.length, 100);
  const seen = new Set();
  BANGLA_NUMBERS.forEach((words, n) => {
    for (const word of words.split('|')) {
      assert.ok(!seen.has(word), `${word} twice`);
      seen.add(word);
      if (n >= MIN_GRAMS) assert.equal(grams(`${word} গ্রাম`, 'bn'), n, word);
      assert.equal(grams(`তিনশো ${word}`, 'bn'), 300 + n, word);
    }
  });
});

test('Bangla: the irregular words, one by one', () => {
  each([['উনিশ', 19], ['ঊনিশ', 19], ['কুড়ি', 20], ['পঁচিশ', 25], ['ঊনত্রিশ', 29], ['পঁয়ত্রিশ', 35], ['সাঁইত্রিশ', 37], ['ঊনচল্লিশ', 39],
    ['বিয়াল্লিশ', 42], ['তেতাল্লিশ', 43], ['চুয়াল্লিশ', 44], ['পঁয়তাল্লিশ', 45], ['ছেচল্লিশ', 46], ['ঊনপঞ্চাশ', 49], ['একান্ন', 51],
    ['তিপ্পান্ন', 53], ['ছাপ্পান্ন', 56], ['ঊনষাট', 59], ['একষট্টি', 61], ['ছেষট্টি', 66], ['ঊনসত্তর', 69], ['বাহাত্তর', 72],
    ['তিয়াত্তর', 73], ['পঁচাত্তর', 75], ['ছিয়াত্তর', 76], ['ঊনআশি', 79], ['বিরাশি', 82], ['চুরাশি', 84], ['ছিয়াশি', 86],
    ['ঊননব্বই', 89], ['একানব্বই', 91], ['ছিয়ানব্বই', 96], ['নিরানব্বই', 99]], 'bn');
});

test('Bangla: spellings without chandrabindu, and letters written in two parts', () => {
  each([['পাচ গ্রাম', 5], ['পচিশ', 25], ['পয়ত্রিশ', 35], ['সাইত্রিশ', 37], ['পাচশো', 500]], 'bn');
  assert.equal(grams('আড়াইশো গ্রাম'.normalize('NFD'), 'bn'), 250);
  assert.equal(grams('ছয়শো'.normalize('NFD'), 'bn'), 600);
  assert.equal(grams('দেড় কেজি'.normalize('NFC'), 'bn'), 1500);
});

test('Bangla: hundreds, joined and apart, and thousands', () => {
  each([['তিনশো চল্লিশ গ্রাম', 340], ['তিনশ চল্লিশ', 340], ['তিন শ চল্লিশ', 340], ['তিনশত চল্লিশ', 340], ['তিন শত চল্লিশ গ্রাম', 340],
    ['একশো', 100], ['একশ', 100], ['দুইশো', 200], ['দুশো', 200], ['দুশ', 200], ['চারশো পঞ্চাশ', 450], ['ছয়শো', 600], ['ছশো', 600],
    ['নয়শো', 900], ['নশো', 900], ['নশো নিরানব্বই', 999], ['বারোশো গ্রাম', 1200], ['পনেরোশো', 1500], ['এক হাজার', 1000],
    ['এক হাজার দুইশো', 1200], ['এক হাজার দুইশো পঞ্চাশ গ্রাম', 1250], ['দুই হাজার পঞ্চাশ', 2050], ['৩শো', 300], ['তিনশ’ চল্লিশ', 340],
    ['তিন চার শূন্য', 340]], 'bn');
});

test('Bangla: kilos', () => {
  each([['এক কেজি দুইশো', 1200], ['এক কেজি দুইশো গ্রাম', 1200], ['এক কেজি দুশো পঞ্চাশ গ্রাম', 1250], ['এক কেজি', 1000],
    ['দুই কেজি', 2000], ['দু কেজি', 2000], ['এক কেজি আর দুইশো গ্রাম', 1200], ['এক দশমিক দুই কেজি', 1200],
    ['এক পয়েন্ট দুই কেজি', 1200], ['এক পয়েন্ট দুই পাঁচ কেজি', 1250], ['এক কিলো পাঁচশো', 1500], ['এক কেজি পঞ্চাশ', 1050]], 'bn');
});

test('Bangla: the fraction words', () => {
  each([['দেড় কেজি', 1500], ['দেড়শো গ্রাম', 150], ['দেড় হাজার', 1500], ['দেড়হাজার', 1500], ['আড়াইশো গ্রাম', 250], ['আড়াই শ', 250],
    ['আড়াই কেজি', 2500], ['আড়াই হাজার', 2500], ['পৌনে এক কেজি', 750], ['পৌনে দুই কেজি', 1750], ['পৌনে তিনশো', 275],
    ['সোয়া কেজি', 1250], ['সোয়া এক কেজি', 1250], ['সোয়া দুই কেজি', 2250], ['সোয়াশো', 125], ['সোয়া তিনশো গ্রাম', 325],
    ['সাড়ে তিন কেজি', 3500], ['সাড়ে তিনশো', 350], ['সাড়ে তিনশো গ্রাম', 350], ['সাড়ে পাঁচশো', 550], ['আধা কেজি', 500],
    ['আধ কেজি', 500], ['হাফ কেজি', 500], ['এক কেজি আড়াইশো', 1250], ['এক কেজি সাড়ে তিনশো গ্রাম', 1350]], 'bn');
});

// ---- parseWeight: mixed, said back, refused ----

test('mixed languages and scripts, whatever the language named', () => {
  each([['৩৪০ grams', 340], ['340 গ্রাম', 340], ['three hundred forty গ্রাম', 340], ['তিনশো চল্লিশ grams', 340],
    ['1 কেজি 200 grams', 1200], ['দেড় kg', 1500], ['১.২ kg', 1200], ['এক kg দুইশো', 1200], ['3 শো 40', 340]], 'en');
  assert.equal(grams('three forty', 'bn'), 340);
  assert.equal(grams('তিনশো চল্লিশ', 'en'), 340);
});

test('a word or two around the number are let through', () => {
  each([['weight is 340 grams', 340], ["it's three forty", 340], ['ওজন তিনশো চল্লিশ গ্রাম', 340], ['ওজন হলো দেড় কেজি', 1500]]);
});

test('heard: the weight as understood, in the digits of the language', () => {
  assert.deepEqual(parseWeight('three fourteen', 'en'), { grams: 314, heard: '314 g' });
  assert.deepEqual(parseWeight('three fourteen'), { grams: 314, heard: '314 g' });
  assert.deepEqual(parseWeight('তিনশো চল্লিশ গ্রাম', 'bn'), { grams: 340, heard: '৩৪০ গ্রাম' });
  assert.deepEqual(parseWeight('দেড় কেজি', 'bn'), { grams: 1500, heard: '১৫০০ গ্রাম' });
  assert.deepEqual(parseWeight('one point two kilos', 'bn'), { grams: 1200, heard: '১২০০ গ্রাম' });
});

test('refused: out of range', () => {
  assert.equal(MIN_GRAMS, 5);
  assert.equal(MAX_GRAMS, 10000);
  each([['4', null], ['4 g', null], ['0', null], ['চার গ্রাম', null], ['three', null], ['তিন', null], ['0.004 kg', null],
    ['10001', null], ['10.5 kg', null], ['eleven kilos', null], ['এগারো কেজি', null], ['দশ হাজার এক', null], ['34000', null],
    ['5', 5], ['পাঁচ গ্রাম', 5], ['10000', 10000], ['10 kg', 10000], ['দশ কেজি', 10000]]);
});

test('refused: nonsense', () => {
  each([['', null], ['   ', null], ['grams', null], ['কেজি', null], ['kilo', null], ['hello', null], ['a book', null], ['বই', null],
    ['340 apples', null], ['340 টাকা', null], ['340 g 20', null], ['340 20', null], ['g 340', null], ['kg 2', null],
    ['three hundred hundred', null], ['hundred', null], ['শো', null], ['1.2.3 kg', null], ['340 g 1 kg', null],
    ['1 kg 1 kg', null], ['1 kg 1200 g', null], ['1.5 kg 200 g', null], ['one kilo two', null], ['এক কেজি দুই', null],
    ['সাড়ে', null], ['সাড়ে কেজি', null], ['point five', null], ['one point', null], ['three and', null], ['and', null],
    ['forty forty forty', null], ['তিনশো চারশো', null], ['a', null], ['three point two point one', null],
    [undefined, null], [null, null], [340, 340]]);
});

// ---- checkWeight ----

test('check: the true weight and a near mishearing pass', () => {
  const e = expectedWeight(NOVEL);
  assert.deepEqual(checkWeight(340, e), { verdict: 'ok', reason: 'fits' });
  assert.deepEqual(checkWeight(314, e), { verdict: 'ok', reason: 'fits' });
  assert.deepEqual(checkWeight(e.low, e), { verdict: 'ok', reason: 'fits' });
  assert.deepEqual(checkWeight(e.high, e), { verdict: 'ok', reason: 'fits' });
});

test('check: a digit lost or added is far off, and named', () => {
  const e = expectedWeight(NOVEL);
  assert.deepEqual(checkWeight(34, e), { verdict: 'far', reason: 'digit-lost' });
  assert.deepEqual(checkWeight(3400, e), { verdict: 'far', reason: 'digit-added' });
});

test('check: a digit lost or added is caught for every made-up book, however little is known', () => {
  const { paper, ...noPaper } = NOVEL;
  const { binding, ...noBinding } = noPaper;
  const { pages, ...byThickness } = NOVEL;
  for (const book of [NOVEL, HARD, PICTURES, noPaper, noBinding, byThickness]) {
    const e = expectedWeight(book);
    for (const real of [e.low, e.grams, e.high]) {
      assert.notEqual(checkWeight(real / 10, e).verdict, 'ok', `${book.id} ${real} / 10`);
      assert.notEqual(checkWeight(real * 10, e).verdict, 'ok', `${book.id} ${real} × 10`);
    }
    assert.equal(checkWeight(e.grams / 10, e).verdict, 'far');
    assert.equal(checkWeight(e.grams * 10, e).verdict, 'far');
  }
});

test('check: somewhat outside the bounds is asked again; twice outside is far', () => {
  const e = { grams: 340, low: 270, high: 480 };
  assert.deepEqual(checkWeight(200, e), { verdict: 'ask-again', reason: 'lighter' });
  assert.deepEqual(checkWeight(700, e), { verdict: 'ask-again', reason: 'heavier' });
  assert.deepEqual(checkWeight(120, e), { verdict: 'far', reason: 'lighter' });
  assert.deepEqual(checkWeight(1500, e), { verdict: 'far', reason: 'heavier' });
  assert.equal(checkWeight(260, e).verdict, 'ok');
  assert.equal(checkWeight(500, e).verdict, 'ok');
  assert.equal(checkWeight(250, e).verdict, 'ask-again');
  assert.equal(checkWeight(510, e).verdict, 'ask-again');
});

test('check: nothing to check against passes, and says so; no number does not pass', () => {
  assert.deepEqual(checkWeight(340, null), { verdict: 'ok', reason: 'no-estimate' });
  assert.deepEqual(checkWeight(340, expectedWeight({})), { verdict: 'ok', reason: 'no-estimate' });
  assert.deepEqual(checkWeight(NaN, expectedWeight(NOVEL)), { verdict: 'far', reason: 'not-a-weight' });
  assert.deepEqual(checkWeight(undefined, null), { verdict: 'far', reason: 'not-a-weight' });
  assert.deepEqual(checkWeight(0, null), { verdict: 'far', reason: 'not-a-weight' });
});

test('said, understood, checked: the whole way for one book', () => {
  const e = expectedWeight(NOVEL);
  assert.equal(checkWeight(parseWeight('তিনশো চল্লিশ গ্রাম', 'bn').grams, e).verdict, 'ok');
  assert.equal(checkWeight(parseWeight('three forty').grams, e).verdict, 'ok');
  assert.equal(checkWeight(parseWeight('thirty four').grams, e).verdict, 'far');
  assert.equal(checkWeight(parseWeight('চৌত্রিশ গ্রাম', 'bn').grams, e).verdict, 'far');
  assert.equal(checkWeight(parseWeight('3.4 kg').grams, e).verdict, 'far');
});

// ---- parcelWeight ----

const PACKING = [{ name: 'Small box', grams: 85 }, { name: 'Bubble wrap, 1 m', grams: 12, count: 2 }, { name: 'Label', grams: 1 }];

test('parcel: weighed books plus packing, exactly', () => {
  const p = parcelWeight([{ ...NOVEL, grams: 338 }, { ...PICTURES, grams: 96 }], PACKING);
  assert.deepEqual(p, { grams: 338 + 96 + 85 + 24 + 1, low: 544, high: 544, estimated: [], unknown: [] });
});

test('parcel: a book not weighed counts as foretold and is named', () => {
  const e = expectedWeight(NOVEL);
  const p = parcelWeight([NOVEL, { ...PICTURES, grams: 96 }], PACKING);
  assert.equal(p.grams, e.grams + 96 + 110);
  assert.equal(p.low, e.low + 96 + 110);
  assert.equal(p.high, e.high + 96 + 110);
  assert.deepEqual(p.estimated, ['n1']);
  assert.deepEqual(p.unknown, []);
});

test('parcel: a book neither weighed nor measured is named and left out of the sum', () => {
  const p = parcelWeight([{ id: 'x1' }, { ...NOVEL, grams: 338 }, { id: 'x2', grams: 0 }, { id: 'x3', grams: 99999, W: 100 }]);
  assert.equal(p.grams, 338);
  assert.deepEqual(p.estimated, []);
  assert.deepEqual(p.unknown, ['x1', 'x2', 'x3']);
});

test('parcel: a weight out of range is not trusted; the foretold one is used', () => {
  const p = parcelWeight([{ ...NOVEL, grams: 2 }]);
  assert.equal(p.grams, expectedWeight(NOVEL).grams);
  assert.deepEqual(p.estimated, ['n1']);
});

test('parcel: two copies are two entries; no books and no packing weigh nothing', () => {
  assert.equal(parcelWeight([{ ...NOVEL, grams: 338 }, { ...NOVEL, grams: 341 }]).grams, 679);
  assert.deepEqual(parcelWeight([]), { grams: 0, low: 0, high: 0, estimated: [], unknown: [] });
  assert.equal(parcelWeight([], PACKING).grams, 110);
});
