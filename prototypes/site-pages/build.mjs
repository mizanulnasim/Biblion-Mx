// node build.mjs <out dir> [base address]
// Writes the sample site (a made-up catalogue of twelve books and five events) as plain files, with the pictures
// beside them.
// The addresses given out are kept in addresses.json next to this file, so a later build keeps them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, planAddresses } from './pages.mjs';
import { shop, books, shelves, tags, stills } from './sample.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [out, base = 'https://biblion.example/'] = process.argv.slice(2);
if (!out) {
  console.error('Say where to write the site: node build.mjs <out dir> [base address]');
  process.exit(1);
}

const record = path.join(here, 'addresses.json');
const languages = ['bn', 'en'];
const saved = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, 'utf8')) : {};
const addresses = planAddresses({ books, events: shop.events, languages, addresses: saved });
const site = buildSite({
  shop, books, shelves, tags, base, languages, addresses,
  buy: 'https://order.biblion.example/book?id={id}&lang={lang}',
  today: new Date().toISOString().slice(0, 10),
});

for (const [file, text] of Object.entries(site)) {
  const to = path.join(out, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text);
}
for (const [cover, still] of Object.entries(stills)) {
  fs.mkdirSync(path.dirname(path.join(out, cover)), { recursive: true });
  fs.copyFileSync(path.join(here, '../website-mockup/src/stills', still), path.join(out, cover));
}
fs.writeFileSync(record, `${JSON.stringify(addresses, null, 1)}\n`);

const pages = Object.keys(site).filter((f) => f.endsWith('.html')).length;
console.log(`${pages} pages, sitemap.xml, robots.txt and ${Object.keys(stills).length} pictures written to ${out} for ${base}`);
