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
  // One page to a photo everywhere. Turning as in a story (tap right or left, swipe); zooming as in a photo album
  // (double tap to the reading place, two fingers freely, drag to move).
  const state = (q) => q.evaluate(() => { const b = document.querySelector('.zin'), i = b.firstElementChild, z = b.dataset.z.split(',').map(Number), r = i.getBoundingClientRect(), o = b.getBoundingClientRect(); return { left: (o.left - r.left) / r.width, right: (o.right - r.left) / r.width, top: (o.top - r.top) / r.height, bottom: (o.bottom - r.top) / r.height, z, k: b.dataset.k, seg: [...document.querySelectorAll('.zseg i')].findIndex((x) => x.classList.contains('on')), n: document.querySelectorAll('.zseg i').length }; });
  const lands = (s) => Math.abs(s.left - s.z[0]) < 0.01 && Math.abs(s.right - s.z[2]) < 0.01 && (Math.abs(s.top - s.z[1]) < 0.02 || Math.abs(s.bottom - 1) < 0.01);
  const whole = (s) => Math.abs(s.left) < 0.01 && Math.abs(s.right - 1) < 0.01 && Math.abs(s.top) < 0.01;
  const at = async (q, fx, fy) => { const r = await q.locator('.zin').boundingBox(); return [r.x + r.width * fx, r.y + r.height * fy]; };
  const tap = async (q, fx, fy, twice) => { const [x, y] = await at(q, fx, fy); await q.mouse.click(x, y); if (twice) await q.mouse.click(x, y); await q.waitForTimeout(twice ? 350 : 450); };
  for (const [w, h, tag] of [[390, 844, 'phone'], [1280, 860, 'desk']]) {
    p = await open(w, h, '#/book/tea-stall'); await p.locator('.zin').scrollIntoViewIfNeeded();
    ok(`${tag}: no two-page photo`, await p.evaluate(() => [...document.querySelectorAll('.gal-t')].every((x) => /^(front|back|p\d\d)$/.test(x.dataset.k))) && (await p.locator('.gal-t').count()) === 6);
    await p.screenshot({ path: `${out}/zoom-${tag}-0.png` });
    await tap(p, 0.8, 0.5); let s = await state(p); ok(`${tag}: a tap on the right goes to the next picture; the bars follow`, s.k === 'p00' && s.seg === 1 && s.n === 6 && whole(s));
    await tap(p, 0.15, 0.5); s = await state(p); ok(`${tag}: a tap on the left goes back`, s.k === 'front' && s.seg === 0);
    await tap(p, 0.15, 0.5); s = await state(p); ok(`${tag}: nothing before the first`, s.k === 'front');
    let [x, y] = await at(p, 0.8, 0.5); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 120, y + 5, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200); s = await state(p); ok(`${tag}: a swipe to the left goes to the next picture`, s.k === 'p00');
    [x, y] = await at(p, 0.3, 0.5); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 120, y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200); s = await state(p); ok(`${tag}: a swipe to the right goes back`, s.k === 'front');
    await tap(p, 0.5, 0.5, true); s = await state(p); ok(`${tag}: a double tap zooms the cover to fill the box, and turns nothing`, lands(s) && s.k === 'front'); await p.screenshot({ path: `${out}/zoom-${tag}-1-cover.png` });
    const before = await state(p); [x, y] = await at(p, 0.5, 0.6); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 30, y - 90, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100); s = await state(p);
    ok(`${tag}: zoomed, a drag moves the picture (and never past its edge), and turns nothing`, s.k === 'front' && s.top > before.top + 0.02 && s.left >= -0.001 && s.right <= 1.001 && s.bottom <= 1.001);
    await tap(p, 0.8, 0.5); await tap(p, 0.8, 0.5); await tap(p, 0.8, 0.5); s = await state(p); ok(`${tag}: zoomed, taps still turn, and each page comes up at its reading place`, lands(s) && s.k === 'p10'); await p.screenshot({ path: `${out}/zoom-${tag}-2-page.png` });
    [x, y] = await at(p, 0.5, 0.5); await p.mouse.move(x, y); await p.keyboard.down('Control'); await p.mouse.wheel(0, -200); await p.keyboard.up('Control'); await p.waitForTimeout(100); const big = await state(p);
    ok(`${tag}: Ctrl and the wheel zoom further round the pointer`, big.right - big.left < s.right - s.left - 0.05);
    await p.click('.zbtn'); await p.waitForTimeout(300); s = await state(p); ok(`${tag}: the corner button zooms out to the whole picture`, whole(s));
    await p.close();
  }
  // Two fingers, as a phone sends them.
  p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + '#/book/tea-stall'); await p.waitForTimeout(500); await p.locator('.zin').scrollIntoViewIfNeeded();
  ok('touch: no buttons on the picture, as in a story', !(await p.locator('.gal-go').first().isVisible()) && !(await p.locator('.zbtn').isVisible()));
  // The first-time hand walks through next, back, zoom in, zoom out, each waiting for the move itself; then never again.
  const says = async () => ((await p.locator('.coach').count()) ? await p.locator('.coach p').textContent() : '');
  const tt = async (fx, n) => { const [x, y] = await at(p, fx, 0.5); for (let i = 0; i < n; i++) await p.touchscreen.tap(x, y); await p.waitForTimeout(450); };
  ok('first time: the hand asks for a tap on the right', (await says()).includes('next page')); await p.screenshot({ path: out + '/coach-1.png' });
  await tt(0.2, 1); ok('first time: another move does not count; it waits', (await says()).includes('next page'));
  await tt(0.8, 1); ok('first time: the tap turns the page and the hand moves on to going back', (await state(p)).k === 'p00' && (await says()).includes('go back')); await p.screenshot({ path: out + '/coach-2.png' });
  await tt(0.2, 1); ok('first time: then double tap to zoom', (await state(p)).k === 'front' && (await says()).includes('Double-tap to zoom in')); await p.screenshot({ path: out + '/coach-3.png' });
  await tt(0.5, 2); ok('first time: then how to move about and zoom out', lands(await state(p)) && (await says()).includes('Pinch')); await p.screenshot({ path: out + '/coach-4.png' });
  await tt(0.5, 2); ok('first time: done; the hand is gone', whole(await state(p)) && !(await p.locator('.coach').count()));
  await p.reload(); await p.waitForTimeout(500); ok('the hand never comes back', !(await p.locator('.coach').count()) && (await p.locator('.zin').count()) === 1);
  await p.evaluate(() => localStorage.removeItem('biblion-taught')); await p.reload(); await p.waitForTimeout(500); await p.locator('.coach button').tap(); await p.waitForTimeout(200); await p.reload(); await p.waitForTimeout(500); ok('Skip ends it for good too', !(await p.locator('.coach').count()));
  await p.locator('.zin').scrollIntoViewIfNeeded();
  const [cx, cy] = await at(p, 0.5, 0.5), cdp = await p.context().newCDPSession(p), pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(40) });
  for (const d of [60, 80, 100, 120]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400);
  let t = await state(p); ok('touch: two fingers moving apart zoom in about the place between them', Math.abs((t.right - t.left) - 1 / 3) < 0.03 && Math.abs((t.left + t.right) / 2 - 0.5) < 0.03 && t.k === 'front'); await p.screenshot({ path: out + '/zoom-touch-pinch.png' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(120) });
  for (const d of [90, 60, 40, 30, 20]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400);
  t = await state(p); ok('touch: moving together zooms out, never smaller than the box', whole(t));
  await p.touchscreen.tap(cx + 100, cy); await p.waitForTimeout(450); t = await state(p); ok('touch: a tap on the right turns to the next picture', t.k === 'p00');
  await p.close();
  p = await open(390, 844, '#/x/set?b=small-rivers'); await tap(p, 0.8, 0.5);
  ok('set panel: one page to a photo; a tap on the right turns', (await p.locator('.sheet .turn-t').count()) === 4 && (await p.locator('.sheet .turn-cap').textContent()).includes('A page inside (1)'));
  await tap(p, 0.5, 0.5, true); ok('set panel: a double tap zooms there too', lands(await state(p))); await p.screenshot({ path: out + '/zoom-panel.png' });
  await tap(p, 0.8, 0.5); t = await state(p); ok('set panel: stays zoomed on the next page', lands(t) && t.k === 'p01'); await p.close();
  console.log(errs.length ? 'ERRORS ' + errs.join('; ') : 'no script errors'); await b.close();
})();
