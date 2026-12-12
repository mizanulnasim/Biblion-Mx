// What every customer page shares: the language and its words, the shop,
// the call to the server, the page's frame (Biblion's logo and the
// language switch on top, the shop at the foot) and an event's picture:
// its photo, always 3 wide by 2 high, or the designed cover that stands in
// for one (a block of the event's colour with its type and title, and the
// line that introduces its co-hosts), and the co-hosts' logos in a row.
// The page is Biblion's own: its ground, ink and green never change with an
// event; an event's colour shows only on its type and the top of its date.

import { digitsFor, formatMessage } from '../../../shared/lib/messages.js';
import { shades } from '../../../shared/lib/colour.js';

const STRINGS = window.BIBLION_PUBLIC;
// The language chosen (kept on this phone), and the shop once it is known.
export const S = { lang: localStorage.getItem('biblion.public.lang') || (navigator.language.startsWith('bn') ? 'bn' : 'en'), shop: null };
// A Bangla name takes its ending as Bangla is written (বিবলিওন-এর: বিবলিওনের).
export const t = (id, params = {}) => formatMessage(S.lang, STRINGS[S.lang][id] || id, params).replace(/([ক-হ়ড়-য়])-এর/g, '$1ের');
// What the shop typed, in Bangla on the Bangla page where it is written.
export const own = (o, key) => (S.lang === 'bn' && o[`${key}_bn`]) || o[key];
export const digits = (text) => digitsFor(S.lang, text);
export const root = document.getElementById('app');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const lines = (text) => esc(text).replace(/\n/g, '<br>');

const MONTHS = ['pub.mon.jan', 'pub.mon.feb', 'pub.mon.mar', 'pub.mon.apr', 'pub.mon.may', 'pub.mon.jun', 'pub.mon.jul', 'pub.mon.aug', 'pub.mon.sep', 'pub.mon.oct', 'pub.mon.nov', 'pub.mon.dec'];
const MONTHS_LONG = ['pub.month.jan', 'pub.month.feb', 'pub.month.mar', 'pub.month.apr', 'pub.month.may', 'pub.month.jun', 'pub.month.jul', 'pub.month.aug', 'pub.month.sep', 'pub.month.oct', 'pub.month.nov', 'pub.month.dec'];
const WEEKDAYS = ['pub.wd.sun', 'pub.wd.mon', 'pub.wd.tue', 'pub.wd.wed', 'pub.wd.thu', 'pub.wd.fri', 'pub.wd.sat'];
const WEEKDAYS_LONG = ['pub.day.sun', 'pub.day.mon', 'pub.day.tue', 'pub.day.wed', 'pub.day.thu', 'pub.day.fri', 'pub.day.sat'];
// A date's parts in words: the month and weekday short and in full.
export function dateParts(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return { wd: t(WEEKDAYS[d.getUTCDay()]), weekday: t(WEEKDAYS_LONG[d.getUTCDay()]), day: digits(d.getUTCDate()), mon: t(MONTHS[d.getUTCMonth()]), month: t(MONTHS_LONG[d.getUTCMonth()]), year: digits(d.getUTCFullYear()) };
}
// "Saturday, 12 December 2026".
export const dayLong = (date) => t('pub.date', dateParts(date));

