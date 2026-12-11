// node --test pages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSite, planAddresses } from './pages.mjs';
import * as sample from './sample.mjs';

const BASE = 'https://books.example/shop/';
const BUY = 'https://order.example/buy?book={id}&lang={lang}';
const TODAY = '2026-12-11';
const LANGS = ['bn', 'en'];
// The sample as the pages will hold it: Bangla in composed form (NFC).
const { shop, books, shelves, tags } = JSON.parse(JSON.stringify(sample).normalize('NFC'));
const build = (over = {}) => buildSite({ shop, books, shelves, tags, base: BASE, languages: LANGS, buy: BUY, today: TODAY, ...over });

const site = build();
const paths = Object.keys(site);
const htmlPaths = paths.filter((p) => p.endsWith('.html'));
// The pages a search engine is to list: not the 404 page, and not the root page, which only sends on to English.
const indexed = htmlPaths.filter((p) => p !== '404.html' && p !== 'index.html');

const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
const tagsOf = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? decode(m[1]) : null; };
const urlOf = (p) => BASE + p.replace(/(^|\/)index\.html$/, '$1').split('/').map(encodeURIComponent).join('/');
const pathOfUrl = (url) => {
  assert.ok(url.startsWith(BASE), `not under the base address: ${url}`);
  const p = decodeURIComponent(url.slice(BASE.length).split('#')[0]);
  return p === '' || p.endsWith('/') ? `${p}index.html` : p;
};
const resolve = (from, href) => pathOfUrl(new URL(href, urlOf(from).replace(/\/$/, '/index.html')).href);
const canonical = (html) => { const t = tagsOf(html, 'link').find((x) => attr(x, 'rel') === 'canonical'); return t ? attr(t, 'href') : null; };
const langOf = (html) => html.match(/<html lang="([^"]*)"/)[1];
const alternates = (html) => Object.fromEntries(tagsOf(html, 'link').filter((t) => attr(t, 'rel') === 'alternate').map((t) => [attr(t, 'hreflang'), attr(t, 'href')]));
const meta = (html, key) => { const t = tagsOf(html, 'meta').find((x) => attr(x, 'name') === key || attr(x, 'property') === key); return t ? attr(t, 'content') : null; };
const titleOf = (html) => decode(html.match(/<title>([^<]*)<\/title>/)[1]);
const ldOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { const j = JSON.parse(m[1]); return j['@graph'] ?? [j]; });
const ofType = (nodes, type) => nodes.filter((n) => [].concat(n['@type']).includes(type));
const bookPaths = (id, from = paths) => Object.fromEntries(LANGS.map((l) => [l, from.filter((p) => new RegExp(`^${l}/book/.*-${id}\\.html$`).test(p))]));
const textOf = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' '));
const VOID = new Set(['meta', 'link', 'img', 'br', 'hr']);
// The names of the tags in order, with a check that they nest: the shape of a page without its words.
const shapeOf = (html, where) => {
  const stack = []; const names = [];
  for (const m of html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').matchAll(/<(\/?)([a-z0-9]+)\b[^>]*>/g)) {
    names.push(m[1] + m[2]);
    if (VOID.has(m[2])) continue;
    if (m[1]) assert.equal(stack.pop(), m[2], `${where}: </${m[2]}> closes the wrong tag`); else stack.push(m[2]);
  }
  assert.deepEqual(stack, [], `${where}: tags left open`);
  return names.join(' ');
};

const HOSTILE = 'A <b> & "c" </script><script>alert(1)</script> \'x\'\u2028]]> <!-- &amp; &#x41;';
const hostileInput = () => {
  const h = (tag) => ({ en: `${HOSTILE} ${tag}`, bn: `${HOSTILE} ${tag} বাংলা` });
  const hBooks = books.slice(0, 3).map((b, i) => ({
    ...b, title: h(`title${i}`), otherNames: [`${HOSTILE} other${i}`], description: h(`description${i}`), searchLine: undefined,
    writers: [{ id: `w0${i}`, name: h(`writer${i}`), role: 'author' }, { id: `w1${i}`, name: h(`translator${i}`), role: 'translator' }],
    publisher: { id: `p${i}`, name: h(`publisher${i}`) }, cover: { ...b.cover, alt: h(`alt${i}`) },
    tags: { age: [3, 7], level: 'read-aloud', subjects: ['novels'] },
  }));
  return {
    shop: { ...shop, name: h('shop'), tagline: h('tagline'), about: h('about'), phone: '+880 <1700> & "0"', email: 'a&b<c>@biblion.example',
      mapUrl: 'geo:23.8,90.3?q="<&>"', address: { ...shop.address, street: h('street'), locality: h('locality') },
      events: shop.events.map((e) => ({ ...e, name: h(`event-${e.id}`), kind: h('kind'), about: h('event about') })) },
    books: hBooks,
    shelves: [{ id: 'all', name: h('shelf'), description: h('shelf description'), where: { subjects: ['novels'] } }],
    tags: { subjects: { novels: h('subject') }, levels: { 'read-aloud': h('level') }, ages: [{ id: 'ages-3-5', from: 3, to: 5, name: h('age') }] },
    base: 'https://books.example/a&b/', languages: LANGS, buy: 'https://order.example/buy?a="1"&b=<2>&book={id}', today: TODAY,
  };
};

