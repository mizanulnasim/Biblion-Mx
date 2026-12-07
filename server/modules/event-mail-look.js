// The look of every email a customer gets about an event (owner's choice,
// 4 Dec 2026): one opening sentence, one card, one foot. The card: the
// event's photo (or its designed cover: a block of the event's colour with
// its type and title), the event, the facts in rows, a QR code where it is
// a ticket, one closing line. The reader's own fonts; tables and inline
// styles only, so mail apps show it; never wider than 600. The pictures
// travel inside the email. Each email is written once, as parts; the HTML
// and the plain-text alternative both come from those parts.

import { setting } from '../kernel/settings.js';
import { shades } from '../../shared/lib/colour.js';
import { digitsFor } from '../../shared/lib/messages.js';
import { base64ToBytes, fileBytes } from '../platform.js';
import { shopBangla, shopWords } from './event-words.js';
import { bandFile, cohostLogos } from './event-cohosts.js';
import { smallPicture } from './files.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The brand's colours from the design tokens (the build puts them in).
const token = (name) => (globalThis.BIBLION_TOKENS || {})[name] || 'inherit';
const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
// One square of a QR code, in pixels: large enough to scan from a phone's screen.
const QR_CELL = 4;
// The white margin around the code, in squares.
const QR_MARGIN = 2;

// A small stored picture ({mime, data}) as one inside the email.
const inline = (p, name) => ({ bytes: base64ToBytes(p.data), mime: p.mime, name: `${name}.${p.mime.slice(6)}` });

// The pictures inside the email, each once: the event's photo, its title
// band in the reader's language where one is drawn (owner's choice, 7 Dec
// 2026), the logo, and its co-hosts' logos (cohost0, cohost1 …).
export function pictures(db, e, lang) {
  const images = {};
  const band = e ? smallPicture(db, bandFile(db, e, lang)) : null;
  if (band) images.band = inline(band, 'title');
  if (e) cohostLogos(db, e).forEach((logo, i) => { if (logo) images[`cohost${i}`] = inline(logo, `cohost${i}`); });
  const photo = e && e.photo_id ? db.get('Files', e.photo_id) : null;
  if (photo) {
    try {
      images.photo = { bytes: fileBytes(photo.drive_id), mime: photo.mime, name: 'event.jpg' };
    } catch {
      // No photo: the designed cover takes its place.
    }
  }
  const logo = globalThis.BIBLION_LOGO;
  if (logo) images.logo = { bytes: base64ToBytes(logo.split(',')[1]), mime: 'image/png', name: 'biblion.png' };
  return images;
}

// The QR code as a table (mail apps show no drawings): a first row gives
// every column its width; then each row of the code, its dark and light
// runs as one cell each, so the whole email stays small enough for Gmail
// to show in full.
function qrTable(matrix) {
  const ink = token('--brand-ink');
  const size = matrix.length + 2 * QR_MARGIN;
  const blank = Array(size).fill(false);
  const pad = Array(QR_MARGIN).fill(false);
  const rows = [...Array(QR_MARGIN).fill(blank), ...matrix.map((row) => [...pad, ...row, ...pad]), ...Array(QR_MARGIN).fill(blank)];
  const line = (row) => {
    let out = '';
    for (let i = 0; i < size;) {
      let j = i;
      while (j < size && row[j] === row[i]) j++;
      out += `<td colspan="${j - i}"${row[i] ? ` bgcolor="${ink}"` : ''}></td>`;
      i = j;
    }
    return `<tr height="${QR_CELL}">${out}</tr>`;
  };
  const side = size * QR_CELL;
  return `<table role="img" aria-label="QR" width="${side}" cellpadding="0" cellspacing="0" border="0" bgcolor="${token('--brand-paper')}" style="width:${side}px;table-layout:fixed;border-collapse:collapse;font-size:0;line-height:0"><tr height="0">${`<td width="${QR_CELL}"></td>`.repeat(size)}</tr>${rows.map(line).join('')}</table>`;
}

