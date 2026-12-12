// Builds the app.
//   dist/web  the PWA for GitHub Pages: hashed script, styles and locales,
//             index.html, events.html (the public events pages, with their
//             own small script and pub.* messages), config.js, the manifest, and a service worker whose
//             file list comes from this build (not rewritten afterwards)
//   dist/gas  the Apps Script project: one Code.js and appsscript.json
// Usage: node tools/build.mjs [--api <Apps Script /exec URL>]

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle, bundleApp } from './bundle.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LANGS = ['en', 'bn'];
import { SETTINGS } from '../shared/schema/settings.js';
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '../shared/intake/kinds.js';
import { PAPER_CAPS } from '../client/src/offline/papers.js';

// Biblion's colour: everyone's starting accent, the browser bar and the splash.
const BRAND_ACCENT = SETTINGS.accent.start;
const ICON_BACKGROUND = '#ffffff';

const hash = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 10);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// Every namespace file of a language, merged into one object.
export function loadLocale(lang) {
  const dir = path.join(ROOT, 'locales', lang);
  const merged = {};
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const part = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    for (const key of Object.keys(part)) {
      if (key in merged) throw new Error(`Message id ${key} is defined twice in locales/${lang}`);
      merged[key] = part[key];
    }
  }
  return merged;
}

// The quoted strings in code: every message id appears as one (the hygiene
// check makes sure), so a page's own messages can be found in its code.
export function literals(code) {
  const out = new Set();
  // Message ids are always written in plain quotes. Template literals are
  // left out: their ${…} parts would make backtick pairs unreliable.
  // Each quote kind is scanned on its own, so an attribute value in double
  // quotes can't hide a single-quoted id inside it.
  for (const m of code.matchAll(/'((?:\\.|[^'\\\n])*)'/g)) out.add(m[1]);
  for (const m of code.matchAll(/"((?:\\.|[^"\\\n])*)"/g)) out.add(m[1]);
  return out;
}

function manifest() {
  return JSON.stringify({
    name: 'Biblion Management',
    short_name: 'Biblion',
    description: 'Accounts, books, café, staff and documents for Biblion bookstore café',
    start_url: './#/',
    scope: './',
    display: 'standalone',
    orientation: 'any',
    background_color: ICON_BACKGROUND,
    theme_color: BRAND_ACCENT,
    // Android Share: files of the types an upload takes, to an address
    // under the app's own (the service worker answers it, client/sw.js).
    share_target: {
      action: './share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { files: [{ name: 'file', accept: [...UPLOAD_TYPES, '.csv'] }] },
    },
    icons: [
      { src: 'assets/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'assets/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2);
}

// Styles as phones download them: comments, line breaks and the spaces
// around braces, colons, semicolons and commas left out (the source keeps
// them). Nothing in a quoted string here holds ": ", "; " or ", ".
function smallCss(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};])\s*/g, '$1').replace(/([:,])\s+/g, '$1').replace(/;}/g, '}').trim();
}