test('the site has the fixed files, and every page is a complete HTML page', () => {
  for (const p of ['index.html', '404.html', 'sitemap.xml', 'robots.txt', 'bn/index.html', 'en/index.html', 'bn/books.html', 'en/books.html', 'en/writers.html', 'en/publishers.html']) assert.ok(p in site, `missing ${p}`);
  for (const p of htmlPaths) {
    const html = site[p];
    assert.ok(html.startsWith('<!doctype html>'), p);
    assert.ok(/<meta charset="utf-8">/.test(html.slice(0, 200)), `${p}: charset first`);
    assert.ok(/<meta name="viewport" content="width=device-width,initial-scale=1">/.test(html), `${p}: viewport`);
    shapeOf(html, p);
  }
});

test('every book has a page in both languages, and the two point at each other', () => {
  for (const b of books) {
    const found = bookPaths(b.id);
    for (const l of LANGS) assert.equal(found[l].length, 1, `${b.id} has one ${l} page`);
    const [bn, en] = [found.bn[0], found.en[0]];
    for (const [here, there, thereLang] of [[bn, en, 'en'], [en, bn, 'bn']]) {
      assert.equal(alternates(site[here])[thereLang], urlOf(there), `${here}: hreflang to ${thereLang}`);
      const switches = tagsOf(site[here], 'a').filter((t) => attr(t, 'hreflang') === thereLang && attr(t, 'rel') === 'alternate');
      assert.equal(switches.length, 1, `${here}: one visible link to the other language`);
      assert.equal(resolve(here, attr(switches[0], 'href')), there);
    }
  }
});

test('a book page shows every public detail in plain HTML', () => {
  const b = books.find((x) => x.id === 'b1005');
  const en = textOf(site[bookPaths('b1005').en[0]]);
  for (const want of [b.title.en, 'Elin Marovar', 'Shafkat Reza Pavel', 'Dui Molat Books', b.isbn, '264', 'Bangla', 'Hardcover', '140 × 210 mm', '৳550', 'In the shop', b.description.en, 'Novels', 'Translations', 'For any grown-up reader', b.title.bn, 'Batighorer Dinponji']) assert.ok(en.includes(want), `English page shows ${want}`);
  const bn = textOf(site[bookPaths('b1005').bn[0]]);
  for (const want of [b.title.bn, 'এলিন মারোভার', 'শাফকাত রেজা পাভেল', 'দুই মলাট', b.isbn, '২৬৪', 'বাংলা', 'হার্ডকভার', '১৪০ × ২১০ মিমি', '৳৫৫০', 'দোকানে আছে', b.description.bn, 'উপন্যাস', 'অনুবাদ', b.title.en, 'Batighorer Dinponji']) assert.ok(bn.includes(want), `Bangla page shows ${want}`);
  const child = textOf(site[bookPaths('b1004').en[0]]);
  assert.ok(child.includes('Ages 3 to 7') && child.includes('To read aloud to a child'));
});

test('every internal link and picture resolves to a generated path', () => {
  const covers = new Set(books.map((b) => b.cover.path));
  let links = 0;
  for (const p of htmlPaths) {
    for (const t of tagsOf(site[p], 'a')) {
      const href = attr(t, 'href');
      assert.ok(href, `${p}: a link without an address`);
      if (/^(mailto:|tel:|geo:)/.test(href) || href.startsWith('https://order.example/')) continue;
      assert.ok(!/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith(BASE), `${p}: unexpected outside link ${href}`);
      const to = resolve(p, href);
      assert.ok(to in site, `${p}: link to ${href} leads nowhere (${to})`);
      links += 1;
    }
    for (const t of tagsOf(site[p], 'img')) assert.ok(covers.has(resolve(p, attr(t, 'src'))), `${p}: picture ${attr(t, 'src')}`);
  }
  assert.ok(links > 500);
});

test('every page can be reached by links from the home pages', () => {
  const seen = new Set(['index.html']); const queue = ['index.html'];
  while (queue.length) {
    const p = queue.pop();
    for (const t of tagsOf(site[p], 'a')) {
      const href = attr(t, 'href');
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith(BASE)) continue;
      const to = resolve(p, href);
      if (!seen.has(to)) { seen.add(to); queue.push(to); }
    }
  }
  assert.deepEqual(indexed.filter((p) => !seen.has(p)), []);
});

test('listing pages link to their books and the books link back', () => {
  const b = books.find((x) => x.id === 'b1012');
  for (const l of LANGS) {
    const bookPath = bookPaths(b.id)[l][0];
    const out = tagsOf(site[bookPath], 'a').map((t) => attr(t, 'href')).filter((h) => !/^[a-z]+:/.test(h)).map((h) => resolve(bookPath, h));
    const wanted = [`${l}/shelf/first-chapter-books.html`, `${l}/subject/picture-books.html`, `${l}/subject/family.html`, `${l}/age/ages-3-5.html`, `${l}/age/ages-6-8.html`, `${l}/age/ages-9-12.html`,
      paths.find((p) => new RegExp(`^${l}/writer/.*-w13\\.html$`).test(p)), paths.find((p) => new RegExp(`^${l}/publisher/.*-p4\\.html$`).test(p))];
    for (const listing of wanted) {
      assert.ok(listing && out.includes(listing), `${bookPath} links to ${listing}`);
      const back = tagsOf(site[listing], 'a').map((t) => resolve(listing, attr(t, 'href')));
      assert.ok(back.includes(bookPath), `${listing} links back to the book`);
    }
  }
  assert.ok(!('en/age/ages-3-5.html' in site) || !tagsOf(site['en/age/ages-3-5.html'], 'a').some((t) => /-b1001\.html$/.test(attr(t, 'href'))), 'a grown-up book is on no age page');
});

