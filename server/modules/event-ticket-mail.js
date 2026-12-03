// The confirmation email of an event registration: the ticket itself, to
// show at the door (owner's request). One line, then the ticket: the
// event's picture, the event, and everything about the purchase. Built from
// tables and inline styles so mail apps show it; the pictures travel inside
// the email. In the language of the page the customer used.

import { setting } from '../kernel/settings.js';
import { dayYearText, docDateText, moneyText, text } from '../kernel/i18n.js';
import { digitsFor } from '../../shared/lib/messages.js';
import { shades } from '../../shared/lib/colour.js';
import { base64ToBytes, fileBytes } from '../platform.js';
import { eventWords, shopWords } from './event-words.js';

const METHOD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The brand's colours from the design tokens (the build puts them in).
const token = (name) => (globalThis.BIBLION_TOKENS || {})[name] || 'inherit';
const LABEL = "'Squada One','Arial Narrow',Arial,sans-serif";
const BODY = "Barlow,'Noto Sans Bengali',Arial,Helvetica,sans-serif";
// A title in Bangla letters is drawn by the phone's Bangla face: heavier, to
// read as a title, with room for the marks above and below its letters.
const BANGLA = /[\u0980-\u09ff]/;

// The event's picture and the logo, as pictures inside the email.
function pictures(db, e) {
  const images = {};
  const photo = e.photo_id ? db.get('Files', e.photo_id) : null;
  if (photo) {
    try {
      images.photo = { bytes: fileBytes(photo.drive_id), mime: photo.mime, name: 'event.jpg' };
    } catch {
      // No picture: the ticket goes without it.
    }
  }
  const logo = globalThis.BIBLION_LOGO;
  if (logo) images.logo = { bytes: base64ToBytes(logo.split(',')[1]), mime: 'image/png', name: 'biblion.png' };
  return images;
}

// The ticket's facts, in words: shared by the HTML and the plain text.
function facts(db, e, r, lang) {
  const t = (id, params) => text(lang, id, params);
  const words = eventWords(db, e, lang);
  const paid = r.status === 'free'
    ? [t('tkt.free_entry')]
    : [t('tkt.paid_on', { method: t(METHOD[r.method]), date: docDateText(lang, r.verified_at || db.nowIso) }), r.txn_id ? t('tkt.trx', { id: r.txn_id }) : ''].filter(Boolean);
  return {
    type: words.type,
    title: words.title,
    day: dayYearText(lang, e.date),
    when: [`${digitsFor(lang, e.start)}–${digitsFor(lang, e.end)}`, words.venue].filter(Boolean).join(' · '),
    rows: [
      [t('tkt.name'), [r.name]],
      [t('tkt.mobile'), [r.phone]],
      [t('tkt.places'), [r.amount ? t('tkt.places_line', { seats: r.seats, price: moneyText(lang, r.amount / r.seats), total: moneyText(lang, r.amount) }) : digitsFor(lang, String(r.seats))]],
      [t('tkt.payment'), paid],
    ],
    reference: t('tkt.reference'),
    code: r.code,
    state: t(r.status === 'free' ? 'tkt.free' : 'tkt.confirmed'),
    noRefund: r.amount ? t('tkt.no_refund') : '',
  };
}

