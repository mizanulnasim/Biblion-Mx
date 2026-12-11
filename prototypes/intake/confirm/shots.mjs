// node shots.mjs : opens the page as a phone and as a desktop, in both languages, light and dark, walks through its
// states, and writes shots/*.png. It stops with an error on a console error, a sideways scroll or a small tap target.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const page_url = new URL('index.html', import.meta.url).href, out = fileURLToPath(new URL('shots/', import.meta.url));
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };
const problems = [];

const browser = await chromium.launch();

async function open(size, lang, scheme, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport: SIZES[size], deviceScaleFactor: 2, colorScheme: scheme, reducedMotion, hasTouch: size === 'phone' });
  const page = await context.newPage(), name = `${size}-${lang}-${scheme}`;
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${name}: console ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`${name}: could not load ${r.url()}`));
  await page.goto(`${page_url}?lang=${lang}`);
  await page.evaluate(() => document.fonts.ready);
  return { page, name, close: () => context.close() };
}

// What must hold in every state: no sideways scroll, and every control at least 44 px in both directions.
async function check(page, label) {
  const found = await page.evaluate(() => {
    const bad = [];
    if (/\[object |undefined|\{\w+\}/.test(document.body.innerText)) bad.push('words that were never meant to be shown');
    if (document.documentElement.scrollWidth > innerWidth) bad.push(`sideways scroll: ${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const el of document.querySelectorAll('button, input, summary, a')) {
      const r = (el.closest('label') ?? el).getBoundingClientRect();   // a tick box is tapped by its whole row
      if (r.width && (r.width < 44 || r.height < 44)) bad.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: ${el.textContent.trim().slice(0, 30) || el.id}`);
      if (r.right > innerWidth + 0.5 || r.left < -0.5) bad.push(`off the side: ${el.textContent.trim().slice(0, 30)}`);
    }
    return bad;
  });
  problems.push(...found.map((f) => `${label}: ${f}`));
}
async function shot(page, label, fullPage = true) {
  await check(page, label);
  // A whole-page picture is taken in a window as tall as the page, so the bar that stays at the bottom is drawn there.
  const window = page.viewportSize();
  if (fullPage) await page.setViewportSize({ width: window.width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
  await page.screenshot({ path: `${out}${label}.png` });
  if (fullPage) await page.setViewportSize(window);
}

// The first view, every way it can be shown.
for (const size of Object.keys(SIZES)) for (const lang of ['en', 'bn']) for (const scheme of ['light', 'dark']) {
  const { page, name, close } = await open(size, lang, scheme);
  await shot(page, name);
  await close();
}

// Where the keyboard is, on the desktop.
{
  const { page, name, close } = await open('desktop', 'en', 'light');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  if (await page.evaluate(() => document.activeElement.dataset.key) !== 'b03:price:0') problems.push(`${name}: the fourth Tab did not reach the first offered value`);
  await page.keyboard.press('Space');
  await shot(page, `${name}-keyboard`, false);
  await close();
}

// The states, on the phone: choosing, a card that cannot be confirmed yet, typing, a book sent to be measured again
// and brought back, changing a sure field, the saved books, undo, and the end.
for (const [lang, scheme] of [['en', 'light'], ['bn', 'dark']]) {
  const { page, name, close } = await open('phone', lang, scheme, 'reduce');
  const card = (id) => page.locator(`[data-book="${id}"]`);
  const text = (id) => page.locator(id).textContent();
  const expect = (ok, what) => { if (!ok) problems.push(`${name}: ${what}`); };

  await card('b03').locator('[data-key="b03:price:0"]').click();
  await card('b03').locator('[data-key="b03:confirm"]').click({ force: true });   // it says it is not available, and still answers
  expect(await card('b03').count() === 1, 'an incomplete card was confirmed');
  expect((await text('#said')).length > 0, 'nothing was said about the blocked confirm');
  expect(await page.evaluate(() => document.activeElement.dataset.key) === 'b03:pages:0', 'focus did not go to the missing field');
  await card('b05').locator('#in-b05-pages').fill(lang === 'bn' ? '৩১২ পাতা' : '312 pages');
  await card('b07').locator('[data-key="b07:size:0"]').click();
  await card('b11').locator('summary').click();
  await page.evaluate(() => scrollTo(0, 0));
  await shot(page, `${name}-choosing`);
  expect(await card('b05').locator('#in-b05-pages').getAttribute('aria-invalid') === 'true', 'wrong typing was not marked');

  expect(await card('b03').locator('[data-key="b03:price:fix"]').isChecked() === false, 'correcting the record was on for a price');
  await card('b03').locator('[data-key="b03:pages:0"]').click();
  expect(await card('b03').locator('[data-key="b03:pages:fix"]').isChecked() === true, 'correcting the record was not on for the pages');
  await card('b03').scrollIntoViewIfNeeded();
  await shot(page, `${name}-correct-record`);
  await card('b03').locator('[data-key="b03:pages:1"]').click();
  expect(await card('b03').locator('[data-key="b03:pages:fix"]').isVisible() === false, 'correcting the record was offered for the record\'s own value');
  await page.locator('#undo').click();
  await page.locator('#undo').click();

  expect(await page.locator('[data-key$=":remeasure"]').count() === 1, 'measure again was not offered on exactly the one card with a size doubt');
  await card('b07').locator('[data-key="b07:remeasure"]').click();
  expect(await page.locator('.card').count() === 4, 'the book to measure again stayed in the cards');
  expect(await page.evaluate(() => document.activeElement.dataset.key) === 'b09:head', 'focus did not go to the next card');
  await page.locator('#undo').click();
  expect(await page.locator('.card').count() === 5, 'undo did not bring back the book to measure again');
  await card('b07').locator('[data-key="b07:remeasure"]').click();
  await page.locator('#remeasure-title').click();
  await page.evaluate(() => scrollTo(0, 0));
  await shot(page, `${name}-measure-again`);
  await page.locator('#confirm-all').click({ force: true });
  expect(await page.locator('#remeasure-list > li').count() === 1 && await page.locator('#saved-list > li').count() === 7, 'the book to measure again was saved');
  await page.locator('[data-key="b07:here"]').click();
  expect(await card('b07').locator('[data-key="b07:size:0"]').getAttribute('aria-pressed') === 'true', 'the book came back without what was chosen on it');
  expect(await page.locator('#remeasure').isVisible() === false, 'the list to measure again stayed when it was empty');

  await card('b11').locator('[data-key="b11:binding:change"]').click();
  await card('b11').locator('[data-key="b11:binding:1"]').click();
  await card('b11').locator('[data-key="b11:publisher:0"]').click();
  await card('b11').scrollIntoViewIfNeeded();
  await shot(page, `${name}-changed-field`, false);

  await page.locator('#confirm-all').click();
  expect(await page.locator('.card').count() === 3, `confirm all left ${await page.locator('.card').count()} cards, not 3`);
  await page.locator('#undo').click();
  expect(await page.locator('.card').count() === 5, 'undo did not bring the cards back');
  await page.locator('#confirm-all').click();

  await page.locator('#saved-link').click();
  await page.locator('[data-key="b11:saved"]').click();
  await page.locator('[data-key="b11:saved"]').scrollIntoViewIfNeeded();
  await shot(page, `${name}-saved-books`);

  await card('b03').locator('[data-key="b03:pages:1"]').click();
  await card('b05').locator('[data-key="b05:title:0"]').click();
  await card('b05').locator('#in-b05-pages').fill('312');
  await card('b09').locator('#in-b09-writer').fill(lang === 'bn' ? 'তাহমিদ রূপসা ওসমানি' : 'Tahmid Rupsha Osmani');
  for (const id of ['b03', 'b05', 'b09']) await card(id).locator(`[data-key="${id}:confirm"]`).click();
  expect(await page.locator('.card').count() === 0, 'cards were left at the end');
  await page.evaluate(() => { document.getElementById('saved').open = false; scrollTo(0, 0); });
  await shot(page, `${name}-all-saved`, false);

  await page.locator('#saved-link').click();
  await page.locator('[data-key="b02:saved"]').click();
  await page.locator('[data-key="b02:back"]').click();
  expect(await page.locator('.card').count() === 1, 'a saved book did not come back to be checked');
  await page.evaluate(() => scrollTo(0, 0));
  await shot(page, `${name}-sent-back`, false);
  await close();
}

await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('shots written, no problems found');
