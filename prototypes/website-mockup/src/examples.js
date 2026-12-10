// ---------- Examples for the owner to choose from: sets of books in one picture ----------
const X = __EXAMPLES__, PLACES = __PLACES__;
const SETS = [
  { id: 'rain', en: 'Rain and rivers', bn: 'বৃষ্টি আর নদী', pic: 'rain-loose', phone: 'rain-tall', bg: '#e4c8ba', price: 1890,
    books: ['paper-boat', 'ferry-ghat', 'monsoon-ledger', 'lighthouse', 'small-rivers'],
    den: 'Five books with water in them: songs from a ferry ghat, a monsoon ledger, a paper boat, a lighthouse keeper’s year and a map of small rivers.',
    dbn: 'পাঁচটি বই, সবগুলোতেই জল: খেয়াঘাটের গান, বর্ষার হিসাবখাতা, কাগজের নৌকা, বাতিঘরের এক বছর আর ছোট নদীর মানচিত্র।' },
  { id: 'city', en: 'City nights', bn: 'শহরের রাত', pic: 'city-row', phone: 'city-quad', bg: '#cfdbe4', price: 1750,
    books: ['night-train', 'last-bus', 'nine-windows', 'dhaka-wait'],
    den: 'Four books for reading late: a night train, the last bus to Gabtoli, a house with nine windows and a city that learned to wait.',
    dbn: 'রাত জেগে পড়ার চারটি বই: রাতের ট্রেন, গাবতলীর শেষ বাস, নয় জানালার বাড়ি আর অপেক্ষা করতে শেখা এক শহর।' },
  { id: 'bed', en: 'Bedtime stories', bn: 'ঘুমের আগের গল্প', pic: 'bed-arc', phone: 'bed-tall', bg: '#d9d1ea', price: 810,
    books: ['moon-rickshaw', 'cat-stars', 'paper-boat'],
    den: 'Three picture books to read aloud before the lights go out.',
    dbn: 'বাতি নেভানোর আগে জোরে পড়ে শোনানোর তিনটি ছবির বই।' },
  { id: 'pair', en: 'Tea and letters', bn: 'চা আর চিঠি', pic: 'tea-pair', bg: '#c5d3bf', price: 580,
    books: ['tea-stall', 'letters'],
    den: 'Two short books for one slow afternoon: a tea stall at the end of a lane, and the letters nobody posted.',
    dbn: 'এক অলস বিকেলের জন্য দুটি ছোট বই: গলির শেষের চায়ের দোকান আর না-পাঠানো চিঠি।' },
  { id: 'shelf', en: 'A first shelf', bn: 'প্রথম তাক', pic: 'shelf-seven', phone: 'shelf-tall', bg: '#c4d6d4', price: 3690,
    books: ['delta', 'courtyard', 'collected', 'rickshaw-bell', 'borrowed-coat', 'rooftop', 'seventeen'],
    den: 'Seven books to start a shelf with: a family history, essays, collected poems, a little history and three slim ones for the bag.',
    dbn: 'তাক শুরু করার সাতটি বই: এক পরিবারের উপাখ্যান, প্রবন্ধ, কবিতাসমগ্র, একটুখানি ইতিহাস আর ব্যাগে রাখার মতো তিনটি পাতলা বই।' },
];
const oneByOne = (st) => st.books.reduce((a, id) => a + book(id).price, 0);
const XBAR = [['sets', 'The sets', 'সেটের তালিকা'], ['set', 'One set', 'একটি সেট']];
const xnote = (en, bn) => { const here = location.hash.replace(/^#\/x\//, ''); return `<nav class="cats x-tabs" aria-label="${t('Examples', 'নমুনা')}">${XBAR.map(([k, a, b]) => `<a class="chip${here === k || (k === 'set' && /^set(\?|$)/.test(here)) ? ' on' : ''}" href="#/x/${k}">${t(a, b)}</a>`).join('')}</nav><p class="x-note">${t('Example', 'নমুনা')} · ${t(en, bn)}</p>`; };
const setPic = (st) => `<picture>${st.phone ? `<source media="(max-width: 599px)" srcset="${X[st.phone]}">` : ''}<img src="${X[st.pic]}" alt="${esc(t(st.en, st.bn))}: ${st.books.map((id) => esc(s(book(id).title))).join(', ')}"></picture>`;
// A set's own page, with whatever else the address should carry (an open book, the buy-bar example).
const setAt = (st, more) => { const q = [st === SETS[0] ? '' : 's=' + st.id, ...Object.entries(more || {}).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`)].filter(Boolean).join('&'); return '#/x/set' + (q ? '?' + q : ''); };
const setSave = (st) => { const all = oneByOne(st); return `<p class="was"><s>${tk(all)}</s> ${t('one by one', 'আলাদা কিনলে')}<b class="save">${t(`Save ${tk(all - st.price)}`, `${tk(all - st.price)} কম`)}</b></p>`; };

// A set's picture with each book a place to tap (where each lies comes from the stills maker). With one book open,
// the others are veiled so the eye stays on it.
const tapPic = (st, pic, open, cls) => { const P = PLACES[pic]; return `<figure class="set-pic ${cls}" style="background:${st.bg};aspect-ratio:${P.size[0]} / ${P.size[1]};--ar:${(P.size[0] / P.size[1]).toFixed(3)}"><img src="${X[pic]}" alt="${esc(t(st.en, st.bn))}">
<svg viewBox="0 0 1 1" preserveAspectRatio="none" role="group" aria-label="${t('The books in this set', 'এই সেটের বই')}">${P.books.map((k) => `<a href="${setAt(st, { b: k.id })}" data-act="xopen" data-id="${k.id}" class="${open ? (open === k.id ? 'on' : 'off') : ''}" style="--veil:${st.bg}" aria-label="${esc(s(book(k.id).title))}"><polygon points="${k.shape.map((q) => q.join(',')).join(' ')}"/></a>`).join('')}</svg></figure>`; };
const stillViews = (id) => { const v = STILL[id] ? Object.keys(STILL[id].v) : []; return [...v.filter((k) => k === 'front'), ...v.filter((k) => k[0] === 's'), ...v.filter((k) => k === 'back')]; };
const viewLabel = (v) => (v === 'front' ? t('Front cover', 'সামনের মলাট') : v === 'back' ? t('Back cover', 'পেছনের মলাট') : t(`Inside, opening ${+v.slice(1) + 1}`, `ভেতরে, খোলা পাতা ${bnNum(+v.slice(1) + 1)}`));
let sheetAt = 0;
// The book's own panel over the set's page: its pictures to turn through, what it is, and both ways to buy.
const sheet = (st, id) => {
  const b = book(id), i = st.books.indexOf(id), V = stillViews(id), at = Math.min(sheetAt, V.length - 1), sv = STILL[id], [sc, sx] = stockOf(b);
  const go = (d, label, ch) => { const j = i + d; return j < 0 || j >= st.books.length ? `<span class="sheet-go off">${ch}</span>` : `<a class="sheet-go" href="${setAt(st, { b: st.books[j] })}" data-act="xopen" data-id="${st.books[j]}" aria-label="${label}: ${esc(s(book(st.books[j]).title))}">${ch}</a>`; };
  return `<a class="sheet-veil" href="${setAt(st)}" data-act="xclose" aria-label="${t('Back to the set', 'সেটে ফিরে যান')}"></a>
<aside class="sheet" role="dialog" aria-modal="true" aria-label="${esc(s(b.title))}">
<div class="sheet-top"><a class="sheet-back" href="${setAt(st)}" data-act="xclose">← ${t(st.en, st.bn)}</a><span class="sheet-n">${go(-1, t('Previous book', 'আগের বই'), '‹')}${n(i + 1)} / ${n(st.books.length)}${go(1, t('Next book', 'পরের বই'), '›')}</span><a class="sheet-x" href="${setAt(st)}" data-act="xclose" aria-label="${t('Close', 'বন্ধ করুন')}">×</a></div>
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
  const st = SETS.find((x) => x.id === r.q.s) || SETS[0], bs = st.books.map(book), open = st.books.includes(r.q.b) ? r.q.b : '', bar = BARS[r.q.bar] ? r.q.bar : 'need';
  return `<div class="wrap">${xnote('A page for a set of books. Tap any book.', 'একটি সেটের পেজ। যেকোনো বইয়ে চাপ দিন।')}
<nav class="cats x-bars">${Object.keys(BARS).map((k) => `<a class="chip${k === bar ? ' on' : ''}" href="${setAt(st, { bar: k === 'need' ? '' : k })}">${t(...BARS[k])}</a>`).join('')}</nav>
<a class="back" href="#/x/sets">← ${t('Sets', 'সেট')}</a>
<div class="setpage" data-bar="${bar}">${st.phone ? tapPic(st, st.pic, open, 'wide-only') + tapPic(st, st.phone, open, 'phone-only') : tapPic(st, st.pic, open, '')}
<div class="set-side"><p class="kicker">${t(`A set of ${bs.length} books`, `${n(bs.length)}টি বইয়ের সেট`)}</p><h1 class="d">${t(st.en, st.bn)}</h1><p class="lede">${t(st.den, st.dbn)}</p>
<div class="buy" id="setbuy"><p class="bigprice">${tk(st.price)}</p>${setSave(st)}
<div class="buy-row"><button class="btn grow" type="button" data-act="xset">${t('Add the set to cart', 'সেটটি কার্টে যোগ করুন')}</button></div>
<p class="fine">${t('Collect at Biblion free, or delivery in Dhaka', 'বিবলিওন থেকে নিলে ফ্রি, অথবা ঢাকায় ডেলিভারি')} ${tk(SHOP.delivery)}. ${t('A gift? Write a note at checkout and we put it inside.', 'উপহার? চেকআউটে কয়েক লাইন লিখে দিন, আমরা ভেতরে রেখে দেব।')}</p></div>
<h2 class="set-h">${t('In this set', 'এই সেটে যা আছে')}</h2>
<ol class="set-list">${bs.map((b) => `<li class="${open === b.id ? 'on' : ''}"><a href="${setAt(st, { b: b.id })}" data-act="xopen" data-id="${b.id}"><b>${esc(s(b.title))}</b><span>${esc(s(b.author))}</span></a><em>${tk(b.price)}</em><button class="add" type="button" data-act="add" data-id="${b.id}" aria-label="${t('Add only this book', 'শুধু এই বইটি যোগ করুন')}">${I.plus}</button></li>`).join('')}</ol>
<p class="fine">${t('Tap a book, here or in the picture, to look inside. The ＋ adds only that book.', 'ভেতরে দেখতে এখানে বা ছবিতে যেকোনো বইয়ে চাপ দিন। ＋ চাপলে শুধু সেই বইটি যোগ হবে।')}</p></div></div>
${bar === 'none' ? '' : `<div class="setbar${bar === 'always' ? ' on' : ''}" id="setbar"><div><b>${t(st.en, st.bn)}</b><span>${tk(st.price)} · ${t(`save ${tk(oneByOne(st) - st.price)}`, `${tk(oneByOne(st) - st.price)} কম`)}</span></div><button class="btn" type="button" data-act="xset">${t('Add the set', 'সেটটি যোগ করুন')}</button></div>`}
${open ? sheet(st, open) : ''}</div>`;
};

// A set in the list: its whole picture at the picture's own shape, never cut.
const setCard = (st) => `<article class="setcard"><a class="setcard-pic" href="${setAt(st)}" style="background:${st.bg}">${setPic(st)}</a>
<div class="setcard-tx"><p class="kicker">${t(`${st.books.length} books`, `${n(st.books.length)}টি বই`)}</p><h2 class="d">${t(st.en, st.bn)}</h2>
<div class="setcard-row"><b class="price">${tk(st.price)}</b>${setSave(st)}</div><a class="btn quiet" href="${setAt(st)}">${t('See the set', 'সেটটি দেখুন')}</a></div></article>`;
const pXSets = () => `<div class="wrap">${xnote('The list of sets', 'সেটের তালিকা')}
<section class="intro"><h1 class="d">${t('Sets', 'সেট')}</h1><p>${t('Books that belong together, for a little less than buying them one by one. Good as gifts.', 'যে বইগুলো একসাথে মানায়, আলাদা কেনার চেয়ে একটু কম দামে। উপহার হিসেবেও ভালো।')}</p></section>
<div class="sets">${SETS.map(setCard).join('')}</div></div>`;
if (!location.hash) history.replaceState(null, '', '#/x/sets');
Object.assign(PAGES, { x: [(r) => ({ set: pXSet, sets: pXSets }[r.id] || pMissing)(r), ['Examples', 'নমুনা']] });
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act^="x"]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'xopen' || a === 'xclose') {
    // Opening and closing a book's panel keeps the page where it is, and the browser's Back closes the panel.
    e.preventDefault(); const q = route().q, to = setAt(SETS.find((x) => x.id === q.s) || SETS[0], { b: a === 'xopen' ? el.dataset.id : '', bar: q.bar });
    if (a === 'xopen' && !route().q.b) history.pushState(null, '', to); else history.replaceState(null, '', to);
    sheetAt = 0; lastKey = location.hash; render(true); barSync();
  } else if (a === 'xsheet') { sheetAt = 'i' in el.dataset ? +el.dataset.i : Math.max(0, sheetAt + +el.dataset.d); render(true); barSync(); }
  else if (el.dataset.act === 'xset') toast(t('Example only: in the real shop this puts the whole set in your cart at the set price.', 'শুধু নমুনা: আসল দোকানে এতে পুরো সেটটি সেটের দামে কার্টে যাবে।'));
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
