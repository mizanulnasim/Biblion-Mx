// node test.mjs  -> checks every page in both languages, runs the flows, writes shots/*.png
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/home/user/biblion-mx/package.json')('playwright')); }
const here = path.dirname(new URL(import.meta.url).pathname);
const URL0 = 'file://' + path.join(here, 'biblion-website-mockup.html');
const SHOTS = path.join(here, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const fails = []; const notes = [];
const fail = (m) => { fails.push(m); console.log('FAIL', m); };
const ok = (c, m) => { if (!c) fail(m); };
const ROUTES = ['', 'books', 'books?cat=poetry', 'books?cat=gifts', 'book/tea-stall', 'book/monsoon-ledger', 'book/tote', 'cart', 'cafe', 'events', 'event/film', 'event/poetry', 'event/launch', 'event/mic', 'event/story', 'about', 'search?q=' + encodeURIComponent('কফি'), 'search?q=' + encodeURIComponent('কবিতা'), 'search?q=' + encodeURIComponent('কিছুইনা'), 'nowhere'];
const b = await chromium.launch();
const latin = () => {
  const bad = []; const skip = (el) => el.closest('.code,[data-latin-ok],script,style');
  const clean = (x) => x.replace(/[\w.+-]+@[\w.-]+\.\w+/g, '').replace(/https?:\S+/g, '');
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let nd;
  while ((nd = w.nextNode())) { if (skip(nd.parentElement)) continue; const x = clean(nd.nodeValue); if (/[A-Za-z]/.test(x)) bad.push(x.trim().slice(0, 60)); }
  document.querySelectorAll('input:not([type=radio]),textarea,[placeholder],[aria-label]').forEach((el) => { if (skip(el)) return; for (const v of [el.value, el.getAttribute('placeholder'), el.getAttribute('aria-label')]) { if (typeof v === 'string' && /[A-Za-z]/.test(clean(v)) && !(el.tagName === 'svg')) bad.push('attr:' + v.slice(0, 50)); } });
  return bad;
};
const mk = async (w, L) => {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const tag = `${L}-${w}`;
  p.on('console', (m) => { if (m.type() === 'error') fail(`${tag} console: ${m.text()}`); });
  p.on('pageerror', (e) => fail(`${tag} pageerror: ${e.message}`));
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith('file://') && !u.startsWith('data:')) fail(`${tag} external request: ${u.slice(0, 80)}`); });
  p.on('requestfailed', (r) => fail(`${tag} request failed: ${r.url().slice(0, 80)}`));
  await p.goto(URL0); await p.evaluate(() => document.fonts.ready);
  if (L === 'bn') await p.click('[data-act=lang]');
  const nav = async (h) => { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await p.waitForTimeout(60); };
  const check = async (name) => {
    const o = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth, document.documentElement.lang]);
    ok(o[0] <= o[1], `${tag} ${name}: sideways scroll ${o[0]} > ${o[1]}`); ok(o[2] === L, `${tag} ${name}: language is ${o[2]}`);
    if (L === 'bn') { const bad = await p.evaluate(latin); if (bad.length) fail(`${tag} ${name}: Latin text: ${JSON.stringify(bad.slice(0, 6))}`); }
    const small = await p.evaluate(() => [...document.querySelectorAll('main button, main a.btn, main a.chip, .hdr button, .hdr a, main select, main input[type=text], main input[type=search]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 43.5; }).map((el) => `${el.className}:${Math.round(el.getBoundingClientRect().height)}`));
    if (small.length && w < 700) fail(`${tag} ${name}: targets under 44px: ${[...new Set(small)].join(', ')}`);
  };
  const shot = async (name, full = true) => {
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(120);
    if (full) await p.addStyleTag({ content: '.stick,.toast{display:none!important}' }).then((h) => p.screenshot({ path: path.join(SHOTS, `${name}-${tag}.png`), fullPage: true }).then(() => h.evaluate((e) => e.remove())));
    else await p.screenshot({ path: path.join(SHOTS, `${name}-${tag}-fold.png`) });
  };
  return { ctx, p, nav, check, shot, tag };
};

const ONLY = process.argv.find((a) => /^\w\w-\d+$/.test(a));
for (const L of ['en', 'bn']) for (const w of [360, 390, 430, 1280, 1440]) {
  if (ONLY && ONLY !== `${L}-${w}`) continue;
  const { ctx, p, nav, check, shot, tag } = await mk(w, L);
  const shoot = (L === 'en' && w === 1280) || (L === 'bn' && w === 390) || process.argv.includes('--all');
  for (const r of ROUTES) { await nav(r); await check(r || 'home'); }
  if (shoot) {
    for (const [r, name] of [['', 'home'], ['books', 'books'], ['book/tea-stall', 'book'], ['cafe', 'cafe'], ['events', 'events'], ['event/film', 'event'], ['event/mic', 'event-cover'], ['about', 'about'], ['search?q=' + (L === 'bn' ? encodeURIComponent('চা') : 'tea'), 'search']]) { await nav(r); await shot(name); }
    if (w < 700) { await nav('book/tea-stall'); await shot('book', false); await nav('event/film'); await shot('event', false); await nav(''); await shot('home', false); }
    else { await nav(''); await shot('home', false); }
  }
  // ----- flows -----
  await nav('book/tea-stall');
  await p.click('.buy [data-act=bq][data-d="1"]'); await p.click('.buy [data-act=add]');
  ok(await p.textContent('#cartcount') === (L === 'bn' ? '২' : '2'), `${tag} cart count after adding 2`);
  ok(await p.locator('.toast.on').count() === 1, `${tag} toast after add`);
  await nav('books?cat=poetry');
  ok(await p.locator('#bgrid .item').count() === 3, `${tag} poetry filter shows 3`);
  await p.click('#bgrid .item >> nth=0 >> [data-act=add]');
  await nav('books'); ok(await p.locator('#bgrid .item').count() === 24, `${tag} all books 24`);
  await p.fill('#bq', L === 'bn' ? 'নৌকা' : 'boat'); ok(await p.locator('#bgrid .item').count() === 1, `${tag} books search`);
  await p.fill('#bq', ''); await p.selectOption('#bsort', 'low');
  const prices = await p.$$eval('#bgrid .price', (els) => els.map((e) => e.textContent)); ok(/40|১২০|120/.test(prices[0]), `${tag} sort low first is ${prices[0]}`);
  await p.selectOption('#bsort', 'new');
  if (w < 700) { ok(!(await p.isVisible('#nav')), `${tag} menu closed`); await p.click('.menubtn'); ok(await p.isVisible('#nav a[href="#/cafe"]'), `${tag} menu opens`); if (shoot) await shot('menu', false); await p.click('#nav a[href="#/cafe"]'); await p.waitForTimeout(60); ok((await p.evaluate(() => location.hash)) === '#/cafe', `${tag} menu link`); ok(!(await p.isVisible('#nav')), `${tag} menu closes after link`); }
  await p.click('.cartbtn'); await p.waitForTimeout(60);
  ok(await p.locator('.line').count() === 2, `${tag} two lines in cart`);
  const tot = async () => Number((await p.textContent('#co-total')).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^\d]/g, ''));
  const t0 = await tot(); ok(t0 === 420 * 2 + 250, `${tag} total ${t0}`);
  await p.click('.line >> nth=1 >> [data-d="1"]'); ok(await tot() === t0 + 250, `${tag} qty + changes total`);
  await p.click('.line >> nth=1 >> [data-d="-1"]');
  await p.click('label.pay-opt:has([data-k=delivery])'); ok(await tot() === t0 + 80, `${tag} delivery adds 80`); ok(await p.isVisible('#f-co\\.addr'), `${tag} address field shows`);
  await p.click('label.pay-opt:has([data-k=gateway])');
  if (shoot) await shot('cart');
  // language switch keeps the cart and choice
  await p.click('[data-act=lang]'); ok(await p.locator('.line').count() === 2 && await tot() === t0 + 80, `${tag} language switch keeps cart`); await p.click('[data-act=lang]');
  // an empty required field is caught
  await p.fill('#f-co\\.name', ''); await p.click('[data-act=place]'); ok(await p.locator('.errline').count() === 1, `${tag} empty name caught`);
  await p.fill('#f-co\\.name', L === 'bn' ? 'রাফিউল হাসান' : 'Rafiul Hasan'); await p.click('[data-act=place]'); await p.waitForTimeout(80);
  ok(/#\/order\/BIB-/.test(await p.evaluate(() => location.hash)), `${tag} order page`); ok(await p.locator('.track li').count() === 4, `${tag} status line`);
  ok(await p.textContent('#cartcount') === (L === 'bn' ? '০' : '0'), `${tag} cart emptied`);
  await check('order'); if (shoot) await shot('order');
  await p.click('.gwbox a'); await p.waitForTimeout(60); await check('pay'); if (shoot) await shot('pay');
  await p.click('[data-act=gwtab][data-k=wallet]'); await check('pay-wallet'); await p.click('[data-act=gwtab][data-k=bank]'); await check('pay-bank');
  await p.click('[data-act=gwpay]'); await p.waitForTimeout(60); ok(await p.locator('.gwbox.paid').count() === 1, `${tag} paid example`); await check('order-paid');
  // Back works
  await p.goBack(); await p.waitForTimeout(60); ok(/#\/pay\//.test(await p.evaluate(() => location.hash)), `${tag} back to pay`);
  await p.goBack(); await p.waitForTimeout(60); ok(/#\/order\//.test(await p.evaluate(() => location.hash)), `${tag} back to order`);
  // remove from cart
  await nav('book/tote'); await p.click('.buy [data-act=add]'); await nav('cart'); await p.click('[data-act=rm]'); ok(await p.locator('.empty').count() === 1, `${tag} remove empties cart`);
  // events
  await nav('event/poetry'); await p.click('[data-act=register]'); await p.waitForTimeout(60);
  ok((await p.evaluate(() => location.hash)) === '#/ticket/poetry' && await p.locator('.tk').count() === 1, `${tag} free event gives ticket`); await check('ticket-free'); if (shoot) await shot('ticket');
  await nav('event/film'); await p.click('[data-act=seat][data-d="1"]');
  ok(/900|৯০০/.test(await p.textContent('.form .submit')), `${tag} seats change total`);
  await p.click('[data-act=register]'); await p.waitForTimeout(60);
  ok((await p.evaluate(() => location.hash)) === '#/received/film' && await p.locator('.recv-band').count() === 1, `${tag} bKash gives received`); await check('received'); if (shoot) await shot('received');
  await p.click('[data-act=markpaid]'); await p.waitForTimeout(60); ok(await p.locator('.tk').count() === 1, `${tag} paid ticket`); await check('ticket-paid'); if (shoot) await shot('ticket-paid');
  await nav('event/mic'); await p.click('label.pay-opt:has([data-k=bank])'); await check('event-bank'); await p.click('label.pay-opt:has([data-k=shop])'); await p.click('[data-act=register]'); await p.waitForTimeout(60); ok((await p.evaluate(() => location.hash)) === '#/ticket/mic', `${tag} cash gives ticket`); await check('ticket-door');
  // header search
  await p.fill('#hq', L === 'bn' ? 'কবিতা' : 'poet'); await p.press('#hq', 'Enter'); await p.waitForTimeout(80);
  ok(/#\/search/.test(await p.evaluate(() => location.hash)), `${tag} search route`);
  ok(await p.locator('[data-group=books] .item').count() >= 1 && await p.locator('[data-group=events] .card').count() >= 1, `${tag} search groups`);
  await p.fill('#hq', L === 'bn' ? 'চা' : 'tea'); await p.waitForTimeout(60); ok(await p.locator('[data-group=cafe] li').count() >= 3, `${tag} live search café`);
  // enquiry
  await nav('about'); await p.click('[data-act=enquire]'); ok(await p.locator('.thanks').count() === 1, `${tag} enquiry thanks`); await check('about-thanks');
  // language choice persists across pages, and over a reload where storage exists
  await p.click('[data-act=lang]'); await nav('books'); await nav('cafe'); const other = L === 'en' ? 'bn' : 'en';
  ok(await p.evaluate(() => document.documentElement.lang) === other, `${tag} language persists while clicking around`);
  await p.goBack(); await p.waitForTimeout(60); ok((await p.evaluate(() => location.hash)) === '#/books' && await p.evaluate(() => document.documentElement.lang) === other, `${tag} back keeps language`);
  await p.reload(); ok(await p.evaluate(() => document.documentElement.lang) === other, `${tag} language survives reload`);
  // sticky bar: on a phone it must not cover the buy block or the form
  if (w < 700) {
    await nav('book/tea-stall'); ok(await p.evaluate(() => { const r = document.querySelector('.stick').getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && r.height >= 60; }), `${tag} sticky bar is not at the bottom of the screen`); await p.evaluate(() => document.querySelector('.buy').scrollIntoView({ block: 'center' })); await p.waitForTimeout(50);
    const cov = await p.evaluate(() => { const s = document.querySelector('.stick').getBoundingClientRect(); const q = document.querySelector('.buy .count').getBoundingClientRect(); return !(s.bottom <= q.top || s.top >= q.bottom); }); ok(!cov, `${tag} sticky bar covers the quantity control`);
    await nav('event/film'); await p.evaluate(() => document.querySelector('#f-ev\\.film\\.mobile').scrollIntoView({ block: 'end' })); await p.waitForTimeout(50);
    const cov2 = await p.evaluate(() => { const s = document.querySelector('.stick').getBoundingClientRect(); return [...document.querySelectorAll('#regform input[type=text]')].some((i) => { const q = i.getBoundingClientRect(); return q.top < innerHeight && q.bottom > 0 && !(s.bottom <= q.top || s.top >= q.bottom); }); }); ok(!cov2, `${tag} sticky bar covers a form field`);
  }
  await ctx.close(); console.log('done', tag);
}
await b.close();
console.log(fails.length ? `\n${fails.length} FAILURES` : '\nALL CHECKS PASSED');
