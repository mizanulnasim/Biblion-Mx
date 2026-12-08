// A document as a letterhead page for Google to turn into a PDF: the
// month-end reports, requisitions and lists (server/modules/report-files.js)
// and salary payment receipts (server/modules/pay-receipt.js). A model is
// {title, sub, blocks} as server/modules/reports.js describes.

import { digitsFor } from '../../shared/lib/messages.js';
import { dayText, dayYearText, figureText, hoursText, monthText, moneyText, text, timeText } from './i18n.js';

// The page's look, with the design tokens' values put in (Google's PDF
// maker may not know CSS variables).
const DOC_CSS_RAW = `
@page { size: A4; margin: 14mm 16mm 16mm; }
body { font-family: Barlow, 'Anek Bangla', 'Noto Sans Bengali', Arial, Helvetica, sans-serif; font-size: 10pt; color: var(--brand-ink); }
.lh { width: 100%; border-collapse: collapse; border-bottom: 1px solid var(--brand-ink); margin-bottom: 14px; }
.lh td { border: 0; padding: 0 0 8px; vertical-align: middle; }
.lh img { height: 44px; } .lh .who { text-align: right; font-size: 8pt; line-height: 1.45; color: var(--brand-muted); }
.lh .tag { font-family: 'Roboto Mono', 'Anek Bangla', 'Courier New', monospace; font-size: 8.5pt; color: var(--brand-sage); }
h2 { margin: 6px 0 8px; font-family: 'Roboto Mono', 'Anek Bangla', 'Courier New', monospace; font-weight: normal; font-size: 15pt; }
h3 { margin: 16px 0 4px; font-family: 'Roboto Mono', 'Anek Bangla', 'Courier New', monospace; font-weight: normal; font-size: 10.5pt; }
.meta { background: var(--brand-tint); border-radius: 10px; padding: 6px 12px; margin: 0 0 12px; color: var(--brand-muted); }
.meta p { margin: 2px 0; }
table.grid { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; } .grid td, .grid th { padding: 4px 6px; border-bottom: 1px solid var(--brand-line); text-align: left; }
.grid th { font-family: 'Roboto Mono', 'Anek Bangla', 'Courier New', monospace; font-weight: normal; font-size: 8pt; color: var(--brand-muted); border-bottom: 2px dotted var(--brand-dots); }
.muted { color: var(--brand-muted); }
.secret { margin: 0 0 4px; font-family: 'Roboto Mono', 'Anek Bangla', 'Courier New', monospace; font-size: 8pt; color: var(--danger); }
.n, .grid .n { text-align: right; } .grid .tot td { font-weight: bold; background: var(--brand-tint); border: 0; }
.foot { margin-top: 24px; border-top: 1px solid var(--brand-ink); padding-top: 4px; font-family: 'Roboto Mono', 'Anek Bangla', 'Courier New', monospace; font-size: 8pt; color: var(--brand-sage); }
`;
const withTokens = (css) => css.replace(/var\((--[\w-]+)\)/g, (m, name) => (globalThis.BIBLION_TOKENS || {})[name] || 'inherit');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// A report text as words (shared/reports/sheets.js has the kinds).
export function textOf(lang) {
  const words = (x) => {
    if (x === null || x === undefined) return '';
    if (typeof x === 'number') return figureText(lang, x);
    if (typeof x === 'string') return x;
    if ('s' in x) return x.s;
    if ('n' in x) return digitsFor(lang, x.n);
    if ('d' in x) return x.d ? dayText(lang, x.d) : '';
    if ('dy' in x) return dayYearText(lang, x.dy);
    if ('mo' in x) return monthText(lang, x.mo);
    if ('ti' in x) return timeText(lang, x.ti);
    if ('h' in x) return hoursText(lang, x.h[0], x.h[1]) + (x.half ? ' ½' : '');
    return text(lang, x.t, Object.fromEntries(Object.entries(x.p || {}).map(([k, v]) => [k, v && typeof v === 'object' ? words(v) : v])));
  };
  return words;
}