test('curated shelves are saved tag searches; a shelf or subject with no books gets no page', () => {
  const on = (shelf) => books.filter((b) => tagsOf(site[`en/shelf/${shelf}.html`], 'a').some((t) => attr(t, 'href').endsWith(`-${b.id}.html`))).map((b) => b.id);
  assert.deepEqual(on('first-chapter-books'), ['b1012']);
  assert.deepEqual(on('bedtime-picture-books'), ['b1004', 'b1011', 'b1012']);
  assert.deepEqual(on('short-reads'), ['b1002', 'b1009']);
  assert.deepEqual(on('dhaka-in-books'), ['b1001', 'b1002', 'b1007', 'b1010']);
  assert.ok(!paths.some((p) => p.includes('beginner-philosophy')));
  assert.ok(!paths.some((p) => p.includes('subject/philosophy')));
});

test('canonical and hreflang addresses are absolute and consistent', () => {
  for (const p of indexed) {
    const html = site[p];
    assert.equal(canonical(html), urlOf(p), `${p}: canonical is its own address`);
    assert.equal(tagsOf(html, 'link').filter((t) => attr(t, 'rel') === 'canonical').length, 1);
    const alt = alternates(html);
    assert.deepEqual(Object.keys(alt).sort(), ['bn', 'en', 'x-default'], p);
    for (const l of LANGS) {
      const other = pathOfUrl(alt[l]);
      assert.ok(other in site, `${p}: hreflang ${l} leads to a page`);
      assert.deepEqual(alternates(site[other]), alt, `${p} and ${other} name the same set`);
      assert.equal(langOf(site[other]), l, `${p}: the ${l} version is marked as ${l}`);
    }
    const own = p.split('/')[0];
    assert.equal(alt[own], urlOf(p), `${p}: names itself`);
    assert.equal(langOf(html), own);
    assert.equal(alt['x-default'], alt.en, `${p}: a visitor with neither language gets English`);
    assert.equal(meta(html, 'og:url'), urlOf(p));
  }
  assert.equal(canonical(site['404.html']), null);
  assert.equal(meta(site['404.html'], 'robots'), 'noindex');
});

test('the root page sends a visitor on to English, with a Bangla switch in sight', () => {
  const html = site['index.html'];
  assert.equal(langOf(html), 'en');
  const refresh = tagsOf(html, 'meta').find((t) => attr(t, 'http-equiv') === 'refresh');
  assert.equal(attr(refresh, 'content'), '0; url=en/');
  assert.equal(canonical(html), `${BASE}en/`, 'search engines are pointed at the English home page');
  assert.deepEqual(alternates(html), {});
  const links = tagsOf(html, 'a');
  assert.deepEqual(links.map((t) => [attr(t, 'href'), attr(t, 'hreflang'), attr(t, 'lang')]), [['en/', 'en', 'en'], ['bn/', 'bn', 'bn']]);
  assert.ok(textOf(html).includes('বাংলায় পড়ুন'.normalize('NFC')) && textOf(html).includes('Read in English'));
  assert.equal(langOf(site['404.html']), 'en');
  const pl = build({ languages: ['bn'] });
  assert.equal(attr(tagsOf(pl['index.html'], 'meta').find((t) => attr(t, 'http-equiv') === 'refresh'), 'content'), '0; url=bn/', 'with Bangla only, the root sends to Bangla');
});

test('the base address may be given with or without its last slash, and must be a web address', () => {
  assert.deepEqual(build({ base: BASE.slice(0, -1) }), site);
  const rootSite = build({ base: 'https://biblion.example' });
  assert.equal(canonical(rootSite['en/index.html']), 'https://biblion.example/en/');
  assert.throws(() => build({ base: '/shop/' }), /base/);
  assert.throws(() => build({ base: 'javascript:alert(1)' }), /base/);
});

