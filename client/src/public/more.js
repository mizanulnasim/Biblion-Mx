// What the customers' pages fetch only when it is asked for: a customer's
// own ticket (on the screen, and as a picture to download), an event in
// the phone's calendar, sharing an event (with its picture, drawn here),
// and the unsubscribe page of a promotional email.

import { S, accent, call, dateParts, dayLong, esc, frame, hostRow, icon, own, photos, picture, root, t, withLine } from './base.js';
import { brandReady } from '../ui/brand-print.js';
import { phoneTicket, sharePicture } from '../ui/event-art.js';
import { qrMatrix } from '../../../shared/lib/qr.js';

const DHAKA_MS = 6 * 3600000;

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
const pngOf = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
// The photo already on the page, for drawing (none: the designed cover is drawn).
const shownPhoto = (within) => {
  const img = root.querySelector(`${within} img[src]`);
  return img ? createImageBitmap(img).catch(() => null) : null;
};
// The co-hosts' logos already on the page, for drawing.
const shownLogos = () => Promise.all([...root.querySelectorAll('[data-logo][src]')].map((img) => createImageBitmap(img).catch(() => null)));
const eventLink = (id) => `${location.href.replace(/#.*$/, '')}#/e/${id}`;

// The event as a calendar file the phone's own calendar opens.
export function calendar(e) {
  const stamp = (time) => new Date(Date.parse(`${e.date}T${time}:00Z`) - DHAKA_MS).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const line = (text) => String(text).replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Biblion//Events//EN', 'BEGIN:VEVENT', `UID:${e.id}@biblion`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`, `SUMMARY:${line(own(e, 'title'))}`, `LOCATION:${line([own(e, 'venue'), own(S.shop, 'name'), own(S.shop, 'address')].filter(Boolean).join(', '))}`, `URL:${eventLink(e.id)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  download(new Blob([ics], { type: 'text/calendar' }), 'biblion-event.ics');
}

// The picture of an event for sharing: square, or tall.
async function eventPicture(e, tall) {
  const p = dateParts(e.date);
  const w = {
    colour: e.colour || S.shop.colour, type: own(e, 'type'), title: own(e, 'title'), mon: p.mon, date: p.day, wd: p.weekday, hours: e.hours[S.lang], place: own(e, 'venue') || own(S.shop, 'name'),
    price: e.price ? t('pub.per_seat', { amount: e.price }) : t('pub.free'), free: !e.price, hold: t('pub.share.hold'), register: t('pub.share.register'), with_short: e.with[S.lang],
  };
  const [{ logo }, photo, logos] = await Promise.all([brandReady(JSON.stringify(w)), shownPhoto('.pub-hero'), shownLogos()]);
  return new File([await pngOf(sharePicture(w, eventLink(e.id), tall, photo, logo, logos))], `biblion-${e.id}.png`, { type: 'image/png' });
}

// Sharing an event: the phone's own share sheet with the link, a line
// saying what and when, and the event's picture, where the phone can share
// a picture; anywhere else a small menu: Facebook, WhatsApp, copy the
// link, download the picture.
export async function share(e, button) {
  const url = eventLink(e.id);
  const text = `${own(e, 'title')}, ${dayLong(e.date)}, ${e.hours[S.lang]}`;
  const open = root.querySelector('.pub-menu');
  if (open) return open.remove();
  const file = await eventPicture(e, false).catch(() => null);
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    const shared = await navigator.share({ title: own(e, 'title'), text, url, files: [file] }).then(() => true, (err) => err.name === 'AbortError');
    if (shared) return null;
  }
  const item = (href, label) => `<a class="pub-chip" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  button.closest('.pub-acts').insertAdjacentHTML('afterend', `<div class="pub-menu">${item(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, t('pub.share.facebook'))}${item(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, t('pub.share.whatsapp'))}
    <button type="button" class="pub-chip" data-do="copy">${icon('copy')}${t('pub.share.copy')}</button><button type="button" class="pub-chip" data-do="square">${icon('down')}${t('pub.share.picture')}</button>
    <button type="button" class="pub-chip" data-do="tall">${icon('down')}${t('pub.share.tall')}</button></div>`);
  root.querySelector('.pub-menu').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-do]');
    if (!b) return;
    if (b.dataset.do === 'copy') {
      await navigator.clipboard.writeText(url);
      b.lastChild.textContent = t('pub.copied');
    } else download(b.dataset.do === 'tall' ? await eventPicture(e, true) : file || await eventPicture(e, false), `biblion-${e.id}-${b.dataset.do}.png`);
  });
  return null;
}

// A ticket's QR code as a drawing, named by what to do with it: dark on white in either theme.
function qrSvg(link, label) {
  const m = qrMatrix(link);
  const size = m.length + 4;
  let d = '';
  m.forEach((row, r) => row.forEach((dark, c) => {
    if (dark) d += `M${c + 2} ${r + 2}h1v1h-1z`;
  }));
  return `<svg class="tk-qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><rect width="${size}" height="${size}"/><path d="${d}"/></svg>`;
}

