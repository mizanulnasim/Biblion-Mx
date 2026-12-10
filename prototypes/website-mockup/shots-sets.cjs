// node shots-sets.cjs <out folder>: pictures of the set page examples, and a check that tapping, the panel, Back and
// the buy bar behave.
const { chromium } = require('playwright'); const path = require('path');
const out = process.argv[2], base = 'http://127.0.0.1:8765' + path.join(__dirname, 'biblion-website-examples.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (w, h, hash) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + hash); await p.waitForTimeout(500); return p; };
  const ok = (name, v, why) => console.log(v ? 'ok  ' : 'FAIL', name, v || why === undefined ? '' : JSON.stringify(why));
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
  // One page to a photo everywhere. A tap on the picture opens it full screen. There: turning as in a story (tap
  // right or left, swipe; swipe down or Back leaves); zooming as in a photo album (double tap to the reading place,
  // two fingers freely, drag to move).
  const state = (q) => q.evaluate(() => { const b = document.querySelector('.full .zin'); if (!b) return null; const z = b.dataset.z.split(',').map(Number), r = b.firstElementChild.getBoundingClientRect(), W = innerWidth, H = innerHeight; return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, zl: r.left + z[0] * r.width, zr: r.left + z[2] * r.width, zt: r.top + z[1] * r.height, W, H, k: b.dataset.k, seg: [...document.querySelectorAll('.full .zseg i')].findIndex((x) => x.classList.contains('on')), n: document.querySelectorAll('.full .zseg i').length, cap: document.querySelector('.full-cap').textContent }; });
  const near = (a, c, e) => Math.abs(a - c) <= (e || 2);
  const lands = (s) => { const zw = Math.min(s.W, 820); return near(s.zr - s.zl, zw, 3) && (near((s.zl + s.zr) / 2, s.W / 2, 3) || near((s.l + s.r) / 2, s.W / 2, 3) || near(s.l, 0) || near(s.r, s.W)) && (near(s.zt, 0, 3) || near(s.b, s.H, 3) || s.h <= s.H + 1); };
  const whole = (s) => near(s.w, Math.min(s.W, s.H * 0.8)) && near((s.l + s.r) / 2, s.W / 2) && near((s.t + s.b) / 2, s.H / 2);
  const at = async (q, fx, fy) => { const v = q.viewportSize(); return [v.width * fx, v.height * fy]; };
  const tap = async (q, fx, fy, twice) => { const [x, y] = await at(q, fx, fy); await q.mouse.click(x, y); if (twice) await q.mouse.click(x, y); await q.waitForTimeout(twice ? 350 : 450); };
  const inline = (q) => q.evaluate(() => document.querySelector('.gal-t.on').dataset.k);
  for (const [w, h, tag] of [[390, 844, 'phone'], [1280, 860, 'desk']]) {
    p = await open(w, h, '#/book/tea-stall'); await p.locator('.gal-main').scrollIntoViewIfNeeded();
    ok(`${tag}: no two-page photo`, await p.evaluate(() => [...document.querySelectorAll('.gal-t')].every((x) => /^(front|back|p\d\d)$/.test(x.dataset.k))) && (await p.locator('.gal-t').count()) === 6);
    ok(`${tag}: the page's own picture box is as before, and nothing is full screen yet`, (await p.locator('.gal-main .pic-open').count()) === 1 && (await state(p)) === null);
    await p.screenshot({ path: `${out}/full-${tag}-0-page.png` });
    await p.click('.gal-t >> nth=1'); const y0 = await p.evaluate(() => scrollY); await p.click('.pic-open'); await p.waitForTimeout(300); let s = await state(p);
    ok(`${tag}: a tap on the picture opens it full screen, on the picture that was showing, whole`, s && s.k === 'p00' && s.seg === 1 && s.n === 6 && whole(s) && s.cap.includes('2 / 6'));
    ok(`${tag}: full screen covers the whole window`, await p.evaluate(() => { const r = document.querySelector('.full').getBoundingClientRect(); return r.left === 0 && r.top === 0 && r.width === innerWidth && r.height === innerHeight; }));
    await p.screenshot({ path: `${out}/full-${tag}-1-open.png` });
    await tap(p, 0.8, 0.5); s = await state(p); ok(`${tag}: a tap on the right goes to the next picture; the bars follow`, s.k === 'p01' && s.seg === 2 && whole(s));
    await tap(p, 0.15, 0.5); await tap(p, 0.15, 0.5); s = await state(p); ok(`${tag}: taps on the left go back`, s.k === 'front' && s.seg === 0);
    await tap(p, 0.15, 0.5); s = await state(p); ok(`${tag}: nothing before the first`, s.k === 'front');
    let [x, y] = await at(p, 0.8, 0.5); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 120, y + 5, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200); s = await state(p); ok(`${tag}: a swipe to the left goes to the next picture`, s.k === 'p00');
    [x, y] = await at(p, 0.3, 0.5); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 120, y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200); s = await state(p); ok(`${tag}: a swipe to the right goes back`, s.k === 'front');
    await tap(p, 0.5, 0.5, true); s = await state(p); ok(`${tag}: a double tap zooms the cover across the screen, and turns nothing`, lands(s) && s.k === 'front'); await p.screenshot({ path: `${out}/full-${tag}-2-cover.png` });
    await tap(p, 0.8, 0.5); s = await state(p); ok(`${tag}: zoomed, a tap still turns, and the page comes up at its reading place`, lands(s) && s.k === 'p00'); await p.screenshot({ path: `${out}/full-${tag}-3-page.png` });
    const before = s; [x, y] = await at(p, 0.5, 0.6); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 30, y - 90, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100); s = await state(p);
    ok(`${tag}: zoomed, a drag moves the picture (never past its edge), turns nothing and does not leave`, s.k === 'p00' && (s.t < before.t - 20 || near(s.b, s.H)) && s.l <= 1 && s.r >= s.W - 1 && s.b >= Math.min(s.H, s.h) - 1);
    [x, y] = await at(p, 0.5, 0.5); await p.mouse.move(x, y); await p.keyboard.down('Control'); await p.mouse.wheel(0, -200); await p.keyboard.up('Control'); await p.waitForTimeout(100); const big = await state(p);
    ok(`${tag}: Ctrl and the wheel zoom further round the pointer`, big.w > s.w * 1.2);
    await tap(p, 0.5, 0.5, true); s = await state(p); ok(`${tag}: a double tap again shows the whole picture`, whole(s));
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100); s = await state(p); ok(`${tag}: the arrow keys turn too`, s.k === 'p01');
    [x, y] = await at(p, 0.5, 0.3); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 6, y + 160, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
    ok(`${tag}: a swipe down leaves; the page is where it was, on the picture last seen`, (await state(p)) === null && (await inline(p)) === 'p01' && near(await p.evaluate(() => scrollY), y0) && /#\/book\/tea-stall$/.test(p.url()), [await state(p), await inline(p), await p.evaluate(() => scrollY), y0, p.url()]);
    await p.click('.pic-open'); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(400); ok(`${tag}: Back leaves the full screen and stays on the book's page`, (await state(p)) === null && /#\/book\/tea-stall$/.test(p.url()) && (await p.locator('.gal-main').count()) === 1);
    await p.click('.pic-open'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok(`${tag}: so does Escape`, (await state(p)) === null);
    if (tag === 'desk') { await p.click('.pic-open'); await p.waitForTimeout(300); await p.click('.full-go.next'); s = await state(p); const k1 = s.k; await p.click('.full-x'); await p.waitForTimeout(400); ok('desk: a mouse has arrows and a close button', k1 === 'p10' && (await state(p)) === null); }
    await p.close();
  }
  // A phone: no buttons to turn with; the first-time hand; two fingers.
  p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + '#/book/tea-stall'); await p.waitForTimeout(500); await p.locator('.gal-main').scrollIntoViewIfNeeded();
  ok('touch: no arrows on the page\'s picture and no hand there', !(await p.locator('.gal-go').first().isVisible()) && !(await p.locator('.coach').count()));
  await p.screenshot({ path: out + '/touch-0-page.png' });
  await p.locator('.pic-open').tap(); await p.waitForTimeout(500);
  ok('touch: no arrows full screen either', !(await p.locator('.full-go').first().isVisible()));
  // The hand teaches two moves, each shown until that very move is made; nothing else works meanwhile; then never again.
  const says = async () => ((await p.locator('.coach').count()) ? await p.locator('.coach p').textContent() : '');
  const tt = async (fx, n) => { const [x, y] = await at(p, fx, 0.5); for (let i = 0; i < n; i++) await p.touchscreen.tap(x, y); await p.waitForTimeout(450); };
  const cdp = await p.context().newCDPSession(p), [cx, cy] = await at(p, 0.5, 0.5), pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  const pinch = async (ds) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(ds[0]) }); for (const d of ds.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400); };
  const swipe = async (dx, dy) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy - 150, id: 1 }] }); for (const f of [0.3, 0.6, 1]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + dx * f, y: cy - 150 + dy * f, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400); };
  ok('first time: the hand asks for a tap on the right', (await says()).includes('next page') && (await p.locator('.coach-n b').count()) === 2); await p.waitForTimeout(600); await p.screenshot({ path: out + '/coach-1.png' });
  await tt(0.2, 1); await tt(0.2, 2); await pinch([40, 80, 120]); await swipe(-150, 0); await swipe(0, 200); let t = await state(p);
  ok('first time: a tap on the left, a double tap, a pinch, a swipe and a swipe down all do nothing; it waits', t && t.k === 'front' && whole(t) && (await says()).includes('next page'), [t, await says()]);
  await tt(0.8, 1); t = await state(p); ok('first time: the tap on the right turns the page and the hand moves on to the double tap', t.k === 'p00' && (await says()).includes('Double-tap')); await p.waitForTimeout(500); await p.screenshot({ path: out + '/coach-2.png' });
  await tt(0.8, 1); await pinch([40, 80, 120]); await swipe(0, 200); t = await state(p); ok('first time: now a single tap, a pinch and a swipe down do nothing; it waits', t && t.k === 'p00' && whole(t) && (await says()).includes('Double-tap'));
  await tt(0.5, 2); t = await state(p); ok('first time: the double tap zooms to the reading place and the hand is gone', lands(t) && !(await p.locator('.coach').count())); await p.screenshot({ path: out + '/coach-3-done.png' });
  await tt(0.5, 2); await p.reload(); await p.waitForTimeout(500); await p.locator('.pic-open').tap(); await p.waitForTimeout(500); ok('the hand never comes back', !(await p.locator('.coach').count()) && (await state(p)) !== null);
  await pinch([40, 60, 80, 100, 120]); t = await state(p); ok('touch: two fingers moving apart zoom in about the place between them', near(t.w, 3 * 390, 40) && near((t.l + t.r) / 2, 195, 12) && t.k === 'front'); await p.screenshot({ path: out + '/full-touch-pinch.png' });
  await pinch([120, 90, 60, 40, 30, 20]); t = await state(p); ok('touch: moving together zooms out, never smaller than the whole picture', whole(t));
  await p.touchscreen.tap(cx + 100, cy); await p.waitForTimeout(450); t = await state(p); ok('touch: a tap on the right turns to the next picture', t.k === 'p00');
  await swipe(0, 200); ok('touch: a swipe down leaves', (await state(p)) === null && (await inline(p)) === 'p00');
  await p.evaluate(() => localStorage.removeItem('biblion-taught')); await p.reload(); await p.waitForTimeout(500); await p.locator('.pic-open').tap(); await p.waitForTimeout(400); await p.goBack(); await p.waitForTimeout(400);
  ok('first time: Back still leaves while the hand shows', (await state(p)) === null); await p.locator('.pic-open').tap(); await p.waitForTimeout(400); ok('...and the hand is there again next time, until the moves are made', (await says()).includes('next page'));
  await p.close();
  p = await open(390, 844, '#/x/set'); await p.evaluate(() => { location.hash = '#/x/set?b=small-rivers'; }); await p.waitForTimeout(400); await p.click('.sheet .pic-open'); await p.waitForTimeout(300); await tap(p, 0.8, 0.5); t = await state(p);
  ok('set panel: its picture opens full screen too; one page to a photo; a tap on the right turns', t.k === 'p00' && t.n === 4);
  await tap(p, 0.5, 0.5, true); ok('set panel: a double tap zooms there too', lands(await state(p))); await p.screenshot({ path: out + '/full-panel.png' });
  await tap(p, 0.8, 0.5); t = await state(p); ok('set panel: stays zoomed on the next page', lands(t) && t.k === 'p01');
  await p.goBack(); await p.waitForTimeout(400); ok('set panel: Back leaves the full screen for the book\'s panel, on the page last seen', (await state(p)) === null && (await p.locator('.sheet h2').textContent()).includes('Small Rivers') && (await p.locator('.sheet .turn-cap').textContent()).includes('3 / 4'));
  await p.goBack(); await p.waitForTimeout(400); ok('set panel: Back again closes the panel, to the set', !(await p.locator('.sheet').count()) && /#\/x\/set$/.test(p.url()), p.url()); await p.close();
  console.log(errs.length ? 'ERRORS ' + errs.join('; ') : 'no script errors'); await b.close();
})();
