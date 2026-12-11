// The mock-up's small engine: hash routes, two languages, a cart, and forms that remember what was typed.
const LOGO = '__LOGO__';
const PHOTO = __PHOTOS__;
// Each book's ray-traced photos ({ id: { bg, v: { front, back, p00, p01, s0, ... } } }), and the colour they were taken on.
const STILL = __STILLS__;
const BN_DIG = '০১২৩৪৫৬৭৮৯';
const bnNum = (x) => String(x).replace(/\d/g, (d) => BN_DIG[d]);
const S = { L: 'en', cart: {}, F: {}, q: {}, get: 'collect', pay: 'bkash', evPay: {}, seats: {}, orders: {}, regs: {}, sort: 'new', bq: '', menu: false, err: {}, enq: false, gwTab: 'card', nOrders: 0 };
try { Object.assign(S, JSON.parse(sessionStorage.getItem('biblion-mock') || '{}')); } catch (e) { /* no storage in this viewer: the choice still lasts while the page is open */ }
S.menu = false; S.err = {};
const save = () => { try { sessionStorage.setItem('biblion-mock', JSON.stringify(S)); } catch (e) { /* fine */ } };
let L = S.L;
const t = (en, bn) => (L === 'bn' ? bn : en);
const s = (o) => o[L];
const n = (x) => (L === 'bn' ? bnNum(x) : String(x));
const fmt = (x) => Number(x).toLocaleString('en-US');
const tk = (x) => (L === 'bn' ? `${bnNum(fmt(x))} টাকা` : `Tk ${fmt(x)}`);
const book = (id) => BOOKS.find((b) => b.id === id);
const ev = (id) => EVENTS.find((e) => e.id === id);
const catName = (id) => { const c = CATS.find((x) => x[0] === id); return c ? t(c[1], c[2]) : ''; };
const cartCount = () => Object.values(S.cart).reduce((a, b) => a + b, 0);
const cartSub = () => Object.entries(S.cart).reduce((a, [id, q]) => a + book(id).price * q, 0);
const maxQty = (b) => (b.stock === 'few' ? b.left : 9);

const I = {
  search: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8.500" cy="8.500" r="5.500"/><path d="M13 13l4.500 4.500"/></svg>',
  cart: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4.500 7.500h13l-1 11h-11z"/><path d="M8 7.500V6a3 3 0 016 0v1.500"/></svg>',
  menu: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6.500h16M3 11h16M3 15.500h16"/></svg>',
  close: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 5l12 12M17 5L5 17"/></svg>',
  plus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 4v12M4 10h12"/></svg>',
  share: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 13V3m0 0L6.500 6.500M10 3l3.500 3.500M4 11v5h12v-5"/></svg>',
  cal: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4.500" width="14" height="12" rx="1.500"/><path d="M3 8.500h14M7 2.500v4M13 2.500v4"/></svg>',
  map: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 18s6-5.200 6-10a6 6 0 10-12 0c0 4.800 6 10 6 10z"/><circle cx="10" cy="8" r="2"/></svg>',
  pic: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 3v10m0 0l-3.500-3.500M10 13l3.500-3.500M4 16.500h12"/></svg>',
  mail: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2.500" y="4.500" width="15" height="11" rx="1.500"/><path d="M3 6l7 5 7-5"/></svg>',
  clock: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="M10 6v4.300l2.800 1.700"/></svg>',
  copy: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="7" width="10" height="10" rx="1.500"/><path d="M13 7V4.500A1.500 1.500 0 0011.500 3h-7A1.500 1.500 0 003 4.500v7A1.500 1.500 0 004.500 13H7"/></svg>',
  shop: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3.500 9.500v9h15v-9M2.500 9.500l2-6h13l2 6zM9 18.500v-5h4v5"/></svg>',
  bike: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.500" y="6" width="10" height="9"/><path d="M12.500 9h4l3 3v3h-7zM6.500 17.500a1.500 1.500 0 100-.010zM16 17.500a1.500 1.500 0 100-.010z"/></svg>',
  phone: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5.500" y="2.500" width="9" height="15" rx="1.500"/><path d="M9 14.500h2"/></svg>',
  check: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.200"><path d="M4.500 10.500l3.500 3.500 7-8"/></svg>',
  lock: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4.500" y="9" width="11" height="8" rx="1.500"/><path d="M7 9V6.500a3 3 0 016 0V9"/></svg>',
};

// ---------- small shared pieces ----------
const openState = () => {
  const d = new Date(Date.now() + 6 * 3600e3); const day = d.getUTCDay(); const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const at = (x) => (x === 15 ? t('3 pm', 'বিকেল ৩টায়') : t('10 am', 'সকাল ১০টায়'));
  if (h >= HOURS.open(day) && h < HOURS.close) return { open: true, text: t('Open now · until 9 pm', 'এখন খোলা · রাত ৯টা পর্যন্ত') };
  if (h < HOURS.open(day)) return { open: false, text: t(`Closed now · opens ${at(HOURS.open(day))}`, `এখন বন্ধ · ${at(HOURS.open(day))} খুলবে`) };
  const o = HOURS.open((day + 1) % 7);
  return { open: false, text: t(`Closed now · opens tomorrow ${at(o)}`, `এখন বন্ধ · কাল ${at(o)} খুলবে`) };
};
const openChip = () => { const o = openState(); return `<span class="openchip ${o.open ? 'on' : ''}"><i></i>${o.text}</span>`; };
const hoursLines = () => `<p>${t('Saturday to Thursday, 10 am – 9 pm', 'শনি থেকে বৃহস্পতিবার, সকাল ১০টা – রাত ৯টা')}</p><p>${t('Friday, 3 pm – 9 pm', 'শুক্রবার, বিকেল ৩টা – রাত ৯টা')}</p>`;
const stockOf = (b) => {
  if (b.stock === 'few') return ['few', t(`Only ${b.left} left`, `আর মাত্র ${bnNum(b.left)}টি আছে`)];
  if (b.stock === 'order') return ['order', t('On order: 5–7 days', 'অর্ডার করলে ৫–৭ দিনে আসবে')];
  return ['in', t('In the shop', 'দোকানে আছে')];
};
const stockLine = (b) => { const [c, x] = stockOf(b); return `<p class="stock ${c}"><i></i>${x}</p>`; };
const sec = (title, link, href) => `<div class="sec-h"><h2 class="d">${title}</h2>${link ? `<a href="${href}">${link}</a>` : ''}</div>`;
const tile = (b) => { const st = STILL[b.id]; return st ? `<a class="item-pic still" style="background:${st.bg}" href="#/book/${b.id}" aria-label="${esc(s(b.title))}"><img src="${st.v.front}" alt="" width="720" height="900" decoding="async"></a>`
  : `<a class="item-pic" href="#/book/${b.id}" aria-label="${esc(s(b.title))}">${coverOf(b, L)}</a>`; };
const item = (b) => `<article class="item">${tile(b)}
<div class="item-tx"><a class="item-t" href="#/book/${b.id}"><h3>${esc(s(b.title))}</h3></a><p class="by">${esc(s(b.author))}</p>
${stockLine(b)}<div class="item-row"><b class="price">${tk(b.price)}</b><button class="add" type="button" data-act="add" data-id="${b.id}" aria-label="${t('Add to cart', 'কার্টে যোগ করুন')}">${I.plus}</button></div></div></article>`;
const fval = (key, en, bn) => (key in S.F ? S.F[key] : t(en, bn === undefined ? en : bn));
const field = (key, label, en, bn, extra = '') => `<label for="f-${key}">${label}</label><input type="text" id="f-${key}" data-f="${key}" value="${esc(fval(key, en, bn))}" ${extra} class="${S.err[key] ? 'bad' : ''}">${S.err[key] ? `<p class="errline">${t('Please fill this in.', 'এটা লিখতে হবে।')}</p>` : ''}`;
const opt = (group, k, on, name, line, more = '') => `<label class="pay-opt ${on ? 'on' : ''}"><input type="radio" class="sr" name="${group}" data-act="pick" data-g="${group}" data-k="${k}" ${on ? 'checked' : ''}><i></i><div><b>${name}</b><span>${line}</span></div></label>${on ? more : ''}`;
const ext = (label, icon, what) => `<a class="chip" href="#" data-act="ext" data-what="${what}">${icon || ''}${label}</a>`;

