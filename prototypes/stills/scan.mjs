// node scan.mjs: the flat scans of each made-up book into in/<id>/, with the book's measured facts in book.json.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/home/user/biblion-mx/')('playwright');
const here = new URL('.', import.meta.url).pathname;
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1200, height: 1400 }, deviceScaleFactor: 10 / (96 / 25.4) })).newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8765' + here + 'scan.html'); await p.evaluate(() => document.fonts.ready);
const ids = process.argv[2] ? process.argv.slice(2) : await p.evaluate(() => BOOKS.filter((b) => !b.goods).map((b) => b.id));
for (const id of ids) {
  fs.mkdirSync(`${here}in/${id}`, { recursive: true });
  let spec = await p.evaluate((id) => window.scanPart(id, 'front'), id);
  const parts = ['front', 'back', 'spine', 'p00', 'p01', ...(spec.pagesShown > 1 ? ['p10', 'p11'] : []), ...(spec.foil ? ['fx-foil'] : []), ...(spec.uv ? ['fx-uv'] : []), ...(spec.emboss ? ['fx-emboss'] : [])];
  for (const part of parts) {
    spec = await p.evaluate(([id, part]) => window.scanPart(id, part), [id, part]);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
    await p.locator('#out > *').first().screenshot({ path: `${here}in/${id}/${part}.png` });
  }
  fs.writeFileSync(`${here}in/${id}/book.json`, JSON.stringify(spec));
  console.log(id, JSON.stringify(spec));
}
await b.close();
