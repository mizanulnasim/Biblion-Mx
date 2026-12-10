// ---------- Examples for the owner to choose from: sets of books in one picture, and ways to look inside ----------
const X = __EXAMPLES__, PLACES = __PLACES__;
const SETS = [
  { id: 'rain', en: 'Rain and rivers', bn: 'বৃষ্টি আর নদী', pic: 'rain-loose', phone: 'rain-tall', card: 'rain-fan', bg: '#efe4d6', price: 1890,
    books: ['paper-boat', 'ferry-ghat', 'monsoon-ledger', 'lighthouse', 'small-rivers'],
    den: 'Five books with water in them: songs from a ferry ghat, a monsoon ledger, a paper boat, a lighthouse keeper’s year and a map of small rivers.',
    dbn: 'পাঁচটি বই, সবগুলোতেই জল: খেয়াঘাটের গান, বর্ষার হিসাবখাতা, কাগজের নৌকা, বাতিঘরের এক বছর আর ছোট নদীর মানচিত্র।' },
  { id: 'city', en: 'City nights', bn: 'শহরের রাত', pic: 'city-row', bg: '#f2e2d9', price: 1750,
    books: ['night-train', 'last-bus', 'nine-windows', 'dhaka-wait'],
    den: 'Four books for reading late: a night train, the last bus to Gabtoli, a house with nine windows and a city that learned to wait.',
    dbn: 'রাত জেগে পড়ার চারটি বই: রাতের ট্রেন, গাবতলীর শেষ বাস, নয় জানালার বাড়ি আর অপেক্ষা করতে শেখা এক শহর।' },
  { id: 'bed', en: 'Bedtime stories', bn: 'ঘুমের আগের গল্প', pic: 'bed-row', bg: '#e8e3ee', price: 810,
    books: ['moon-rickshaw', 'cat-stars', 'paper-boat'],
    den: 'Three picture books to read aloud before the lights go out.',
    dbn: 'বাতি নেভানোর আগে জোরে পড়ে শোনানোর তিনটি ছবির বই।' },
];
const oneByOne = (st) => st.books.reduce((a, id) => a + book(id).price, 0);
const XBAR = [['sets', 'The sets', 'সেটের তালিকা'], ['set', 'One set', 'একটি সেট'], ['arr', 'Ways to lay out', 'সাজানোর উপায়'], ['look?f=a', 'Look inside: A', 'ভেতরে দেখা: ক'], ['look?f=b', 'B', 'খ'], ['look?f=c', 'C', 'গ'], ['look?f=d', 'D', 'ঘ']];
const xnote = (en, bn) => { const here = location.hash.replace(/^#\/x\//, ''); return `<nav class="cats x-tabs" aria-label="${t('Examples', 'নমুনা')}">${XBAR.map(([k, a, b]) => `<a class="chip${here === k || (k === 'look?f=a' && here === 'look') || (k === 'set' && /^set(\?|$)/.test(here)) ? ' on' : ''}" href="#/x/${k}">${t(a, b)}</a>`).join('')}</nav><p class="x-note">${t('Example', 'নমুনা')} · ${t(en, bn)}</p>`; };
const setPic = (st) => `<picture>${st.phone ? `<source media="(max-width: 599px)" srcset="${X[st.phone]}">` : ''}<img src="${X[st.pic]}" alt="${esc(t(st.en, st.bn))}: ${st.books.map((id) => esc(s(book(id).title))).join(', ')}"></picture>`;
const setSave = (st) => { const all = oneByOne(st); return `<p class="was"><s>${tk(all)}</s> ${t('one by one', 'আলাদা কিনলে')}<b class="save">${t(`Save ${tk(all - st.price)}`, `${tk(all - st.price)} কম`)}</b></p>`; };

// A set's picture with each book a place to tap (where each lies comes from the stills maker). With one book open,
// the others are veiled so the eye stays on it.
const tapPic = (st, pic, open, cls) => { const P = PLACES[pic]; return `<figure class="set-pic ${cls}" style="background:${st.bg};aspect-ratio:${P.size[0]} / ${P.size[1]}"><img src="${X[pic]}" alt="${esc(t(st.en, st.bn))}">
<svg viewBox="0 0 1 1" preserveAspectRatio="none" role="group" aria-label="${t('The books in this set', 'এই সেটের বই')}">${P.books.map((k) => `<a href="#/x/set?b=${k.id}" data-act="xopen" data-id="${k.id}" class="${open ? (open === k.id ? 'on' : 'off') : ''}" style="--veil:${st.bg}" aria-label="${esc(s(book(k.id).title))}"><polygon points="${k.shape.map((q) => q.join(',')).join(' ')}"/></a>`).join('')}</svg></figure>`; };
const stillViews = (id) => { const v = STILL[id] ? Object.keys(STILL[id].v) : []; return [...v.filter((k) => k === 'front'), ...v.filter((k) => k[0] === 's'), ...v.filter((k) => k === 'back')]; };
const viewLabel = (v) => (v === 'front' ? t('Front cover', 'সামনের মলাট') : v === 'back' ? t('Back cover', 'পেছনের মলাট') : t(`Inside, opening ${+v.slice(1) + 1}`, `ভেতরে, খোলা পাতা ${bnNum(+v.slice(1) + 1)}`));
let sheetAt = 0;
// The book's own panel over the set's page: its pictures to turn through, what it is, and both ways to buy.
const sheet = (st, id) => {
  const b = book(id), i = st.books.indexOf(id), V = stillViews(id), at = Math.min(sheetAt, V.length - 1), sv = STILL[id], [sc, sx] = stockOf(b);
  const go = (d, label, ch) => { const j = i + d; return j < 0 || j >= st.books.length ? `<span class="sheet-go off">${ch}</span>` : `<a class="sheet-go" href="#/x/set?b=${st.books[j]}" data-act="xopen" data-id="${st.books[j]}" aria-label="${label}: ${esc(s(book(st.books[j]).title))}">${ch}</a>`; };
  return `<a class="sheet-veil" href="#/x/set" data-act="xclose" aria-label="${t('Back to the set', 'সেটে ফিরে যান')}"></a>
<aside class="sheet" role="dialog" aria-modal="true" aria-label="${esc(s(b.title))}">
<div class="sheet-top"><a class="sheet-back" href="#/x/set" data-act="xclose">← ${t(st.en, st.bn)}</a><span class="sheet-n">${go(-1, t('Previous book', 'আগের বই'), '‹')}${n(i + 1)} / ${n(st.books.length)}${go(1, t('Next book', 'পরের বই'), '›')}</span><a class="sheet-x" href="#/x/set" data-act="xclose" aria-label="${t('Close', 'বন্ধ করুন')}">×</a></div>
<div class="sheet-body"><div class="turn"><div class="turn-main" style="background:${sv.bg}"><button type="button" class="turn-go prev" data-act="xsheet" data-d="-1" aria-label="${t('Back', 'আগের পাতা')}" ${at ? '' : 'disabled'}>‹</button>
<img src="${sv.v[V[at]]}" alt="${viewLabel(V[at])}" class="${V[at][0] === 's' ? 'wide' : ''}"><button type="button" class="turn-go next" data-act="xsheet" data-d="1" aria-label="${t('Next', 'পরের পাতা')}" ${at < V.length - 1 ? '' : 'disabled'}>›</button></div>
<p class="turn-cap"><span>${viewLabel(V[at])}</span><span>${n(at + 1)} / ${n(V.length)}</span></p>
<div class="turn-row">${V.map((v, k) => `<button type="button" class="turn-t${k === at ? ' on' : ''}" style="background:${sv.bg}" data-act="xsheet" data-i="${k}" aria-label="${viewLabel(v)}"><img src="${sv.v[v]}" alt=""></button>`).join('')}</div></div>
<h2 class="d">${esc(s(b.title))}</h2><p class="by">${esc(s(b.author))}</p><p class="stock ${sc}"><i></i>${sx}</p>
<p class="sheet-desc">${s(b.desc)}</p>
<dl class="specs"><dt>${t('Publisher', 'প্রকাশক')}</dt><dd>${s(b.pub)}</dd><dt>${t('Language', 'ভাষা')}</dt><dd>${b.lang === 'bn' ? t('Bangla', 'বাংলা') : t('English', 'ইংরেজি')}</dd><dt>${t('Pages', 'পৃষ্ঠা')}</dt><dd>${n(b.pages)}</dd></dl>
<a class="sheet-more" href="#/book/${b.id}">${t('Open this book’s own page', 'বইটির নিজের পেজ খুলুন')}</a></div>
<div class="sheet-buy"><div class="sheet-one"><b class="price">${tk(b.price)}</b><button class="btn quiet" type="button" data-act="add" data-id="${b.id}">${t('Add this book', 'এই বইটি যোগ করুন')}</button></div>
<button class="btn" type="button" data-act="xset">${t(`All ${st.books.length} for ${tk(st.price)}`, `${n(st.books.length)}টি একসাথে ${tk(st.price)}`)}</button></div></aside>`;
};
// The buy bar: always there, only when the price box is out of sight, or not at all (three examples to choose from).
const BARS = { need: ['Bar when the price box is out of sight', 'দামের বাক্স চোখের বাইরে গেলে বার'], always: ['Bar always there', 'বার সব সময়'], none: ['No bar', 'বার নেই'] };
const pXSet = (r) => {
  const st = SETS[0], bs = st.books.map(book), open = st.books.includes(r.q.b) ? r.q.b : '', bar = BARS[r.q.bar] ? r.q.bar : 'need';
  return `<div class="wrap">${xnote('A page for a set of books. Tap any book.', 'একটি সেটের পেজ। যেকোনো বইয়ে চাপ দিন।')}
<nav class="cats x-bars">${Object.keys(BARS).map((k) => `<a class="chip${k === bar ? ' on' : ''}" href="#/x/set${k === 'need' ? '' : '?bar=' + k}">${t(...BARS[k])}</a>`).join('')}</nav>
<a class="back" href="#/x/sets">← ${t('Sets', 'সেট')}</a>
<div class="setpage" data-bar="${bar}">${tapPic(st, st.pic, open, 'wide-only')}${tapPic(st, st.phone, open, 'phone-only')}
<div class="set-side"><p class="kicker">${t(`A set of ${bs.length} books`, `${n(bs.length)}টি বইয়ের সেট`)}</p><h1 class="d">${t(st.en, st.bn)}</h1><p class="lede">${t(st.den, st.dbn)}</p>
<div class="buy" id="setbuy"><p class="bigprice">${tk(st.price)}</p>${setSave(st)}
<div class="buy-row"><button class="btn grow" type="button" data-act="xset">${t('Add the set to cart', 'সেটটি কার্টে যোগ করুন')}</button></div>
<p class="fine">${t('Collect at Biblion free, or delivery in Dhaka', 'বিবলিওন থেকে নিলে ফ্রি, অথবা ঢাকায় ডেলিভারি')} ${tk(SHOP.delivery)}. ${t('A gift? Write a note at checkout and we put it inside.', 'উপহার? চেকআউটে কয়েক লাইন লিখে দিন, আমরা ভেতরে রেখে দেব।')}</p></div>
<h2 class="set-h">${t('In this set', 'এই সেটে যা আছে')}</h2>
<ol class="set-list">${bs.map((b) => `<li class="${open === b.id ? 'on' : ''}"><a href="#/x/set?b=${b.id}" data-act="xopen" data-id="${b.id}"><b>${esc(s(b.title))}</b><span>${esc(s(b.author))}</span></a><em>${tk(b.price)}</em><button class="add" type="button" data-act="add" data-id="${b.id}" aria-label="${t('Add only this book', 'শুধু এই বইটি যোগ করুন')}">${I.plus}</button></li>`).join('')}</ol>
<p class="fine">${t('Tap a book, here or in the picture, to look inside. The ＋ adds only that book.', 'ভেতরে দেখতে এখানে বা ছবিতে যেকোনো বইয়ে চাপ দিন। ＋ চাপলে শুধু সেই বইটি যোগ হবে।')}</p></div></div>
${bar === 'none' ? '' : `<div class="setbar${bar === 'always' ? ' on' : ''}" id="setbar"><div><b>${t(st.en, st.bn)}</b><span>${tk(st.price)} · ${t(`save ${tk(oneByOne(st) - st.price)}`, `${tk(oneByOne(st) - st.price)} কম`)}</span></div><button class="btn" type="button" data-act="xset">${t('Add the set', 'সেটটি যোগ করুন')}</button></div>`}
${open ? sheet(st, open) : ''}</div>`;
};

const setCard = (st, big) => `<article class="setcard${big ? ' big' : ''}"><a class="setcard-pic" href="#/x/set" style="background:${st.bg}"><img src="${X[st.card || st.pic]}" alt="${esc(t(st.en, st.bn))}"></a>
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
  const a = el.dataset.act;
  if (a === 'xopen' || a === 'xclose') {
    // Opening and closing a book's panel keeps the page where it is, and the browser's Back closes the panel.
    e.preventDefault(); const bar = route().q.bar, to = '#/x/set' + (a === 'xopen' ? `?b=${el.dataset.id}${bar ? '&bar=' + bar : ''}` : bar ? '?bar=' + bar : '');
    if (a === 'xopen' && !route().q.b) history.pushState(null, '', to); else history.replaceState(null, '', to);
    sheetAt = 0; lastKey = location.hash; render(true); barSync();
  } else if (a === 'xsheet') { sheetAt = 'i' in el.dataset ? +el.dataset.i : Math.max(0, sheetAt + +el.dataset.d); render(true); barSync(); }
  else if (el.dataset.act === 'xset') toast(t('Example only: in the real shop this puts the whole set in your cart at the set price.', 'শুধু নমুনা: আসল দোকানে এতে পুরো সেটটি সেটের দামে কার্টে যাবে।'));
  else if (el.dataset.act === 'xbig') document.body.insertAdjacentHTML('beforeend', `<button type="button" class="x-big" data-act="xshut" aria-label="${t('Close', 'বন্ধ করুন')}"><img src="${X['look-' + el.dataset.v]}" alt="${lookName(el.dataset.v)}"></button>`);
  else if (el.dataset.act === 'xshut') el.remove();
  else if (el.dataset.act === 'xturn') { lookAt = 'i' in el.dataset ? +el.dataset.i : Math.max(0, Math.min(LOOK.length - 1, lookAt + +el.dataset.d)); render(true); }
});
// The slim buy bar shows while the price box's button is out of sight (or always, if that example is chosen).
const barSync = () => {
  const bar = document.getElementById('setbar'), box = document.querySelector('#setbuy .btn'); if (!bar || !box) return;
  if (document.querySelector('.setpage').dataset.bar === 'always') return;
  const r = box.getBoundingClientRect(); bar.classList.toggle('on', r.bottom < 0 || r.top > window.innerHeight);
};
window.addEventListener('scroll', barSync, { passive: true }); window.addEventListener('resize', barSync);
// Back from a book's panel returns to the set where the reader was.
window.addEventListener('popstate', () => { if (route().page === 'x' && route().id === 'set' && /^#\/x\/set/.test(lastKey || '')) lastKey = location.hash; setTimeout(barSync, 0); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.sheet')) document.querySelector('.sheet-x').click(); });
setTimeout(barSync, 0);