// The app's own fonts, carried inside the page so that the PDF has the
// screen's lettering (owner's choice, 7 Dec 2026): Google's PDF maker has
// none of them. The Bangla pair, the largest, only where Bangla is written.
const FACES = [
  ['Roboto Mono', 'normal', 'roboto-mono-600'], ['Barlow', 'normal', 'barlow-regular'], ['Barlow', 'bold', 'barlow-semibold'],
  ['Anek Bangla', 'normal', 'anek-bangla-400', true], ['Anek Bangla', 'bold', 'anek-bangla-600', true],
];
function fontFaces(bangla) {
  const fonts = globalThis.BIBLION_FONTS || {};
  return FACES.filter(([, , file, bn]) => fonts[file] && (!bn || bangla))
    .map(([family, weight, file]) => `@font-face { font-family: '${family}'; font-weight: ${weight}; src: url(data:font/woff;base64,${fonts[file]}) format('woff'); }`).join('\n');
}

// The report as a page for Google to turn into a PDF.
// sensitive: marked confidential under the head (customer and booking lists).
export function pageHtml(model, lang, shop, sensitive = false) {
  const DOC_CSS = withTokens(DOC_CSS_RAW.replace('var(--brand-sage)', shop.colour));
  const words = textOf(lang);
  const cell = (x, type) => (typeof x === 'number' && (type === 'percent' || type === 'number') ? digitsFor(lang, x) : esc(words(x)));
  const blocks = model.blocks.map((b) => {
    if (b.kind === 'section') return `<h3>${esc(words(b.title))}</h3>`;
    if (b.kind === 'note') return `<p class="muted">${esc(words(b.text))}</p>`;
    if (b.kind === 'sign') return `<table class="sign"><tr>${b.labels.map((l) => `<td>${esc(words(l))}</td>`).join('')}</tr></table>`;
    if (b.kind === 'kv') {
      return `<table class="kv">${b.rows.map((r) => `<tr class="${r.total ? 'tot' : ''}"><td>${esc(words(r.label))}</td><td class="n">${typeof r.value === 'number' ? esc(moneyText(lang, r.value)) : esc(words(r.value))}</td></tr>`).join('')}</table>`;
    }
    const n = (c) => (c.type === 'text' ? '' : ' class="n"');
    return `<table class="grid"><tr>${b.columns.map((c) => `<th${n(c)}>${esc(words(c.label))}</th>`).join('')}</tr>`
      + b.rows.map((row) => `<tr>${row.map((x, i) => `<td${n(b.columns[i])}>${cell(x, b.columns[i].type)}</td>`).join('')}</tr>`).join('')
      + (b.total ? `<tr class="tot">${b.total.map((x, i) => `<td${n(b.columns[i])}>${cell(x, b.columns[i].type)}</td>`).join('')}</tr>` : '')
      + '</table>';
  }).join('\n');
  const contact = [shop.phone, shop.email].filter(Boolean).map(esc).join(' · ');
  // The shop's Bangla tagline and address on a Bangla report, where written.
  const own = (key) => (lang === 'bn' && shop[`${key}_bn`]) || shop[key];
  const logo = globalThis.BIBLION_LOGO ? `<img src="${globalThis.BIBLION_LOGO}" alt="">` : '';
  const body = `<body>
<table class="lh"><tr><td>${logo}</td><td class="who"><div class="tag">${esc(own(shop.tagline ? 'tagline' : 'name'))}</div>${esc(own('address'))}<br>${contact}</td></tr></table>
${sensitive ? `<p class="secret">${esc(words({ t: 'rep.confidential' }))}</p>` : ''}
<h2>${esc(words(model.title))}</h2>
${model.sub.length ? `<div class="meta">${model.sub.map((x) => `<p>${esc(words(x))}</p>`).join('')}</div>` : ''}
${blocks}
<div class="foot">BIBLION</div>
</body>`;
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><style>${fontFaces(/[\u0980-\u09ff]/.test(body))}\n${DOC_CSS}</style></head>${body}</html>`;
}