// A customer's ticket on the screen (view: the server's ticket facts, what
// the page needs of its event, and the shop): the same ticket as in the
// email, the downloaded picture and on paper, each fact once, with one
// status line. While it lets someone in it has its QR code and can be
// downloaded as a picture; cancelled, or not yet a ticket, it has neither
// and says so. fresh: just registered for a free event.
export function ticketScreen(view, fresh = false) {
  S.shop = view.shop;
  const f = view.ticket;
  const live = Boolean(f.link);
  const checking = f.state === 'checking';
  const e = { ...view.event, title: f.title, venue: f.place, colour: f.colour };
  const fact = (label, value, more = '') => `<div class="tk-f${more}"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  frame(`<main class="pub-wrap pub-after pub-tk-page"><div class="pub-tk-grid"><div class="pub-tk-head"><h1 class="pub-d">${live ? t('pub.ticket.title') : checking ? t('pub.received') : esc(f.status)}</h1>
      <p class="pub-lead">${t(fresh ? 'pub.ticket.fresh' : live ? 'pub.ticket.show' : checking ? 'pub.ticket.checking' : 'pub.ticket.over')}</p></div>
    <article class="tk${live ? '' : ' is-off'}" ${accent(e)}><div class="tk-pic">${picture(e, f.type, f.title, f.with)}</div>
      ${checking ? `<div class="pub-band">${icon('clock')}${t('pub.not_ticket')}</div>` : ''}
      <div class="tk-body"><div class="tk-hrow"><div>${e.photo ? `<span class="pub-type">${esc(f.type)}</span><h2 class="pub-d">${esc(f.title)}</h2>${withLine(f.with)}` : ''}</div><img class="tk-logo" src="assets/biblion-logo.png" alt="" width="120" height="144"></div>
        <dl class="tk-facts tk-stack">${fact(f.labels.date, esc(f.day))}${fact(f.labels.time, esc(f.hours))}${fact(f.labels.place, `${esc(f.place || f.address)}${f.place ? `<small>${esc(f.address)}</small>` : ''}`, ' tk-wide')}</dl>${hostRow(e.id, f.cohosts)}
        <i class="tk-rule"></i>
        <dl class="tk-facts tk-who">${fact(f.labels.name, esc(f.name), ' tk-name')}${fact(f.labels.seats, esc(f.seats))}${fact(f.labels.entry, esc(f.status), ' tk-wide tk-status')}</dl></div>
      ${f.scan ? `<i class="tk-perf"></i><div class="tk-stub">${qrSvg(f.scan, f.labels.show)}<div class="tk-code"><span>${esc(f.labels.show)}</span><b>${esc(f.code)}</b></div></div>` : ''}
      ${f.foot ? `<p class="tk-foot">${esc(f.foot)}</p>` : ''}</article>
    <div class="pub-tk-acts">${live ? `<button type="button" class="pub-btn" data-do="png">${icon('down')}${t('pub.ticket.download')}</button>` : ''}
      ${f.state === 'cancelled' || f.state === 'ended' ? '' : `<button type="button" class="pub-btn is-quiet" data-do="calendar">${icon('calendar')}${t('pub.calendar')}</button>`}</div></div></main>`, { title: f.title, back: true });
  scrollTo(0, 0);
  root.querySelector('.pub-tk-acts').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-do]');
    if (!b) return;
    if (b.dataset.do === 'calendar') return calendar(e);
    const [{ logo }, photo, logos] = await Promise.all([brandReady(JSON.stringify(f)), shownPhoto('.tk-pic'), shownLogos()]);
    return download(await pngOf(phoneTicket(f, photo, logo, logos)), `biblion-ticket-${f.code.replace(' ', '')}.png`);
  });
  return photos(f.page.split('#/t/')[1]);
}

// A customer's own ticket, opened by the link in their email (its code and
// check): only that ticket is fetched. A wrong link says so, and nothing more.
export async function ticketPage(token) {
  frame('<main class="pub-wrap"><div class="pub-wait"></div></main>', { back: true });
  let view;
  try {
    view = await call('public.ticket', { t: token, lang: S.lang });
  } catch (err) {
    return frame(`<main class="pub-wrap"><p class="pub-lead">${t('pub.ticket.bad_link')}</p></main>`, { back: true });
  }
  return ticketScreen(view);
}

// A promotional email's unsubscribe link: asks first, so a link opened by
// a mail scanner doesn't unsubscribe anyone.
export async function unsubscribePage(token) {
  frame(`<main class="pub-wrap pub-after"><h1 class="pub-d">${t('pub.unsub.title')}</h1><p class="pub-lead">${t('pub.unsub.ask')}</p>
    <p class="pub-error" role="alert"></p><button type="button" class="pub-btn" data-unsub>${t('pub.unsub.confirm')}</button></main>`, { back: true });
  root.querySelector('[data-unsub]').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try {
      const r = await call('public.unsubscribe', { token }, true);
      if (r.status !== 'saved') throw r.error;
      root.querySelector('.pub-after').innerHTML = `<h1 class="pub-d">${t('pub.unsub.done_title')}</h1><p class="pub-lead">${t('pub.unsub.done', { shop: esc(own(r.data, 'shop')) })}</p><p><a href="#/">${t('pub.unsub.see_events')}</a></p>`;
    } catch (err) {
      root.querySelector('.pub-error').textContent = t(err && err.code === 'NOT_FOUND' ? 'pub.unsub.bad_link' : 'pub.err.general');
      ev.target.disabled = false;
    }
  });
}
