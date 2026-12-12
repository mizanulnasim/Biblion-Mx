// node trace.mjs <id> <view> <spp> <out.png> [query]: one still from trace.html, saved as a PNG.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/home/user/biblion-mx/')('playwright');
const here = new URL('.', import.meta.url).pathname;
const [id, view, spp, out, extra = ''] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => console.log('LOG', m.text()));
await p.goto(`http://127.0.0.1:8765${here}trace.html?id=${id}&view=${view}&spp=${spp}${extra ? '&' + extra : ''}`);
await p.waitForFunction(() => window.done, null, { timeout: 0, polling: 1000 });
const done = await p.evaluate(() => window.done);
console.log(JSON.stringify(done));
if (!done.error) {
  const url = await p.evaluate(() => document.getElementById('c').toDataURL('image/png'));
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
}
await b.close();
