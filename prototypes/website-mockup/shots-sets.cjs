// node shots-sets.cjs <out folder>: pictures of the example pages, and checks that the sets, the book's panel, the
// picture box, the full-screen pictures and the first-time hand behave.
const { chromium } = require('playwright'); const path = require('path');
const out = process.argv[2], base = 'http://127.0.0.1:8765' + path.join(__dirname, 'biblion-website-examples.html');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (w, h, hash, touch) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...(touch ? { hasTouch: true, isMobile: true } : {}) }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + hash); await p.waitForTimeout(400); return p; };
  const ok = (name, v, why) => console.log(v ? 'ok  ' : 'FAIL', name, v || why === undefined ? '' : JSON.stringify(why));
  const hash = (q) => q.evaluate(() => location.hash), sy = (q) => q.evaluate(() => scrollY), near = (a, c, e) => Math.abs(a - c) <= (e || 2);
  let p, s, t, x, y;
  // The list of sets, and a set's page.
  for (const [w, h, tag] of [[1280, 860, 'desk'], [390, 844, 'phone']]) {
    p = await open(w, h, '#/x/sets'); await p.screenshot({ path: `${out}/sets-${tag}.png`, fullPage: true });
    ok(`${tag}: five sets of two books, no picture cut`, (await p.locator('.setcard').count()) === 5 && await p.evaluate(() => [...document.querySelectorAll('.setcard-pic img')].every((i) => Math.abs(i.clientWidth / i.clientHeight - i.naturalWidth / i.naturalHeight) < 0.02)));
    await p.locator('.setcard >> nth=4').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 300)); const was = await sy(p);
    await p.click('.setcard >> nth=4 >> .btn'); await p.waitForTimeout(300);
    ok(`${tag}: a set chosen far down the list opens at the top of its page`, was > 200 && (await sy(p)) === 0 && (await hash(p)) === '#/x/set?s=shelf', [was, await sy(p)]);
    for (const id of ['rain', 'city', 'bed', 'pair', 'shelf']) {
      await p.goto(base + '#/x/set' + (id === 'rain' ? '' : '?s=' + id)); await p.waitForTimeout(250); if (id === 'bed') await p.screenshot({ path: `${out}/set-${tag}.png` });
      ok(`${tag} ${id}: both books inside the picture`, await p.evaluate(() => { const pts = [...document.querySelectorAll('.set-pic polygon')].flatMap((g) => g.getAttribute('points').split(/[ ,]/).map(Number)); return pts.length === 16 && pts.every((v) => v > 0.02 && v < 0.98); }));
    }
    await p.goto(base + '#/x/sets'); await p.goto(base + '#/x/set'); await p.waitForTimeout(300);
    ok(`${tag}: the buy bar is there, and covers nothing at the page's foot`, await p.locator('.setbar').isVisible() && await p.evaluate(() => { scrollTo(0, document.body.scrollHeight); const r = document.querySelector('.setbar').getBoundingClientRect(), f = document.querySelector('footer').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && f.bottom <= r.top + 1; }));
    await p.evaluate(() => scrollTo(0, 120)); await p.waitForTimeout(200);
    const box = await p.locator('.set-pic a[data-id="lighthouse"] polygon').boundingBox(); await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(300);
    ok(`${tag}: a tap on a book in the picture opens it, and the page stays where it was`, (await p.locator('.sheet h2').textContent()).includes('Lighthouse') && near(await sy(p), 120));
    await p.screenshot({ path: `${out}/set-${tag}-panel.png` });
    ok(`${tag}: the panel's picture has no controls on it`, (await p.locator('.sheet .turn-main button').count()) === 1 && (await p.locator('.sheet .turn-main .pic-open').count()) === 1);
    await p.click('.sheet .turn-t >> nth=1'); await p.waitForTimeout(200); ok(`${tag}: the small pictures turn the pages in the panel`, (await p.locator('.sheet .turn-cap').textContent()).includes('2 /'));
    await p.click('.sheet-go >> nth=0'); await p.waitForTimeout(200); ok(`${tag}: the other book in the panel`, (await p.locator('.sheet h2').textContent()).includes('Paper Boat') && (await hash(p)) === '#/x/set?b=paper-boat');
    await p.click('.sheet [data-act="add"]'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    ok(`${tag}: Escape closes the panel, same place`, !(await p.locator('.sheet').count()) && near(await sy(p), 120) && (await hash(p)) === '#/x/set');
    await p.click('.set-list a >> nth=0'); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300); ok(`${tag}: Back closes the panel, still on the set`, !(await p.locator('.sheet').count()) && (await hash(p)) === '#/x/set');
    await p.close();
  }
  // A book's pictures. On the page: the picture and the small ones under it, no other controls. Full screen: turning
  // as in a story, zooming as in a photo album; one page to a photo on a phone, the open book on a wide screen.
  const state = (q) => q.evaluate(() => { const b = document.querySelector('.full .zin'); if (!b) return null; const i = b.firstElementChild, z = b.dataset.z.split(',').map(Number), r = i.getBoundingClientRect(), W = innerWidth, H = innerHeight; return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, ar: i.naturalWidth / i.naturalHeight, zl: r.left + z[0] * r.width, zr: r.left + z[2] * r.width, zt: r.top + z[1] * r.height, W, H, k: b.dataset.k, imgs: b.children.length, seg: [...document.querySelectorAll('.full .zseg i')].findIndex((e) => e.classList.contains('on')), n: document.querySelectorAll('.full .zseg i').length, cap: document.querySelector('.full-cap').textContent }; });
  const lands = (v) => { const zw = Math.min(v.W, v.k[0] === 's' ? 1500 : 820); return near(v.zr - v.zl, zw, 3) && (near((v.zl + v.zr) / 2, v.W / 2, 3) || near((v.l + v.r) / 2, v.W / 2, 3) || near(v.l, 0) || near(v.r, v.W)) && (near(v.zt, 0, 3) || near(v.b, v.H, 3) || v.h <= v.H + 1); };
  const whole = (v) => near(v.w, Math.min(v.W, v.H * v.ar)) && near((v.l + v.r) / 2, v.W / 2) && near((v.t + v.b) / 2, v.H / 2);
  const at = (q, fx, fy) => { const v = q.viewportSize(); return [v.width * fx, v.height * fy]; };
  const tap = async (q, fx, fy, twice) => { const [a, c] = at(q, fx, fy); await q.mouse.click(a, c); if (twice) await q.mouse.click(a, c); await q.waitForTimeout(twice ? 350 : 650); };
  const drag = async (q, fx, fy, dx, dy, wait) => { const [a, c] = at(q, fx, fy); await q.mouse.move(a, c); await q.mouse.down(); await q.mouse.move(a + dx, c + dy, { steps: 5 }); await q.mouse.up(); await q.waitForTimeout(wait); };
  const inline = (q) => q.evaluate(() => document.querySelector('.gal-t.on').dataset.k);
  for (const [w, h, tag, K, last] of [[390, 844, 'phone', ['front', 'p00', 'p01', 'p10', 'p11', 'back'], 'p01'], [1280, 860, 'desk', ['front', 's0', 's1', 'back'], 'p10']]) {
    p = await open(w, h, '#/book/tea-stall'); await p.locator('.gal-main').scrollIntoViewIfNeeded();
    ok(`${tag}: no repeated Look inside; the page's pictures are one page each`, !(await p.locator('text=Look inside').count()) && await p.evaluate(() => [...document.querySelectorAll('.gal-t')].map((e) => e.dataset.k).join() === 'front,p00,p01,p10,p11,back'));
    ok(`${tag}: the picture box has no controls on it, only the picture to tap`, (await p.locator('.gal-main button').count()) === 1 && (await p.locator('.gal-main .pic-open').count()) === 1 && (await state(p)) === null);
    await p.screenshot({ path: `${out}/full-${tag}-0-page.png` });
    await p.click('.gal-t >> nth=1'); const y0 = await sy(p); ok(`${tag}: a small picture changes the one shown`, (await inline(p)) === 'p00');
    await p.click('.pic-open'); await p.waitForTimeout(300); s = await state(p);
    ok(`${tag}: a tap on the picture opens it full screen, on the one that was showing, whole`, s && s.k === K[1] && s.seg === 1 && s.n === K.length && whole(s) && s.cap.includes(`2 / ${K.length}`), s);
    ok(`${tag}: full screen covers the whole window`, await p.evaluate(() => { const r = document.querySelector('.full').getBoundingClientRect(); return r.left === 0 && r.top === 0 && r.width === innerWidth && r.height === innerHeight; }));
    await p.screenshot({ path: `${out}/full-${tag}-1-open.png` });
    [x, y] = at(p, 0.8, 0.5); await p.mouse.click(x, y); await p.waitForTimeout(380); const mid = await state(p), shot = await p.screenshot(); require('fs').writeFileSync(`${out}/full-${tag}-slide.png`, shot); await p.waitForTimeout(400); s = await state(p);
    ok(`${tag}: a tap on the right goes to the next picture, which slides in while the one before slides out; the bars follow`, mid.imgs === 2 && mid.l > s.l + 20 && s.imgs === 1 && s.k === K[2] && s.seg === 2 && whole(s), [mid.imgs, mid.l, s.l, s.imgs, s.k]);
    await tap(p, 0.15, 0.5); await tap(p, 0.15, 0.5); s = await state(p); ok(`${tag}: taps on the left go back`, s.k === 'front' && s.seg === 0 && whole(s));
    await tap(p, 0.15, 0.5); s = await state(p); ok(`${tag}: nothing before the first`, s.k === 'front');
    await drag(p, 0.8, 0.5, -120, 5, 500); s = await state(p); ok(`${tag}: a swipe to the left goes to the next picture`, s.k === K[1]);
    await drag(p, 0.3, 0.5, 120, 0, 500); s = await state(p); ok(`${tag}: a swipe to the right goes back`, s.k === 'front');
    await tap(p, 0.5, 0.5, true); s = await state(p); ok(`${tag}: a double tap zooms the cover across the screen, and turns nothing`, lands(s) && s.k === 'front', s); await p.screenshot({ path: `${out}/full-${tag}-2-cover.png` });
    await tap(p, 0.8, 0.5); s = await state(p); ok(`${tag}: zoomed, a tap still turns, and the page comes up at its reading place`, lands(s) && s.k === K[1], s); await p.screenshot({ path: `${out}/full-${tag}-3-page.png` });
    const before = s; await drag(p, 0.5, 0.6, -30, -90, 100); s = await state(p);
    ok(`${tag}: zoomed, a drag moves the picture (never past its edge), turns nothing and does not leave`, s.k === K[1] && (s.t < before.t - 20 || near(s.b, s.H)) && s.l <= 1 && s.r >= s.W - 1 && s.b >= Math.min(s.H, s.h) - 1, [before, s]);
    [x, y] = at(p, 0.5, 0.5); await p.mouse.move(x, y); await p.keyboard.down('Control'); await p.mouse.wheel(0, -200); await p.keyboard.up('Control'); await p.waitForTimeout(100); const big = await state(p);
    ok(`${tag}: Ctrl and the wheel zoom further round the pointer`, big.w > s.w * 1.2);
    await tap(p, 0.5, 0.5, true); s = await state(p); ok(`${tag}: a double tap again shows the whole picture`, whole(s));
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(450); s = await state(p); ok(`${tag}: the arrow keys turn too`, s.k === K[2]);
    await drag(p, 0.5, 0.3, 6, 160, 400);
    ok(`${tag}: a swipe down leaves; the page is where it was, on the picture last seen`, (await state(p)) === null && (await inline(p)) === last && near(await sy(p), y0) && /#\/book\/tea-stall$/.test(p.url()), [await inline(p), await sy(p), y0]);
    await p.click('.pic-open'); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(400); ok(`${tag}: Back leaves the full screen and stays on the book's page`, (await state(p)) === null && /#\/book\/tea-stall$/.test(p.url()) && (await p.locator('.gal-main').count()) === 1);
    await p.click('.pic-open'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok(`${tag}: so does Escape`, (await state(p)) === null);
    await p.click('.pic-open'); await p.waitForTimeout(300); await p.click('.full-go.next'); await p.waitForTimeout(450); s = await state(p); await p.click('.full-x'); await p.waitForTimeout(400); ok(`${tag}: a mouse has arrows and a close button full screen`, s.k === K[K.indexOf(tag === 'desk' ? 's1' : 'p01') + 1] && (await state(p)) === null, s.k);
    await p.close();
  }
  // A phone, with fingers: no arrows; the first-time hand; two fingers.
  p = await open(390, 844, '#/book/tea-stall', true); await p.evaluate(() => localStorage.setItem('biblion-taught', '1')); await p.reload(); await p.waitForTimeout(400); await p.locator('.gal-main').scrollIntoViewIfNeeded();
  ok('touch: no hand on the page itself', !(await p.locator('.coach').count())); await p.screenshot({ path: out + '/touch-0-page.png' });
  await p.locator('.pic-open').tap(); await p.waitForTimeout(500);
  ok('touch: no arrows full screen', !(await p.locator('.full-go').first().isVisible()));
  const says = async () => ((await p.locator('.coach').count()) ? await p.locator('.coach p').textContent() : '');
  const tt = async (fx, n) => { const [a, c] = at(p, fx, 0.5); for (let i = 0; i < n; i++) await p.touchscreen.tap(a, c); await p.waitForTimeout(650); };
  const cdp = await p.context().newCDPSession(p), [cx, cy] = at(p, 0.5, 0.5), pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  const pinch = async (ds) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(ds[0]) }); for (const d of ds.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400); };
  const swipe = async (dx, dy) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy - 150, id: 1 }] }); for (const f of [0.3, 0.6, 1]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + dx * f, y: cy - 150 + dy * f, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(500); };
  ok('first time (even where an earlier try-out was finished): the hand asks for a tap on the right', (await says()).includes('next page') && (await p.locator('.coach-n b').count()) === 2); await p.waitForTimeout(600); await p.screenshot({ path: out + '/coach-1.png' });
  await tt(0.2, 1); await tt(0.2, 2); await pinch([40, 80, 120]); await swipe(-150, 0); await swipe(0, 200); t = await state(p);
  ok('first time: a tap on the left, a double tap, a pinch, a swipe and a swipe down all do nothing; it waits', t && t.k === 'front' && whole(t) && (await says()).includes('next page'), [t, await says()]);
  await tt(0.8, 1); t = await state(p); ok('first time: the tap on the right turns the page and the hand moves on to the double tap', t.k === 'p00' && (await says()).includes('Double-tap')); await p.waitForTimeout(500); await p.screenshot({ path: out + '/coach-2.png' });
  await tt(0.8, 1); await pinch([40, 80, 120]); await swipe(0, 200); t = await state(p); ok('first time: now a single tap, a pinch and a swipe down do nothing; it waits', t && t.k === 'p00' && whole(t) && (await says()).includes('Double-tap'));
  await tt(0.5, 2); t = await state(p); ok('first time: the double tap zooms to the reading place and the hand is gone', lands(t) && !(await p.locator('.coach').count())); await p.screenshot({ path: out + '/coach-3-done.png' });
  await tt(0.5, 2); await p.reload(); await p.waitForTimeout(400); await p.locator('.pic-open').tap(); await p.waitForTimeout(500); ok('the hand never comes back', !(await p.locator('.coach').count()) && (await state(p)) !== null);
  await pinch([40, 60, 80, 100, 120]); t = await state(p); ok('touch: two fingers moving apart zoom in about the place between them', near(t.w, 3 * 390, 40) && near((t.l + t.r) / 2, 195, 12) && t.k === 'front');
  await pinch([120, 90, 60, 40, 30, 20]); t = await state(p); ok('touch: moving together zooms out, never smaller than the whole picture', whole(t));
  await p.touchscreen.tap(cx + 100, cy); await p.waitForTimeout(380); await p.screenshot({ path: out + '/touch-slide.png' }); await p.waitForTimeout(400); t = await state(p); ok('touch: a tap on the right turns to the next picture, and there are still no arrows', t.k === 'p00' && !(await p.locator('.full-go').first().isVisible()));
  await swipe(0, 200); ok('touch: a swipe down leaves', (await state(p)) === null && (await inline(p)) === 'p00');
  await p.evaluate(() => localStorage.removeItem('biblion-hand')); await p.reload(); await p.waitForTimeout(400); await p.locator('.pic-open').tap(); await p.waitForTimeout(400); await p.goBack(); await p.waitForTimeout(400);
  ok('first time: Back still leaves while the hand shows', (await state(p)) === null); await p.locator('.pic-open').tap(); await p.waitForTimeout(400); ok('...and the hand is there again next time, until the moves are made', (await says()).includes('next page'));
  await p.close();
  // From a set's panel.
  p = await open(390, 844, '#/x/set'); await p.evaluate(() => { location.hash = '#/x/set?b=lighthouse'; }); await p.waitForTimeout(400); await p.click('.sheet .pic-open'); await p.waitForTimeout(300); await tap(p, 0.8, 0.5); t = await state(p);
  ok('set panel: its picture opens full screen too; a tap on the right turns', t.k === 'p00');
  await tap(p, 0.5, 0.5, true); ok('set panel: a double tap zooms there too', lands(await state(p))); await p.screenshot({ path: out + '/full-panel.png' });
  await tap(p, 0.8, 0.5); t = await state(p); ok('set panel: stays zoomed on the next page', lands(t) && t.k === 'p01');
  await p.goBack(); await p.waitForTimeout(400); ok('set panel: Back leaves the full screen for the book\'s panel, on the page last seen', (await state(p)) === null && (await p.locator('.sheet h2').textContent()).includes('Lighthouse') && (await p.locator('.sheet .turn-cap').textContent()).includes('3 /'));
  await p.goBack(); await p.waitForTimeout(400); ok('set panel: Back again closes the panel, to the set', !(await p.locator('.sheet').count()) && /#\/x\/set$/.test(p.url()), p.url()); await p.close();
  console.log(errs.length ? 'ERRORS ' + errs.join('; ') : 'no script errors'); await b.close();
})();
