// A book's weight at intake. The kitchen scale stands beside the light box; the person says the number (English or
// Bangla) or types it. Plain code, no model, no library.
//
//   expectedWeight(book)          the weight foretold from size, pages and paper, with an honest low and high
//   parseWeight(text, lang)       what was said or typed, as grams
//   checkWeight(grams, expected)  whether the number fits the book, so that a misheard number is asked again
//   parcelWeight(books, packing)  a parcel: the books' weights plus the packing; names the books not yet weighed
//
// A book is { id, W, H, D, pages, binding, paper, grams }: sizes in mm (W and H of the cover, D the thickness),
// binding 'paper' or 'hard', paper 'offset', 'newsprint' or 'art', grams the weight from the scale. Every part may
// be missing; a book without `grams` is "weight missing" and is still saved.
//
// A plain script (no import or export) so that the confirm page can use it when opened straight from a folder; it
// gives globalThis.BiblionWeight, and weight.js hands the same things on to the modules.
globalThis.BiblionWeight = (() => {
  const MIN_GRAMS = 5; // lighter than any book that is sold
  const MAX_GRAMS = 10000; // heavier than a kitchen scale takes

  // Paper, each as [low, usual, high]: gsm is the weight of one square metre of a leaf (used when the pages are
  // known); density in g/cm³ is that of the closed block (used when only the thickness is known). Assumed, not
  // measured in the shop: to be put right from the first hundred books weighed.
  const PAPER = {
    offset: { gsm: [55, 70, 90], density: [0.65, 0.78, 0.92] },
    newsprint: { gsm: [42, 48, 55], density: [0.55, 0.63, 0.72] },
    art: { gsm: [90, 115, 150], density: [1.0, 1.15, 1.3] },
  };
  // Paper not known: anything from thin newsprint to heavy art paper, most likely offset.
  const ANY_PAPER = { gsm: [42, 70, 150], density: [0.55, 0.78, 1.3] };

  // Covers, each as [low, usual, high]: gsm is the weight of one square metre of the cover (card with its film; or
  // board with cloth, pasted endpapers and perhaps a jacket); mm is the thickness of one cover, listed thickest
  // first because a thicker cover leaves a thinner, lighter block.
  const COVER = {
    paper: { gsm: [200, 250, 320], mm: [0.4, 0.3, 0.2] },
    hard: { gsm: [1300, 1700, 2300], mm: [3.5, 2.5, 1.5] },
  };
  const ANY_COVER = { gsm: [200, 950, 2300], mm: [3.5, 1, 0.2] };

  const LEAF_MM = 0.1; // a leaf's thickness, only to guess the spine's width when D is missing
  const UNCOUNTED = [1, 1.02, 1.08]; // leaves the page count leaves out: endpapers, plates, unnumbered pages
  const D_ERROR = [-1.5, 0, 1.5]; // mm by which a measured thickness may be out
  const THINNEST_BLOCK = 0.3; // mm

  // weight = block + cover
  //   block, pages known:    W × H × (pages / 2) leaves × gsm
  //   block, pages unknown:  W × H × (D − two covers) × density
  //   cover:                 (2 × W + spine) × H × cover gsm
  // Left out, and inside the bounds: glue, thread, a hard cover standing 3 mm proud of its block, damp.
  // The low figure takes every part at its lowest and the high at its highest, so little known gives wide bounds.
  // Null when W or H is missing, or both pages and D.
  function expectedWeight({ W, H, D, pages, binding, paper } = {}) {
    const byPages = pages > 0;
    if (!(W > 0 && H > 0) || !(byPages || D > 0)) return null;
    const leaf = PAPER[paper] ?? ANY_PAPER, cover = COVER[binding] ?? ANY_COVER;
    const spine = D > 0 ? D : pages / 2 * LEAF_MM;
    const at = (k) => {
      const face = W * H / 1e6; // m²
      const block = byPages
        ? face * pages / 2 * leaf.gsm[k] * UNCOUNTED[k]
        : face * Math.max(D + D_ERROR[k] - 2 * cover.mm[k], THINNEST_BLOCK) * leaf.density[k] * 1000;
      return block + (2 * W + spine) * H / 1e6 * cover.gsm[k];
    };
    return { grams: Math.round(at(1)), low: Math.floor(at(0)), high: Math.ceil(at(2)), from: byPages ? 'pages' : 'thickness' };
  }

  // ---- What was said or typed ----

  // Bangla numbers 0 to 99, each its own word; other spellings after "|". Chandrabindu is dropped and ঊ read as উ
  // before a word is looked up, so পাচ, পচিশ and উনিশ are found too.
  const BANGLA_NUMBERS = [
    'শূন্য', 'এক', 'দুই|দু', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়',
    'দশ', 'এগারো|এগার', 'বারো|বার', 'তেরো|তের', 'চৌদ্দ|চোদ্দ', 'পনেরো|পনের', 'ষোলো|ষোল', 'সতেরো|সতের', 'আঠারো|আঠার', 'উনিশ',
    'বিশ|কুড়ি', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আটাশ', 'ঊনত্রিশ|ঊনতিরিশ',
    'ত্রিশ|তিরিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'ঊনচল্লিশ',
    'চল্লিশ', 'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'ঊনপঞ্চাশ',
    'পঞ্চাশ', 'একান্ন', 'বায়ান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'ঊনষাট',
    'ষাট', 'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'ঊনসত্তর',
    'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'ঊনআশি|ঊনাশি',
    'আশি', 'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'ঊননব্বই',
    'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই',
  ];
  const ENGLISH_TO_19 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const ENGLISH_TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

  // One spelling for every way a text may arrive: composed or decomposed letters, Bangla or Latin digits, "1,200",
  // "3:40" (how a recogniser may write "three forty"), "340g", a full stop at the end.
  const clean = (text) => String(text).normalize('NFC').toLowerCase()
    .replace(/[০-৯]/g, (d) => d.charCodeAt(0) - 0x09e6)
    .replace(/['’ʼ‌‍ঁ]/g, '')
    .replace(/ঊ/g, 'উ')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d):(?=\d\d(?!\d))/g, '$1')
    .replace(/[^\p{L}\p{M}\d.]+/gu, ' ')
    .replace(/(^|\D)\.(?=\d)/g, '$1 0.')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/(\d)(?=\p{L})/gu, '$1 ')
    .replace(/([\p{L}\p{M}])(?=\d)/gu, '$1 ')
    .trim();

  const HUNDRED = { t: 'mult', v: 100 }, THOUSAND = { t: 'mult', v: 1000 };
  const WORDS = new Map();
  const put = (words, token) => { for (const word of words.split('|')) WORDS.set(clean(word), token); };
  const number = (v, more) => ({ t: 'num', v, s: String(v), ...more });

  BANGLA_NUMBERS.forEach((words, v) => put(words, number(v)));
  ENGLISH_TO_19.forEach((word, v) => put(word, number(v, { ones: v >= 1 && v <= 9 })));
  ENGLISH_TENS.forEach((word, k) => put(word, number(20 + 10 * k, { tens: true })));
  put('oh', number(0));
  put('hundred|শো|শ|শত', HUNDRED);
  put('thousand|হাজার', THOUSAND);
  put('g|gm|gms|gram|grams|gramme|grammes|গ্রাম|গ্রা', { t: 'unit', v: 1 });
  put('kg|kgs|kilo|kilos|kilogram|kilograms|kilogramme|kilogrammes|কেজি|কিলো|কিলোগ্রাম', { t: 'unit', v: 1000 });
  put('point|দশমিক|পয়েন্ট', { t: 'point' });
  put('and|ও|আর|এবং', { t: 'and' });
  put('a', { t: 'a' });
  // Fractions. With `v` alone the word is a number by itself; with `add` it changes the number after it, and `v`
  // is then what it means with no number after it (সোয়া কেজি is one and a quarter kilos).
  put('দেড়', { t: 'frac', v: 1.5 });
  put('আড়াই', { t: 'frac', v: 2.5 });
  put('আধা|আধ|হাফ', { t: 'frac', v: 0.5 });
  put('সাড়ে', { t: 'frac', add: 0.5 });
  put('সোয়া|সওয়া', { t: 'frac', add: 0.25, v: 1.25 });
  put('পৌনে', { t: 'frac', add: -0.25, v: 0.75 });
  put('half', { t: 'frac', v: 0.5, after: true });
  put('quarter', { t: 'frac', v: 0.25, after: true });
  put('weight|is|it|its|ওজন|হলো|হল', { t: 'filler' });

  // Bangla joins the hundred, and sometimes the thousand, to its number: তিনশো, দুশো, ছশো, নশো, আড়াইশো, দেড়হাজার.
  const JOINED = [['হাজার', THOUSAND], ['শো', HUNDRED], ['শত', HUNDRED], ['শ', HUNDRED]].map(([end, mult]) => [clean(end), mult]);
  const SHORT = new Map([['ছ', number(6)], ['ন', number(9)]]);

  // The words as tokens, or null when one of them is not known.
  function tokens(text) {
    const out = [];
    for (const word of clean(text).split(' ')) {
      const known = WORDS.get(word);
      if (known) {
        if (known.t !== 'filler') out.push(known);
      } else if (/^\d+(\.\d+)?$/.test(word)) {
        out.push({ t: 'num', v: Number(word), s: word });
      } else {
        const [end, mult] = JOINED.find(([e]) => word.endsWith(e) && word.length > e.length) ?? [];
        const stem = end && word.slice(0, -end.length);
        const head = stem && (WORDS.get(stem) ?? SHORT.get(stem));
        if (!head || (head.t !== 'num' && head.t !== 'frac')) return null;
        out.push(head, mult);
      }
    }
    return out;
  }

  const startsNumber = (token) => ['num', 'frac', 'a'].includes(token?.t);
  const afterAnd = (toks, i) => (toks[i]?.t === 'and' && startsNumber(toks[i + 1]) ? i + 1 : i);

  // Numbers said one after another with no "hundred" between them. "forty two" is 42; "three four zero" is 340, digit
  // by digit; "three forty" and "three fourteen" are 340 and 314, the first number being the hundreds. `s` keeps the
  // digits as said, for use after "point".
  function run(toks, i) {
    const said = [];
    for (; toks[i]?.t === 'num'; i++) {
      const last = said[said.length - 1];
      if (last?.tens && toks[i].ones) said[said.length - 1] = number(last.v + toks[i].v);
      else said.push(toks[i]);
    }
    const [a, b] = said;
    let v;
    if (said.length === 1) v = a.v;
    else if (said.length > 1 && said.every((n) => n.s.length === 1)) v = Number(said.map((n) => n.s).join(''));
    else if (said.length === 2 && Number.isInteger(a.v) && a.v >= 1 && a.v <= 99 && b.s.length === 2 && b.v >= 10) v = a.v * 100 + b.v;
    else return null;
    return { v, s: said.map((n) => n.s).join(''), i };
  }

  // "and a half", "and a quarter"
  function andFraction(toks, i) {
    if (toks[i]?.t !== 'and') return null;
    const j = toks[i + 1]?.t === 'a' ? i + 2 : i + 1;
    return toks[j]?.after ? { v: toks[j].v, i: j + 1 } : null;
  }

  // The number before any "hundred", "thousand" or unit: a fraction word, "a", or a run, with "point ..." or
  // "and a half" after it.
  function lead(toks, i) {
    const first = toks[i];
    if (first?.t === 'frac') {
      i++;
      if (first.add === undefined) return { v: first.v, i: toks[i]?.t === 'a' ? i + 1 : i };
      if (toks[i]?.t !== 'num') return first.v === undefined ? null : { v: first.v, i };
      const n = run(toks, i);
      return n && Number.isInteger(n.v) ? { v: n.v + first.add, i: n.i } : null;
    }
    if (first?.t === 'a') return ['mult', 'unit'].includes(toks[i + 1]?.t) ? { v: 1, i: i + 1 } : null;
    const n = run(toks, i);
    if (!n) return null;
    let { v } = n;
    i = n.i;
    if (toks[i]?.t === 'point') {
      const digits = run(toks, i + 1);
      if (!digits || !Number.isInteger(v)) return null;
      v = Number(`${v}.${digits.s}`);
      i = digits.i;
    }
    const part = andFraction(toks, i);
    return part ? { v: v + part.v, i: part.i } : { v, i };
  }

  // [n hundred] [n]: "three hundred and forty", তিনশো চল্লিশ, সাড়ে তিনশো (350), বারোশো (1200)
  function hundreds(toks, i) {
    const head = lead(toks, i);
    if (!head || toks[head.i] !== HUNDRED) return head;
    if (!(head.v < 100)) return null;
    const j = afterAnd(toks, head.i + 1);
    if (toks[j]?.t !== 'num') return { v: head.v * 100, i: head.i + 1 };
    const rest = run(toks, j);
    return rest && Number.isInteger(rest.v) && rest.v < 100 ? { v: head.v * 100 + rest.v, i: rest.i } : null;
  }

  // [n thousand] [hundreds]: "one thousand two hundred", দেড় হাজার, এক হাজার দুইশো পঞ্চাশ
  function quantity(toks, i) {
    const head = hundreds(toks, i);
    if (!head || toks[head.i] !== THOUSAND) return head;
    const j = afterAnd(toks, head.i + 1);
    if (!startsNumber(toks[j])) return { v: head.v * 1000, i: head.i + 1 };
    const rest = hundreds(toks, j);
    return rest && rest.v < 1000 ? { v: head.v * 1000 + rest.v, i: rest.i } : null;
  }

  const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

  // What was said or typed, as { grams, heard }, or null when it is not a weight between MIN_GRAMS and MAX_GRAMS.
  // `heard` is the weight as understood, in the digits of `lang` ('en' or 'bn'), to show and to say back; the
  // words themselves are understood in both languages whatever `lang` is, also mixed ("৩৪০ grams").
  // Forms: a number, then perhaps a unit; kilos, then perhaps grams ("1 kg 200", এক কেজি দুইশো). With no unit a
  // whole number is grams, and a number with a fraction under 10 is kilos ("1.2", "one point two").
  // After kilos, a bare number under 10 is refused: "one kilo two" may mean 1002 g or 1.2 kg.
  function parseWeight(text, lang = 'en') {
    const toks = tokens(text);
    const first = toks && quantity(toks, 0);
    if (!first) return null;
    let { v, i } = first;
    let unit = toks[i]?.t === 'unit' ? toks[i++].v : null;
    if (unit === 1000 && i < toks.length) {
      const part = andFraction(toks, i);
      if (part) {
        v += part.v;
        i = part.i;
      } else {
        const rest = quantity(toks, afterAnd(toks, i));
        if (!rest || !Number.isInteger(v) || !Number.isInteger(rest.v) || rest.v >= 1000) return null;
        i = rest.i;
        const inGrams = toks[i]?.t === 'unit' && toks[i].v === 1;
        if (inGrams) i++;
        else if (rest.v < 10) return null;
        v = v * 1000 + rest.v;
        unit = 1;
      }
    }
    if (i !== toks.length) return null;
    unit ??= !Number.isInteger(v) && v < 10 ? 1000 : 1;
    const grams = Math.round(v * unit);
    if (!(grams >= MIN_GRAMS && grams <= MAX_GRAMS)) return null;
    const heard = lang === 'bn' ? `${String(grams).replace(/\d/g, (d) => BANGLA_DIGITS[d])} গ্রাম` : `${grams} g`;
    return { grams, heard };
  }

  // ---- Does the number fit the book? ----

  const SLACK = 1.05; // the bounds are estimates themselves: 5% beyond them still passes
  const FAR = 2; // more than twice beyond a bound cannot be this book

  // { verdict, reason }.
  //   'ok'         'fits': within the bounds; 'no-estimate': nothing to check against
  //   'ask-again'  outside the bounds, yet within twice: an odd book or a misheard number; ask once more
  //   'far'        more than twice outside: not this book's weight as heard
  // The reason for 'ask-again' and 'far' is 'digit-lost' when ten times the number would fit (340 heard as 34),
  // 'digit-added' when a tenth would (340 heard as 3400), otherwise 'lighter' or 'heavier'; 'not-a-weight' for
  // anything that is not a number above zero. A wrong digit that stays inside the bounds (340 heard as 314) passes:
  // the bounds cannot tell such numbers apart, the confirm card can.
  function checkWeight(grams, expected) {
    if (!(grams > 0)) return { verdict: 'far', reason: 'not-a-weight' };
    if (!expected) return { verdict: 'ok', reason: 'no-estimate' };
    const { low, high } = expected;
    if (grams >= low / SLACK && grams <= high * SLACK) return { verdict: 'ok', reason: 'fits' };
    const fits = (g) => g >= low && g <= high;
    const light = grams < low;
    const reason = fits(grams * 10) ? 'digit-lost' : fits(grams / 10) ? 'digit-added' : light ? 'lighter' : 'heavier';
    return { verdict: grams < low / FAR || grams > high * FAR ? 'far' : 'ask-again', reason };
  }

  // ---- A parcel ----

  const weighed = (grams) => grams >= MIN_GRAMS && grams <= MAX_GRAMS;

  // The parcel's weight: every book (one entry for each copy) plus the packing chosen from the settings list, given
  // as [{ name, grams, count }] with count 1 when left out.
  // { grams, low, high, estimated, unknown }: a weighed book counts as it is; a book not weighed counts as foretold,
  // widens low and high, and its id is in `estimated`; a book that is neither weighed nor measured is in `unknown`
  // and is NOT in the sum, so the parcel's weight is known only when `unknown` is empty.
  function parcelWeight(books, packing = []) {
    const sum = { grams: 0, low: 0, high: 0, estimated: [], unknown: [] };
    const add = (grams, low = grams, high = grams) => { sum.grams += grams; sum.low += low; sum.high += high; };
    for (const book of books) {
      const foretold = weighed(book.grams) ? null : expectedWeight(book);
      if (weighed(book.grams)) add(book.grams);
      else if (foretold) { add(foretold.grams, foretold.low, foretold.high); sum.estimated.push(book.id); }
      else sum.unknown.push(book.id);
    }
    for (const { grams, count = 1 } of packing) add(grams * count);
    return sum;
  }

  return { MIN_GRAMS, MAX_GRAMS, PAPER, COVER, expectedWeight, BANGLA_NUMBERS, parseWeight, checkWeight, parcelWeight };
})();