// ---------- event pieces (the approved design) ----------
const cover = (e, cls = '') => {
  const title = s(e.title); const len = [...title].length;
  const size = len <= 14 ? 's1' : len <= 22 ? 's2' : len <= 30 ? 's3' : 's4';
  return `<div class="cover ${cls}" style="--ac:${e.accent}"><div class="cover-in"><span class="cover-type">${esc(s(e.type))}</span><span class="cover-title ${size}">${esc(title)}</span></div></div>`;
};
const picture = (e, cls = '') => (e.photo ? `<img class="photo ${cls}" src="${PHOTO[e.photo]}" alt="">` : cover(e, cls));
const evPrice = (e) => (e.price ? t(`Tk ${e.price} a seat`, `প্রতি সিট ${bnNum(e.price)} টাকা`) : t('Free', 'ফ্রি'));
const evPriceShort = (e) => (e.price ? tk(e.price) : t('Free', 'ফ্রি'));
const dateLong = (e) => t(`${e.wdLong.en}, ${e.day} ${e.monLong.en} ${e.year}`, `${e.wdLong.bn}, ${bnNum(e.day)} ${e.monLong.bn} ${bnNum(e.year)}`);
const dateShort = (e) => t(`${e.wd.en} ${e.day} ${e.mon.en} ${e.year}`, `${e.wdLong.bn}, ${bnNum(e.day)} ${e.monLong.bn} ${bnNum(e.year)}`);
const seatsTxt = (k) => t(k === 1 ? '1 seat' : `${k} seats`, `${bnNum(k)}টি সিট`);
const flag = (e) => {
  if (e.state === 'few') return `<span class="flag">${t(`Only ${e.left} seats left`, `আর মাত্র ${n(e.left)}টি সিট বাকি`)}</span>`;
  if (e.state === 'out') return `<span class="flag out">${t('All seats taken', 'সিট নেই')}</span>`;
  return '';
};
const evCard = (e) => `<a class="card ${e.state === 'out' ? 'sold' : ''}" href="#/event/${e.id}" style="--ac:${e.accent}">
<div class="card-pic">${picture(e)}${e.state === 'out' ? `<span class="stamp">${t('Sold out', 'টিকিট শেষ')}</span>` : ''}</div>
<div class="card-row"><div class="stub"><span class="day">${n(e.day)}</span><span class="wd">${s(e.wd)}</span></div>
<div class="card-text">${e.photo ? `<span class="type">${s(e.type)}</span><h3 class="d">${esc(s(e.title))}</h3>` : `<h3 class="sr">${esc(s(e.title))}</h3><p class="blurb">${s(e.blurb)}</p>`}
<div class="card-meta"><span>${s(e.time)}</span><b>${e.state === 'out' ? '' : evPriceShort(e)}</b></div>${e.state === 'out' ? '' : flag(e)}</div></div></a>`;
const nextEvent = (e) => `<a class="next" href="#/event/${e.id}" style="--ac:${e.accent}">
<div class="next-pic">${picture(e)}</div>
<div class="next-body"><div class="stub"><span class="mon">${s(e.mon)}</span><span class="day">${n(e.day)}</span><span class="wd">${s(e.wdLong)}</span></div>
<div class="next-text"><span class="type">${s(e.type)}</span><h2 class="d">${esc(s(e.title))}</h2>
<dl class="facts"><div>${s(e.time)}</div><div>${s(SHOP.place)}</div><div>${evPrice(e)}</div></dl>
<div class="next-foot"><span class="btn">${t('Register', 'রেজিস্ট্রেশন করুন')}</span>${flag(e)}</div></div></div></a>`;
const codeFmt = (c) => `${c.slice(0, 4)} ${c.slice(4)}`;
const ticket = (e, reg) => {
  const amount = tk(e.price * reg.seats);
  const st = reg.status === 'free' ? t('Free', 'ফ্রি') : reg.status === 'door' ? t(`Pay ${amount} at the entrance`, `গেটে ${amount} দিতে হবে`) : t(`Paid · ${amount}`, `পেমেন্ট পেয়েছি · ${amount}`);
  const fact = (k, v, cls = '') => `<div class="tk-f ${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
  const when = fact(t('Date', 'তারিখ'), dateShort(e)) + fact(t('Time', 'সময়'), s(e.time));
  const where = fact(t('Place', 'স্থান'), `${s(SHOP.place)}<small>${s(SHOP.addr)}</small>`, 'tk-place');
  const who = fact(t('Name', 'নাম'), esc(reg.name), 'tk-name') + fact(t('Seats', 'সিট'), seatsTxt(reg.seats)) + fact(t('Entry', 'প্রবেশ'), st, 'tk-status');
  const headB = e.photo ? `<div class="tk-head"><span class="tk-type">${esc(s(e.type))}</span><h3 class="tk-title">${esc(s(e.title))}</h3></div>` : '';
  const logo = `<img class="tk-logo" src="${LOGO}" alt="Biblion">`;
  return `<article class="tk tk-portrait ${L} ${e.photo ? '' : 'nohead'}" style="--ac:${e.accent}"><div class="tk-pic">${picture(e)}</div><div class="tk-body"><div class="tk-hrow">${headB || `<dl class="tk-facts tk-stack">${when}</dl>`}${logo}</div><dl class="tk-facts">${headB ? when : ''}${where}</dl><i class="tk-rule"></i><dl class="tk-facts tk-who">${who}</dl></div><i class="tk-perf"></i><div class="tk-stub"><div class="tk-qr">${qr(reg.seed || 7)}</div><div class="tk-code"><span>${t('Show this at the entrance', 'ঢোকার সময় এটি দেখান')}</span><b class="code">${codeFmt(reg.code)}</b></div></div><p class="tk-foot">${t('Tickets are not refundable, unless Biblion cancels the event.', 'টিকিটের টাকা ফেরত দেওয়া হয় না। তবে আমরা ইভেন্ট বাতিল করলে পুরো টাকা ফেরত পাবেন।')} <span style="white-space:nowrap">${s(SHOP.phone)}</span></p></article>`;
};

// ---------- frame: ribbon, header, footer ----------
const NAV = [['', 'Home', 'হোম'], ['books', 'Books', 'বই'], ['cafe', 'Café', 'ক্যাফে'], ['events', 'Events', 'ইভেন্ট'], ['about', 'About', 'আমাদের সম্পর্কে']];
const header = (r) => {
  const cur = { book: 'books', event: 'events', ticket: 'events', received: 'events' }[r.page] || r.page;
  const c = cartCount();
  return `<div class="ribbon">${t('Mock-up: made-up books, prices and events', 'নমুনা সাইট: এখানকার বই, দাম আর ইভেন্ট সব বানানো')}</div>
<header class="hdr ${S.menu ? 'open' : ''}"><div class="hdr-in">
<a class="brand" href="#/" aria-label="${t('Biblion home', 'বিবলিওন হোম')}"><img src="${LOGO}" alt="Biblion"></a>
<nav class="nav" id="nav" aria-label="${t('Main', 'মেনু')}">${NAV.map(([p, en, bn]) => `<a href="#/${p}" ${cur === p ? 'aria-current="page"' : ''}>${t(en, bn)}</a>`).join('')}</nav>
<form class="srch" data-form="search" role="search">${I.search}<input type="search" name="q" id="hq" autocomplete="off" value="${r.page === 'search' ? esc(r.q.q || '') : ''}" placeholder="${t('Search books, café, events', 'বই, ক্যাফে বা ইভেন্ট খুঁজুন')}" aria-label="${t('Search', 'খুঁজুন')}"></form>
<a class="cartbtn" href="#/cart" aria-label="${t('Cart', 'কার্ট')}">${I.cart}<span>${t('Cart', 'কার্ট')}</span><b class="badge ${c ? '' : 'zero'}" id="cartcount">${n(c)}</b></a>
<button class="lang" type="button" data-act="lang" data-latin-ok lang="${L === 'bn' ? 'en' : 'bn'}">${t('বাংলা', 'English')}</button>
<button class="menubtn" type="button" data-act="menu" aria-expanded="${S.menu}" aria-controls="nav" aria-label="${t('Menu', 'মেনু')}">${S.menu ? I.close : I.menu}</button>
</div></header>`;
};
const footer = () => `<footer class="foot"><div class="foot-in">
<img class="logo" src="${LOGO}" alt="Biblion">
<div><h2 class="d">${t('Bookstore, café and cultural space', 'বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র')}</h2><p>${t('Books on the ground floor, coffee beside them, and upstairs a room for poetry, films, launches and workshops.', 'নিচতলায় বই আর কফি। দোতলায় কবিতা, সিনেমা, বইয়ের অনুষ্ঠান আর ওয়ার্কশপ।')}</p>
<nav class="foot-nav">${NAV.slice(1).map(([p, en, bn]) => `<a href="#/${p}">${t(en, bn)}</a>`).join('')}</nav></div>
<div><h2 class="d">${t('Opening hours', 'খোলা থাকে')}</h2>${hoursLines()}<p style="margin-top:10px">${openChip()}</p></div>
<div><h2 class="d">${t('Find us', 'ঠিকানা')}</h2><p>${s(SHOP.addr)}</p><div class="chips">${ext(t('Open in Maps', 'ম্যাপে দেখুন'), I.map, 'map')}<a class="chip" href="tel:01700000000">${s(SHOP.phone)}</a><a class="chip" href="mailto:${SHOP.email}">${SHOP.email}</a></div>
<div class="chips social">${ext(t('Facebook', 'ফেসবুক'), '', 'fb')}${ext(t('Instagram', 'ইনস্টাগ্রাম'), '', 'ig')}${ext(t('YouTube', 'ইউটিউব'), '', 'yt')}</div></div>
</div></footer>`;

// ---------- Home ----------
const pHome = () => {
  const first = EVENTS[0]; const news = BOOKS.filter((b) => b.isNew && !b.goods).slice(0, 6);
  return `<div class="wrap">
<section class="opening"><h1 class="d">${t('Bookstore, café and cultural space', 'বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র')}</h1>
<div class="opening-row"><div class="hero-tx">
<p class="lead">${t('Biblion is a neighbourhood bookshop in Mirpur 6. Books downstairs, coffee beside them, and a room upstairs for poetry, films and workshops.', 'মিরপুর ৬-এ আমাদের পাড়ার বইয়ের দোকান। নিচতলায় বই আর কফি, দোতলায় কবিতা, সিনেমা আর ওয়ার্কশপ।')}</p>
<div class="hero-acts"><a class="btn" href="#/books">${t('Browse the books', 'বই দেখুন')}</a><a class="btn quiet" href="#/events">${t('See the events', 'ইভেন্ট দেখুন')}</a></div>
<p class="hero-open">${openChip()}</p></div>
<div class="shelf"><div class="shelf-row">${HERO_SHELF.map((id, i) => `<a class="shelf-b b${i}" href="#/book/${id}" aria-label="${esc(s(book(id).title))}">${coverOf(book(id), L)}</a>`).join('')}</div>
<div class="shelf-board"></div><div class="shelf-tag"><span>${t('On the front table this week', 'এ সপ্তাহে সামনের টেবিলে')}</span><a href="#/books">${t('All books', 'সব বই')}</a></div></div></div>
</section>
<section class="blk">${sec(t('Next at Biblion', 'সামনের ইভেন্ট'), t('All events', 'সব ইভেন্ট'), '#/events')}${nextEvent(first)}</section>
<section class="blk">${sec(t('New on the shelves', 'নতুন এসেছে'), t('All books', 'সব বই'), '#/books')}<div class="grid six">${news.map(item).join('')}</div></section>
<section class="blk">${sec(t('From the café', 'ক্যাফেতে'), t('Full menu', 'পুরো মেনু'), '#/cafe')}
<div class="cafe-home"><div class="cafe-three">${CAFE_PICKS.slice(0, 3).map(cafePick).join('')}</div>
<aside class="cafe-side"><p>${openChip()}</p>${hoursLines()}<p class="quiet-note">${t('Order at the counter and take any free table. Take a book from the shelf while you wait.', 'কাউন্টারে অর্ডার দিয়ে পছন্দের টেবিলে বসুন। চা-কফি আসতে আসতে তাক থেকে একটা বই নিয়ে নিন।')}</p><a class="btn quiet" href="#/cafe">${t('See the menu', 'মেনু দেখুন')}</a></aside></div></section>
<section class="blk">${sec(t('Coming up at Biblion', 'বিবলিওনে আরও যা হচ্ছে'), t('All events', 'সব ইভেন্ট'), '#/events')}<div class="cards three">${EVENTS.slice(1, 4).map(evCard).join('')}</div></section>
<section class="blk">${sec(t('Visit us', 'চলে আসুন'))}${visitBlock()}</section>
</div>`;
};
const cafePick = (i) => `<a class="pick" href="#/cafe"><img class="photo" src="${CAFE_PIC[i.pic]}" alt=""><div class="pick-tx"><h3>${s(i).replace(/ \(.*/, '')}</h3><b>${tk(i.price)}</b>${i.d ? `<p>${s(i.d)}</p>` : ''}</div></a>`;
const visitBlock = () => `<div class="visit"><div class="visit-map">${MAP_SVG}</div><div class="visit-tx">
<div><h3 class="d">${t('Address', 'ঠিকানা')}</h3><p>${s(SHOP.addr)}</p></div>
<div><h3 class="d">${t('Opening hours', 'খোলা থাকে')}</h3>${hoursLines()}</div>
<div class="chips">${ext(t('Open in Maps', 'ম্যাপে দেখুন'), I.map, 'map')}<a class="chip" href="tel:01700000000">${I.phone}${s(SHOP.phone)}</a><a class="chip" href="mailto:${SHOP.email}">${I.mail}${SHOP.email}</a></div></div></div>`;

// ---------- Books ----------
const SORTS = [['new', 'Newest first', 'নতুনগুলো আগে'], ['low', 'Price: low to high', 'দাম: কম থেকে বেশি'], ['high', 'Price: high to low', 'দাম: বেশি থেকে কম'], ['title', 'Title, A to Z', 'নাম অনুযায়ী']];
const hay = (b) => [b.title.en, b.title.bn, b.author.en, b.author.bn, b.pub.en, b.pub.bn, ...CATS.find((c) => c[0] === b.cat).slice(1)].join(' ').toLowerCase();
const listBooks = (cat) => {
  let list = BOOKS.filter((b) => (!cat || b.cat === cat) && (!S.bq.trim() || hay(b).includes(S.bq.trim().toLowerCase())));
  if (S.sort === 'low') list = [...list].sort((a, b) => a.price - b.price);
  if (S.sort === 'high') list = [...list].sort((a, b) => b.price - a.price);
  if (S.sort === 'title') list = [...list].sort((a, b) => s(a.title).localeCompare(s(b.title), L));
  return list;
};
const gridHTML = (cat) => {
  const list = listBooks(cat);
  const count = `<p class="count-line" id="bcount">${t(list.length === 1 ? '1 item' : `${list.length} items`, `${bnNum(list.length)}টি`)}</p>`;
  if (!list.length) return `${count}<div class="empty"><p>${t('Nothing here matches that. Try another word or another shelf.', 'এই নামে কিছু পাইনি। অন্য কিছু লিখে দেখুন, বা অন্য ক্যাটাগরি দেখুন।')}</p><button class="btn quiet" type="button" data-act="bclear">${t('Show everything', 'সব দেখান')}</button></div>`;
  return `${count}<div class="grid">${list.map(item).join('')}</div>`;
};
const pBooks = (r) => {
  const cat = CATS.some((c) => c[0] === r.q.cat) ? r.q.cat : '';
  return `<div class="wrap">
<section class="intro"><h1 class="d">${cat ? catName(cat) : t('Books', 'বই')}</h1><p>${t('Some of what is on our shelves, and a few things to go with them. Books sell in the shop all day, so we check and confirm every order before you pay.', 'আমাদের তাকের কিছু বই, সঙ্গে আরও কিছু জিনিস। দোকানে সারা দিনই বই বিক্রি হয়, তাই পেমেন্টের আগে আমরা অর্ডার মিলিয়ে দেখে কনফার্ম করি।')}</p></section>
<nav class="cats" aria-label="${t('Shelves', 'তাক')}"><a class="chip ${cat ? '' : 'on'}" href="#/books">${t('All', 'সব')}</a>${CATS.map(([id, en, bn]) => `<a class="chip ${cat === id ? 'on' : ''}" href="#/books?cat=${id}">${t(en, bn)}</a>`).join('')}</nav>
<div class="tools"><div class="srch in">${I.search}<input type="search" id="bq" data-bq value="${esc(S.bq)}" placeholder="${t('Title, author or publisher', 'বই, লেখক বা প্রকাশকের নাম')}" aria-label="${t('Search the books', 'বই খুঁজুন')}"></div>
<label class="sortbox"><span>${t('Sort', 'সাজান')}</span><select id="bsort" data-sort>${SORTS.map(([k, en, bn]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${t(en, bn)}</option>`).join('')}</select></label></div>
<div id="bgrid" data-cat="${cat}">${gridHTML(cat)}</div>
</div>`;
};

// ---------- One book ----------
const stepper = (act, id, val, max) => `<div class="count"><button type="button" data-act="${act}" data-id="${id}" data-d="-1" aria-label="${t('One fewer', 'একটি কম')}" ${val <= 1 ? 'disabled' : ''}>−</button><output>${n(val)}</output><button type="button" data-act="${act}" data-id="${id}" data-d="1" aria-label="${t('One more', 'আরও একটি')}" ${val >= max ? 'disabled' : ''}>+</button></div>`;
// A book's photos: the cover, then each inner page on its own (one page to a photo, never two), then the back, each
// in the same frame. Arrows or the small pictures turn them.
const pageNo = (v) => +v[1] * 2 + +v[2] + 1;
const viewName = (v) => (v === 'front' ? t('Front cover', 'সামনের মলাট') : v === 'back' ? t('Back cover', 'পেছনের মলাট') : v[0] === 's' ? t(`Pages inside (${+v[1] * 2 + 1} and ${+v[1] * 2 + 2})`, `ভেতরের পাতা (${bnNum(+v[1] * 2 + 1)} ও ${bnNum(+v[1] * 2 + 2)})`) : t(`A page inside (${pageNo(v)})`, `ভেতরের পাতা (${bnNum(pageNo(v))})`));
// A book's picture box on the page: one picture and the small ones under it to choose from; no other controls on it.
// A tap on the picture opens it full screen, and there it behaves as a "My Day" story does, with no clock: a tap on
// the right goes to the next picture, on the left to the one before, a sideways swipe does the same, short bars along
// the top show where you are, and a swipe down (or Back) leaves. Zooming is as in a photo album: a double tap goes
// straight to the comfortable place for reading (the cover, or a page's print, from side to side) and back out, two
// fingers zoom in and out and move the picture freely, a drag moves it. Zoomed stays zoomed from picture to picture.
let full = null, zoomed = false, lastPointer = '';
const Z = { s: 1, x: 0, y: 0 };
const picBox = (id, v, i, more) => `<button type="button" class="pic-open" data-act="full" data-id="${id}" data-i="${i}" aria-label="${t('See the pictures full screen', 'ছবিগুলো পুরো পর্দায় দেখুন')}"><img ${more || ''} src="${STILL[id].v[v]}" alt="${esc(s(book(id).title))}: ${viewName(v)}" width="1000" height="1250" draggable="false"></button>`;
const zbox = () => document.querySelector('.full .zin');
// The picture is as large as fits the screen whole; zoomed, it is held to the screen's edges (or its middle, while
// it is still the narrower of the two).
const zsize = (b) => { const ar = b.dataset.k[0] === 's' ? 1.5 : 0.8, iw = Math.min(b.clientWidth, b.clientHeight * ar); return [iw, iw / ar]; };
const zdraw = (smooth) => {
  const b = zbox(); if (!b) return;
  const W = b.clientWidth, H = b.clientHeight, img = b.firstElementChild, [iw, ih] = zsize(b);
  Z.s = Math.min(8, Math.max(1, Z.s)); const w = iw * Z.s, h = ih * Z.s;
  Z.x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, Z.x)); Z.y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, Z.y)); zoomed = Z.s > 1.01;
  img.style.width = iw + 'px'; img.style.height = ih + 'px'; img.style.transition = smooth ? 'transform .22s ease-out' : 'none'; img.style.transform = `translate(${Z.x}px, ${Z.y}px) scale(${Z.s})`;
  b.classList.toggle('on', zoomed); b.classList.toggle('gap-v', ih < H - 1); b.classList.toggle('gap-h', iw < W - 1);
};
// The comfortable place: the part of the picture marked for it, from side to side of the screen (on a wide screen, of
// a column no wider than a page is read at, or two for an open book), from its top.
const zland = () => { const b = zbox(), W = b.clientWidth, [iw, ih] = zsize(b), [x0, y0, x1] = b.dataset.z.split(',').map(Number), zw = Math.min(W, b.dataset.k[0] === 's' ? 1500 : 820); Z.s = Math.max(1.25, zw / ((x1 - x0) * iw)); Z.x = (W - zw) / 2 - x0 * iw * Z.s; Z.y = -y0 * ih * Z.s; };
const zoomTo = (on) => { if (on) zland(); else Z.s = 1; zdraw(true); if (on) coachDid('in'); };
// A turned picture slides in from the side it comes from while the one before slides out; the one before stays in
// place until the new one is ready to draw, so the backdrop never flashes through.
const slide = (b, img, old, d) => {
  b.querySelectorAll('.zold').forEach((x) => x.remove()); img.getAnimations().forEach((x) => x.cancel());
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  old.className = 'zold'; old.alt = ''; b.append(old); img.style.visibility = 'hidden';
  const W = b.clientWidth, to = img.style.transform, from = old.style.transform, how = { duration: 260, easing: 'cubic-bezier(.3, .7, .3, 1)' };
  img.decode().catch(() => {}).then(() => {
    img.style.visibility = ''; if (!old.isConnected) return;
    img.animate([{ transform: `translateX(${d * W}px) ${to}` }, { transform: to }], how);
    old.animate([{ transform: from }, { transform: `translateX(${-d * W}px) ${from}` }], how).onfinish = () => old.remove();
  });
};
const fullShow = (d) => {
  const { id, keys, at } = full, v = keys[at], el = document.querySelector('.full'), b = zbox(), img = b.firstElementChild, old = d ? img.cloneNode() : null;
  img.src = STILL[id].v[v] || STILL[id].w[v]; img.alt = `${s(book(id).title)}: ${viewName(v)}`; b.dataset.k = v; b.dataset.z = STILL[id].z[v];
  el.querySelectorAll('.zseg i').forEach((x, k) => x.classList.toggle('on', k === at));
  el.querySelector('.full-cap span').textContent = `${viewName(v)} · ${n(at + 1)} / ${n(keys.length)}`;
  el.querySelector('.full-go.prev').disabled = !at; el.querySelector('.full-go.next').disabled = at === keys.length - 1;
  if (zoomed) zland(); else Z.s = 1; zdraw(false); coachDraw(); if (old) slide(b, img, old, d);
};
const zturn = (d) => { const at = full.at + d; if (at < 0 || at >= full.keys.length) return false; full.at = at; fullShow(d); return true; };
// On a screen wider than it is tall, the inner pages are shown as the open book, both pages together (owner's choice,
// 11 Dec 2026); on a phone held upright, one page to a photo. Opening adds a step to the phone's history, so the Back gesture (or button) leaves the full screen and nothing more.
const fullOpen = (id, i) => {
  const st = STILL[id], one = Object.keys(st.v), wide = innerWidth > innerHeight && Object.keys(st.w).length, keys = wide ? one.filter((k) => k[0] !== 'p').flatMap((k) => (k === 'front' ? [k, ...Object.keys(st.w)] : [k])) : one;
  full = { id, keys, at: Math.max(0, keys.indexOf(wide && one[i][0] === 'p' ? 's' + one[i][1] : one[i])), hist: false, touch: lastPointer === 'touch' }; zoomed = false;
  document.body.insertAdjacentHTML('beforeend', `<div class="full${lastPointer === 'mouse' ? ' mousy' : ''}" role="dialog" aria-modal="true" aria-label="${esc(s(book(id).title))}" style="background:${st.bg}"><div class="zin"><img alt="" width="1000" height="1250" draggable="false"></div>
<div class="zseg" aria-hidden="true">${full.keys.map(() => '<i></i>').join('')}</div>
<button type="button" class="full-x" data-act="fullx" aria-label="${t('Close', 'বন্ধ করুন')}">×</button>
<button type="button" class="full-go prev" data-act="fullgo" data-d="-1" aria-label="${t('Back', 'আগের ছবি')}">‹</button><button type="button" class="full-go next" data-act="fullgo" data-d="1" aria-label="${t('Next', 'পরের ছবি')}">›</button>
<p class="full-cap" aria-live="polite"><span></span></p></div>`);
  document.documentElement.classList.add('fullon');
  try { history.pushState({ full: 1 }, ''); full.hist = true; } catch (e) { /* no history here: the close button and a swipe down still leave */ }
  fullShow(0); document.querySelector('.full-x').focus({ preventScroll: true });
};
// Leaving puts the page's own picture box on the picture last seen.
const fullShut = () => {
  const k = full.keys[full.at], at = Object.keys(STILL[full.id].v).indexOf(k[0] === 's' ? `p${k[1]}0` : k); full = null; zoomed = false; fingers.clear(); move = null; clearTimeout(tapTimer);
  document.querySelector('.full').remove(); document.documentElement.classList.remove('fullon');
  const small = document.querySelectorAll('.gal-t, .turn-t')[at]; if (small) small.click();
  const box = document.querySelector('.pic-open'); if (box) box.focus({ preventScroll: true });
};
const fullExit = () => { if (full.hist) history.back(); else fullShut(); };
window.addEventListener('popstate', () => { if (full) fullShut(); });
window.addEventListener('resize', () => { if (full) { if (zoomed) zland(); zdraw(false); } });
document.addEventListener('keydown', (e) => { if (!full) return; if (e.key === 'Escape') fullExit(); else if (e.key === 'ArrowRight') zturn(1); else if (e.key === 'ArrowLeft') zturn(-1); });
// The first time someone opens a picture with a finger (known from the tap itself, not from what the phone says of
// itself), a hand shows the two moves worth teaching, one after the
// other: a tap on the right for the next picture, then a double tap to zoom. It keeps showing the move until they
// make that very move, and nothing else works in the picture until then (Back still leaves). Once both are done it
// is remembered on the phone and never shown again.
const COACH = { next: ['Tap this side for the next page', 'পরের পাতার জন্য এই পাশে চাপ দিন'], in: ['Double-tap to zoom in and read', 'বড় করে পড়তে দুবার চাপ দিন'] };
const HAND = '<svg viewBox="0 0 52 56" aria-hidden="true"><path d="M17 32V9a4.5 4.5 0 0 1 9 0v12a4 4 0 0 1 7.5 1.2 4 4 0 0 1 7 1.6 3.8 3.8 0 0 1 6.5 2.7V37a14 14 0 0 1-14 14h-5a12 12 0 0 1-9.6-4.8L5.5 36.5a3.5 3.5 0 0 1 5.3-4.5l6.2 5.5z"/></svg>';
let toLearn = ['next', 'in'];
try { if (localStorage.getItem('biblion-hand')) toLearn = []; } catch (e) { /* not remembered: shown once each visit */ }
const coachStep = () => (full && full.touch ? toLearn.find((k) => k !== 'next' || full.at < full.keys.length - 1) : undefined);
const coachDraw = () => {
  const old = document.querySelector('.coach'), k = coachStep();
  if (old && old.dataset.k === k) return; if (old) old.remove(); if (!k) return;
  document.querySelector('.full').insertAdjacentHTML('beforeend', `<div class="coach c-${k}" data-k="${k}" role="status"><div class="coach-at"><span class="coach-hand"><i></i><i></i>${HAND}</span><p>${t(...COACH[k])}</p><span class="coach-n" aria-hidden="true">${Object.keys(COACH).map((x) => `<b class="${x === k ? 'on' : ''}"></b>`).join('')}</span></div></div>`);
};
const coachDid = (what) => { if (coachStep() !== what) return; toLearn = toLearn.filter((k) => k !== what); if (!toLearn.length) { try { localStorage.setItem('biblion-hand', '1'); } catch (e) { /* fine */ } } coachDraw(); };
const fingers = new Map(); let move = null, tapTimer = 0, tapAt = 0;
const twoOf = (b) => { const [p, q] = [...fingers.values()], r = b.getBoundingClientRect(); return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), mx: (p[0] + q[0]) / 2 - r.left, my: (p[1] + q[1]) / 2 - r.top }; };
document.addEventListener('pointerdown', (e) => {
  lastPointer = e.pointerType; const b = e.target.closest('.zin'); if (!b) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  move = fingers.size === 2 ? { two: twoOf(b), s: Z.s, x: Z.x, y: Z.y } : { x0: e.clientX, y0: e.clientY, x: Z.x, y: Z.y, was: zoomed, far: false };
});
document.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId) || !move) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (move.two) {
    if (fingers.size < 2 || coachStep()) return;
    // The place between the fingers stays under them while the picture grows or shrinks.
    const now = twoOf(zbox()), s = Math.min(8, Math.max(1, move.s * now.d / move.two.d));
    Z.x = now.mx - (move.two.mx - move.x) * s / move.s; Z.y = now.my - (move.two.my - move.y) * s / move.s; Z.s = s; zdraw(false);
  } else {
    const dx = e.clientX - move.x0, dy = e.clientY - move.y0; if (Math.hypot(dx, dy) > 8) move.far = true;
    if (move.was && move.far && !coachStep()) { Z.x = move.x + dx; Z.y = move.y + dy; zdraw(false); }
  }
});
const lift = (e) => {
  if (!fingers.has(e.pointerId)) return;
  const [x, y] = fingers.get(e.pointerId); fingers.delete(e.pointerId);
  const m = move; if (fingers.size || !m) return; move = null;
  if (m.two || e.type === 'pointercancel' || !full) return;
  const dx = x - m.x0, dy = y - m.y0, c = coachStep();
  if (m.far) {
    if (m.was || c) return;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) zturn(dx < 0 ? 1 : -1); else if (dy > 70 && dy > 1.5 * Math.abs(dx)) fullExit();
    return;
  }
  // A second tap soon after the first is a double tap (zoom); a tap left alone turns the picture.
  clearTimeout(tapTimer);
  if (Date.now() - tapAt < 300) { tapAt = 0; if (c !== 'next') zoomTo(!zoomed); return; }
  const d = x < zbox().clientWidth / 3 ? -1 : 1;
  if (c) { if (c === 'next' && d > 0 && zturn(1)) coachDid('next'); else if (c === 'in') tapAt = Date.now(); return; }
  tapAt = Date.now(); tapTimer = setTimeout(() => zturn(d), 280);
};
document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);
// On a computer: the wheel with Ctrl held (or a pinch on a trackpad) zooms round the pointer.
document.addEventListener('wheel', (e) => {
  const b = e.target.closest && e.target.closest('.zin'); if (!b || !e.ctrlKey) return;
  e.preventDefault(); const mx = e.clientX, my = e.clientY, s = Math.min(8, Math.max(1, Z.s * Math.exp(-e.deltaY / 200)));
  Z.x = mx - (mx - Z.x) * s / Z.s; Z.y = my - (my - Z.y) * s / Z.s; Z.s = s; zdraw(false);
}, { passive: false });
const gallery = (b) => {
  const st = STILL[b.id]; if (!st) return `<div class="plate big">${coverOf(b, L)}</div>`;
  const keys = Object.keys(st.v);
  return `<div class="plate big gal"><div class="gal-main" style="background:${st.bg}">${picBox(b.id, 'front', 0, 'id="galimg"')}</div>
<div class="gal-row" role="group" aria-label="${t('Photos of this book', 'বইটির ছবি')}">${keys.map((v, i) => `<button type="button" class="gal-t${i ? '' : ' on'}" style="background:${st.bg}" data-act="gal" data-id="${b.id}" data-k="${v}" aria-pressed="${!i}" aria-label="${viewName(v)}"><img src="${st.v[v]}" alt=""></button>`).join('')}</div>
<p class="fine zhint">${t('Tap the picture to see it full screen and read the pages.', 'পুরো পর্দায় দেখতে ও পাতা পড়তে ছবিতে চাপ দিন।')}</p></div>`;
};
const pBook = (r) => {
  const b = book(r.id); if (!b) return pMissing();
  const [sc, sx] = stockOf(b); const qv = Math.min(S.q[b.id] || 1, maxQty(b));
  const sub = { in: t('As of this morning. We check again when you order.', 'আজ সকালের হিসাব। অর্ডার করলে আবার মিলিয়ে দেখব।'), few: t('As of this morning. We check again when you order.', 'আজ সকালের হিসাব। অর্ডার করলে আবার মিলিয়ে দেখব।'), order: t('Not on the shelf now. We bring it from the publisher for you.', 'এখন দোকানে নেই। প্রকাশকের কাছ থেকে আনিয়ে দেব।') }[sc];
  const like = [...BOOKS.filter((x) => x.cat === b.cat && x.id !== b.id), ...BOOKS.filter((x) => x.cat !== b.cat && !x.goods)].slice(0, 4);
  const facts = b.goods ? (b.pages ? `<dt>${t('Pages', 'পৃষ্ঠা')}</dt><dd>${n(b.pages)}</dd>` : '')
    : `<dt>${t('Publisher', 'প্রকাশক')}</dt><dd>${s(b.pub)}</dd><dt>${t('Language', 'ভাষা')}</dt><dd>${b.lang === 'bn' ? t('Bangla', 'বাংলা') : t('English', 'ইংরেজি')}</dd><dt>${t('Pages', 'পৃষ্ঠা')}</dt><dd>${n(b.pages)}</dd>`;
  return `<div class="wrap">
<a class="back" href="#/books?cat=${b.cat}">← ${catName(b.cat)}</a>
<div class="bookpage"><div class="detail">${gallery(b)}
<div class="book-head"><h1 class="d">${esc(s(b.title))}</h1><p class="by">${esc(s(b.author))}</p>
<p class="bigprice">${tk(b.price)}</p><p class="stock ${sc} big"><i></i>${sx}</p><p class="fine tight">${sub}</p></div>
<div class="stick"><b>${tk(b.price)}</b><button class="btn" type="button" data-act="add" data-id="${b.id}">${t('Add to cart', 'কার্টে যোগ করুন')}</button></div></div>
<div class="buy"><div class="buy-row"><div><span class="lbl">${t('How many', 'কয়টি নেবেন')}</span>${stepper('bq', b.id, qv, maxQty(b))}</div>
<button class="btn grow" type="button" data-act="add" data-id="${b.id}" data-q="1">${t('Add to cart', 'কার্টে যোগ করুন')}</button></div>
<div class="getit"><h2>${t('Collect from the shop or get it delivered', 'দোকান থেকে নিন, অথবা ডেলিভারি নিন')}</h2>
<p>${I.shop}<span><b>${t('Collect at Biblion', 'বিবলিওন থেকে নিলে')}</b> ${t('Free', 'ফ্রি')}</span></p><p>${I.bike}<span><b>${t('Delivery in Dhaka', 'ঢাকার ভেতরে ডেলিভারি')}</b> ${tk(SHOP.delivery)}</span></p></div>
<p class="fine">${t('We confirm every order by phone or email before you pay.', 'পেমেন্টের আগে আমরা ফোন বা ইমেইলে অর্ডার কনফার্ম করি।')}</p></div>
<div class="about-book"><div class="desc"><p>${s(b.desc)}</p></div>${facts ? `<dl class="specs">${facts}</dl>` : ''}</div></div>
<section class="blk">${sec(t('You may also like', 'এগুলোও দেখতে পারেন'))}<div class="grid">${like.map(item).join('')}</div></section>
</div>`;
};