test('share tags: Open Graph and Twitter card on every page, with an absolute picture', () => {
  for (const p of indexed) {
    const html = site[p];
    for (const key of ['og:title', 'og:description', 'og:type', 'og:site_name', 'og:locale', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) assert.ok(meta(html, key), `${p}: ${key}`);
    assert.ok(pathOfUrl(meta(html, 'og:image')).startsWith('covers/'), p);
    assert.equal(meta(html, 'og:title'), titleOf(html));
  }
  const page = site[bookPaths('b1004').en[0]];
  assert.equal(meta(page, 'og:type'), 'book');
  assert.equal(meta(page, 'book:isbn'), '9789849003415');
  assert.equal(meta(page, 'og:image'), `${BASE}covers/cat-stars.webp`);
  assert.equal(meta(page, 'og:locale'), 'en_GB');
  assert.equal(meta(site[bookPaths('b1004').bn[0]], 'og:locale'), 'bn_BD');
});

test('book structured data: Book with its edition and ISBN, Product with an offer in BDT, breadcrumbs', () => {
  const stock = { b1001: 'InStock', b1007: 'OutOfStock', b1008: 'BackOrder' };
  for (const b of books) {
    for (const l of LANGS) {
      const p = bookPaths(b.id)[l][0];
      const nodes = ldOf(site[p]);
      const [work] = ofType(nodes, 'Book');
      assert.equal(work.name, textOf(site[p].match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]).trim());
      assert.equal(work.name, b.title[l]);
      assert.equal(work.url, urlOf(p));
      assert.equal(work.inLanguage, b.language);
      assert.ok(work.alternateName.includes(b.title[l === 'bn' ? 'en' : 'bn']) && work.alternateName.includes(b.otherNames[0]), `${p}: other names`);
      assert.equal(work.author[0]['@type'], 'Person');
      assert.equal(work.author[0].name, b.writers[0].name[l]);
      assert.ok(pathOfUrl(work.author[0].url) in site);
      assert.equal(work.image, `${BASE}${b.cover.path}`);
      const edition = work.workExample;
      assert.equal(edition['@type'], 'Book');
      assert.equal(edition.isbn, b.isbn);
      assert.equal(edition.numberOfPages, b.pages);
      assert.equal(edition.bookFormat, `https://schema.org/${b.binding === 'hardcover' ? 'Hardcover' : 'Paperback'}`);
      assert.equal(edition.publisher.name, b.publisher.name[l]);
      const [product] = ofType(nodes, 'Product');
      assert.equal(product.gtin13, b.isbn);
      assert.equal(product.offers['@type'], 'Offer');
      assert.equal(product.offers.priceCurrency, 'BDT');
      assert.equal(product.offers.price, String(b.price));
      assert.equal(product.offers.url, urlOf(p));
      assert.ok(/^https:\/\/schema\.org\/(InStock|OutOfStock|BackOrder)$/.test(product.offers.availability));
      if (stock[b.id]) assert.equal(product.offers.availability, `https://schema.org/${stock[b.id]}`);
      const [crumbs] = ofType(nodes, 'BreadcrumbList');
      assert.deepEqual(crumbs.itemListElement.map((x) => x.position), [1, 2, 3]);
      assert.equal(crumbs.itemListElement[0].item, urlOf(`${l}/index.html`));
      assert.equal(crumbs.itemListElement[1].item, urlOf(`${l}/books.html`));
      assert.equal(crumbs.itemListElement[2].name, b.title[l]);
    }
  }
  const translated = ofType(ldOf(site[bookPaths('b1005').en[0]]), 'Book')[0];
  assert.equal(translated.translator[0].name, 'Shafkat Reza Pavel');
  assert.equal(translated.author.length, 1);
  assert.equal(ofType(ldOf(site[bookPaths('b1004').en[0]]), 'Book')[0].typicalAgeRange, '3-7');
});

test('listing structured data: an ItemList naming each book once, in the order shown', () => {
  const listings = indexed.filter((p) => /^(bn|en)\/(writer|publisher|subject|age|shelf)\/|^(bn|en)\/books\.html$/.test(p));
  assert.ok(listings.length >= 60);
  for (const p of listings) {
    const nodes = ldOf(site[p]);
    const [list] = ofType(nodes, 'ItemList');
    const shown = tagsOf(site[p].match(/<main[\s\S]*<\/main>/)[0], 'a').map((t) => urlOf(resolve(p, attr(t, 'href')))).filter((u) => u.includes('/book/'));
    assert.ok(shown.length > 0, `${p}: lists books`);
    assert.equal(list.numberOfItems, shown.length);
    assert.deepEqual(list.itemListElement.map((x) => x.url), shown, p);
    assert.deepEqual(list.itemListElement.map((x) => x.position), shown.map((_, i) => i + 1));
    assert.equal(ofType(nodes, 'BreadcrumbList').length, 1, p);
  }
});

