// ---------- Examples for the owner to choose from: sets of books in one picture, and ways to look inside ----------
const X = __EXAMPLES__;
const SETS = [
  { id: 'rain', en: 'Rain and rivers', bn: 'বৃষ্টি আর নদী', pic: 'set-scatter', phone: 'set-grid-phone', bg: '#efe4d6', price: 1890,
    books: ['paper-boat', 'ferry-ghat', 'monsoon-ledger', 'lighthouse', 'small-rivers'],
    den: 'Five books with water in them: songs from a ferry ghat, a monsoon ledger, a paper boat, a lighthouse keeper’s year and a map of small rivers.',
    dbn: 'পাঁচটি বই, সবগুলোতেই জল: খেয়াঘাটের গান, বর্ষার হিসাবখাতা, কাগজের নৌকা, বাতিঘরের এক বছর আর ছোট নদীর মানচিত্র।' },
  { id: 'city', en: 'City nights', bn: 'শহরের রাত', pic: 'set-city', bg: '#f2e2d9', price: 1750,
    books: ['night-train', 'last-bus', 'nine-windows', 'dhaka-wait'],
    den: 'Four books for reading late: a night train, the last bus to Gabtoli, a house with nine windows and a city that learned to wait.',
    dbn: 'রাত জেগে পড়ার চারটি বই: রাতের ট্রেন, গাবতলীর শেষ বাস, নয় জানালার বাড়ি আর অপেক্ষা করতে শেখা এক শহর।' },
  { id: 'bed', en: 'Bedtime stories', bn: 'ঘুমের আগের গল্প', pic: 'set-bedtime', bg: '#e8e3ee', price: 810,
    books: ['moon-rickshaw', 'cat-stars', 'paper-boat'],
    den: 'Three picture books to read aloud before the lights go out.',
    dbn: 'বাতি নেভানোর আগে জোরে পড়ে শোনানোর তিনটি ছবির বই।' },
];
const oneByOne = (st) => st.books.reduce((a, id) => a + book(id).price, 0);
const XBAR = [['sets', 'The sets', 'সেটের তালিকা'], ['set', 'One set', 'একটি সেট'], ['arr', 'Ways to lay out', 'সাজানোর উপায়'], ['look?f=a', 'Look inside: A', 'ভেতরে দেখা: ক'], ['look?f=b', 'B', 'খ'], ['look?f=c', 'C', 'গ'], ['look?f=d', 'D', 'ঘ']];
const xnote = (en, bn) => { const here = location.hash.replace(/^#\/x\//, ''); return `<nav class="cats x-tabs" aria-label="${t('Examples', 'নমুনা')}">${XBAR.map(([k, a, b]) => `<a class="chip${here === k || (k === 'look?f=a' && here === 'look') ? ' on' : ''}" href="#/x/${k}">${t(a, b)}</a>`).join('')}</nav><p class="x-note">${t('Example', 'নমুনা')} · ${t(en, bn)}</p>`; };
const setPic = (st) => `<picture>${st.phone ? `<source media="(max-width: 599px)" srcset="${X[st.phone]}">` : ''}<img src="${X[st.pic]}" alt="${esc(t(st.en, st.bn))}: ${st.books.map((id) => esc(s(book(id).title))).join(', ')}"></picture>`;
const setSave = (st) => { const all = oneByOne(st); return `<p class="was"><s>${tk(all)}</s> ${t('one by one', 'আলাদা কিনলে')}<b class="save">${t(`Save ${tk(all - st.price)}`, `${tk(all - st.price)} কম`)}</b></p>`; };

const pXSet = () => {
  const st = SETS[0], bs = st.books.map(book);
  return `<div class="wrap">${xnote('A page for a set of books', 'একটি সেটের পেজ')}<a class="back" href="#/x/sets">← ${t('Sets', 'সেট')}</a>
<figure class="set-hero" style="background:${st.bg}">${setPic(st)}</figure>
<div class="set-main"><div class="set-head"><p class="kicker">${t(`A set of ${bs.length} books`, `${n(bs.length)}টি বইয়ের সেট`)}</p><h1 class="d">${t(st.en, st.bn)}</h1><p class="lede">${t(st.den, st.dbn)}</p>
<ol class="set-list">${bs.map((b) => `<li><a href="#/book/${b.id}">${esc(s(b.title))}</a><span>${tk(b.price)}</span></li>`).join('')}</ol></div>
<div class="buy"><p class="bigprice">${tk(st.price)}</p>${setSave(st)}
<div class="buy-row"><button class="btn grow" type="button" data-act="xset">${t('Add the set to cart', 'সেটটি কার্টে যোগ করুন')}</button></div>
<p class="fine">${t('Buying it as a gift? Write a note at checkout and we put it inside.', 'উপহার দিচ্ছেন? চেকআউটে কয়েক লাইন লিখে দিন, আমরা ভেতরে রেখে দেব।')}</p>
<div class="getit"><h2>${t('Collect from the shop or get it delivered', 'দোকান থেকে নিন, অথবা ডেলিভারি নিন')}</h2>
<p>${I.shop}<span><b>${t('Collect at Biblion', 'বিবলিওন থেকে নিলে')}</b> ${t('Free', 'ফ্রি')}</span></p><p>${I.bike}<span><b>${t('Delivery in Dhaka', 'ঢাকার ভেতরে ডেলিভারি')}</b> ${tk(SHOP.delivery)}</span></p></div></div></div>
<section class="blk">${sec(t('In this set', 'এই সেটে যা আছে'))}<p class="fine below">${t('Want only some of them? Each one is here on its own too.', 'সবগুলো লাগবে না? প্রতিটি বই আলাদাও কেনা যায়।')}</p><div class="grid five">${bs.map(item).join('')}</div></section></div>`;
};

const setCard = (st, big) => `<article class="setcard${big ? ' big' : ''}"><a class="setcard-pic" href="#/x/set" style="background:${st.bg}"><img src="${X[st.pic]}" alt="${esc(t(st.en, st.bn))}"></a>
<div class="setcard-tx"><p class="kicker">${t(`${st.books.length} books`, `${n(st.books.length)}টি বই`)}</p><h2 class="d">${t(st.en, st.bn)}</h2>
<p class="titles">${st.books.map((id) => esc(s(book(id).title))).join(' · ')}</p>
<div class="setcard-row"><b class="price">${tk(st.price)}</b>${setSave(st)}</div><a class="btn quiet" href="#/x/set">${t('See the set', 'সেটটি দেখুন')}</a></div></article>`;
const pXSets = () => `<div class="wrap">${xnote('The list of sets', 'সেটের তালিকা')}
<section class="intro"><h1 class="d">${t('Sets', 'সেট')}</h1><p>${t('Books that belong together, for a little less than buying them one by one. Good as gifts.', 'যে বইগুলো একসাথে মানায়, আলাদা কেনার চেয়ে একটু কম দামে। উপহার হিসেবেও ভালো।')}</p></section>
<div class="sets">${SETS.map((st, i) => setCard(st, !i)).join('')}</div></div>`;

const ARR = [
  ['set-row', 'Row', 'সারি', 'Side by side, bottoms lined up, like the front of a shelf. Simple and calm; best for 3 to 6 books.', 'পাশাপাশি, নিচের দিক এক লাইনে, তাকের সামনের মতো। সহজ আর শান্ত; ৩ থেকে ৬টি বইয়ের জন্য ভালো।'],
  ['set-grid', 'Grid', 'গ্রিড', 'Evenly spaced rows, like knolling. Tidy, and it reads like a list.', 'সমান দূরত্বে সারি করে সাজানো। গোছানো, তালিকার মতো পড়া যায়।'],
  ['set-scatter', 'Loose', 'ছড়ানো', 'Laid down by hand, a little turned, none on top of another. Warmer, like a table in the shop.', 'হাতে রাখা, একটু বাঁকানো, কোনোটা কারও ওপর নয়। দোকানের টেবিলের মতো আন্তরিক।'],
  ['set-hero', 'One in front', 'একটি সামনে', 'The main book in the middle, the others around it. For a set with one star.', 'মূল বইটি মাঝখানে, বাকিগুলো চারপাশে। যে সেটে একটি বই প্রধান।'],
];
const pXArr = () => `<div class="wrap">${xnote('Ways to lay out a set in one picture', 'এক ছবিতে একটি সেট সাজানোর উপায়')}
<section class="intro"><h1 class="d">${t('Laying out a set', 'সেট সাজানো')}</h1><p>${t('All from straight above, every cover whole, nothing hidden. Each still shows each book at its true size next to the others.', 'সবগুলো ঠিক ওপর থেকে, প্রতিটি মলাট পুরো দেখা যায়, কিছুই ঢাকা নয়। প্রতিটি বই অন্যগুলোর পাশে তার আসল মাপে।')}</p></section>
<div class="arr">${ARR.map(([k, en, bn, den, dbn], i) => `<figure><div class="arr-pic"><img src="${X[k]}" alt=""></div><figcaption><b>${n(i + 1)} · ${t(en, bn)}</b>${t(den, dbn)}</figcaption></figure>`).join('')}
<figure class="tall"><div class="arr-pic"><img src="${X['set-grid-phone']}" alt=""></div><figcaption><b>${t('On a phone', 'ফোনে')}</b>${t('The same set drawn again, tall, so the books stay big on a narrow screen.', 'একই সেট আবার আঁকা, লম্বা করে, যাতে সরু পর্দায়ও বইগুলো বড় থাকে।')}</figcaption></figure></div></div>`;

// Four ways to show the pages, each in its place on the book page.
const LOOK = ['front', 's0', 's1', 'back'];
const lookName = (v) => ({ front: t('Front cover', 'সামনের মলাট'), s0: t('Inside, first opening', 'ভেতরে, প্রথম খোলা পাতা'), s1: t('Inside, second opening', 'ভেতরে, দ্বিতীয় খোলা পাতা'), back: t('Back cover', 'পেছনের মলাট') }[v]);
const FORMATS = {
  a: ['A · Turn the pages', 'ক · পাতা উল্টে দেখা', 'One picture at a time, with arrows and small pictures of every page below.', 'একবারে একটি ছবি, তীর চেপে পাতা উল্টানো, নিচে সব পাতার ছোট ছবি।'],
  b: ['B · The whole book in one picture', 'খ · পুরো বই এক ছবিতে', 'Covers and pages side by side in one still, at their true sizes. On a phone, one under another.', 'মলাট আর পাতা পাশাপাশি এক ছবিতে, আসল মাপে। ফোনে একটির নিচে আরেকটি।'],
  c: ['C · All pages at a glance', 'গ · সব পাতা একনজরে', 'A grid of every picture; tap one to see it big.', 'সব ছবি গ্রিডে; যেকোনোটি চাপলে বড় হয়ে খোলে।'],
  d: ['D · Scroll down to read', 'ঘ · নিচে নেমে পড়া', 'Each opening full width, one under another (what the mock-up does now).', 'প্রতিটি খোলা পাতা পুরো চওড়া, একটির নিচে আরেকটি (মক-আপে এখন যেমন আছে)।'],
};
let lookAt = 0;
const lookA = () => `<div class="turn"><div class="turn-main"><button type="button" class="turn-go prev" data-act="xturn" data-d="-1" aria-label="${t('Back', 'আগের পাতা')}" ${lookAt ? '' : 'disabled'}>‹</button>
<img id="turnimg" src="${X['look-' + LOOK[lookAt]]}" alt="${lookName(LOOK[lookAt])}"><button type="button" class="turn-go next" data-act="xturn" data-d="1" aria-label="${t('Next', 'পরের পাতা')}" ${lookAt < LOOK.length - 1 ? '' : 'disabled'}>›</button></div>
<p class="turn-cap"><span>${lookName(LOOK[lookAt])}</span><span>${n(lookAt + 1)} / ${n(LOOK.length)}</span></p>
<div class="turn-row">${LOOK.map((v, i) => `<button type="button" class="turn-t${i === lookAt ? ' on' : ''}" data-act="xturn" data-i="${i}" aria-label="${lookName(v)}"><img src="${X['look-' + v]}" alt=""></button>`).join('')}</div></div>`;
const lookB = () => `<figure class="whole"><picture><source media="(max-width: 599px)" srcset="${X['pages-stack-phone']}"><img src="${X['pages-strip']}" alt="${t('The front cover, two openings inside and the back cover', 'সামনের মলাট, ভেতরের দুটি খোলা পাতা আর পেছনের মলাট')}"></picture></figure>`;
const lookC = () => `<div class="pgrid">${LOOK.map((v) => `<figure><button type="button" data-act="xbig" data-v="${v}" aria-label="${lookName(v)}"><img src="${X['look-' + v]}" alt=""></button><figcaption>${lookName(v)}</figcaption></figure>`).join('')}</div>`;
const pXLook = (r) => {
  const f = FORMATS[r.q.f] ? r.q.f : 'a', b = book('cat-stars'), F = FORMATS[f];
  const body = { a: lookA, b: lookB, c: lookC }[f];
  const page = pBook({ id: b.id, q: {} }), old = inside(b);
  const mine = body ? `<section class="blk" id="look">${sec(t('Look inside', 'ভেতরে দেখুন'))}${body()}</section>` : old;
  return `<div class="wrap">${xnote(`${F[0]}. ${F[2]}`, `${F[1]}। ${F[3]}`)}</div>` + page.replace(old, mine);
};
if (!location.hash) history.replaceState(null, '', '#/x/sets');
Object.assign(PAGES, { x: [(r) => ({ set: pXSet, sets: pXSets, arr: pXArr, look: pXLook }[r.id] || pMissing)(r), ['Examples', 'নমুনা']] });
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act^="x"]'); if (!el) return;
  if (el.dataset.act === 'xset') toast(t('Example only: in the real shop this puts the whole set in your cart at the set price.', 'শুধু নমুনা: আসল দোকানে এতে পুরো সেটটি সেটের দামে কার্টে যাবে।'));
  else if (el.dataset.act === 'xbig') document.body.insertAdjacentHTML('beforeend', `<button type="button" class="x-big" data-act="xshut" aria-label="${t('Close', 'বন্ধ করুন')}"><img src="${X['look-' + el.dataset.v]}" alt="${lookName(el.dataset.v)}"></button>`);
  else if (el.dataset.act === 'xshut') el.remove();
  else if (el.dataset.act === 'xturn') { lookAt = 'i' in el.dataset ? +el.dataset.i : Math.max(0, Math.min(LOOK.length - 1, lookAt + +el.dataset.d)); render(true); }
});
