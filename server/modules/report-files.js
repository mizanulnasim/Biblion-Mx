// Month-end report files (owner decision): on closing, the monthly,
// shareholders' and salary reports are kept as PDF and Excel in Drive
// (Monthly reports, by year), listed on the closing, and emailed to the
// shareholders who set an address. Written in the language of whoever
// closes the month, on the letterhead.

import { xlsx } from '../../shared/lib/xlsx.js';
import { reportSheets } from '../../shared/reports/sheets.js';
import { digitsFor } from '../../shared/lib/messages.js';
import { roleById } from '../../shared/schema/permissions.js';
import { dayText, dayYearText, figureText, hoursText, monthText, moneyText, text, timeText } from '../kernel/i18n.js';
import { personalSettings } from '../kernel/settings.js';
import { folderFor, htmlToPdf, saveFile, sha256Hex } from '../platform.js';
import { queueMail } from '../kernel/mail.js';
import { shopDetails } from './meta.js';
import { monthReport, reportModel } from './reports.js';
import { closeMonth } from './month.js';
import { requisitionDoc } from './requisitions.js';
import { customerListDoc } from './customers.js';
import { eventListDoc } from './shop-events.js';
import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';

const MONTH_REPORTS = ['monthly', 'shareholders', 'salary', 'payroll'];
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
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
function textOf(lang) {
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
function pageHtml(model, lang, shop, sensitive = false) {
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

// Makes and keeps the month's files; returns their Files rows' ids and the
// files themselves (for the email).
function monthFiles(ctx, month) {
  const { db } = ctx;
  const lang = (ctx.user.settings || {}).lang || 'en';
  const shop = shopDetails(db);
  const folder = folderFor(`Monthly reports/${month.slice(0, 4)}`);
  const words = textOf(lang);
  const files = [];
  for (const report of MONTH_REPORTS) {
    const model = monthReport(db, report, month);
    const base = `${words(model.title)} ${month}`;
    const made = [
      { name: `${base}.pdf`, mime: 'application/pdf', bytes: htmlToPdf(pageHtml(model, lang, shop), base) },
      { name: `${base}.xlsx`, mime: XLSX, bytes: xlsx(reportSheets(model, words)) },
    ];
    for (const f of made) {
      const row = db.insert('Files', {
        drive_id: saveFile(folder, f.name, f.mime, f.bytes), name: f.name, mime: f.mime, size: f.bytes.length, checksum: sha256Hex(f.bytes),
        sensitive: true, uploaded_by: ctx.user.id, status: 'active', record_ids: [],
      });
      files.push({ ...f, id: row.id });
    }
  }
  return files;
}

// Keeps a model's PDF and Excel in a Drive folder; returns the files with
// their Files rows' ids. sheets: the workbook's own sheets, if not the
// report as one; sensitive: opened only as its records allow, and logged;
// excel: false for the PDF alone.
function keepFiles(ctx, model, folderPath, base, lang, recordIds, { sheets = null, sensitive = false, excel = true } = {}) {
  const { db } = ctx;
  const folder = folderFor(folderPath);
  const made = [
    { name: `${base}.pdf`, mime: 'application/pdf', bytes: htmlToPdf(pageHtml(model, lang, shopDetails(db), sensitive), base) },
    ...(excel ? [{ name: `${base}.xlsx`, mime: XLSX, bytes: xlsx(sheets || reportSheets(sensitive ? { ...model, sub: [{ t: 'rep.confidential' }, ...model.sub] } : model, textOf(lang))) }] : []),
  ];
  return made.map((f) => {
    const row = db.insert('Files', {
      drive_id: saveFile(folder, f.name, f.mime, f.bytes), name: f.name, mime: f.mime, size: f.bytes.length, checksum: sha256Hex(f.bytes),
      sensitive, uploaded_by: ctx.user.id, status: 'active', record_ids: recordIds,
    });
    return { ...f, id: row.id, drive_id: row.drive_id };
  });
}

// A sent requisition emailed to the publisher, with its PDF and Excel kept
// in Drive (Requisitions, by year).
function emailRequisition(ctx, { id }) {
  const { db } = ctx;
  const r = db.get('Requisitions', id);
  if (!r) throw new AppError('NOT_FOUND');
  if (r.status !== 'sent' && r.status !== 'part') throw new AppError('CONFLICT', { by: '' });
  const publisher = db.get('Suppliers', r.publisher_id);
  if (!publisher || !publisher.email) throw new AppError('VALIDATION', {}, { id: { code: 'val.no_publisher_email', params: {} } });
  const lang = (ctx.user.settings || {}).lang || 'en';
  const shop = shopDetails(db).name;
  const files = keepFiles(ctx, requisitionDoc(db, r), `Requisitions/${r.date.slice(0, 4)}`, `${r.number} ${publisher.name}`, lang, [r.id]);
  // With the day's email allowance spent it waits in the outbox and goes
  // within the hour it returns.
  const mail = queueMail(db, 'operational', {
    to: publisher.email, subject: text(lang, 'mail.req_subject', { shop, number: r.number }),
    body: `${text(lang, 'mail.greeting', { name: publisher.name })}\n\n${text(lang, 'mail.req_body', { number: r.number })}\n\n${text(lang, 'mail.footer', { shop })}\n`, files,
  });
  db.update('Requisitions', r, { file_ids: [...(r.file_ids || []), ...files.map((f) => f.id)], emailed_at: db.nowIso });
  return saved(r.id, { to: publisher.email, mail });
}

// Customers & cards as a letterhead PDF and Excel (a sheet for members and
// one for loyalty), kept in Drive as sensitive: opened only by those who
// see customers (rulebook 12.6).
function exportCustomers(ctx) {
  const { db } = ctx;
  const lang = (ctx.user.settings || {}).lang || 'en';
  const words = textOf(lang);
  const model = customerListDoc(db);
  const sheets = model.blocks.filter((b) => b.kind === 'table').map((b, i) => ({
    name: words(i ? { t: 'cust.tab.loyalty', p: {} } : { t: 'cust.tab.members', p: {} }),
    rows: [[{ v: words({ t: 'rep.confidential' }), bold: true }], [], b.columns.map((c) => ({ v: words(c.label), bold: true })), ...b.rows.map((r) => r.map((x) => (x && typeof x === 'object' && 'n' in x ? x.n : words(x))))],
  }));
  const row = db.insert('Customer_Exports', { date: db.nowIso.slice(0, 10), file_ids: [], by: ctx.user.id });
  const files = keepFiles(ctx, model, `Customers/${row.date.slice(0, 4)}`, `${words(model.title)} ${row.date}`, lang, [row.id], { sheets, sensitive: true });
  db.update('Customer_Exports', row, { file_ids: files.map((f) => f.id) });
  return saved(row.id, { pdf: files[0].id, xlsx: files[1].id });
}

// One event's registrations as a letterhead PDF and Excel, kept in Drive as
// sensitive (filed on the event: those who run events or see customers).
function exportEvent(ctx, { id }) {
  const { db } = ctx;
  const e = db.get('Shop_Events', id);
  if (!e) throw new AppError('NOT_FOUND');
  const lang = (ctx.user.settings || {}).lang || 'en';
  const model = eventListDoc(db, e, lang);
  const files = keepFiles(ctx, model, `Events/${e.date.slice(0, 4)}`, `${e.number} ${e.title}`, lang, [e.id], { sensitive: true });
  return saved(e.id, { pdf: files[0].id, xlsx: files[1].id });
}

// Emails the month's files to each shareholder who set an address. One
// refused email doesn't stop the others; returns how many went.
function sendMonthFiles(db, month, files) {
  let sent = 0;
  for (const user of db.all('Users')) {
    const settings = personalSettings(db, user);
    if (user.status !== 'active' || roleById(user.role_id).level < 3 || !settings['notify.email_enabled'] || !settings['notify.email']) continue;
    const { lang } = settings;
    const shop = shopDetails(db).name;
    // One that can't go now waits in the outbox; the files are in Drive
    // and on the closing page either way.
    queueMail(db, 'digest', {
      to: settings['notify.email'], subject: text(lang, 'mail.month_subject', { shop, month }),
      body: `${text(lang, 'mail.greeting', { name: user.display_name })}\n\n${text(lang, 'mail.month_body', { month })}\n\n${text(lang, 'mail.footer', { shop })}\n`, files,
    });
    sent++;
  }
  return sent;
}

// A report emailed from Reports as its PDF, and its Excel when asked, in
// the sender's language. Its files are kept in Drive (Reports, by year) on
// no record, so only the sender opens them, and an email waiting for the
// day's allowance goes within the hour it returns. Who it went to is the
// reason in the activity log.
function emailReport(ctx, input) {
  const { db } = ctx;
  const { asked, model } = reportModel(ctx, input);
  const lang = (ctx.user.settings || {}).lang || 'en';
  const words = textOf(lang);
  const shop = shopDetails(db).name;
  const title = words(model.title);
  const base = [title, asked.date, asked.month, asked.from, asked.to].filter(Boolean).join(' ');
  db.setReason(`${base} → ${input.address}`);
  const files = keepFiles(ctx, model, `Reports/${db.nowIso.slice(0, 4)}`, base, lang, [], { excel: Boolean(input.excel) });
  const mail = queueMail(db, 'operational', {
    to: input.address, subject: text(lang, 'mail.report_subject', { shop, report: title }),
    body: `${input.message ? `${input.message}\n\n` : ''}${text(lang, 'mail.report_body', { report: base })}\n\n${shop}\n`, files,
  });
  return saved(files[0].id, { mail });
}

export const REPORT_FILE_HANDLERS = {
  'reports.email': emailReport,
  'month.close': (ctx, input) => closeMonth(ctx, input, { make: monthFiles, send: sendMonthFiles }),
  'books.req.email': emailRequisition,
  'customers.export': exportCustomers,
  'shop_events.export': exportEvent,
};
