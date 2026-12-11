// node shots.mjs : serves prototypes/ on this machine, opens the demo page, and writes shots/: each card as the
// 1200 x 630 PNG it would be shared as, and the whole page on a desktop and on a phone. It stops with an error on a
// console error, a picture that did not load or a sideways scroll.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url)), out = fileURLToPath(new URL('shots/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const problems = [];

const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root) || !TYPES[path.extname(file)] || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] }).end(fs.readFileSync(file));
});
await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
const url = `http://127.0.0.1:${server.address().port}/share-card/index.html`;

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [name, viewport] of Object.entries({ desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } })) {
  const page = await browser.newPage({ viewport });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${name}: console ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`${name}: could not load ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${name}: ${r.status()} for ${r.url()}`); });
  await page.goto(url);
  await page.waitForSelector('html[data-ready]', { timeout: 15000 }).catch(() => problems.push(`${name}: the cards were never drawn`));
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push(`${name}: sideways scroll`);
  await page.screenshot({ path: `${out}page-${name}.png`, fullPage: true });
  if (name === 'desktop') {
    const cards = await page.evaluate(() => Array.from(document.querySelectorAll('canvas'), (c) => [c.id, c.toDataURL('image/png').split(',')[1]]));
    if (cards.length !== 6) problems.push(`${cards.length} cards were drawn, not 6`);
    for (const [id, png] of cards) fs.writeFileSync(`${out}${id}.png`, Buffer.from(png, 'base64'));
  }
  await page.close();
}
await browser.close();
server.close();

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`shots written to ${out}, no problems found`);