test('the home page presents the shop as a BookStore with address, hours and the coming events', () => {
  for (const l of LANGS) {
    const html = site[`${l}/index.html`];
    const nodes = ldOf(html);
    const [store] = ofType(nodes, 'BookStore');
    assert.ok([].concat(store['@type']).includes('LocalBusiness'));
    assert.equal(store.name, shop.name[l]);
    assert.equal(store.url, urlOf(`${l}/index.html`));
    assert.equal(store.address['@type'], 'PostalAddress');
    assert.equal(store.address.streetAddress, shop.address.street[l]);
    assert.equal(store.address.addressLocality, shop.address.locality[l]);
    assert.equal(store.address.postalCode, '1216');
    assert.equal(store.address.addressCountry, 'BD');
    assert.equal(store.telephone, '+8801700000000');
    assert.deepEqual(store.geo, { '@type': 'GeoCoordinates', latitude: 23.8069, longitude: 90.3687 });
    assert.deepEqual(store.openingHoursSpecification.map((h) => [h.dayOfWeek.length, h.opens, h.closes]), [[6, '10:00', '21:00'], [1, '15:00', '21:00']]);
    const events = ofType(nodes, 'Event');
    assert.deepEqual(events.map((e) => e.startDate), ['2026-12-12T18:30:00+06:00', '2026-12-18T17:00:00+06:00', '2026-12-26T16:00:00+06:00', '2027-01-16T11:00:00+06:00']);
    assert.equal(events[0].offers.price, '300');
    assert.equal(events[0].offers.priceCurrency, 'BDT');
    assert.equal(events[2].offers.availability, 'https://schema.org/SoldOut');
    assert.equal(events[0].location['@id'], store['@id']);
    const times = tagsOf(html, 'time').map((t) => attr(t, 'datetime'));
    assert.deepEqual(times.slice(0, 2), ['2026-12-12T18:30:00+06:00', '2026-12-12T21:00:00+06:00']);
    assert.equal(times.length, 8);
    assert.ok(!html.includes(shop.events[0].name[l]), 'a past event is not shown');
  }
  const en = textOf(site['en/index.html']);
  for (const want of ['Saturday to Thursday, 10 am – 9 pm', 'Friday, 3 pm – 9 pm', 'Saturday, 12 December 2026', '6:30 pm', 'Free', 'Sold out', shop.address.street.en]) assert.ok(en.includes(want), want);
  const bn = textOf(site['bn/index.html']);
  for (const want of ['শনিবার থেকে বৃহস্পতিবার, সকাল ১০টা – রাত ৯টা', 'শুক্রবার, বিকেল ৩টা – রাত ৯টা', 'শনিবার, ১২ ডিসেম্বর ২০২৬', 'সন্ধ্যা ৬:৩০', shop.address.street.bn]) assert.ok(bn.includes(want), want);
});

test('pages are semantic and need no script: one h1, headings in order, language marked, pictures sized and described', () => {
  for (const p of htmlPaths) {
    const html = site[p];
    assert.equal(tagsOf(html, 'h1').length, 1, `${p}: one h1`);
    const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.equal(levels[0], 1, `${p}: starts with h1`);
    levels.forEach((n, i) => assert.ok(i === 0 || n - levels[i - 1] <= 1, `${p}: heading jumps from h${levels[i - 1]} to h${n}`));
    assert.equal(tagsOf(html, 'main').length, 1, p);
    assert.deepEqual(tagsOf(html, 'script').map((t) => attr(t, 'type')).filter((t) => t !== 'application/ld+json'), [], `${p}: no script to run`);
    assert.ok(!/\son[a-z]+="/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), `${p}: no script in attributes`);
    assert.ok(!/<link[^>]+rel="stylesheet"/.test(html) && tagsOf(html, 'style').length === 1, `${p}: styles are inline`);
    for (const t of tagsOf(html, 'img')) {
      assert.ok(Number(attr(t, 'width')) > 0 && Number(attr(t, 'height')) > 0, `${p}: picture size`);
      assert.ok(attr(t, 'alt').length > 10, `${p}: picture described`);
    }
    assert.ok(Buffer.byteLength(html) < 40000, `${p}: page is small (${Buffer.byteLength(html)} bytes)`);
  }
  const bnBook = site[bookPaths('b1004').bn[0]];
  assert.ok(/<img[^>]+alt="[^"]*যে বিড়াল তারা গুনত[^"]*"/.test(bnBook.normalize('NFC')));
  assert.ok(/lang="en"[^>]*>The Cat Who Counted Stars</.test(bnBook), 'English words on a Bangla page are marked');
  assert.ok(/lang="bn-Latn"[^>]*>Je Biral Tara Gunto</.test(bnBook), 'the usual English spelling is marked as Bangla in Latin letters');
  assert.ok(/lang="bn"[^>]*>যে বিড়াল তারা গুনত</.test(site[bookPaths('b1004').en[0]].normalize('NFC')));
});

test('titles and description lines are unique and of a sensible length', () => {
  const titles = new Map(); const lines = new Map();
  for (const p of indexed) {
    const title = titleOf(site[p]); const line = meta(site[p], 'description');
    assert.ok([...title].length >= 10 && [...title].length <= 70, `${p}: title of ${[...title].length} characters: ${title}`);
    assert.ok([...line].length >= 50 && [...line].length <= 160, `${p}: description of ${[...line].length} characters: ${line}`);
    assert.ok(!titles.has(title), `${p} and ${titles.get(title)} share the title ${title}`);
    assert.ok(!lines.has(line), `${p} and ${lines.get(line)} share the description ${line}`);
    titles.set(title, p); lines.set(line, p);
  }
  assert.equal(meta(site[bookPaths('b1001').en[0]], 'description'), books[0].searchLine.en, 'a line written by a person is used as it is');
});

test('two books with the same title and writer still get different titles and description lines', () => {
  const twin = { ...books[0], id: 'b2001', isbn: '9789849000018', binding: 'hardcover' };
  const out = build({ books: [...books, twin] });
  for (const l of LANGS) {
    const [a, b] = [bookPaths('b1001', Object.keys(out))[l][0], bookPaths('b2001', Object.keys(out))[l][0]];
    assert.notEqual(titleOf(out[a]), titleOf(out[b]));
    assert.notEqual(meta(out[a], 'description'), meta(out[b], 'description'));
    assert.ok([...meta(out[b], 'description')].length <= 160 && [...titleOf(out[b])].length <= 70);
  }
});

test('a very long title is cut at a word, in the title line only', () => {
  const long = { ...books[1], title: { en: 'An Extremely Long Title That Goes On And On About Evenings, Rooftops, Kites, Water Tanks And Everything Else Under The Sky', bn: 'সন্ধ্যা, ছাদ, ঘুড়ি, পানির ট্যাংক আর আকাশের নিচের বাকি সব কিছু নিয়ে লেখা একটা খুব লম্বা নামের বই যার নাম শেষই হতে চায় না' } };
  const out = build({ books: [long] });
  for (const l of LANGS) {
    const html = out[bookPaths(long.id, Object.keys(out))[l][0]];
    assert.ok([...titleOf(html)].length <= 70 && titleOf(html).includes('…'));
    assert.ok(textOf(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]).includes(long.title[l].normalize('NFC')));
  }
});