// Small line drawings for buttons.
const ICONS = {
  share: 'M10 13V3m0 0L6.5 6.5M10 3l3.5 3.5M4 11v5h12v-5',
  calendar: 'M3 8.5h14M7 2.5v4M13 2.5v4M3 4.5h14v12H3z',
  pin: 'M10 18s6-5.2 6-10a6 6 0 10-12 0c0 4.8 6 10 6 10zM8 8a2 2 0 104 0 2 2 0 10-4 0',
  down: 'M10 3v10m0 0l-3.5-3.5M10 13l3.5-3.5M4 16.5h12',
  copy: 'M13 7V4.5A1.5 1.5 0 0011.5 3h-7A1.5 1.5 0 003 4.500v7A1.5 1.5 0 004.5 13H7M8.500 7h7a1.5 1.5 0 011.5 1.5v7a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 017 15.5v-7A1.5 1.5 0 018.5 7z',
  mail: 'M3 5h14v10H3zM3 6l7 5 7-5',
  clock: 'M10 3a7 7 0 100 14 7 7 0 000-14zM10 6v4.3l2.8 1.7',
};
export const icon = (name) => `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

export async function call(action, payload = {}, write = false) {
  const body = { action, payload, contract: 1, client_now: new Date().toISOString(), ...(write ? { op_id: crypto.randomUUID() } : {}) };
  const res = await fetch(window.BIBLION_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const reply = await res.json();
  if (!reply.ok) throw reply.error;
  return reply.data;
}

export const mapLink = () => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${S.shop.name} ${S.shop.address}`)}`;

// The event's colour for this page: as writing in the shade that reads on
// the visitor's theme (--ac), and as the cover's block (--acb).
const dark = matchMedia('(prefers-color-scheme: dark)');
export function accent(e) {
  const s = shades(e.colour || S.shop.colour);
  return `style="--ac:${esc(dark.matches ? s.onDark : s.onLight)};--acb:${esc(s.onLight)}"`;
}

// The designed cover: the longer the title, the smaller its letters. said:
// the line that introduces the co-hosts, under the title.
function cover(type, title, said) {
  const n = title.length;
  return `<div class="pub-cover"><div class="pub-cover-in"><span class="pub-cover-type">${esc(type)}</span><span class="pub-cover-title s${n <= 12 ? 1 : n <= 22 ? 2 : n <= 34 ? 3 : n <= 48 ? 4 : 5}">${esc(title)}${said ? `<small>${esc(said)}</small>` : ''}</span></div></div>`;
}
// An event's picture: the photo's place (it loads after the page shows),
// or the cover. A photo that can't be fetched gives way to the cover.
export const picture = (e, type, title, said = '') => (e.photo ? `<img class="pub-photo" data-photo="${esc(e.id)}" data-type="${esc(type)}" data-title="${esc(title)}" data-with="${esc(said)}" alt="" width="1500" height="1000">` : cover(type, title, said));
// The line that introduces the co-hosts, under a title in writing.
export const withLine = (said) => (said ? `<span class="pub-with">${esc(said)}</span>` : '');
// An event's co-hosts in a row: each one's logo (shown once fetched, by
// photos()) over its name; before them (`first`) the shop's own logo.
export const hostRow = (id, list, first = '') => (list.length ? `<div class="pub-hosts" data-logos="${esc(id)}">${first}${list.map((c, i) => `<span${c.logo ? ` data-host="${i}"` : ''}>${esc(own(c, 'name'))}</span>`).join('')}</div>` : '');

// Each photo on the page, fetched and shown (ticket: the ticket whose event
// it is, where the page is a ticket's); then the co-hosts' logos of the
// event on it, all in one call.
export async function photos(ticket) {
  const of = ticket ? { t: ticket } : {};
  for (const img of root.querySelectorAll('img[data-photo]')) {
    try {
      const p = await call('public.photo', { id: img.dataset.photo, ...of });
      img.src = `data:${p.mime};base64,${p.data}`;
    } catch (err) {
      img.outerHTML = cover(img.dataset.type, img.dataset.title, img.dataset.with);
    }
  }
  const row = root.querySelector('[data-logos]');
  const d = row && row.querySelector('[data-host]') ? await call('public.logos', { id: row.dataset.logos, ...of }).catch(() => null) : null;
  // A logo stands in place of its name. On a dark page: its dark logo, or turned white, or on a light plate.
  for (const host of d ? row.querySelectorAll('[data-host]') : []) {
    const p = d.logos[host.dataset.host];
    const src = (x) => `data:${x.mime};base64,${x.data}`;
    if (p) host.innerHTML = `<picture>${p.dark ? `<source media="(prefers-color-scheme: dark)" srcset="${src(p.dark)}">` : ''}<img data-logo class="${p.dark ? '' : p.white ? 'is-white' : 'is-plate'}" src="${src(p)}" alt="${esc(host.textContent)}"></picture>`;
  }
}

// The page: the logo and the language switch (and the way back to all
// events) on top; at the foot, once the shop is known, what it is, when it
// is open and where to find it. The tab is named after what the page shows.
export function frame(inner, { title = '', back = false } = {}) {
  const shop = S.shop;
  const chips = shop ? [
    shop.address && `<a class="pub-chip" href="${esc(mapLink())}" target="_blank" rel="noopener noreferrer">${icon('pin')}${t('pub.map')}</a>`,
    shop.phone && `<a class="pub-chip" href="tel:${esc(shop.phone.replace(/[^+\d]/g, ''))}">${digits(esc(shop.phone))}</a>`,
    shop.email && `<a class="pub-chip" href="mailto:${esc(shop.email)}">${esc(shop.email)}</a>`,
  ].filter(Boolean).join('') : '';
  const about = shop && (shop.about[S.lang] || shop.about.en);
  const hours = shop && (shop.hours[S.lang] || shop.hours.en);
  const logo = `<img class="pub-logo" src="assets/biblion-logo.png" alt="${esc(shop ? own(shop, 'name') : 'Biblion')}" width="120" height="144">`;
  root.innerHTML = `<header class="pub-top"><a href="#/" class="pub-brand">${logo}</a>
    <nav>${back ? `<a class="pub-back" href="#/">${t('pub.back')}</a>` : ''}<button type="button" class="pub-lang" data-lang>${S.lang === 'en' ? 'বাংলা' : 'English'}</button></nav></header>
    ${inner}
    ${shop ? `<footer class="pub-foot"><div class="pub-foot-in">${logo}
      <div><h2 class="pub-d">${esc(own(shop, 'tagline') || own(shop, 'name'))}</h2>${about ? `<p>${lines(about)}</p>` : ''}</div>
      ${hours ? `<div><h2 class="pub-d">${t('pub.hours')}</h2><p>${lines(hours)}</p></div>` : ''}
      <div><h2 class="pub-d">${t('pub.find')}</h2><p>${esc(own(shop, 'address'))}</p><div class="pub-chips">${chips}</div></div></div></footer>` : ''}`;
  document.documentElement.lang = S.lang;
  document.documentElement.classList.toggle('bn', S.lang === 'bn');
  document.title = title || (shop ? t('pub.title', { shop: own(shop, 'name') }) : t('pub.page_title'));
  document.querySelector('meta[name="description"]').content = t('pub.page_desc');
}