function html(f, shop, images, lang, colour) {
  const ink = token('--brand-ink');
  const sage = shades(colour).onLight;
  const muted = token('--brand-muted');
  const paper = token('--brand-paper');
  const tint = token('--brand-tint');
  const dots = token('--brand-dots');
  const label = (s, size = 12, colour = muted) => `<span style="font-family:${LABEL};font-size:${size}px;letter-spacing:1px;text-transform:uppercase;color:${colour}">${esc(s)}</span>`;
  const rows = f.rows.map(([name, lines]) => `<tr><td valign="baseline" style="padding:4px 0;width:84px;vertical-align:baseline">${label(name)}</td>
    <td valign="baseline" style="padding:4px 0;vertical-align:baseline;font-family:${BODY};font-size:14px;color:${ink}">${lines.map((l, i) => (i ? `<br><span style="color:${muted};font-size:13px">${esc(l)}</span>` : `<b style="font-weight:600">${esc(l)}</b>`)).join('')}</td></tr>`).join('');
  return `<div style="background:${token('--brand-ground')};padding:20px 8px;font-family:${BODY};color:${ink}" lang="${lang}">
<p style="margin:0 0 14px;text-align:center;font-size:14px">${esc(f.intro)}</p>
<table role="presentation" width="320" align="center" cellpadding="0" cellspacing="0" style="width:320px;max-width:100%;background:${paper};border-radius:18px;border-collapse:separate;overflow:hidden">
${images.photo ? `<tr><td><img src="cid:photo" width="320" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>` : ''}
<tr><td style="padding:18px 20px 14px">${label(f.type, 13, sage)}
  <div style="font-family:${LABEL};font-size:30px;${BANGLA.test(f.title) ? 'line-height:1.3;font-weight:600' : 'line-height:1.05'};text-transform:uppercase;margin:6px 0 10px;color:${ink}">${esc(f.title)}</div>
  <div style="font-size:14px;font-weight:600">${esc(f.day)}</div><div style="font-size:14px">${esc(f.when)}</div></td></tr>
<tr><td style="padding:0 20px"><div style="border-top:2px dotted ${dots};height:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:12px 20px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
<tr><td style="padding:8px 20px 16px"><div style="background:${tint};border-radius:12px;padding:12px;text-align:center">${label(f.reference, 12, sage)}
  <div style="font-family:${BODY};font-size:26px;font-weight:600;letter-spacing:5px;margin:4px 0 8px">${esc(f.code)}</div>
  <span style="display:inline-block;background:${sage};color:${paper};border-radius:999px;padding:3px 14px;font-family:${LABEL};font-size:12px;letter-spacing:1px;text-transform:uppercase">${esc(f.state)}</span></div></td></tr>
${f.noRefund ? `<tr><td style="padding:0 20px 8px;text-align:center;font-size:12px;color:${muted}">${esc(f.noRefund)}</td></tr>` : ''}
<tr><td style="padding:4px 20px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
  ${images.logo ? `<td valign="middle" style="padding-right:10px"><img src="cid:logo" width="30" alt="Biblion" style="display:block;border:0"></td>` : ''}
  <td style="font-size:11px;line-height:1.4;color:${muted}">${esc([shop.name, shop.address, shop.phone].filter(Boolean).join(' · '))}</td></tr></table></td></tr>
</table></div>`;
}

// The email, ready to send: subject, plain text, HTML and its pictures.
export function ticketMail(db, r) {
  const e = db.get('Shop_Events', r.event_id);
  const lang = r.lang || 'en';
  const shop = { ...shopWords(db, lang), phone: setting(db, 'shop.phone') };
  const f = { ...facts(db, e, r, lang), intro: text(lang, 'mail.show_ticket') };
  const images = pictures(db, e);
  const plain = [f.intro, '', `${f.title} · ${f.day} · ${f.when}`, ...f.rows.map(([name, lines]) => `${name}: ${lines.join(', ')}`), `${f.reference}: ${f.code} · ${f.state}`, f.noRefund].filter(Boolean).join('\n');
  return {
    subject: text(lang, 'mail.ticket_subject', { title: f.title, date: f.day }),
    body: `${plain}\n`,
    html: html(f, shop, images, lang, e.colour || setting(db, 'shop.colour')),
    images,
  };
}

// Sent at once for a bKash or bank registration: its details have arrived
// and the ticket follows once the payment is checked. Plain words, not the
// ticket, and nothing that says confirmed.
export function receivedMail(db, r) {
  const e = db.get('Shop_Events', r.event_id);
  const lang = r.lang || 'en';
  const t = (id, params) => text(lang, id, params);
  const words = eventWords(db, e, lang);
  const shop = shopWords(db, lang);
  const date = dayYearText(lang, e.date);
  const lines = [
    t('mail.received', { hours: setting(db, 'events.hold_hours') }),
    t('mail.received_not_ticket'),
    '',
    t('mail.received_ref', { code: r.code }),
    t('mail.received_event', { title: words.title, date, when: `${digitsFor(lang, e.start)}–${digitsFor(lang, e.end)}` }),
    t('mail.received_places', { seats: r.seats }),
    t('mail.received_amount', { amount: moneyText(lang, r.amount), method: t(METHOD[r.method]), txn: r.txn_id }),
    '',
    [shop.name, shop.address, setting(db, 'shop.phone')].filter(Boolean).join(' · '),
  ];
  return { subject: t('mail.received_subject', { title: words.title, date }), body: `${lines.join('\n')}\n` };
}
