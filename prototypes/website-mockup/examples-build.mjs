// node examples-build.mjs  ->  biblion-website-examples.html: the mock-up plus example pages for the owner to choose
// from (#/x/sets, #/x/set?s=…). The pictures come from ../examples (made by ../stills/comp.py).
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const E = path.resolve(here, '../examples');
let html = fs.readFileSync(path.join(here, 'biblion-website-mockup.html'), 'utf8');
const pics = {};
for (const f of fs.readdirSync(E)) if (f.endsWith('.webp')) pics[f.slice(0, -5)] = 'data:image/webp;base64,' + fs.readFileSync(path.join(E, f)).toString('base64');
const js = fs.readFileSync(path.join(here, 'src', 'examples.js'), 'utf8').replace('__EXAMPLES__', JSON.stringify(pics)).replace('__PLACES__', fs.readFileSync(path.join(E, 'places.json'), 'utf8'));
const css = fs.readFileSync(path.join(here, 'src', 'examples.css'), 'utf8');
// The examples go in just before the mock-up draws its first page.
const at = html.lastIndexOf('\nrender();\n');
if (at < 0) throw new Error('the mock-up no longer ends where the examples go in');
html = html.slice(0, at) + '\n' + js.replace(/<\/script/g, '<\\/script') + html.slice(at);
html = html.replace('</style>', css + '</style>');
// Only the books in the example sets keep their photos here, so the file stays quick to make, check and open; the
// other books show their drawn covers.
const keep = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(E, 'places.json'), 'utf8'))).flatMap((x) => x.books.map((k) => k.id)));
html = html.replace(/^const STILL = (\{.*\});$/m, (_, all) => 'const STILL = ' + JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(all)).filter(([id]) => keep.has(id)))) + ';');
fs.writeFileSync(path.join(here, 'biblion-website-examples.html'), html);
console.log('wrote', (Buffer.byteLength(html) / 1024).toFixed(0), 'KB');
