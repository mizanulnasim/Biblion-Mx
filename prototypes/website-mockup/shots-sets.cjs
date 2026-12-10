// node shots-sets.cjs <out folder>: pictures of the set page examples, and a check that tapping, the panel, Back and
// the buy bar behave.
const { chromium } = require('playwright'); const path = require('path');
const out = process.argv[2], base = 'http://127.0.0.1:8765' + path.join(__dirname, 'biblion-website-examples.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (w, h, hash) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + hash); await p.waitForTimeout(500); return p; };
  const ok = (name, v) => console.log(v ? 'ok  ' : 'FAIL', name);
  // Computer
  let p = await open(1280, 860, '#/x/set');
  await p.screenshot({ path: out + '/set-desk.png' });
  await p.mouse.wheel(0, 300); await p.waitForTimeout(300); const y = await p.evaluate(() => scrollY);
  const box = await p.locator('.wide-only a[data-id="lighthouse"] polygon').boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(400);
  ok('tap in the picture opens that book', (await p.locator('.sheet h2').textContent()).includes('Lighthouse'));
  ok('page stays where it was', Math.abs(await p.evaluate(() => scrollY) - y) < 2);
  await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: out + '/set-desk-panel.png' });
  await p.click('.sheet .turn-go.next'); await p.waitForTimeout(200); ok('pages turn in the panel', (await p.locator('.sheet .turn-cap').textContent()).includes('2 /'));
  await p.click('.sheet-go >> nth=1'); await p.waitForTimeout(200); ok('next book in the panel', (await p.locator('.sheet h2').textContent()).includes('Small Rivers'));
  await p.click('.sheet [data-act="add"]'); await p.waitForTimeout(200); ok('add this book', (await p.locator('.sheet').count()) === 1);
  await p.goBack(); await p.waitForTimeout(400); ok('Back closes the panel, still on the set', !(await p.locator('.sheet').count()) && (await p.evaluate(() => location.hash)) === '#/x/set');
  await p.close();
  // Phone
  p = await open(390, 844, '#/x/set'); await p.screenshot({ path: out + '/set-phone-top.png' });
  ok('phone: the buy bar is there at the top of the page', await p.locator('.setbar').isVisible());
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(200); ok('phone: and at the bottom, covering nothing', await p.evaluate(() => { const b = document.querySelector('.setbar').getBoundingClientRect(), f = document.querySelector('footer').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && f.bottom <= b.top + 1; }));
  await p.locator('#setbuy').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 200)); await p.waitForTimeout(400);
  await p.evaluate(() => scrollTo(0, 260)); await p.waitForTimeout(300);
  const pb = await p.locator('.phone-only a[data-id="small-rivers"] polygon').boundingBox();
  await p.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.waitForTimeout(400);
  ok('phone: tap opens the sheet', (await p.locator('.sheet').count()) === 1); await p.screenshot({ path: out + '/set-phone-panel.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('phone: closes, same place', !(await p.locator('.sheet').count()) && Math.abs(await p.evaluate(() => scrollY) - 260) < 2);
  await p.close();
  // Every set: its own page, and every book whole inside the picture, on a computer and on a phone.
  const draw = async (q) => { await q.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } scrollTo(0, 0); await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); }); };
  for (const [w, h, tag] of [[1280, 860, 'desk'], [390, 844, 'phone']]) {
    p = await open(w, h, '#/x/sets'); await draw(p); await p.screenshot({ path: `${out}/sets-${tag}.png`, fullPage: true });
    ok(`${tag}: five sets, no picture cut`, (await p.locator('.setcard').count()) === 5 && await p.evaluate(() => [...document.querySelectorAll('.setcard-pic img')].every((i) => Math.abs(i.clientWidth / i.clientHeight - i.naturalWidth / i.naturalHeight) < 0.02)));
    for (const s of ['city', 'bed', 'pair', 'shelf']) {
      await p.goto(base + '#/x/set?s=' + s); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/set-${s}-${tag}.png` });
      ok(`${tag} ${s}: every book inside the picture`, await p.evaluate(() => { const f = [...document.querySelectorAll('.set-pic')].find((x) => x.offsetParent); const pts = [...f.querySelectorAll('polygon')].flatMap((g) => g.getAttribute('points').split(/[ ,]/).map(Number)); return pts.length > 0 && pts.every((v) => v > 0.02 && v < 0.98); }));
    }
    await p.click('.set-pic:visible a >> nth=0', { force: true }); await p.waitForTimeout(300); ok(`${tag}: a book opens in the last set and the address keeps the set`, (await p.locator('.sheet').count()) === 1 && (await p.evaluate(() => location.hash)).startsWith('#/x/set?s=shelf&b='));
    await p.close();
  }
  // The book's own page: arrows turn its pictures; no second "Look inside" block.
  p = await open(390, 844, '#/book/moon-rickshaw'); ok('book page: no repeated Look inside', !(await p.locator('.look').count()) && !(await p.locator('text=Look inside').count()));
  const src0 = await p.locator('#galimg').getAttribute('src'); await p.click('.gal-go.next'); ok('book page: arrow turns to the next picture', (await p.locator('#galimg').getAttribute('src')) !== src0 && (await p.locator('.gal-t.on').count()) === 1 && !(await p.locator('.gal-go.prev').isDisabled()));
  await p.screenshot({ path: out + '/book-phone.png' }); await p.close();
  // Reading: one page to a photo everywhere; a page opens flat and sharp with its print as wide as the screen.
  p = await open(390, 844, '#/book/tea-stall');
  ok('book page: no two-page photo', await p.evaluate(() => [...document.querySelectorAll('.gal-t')].every((x) => /^(front|back|p\d\d)$/.test(x.dataset.k))) && (await p.locator('.gal-t').count()) === 6);
  await p.screenshot({ path: out + '/read-0-book.png' });
  await p.click('.readbtn'); await p.waitForTimeout(300); ok('Read a few pages opens the reader', (await p.locator('.reader').count()) === 1 && (await p.locator('.reader-top span').textContent()).includes('Page 1 of 4'));
  await p.click('.reader-go >> nth=1'); await p.click('.reader-go >> nth=1'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/read-1-page.png' });
  ok('reader: the page is as wide as the screen and sharp enough', await p.evaluate(() => { const i = document.querySelector('.reader-page img'); return Math.abs(i.clientWidth - innerWidth) < 2 && i.naturalWidth >= 2 * i.clientWidth; }));
  await p.click('.reader-size'); await p.waitForTimeout(200); ok('reader: bigger print', await p.evaluate(() => document.querySelector('.reader-page img').clientWidth > 1.5 * innerWidth)); await p.screenshot({ path: out + '/read-2-bigger.png' });
  await p.click('.reader [data-act="add"]'); await p.waitForTimeout(300); ok('reader: add to cart keeps the reader open', (await p.locator('.reader').count()) === 1 && (await p.locator('.toast.on').count()) === 1);
  await p.goBack(); await p.waitForTimeout(300); ok('Back closes the reader, still on the book', !(await p.locator('.reader').count()) && (await p.evaluate(() => location.hash)) === '#/book/tea-stall' && !(await p.evaluate(() => document.body.classList.contains('reading'))));
  await p.goto(base + '#/x/set?b=small-rivers'); await p.waitForTimeout(400); await p.click('.sheet .turn-go.next'); await p.waitForTimeout(200); await p.screenshot({ path: out + '/read-3-panel.png' });
  ok('set panel: one page to a photo', (await p.locator('.sheet .turn-t').count()) === 4 && (await p.locator('.sheet .turn-cap').textContent()).includes('A page inside (1)'));
  await p.click('.sheet .turn-main img'); await p.waitForTimeout(300); ok('set panel: tapping a page opens the reader', (await p.locator('.reader').count()) === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('Escape closes the reader, the panel stays', !(await p.locator('.reader').count()) && (await p.locator('.sheet').count()) === 1);
  await p.close();
  p = await open(1280, 860, '#/book/tea-stall'); await p.click('#galimg'); await p.waitForTimeout(300); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await p.screenshot({ path: out + '/read-4-desk.png' }); ok('computer: arrow keys turn the pages', (await p.locator('.reader-top span').textContent()).includes('Page 3 of 4')); await p.close();
  console.log(errs.length ? 'ERRORS ' + errs.join('; ') : 'no script errors'); await b.close();
})();