test('the sitemap lists every page once, with its language versions and the day it last changed', () => {
  const xml = site['sitemap.xml'];
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'));
  const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  const locs = entries.map((e) => decode(e.match(/<loc>([^<]*)<\/loc>/)[1]));
  assert.deepEqual([...locs].sort(), indexed.map(urlOf).sort());
  assert.equal(new Set(locs).size, locs.length);
  for (const [i, e] of entries.entries()) {
    const p = pathOfUrl(locs[i]);
    assert.ok(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/.test(e), `${p}: lastmod`);
    const alt = Object.fromEntries(tagsOf(e, 'xhtml:link').map((t) => [attr(t, 'hreflang'), attr(t, 'href')]));
    assert.deepEqual(alt, alternates(site[p]), `${p}: same alternates as the page`);
  }
  const lastmod = (p) => entries[locs.indexOf(urlOf(p))].match(/<lastmod>([^<]*)/)[1];
  assert.equal(lastmod(bookPaths('b1003').en[0]), '2026-12-10');
  assert.equal(lastmod('en/subject/travel.html'), '2026-12-10');
  assert.equal(lastmod('en/subject/poetry.html'), '2026-12-07');
  assert.equal(lastmod('en/index.html'), '2026-12-10');
  assert.ok(!xml.includes('404'));
});

test('robots.txt allows everything and names the sitemap', () => {
  assert.equal(site['robots.txt'], `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`);
});

test('the 404 page works from any address: its links are absolute', () => {
  const hrefs = tagsOf(site['404.html'], 'a').map((t) => attr(t, 'href'));
  assert.ok(hrefs.includes(`${BASE}bn/`) && hrefs.includes(`${BASE}en/`));
  assert.ok(hrefs.every((h) => h.startsWith(BASE)));
});

