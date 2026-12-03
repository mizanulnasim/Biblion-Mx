// The public events pages (no sign-in): upcoming events, and one event's
// page where a customer registers and sees how to pay (bKash, bank, or at
// the shop). Its own small script, so customers don't download the staff
// app. Text comes from the build (pub.* messages, English and Bangla).

import { digitsFor, formatMessage } from '../../../shared/lib/messages.js';
import { latinDigits, mobileOf } from '../../../shared/lib/digits.js';
import { shades } from '../../../shared/lib/colour.js';

const STRINGS = window.BIBLION_PUBLIC || { en: {}, bn: {} };
let lang = localStorage.getItem('biblion.public.lang') || (navigator.language.startsWith('bn') ? 'bn' : 'en');
// A Bangla name takes its ending as Bangla is written (বিবলিওন-এর: বিবলিওনের).
const t = (id, params = {}) => formatMessage(lang, STRINGS[lang][id] || id, params).replace(/([\u0995-\u09b9\u09bc\u09dc-\u09df])-এর/g, '$1ের');
// What the shop typed, in Bangla on the Bangla page where it is written.
const own = (o, key) => (lang === 'bn' && o[`${key}_bn`]) || o[key];
// Bangla letters get the Bangla face's weight and line height wherever they show.
const face = (text) => (/[\u0980-\u09ff]/.test(text) ? ' pub-bn' : '');
const digits = (text) => digitsFor(lang, text);
const root = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['pub.mon.jan', 'pub.mon.feb', 'pub.mon.mar', 'pub.mon.apr', 'pub.mon.may', 'pub.mon.jun', 'pub.mon.jul', 'pub.mon.aug', 'pub.mon.sep', 'pub.mon.oct', 'pub.mon.nov', 'pub.mon.dec'];
const WEEKDAYS = ['pub.wd.sun', 'pub.wd.mon', 'pub.wd.tue', 'pub.wd.wed', 'pub.wd.thu', 'pub.wd.fri', 'pub.wd.sat'];
const METHOD = { bkash: 'pub.method.bkash', bank: 'pub.method.bank' };
const HINT = { bkash: 'pub.hint.bkash', bank: 'pub.hint.bank' };
// The words for the payment's own number and where it was paid from: a bank's differ from bKash's.
const TXN = { bkash: 'pub.txn', bank: 'pub.bank.txn' };
const PAYER = { bkash: 'pub.payer', bank: 'pub.bank.payer' };
// The server's reasons a registration can't be taken, in the customer's words.
const ERRORS = {
  'val.mobile': 'pub.err.mobile', 'val.required': 'pub.err.required', 'val.seats_left': 'pub.err.seats_left', 'val.cant_register': 'pub.err.cant_register',
  'val.event_closed': 'pub.err.closed', 'val.max': 'pub.err.max', 'val.email': 'pub.err.email', 'val.txn_used': 'pub.err.txn_used', 'val.txn_short': 'pub.err.txn_short',
};
// A field left empty, in its own words.
const NEEDED = { name: 'pub.err.name', phone: 'pub.err.mobile', email: 'pub.err.email_needed', txn_id: 'pub.err.txn_needed' };
// Where a field's own message goes, under it.
const slot = (name) => `<span class="pub-hint pub-error" data-err="${name}"></span>`;
const dateParts = (date) => {
  const d = new Date(`${date}T00:00:00Z`);
  return { wd: t(WEEKDAYS[d.getUTCDay()]), day: d.getUTCDate(), mon: t(MONTHS[d.getUTCMonth()]), year: d.getUTCFullYear() };
};
const day = (date) => t('pub.date', dateParts(date));
const when = (e) => digits(`${esc(e.start)}–${esc(e.end)}`);
const price = (n) => (n ? t('pub.price', { amount: n }) : t('pub.free'));
// Sold out, or how many places are left once only a few are.
const flag = (e) => (e.sold_out ? `<div class="pub-flag out">${t('pub.full')}</div>` : e.left !== null ? `<div class="pub-flag">${t('pub.left', { count: e.left })}</div>` : '');
// The ticket stub: month, day and weekday.
const stub = (date) => {
  const p = dateParts(date);
  return `<div class="pub-stub" aria-hidden="true"><span class="pub-stub-mon">${p.mon}</span><span class="pub-stub-day">${digits(String(p.day).padStart(2, '0'))}</span><span class="pub-stub-wd">${p.wd}</span></div>`;
};
let shop = null;