// ---------- Cart and checkout ----------
const fee = () => (S.get === 'delivery' ? SHOP.delivery : 0);
const payName = (k, get) => ({ bkash: t('bKash', 'বিকাশ'), gateway: t('Card or other wallets', 'কার্ড বা অন্য ওয়ালেট'), cash: get === 'delivery' ? t('Cash on delivery', 'ক্যাশ অন ডেলিভারি') : t('Pay when you collect', 'নেওয়ার সময় দোকানে পেমেন্ট') }[k]);
const pCart = () => {
  const ids = Object.keys(S.cart);
  if (!ids.length) return `<div class="wrap"><section class="intro one"><h1 class="d">${t('Your cart', 'আপনার কার্ট')}</h1></section><div class="empty tall"><p>${t('Your cart is empty.', 'কার্টে এখনো কিছু নেই।')}</p><a class="btn" href="#/books">${t('Browse the books', 'বই দেখুন')}</a></div></div>`;
  const sub = cartSub(); const total = sub + fee();
  const rows = ids.map((id) => { const b = book(id); const q = S.cart[id]; return `<li class="line"><a class="line-pic" href="#/book/${id}">${coverOf(b, L)}</a><div class="line-tx"><a href="#/book/${id}"><b>${esc(s(b.title))}</b></a><span>${esc(s(b.author))}</span>${stockLine(b)}</div>
<div class="line-q">${stepper('cq', id, q, maxQty(b))}<button class="rm" type="button" data-act="rm" data-id="${id}">${t('Remove', 'বাদ দিন')}</button></div><b class="line-p">${tk(b.price * q)}</b></li>`; }).join('');
  const addr = `<div class="steps addr">${field('co.addr', t('Address', 'ঠিকানা'), 'House 12, Road 4, Section 10, Mirpur', 'বাড়ি ১২, রোড ৪, সেকশন ১০, মিরপুর')}${field('co.note', t('Anything the rider should know (optional)', 'রাইডারকে কিছু বলার থাকলে লিখুন'), '', '')}</div>`;
  return `<div class="wrap">
<section class="intro one"><h1 class="d">${t('Your cart', 'আপনার কার্ট')}</h1></section>
<div class="checkout"><div class="co-main">
<section class="step"><h2 class="d"><i>${n(1)}</i>${t('What you are ordering', 'যা অর্ডার করছেন')}</h2><ul class="lines">${rows}</ul></section>
<section class="step form"><h2 class="d"><i>${n(2)}</i>${t('How you will get it', 'কীভাবে নেবেন')}</h2><div class="pay">
${opt('get', 'collect', S.get === 'collect', t('Collect at Biblion', 'বিবলিওন থেকে নেব'), t('Free. We tell you when it is ready.', 'ফ্রি। রেডি হলে জানিয়ে দেব।'))}
${opt('get', 'delivery', S.get === 'delivery', t('Delivery in Dhaka', 'ঢাকার ভেতরে ডেলিভারি'), t(`Tk ${SHOP.delivery}. Usually 1–2 days after we confirm.`, `${bnNum(SHOP.delivery)} টাকা। কনফার্ম করার পর সাধারণত ১–২ দিন লাগে।`), addr)}
</div></section>
<section class="step form"><h2 class="d"><i>${n(3)}</i>${t('How you will pay', 'পেমেন্ট কীভাবে করবেন')}</h2><div class="pay">
${opt('pay', 'bkash', S.pay === 'bkash', t('bKash', 'বিকাশ'), t('We send the amount and our merchant number when we confirm.', 'কত টাকা আর কোন নম্বরে পাঠাবেন, কনফার্ম করার সময় জানিয়ে দেব।'))}
${opt('pay', 'gateway', S.pay === 'gateway', t('Card or other wallets', 'কার্ড বা অন্য ওয়ালেট'), t('Visa, Mastercard, Nagad, Rocket. We send a payment link when we confirm.', 'ভিসা, মাস্টারকার্ড, নগদ, রকেট। কনফার্ম করার সময় পেমেন্ট লিংক পাঠিয়ে দেব।'))}
${S.get === 'delivery' ? opt('pay', 'cash', S.pay === 'cash', t('Cash on delivery', 'ক্যাশ অন ডেলিভারি'), t('Pay the rider when the parcel arrives.', 'পার্সেল হাতে পেয়ে রাইডারকে টাকা দেবেন।')) : opt('pay', 'cash', S.pay === 'cash', t('Pay when you collect', 'নেওয়ার সময় দোকানে পেমেন্ট'), t('Cash, bKash or card at the counter.', 'কাউন্টারে ক্যাশ, বিকাশ বা কার্ড, যেভাবে সুবিধা।'))}
</div>
<h3 class="sub">${t('Your details', 'আপনার তথ্য')}</h3>
<div class="two-up"><div>${field('co.name', t('Your name', 'আপনার নাম'), 'Rafiul Hasan', 'রাফিউল হাসান')}</div><div>${field('co.mobile', t('Mobile number', 'মোবাইল নম্বর'), '01711-000000', '০১৭১১-০০০০০০', 'inputmode="tel"')}</div></div>
${field('co.email', t('Email', 'ইমেইল'), 'rafiul@example.com', undefined, 'inputmode="email"')}
<p class="fine">${t('No account needed. We use these only to confirm this order.', 'অ্যাকাউন্ট খুলতে হবে না। শুধু এই অর্ডার কনফার্ম করার জন্যই এগুলো লাগবে।')}</p></section>
</div>
<aside class="co-sum"><h2 class="d">${t('Total', 'মোট')}</h2>
<dl class="sum2"><dt>${t('Subtotal', 'সাবটোটাল')} <small>${t(cartCount() === 1 ? '1 item' : `${cartCount()} items`, `${bnNum(cartCount())}টি`)}</small></dt><dd id="co-sub">${tk(sub)}</dd>
<dt>${S.get === 'delivery' ? t('Delivery in Dhaka', 'ডেলিভারি') : t('Collect at Biblion', 'দোকান থেকে নেবেন')}</dt><dd id="co-fee">${fee() ? tk(fee()) : t('Free', 'ফ্রি')}</dd>
<dt class="tot">${t('Total', 'মোট')}</dt><dd class="tot" id="co-total">${tk(total)}</dd></dl>
<button class="btn submit" type="button" data-act="place"><span>${t('Place order', 'অর্ডার করুন')}</span><span>${tk(total)}</span></button>
<p class="fine key">${I.phone}<span>${t('You pay nothing now. We confirm by phone or email first.', 'এখন কোনো টাকা দিতে হবে না। আগে আমরা ফোন বা ইমেইলে কনফার্ম করব।')}</span></p></aside>
</div></div>`;
};
const pOrder = (r) => {
  const o = S.orders[r.id]; if (!o) return pMissing();
  const del = o.get === 'delivery';
  const steps = [t('Received', 'অর্ডার পেয়েছি'), t('Confirmed', 'কনফার্ম'), del ? t('On the way', 'রওনা হয়েছে') : t('Ready to collect', 'রেডি'), del ? t('Delivered', 'পৌঁছে গেছে') : t('Collected', 'নিয়ে গেছেন')];
  const at = o.paid ? 2 : 1;
  const payStep = { bkash: [t('You pay by bKash', 'বিকাশে পেমেন্ট করবেন'), t('We send the amount and our merchant number with the confirmation.', 'কত টাকা আর কোন নম্বরে পাঠাবেন, কনফার্ম করার সময় জানিয়ে দেব।')],
    gateway: [t('You pay online', 'অনলাইনে পেমেন্ট করবেন'), t('We send a payment link with the confirmation.', 'কনফার্ম করার সময় পেমেন্ট লিংক পাঠিয়ে দেব।')],
    cash: del ? [t('You pay the rider', 'রাইডারকে টাকা দেবেন'), t('In cash, when the parcel arrives.', 'পার্সেল হাতে পেয়ে, ক্যাশে।')] : [t('You pay at the counter', 'কাউন্টারে পেমেন্ট করবেন'), t('Cash, bKash or card, when you collect.', 'নিতে এসে ক্যাশ, বিকাশ বা কার্ডে।')] }[o.pay];
  const last = del ? [t('It comes to your door', 'বাসায় পৌঁছে যাবে'), t('Usually 1–2 days after we confirm.', 'কনফার্ম করার পর সাধারণত ১–২ দিন লাগে।')] : [t('You collect it at Biblion', 'বিবলিওন থেকে নিয়ে যাবেন'), t('We tell you when it is ready, and keep it for 7 days.', 'রেডি হলে জানিয়ে দেব। ৭ দিন আপনার জন্য রেখে দেব।')];
  const nexts = [[t('We check the shelf and confirm', 'দোকানে মিলিয়ে দেখে কনফার্ম করব'), t('Within a few hours, by phone or email.', 'কয়েক ঘণ্টার মধ্যে ফোন বা ইমেইলে জানাব।')], payStep, last];
  const gw = o.pay === 'gateway' ? (o.paid ? `<div class="gwbox paid">${I.check}<span>${t('Payment received (example).', 'পেমেন্ট পেয়েছি (নমুনা)।')}</span></div>` : `<div class="gwbox"><p>${t('When we confirm, you get a payment link. This is what that page will look like.', 'কনফার্ম করার সময় একটা পেমেন্ট লিংক পাবেন। পেজটা দেখতে এরকম হবে।')}</p><a class="btn quiet" href="#/pay/${o.id}">${t('See the payment page (example)', 'পেমেন্ট পেজ দেখুন (নমুনা)')}</a></div>`) : '';
  return `<div class="wrap after">
<h1 class="d">${t('Order received', 'অর্ডার পেয়েছি')}</h1>
<p class="lead">${t('We’ll check that everything is on the shelf and confirm within a few hours.', 'সব কিছু দোকানে আছে কি না দেখে কয়েক ঘণ্টার মধ্যে কনফার্ম করব।')}</p>
<div class="recv order"><div class="ord-top"><div><span class="lbl">${t('Order number', 'অর্ডার নম্বর')}</span><b class="code ordno">${o.id}</b></div>
<ol class="track">${steps.map((x, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><i></i><span>${x}</span></li>`).join('')}</ol></div>
<div class="recv-body"><div class="nexts"><h2 class="d">${t('What happens next', 'এরপর যা হবে')}</h2><ol class="tl">${nexts.map(([a, b], i) => `<li class="${i === 0 && !o.paid ? 'now' : i === 0 || (i === 1 && o.paid) ? 'done' : ''}"><b>${a}</b><span>${b}</span></li>`).join('')}</ol>${gw}</div>
<dl class="sum">${o.items.map(([id, q]) => `<dt>${esc(s(book(id).title))} <small>× ${n(q)}</small></dt><dd>${tk(book(id).price * q)}</dd>`).join('')}
<dt>${del ? t('Delivery in Dhaka', 'ডেলিভারি') : t('Collect at Biblion', 'দোকান থেকে নেবেন')}</dt><dd>${o.fee ? tk(o.fee) : t('Free', 'ফ্রি')}</dd>
<dt class="tot">${t('Total', 'মোট')}</dt><dd class="tot">${tk(o.total)}</dd>
<dt>${t('Payment', 'পেমেন্ট')}</dt><dd>${payName(o.pay, o.get)}</dd>
<dt>${t('Name', 'নাম')}</dt><dd>${esc(o.name)}</dd><dt>${t('Mobile', 'মোবাইল')}</dt><dd>${esc(o.mobile)}</dd>${del ? `<dt>${t('Address', 'ঠিকানা')}</dt><dd>${esc(o.addr)}</dd>` : ''}</dl></div></div>
<p class="fine">${t(`Need to change something? Call ${SHOP.phone.en} with your order number.`, `কিছু বদলাতে চাইলে ${SHOP.phone.bn} নম্বরে ফোন করে অর্ডার নম্বরটা বলুন।`)}</p>
<div class="hero-acts"><a class="btn quiet" href="#/books">${t('Back to the books', 'আরও বই দেখুন')}</a></div>
</div>`;
};
const pPay = (r) => {
  const o = S.orders[r.id]; if (!o) return pMissing();
  const tab = S.gwTab;
  const tabs = [['card', t('Card', 'কার্ড')], ['wallet', t('Mobile wallet', 'মোবাইল ওয়ালেট')], ['bank', t('Internet banking', 'ইন্টারনেট ব্যাংকিং')]];
  const body = tab === 'card' ? `${field('gw.card', t('Card number', 'কার্ড নম্বর'), '4242 4242 4242 4242', '৪২৪২ ৪২৪২ ৪২৪২ ৪২৪২', 'inputmode="numeric"')}<div class="two-up"><div>${field('gw.exp', t('Expiry', 'মেয়াদ'), '12 / 29', '১২ / ২৯')}</div><div>${field('gw.cvv', t('Security code', 'কার্ডের পেছনের ৩ সংখ্যা'), '123', '১২৩')}</div></div>${field('gw.name', t('Name on the card', 'কার্ডে লেখা নাম'), 'Rafiul Hasan', 'রাফিউল হাসান')}`
    : tab === 'wallet' ? `<div class="wallets">${[t('Nagad', 'নগদ'), t('Rocket', 'রকেট'), t('Upay', 'উপায়'), t('bKash', 'বিকাশ')].map((w, i) => `<span class="wallet ${i === 0 ? 'on' : ''}">${w}</span>`).join('')}</div>${field('gw.wal', t('Wallet number', 'ওয়ালেট নম্বর'), '01711-000000', '০১৭১১-০০০০০০')}`
      : `<label for="gwbank">${t('Your bank', 'আপনার ব্যাংক')}</label><select id="gwbank" class="sel"><option>${t('Sample Bank PLC', 'নমুনা ব্যাংক পিএলসি')}</option><option>${t('Example City Bank', 'উদাহরণ সিটি ব্যাংক')}</option></select>`;
  return `<div class="wrap gw"><div class="gwcard form"><div class="recv-band">${I.clock}<span>${t('Example only. On the real site this is the payment company’s own secure page. Nothing is charged here.', 'এটি শুধু নমুনা। আসল সাইটে এখানে পেমেন্ট কোম্পানির নিজস্ব পেজ থাকবে। এখানে কোনো টাকা কাটা হবে না।')}</span></div>