test('hostile words in the data cannot break out of the page', () => {
  const input = hostileInput();
  const hostile = buildSite(input);
  const plain = buildSite(JSON.parse(JSON.stringify(input).replaceAll(JSON.stringify(HOSTILE).slice(1, -1), 'Plain words')));
  const hostilePaths = Object.keys(hostile);
  assert.equal(hostilePaths.length, Object.keys(plain).length);
  for (const [i, p] of hostilePaths.entries()) {
    const text = hostile[p];
    if (p.endsWith('.html')) {
      assert.equal(shapeOf(text, p), shapeOf(plain[Object.keys(plain)[i]], p), `${p}: same tags as with plain words`);
      assert.equal((text.match(/<script/g) ?? []).length, (text.match(/<script type="application\/ld\+json">/g) ?? []).length, `${p}: no script from data`);
      assert.equal((text.match(/<\/script/g) ?? []).length, (text.match(/<script/g) ?? []).length, `${p}: no early end of a script`);
      assert.ok(!text.includes('<b>') && !text.includes('<!--') && !text.includes('alert(1)</script>'), p);
      assert.ok(!/&(?!(amp|lt|gt|quot|#39);)/.test(text.replace(/<script[\s\S]*?<\/script>/g, '')), `${p}: a raw & outside structured data`);
      for (const block of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        assert.ok(!/[<>&\u2028\u2029]/.test(block[1]), `${p}: raw <, > or & inside structured data`);
        JSON.parse(block[1]);
      }
    }
    if (p.endsWith('.xml')) {
      assert.ok(!/&(?!(amp|lt|gt|quot|#39);)/.test(text), 'raw & in the sitemap');
      assert.ok(!/<(?!\/?(urlset|url|loc|lastmod|xhtml:link)\b|\?xml)/.test(text), 'raw < in the sitemap');
    }
  }
  const p = bookPaths(input.books[0].id, hostilePaths).en[0];
  const html = hostile[p];
  const title = `${HOSTILE} title0`.replace('\u2028', ' ');
  assert.equal(textOf(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]).trim(), title, 'the title reads exactly as it was given');
  const nodes = ldOf(html);
  assert.equal(ofType(nodes, 'Book')[0].name, title);
  assert.equal(ofType(nodes, 'Book')[0].author[0].name, `${HOSTILE} writer0`.replace('\u2028', ' '));
  assert.ok(titleOf(html).startsWith('A <b> & "c"'));
  assert.ok(attr(tagsOf(html, 'img')[0], 'alt').startsWith('A <b> & "c" </script>'));
  assert.ok(/^en\/book\/a-b-c-script-script-alert-1-script-x-amp-x41-title0-b1001\.html$/.test(p), `the address holds only plain letters: ${p}`);
  assert.equal(attr(tagsOf(html, 'a').find((t) => attr(t, 'href').startsWith('https://order.example/')), 'href'), 'https://order.example/buy?a="1"&b=<2>&book=b1001');
  assert.ok(canonical(html).startsWith('https://books.example/a&b/en/book/'));
  for (const path of hostilePaths) assert.ok(!/[<>"'&\s]/.test(path), path);
});

test('Bangla text is kept as UTF-8 in composed form (NFC), in pages and in addresses', () => {
  const nfd = (o) => JSON.parse(JSON.stringify(o).normalize('NFD'));
  assert.notEqual(JSON.stringify(nfd(books)), JSON.stringify(books), 'the test input really is in another form');
  const out = buildSite({ shop: nfd(shop), books: nfd(books), shelves: nfd(shelves), tags: nfd(tags), base: BASE, languages: LANGS, buy: BUY, today: TODAY });
  assert.deepEqual(out, site);
  for (const [p, text] of Object.entries(site)) {
    assert.equal(p, p.normalize('NFC'));
    assert.equal(text, text.normalize('NFC'), p);
    assert.ok(!text.includes('\ufffd') && !/&#\d+;|&#x/.test(text.replace(/&#39;/g, '')), `${p}: Bangla is written as itself`);
  }
  assert.ok(site['bn/index.html'].includes('বিবলিওন'));
});

test('addresses are readable and in plain Latin letters in both languages: the name in them, the stable id last', () => {
  assert.equal(bookPaths('b1004').en[0], 'en/book/the-cat-who-counted-stars-b1004.html');
  assert.equal(bookPaths('b1004').bn[0], 'bn/book/je-biral-tara-gunto-b1004.html', 'the Bangla page uses the usual Latin spelling of the Bangla title');
  assert.equal(bookPaths('b1001').bn[0], 'bn/book/golir-shesher-chayer-dokan-b1001.html');
  assert.ok('bn/writer/rumana-haque-bithi-w04.html' in site && 'bn/publisher/ghuri-kids-p4.html' in site);
  assert.ok('bn/subject/poetry.html' in site && 'bn/age/ages-3-5.html' in site && 'bn/shelf/first-chapter-books.html' in site);
  assert.equal(bookPaths('b1005').en[0], 'en/book/the-lighthouse-keepers-almanac-b1005.html');
  assert.ok('en/writer/rumana-haque-bithi-w04.html' in site && 'en/publisher/ghuri-kids-p4.html' in site);
  assert.equal(canonical(site[bookPaths('b1004').bn[0]]), `${BASE}bn/book/je-biral-tara-gunto-b1004.html`);
  assert.equal(langOf(site[bookPaths('b1004').bn[0]]), 'bn', 'the page itself stays in Bangla');
  for (const p of paths) assert.ok(p.length < 100 && /^[a-z0-9/.-]+$/.test(p), `only plain letters in ${p}`);
  for (const [p, text] of Object.entries(site)) {
    const addresses = [...text.matchAll(/(?:href|src|content)="([^"]*)"|<loc>([^<]*)<\/loc>|"(?:url|item|@id|image)":"([^"]*)"/g)].map((m) => m[1] ?? m[2] ?? m[3]).filter((a) => /^(https?:|\.|[a-z0-9-]+[/.])/.test(a) && !a.includes(' '));
    for (const a of addresses) assert.ok(!/%[0-9a-f]{2}/i.test(a) && /^[\x21-\x7e]+$/.test(a), `${p}: an address that is not plain letters: ${a}`);
  }
  for (const [key, stems] of Object.entries(planAddresses({ books, languages: LANGS }))) for (const l of LANGS) assert.ok(/^[a-z0-9-]+$/.test(stems[l]), `${key}: ${stems[l]}`);
});

test('the sample ISBNs are deliberately not valid, so that none can be a real book\'s', () => {
  for (const b of books) {
    assert.ok(/^\d{13}$/.test(b.isbn), b.id);
    const sum = [...b.isbn].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
    assert.notEqual(sum % 10, 0, `${b.id}: ${b.isbn} has a right check digit`);
  }
});

test('a book with only a Bangla title gets an English address and name from its usual spelling, or by transliteration', () => {
  const spelled = { ...books[3], title: { bn: books[3].title.bn } };
  const bare = { ...books[0], title: { bn: books[0].title.bn }, otherNames: [], searchLine: undefined, writers: [{ id: 'w01', name: { bn: 'তানভীর আশরাফ মৃধা' }, role: 'author' }] };
  const out = build({ books: [spelled, bare] });
  assert.ok('en/book/je-biral-tara-gunto-b1004.html' in out);
  assert.ok('bn/book/golir-shesher-chayer-dokan-b1001.html' in out && 'bn/writer/tanbhir-ashraph-mridha-w01.html' in out, 'the Bangla addresses are transliterated too');
  const english = build({ books: [{ ...books[7], title: { en: books[7].title.en }, otherNames: [] }] });
  assert.ok('bn/book/monsoon-ledger-b1008.html' in english, 'a book with only an English title uses it in both addresses');
  assert.equal(ofType(ldOf(out['en/book/je-biral-tara-gunto-b1004.html']), 'Book')[0].name, 'Je Biral Tara Gunto');
  assert.ok('en/book/golir-shesher-chayer-dokan-b1001.html' in out);
  const book = ofType(ldOf(out['en/book/golir-shesher-chayer-dokan-b1001.html']), 'Book')[0];
  assert.equal(book.name, 'Golir Shesher Chayer Dokan');
  assert.deepEqual(book.alternateName, [bare.title.bn]);
  assert.equal(book.author[0].name, 'Tanbhir Ashraph Mridha');
});

test('a retitled book keeps its address when the saved addresses are given back', () => {
  const saved = planAddresses({ books, languages: LANGS });
  assert.equal(saved['book/b1004'].en, 'the-cat-who-counted-stars-b1004');
  assert.deepEqual(planAddresses({ books, languages: LANGS, addresses: saved }), saved);
  const retitled = books.map((b) => (b.id === 'b1004' ? { ...b, title: { en: 'The Cat Who Counted Every Star', bn: 'যে বিড়াল সব তারা গুনত' }, writers: [{ ...b.writers[0], name: { en: 'Rumana Bithi', bn: 'রুমানা বীথি' } }] } : b));
  const after = build({ books: retitled, addresses: saved });
  assert.deepEqual(Object.keys(after).sort(), [...paths].sort(), 'no address changed');
  assert.ok(after[bookPaths('b1004').en[0]].includes('The Cat Who Counted Every Star'));
  const forgetful = build({ books: retitled });
  assert.equal(bookPaths('b1004', Object.keys(forgetful)).en[0], 'en/book/the-cat-who-counted-every-star-b1004.html', 'without the saved addresses only the id stays');
  const grown = planAddresses({ books: [...retitled, { ...books[0], id: 'b3001' }], languages: LANGS, addresses: saved });
  assert.equal(grown['book/b1004'].en, saved['book/b1004'].en);
  assert.equal(grown['book/b3001'].en, 'the-tea-stall-at-the-end-of-the-lane-b3001');
});

test('nothing marked private reaches any file; stock shows only as in the shop, on order, or not available', () => {
  const secret = books.map((b, i) => ({ ...b, private: { costPrice: 91827.25 + i, supplier: `Zzyzx Secret Supplier ${i}`, stockCount: i === 0 ? 0 : 73911 + i, note: 'Qwertz private note' } }));
  const out = build({ books: secret, shop: { ...shop, private: { ownerPhone: '+880 1999-424242', paymentNumber: '01999-424243', seatsLeft: { film: 73999 } } } });
  for (const [p, text] of Object.entries(out)) {
    for (const bad of ['91827', '918২৭', 'Zzyzx', '7391', '৭৩৯১', 'Qwertz', '424242', '424243', '73999', 'costPrice', 'supplier', 'stockCount', 'private', 'ownerPhone', 'seatsLeft']) assert.ok(!text.includes(bad), `${p} holds ${bad}`);
  }
  for (const [p, text] of Object.entries(site)) for (const b of books) {
    assert.ok(!text.includes(b.private.supplier) && !text.includes(String(b.private.costPrice)), p);
  }
  const page = (id, l) => textOf(out[bookPaths(id, Object.keys(out))[l][0]]);
  assert.ok(page('b1001', 'en').includes('On order: 5–7 days') && page('b1001', 'bn').includes('অর্ডার করলে ৫–৭ দিনে আসবে'));
  assert.ok(page('b1002', 'en').includes('In the shop'));
  const gone = build({ books: secret.map((b, i) => (i === 0 ? { ...b, toOrder: false } : b)) });
  const goneHtml = gone[bookPaths('b1001', Object.keys(gone)).en[0]];
  assert.ok(textOf(goneHtml).includes('Not available now'));
  assert.ok(!goneHtml.includes('order.example'), 'no buy link for a book that cannot be had');
});

test('the buy link goes where the parameter says, and is left out when no target is given', () => {
  const html = site[bookPaths('b1004').bn[0]];
  const buy = tagsOf(html, 'a').filter((t) => attr(t, 'href').startsWith('https://order.example/'));
  assert.deepEqual(buy.map((t) => attr(t, 'href')), ['https://order.example/buy?book=b1004&lang=bn']);
  const none = build({ buy: undefined });
  for (const text of Object.values(none)) assert.ok(!text.includes('order.example'));
  for (const p of htmlPaths) assert.ok(!/<form|<input|<button/.test(site[p]), `${p}: nothing is sold on the page itself`);
});

test('bad input is refused with a plain reason', () => {
  assert.throws(() => build({ books: [...books, { ...books[0] }] }), /b1001/);
  assert.throws(() => build({ books: [{ ...books[0], id: 'B 1/../x' }] }), /id/);
  assert.throws(() => build({ books: [{ ...books[0], tags: { ...books[0].tags, subjects: ['nonsense'] } }] }), /nonsense/);
  assert.throws(() => build({ languages: ['bn', 'fr'] }), /fr/);
  assert.throws(() => build({ buy: 'javascript:alert(1)' }), /buy/);
  assert.throws(() => build({ shop: { ...shop, mapUrl: 'javascript:alert(1)' } }), /mapUrl/);
  assert.throws(() => build({ addresses: { 'book/b1001': { en: '../../x', bn: 'x' } } }), /address/);
});

test('the same input always gives the same files', () => {
  assert.deepEqual(build(), site);
});