// How far off the event is, by the shop's clock (Dhaka).
const DHAKA_MS = 6 * 3600000;
function away(date) {
  const today = new Date(Date.now() + DHAKA_MS).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
  if (days === 0) return t('pub.today');
  if (days === 1) return t('pub.tomorrow');
  return days > 1 ? t('pub.in_days', { count: days }) : '';
}

// The event as a calendar file the phone's own calendar opens.
function calendarFile(e) {
  const stamp = (time) => new Date(Date.parse(`${e.date}T${time}:00Z`) - DHAKA_MS).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const line = (text) => String(text).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Biblion//Events//EN', 'BEGIN:VEVENT', `UID:${e.id}@biblion`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`, `SUMMARY:${line(own(e, 'title'))}`, `LOCATION:${line([own(e, 'venue'), own(shop, 'name'), own(shop, 'address')].filter(Boolean).join(', '))}`, `URL:${location.href}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  link.download = 'biblion-event.ics';
  link.click();
  URL.revokeObjectURL(link.href);
}

// Shared with the phone's own share sheet; where there is none, the link is copied.
async function share(e, button) {
  const what = { title: own(e, 'title'), text: `${own(e, 'title')}, ${day(e.date)}`, url: location.href };
  if (navigator.share) return navigator.share(what).catch(() => {});
  await navigator.clipboard.writeText(what.url);
  button.textContent = t('pub.copied');
  return null;
}
const mapLink = () => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name} ${shop.address}`)}`;

