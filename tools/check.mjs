// Hygiene check. Fails (exit 1) on:
//   - a source file that no build reaches (dead file)
//   - an export nothing imports, or an import nothing uses (dead code)
//   - console.* or debugger in shipped code (one operational error log in
//     the server router is allowed)
//   - colour values outside client/styles/tokens.css (and tokens-public.css,
//     the customer pages' own)
//   - message ids: unused, missing, only in one language, empty, different
//     placeholders between languages, or Bangla text with no Bangla in it
//   - an action without a handler, or a handler without an action
//   - a shipped file over its size budget
// Usage: node tools/check.mjs   (runs a build first)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { LANGS, ROOT, build, literals, loadLocale } from './build.mjs';

const problems = [];
const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');

function walk(dir, ext) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, ext));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

function checkModules(result) {
  const shipped = [...result.client, ...result.server];
  const reached = new Set(shipped.map((m) => m.file));
  const sources = ['shared', 'server', path.join('client', 'src')].flatMap((d) => walk(path.join(ROOT, d), '.js'));
  for (const file of sources) if (!reached.has(file)) problems.push(`Dead file (no build reaches it): ${rel(file)}`);

  const imported = new Set();
  for (const mod of shipped) for (const imp of mod.imports) for (const n of imp.names) imported.add(`${imp.from}#${n.name}`);
  // An export a test imports is used too: a piece of shipped code exported so
  // a rule can be tested on its own (it must still be reached by a build).
  for (const file of walk(path.join(ROOT, 'tests'), '.mjs')) {
    const code = fs.readFileSync(file, 'utf8');
    for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
      const from = path.resolve(path.dirname(file), m[2]);
      for (const name of m[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean)) imported.add(`${from}#${name}`);
    }
  }
  // A page declared for the router is used: the build's route list loads it.
  for (const r of result.routes) imported.add(`${path.join(ROOT, r.module)}#${r.name}`);
  // The customer pages' second file is fetched when asked for: what their
  // first file asks of it by name is used.
  const more = path.join(ROOT, 'client', 'src', 'public', 'more.js');
  const first = fs.readFileSync(path.join(ROOT, 'client', 'src', 'public', 'main.js'), 'utf8');
  for (const mod of shipped) if (mod.file === more) for (const name of mod.exports) if (new RegExp(`\\b${name}\\b`).test(first)) imported.add(`${more}#${name}`);
  const entries = new Set([path.join(ROOT, 'server', 'main.js')]);
  const seen = new Set();
  for (const mod of shipped) {
    if (seen.has(mod.file)) continue;
    seen.add(mod.file);
    if (entries.has(mod.file)) continue;
    for (const name of mod.exports) {
      if (!imported.has(`${mod.file}#${name}`)) problems.push(`Unused export '${name}' in ${rel(mod.file)}`);
    }
  }
  return [...seen].map((file) => ({ file, code: stripComments(fs.readFileSync(file, 'utf8')) }));
}