// An email from its parts:
//   opening   the one sentence (or the sender's own words, lines apart)
//   event     its facts (event-facts.js) for the card's picture and head
//   images    {photo, band, logo, cohost0 …} (pictures()); faded: a cancelled registration's
//   band      a warning across the card ("This is not a ticket")
//   text      a paragraph in the card, before the rows
//   rows, who [label, value, {small, strong, tone: 'ok' | 'warn'}] each
//   qr        {matrix, show, code}
//   note      the card's closing line
//   buttons   [{label, href, quiet}], under the card (`inside`: in it)
//   last      {text, label, href} the foot's last line (why they get it, unsubscribe)
// Returns {html, body}: the same email as HTML and as plain text.
export function eventMailLook(db, lang, m) {
  const bn = lang === 'bn';
  const ink = token('--brand-ink');
  const muted = token('--brand-muted');
  const paper = token('--brand-paper');
  const dots = token('--brand-dots');
  const line = token('--brand-line');
  const lead = bn ? 1.7 : 1.5;
  const font = (size, weight = 400, height = lead) => `font:${weight} ${size}px/${height} ${FONT}`;
  const tones = { ok: token('--brand-sage-deep'), warn: token('--brand-warn') };
  const e = m.event;
  const accent = e ? shades(e.colour).onLight : ink;
  const images = m.images || {};
  const rule = `<tr><td style="padding:0 22px"><div style="border-top:2px dotted ${dots};font-size:0;line-height:0">&nbsp;</div></td></tr>`;
  const rowsOf = (rows) => `<table ${TABLE}>${rows.map(([label, value, o = {}]) => `<tr><td width="112" valign="top" style="${font(13)};color:${muted};padding:5px 8px 5px 0">${esc(label)}</td>`
    + `<td valign="top" style="${font(15, o.strong || o.tone ? 700 : 400)};color:${tones[o.tone] || ink};padding:4px 0">${esc(value)}${o.small ? `<br><span style="font-size:13px;font-weight:400;color:${muted}">${esc(o.small)}</span>` : ''}</td></tr>`).join('')}</table>`;
  const button = (b) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td align="center" bgcolor="${b.quiet ? paper : token('--brand-sage')}" style="border-radius:6px;${b.quiet ? `border:1.5px solid ${line};` : ''}">`
    + `<a href="${esc(b.href)}" style="display:block;padding:14px 18px;${font(16, 700, 1.3)};color:${b.quiet ? ink : paper};text-decoration:none">${esc(b.label)}</a></td></tr></table>`;
  const buttons = (m.buttons || []).map(button).join('<div style="height:10px;line-height:10px;font-size:0">&nbsp;</div>');
  const top = 'border-radius:6px 6px 0 0';
  // The photo, then the title band as a picture (its title is its alt
  // text); with neither, the designed cover in the reader's own font.
  const whole = (name, alt, first) => `<tr><td><img src="cid:${name}" width="560" alt="${esc(alt)}" style="display:block;width:100%;height:auto;border:0;${first ? `${top};` : ''}${m.faded ? 'opacity:.55' : ''}"></td></tr>`;
  const said = e && e.with ? esc(e.with) : '';
  const picture = !e ? '' : images.photo || images.band
    ? `${images.photo ? whole('photo', '', true) : ''}${images.band ? whole('band', e.title, !images.photo) : ''}`
    : `<tr><td bgcolor="${accent}" height="200" valign="bottom" style="background-color:${accent};${top};padding:26px 28px"><div style="${font(13, 700, 1.4)};color:${token('--cover-ink')};padding-bottom:54px">${esc(e.type)}</div>`
      + `<div style="${font(bn ? 30 : 34, 800, bn ? 1.35 : 1.08)};color:${token('--cover-ink')}">${esc(e.title)}</div>${said ? `<div style="${font(13, 700)};color:${token('--cover-ink')};padding-top:10px">${said}</div>` : ''}</td></tr>`;
  const logo = images.logo ? `<td width="60" align="right" valign="top"><img src="cid:logo" width="50" alt="Biblion" style="display:block;width:50px;height:auto;border:0"></td>` : '';
  // A cover or a band already says the type and title: the head keeps the logo only.
  const titled = e && images.photo && !images.band
    ? `<div style="${font(12, 700, 1.4)};color:${accent}">${esc(e.type)}</div><div style="${font(26, 800, bn ? 1.4 : 1.15)};color:${ink};padding-top:2px">${esc(e.title)}</div>${said ? `<div style="${font(13)};color:${muted};padding-top:4px">${said}</div>` : ''}` : '';
  // Co-hosts: their logos in a row with the shop's (a name where one has no logo), on more rows as they need.
  const tile = `display:inline-block;vertical-align:middle;margin:0 0 8px 8px;border:1px solid ${line};border-radius:6px;background:${paper}`;
  const hosts = !e ? [] : e.cohosts.map((p, i) => (images[`cohost${i}`]
    ? `<img src="cid:cohost${i}" height="36" alt="${esc(p.name)}" style="display:inline-block;vertical-align:middle;margin:0 0 8px 12px;border:0;height:44px;width:auto;max-width:150px">`
    : `<span style="${tile};padding:9px 8px;${font(13, 700, 1.4)};color:${ink}">${esc(p.name)}</span>`));
  const head = !e ? '' : !hosts.length ? `<tr><td style="padding:18px 22px 4px"><table ${TABLE}><tr><td valign="top">${titled || '&nbsp;'}</td>${logo}</tr></table></td></tr>`
    : `<tr><td style="padding:18px 22px 4px">${titled ? `<div style="padding-bottom:12px">${titled}</div>` : ''}<div style="text-align:right">${
      images.logo ? `<img src="cid:logo" height="48" alt="Biblion" style="display:inline-block;vertical-align:middle;height:48px;width:auto;border:0;margin-bottom:8px">` : ''}${hosts.join('')}</div></td></tr>`;
  const card = [
    picture,
    m.band ? `<tr><td bgcolor="${token('--brand-band')}" style="${font(14, 700)};color:${token('--brand-band-ink')};padding:9px 22px">${esc(m.band)}</td></tr>` : '',
    head,
    m.text ? `<tr><td style="padding:2px 22px 10px;${font(16, 400, bn ? 1.75 : 1.55)};color:${ink}">${esc(m.text)}</td></tr>` : '',
    m.rows ? `<tr><td style="padding:4px 22px 12px">${rowsOf(m.rows)}</td></tr>` : '',
    m.who ? `${rule}<tr><td style="padding:10px 22px 12px">${rowsOf(m.who)}</td></tr>` : '',
    m.qr ? `${rule}<tr><td style="padding:16px 22px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle">${qrTable(m.qr.matrix)}</td>`
      + `<td valign="middle" style="padding-left:16px;${font(13)};color:${muted}">${esc(m.qr.show)}<div style="${font(20, 700, 1.4)};letter-spacing:2px;color:${ink}">${esc(m.qr.code)}</div></td></tr></table></td></tr>` : '',
    m.note ? `${m.rows && !m.qr ? rule : ''}<tr><td style="padding:${m.qr ? '0 22px 18px' : '14px 22px 20px'};${m.qr ? `${font(12.5)};color:${muted}` : `${font(15, 400, bn ? 1.75 : 1.55)};color:${ink}`}">${esc(m.note)}</td></tr>` : '',
    m.inside && buttons ? `<tr><td style="padding:2px 22px 22px">${buttons}</td></tr>` : '',
  ].join('');
  const shop = shopWords(db, lang);
  const reach = [digitsFor(lang, setting(db, 'shop.phone')), setting(db, 'shop.email')].filter(Boolean);
  const foot = [(bn && shopBangla(db).tagline_bn) || setting(db, 'shop.tagline'), shop.address].filter(Boolean);
  const opening = String(m.opening).split('\n');
  const html = `<table ${TABLE} bgcolor="${token('--brand-ground')}" lang="${lang}"><tr><td align="center" style="padding:20px 12px 28px"><table ${TABLE} style="max-width:560px">
<tr><td style="${font(17)};color:${ink};padding:4px 4px 16px">${opening.map(esc).join('<br>')}</td></tr>
${card ? `<tr><td><table ${TABLE} bgcolor="${paper}" style="background:${paper};border-radius:8px;border:1px solid ${line}">${card}</table></td></tr>` : ''}
${!m.inside && buttons ? `<tr><td style="padding:18px 0 0">${buttons}</td></tr>` : ''}
<tr><td style="padding:22px 4px 0"><table ${TABLE}><tr><td style="border-top:2px dotted ${dots};padding-top:14px;${font(13, 400, bn ? 1.7 : 1.55)};color:${muted}">${[...foot, reach.join(' &nbsp; ')].map((l, i) => (i < foot.length ? esc(l) : l)).join('<br>')}${
  m.last ? `<br><br>${esc(m.last.text)} <a href="${esc(m.last.href)}" style="color:${muted}">${esc(m.last.label)}</a>` : ''}</td></tr></table></td></tr>
</table></td></tr></table>`;
  const facts = [...(m.rows || []), ...(m.who || [])].map(([label, value, o = {}]) => `${label}: ${[value, o.small].filter(Boolean).join(', ')}`);
  const body = [
    ...opening, '',
    ...(e ? [[e.type, e.title].filter(Boolean).join(': '), ...(e.with ? [e.with] : [])] : []), ...(m.band ? [m.band] : []), ...(m.text ? [m.text] : []), ...facts,
    ...(m.qr ? [`${m.qr.show}: ${m.qr.code}`] : []), ...(m.note ? ['', m.note] : []),
    ...(m.buttons && m.buttons.length ? ['', ...m.buttons.map((b) => `${b.label}: ${b.href}`)] : []),
    '', [shop.name, ...foot, ...reach].join(' · '), ...(m.last ? ['', `${m.last.text} ${m.last.label}: ${m.last.href}`] : []),
  ].join('\n');
  return { html, body: `${body}\n`, images };
}