async function call(action, payload = {}, write = false) {
  const body = { action, payload, contract: 1, client_now: new Date().toISOString(), ...(write ? { op_id: crypto.randomUUID() } : {}) };
  const res = await fetch(window.BIBLION_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const reply = await res.json();
  if (!reply.ok) throw reply.error;
  return reply.data;
}

// The page: Biblion's name and the language switch at the top; the shop's
// address, phone and email at the foot once known. The tab is named after
// the event when the page is one event's.
function frame(inner, title = '') {
  const reach = shop ? [
    shop.address && `<a href="${esc(mapLink())}" target="_blank" rel="noopener noreferrer">${t('pub.map')}</a>`,
    shop.phone && `<a href="tel:${esc(shop.phone.replace(/[^+\d]/g, ''))}">${digits(esc(shop.phone))}</a>`,
    shop.email && `<a href="mailto:${esc(shop.email)}">${esc(shop.email)}</a>`,
  ].filter(Boolean).join('') : '';
  root.innerHTML = `<header class="pub-head"><a href="#/" class="pub-brand"><img src="assets/biblion-logo.png" alt="Biblion" class="pub-logo">${t('pub.events')}</a>
    <button type="button" class="pub-lang" data-lang>${lang === 'en' ? 'বাংলা' : 'English'}</button></header>
    <main class="pub-main">${inner}</main>
    ${shop ? `<footer class="pub-foot"><img src="assets/biblion-logo.png" alt=""><p class="pub-foot-name${face(own(shop, 'name'))}">${esc(own(shop, 'name'))}</p><p>${esc(own(shop, 'address'))}</p><nav class="pub-reach">${reach}</nav></footer>` : ''}`;
  document.documentElement.lang = lang;
  document.title = title || (shop ? t('pub.title', { shop: own(shop, 'name') }) : t('pub.page_title'));
  document.querySelector('meta[name="description"]').content = t('pub.page_desc');
  document.body.classList.add('pub-page');
  document.body.classList.toggle('bn', lang === 'bn');
}

// Each event's photo, loaded after the page shows.
async function photos() {
  for (const img of root.querySelectorAll('img[data-photo]')) {
    try {
      const p = await call('public.photo', { id: img.dataset.photo });
      img.src = `data:${p.mime};base64,${p.data}`;
      img.hidden = false;
      img.closest('.pub-hero')?.classList.add('has-photo');
    } catch (err) {
      img.remove();
    }
  }
}

// The shop's colour (or an event's own), in the shade that reads on the
// visitor's theme.
const dark = matchMedia('(prefers-color-scheme: dark)');
const shade = (colour) => shades(colour)[dark.matches ? 'onDark' : 'onLight'];
function paint(colour) {
  document.documentElement.style.setProperty('--brand-sage', shade(colour));
}

// An event's type (with how far off it is, where told) over its title.
function head(e, far, tag, more = '') {
  const type = own(e, 'type');
  const title = own(e, 'title');
  return `<div class="pub-type${face(type)}">${esc(type)}${far && away(e.date) ? `<span class="pub-away">${away(e.date)}</span>` : ''}</div><${tag} class="pub-title${more}${face(title)}">${esc(title)}</${tag}>`;
}

// One event as a ticket. next: the soonest, shown large with how far off it
// is and what tapping does.
function card(e, next = false) {
  return `<a class="pub-card ${next ? 'pub-next' : ''}" ${e.colour ? `style="--brand-sage:${esc(shade(e.colour))}"` : ''} href="#/e/${esc(e.id)}">${stub(e.date)}
    <div class="pub-card-body">${e.photo ? `<img data-photo="${esc(e.id)}" alt="" hidden class="pub-card-photo">` : ''}
      <div class="pub-card-text">${head(e, next, 'h2', ' pub-card-title')}
        <div class="pub-meta"><span class="pub-label">${when(e)}</span><span>${price(e.price)}</span>${e.venue ? `<span>${esc(own(e, 'venue'))}</span>` : ''}</div>${flag(e)}
        ${next && !e.sold_out ? `<span class="pub-go">${t('pub.book_place')}</span>` : ''}</div></div></a>`;
}

// The events after the next one, under the month they fall in.
function byMonth(items) {
  const months = new Map();
  for (const e of items) {
    const p = dateParts(e.date);
    const name = t('pub.month_year', { mon: p.mon, year: digits(p.year) });
    months.set(name, [...(months.get(name) || []), e]);
  }
  return [...months].map(([name, list]) => `<section class="pub-month"><h2 class="pub-month-name">${name}</h2><div class="pub-list">${list.map((e) => card(e)).join('')}</div></section>`).join('');
}

// The shape of a ticket while the events are fetched.
const waiting = () => `<div class="pub-card pub-wait" role="status" aria-label="${t('pub.loading')}"><div class="pub-stub"></div><div class="pub-card-body"></div></div>`;

// About the shop and when it is open, as written in Setup (nothing when not).
const lines = (text) => esc(text).replace(/\n/g, '<br>');
function about() {
  const words = shop.about[lang] || shop.about.en;
  const hours = shop.hours[lang] || shop.hours.en;
  if (!words && !hours) return '';
  const name = own(shop, 'name');
  const tagline = own(shop, 'tagline');
  return `<section class="pub-about"><h2 class="pub-title${face(name)}">${esc(name)}</h2>${tagline ? `<p class="pub-tagline">${esc(tagline)}</p>` : ''}
    ${words ? `<p>${lines(words)}</p>` : ''}${hours ? `<h3 class="pub-label">${t('pub.hours')}</h3><p>${lines(hours)}</p>` : ''}</section>`;
}

async function listPage() {
  frame(waiting());
  const d = await call('public.events');
  if (!d.open) return frame(`<p>${t('pub.closed')}</p>`);
  shop = d.shop;
  paint(shop.colour);
  frame(`<section class="pub-intro"><h1 class="pub-title">${t('pub.title', { shop: esc(own(shop, 'name')) })}</h1><p>${d.intro[lang] ? esc(d.intro[lang]) : t('pub.intro')}</p></section>
    ${d.items.length ? `${card(d.items[0], true)}${byMonth(d.items.slice(1))}` : `<p class="pub-empty">${t('pub.none')}</p>`}${about()}`);
  return photos();
}

// How to pay by the chosen way (bKash or bank), step by step.
function steps(method, pay, amount) {
  // Steps written in Setup, a line each, if any.
  const written = (pay.steps[method][lang] || pay.steps[method].en || '').split('\n').map((l) => l.trim()).filter(Boolean);
  // [number] is the number to pay to: the bKash number, or the bank account's.
  const fill = (line) => esc(line).replace(/\[number\]/g, digits(esc(pay[method].number))).replace(/\[amount\]/g, digits(amount));
  const list = written.length ? `<ol class="pub-steps">${written.map((l) => `<li>${fill(l)}</li>`).join('')}</ol>` : '';
  if (method === 'bkash' && list) return list;
  if (method === 'bkash') {
    return `<ol class="pub-steps"><li>${t('pub.bkash.payment')}</li><li>${t('pub.bkash.merchant_no', { number: digits(esc(pay.bkash.number)) })}</li>
      <li>${t('pub.amount', { amount })}</li><li>${t('pub.bkash.reference')}</li><li>${t('pub.txn_step')}</li></ol>`;
  }
  const b = pay.bank;
  return `<dl class="pub-bank"><dt>${t('pub.bank.bank')}</dt><dd>${esc(own(b, 'bank'))}</dd><dt>${t('pub.bank.name')}</dt><dd>${esc(own(b, 'name'))}</dd>
    <dt>${t('pub.bank.number')}</dt><dd>${digits(esc(b.number))}</dd>${b.branch ? `<dt>${t('pub.bank.branch')}</dt><dd>${esc(own(b, 'branch'))}</dd>` : ''}${b.routing ? `<dt>${t('pub.bank.routing')}</dt><dd>${digits(esc(b.routing))}</dd>` : ''}</dl>
    ${list || `<ol class="pub-steps"><li>${t('pub.amount', { amount })}</li><li>${t('pub.bank.reference')}</li><li>${t('pub.bank.txn_step')}</li></ol>`}`;
}

// After registering: what was booked and its reference. A free place has
// its ticket on the way; a payment still to check is a registration
// received, not a ticket, with when the ticket will come.
function done(e, v, r) {
  const free = r.data.status === 'free';
  const paid = free ? t('pub.free') : t('pub.amount_by', { amount: r.data.amount, method: t(METHOD[v.method]) });
  return `<section class="pub-done" aria-live="polite"><h2 class="pub-title">${t(free ? 'pub.thanks' : 'pub.received')}</h2><p>${t(free ? 'pub.ticket_sent' : 'pub.not_ticket')}</p>
    <div class="pub-ref"><small>${t('pub.reference')}</small><b>${esc(r.data.code)}</b></div>
    <dl><dt>${t('pub.event')}</dt><dd>${esc(own(e, 'title'))}</dd><dt>${t('pub.when')}</dt><dd>${day(e.date)}, ${when(e)}</dd>
      <dt>${t('pub.seats')}</dt><dd>${digits(v.seats)}</dd><dt>${t('pub.payment')}</dt><dd>${paid}</dd></dl>
    <p class="pub-note">${free ? t('pub.status.free') : t(r.data.hours ? 'pub.status.pending' : 'pub.status.pending_before', { amount: r.data.amount, hours: r.data.hours })}</p>
    <button type="button" class="pub-tool" data-calendar>${t('pub.calendar')}</button>
    ${r.data.amount ? `<p class="pub-hint pub-rule">${t('pub.no_refund')}</p>` : ''}</section>`;
}

async function eventPage(id) {
  frame(waiting());
  const gone = (message) => frame(`<p class="pub-empty">${t(message)}</p><p><a class="pub-back" href="#/">${t('pub.back')}</a></p>`);
  let d;
  try {
    d = await call('public.event', { id });
  } catch (err) {
    return gone('pub.not_found');
  }
  shop = d.shop;
  const e = d.event;
  if (!e) return gone(d.cancelled ? 'pub.cancelled' : 'pub.not_found');
  paint(e.colour || shop.colour);
  const methods = e.ways || [];
  const full = e.sold_out;
  const page = `<a class="pub-back" href="#/">${t('pub.back')}</a>
    <section class="pub-hero">${e.photo ? `<img data-photo="${esc(e.id)}" alt="" hidden class="pub-hero-photo">` : ''}
      <div class="pub-hero-text">${head(e, true, 'h1')}</div></section>
    <div class="pub-ticket">${stub(e.date)}<dl><dt>${t('pub.time')}</dt><dd>${when(e)}</dd>${e.venue ? `<dt>${t('pub.venue')}</dt><dd>${esc(own(e, 'venue'))}</dd>` : ''}
      <dt>${t('pub.entry')}</dt><dd>${e.price ? t('pub.per_person', { amount: e.price }) : t('pub.free')}</dd>${flag(e)}</dl></div>
    ${full ? `<p class="pub-desc">${t('pub.sold_out_note')}</p>` : ''}
    ${e.description ? `<p class="pub-desc">${lines(own(e, 'description'))}</p>` : ''}
    <div class="pub-tools"><button type="button" class="pub-tool" data-calendar>${t('pub.calendar')}</button><button type="button" class="pub-tool" data-share>${t('pub.share')}</button>
      <a class="pub-tool" href="${esc(mapLink())}" target="_blank" rel="noopener noreferrer">${t('pub.map')}</a></div>
    ${full ? '' : `<form class="pub-form" novalidate>
      <h2 class="pub-title">${t('pub.book')}</h2>
      <label>${t('pub.name')}<input name="name" required maxlength="80" autocomplete="name">${slot('name')}</label>
      <label>${t('pub.phone')}<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="${digits('01711-222333')}">${slot('phone')}</label>
      <label>${t('pub.email')}<input name="email" type="email" required autocomplete="email">${slot('email')}<span class="pub-hint">${t('pub.email_hint')}</span></label>
      <label for="pub-seats">${t('pub.seats')}</label>
      <div class="pub-count"><button type="button" class="pub-step" data-step="-1" aria-label="${t('pub.fewer')}">−</button>
        <input id="pub-seats" name="seats" inputmode="numeric" value="${digits(1)}"><button type="button" class="pub-step" data-step="1" aria-label="${t('pub.more')}">+</button></div>${slot('seats')}
      <label class="pub-hidden" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      ${methods.length ? `<fieldset><legend>${t('pub.how_pay')}</legend><div class="pub-pay">${methods.map((m, i) => `<label><input type="radio" name="method" value="${m}" ${i ? '' : 'checked'}>${t(METHOD[m])}<span class="pub-hint">${t(HINT[m])}</span></label>`).join('')}</div></fieldset>
        <div class="pub-steps-box"></div>
        <div class="pub-txn"><label><span data-word="txn"></span><input name="txn_id" maxlength="40" autocomplete="off">${slot('txn_id')}</label>
          <label><span data-word="payer"></span><input name="payer" inputmode="tel" maxlength="20"></label></div>` : ''}
      <p class="pub-error" role="alert"></p>
      <button type="submit" class="pub-submit"><span>${t('pub.submit')}</span><span class="pub-total"></span></button>
      ${e.price ? `<p class="pub-hint pub-rule">${t('pub.no_refund')}</p>` : ''}</form>
      <a class="pub-bar" href="#book" data-book><span>${e.price ? t('pub.per_person', { amount: e.price }) : t('pub.free')}</span><b>${t('pub.book_place')}</b></a>`}`;
  frame(page, own(e, 'title'));
  root.querySelector('[data-calendar]').addEventListener('click', () => calendarFile(e));
  root.querySelector('[data-share]').addEventListener('click', (ev) => share(e, ev.currentTarget));
  const form = root.querySelector('form');
  if (form) {
    // On a phone a bar at the foot leads to the form until the form is well
    // into view (past the lower two fifths of the screen).
    const bar = root.querySelector('[data-book]');
    bar.addEventListener('click', (ev) => {
      ev.preventDefault();
      form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      form.elements.name.focus({ preventScroll: true });
    });
    new IntersectionObserver(([seen]) => bar.classList.toggle('is-away', seen.isIntersecting), { rootMargin: '0px 0px -40% 0px' }).observe(form);
    // Never fewer than one, nor more than one booking may take or the places left.
    const most = Math.min(d.pay.max_seats, e.left === null ? Infinity : Math.max(1, e.left));
    const seats = () => Math.min(most, Math.max(1, Math.round(Number(latinDigits(form.elements.seats.value))) || 1));
    const amount = () => e.price * seats();
    const update = () => {
      root.querySelector('.pub-total').textContent = e.price ? t('pub.price', { amount: amount() }) : '';
      const m = form.elements.method ? form.elements.method.value : '';
      if (!m) return;
      root.querySelector('.pub-steps-box').innerHTML = steps(m, d.pay, amount());
      root.querySelector('[data-word="txn"]').textContent = t(TXN[m]);
      root.querySelector('[data-word="payer"]').textContent = t(PAYER[m]);
    };
    form.addEventListener('input', update);
    form.addEventListener('change', (ev) => {
      // What was typed (0, nothing, too many) becomes a number that can be booked.
      if (ev.target === form.elements.seats) form.elements.seats.value = digits(seats());
      update();
    });
    form.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-step]');
      if (!b) return;
      form.elements.seats.value = digits(Math.min(most, Math.max(1, seats() + Number(b.dataset.step))));
      update();
    });
    update();
    // Each field's message under it ({field: [message, its values]}), the
    // first such field in focus; what isn't about one field, in one line.
    const mark = (bad, general = '') => {
      let first;
      for (const el of form.querySelectorAll('[data-err]')) {
        const input = form.elements[el.dataset.err];
        const b = bad[el.dataset.err];
        el.textContent = b ? t(...b) : '';
        input.setAttribute('aria-invalid', Boolean(b));
        if (b && !first) first = input;
      }
      root.querySelector('p.pub-error').textContent = general;
      if (first) first.focus();
      return first;
    };
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const v = { ...Object.fromEntries(new FormData(form)), seats: seats() };
      // What the form can tell by itself, by the server's own rules.
      const empty = Object.keys(NEEDED).filter((name) => name in v && !(name === 'phone' ? mobileOf(v.phone) : v[name].trim()));
      if (mark(Object.fromEntries(empty.map((name) => [name, [NEEDED[name]]])))) return;
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const r = await call('public.register', { event_id: e.id, name: v.name, phone: v.phone, email: v.email || null, lang, seats: v.seats, method: v.method || null, txn_id: v.txn_id || null, payer: v.payer || null, website: v.website || null, site: new URL('./', location.href).href }, true);
        if (r.status !== 'saved') throw r.error;
        bar.remove();
        form.outerHTML = done(e, v, r);
        root.querySelector('.pub-done [data-calendar]').addEventListener('click', () => calendarFile(e));
        root.querySelector('.pub-done').scrollIntoView();
      } catch (err) {
        // The server's reasons: under its field when it is that field's own
        // (a refusal that must not say why stays general).
        const bad = {};
        let general = '';
        for (const [name, f] of Object.entries((err && err.fields) || {})) {
          const msg = f.code === 'val.seats_left' && f.params.left === null ? 'pub.err.too_many' : (f.code === 'val.required' && NEEDED[name]) || ERRORS[f.code] || 'pub.err.general';
          if (form.querySelector(`[data-err="${name}"]`) && f.code !== 'val.cant_register') bad[name] = [msg, f.params];
          else general = t(msg, f.params);
        }
        mark(bad, general || (Object.keys(bad).length ? '' : t('pub.err.general')));
        button.disabled = false;
      }
    });
  }
  return photos();
}