const CONSOLE_ALLOWED = { 'server/kernel/router.js': /console\.error\(/g };
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

function checkCode(files) {
  const all = [...files, { file: path.join(ROOT, 'client', 'sw.js'), code: stripComments(read('client/sw.js')) }];
  for (const { file, code } of all) {
    const name = rel(file);
    let rest = code;
    if (CONSOLE_ALLOWED[name]) rest = rest.replace(CONSOLE_ALLOWED[name], '');
    if (/\bconsole\./.test(rest)) problems.push(`console.* in ${name}`);
    if (/\bdebugger\b/.test(code)) problems.push(`debugger in ${name}`);
    // A name declared twice at the top of a module is an error in a real
    // module, even where the bundle would let it through.
    const seen = new Set();
    for (const m of code.matchAll(/^(?:export )?(?:async )?(?:function\*? |const |let |class )(\w+)/gm)) {
      if (seen.has(m[1])) problems.push(`'${m[1]}' declared twice in ${name}`);
      seen.add(m[1]);
    }
  }
  // Colours: only the design tokens hold them. The brand accent default is
  // a setting value and lives with the settings.
  for (const { file, code } of all) {
    const name = rel(file);
    if (name === 'shared/schema/settings.js') continue;
    const withoutIds = code.replace(/#\/[\w/-]*/g, '').replace(/['"`]#[a-z][\w-]*['"`]/g, '');
    if (COLOUR.test(withoutIds.replace(/&#\d+;/g, ''))) problems.push(`Colour value in ${name} (use a token from tokens.css)`);
  }
  for (const sheet of ['app.css', 'public.css', 'fonts.css']) {
    if (COLOUR.test(read(`client/styles/${sheet}`))) problems.push(`Colour value in client/styles/${sheet} (use a token from tokens.css)`);
  }
  // One class, one top-level rule: two pages giving the same class name
  // different looks would style each other.
  for (const sheet of ['app.css', 'public.css']) {
    const seen = new Set();
    for (const m of read(`client/styles/${sheet}`).matchAll(/^(\.[\w-]+) \{/gm)) {
      if (seen.has(m[1])) problems.push(`Style rule ${m[1]} written twice in client/styles/${sheet}`);
      seen.add(m[1]);
    }
  }
}

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

// Top-level placeholder names only: words inside plural branches
// ("{count, plural, one {waits} other {wait}}") are text, not placeholders.
function placeholders(text) {
  const names = new Set();
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth === 0) {
        const m = /^\{\s*([a-z_]+)\s*[,}]/.exec(text.slice(i));
        if (m) names.add(m[1]);
      }
      depth++;
    } else if (text[i] === '}') {
      depth--;
    }
  }
  return [...names].sort().join(',');
}

function checkMessages(files) {
  const locales = Object.fromEntries(LANGS.map((l) => [l, loadLocale(l)]));
  const en = locales.en;
  for (const lang of LANGS.slice(1)) {
    for (const key of Object.keys(en)) if (!(key in locales[lang])) problems.push(`Message ${key} has no ${lang} text`);
    for (const key of Object.keys(locales[lang])) if (!(key in en)) problems.push(`Message ${key} is in ${lang} but not en`);
  }
  for (const lang of LANGS) {
    for (const [key, text] of Object.entries(locales[lang])) {
      if (typeof text !== 'string' || !text.trim()) problems.push(`Message ${key} is empty in ${lang}`);
      else if (lang !== 'en' && key in en && placeholders(text) !== placeholders(en[key])) {
        problems.push(`Message ${key}: placeholders differ between en and ${lang}`);
      }
    }
  }
  for (const [key, text] of Object.entries(locales.bn)) {
    if (typeof text === 'string' && /[A-Za-z]{3}/.test(text.replace(/\{[^}]*\}/g, '')) && !/[ঀ-৿]/.test(text)) {
      problems.push(`Message ${key} looks untranslated in bn`);
    }
  }
  const used = new Set();
  for (const { code } of files) for (const lit of literals(code)) used.add(lit);
  for (const key of Object.keys(en)) if (!used.has(key)) problems.push(`Unused message id ${key}`);
  for (const { file, code } of files) {
    for (const m of code.matchAll(/\bt\(\s*'([^']+)'/g)) {
      if (!(m[1] in en)) problems.push(`Missing message id ${m[1]} (${rel(file)})`);
    }
    // pub.* messages ship only with the public events page.
    const publicPage = rel(file).startsWith('client/src/public/');
    for (const lit of literals(code)) if (lit.startsWith('pub.') && lit in en && !publicPage) problems.push(`Public page message ${lit} used outside it (${rel(file)})`);
  }
}

async function checkActions() {
  const { ACTIONS } = await import(pathToFileURL(path.join(ROOT, 'shared/contract/actions.js')));
  const { HANDLERS } = await import(pathToFileURL(path.join(ROOT, 'server/modules/index.js')));
  for (const name of Object.keys(ACTIONS)) if (!HANDLERS[name]) problems.push(`Action ${name} has no handler`);
  for (const name of Object.keys(HANDLERS)) if (!ACTIONS[name]) problems.push(`Handler ${name} is not in the action list`);
}

// Size budgets (compressed bytes, as the phone downloads them), so the app
// stays quick to open on a slow connection.
const BUDGETS = [
  [/^app\.[0-9a-f]+\.js$/, 100000, 'start-up script'],
  [/^app\.[0-9a-f]+\.css$/, 12000, 'styles'],
  [/^locales\//, 50000, 'language file'],
  [/^pages\//, 15000, 'page'],
  [/^public\./, 12000, 'public events script'],
  [/^public-more\./, 12000, 'public events second script'],
];

// A name imported but never used (dead code).
function checkImports(files) {
  for (const { file, code } of files) {
    const names = [...code.matchAll(/^import \{([^}]+)\}/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(' as ').pop()).filter(Boolean));
    const body = code.replace(/^import [\s\S]*?;$/gm, '');
    for (const name of names) if (!new RegExp(`\\b${name}\\b`).test(body)) problems.push(`Unused import ${name} in ${rel(file)}`);
  }
}

function checkSizes(result) {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of walk(result.web)) {
    const rel = path.relative(result.web, file).split(path.sep).join('/');
    const budget = BUDGETS.find(([re]) => re.test(rel));
    if (!budget) continue;
    const size = gzipSync(fs.readFileSync(file), { level: 9 }).length;
    if (size > budget[1]) problems.push(`The ${budget[2]} ${rel} is ${size} bytes compressed; the budget is ${budget[1]}`);
  }
}

// The browser bundles leave out whole lines starting with // (bundle.mjs),
// so no line of a multi-line string or template in the client's code may
// start that way. Walks the code: strings, templates (with their ${…}
// parts), comments and regular expressions.
function templateCommentLines(code) {
  const found = [];
  const stack = ['code'];
  let line = 1;
  let prev = '';
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    const top = stack[stack.length - 1];
    if (c === '\n') {
      line++;
      if ((top === 'tpl' || top === 'str') && /^[ \t]*\/\//.test(code.slice(i + 1, i + 200))) found.push(line);
      continue;
    }
    if (top === 'tpl') {
      if (c === '\\') i++;
      else if (c === '`') stack.pop();
      else if (c === '$' && code[i + 1] === '{') { stack.push('code'); i++; }
      continue;
    }
    if (top === "'" || top === '"') {
      if (c === '\\') i++;
      else if (c === top) stack.pop();
      continue;
    }
    // In code.
    if (c === '/' && code[i + 1] === '/') { i = code.indexOf('\n', i) - 1; if (i < 0) break; continue; }
    if (c === '/' && code[i + 1] === '*') { const end = code.indexOf('*/', i + 2); line += code.slice(i, end).split('\n').length - 1; i = end + 1; continue; }
    if (c === '/' && (!prev || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || /\breturn$/.test(code.slice(Math.max(0, i - 7), i).trim()))) {
      let inClass = false;
      for (i++; i < code.length && code[i] !== '\n'; i++) {
        if (code[i] === '\\') i++;
        else if (code[i] === '[') inClass = true;
        else if (code[i] === ']') inClass = false;
        else if (code[i] === '/' && !inClass) break;
      }
      prev = '/';
      continue;
    }
    if (c === "'" || c === '"') stack.push(c);
    else if (c === '`') stack.push('tpl');
    else if (c === '{') stack.push('code');
    else if (c === '}' && stack.length > 1) stack.pop();
    if (!/\s/.test(c)) prev = c;
  }
  // Not back where it started: the walk misread the code, so say so.
  if (stack.length !== 1) found.push(0);
  return found;
}

function checkBrowserComments(result) {
  for (const m of result.client) {
    for (const n of templateCommentLines(m.source)) problems.push(n ? `${rel(m.file)}:${n}: a line of text starting with // (the browser bundle would drop it)` : `${rel(m.file)}: couldn't be read for lines starting with //`);
  }
}

export async function check() {
  problems.length = 0;
  const result = build();
  const files = checkModules(result);
  checkCode(files);
  checkImports(files);
  checkMessages(files);
  checkSizes(result);
  checkBrowserComments(result);
  await checkActions();
  return problems.slice();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = await check();
  if (found.length) {
    process.stderr.write(`Hygiene check failed (${found.length}):\n${found.map((p) => `  - ${p}`).join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write('Hygiene check passed.\n');
}