<div class="gw-in"><div class="gw-top"><span class="gw-brand">${I.lock}${t('SamplePay', 'নমুনা পে')}</span><div class="gw-amt"><span>${t('Biblion · order', 'বিবলিওন · অর্ডার')} <b class="code">${o.id}</b></span><b>${tk(o.total)}</b></div></div>
<div class="gw-tabs" role="tablist">${tabs.map(([k, x]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-act="gwtab" data-k="${k}">${x}</button>`).join('')}</div>
${body}
<button class="btn submit" type="button" data-act="gwpay" data-id="${o.id}"><span>${t('Pay', 'পেমেন্ট করুন')}</span><span>${tk(o.total)}</span></button>
<a class="back mid" href="#/order/${o.id}">← ${t('Back to the order', 'অর্ডারে ফিরে যান')}</a></div></div></div>`;
};

// ---------- Café ----------
const pCafe = () => `<div class="wrap">
<section class="intro"><h1 class="d">${t('The café', 'ক্যাফে')}</h1><p>${t('Coffee, tea and something to eat, right beside the bookshelves. Order at the counter and take any free table.', 'বইয়ের তাকের পাশেই কফি, চা আর হালকা খাবার। কাউন্টারে অর্ডার দিয়ে পছন্দের টেবিলে বসে পড়ুন।')}</p></section>
<div class="cafe-bar"><span>${openChip()}</span><span class="note">${I.shop}${t('No online orders. Order at the counter.', 'অনলাইনে অর্ডার নেওয়া হয় না। কাউন্টারে এসে অর্ডার করুন।')}</span></div>
<section class="blk first">${sec(t('What people order most', 'যেগুলো সবচেয়ে বেশি চলে'))}<div class="cafe-four">${CAFE_PICKS.map(cafePick).join('')}</div></section>
<section class="blk">${sec(t('The menu', 'মেনু'))}<div class="menu notch-card">${MENU.map((g) => `<div class="menu-g"><h3 class="d">${s(g.name)}</h3><ul>${g.items.map((i) => `<li><span>${s(i)}</span><i></i><b>${tk(i.price)}</b></li>`).join('')}</ul></div>`).join('')}
<div class="menu-g card-note"><h3 class="d">${t('Member card', 'মেম্বার কার্ড')}</h3><p>${t('Every 10th drink is free. Ask for a card at the counter.', 'নয়টা ড্রিংক নিলে দশ নম্বরটা ফ্রি। কাউন্টারে কার্ড চেয়ে নিন।')}</p><div class="punch">${Array.from({ length: 10 }, (_, i) => `<i class="${i < 6 ? 'on' : ''} ${i === 9 ? 'free' : ''}"></i>`).join('')}</div></div></div>
<p class="fine">${t('Prices include VAT. (Made-up menu for this sample.)', 'দামের মধ্যে ভ্যাট ধরা আছে। (নমুনা মেনু)')}</p></section>
<section class="blk">${sec(t('The space', 'বসার জায়গা'))}<div class="three-up">
<div class="plain"><h3 class="d">${t('Reading tables', 'পড়ার টেবিল')}</h3><p>${t('Six tables by the window. Take a book from the shelf and read for as long as you like.', 'জানালার পাশে ছয়টা টেবিল। তাক থেকে বই নিয়ে যতক্ষণ খুশি পড়ুন।')}</p></div>
<div class="plain"><h3 class="d">${t('Quiet corner', 'নিরিবিলি কর্নার')}</h3><p>${t('Two armchairs at the back and no music, for people who came to read or write.', 'পেছনের দিকে দুটো আরামের চেয়ার, গান বাজে না। পড়তে বা লিখতে চাইলে এখানে বসুন।')}</p></div>
<div class="plain"><h3 class="d">${t('Plugs and wifi', 'চার্জ আর ওয়াইফাই')}</h3><p>${t('A plug point at every table. The wifi password is printed on your receipt.', 'প্রতিটা টেবিলে চার্জ দেওয়ার ব্যবস্থা আছে। ওয়াইফাই পাসওয়ার্ড রিসিটে লেখা থাকে।')}</p></div></div>
<div class="hours-strip"><div><h3 class="d">${t('Opening hours', 'খোলা থাকে')}</h3>${hoursLines()}</div><a class="btn quiet" href="#/about">${t('How to find us', 'ঠিকানা দেখুন')}</a></div></section>
</div>`;

// ---------- Events ----------
const pEvents = () => {
  const first = EVENTS[0];
  const months = [[t('December', 'ডিসেম্বর'), 2026, EVENTS.slice(1, 3)], [t('January', 'জানুয়ারি'), 2027, EVENTS.slice(3)]];
  return `<div class="wrap">
<section class="intro"><h1 class="d">${t('Events at Biblion', 'বিবলিওনের ইভেন্ট')}</h1><p>${t('Poetry evenings, film nights, book launches and workshops, upstairs from the café in Mirpur. Seats are few, so register early.', 'কবিতা, সিনেমা, নতুন বই আর ওয়ার্কশপ। মিরপুরে, আমাদের ক্যাফের ওপরতলায়। সিট কম থাকে, তাই আগেই রেজিস্ট্রেশন করে ফেলুন।')}</p></section>
${nextEvent(first)}
${months.map(([m, y, list]) => `<section class="month"><h2 class="d">${m} <span>${n(y)}</span></h2><div class="cards">${list.map(evCard).join('')}</div></section>`).join('')}
</div>`;
};
const evForm = (e) => {
  if (e.state === 'out') return `<div class="form soldbox"><h2 class="d">${t('All seats taken', 'সিট নেই')}</h2><p>${t('Every seat for this event is taken. If one comes free we will say so here.', 'এই ইভেন্টের সব সিট বুক হয়ে গেছে। কোনো সিট খালি হলে এখানেই জানাব।')}</p><a class="btn quiet" href="#/events">${t('See other events', 'অন্য ইভেন্ট দেখুন')}</a></div>`;
  const max = Math.min(e.left || 6, 6); const seats = Math.min(S.seats[e.id] || (e.price ? 2 : 1), max); const total = e.price * seats;
  const way = e.price ? (S.evPay[e.id] || 'bkash') : 'free';
  const num = n(SHOP.bkash); const k = `ev.${e.id}.`;
  const copy = `<button type="button" class="copy" data-act="copy">${I.copy}${t('Copy', 'কপি')}</button>`;
  const bk = `<div class="steps"><ol>
<li>${t('Open the bKash app and tap <b>Payment</b>.', 'বিকাশ অ্যাপ খুলে <b>পেমেন্ট</b>-এ যান।')}</li>
<li>${t('Enter Biblion’s merchant number:', 'বিবলিওনের মার্চেন্ট নম্বর দিন:')}<div class="copyrow">${num}${copy}</div></li>
<li>${t(`Amount: <b>Tk ${total}</b>. Reference: your mobile number.`, `টাকার পরিমাণ: <b>${bnNum(total)} টাকা</b>। রেফারেন্সে আপনার মোবাইল নম্বর দিন।`)}</li>
<li>${t('Confirm with your PIN. bKash then shows a Transaction ID.', 'পিন দিয়ে পেমেন্ট করুন। বিকাশ থেকে একটি ট্রানজেকশন আইডি পাবেন।')}</li></ol>
${field(k + 'txn', t('bKash Transaction ID', 'বিকাশ ট্রানজেকশন আইডি'), '9KL4T7X2QA', undefined, 'data-latin-ok')}</div>`;
  const bank = `<div class="steps">${t(`Send <b>Tk ${total}</b> to this account from your bank’s app or any branch.`, `আপনার ব্যাংকের অ্যাপ বা যেকোনো শাখা থেকে এই অ্যাকাউন্টে <b>${bnNum(total)} টাকা</b> পাঠান।`)}
<dl class="bank"><dt>${t('Account name', 'অ্যাকাউন্টের নাম')}</dt><dd>${t('Biblion (made up)', 'বিবলিওন (নমুনা)')}</dd><dt>${t('Bank', 'ব্যাংক')}</dt><dd>${t('Sample Bank PLC, Mirpur branch', 'নমুনা ব্যাংক পিএলসি, মিরপুর শাখা')}</dd><dt>${t('Routing number', 'রাউটিং নম্বর')}</dt><dd>${n('000000000')}</dd></dl>
<label style="margin-top:10px">${t('Account number', 'অ্যাকাউন্ট নম্বর')}</label><div class="copyrow" style="margin-top:0">${n('0000 1234 5678')}${copy}</div>
${field(k + 'from', t('Name on the account you sent from', 'কোন নামের অ্যাকাউন্ট থেকে পাঠিয়েছেন'), 'Rafiul Hasan', 'রাফিউল হাসান')}</div>`;
  const g = 'evpay:' + e.id;
  return `<form class="form" id="regform" style="--ac:${e.accent}" data-form="reg"><h2 class="d">${t('Register', 'রেজিস্ট্রেশন')}</h2>
${field(k + 'name', t('Your name', 'আপনার নাম'), 'Rafiul Hasan', 'রাফিউল হাসান')}
${field(k + 'mobile', t('Mobile number', 'মোবাইল নম্বর'), '01711-000000', '০১৭১১-০০০০০০', 'inputmode="tel"')}
${field(k + 'email', t('Email', 'ইমেইল'), 'rafiul@example.com', undefined, 'inputmode="email"')}
<label>${t('Seats', 'সিট')}</label><div class="count">${stepper('seat', e.id, seats, max).replace('<div class="count">', '').replace(/<\/div>$/, '')}<span>${e.price ? t(`Tk ${e.price} each`, `প্রতি সিট ${bnNum(e.price)} টাকা`) : t('Free', 'ফ্রি')}</span></div>
${e.price ? `<fieldset><legend>${t('How you will pay', 'পেমেন্ট কীভাবে করবেন')}</legend><div class="pay">
${opt(g, 'bkash', way === 'bkash', t('bKash', 'বিকাশ'), t('Pay now from your phone', 'এখনই ফোন থেকে পেমেন্ট করুন'), bk)}
${opt(g, 'bank', way === 'bank', t('Bank transfer', 'ব্যাংক ট্রান্সফার'), t('Send to Biblion’s bank account', 'বিবলিওনের ব্যাংক অ্যাকাউন্টে পাঠান'), bank)}
${opt(g, 'shop', way === 'shop', t('Cash at Biblion', 'ক্যাশ'), t('Pay when you arrive for the event', 'ইভেন্টের দিন গেটে টাকা দেবেন'))}
</div></fieldset>` : ''}
<button type="button" class="btn submit" data-act="register" data-id="${e.id}"><span>${t('Register', 'রেজিস্ট্রেশন করুন')}</span><span>${e.price ? tk(total) : t('Free', 'ফ্রি')}</span></button>
<p class="fine key">${I.mail}<span>${way === 'shop' || way === 'free' ? t('Your ticket comes by email at once and can be downloaded here. Show it at the entrance.', 'রেজিস্ট্রেশন করলেই টিকিট ইমেইলে চলে যাবে। এখান থেকেও ডাউনলোড করা যাবে। ঢোকার সময় টিকিটটি দেখাবেন।') : t('We check the payment within 12 hours, then email your ticket; it can also be downloaded here. Show it at the entrance.', 'পেমেন্ট মিলিয়ে দেখে ১২ ঘণ্টার মধ্যে টিকিট ইমেইলে পাঠিয়ে দেব। এখান থেকেও ডাউনলোড করা যাবে। ঢোকার সময় টিকিটটি দেখাবেন।')}</span></p>
${e.price ? `<p class="fine">${t('Tickets are not refundable, unless Biblion cancels the event.', 'টিকিটের টাকা ফেরত দেওয়া হয় না। তবে আমরা ইভেন্ট বাতিল করলে পুরো টাকা ফেরত পাবেন।')}</p>` : ''}</form>`;
};
const pEvent = (r) => {
  const e = ev(r.id); if (!e) return pMissing();
  return `<div class="top-back wrap"><a class="back" href="#/events">← ${t('All events', 'সব ইভেন্ট')}</a></div>
<div class="wrap event" style="--ac:${e.accent}">
<div class="detail"><div class="hero">${picture(e)}</div>
${e.photo ? `<div class="event-head"><span class="type">${s(e.type)}</span><h1 class="d">${esc(s(e.title))}</h1></div>` : `<h1 class="sr">${esc(s(e.title))}</h1><div class="event-gap"></div>`}
<div class="factcard notch" style="--nx:96px"><div class="stub"><span class="mon">${s(e.mon)}</span><span class="day">${n(e.day)}</span><span class="wd">${s(e.wdLong)}</span></div>
<dl><dt>${t('Time', 'সময়')}</dt><dd>${s(e.time)}</dd><dt>${t('Place', 'স্থান')}</dt><dd>${s(SHOP.place)}<small>${s(SHOP.addr)}</small></dd><dt>${t('Entry', 'প্রবেশ')}</dt><dd>${evPrice(e)}${e.state === 'few' ? `<small class="flag" style="display:block">${t(`Only ${e.left} seats left`, `আর মাত্র ${n(e.left)}টি সিট বাকি`)}</small>` : ''}</dd></dl></div>
<div class="desc">${s(e.desc).map((p) => `<p>${p}</p>`).join('')}</div>
<div class="acts">${ext(t('Share', 'শেয়ার করুন'), I.share, 'share')}${ext(t('Add to calendar', 'ক্যালেন্ডারে যোগ করুন'), I.cal, 'cal')}${ext(t('Open in Maps', 'ম্যাপে দেখুন'), I.map, 'map')}${ext(t('Event picture', 'ছবি ডাউনলোড'), I.pic, 'pic')}</div>
${e.state === 'out' ? '' : `<div class="stick"><b>${esc(s(e.title))}</b><button class="btn" type="button" data-act="toform">${t('Register', 'রেজিস্ট্রেশন করুন')}</button></div>`}</div>
${evForm(e)}
</div>`;
};
const pReceived = (r) => {
  const e = ev(r.id); const reg = S.regs[r.id]; if (!e || !reg) return pMissing();
  return `<div class="top-back wrap"><a class="back" href="#/events">← ${t('All events', 'সব ইভেন্ট')}</a></div>
<div class="wrap after" style="--ac:${e.accent}"><div class="after-grid"><div>
<h1 class="d">${t('Registration received', 'রেজিস্ট্রেশন পেয়েছি')}</h1>
<p class="lead">${t('We check the payment and email your ticket within 12 hours.', 'পেমেন্ট মিলিয়ে দেখে ১২ ঘণ্টার মধ্যে আপনার টিকিট ইমেইলে পাঠিয়ে দেব।')}</p>
<div class="recv"><div class="recv-band">${I.clock}${t('This is not a ticket', 'এটি টিকিট নয়')}</div>
<div class="recv-body"><ol class="tl">
<li class="done"><b>${t('You registered', 'রেজিস্ট্রেশন হয়েছে')}</b><span>${t('Just now', 'এইমাত্র')}</span></li>
<li class="now"><b>${t('We check the payment', 'পেমেন্ট যাচাই হচ্ছে')}</b><span>${t('Done within 12 hours', '১২ ঘণ্টার মধ্যে হয়ে যাবে')}</span></li>
<li><b>${t('You get your ticket', 'টিকিট পাবেন')}</b><span>${t(`By email to <span class="code">${esc(reg.email)}</span>, and on this page to download. Show it at the entrance.`, `<span class="code">${esc(reg.email)}</span> ঠিকানায় ইমেইলে যাবে। এই পেজ থেকেও ডাউনলোড করা যাবে। ঢোকার সময় টিকিটটি দেখাবেন।`)}</span></li>
</ol>
<dl class="sum"><dt>${t('Event', 'ইভেন্ট')}</dt><dd>${s(e.title)}</dd><dt>${t('Date', 'তারিখ')}</dt><dd>${dateLong(e)}</dd><dt>${t('Seats', 'সিট')}</dt><dd>${seatsTxt(reg.seats)}</dd><dt>${t('Payment', 'পেমেন্ট')}</dt><dd>${reg.way === 'bank' ? t('Bank transfer', 'ব্যাংক ট্রান্সফার') : t('bKash', 'বিকাশ')} · ${tk(e.price * reg.seats)}</dd>${reg.way === 'bkash' ? `<dt>${t('Transaction ID', 'ট্রানজেকশন আইডি')}</dt><dd class="code">${esc(reg.txn)}</dd>` : ''}<dt>${t('Reference', 'রেফারেন্স')}</dt><dd class="code">${codeFmt(reg.code)}</dd></dl></div></div>
<p class="fine">${t(`Something wrong with the payment? Call ${SHOP.phone.en} with your reference.`, `পেমেন্ট নিয়ে সমস্যা হলে ${SHOP.phone.bn} নম্বরে ফোন করুন।`)}</p>
<p class="mocknote"><button type="button" class="linkbtn" data-act="markpaid" data-id="${e.id}">${t('Mock-up only: see the ticket you get once the payment is checked', 'শুধু নমুনার জন্য: পেমেন্ট মিলে গেলে যে টিকিট পাবেন, সেটা দেখুন')}</button></p>
</div></div></div>`;
};
const pTicket = (r) => {
  const e = ev(r.id); const reg = S.regs[r.id]; if (!e || !reg) return pMissing();
  return `<div class="top-back wrap"><a class="back" href="#/events">← ${t('All events', 'সব ইভেন্ট')}</a></div>
<div class="wrap after tk-page"><div class="after-grid">
<div class="tkhead"><h1 class="d">${t('Your ticket', 'আপনার টিকিট')}</h1>
<p class="lead">${t(`Show it at the entrance, on your phone or printed. We have also emailed it to <span class="code">${esc(reg.email)}</span>.`, `ইভেন্টে ঢোকার সময় এটি দেখালেই হবে। <span class="code">${esc(reg.email)}</span> ঠিকানায় ইমেইলেও পাঠিয়ে দিয়েছি।`)}</p></div>
<div class="tkwrap">${ticket(e, reg)}</div>
<div class="tkacts"><a class="btn" href="#" data-act="ext" data-what="dl">${I.pic.replace('<svg', '<svg width="22" height="22"')}${t('Download ticket', 'টিকিট ডাউনলোড করুন')}</a><a class="btn quiet" href="#" data-act="ext" data-what="cal">${I.cal.replace('<svg', '<svg width="22" height="22"')}${t('Add to calendar', 'ক্যালেন্ডারে যোগ করুন')}</a></div>
</div></div>`;
};

// ---------- About ----------
const KINDS = [['Book launch', 'বইয়ের অনুষ্ঠান'], ['Workshop', 'ওয়ার্কশপ'], ['Reading or discussion', 'বই পড়া বা আলোচনা'], ['Film screening', 'সিনেমা দেখানো'], ['Something else', 'অন্য কিছু']];
const pAbout = () => `<div class="wrap">
<section class="intro"><h1 class="d">${t('About Biblion', 'বিবলিওন সম্পর্কে')}</h1><p>${t('Biblion is a neighbourhood bookshop in Mirpur. We keep the books we would read ourselves, make coffee beside them, and open the room upstairs for evenings of poetry, film and talk. (Sample lines: the real story goes here.)', 'বিবলিওন মিরপুরের পাড়ার বইয়ের দোকান। নিজেরা পড়তে চাই এমন বই রাখি, পাশে কফি বানাই, আর দোতলায় কবিতা, সিনেমা ও আড্ডার আয়োজন করি। (নমুনা লেখা: এখানে আসল গল্পটা বসবে।)')}</p></section>
<section class="floors">
<a class="floor" href="#/events" style="--ac:#7a3f6b"><span class="fl">${t('Upstairs', 'দোতলা')}</span><h2 class="d">${t('Events', 'ইভেন্ট')}</h2><p>${t('One room, forty chairs, a big white wall. Poetry, films, launches and workshops most weeks.', 'একটা ঘর, চল্লিশটা চেয়ার, একটা বড় সাদা দেয়াল। প্রায় প্রতি সপ্তাহেই কবিতা, সিনেমা, বইয়ের অনুষ্ঠান বা ওয়ার্কশপ থাকে।')}</p></a>
<a class="floor" href="#/books" style="--ac:#3f6b59"><span class="fl">${t('Downstairs', 'নিচতলা')}</span><h2 class="d">${t('Bookshop', 'বইয়ের দোকান')}</h2><p>${t('Bangla and English, new writing and old favourites, a shelf for children, and notebooks by the till.', 'বাংলা আর ইংরেজি বই, নতুন লেখা আর পুরোনো প্রিয় বই, ছোটদের জন্য আলাদা তাক, আর কাউন্টারের পাশে নোটবুক।')}</p></a>
<a class="floor" href="#/cafe" style="--ac:#a8761a"><span class="fl">${t('Beside the books', 'বইয়ের পাশেই')}</span><h2 class="d">${t('Café', 'ক্যাফে')}</h2><p>${t('Coffee, tea and snacks. Six reading tables by the window and a quiet corner at the back.', 'কফি, চা আর নাস্তা। জানালার পাশে ছয়টা পড়ার টেবিল, পেছনে একটা নিরিবিলি কর্নার।')}</p></a>
</section>
<section class="blk">${sec(t('Visit us', 'চলে আসুন'))}${visitBlock()}</section>
<section class="blk" id="hire">${sec(t('Book the space for your own event', 'নিজের ইভেন্টের জন্য দোতলা ভাড়া নিন'))}
<div class="hire"><div class="hire-tx"><p>${t('The room upstairs can be hired for launches, workshops, readings and small screenings. Tell us what you have in mind and we will call you back.', 'বইয়ের অনুষ্ঠান, ওয়ার্কশপ, আলোচনা বা ছোটখাটো সিনেমা দেখানোর জন্য দোতলার ঘরটা ভাড়া নেওয়া যায়। কী করতে চান লিখে পাঠান, আমরা ফোন করব।')}</p>
<ul class="ticks"><li>${I.check}${t('Up to 40 seats', '৪০ জন বসতে পারে')}</li><li>${I.check}${t('Projector, microphone and speakers', 'প্রজেক্টর, মাইক আর স্পিকার')}</li><li>${I.check}${t('Tea and snacks from the café', 'ক্যাফে থেকে চা-নাস্তা')}</li></ul></div>
${S.enq ? `<div class="form thanks"><h2 class="d">${t('Thank you', 'ধন্যবাদ')}</h2><p>${t('We have your enquiry and will call you within two days.', 'আপনার মেসেজ পেয়েছি। দুই দিনের মধ্যে ফোন করব।')}</p><button class="btn quiet" type="button" data-act="enqagain">${t('Send another', 'আরেকটা পাঠান')}</button></div>`
    : `<form class="form" data-form="enq"><div class="two-up"><div>${field('enq.name', t('Your name', 'আপনার নাম'), 'Rafiul Hasan', 'রাফিউল হাসান')}</div><div>${field('enq.mobile', t('Mobile number', 'মোবাইল নম্বর'), '01711-000000', '০১৭১১-০০০০০০', 'inputmode="tel"')}</div></div>
<div class="two-up"><div>${field('enq.date', t('Date you have in mind', 'কোন তারিখে চান'), '20 February', '২০ ফেব্রুয়ারি')}</div><div><label for="enqkind">${t('What kind of event', 'কী ধরনের ইভেন্ট')}</label><select id="enqkind" class="sel">${KINDS.map(([en, bn]) => `<option>${t(en, bn)}</option>`).join('')}</select></div></div>
${field('enq.more', t('Anything else we should know (optional)', 'আর কিছু বলার থাকলে লিখুন'), '', '')}
<button class="btn submit one" type="button" data-act="enquire">${t('Send enquiry', 'পাঠিয়ে দিন')}</button></form>`}</div></section>
</div>`;

// ---------- Search ----------
const searchHTML = (q) => {
  const x = (q || '').trim().toLowerCase();
  if (!x) return `<div class="empty"><p>${t('Type a title, an author, something from the café or an event.', 'বইয়ের নাম, লেখকের নাম, ক্যাফের কিছু বা কোনো ইভেন্টের নাম লিখুন।')}</p></div>`;
  const bs = BOOKS.filter((b) => hay(b).includes(x));
  const cs = CAFE_ALL.filter((i) => [i.en, i.bn, i.group.name.en, i.group.name.bn, 'café cafe ক্যাফে'].join(' ').toLowerCase().includes(x));
  const es = EVENTS.filter((e) => [e.title.en, e.title.bn, e.type.en, e.type.bn, e.blurb.en, e.blurb.bn, 'event ইভেন্ট'].join(' ').toLowerCase().includes(x));
  const total = bs.length + cs.length + es.length;
  if (!total) return `<div class="empty"><p>${t(`Nothing found for “${esc(q)}”. Try a title, an author, or “coffee”.`, `“${esc(q)}” লিখে কিছু পাইনি। বইয়ের নাম, লেখকের নাম বা “কফি” লিখে দেখুন।`)}</p><a class="btn quiet" href="#/books">${t('Browse the books', 'বই দেখুন')}</a></div>`;
  const cnt = (k) => `<span class="cnt">${n(k)}</span>`;
  return `<p class="count-line" id="scount">${t(total === 1 ? '1 result' : `${total} results`, `${bnNum(total)}টি পাওয়া গেছে`)}</p>
${bs.length ? `<section class="blk first" data-group="books"><div class="sec-h"><h2 class="d">${t('Books', 'বই')} ${cnt(bs.length)}</h2></div><div class="grid">${bs.map(item).join('')}</div></section>` : ''}
${cs.length ? `<section class="blk ${bs.length ? '' : 'first'}" data-group="cafe"><div class="sec-h"><h2 class="d">${t('Café', 'ক্যাফে')} ${cnt(cs.length)}</h2><a href="#/cafe">${t('Full menu', 'পুরো মেনু')}</a></div><div class="menu flat"><ul>${cs.map((i) => `<li><a href="#/cafe"><span>${s(i)} <small>${s(i.group.name)}</small></span><i></i><b>${tk(i.price)}</b></a></li>`).join('')}</ul></div></section>` : ''}
${es.length ? `<section class="blk ${bs.length + cs.length ? '' : 'first'}" data-group="events"><div class="sec-h"><h2 class="d">${t('Events', 'ইভেন্ট')} ${cnt(es.length)}</h2><a href="#/events">${t('All events', 'সব ইভেন্ট')}</a></div><div class="cards three">${es.map(evCard).join('')}</div></section>` : ''}`;
};
const pSearch = (r) => `<div class="wrap"><section class="intro one"><h1 class="d">${t('Search', 'খুঁজুন')}</h1></section><div id="sres">${searchHTML(r.q.q)}</div></div>`;
const pMissing = () => `<div class="wrap"><section class="intro one"><h1 class="d">${t('Page not found', 'পেজটি পাওয়া যায়নি')}</h1></section><div class="empty tall"><p>${t('This page is not in the mock-up, or it was only there until the tab was closed.', 'এই পেজটি নমুনায় নেই, অথবা ট্যাব বন্ধ করার পর আর নেই।')}</p><a class="btn" href="#/">${t('Go to the home page', 'হোম পেজে যান')}</a></div></div>`;

// ---------- routes and drawing ----------
const route = () => {
  const h = location.hash.replace(/^#\/?/, ''); const [path, qs = ''] = h.split('?'); const [page = '', id = ''] = path.split('/');
  const q = {}; qs.split('&').forEach((kv) => { if (!kv) return; const [k, v = ''] = kv.split('='); q[k] = decodeURIComponent(v.replace(/\+/g, ' ')); });
  return { page, id: decodeURIComponent(id), q };
};
const PAGES = { '': [pHome, ['Biblion', 'বিবলিওন']], books: [pBooks, ['Books', 'বই']], book: [pBook], cart: [pCart, ['Your cart', 'আপনার কার্ট']], order: [pOrder, ['Order received', 'অর্ডার পেয়েছি']], pay: [pPay, ['Payment (example)', 'পেমেন্ট (নমুনা)']], cafe: [pCafe, ['The café', 'ক্যাফে']], events: [pEvents, ['Events at Biblion', 'বিবলিওনের ইভেন্ট']], event: [pEvent], received: [pReceived, ['Registration received', 'রেজিস্ট্রেশন পেয়েছি']], ticket: [pTicket, ['Your ticket', 'আপনার টিকিট']], about: [pAbout, ['About Biblion', 'বিবলিওন সম্পর্কে']], search: [pSearch, ['Search', 'খুঁজুন']] };
let lastKey = null; let toastTimer;
const render = (keep) => {
  L = S.L; const r = route(); const P = PAGES[r.page] || [pMissing, ['Page not found', 'পেজটি পাওয়া যায়নি']];
  const y = window.scrollY; const root = document.documentElement; root.lang = L; root.className = L;
  document.getElementById('app').innerHTML = `<a class="skip" href="#main" data-act="skip">${t('Skip to the page', 'সরাসরি পেজে যান')}</a>${header(r)}<main id="main" tabindex="-1" class="p-${r.page || 'home'}">${P[0](r)}</main>${footer()}<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  const b = r.page === 'book' && book(r.id); const e = r.page === 'event' && ev(r.id);
  document.title = (b ? s(b.title) : e ? s(e.title) : P[1] ? t(...P[1]) : 'Biblion') + (r.page ? t(' · Biblion', ' · বিবলিওন') : t(' · Bookstore, café and cultural space', ' · বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র'));
  const key = location.hash;
  window.scrollTo(0, keep || key === lastKey ? y : 0); lastKey = key; save();
};
const toast = (html) => { const el = document.getElementById('toast'); if (!el) return; el.innerHTML = html; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200); };
const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
const code8 = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 8; i++) c += A[Math.floor(Math.random() * A.length)]; return c; };
const need = (keys) => { S.err = {}; keys.forEach((k) => { const el = document.getElementById('f-' + k); if (el && !el.value.trim()) S.err[k] = 1; }); return !Object.keys(S.err).length; };
const showErr = () => { render(true); const bad = document.querySelector('input.bad'); if (bad) { bad.scrollIntoView({ block: 'center' }); bad.focus({ preventScroll: true }); } };
const val = (k) => { const el = document.getElementById('f-' + k); return el ? el.value.trim() : ''; };

const EXT = { map: ['On the real site this opens Google Maps.', 'আসল সাইটে এখান থেকে গুগল ম্যাপ খুলবে।'], fb: ['On the real site this opens Biblion’s Facebook page.', 'আসল সাইটে এখান থেকে বিবলিওনের ফেসবুক পেজ খুলবে।'], ig: ['On the real site this opens Biblion’s Instagram.', 'আসল সাইটে এখান থেকে বিবলিওনের ইনস্টাগ্রাম খুলবে।'], yt: ['On the real site this opens Biblion’s YouTube channel.', 'আসল সাইটে এখান থেকে বিবলিওনের ইউটিউব চ্যানেল খুলবে।'], share: ['On the real site this opens your phone’s share menu.', 'আসল সাইটে এখান থেকে ফোনের শেয়ার মেনু খুলবে।'], cal: ['On the real site this adds the event to your calendar.', 'আসল সাইটে ইভেন্টটি আপনার ক্যালেন্ডারে যোগ হবে।'], pic: ['On the real site this downloads the event’s picture.', 'আসল সাইটে ইভেন্টের ছবিটি ডাউনলোড হবে।'], dl: ['On the real site this saves the ticket as a picture.', 'আসল সাইটে টিকিটটি ছবি হিসেবে ডাউনলোড হবে।'] };

document.addEventListener('click', (ev0) => {
  const el = ev0.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act; const id = el.dataset.id;
  if (a === 'pick') { const g = el.dataset.g; const k = el.dataset.k; if (g === 'get') { S.get = k; } else if (g === 'pay') S.pay = k; else if (g.startsWith('evpay:')) S.evPay[g.slice(6)] = k; render(true); const again = document.querySelector(`[data-g="${g}"][data-k="${k}"]`); if (again) again.focus({ preventScroll: true }); return; }
  if (el.tagName === 'A' || el.tagName === 'BUTTON') ev0.preventDefault();
  if (a === 'lang') { S.L = S.L === 'en' ? 'bn' : 'en'; render(true); }
  else if (a === 'menu') { S.menu = !S.menu; render(true); }
  else if (a === 'skip') { document.getElementById('main').focus(); }
  else if (a === 'ext') { toast(t(...EXT[el.dataset.what])); }
  else if (a === 'gal') {
    const all = [...document.querySelectorAll('.gal-t')], at = all.indexOf(el), now = el;
    const img = document.getElementById('galimg'); img.src = STILL[id].v[now.dataset.k]; img.parentElement.dataset.i = at; img.alt = `${s(book(id).title)}: ${now.getAttribute('aria-label')}`;
    all.forEach((x) => { x.classList.toggle('on', x === now); x.setAttribute('aria-pressed', String(x === now)); });
  }
  else if (a === 'full') { fullOpen(id, +el.dataset.i); }
  else if (a === 'fullx') { fullExit(); }
  else if (a === 'fullgo') { zturn(+el.dataset.d); }
  else if (a === 'copy') { toast(t('Copied.', 'কপি হয়েছে।')); }
  else if (a === 'add') { const b = book(id); const want = el.dataset.q ? Math.min(S.q[id] || 1, maxQty(b)) : 1; const have = S.cart[id] || 0; const now = Math.min(have + want, maxQty(b)); S.cart[id] = now; render(true);
    toast(now === have ? t(`Only ${b.left} left, and they are already in your cart.`, `আর মাত্র ${bnNum(b.left)}টি আছে, সেগুলো আগেই কার্টে নিয়েছেন।`) + ` <a href="#/cart">${t('See cart', 'কার্ট দেখুন')}</a>` : `${t('Added to your cart.', 'কার্টে যোগ হয়েছে।')} <a href="#/cart">${t('See cart', 'কার্ট দেখুন')}</a>`); }
  else if (a === 'bq') { const b = book(id); S.q[id] = Math.max(1, Math.min((S.q[id] || 1) + Number(el.dataset.d), maxQty(b))); render(true); }
  else if (a === 'cq') { const b = book(id); S.cart[id] = Math.max(1, Math.min(S.cart[id] + Number(el.dataset.d), maxQty(b))); render(true); }
  else if (a === 'rm') { delete S.cart[id]; render(true); }
  else if (a === 'seat') { const e = ev(id); const max = Math.min(e.left || 6, 6); S.seats[id] = Math.max(1, Math.min((S.seats[id] || (e.price ? 2 : 1)) + Number(el.dataset.d), max)); render(true); }
  else if (a === 'bclear') { S.bq = ''; go('#/books'); }
  else if (a === 'toform') { document.getElementById('regform').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else if (a === 'place') {
    const keys = ['co.name', 'co.mobile', ...(S.get === 'delivery' ? ['co.addr'] : [])]; if (!need(keys)) return showErr();
    S.nOrders += 1; const oid = 'BIB-' + (2410 + S.nOrders * 7); const sub = cartSub();
    S.orders[oid] = { id: oid, items: Object.entries(S.cart), get: S.get, pay: S.pay, sub, fee: fee(), total: sub + fee(), name: val('co.name'), mobile: val('co.mobile'), email: val('co.email'), addr: val('co.addr'), paid: false };
    S.cart = {}; go('#/order/' + oid);
  }
  else if (a === 'gwtab') { S.gwTab = el.dataset.k; render(true); }
  else if (a === 'gwpay') { S.orders[id].paid = true; go('#/order/' + id); }
  else if (a === 'register') {
    const e = ev(id); const k = `ev.${id}.`; const way = e.price ? (S.evPay[id] || 'bkash') : 'free';
    const keys = [k + 'name', k + 'mobile', k + 'email', ...(way === 'bkash' ? [k + 'txn'] : [])]; if (!need(keys)) return showErr();
    const seats = Math.min(S.seats[id] || (e.price ? 2 : 1), Math.min(e.left || 6, 6));
    S.regs[id] = { name: val(k + 'name'), mobile: val(k + 'mobile'), email: val(k + 'email'), seats, way, txn: val(k + 'txn'), code: code8(), seed: 5 + Math.floor(Math.random() * 40), status: way === 'free' ? 'free' : way === 'shop' ? 'door' : 'checking' };
    go(way === 'free' || way === 'shop' ? '#/ticket/' + id : '#/received/' + id);
  }
  else if (a === 'markpaid') { S.regs[id].status = 'paid'; go('#/ticket/' + id); }
  else if (a === 'enquire') { if (!need(['enq.name', 'enq.mobile'])) return showErr(); S.enq = true; render(true); }
  else if (a === 'enqagain') { S.enq = false; render(true); }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.f) { S.F[el.dataset.f] = el.value; if (S.err[el.dataset.f] && el.value.trim()) { delete S.err[el.dataset.f]; el.classList.remove('bad'); } save(); }
  else if ('bq' in el.dataset) { S.bq = el.value; const g = document.getElementById('bgrid'); g.innerHTML = gridHTML(g.dataset.cat); save(); }
  else if (el.id === 'hq' && route().page === 'search') { history.replaceState(null, '', '#/search?q=' + encodeURIComponent(el.value)); lastKey = location.hash; document.getElementById('sres').innerHTML = searchHTML(el.value); }
});
document.addEventListener('change', (e) => { if ('sort' in e.target.dataset) { S.sort = e.target.value; const g = document.getElementById('bgrid'); g.innerHTML = gridHTML(g.dataset.cat); save(); } });
document.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.dataset.form === 'search') { const q = e.target.q.value.trim(); S.menu = false; go('#/search?q=' + encodeURIComponent(q)); } });
window.addEventListener('hashchange', () => { S.menu = false; S.err = {}; render(); });
render();