// A promotional email's unsubscribe link: asks first, so a link opened by
// a mail scanner doesn't unsubscribe anyone.
async function unsubscribePage(token) {
  frame(`<section class="pub-done"><h1 class="pub-title">${t('pub.unsub.title')}</h1><p>${t('pub.unsub.ask')}</p>
    <p class="pub-error" role="alert"></p><button type="button" class="pub-submit" data-unsub>${t('pub.unsub.confirm')}</button></section>`);
  root.querySelector('[data-unsub]').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try {
      const r = await call('public.unsubscribe', { token }, true);
      if (r.status !== 'saved') throw r.error;
      root.querySelector('.pub-done').innerHTML = `<h1 class="pub-title">${t('pub.unsub.done_title')}</h1><p>${t('pub.unsub.done', { shop: esc(own(r.data, 'shop')) })}</p><p><a href="#/">${t('pub.unsub.see_events')}</a></p>`;
    } catch (err) {
      root.querySelector('.pub-error').textContent = t(err && err.code === 'NOT_FOUND' ? 'pub.unsub.bad_link' : 'pub.err.general');
      ev.target.disabled = false;
    }
  });
}

function route() {
  const m = /^#\/e\/([\w-]+)/.exec(location.hash);
  const u = /^#\/unsubscribe\/([0-9a-f]{64})$/.exec(location.hash);
  (u ? unsubscribePage(u[1]) : m ? eventPage(m[1]) : listPage()).catch(() => frame(`<p>${t('pub.err.general')}</p>`));
}

root.addEventListener('click', (e) => {
  if (!e.target.closest('[data-lang]')) return;
  lang = lang === 'en' ? 'bn' : 'en';
  localStorage.setItem('biblion.public.lang', lang);
  route();
});
window.addEventListener('hashchange', route);
route();