// pagesUrl: the app's GitHub Pages address, for the page the Apps Script
// address opens (its scripts, styles and messages load from there).
export function build({ apiUrl = '/api', pagesUrl = './', outDir = path.join(ROOT, 'dist') } = {}) {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    fs.rmSync(outDir, { recursive: true, force: true });
    const web = path.join(outDir, 'web');
    const gas = path.join(outDir, 'gas');
    fs.mkdirSync(path.join(web, 'locales'), { recursive: true });
    fs.mkdirSync(path.join(web, 'assets'), { recursive: true });
    fs.mkdirSync(gas, { recursive: true });

    const hashed = [];
    const emit = (name, ext, text) => {
      const file = `${name}.${hash(text)}.${ext}`;
      fs.writeFileSync(path.join(web, file), text);
      hashed.push(file);
      return file;
    };

    // Every page the app has, read from its declaration (path, title and
    // permission come first); its code loads when the page is first opened.
    const PAGE = /export const (\w+Page) = \{\s*path: '([^']+)',\s*title: '([^']+)',(?:\s*perm: '([^']+)',)?/g;
    const pagesDir = path.join(ROOT, 'client', 'src', 'pages');
    const declared = fs.readdirSync(pagesDir).sort().flatMap((f) => [...read(`client/src/pages/${f}`).matchAll(PAGE)]
      .map((m) => ({ file: path.join(pagesDir, f), name: m[1], path: m[2], title: m[3], perm: m[4] || '' })));
    const app = bundleApp('client/src/main.js', [...new Set(declared.map((d) => d.file))]);
    const js = emit('app', 'js', app.core.code);
    fs.mkdirSync(path.join(web, 'pages'), { recursive: true });
    const chunkFile = new Map(app.chunks.map((c) => [c.file, emit(`pages/${path.basename(c.file, '.js')}`, 'js', c.code)]));
    const routes = declared.map((d) => ({
      path: d.path, title: d.title, perm: d.perm, name: d.name,
      module: path.relative(ROOT, d.file).split(path.sep).join('/'), chunk: chunkFile.get(d.file) || '',
    }));
    const client = { modules: [...app.core.modules, ...app.chunks.flatMap((c) => c.modules)] };
    const fonts = `${read('client/styles/tokens.css')}\n${read('client/styles/fonts.css')}`;
    const css = emit('app', 'css', smallCss(`${fonts}\n${read('client/styles/app.css')}`));
    const pubCss = emit('public', 'css', smallCss(`${fonts}\n${read('client/styles/tokens-public.css')}\n${read('client/styles/public.css')}`));
    const server = bundle('server/main.js', 'gas');

    // Messages only one page's code uses (not the start-up script, the
    // server, or a page title) load with that page; the rest at start-up.
    const english = loadLocale('en');
    const shared = new Set([...literals(app.core.code), ...literals(server.code), ...declared.map((d) => d.title)]);
    const own = new Map(app.chunks.map((c) => [c.file, [...literals(c.code)].filter((k) => k in english && !shared.has(k))]));
    const paged = new Set([...own.values()].flat());
    const locales = {};
    const pageLocales = new Map(app.chunks.map((c) => [c.file, {}]));
    for (const lang of LANGS) {
      const all = loadLocale(lang);
      const pick = (keys) => JSON.stringify(Object.fromEntries(keys.map((k) => [k, all[k]])));
      // pub.* messages are the public events pages' only (put in their page).
      locales[lang] = emit(`locales/${lang}`, 'json', pick(Object.keys(all).filter((k) => !paged.has(k) && !k.startsWith('pub.'))));
      for (const [file, keys] of own) if (keys.length) pageLocales.get(file)[lang] = emit(`locales/${lang}-${path.basename(file, '.js')}`, 'json', pick(keys));
    }
    declared.forEach((d, i) => {
      if (Object.keys(pageLocales.get(d.file) || {}).length) routes[i].strings = pageLocales.get(d.file);
    });

    // The public events pages: their own script and their messages.
    // In two files: what every visitor needs, and what is fetched when asked
    // for (the ticket, sharing, the calendar: client/src/public/more.js).
    const pub = bundleApp('client/src/public/main.js', ['client/src/public/more.js']);
    const pubJs = emit('public', 'js', pub.core.code);
    const pubMore = emit('public-more', 'js', pub.chunks[0].code);
    const pubStrings = Object.fromEntries(LANGS.map((lang) => {
      const all = loadLocale(lang);
      return [lang, Object.fromEntries(Object.keys(all).filter((k) => k.startsWith('pub.')).map((k) => [k, all[k]]))];
    }));
    client.modules.push(...pub.core.modules, ...pub.chunks[0].modules);

    const assets = fs.readdirSync(path.join(ROOT, 'assets')).sort().map((f) => {
      fs.copyFileSync(path.join(ROOT, 'assets', f), path.join(web, 'assets', f));
      return `assets/${f}`;
    });

    // The files' contents too, so a changed font or logo makes a new build.
    const assetHashes = assets.map((a) => hash(fs.readFileSync(path.join(web, a))));
    const id = hash(hashed.join('|') + assets.join('|') + assetHashes.join('|') + read('client/sw.js') + read('client/index.html') + read('client/events.html') + JSON.stringify(pubStrings));
    const buildInfo = { id, locales, routes };
    fs.writeFileSync(path.join(web, 'index.html'), read('client/index.html')
      .replace('{{THEME_COLOR}}', BRAND_ACCENT)
      .replace('{{CSS}}', css)
      .replace('{{JS}}', js)
      .replace('{{BUILD_JSON}}', JSON.stringify(buildInfo)));
    fs.writeFileSync(path.join(web, 'events.html'), read('client/events.html')
      .replace('{{THEME_COLOR}}', BRAND_ACCENT)
      .replace('{{CSS}}', pubCss)
      .replace('{{JS}}', pubJs)
      .replace('{{STRINGS}}', JSON.stringify({ ...pubStrings, more: pubMore }).replace(/</g, '\\u003c')));
    fs.writeFileSync(path.join(web, 'config.js'), `window.BIBLION_CONFIG = ${JSON.stringify({ API_URL: apiUrl })};\n`);
    fs.writeFileSync(path.join(web, 'manifest.webmanifest'), manifest());

    // What the service worker keeps (client/sw.js): the page and what it
    // needs to start, at install; the pages and one language's messages
    // after; the customer pages' own files and the large install icons, never.
    // It is also told which shared papers it may take (their types and limits).
    const shell = ['', 'index.html', 'config.js', 'manifest.webmanifest'];
    const START_ASSETS = ['assets/barlow-regular.woff2', 'assets/barlow-semibold.woff2', 'assets/roboto-mono-600.woff2', 'assets/biblion-logo.png', 'assets/icon-192.png'];
    const start = [...shell, js, css, ...Object.values(locales), ...START_ASSETS];
    const kept = [...hashed.filter((f) => !f.startsWith('public')), ...assets.filter((a) => !/icon-(maskable-)?512|apple-touch|leaves/.test(a))];
    fs.writeFileSync(path.join(web, 'sw.js'), `self.BUILD = ${JSON.stringify({ id, shell, start, kept, papers: { types: UPLOAD_TYPES, max_bytes: MAX_UPLOAD_BYTES, ...PAPER_CAPS } })};\n${read('client/sw.js')}`);

    // The messages, for the emails the server writes (server/kernel/i18n.js).
    const serverLocales = Object.fromEntries(LANGS.map((lang) => [lang, loadLocale(lang)]));
    // The logo, for the letterhead of month-end PDFs (server/modules/report-files.js).
    const logo = `data:image/png;base64,${fs.readFileSync(path.join(ROOT, 'assets/biblion-logo.png')).toString('base64')}`;
    // The app's fonts, carried inside those PDFs' pages: Google has none of
    // them (server/fonts holds the same fonts as assets, as WOFF).
    const pdfFonts = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'server/fonts')).sort().map((f) => [f.replace('.woff', ''), fs.readFileSync(path.join(ROOT, 'server/fonts', f)).toString('base64')]));
    // The light theme's design tokens, for the same PDFs' colours and fonts.
    const root = /:root\s*\{([^}]*)\}/.exec(read('client/styles/tokens.css'))[1];
    const tokens = Object.fromEntries([...root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    fs.writeFileSync(path.join(gas, 'Code.js'), `var BIBLION_BUILD = ${JSON.stringify(hash(server.code))};\nvar BIBLION_LOCALES = ${JSON.stringify(serverLocales)};\nvar BIBLION_LOGO = ${JSON.stringify(logo)};\nvar BIBLION_FONTS = ${JSON.stringify(pdfFonts)};\nvar BIBLION_TOKENS = ${JSON.stringify(tokens)};\nvar BIBLION_SITE = ${JSON.stringify(/^https?:/.test(pagesUrl) ? pagesUrl.replace(/\/?$/, '/') : '')};\n${server.code}`);
    fs.copyFileSync(path.join(ROOT, 'server/appsscript.json'), path.join(gas, 'appsscript.json'));
    // The same page for the Apps Script address: everything it loads comes
    // from GitHub Pages, and it reaches the server through google.script.run.
    fs.writeFileSync(path.join(gas, 'App.html'), fs.readFileSync(path.join(web, 'index.html'), 'utf8')
      .replace('<head>', `<head>\n  <base href="${pagesUrl}">`)
      .replace('<script src="config.js"></script>', `<script>window.BIBLION_CONFIG = ${JSON.stringify({ API_URL: 'apps-script' })};</script>`));

    return { id, web, gas, client: client.modules, server: server.modules, routes };
  } finally {
    process.chdir(cwd);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => (process.argv.indexOf(name) > 0 ? process.argv[process.argv.indexOf(name) + 1] : fallback);
  const result = build({ apiUrl: arg('--api', '/api'), pagesUrl: arg('--pages', './') });
  process.stdout.write(`Built ${result.id}: ${path.relative(ROOT, result.web)} and ${path.relative(ROOT, result.gas)}\n`);
}
