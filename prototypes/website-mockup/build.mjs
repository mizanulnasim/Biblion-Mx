// node build.mjs  ->  biblion-website-mockup.html (one self-contained file)
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const A = path.resolve(here, '../events-design/assets');
const rd = (f) => fs.readFileSync(path.join(here, 'src', f), 'utf8');
const b64 = (f) => fs.readFileSync(path.join(A, f)).toString('base64');
let css = rd('base-core.css') + '\n' + rd('base-site.css') + '\n' + rd('app.css');
css = css.replace(/url\("\.\.\/assets\/([a-z0-9-]+\.woff2)"\)/g, (_, f) => `url("data:font/woff2;base64,${b64(f)}")`);
const photos = {}; for (const k of ['film', 'launch', 'story']) photos[k] = 'data:image/svg+xml,' + encodeURIComponent(rd(k + '.svg').replace(/\n/g, ''));
// Each book's ray-traced stills (made by ../stills/pack.py), with the colour of the backdrop they were taken on.
const SD = path.join(here, 'src', 'stills'), stills = {};
if (fs.existsSync(path.join(SD, 'stills.json'))) for (const [id, x] of Object.entries(JSON.parse(fs.readFileSync(path.join(SD, 'stills.json'), 'utf8')))) {
  const pic = (f) => 'data:image/webp;base64,' + fs.readFileSync(path.join(SD, f)).toString('base64');
  // v: the photos, in showing order; w: the open book with both pages, for wide screens; z: where zooming in lands on
  // each (left, top, right, in shares of the picture).
  stills[id] = { bg: x.bg, v: Object.fromEntries(x.views.map((v) => [v, pic(`${id}-${v}.webp`)])), w: Object.fromEntries(x.wide.map((v) => [v, pic(`${id}-${v}.webp`)])), z: x.zoom };
}
const js = [rd('data.js'), rd('art.js'), rd('app.js').replace("'__LOGO__'", JSON.stringify('data:image/png;base64,' + b64('biblion-logo.png'))).replace('__PHOTOS__', JSON.stringify(photos)).replace('__STILLS__', JSON.stringify(stills))].join('\n');
const html = `<!doctype html>
<html lang="en" class="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Biblion · Bookstore, café and cultural space</title>
<style>${css}</style></head>
<body><div id="app"></div>
<script>(function(){"use strict";
${js.replace(/<\/script/g, '<\\/script')}
})();</script></body></html>`;
fs.writeFileSync(path.join(here, 'biblion-website-mockup.html'), html);
console.log('wrote', (html.length / 1024).toFixed(0), 'KB chars;', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB bytes');
