// The customers' events pages (no sign-in; owner's choice of look, 4 Dec
// 2026): the list of what is coming (the next event large, the rest under
// their months) and one event's page, where a customer registers and sees
// how to pay (bKash, bank, or at the entrance where the event offers it). Its own small script, so customers don't
// download the staff app; what fewer people need (the ticket, sharing, the
// calendar, unsubscribing) is a second file fetched when asked for
// (more.js). Text comes from the build (pub.* messages, English and Bangla).

import { latinDigits, mobileOf } from '../../../shared/lib/digits.js';
import { S, accent, call, dateParts, dayLong, digits, esc, frame, hostRow, icon, lines, mapLink, own, photos, picture, root, t, withLine } from './base.js';

const METHOD = { bkash: 'pub.method.bkash', bank: 'pub.method.bank', shop: 'pub.method.shop' };
const HINT = { bkash: 'pub.hint.bkash', bank: 'pub.hint.bank', shop: 'pub.hint.shop' };
// The words for the payment's own number and where it was paid from: a bank's differ from bKash's.
const TXN = { bkash: 'pub.bkash.txn', bank: 'pub.bank.txn' };
const PAYER = { bkash: 'pub.payer', bank: 'pub.bank.payer' };
// The server's reasons a registration can't be taken, in the customer's words.
const ERRORS = {
  'val.mobile': 'pub.err.mobile', 'val.required': 'pub.err.required', 'val.seats_left': 'pub.err.seats_left', 'val.cant_register': 'pub.err.cant_register',
  'val.event_closed': 'pub.err.closed', 'val.max': 'pub.err.max', 'val.email': 'pub.err.email', 'val.txn_used': 'pub.err.txn_used', 'val.txn_short': 'pub.err.txn_short',
};
// A field left empty, in its own words.
const NEEDED = { name: 'pub.err.name', phone: 'pub.err.mobile', email: 'pub.err.email_needed', txn_id: 'pub.err.txn_needed' };
// Where a field's own message goes, under it.
const slot = (name) => `<span class="pub-error" data-err="${name}"></span>`;
const price = (e) => (e.price ? t('pub.price', { amount: e.price }) : t('pub.free'));
const perSeat = (e) => (e.price ? t('pub.per_seat', { amount: e.price }) : t('pub.free'));
// "Only 4 seats left", once only a few are.
const few = (e) => (!e.sold_out && e.left !== null ? `<span class="pub-flag">${t('pub.left', { count: e.left })}</span>` : '');
// The date as a ticket stub: month, day and weekday (in full on the large ones).
function stub(date, full, month = true) {
  const p = dateParts(date);
  return `<div class="pub-stub" aria-hidden="true">${month ? `<span class="pub-stub-mon">${p.mon}</span>` : ''}<span class="pub-stub-day">${p.day}</span><span class="pub-stub-wd">${full ? p.weekday : p.wd}</span></div>`;
}
// An event's picture and, where that is a photo, its type and title in
// writing (a designed cover says them itself, so they are kept for screen
// readers only). The line that introduces its co-hosts goes with the title.
const pic = (e) => picture(e, own(e, 'type'), own(e, 'title'), e.with[S.lang]);
const head = (e, tag) => (e.photo ? `<span class="pub-type">${esc(own(e, 'type'))}</span><${tag} class="pub-d">${esc(own(e, 'title'))}</${tag}>${withLine(e.with[S.lang])}` : `<${tag} class="pub-sr">${esc(own(e, 'title'))}</${tag}>`);
const blurb = (e) => (own(e, 'blurb') ? `<p class="pub-blurb">${esc(own(e, 'blurb'))}</p>` : '');
const stamp = (e) => (e.sold_out ? `<span class="pub-stamp">${t('pub.full')}</span>` : '');

// The second file, fetched once when something in it is first wanted.
let more;
const extras = () => more || (more = new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = window.BIBLION_PUBLIC.more;
  s.onload = () => resolve(window.__bm.pages['client/src/public/more.js']);
  s.onerror = reject;
  document.head.append(s);
}));

// The next event, large: its picture, its date, what, when, where and for
// how much, and the way in.
const next = (e) => `<a class="pub-next${e.sold_out ? ' is-sold' : ''}" href="#/e/${esc(e.id)}" ${accent(e)}><div class="pub-next-pic"><div class="pub-pic">${pic(e)}${stamp(e)}</div></div>
  <div class="pub-next-body">${stub(e.date, true)}<div class="pub-next-text">${head(e, 'h2')}${blurb(e)}
    <div class="pub-facts"><div>${e.hours[S.lang]}</div>${e.venue ? `<div>${esc(own(e, 'venue'))}</div>` : ''}<div>${perSeat(e)}</div></div>
    <div class="pub-next-foot">${e.sold_out ? '' : `<span class="pub-btn">${t('pub.book_place')}</span>`}${few(e)}</div></div></div></a>`;

const card = (e) => `<a class="pub-card${e.sold_out ? ' is-sold' : ''}" href="#/e/${esc(e.id)}" ${accent(e)}><div class="pub-pic">${pic(e)}${stamp(e)}</div>
  <div class="pub-card-row">${stub(e.date, false, false)}<div class="pub-card-text">${head(e, 'h3')}${blurb(e)}
    <div class="pub-card-meta"><span>${e.hours[S.lang]}</span><b>${e.sold_out ? '' : price(e)}</b></div>${few(e)}</div></div></a>`;

// The events after the next one, under the month they fall in.
function byMonth(items) {
  const months = new Map();
  for (const e of items) {
    const p = dateParts(e.date);
    const name = `${p.month} <span>${p.year}</span>`;
    months.set(name, [...(months.get(name) || []), e]);
  }
  return [...months].map(([name, list]) => `<section class="pub-month"><h2 class="pub-d">${name}</h2><div class="pub-cards">${list.map(card).join('')}</div></section>`).join('');
}

const waiting = () => `<main class="pub-wrap"><div class="pub-wait" role="status" aria-label="${t('pub.loading')}"></div></main>`;
const say = (message, back = false) => frame(`<main class="pub-wrap"><p class="pub-lead">${message}</p></main>`, { back });

async function listPage() {
  frame(waiting());
  const d = await call('public.events');
  if (!d.open) return say(t('pub.closed'));
  S.shop = d.shop;
  frame(`<main class="pub-wrap"><section class="pub-intro"><h1 class="pub-d">${t('pub.title', { shop: esc(own(S.shop, 'name')) })}</h1><p>${d.intro[S.lang] ? esc(d.intro[S.lang]) : t('pub.intro')}</p></section>
    ${d.items.length ? `${next(d.items[0])}${byMonth(d.items.slice(1))}` : `<p class="pub-lead">${t('pub.none')}</p>`}</main>`);
  return photos();
}

// A number to pay to, with a button that copies it.
const copyRow = (number) => `<div class="pub-copyrow">${digits(esc(number))}<button type="button" class="pub-copy" data-copy="${esc(number)}">${icon('copy')}${t('pub.copy')}</button></div>`;

// How to pay by the chosen way (bKash or bank), step by step; at the
// entrance, what to bring. `pay` is the event's own payment details.
function steps(method, pay, amount) {
  if (method === 'shop') return `<p>${t('pub.door', { amount })}</p>`;
  const number = method === 'bkash' ? pay.bkash_number : pay.bank_account_no;
  // Steps written in Setup, a line each, if any; [number] is the number to
  // pay to: the bKash number, or the bank account's.
  const fill = (line) => esc(line).replace(/\[number\]/g, digits(esc(number))).replace(/\[amount\]/g, digits(amount));
  const written = (pay.steps[method][S.lang] || pay.steps[method].en || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => `<li>${fill(l)}</li>`).join('');
  if (method === 'bkash') {
    return written ? `<b>${t('pub.bkash.number')}</b>${copyRow(number)}<ol>${written}</ol>`
      : `<ol><li>${t('pub.bkash.payment')}</li><li>${t('pub.bkash.merchant')}${copyRow(number)}</li><li>${t('pub.amount_ref', { amount })}</li><li>${t('pub.bkash.pin')}</li></ol>`;
  }
  return `${t('pub.bank.send', { amount })}<dl class="pub-bank"><dt>${t('pub.bank.name')}</dt><dd>${esc(own(pay, 'bank_account_name'))}</dd><dt>${t('pub.bank.bank')}</dt><dd>${esc([own(pay, 'bank_name'), own(pay, 'bank_branch')].filter(Boolean).join(', '))}</dd>
    ${pay.bank_routing ? `<dt>${t('pub.bank.routing')}</dt><dd>${digits(esc(pay.bank_routing))}</dd>` : ''}</dl><b>${t('pub.bank.number')}</b>${copyRow(number)}${written ? `<ol>${written}</ol>` : `<p>${t('pub.bank.reference')}</p>`}`;
}

// After registering with a payment still to check: the registration is
// received, and this is not a ticket; what happens next, and what was sent.
function received(e, v, r) {
  const wait = r.data.hours ? t('pub.status.pending', { hours: r.data.hours }) : t('pub.status.pending_before');
  const row = (label, value, code = '') => `<dt>${t(label)}</dt><dd${code}>${value}</dd>`;
  return `<main class="pub-wrap pub-after" aria-live="polite"><h1 class="pub-d">${t('pub.received')}</h1><p class="pub-lead">${wait}</p>
    <div class="pub-recv"><div class="pub-band">${icon('clock')}${t('pub.not_ticket')}</div><div class="pub-recv-body">
      <ol class="pub-tl"><li class="is-done"><b>${t('pub.tl.registered')}</b><span>${t('pub.today')}</span></li>
        <li class="is-now"><b>${t('pub.tl.checking')}</b><span>${r.data.hours ? t('pub.tl.within', { hours: r.data.hours }) : t('pub.tl.before')}</span></li>
        <li><b>${t('pub.tl.ticket')}</b><span>${t('pub.tl.by_email', { email: esc(v.email) })}</span></li></ol>
      <dl class="pub-sum">${row('pub.event', esc(own(e, 'title')))}${row('pub.day', dayLong(e.date))}${row('pub.seats', t('pub.n_seats', { count: v.seats }))}
        ${row('pub.payment', `${t(METHOD[v.method])} · ${t('pub.price', { amount: r.data.amount })}`)}${row(TXN[v.method], esc(v.txn_id))}${row('pub.reference', esc(r.data.code).replace(/^(.{4})/, '$1 '), ' class="pub-code"')}</dl></div></div>
    <a class="pub-btn is-quiet" href="${esc(r.data.page)}">${t('pub.received_open')}</a>
    ${S.shop.phone ? `<p class="pub-fine">${t('pub.trouble', { phone: digits(esc(S.shop.phone)) })}</p>` : ''}</main>`;
}

async function eventPage(id) {
  frame(waiting(), { back: true });
  let d;
  try {
    d = await call('public.event', { id });
  } catch (err) {
    return say(t('pub.not_found'), true);
  }
  S.shop = d.shop;
  const e = d.event;
  if (!e) return say(t(d.cancelled ? 'pub.cancelled' : 'pub.not_found'), true);
  const methods = e.ways || [];
  const full = e.sold_out;
  const title = own(e, 'title');
  const chip = (act, name, label) => `<button type="button" class="pub-chip" data-more="${act}">${icon(name)}${t(label)}</button>`;
  frame(`<main class="pub-wrap pub-event" ${accent(e)}><div class="pub-detail"><div class="pub-hero"><div class="pub-pic">${pic(e)}${stamp(e)}</div></div>
    <div class="pub-event-head">${head(e, 'h1')}</div>
    ${e.cohosts.length ? `<div class="pub-hosted"><b>${t('pub.hosted')}</b>${hostRow(e.id, e.cohosts, `<img src="assets/biblion-logo.png" alt="${esc(own(S.shop, 'name'))}" width="120" height="144">`)}</div>` : ''}
    <div class="pub-factcard">${stub(e.date, true)}<dl><dt>${t('pub.time')}</dt><dd>${e.hours[S.lang]}</dd>
      <dt>${t('pub.venue')}</dt><dd>${esc(own(e, 'venue') || own(S.shop, 'name'))}<small>${esc(own(S.shop, 'address'))}</small></dd>
      <dt>${t('pub.entry')}</dt><dd>${perSeat(e)}${few(e)}</dd></dl></div>
    ${full ? `<p class="pub-desc">${t('pub.sold_out_note')}</p>` : ''}
    ${e.description ? `<p class="pub-desc">${lines(own(e, 'description'))}</p>` : ''}
    <div class="pub-acts">${chip('share', 'share', 'pub.share')}${chip('calendar', 'calendar', 'pub.calendar')}
      <a class="pub-chip" href="${esc(mapLink())}" target="_blank" rel="noopener noreferrer">${icon('pin')}${t('pub.map')}</a></div>
    ${full ? '' : `<div class="pub-stick"><b>${esc(title)}</b><a class="pub-btn" href="#/e/${esc(e.id)}" data-book>${t('pub.book_place')}</a></div>`}</div>
    ${full ? '' : `<form class="pub-form" novalidate>
      <h2 class="pub-d">${t('pub.book')}</h2>
      <label>${t('pub.name')}<input name="name" required maxlength="80" autocomplete="name">${slot('name')}</label>
      <label>${t('pub.phone')}<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="${digits('01711-222333')}">${slot('phone')}</label>
      <label>${t('pub.email')}<input name="email" type="email" required autocomplete="email">${slot('email')}</label>
      <label for="pub-seats">${t('pub.seats')}</label>
      <div class="pub-count"><button type="button" data-step="-1" aria-label="${t('pub.fewer')}">−</button>
        <input id="pub-seats" name="seats" inputmode="numeric" value="${digits(1)}"><button type="button" data-step="1" aria-label="${t('pub.more')}">+</button>${e.price ? `<span>${t('pub.each', { amount: e.price })}</span>` : ''}</div>${slot('seats')}
      <label class="pub-sr" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      ${methods.length ? `<fieldset><legend>${t('pub.how_pay')}</legend>${own(d.pay, 'pay_note') ? `<p class="pub-note">${esc(own(d.pay, 'pay_note'))}</p>` : ''}<div class="pub-pay">${methods.map((m, i) => `<label class="pub-opt"><input type="radio" name="method" value="${m}" ${i ? '' : 'checked'}><i></i><span><b>${t(METHOD[m])}</b>${t(HINT[m])}</span></label>`).join('')}
        <div class="pub-steps"><div data-steps></div>
          <div data-sent><label><span data-word="txn"></span><input name="txn_id" maxlength="40" autocomplete="off">${slot('txn_id')}</label>
          <label><span data-word="payer"></span><input name="payer" inputmode="tel" maxlength="20"></label></div></div></div></fieldset>` : ''}
      <p class="pub-error" role="alert"></p>
      <button type="submit" class="pub-btn pub-submit"><span>${t('pub.submit')}</span><span data-total></span></button>
      <p class="pub-fine pub-key">${icon('mail')}<span>${t('pub.ticket_line')}</span></p>
      ${e.price ? `<p class="pub-fine">${t('pub.no_refund')}</p>` : ''}</form>`}</main>`, { title, back: true });
  // Sharing and the calendar come with the second file.
  root.querySelector('.pub-acts').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-more]');
    if (b) extras().then((x) => x[b.dataset.more](e, b)).catch(() => {});
  });
  const form = root.querySelector('form');
  if (form) {
    // On a phone a bar at the foot leads to the form; it ends where the form begins.
    root.querySelector('[data-book]').addEventListener('click', (ev) => {
      ev.preventDefault();
      form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      form.elements.name.focus({ preventScroll: true });
    });
    // Never fewer than one, nor more than one booking may take or the seats left.
    const most = Math.min(d.pay.max_seats, e.left === null ? Infinity : Math.max(1, e.left));
    const seats = () => Math.min(most, Math.max(1, Math.round(Number(latinDigits(form.elements.seats.value))) || 1));
    const amount = () => e.price * seats();
    const box = root.querySelector('.pub-steps');
    const update = () => {
      root.querySelector('[data-total]').textContent = e.price ? t('pub.price', { amount: amount() }) : '';
      const m = form.elements.method ? form.elements.method.value : '';
      if (!m) return;
      // The steps sit right under the way chosen.
      form.querySelector('input[name="method"]:checked').closest('label').after(box);
      box.querySelector('[data-steps]').innerHTML = steps(m, d.pay, amount());
      // At the entrance nothing was sent: no transaction ID is asked for.
      box.querySelector('[data-sent]').hidden = m === 'shop';
      form.elements.txn_id.disabled = m === 'shop';
      if (m === 'shop') return;
      box.querySelector('[data-word="txn"]').textContent = t(TXN[m]);
      box.querySelector('[data-word="payer"]').textContent = t(PAYER[m]);
    };
    form.addEventListener('input', (ev) => {
      if (ev.target === form.elements.seats) update();
    });
    form.addEventListener('change', (ev) => {
      // What was typed (0, nothing, too many) becomes a number that can be booked.
      if (ev.target === form.elements.seats) form.elements.seats.value = digits(seats());
      update();
    });
    form.addEventListener('click', (ev) => {
      const copy = ev.target.closest('[data-copy]');
      if (copy) navigator.clipboard.writeText(copy.dataset.copy).then(() => { copy.lastChild.textContent = t('pub.copied'); });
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
      form.querySelector('p.pub-error').textContent = general;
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
        const r = await call('public.register', { event_id: e.id, name: v.name, phone: v.phone, email: v.email || null, lang: S.lang, seats: v.seats, method: v.method || null, txn_id: v.txn_id || null, payer: v.payer || null, website: v.website || null, site: new URL('./', location.href).href }, true);
        if (r.status !== 'saved') throw r.error;
        // A free seat, or one paid for at the entrance, is a ticket at once; a payment waits to be checked.
        if (r.data.ticket) (await extras()).ticketScreen(r.data.ticket, true);
        else {
          frame(received(e, v, r), { title, back: true });
          scrollTo(0, 0);
        }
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

// #/e/<event>, #/t/<ticket> (a customer's own ticket), #/unsubscribe/<token>; anything else is the list.
function route() {
  const m = /^#\/e\/([\w-]+)/.exec(location.hash);
  const k = /^#\/t\/([A-Z2-9]{8}\.[a-z2-9]{6})$/.exec(location.hash);
  const u = /^#\/unsubscribe\/([0-9a-f]{64})$/.exec(location.hash);
  const page = k ? extras().then((x) => x.ticketPage(k[1])) : u ? extras().then((x) => x.unsubscribePage(u[1])) : m ? eventPage(m[1]) : listPage();
  page.catch(() => say(t('pub.err.general'), true));
}

root.addEventListener('click', (e) => {
  if (!e.target.closest('[data-lang]')) return;
  S.lang = S.lang === 'en' ? 'bn' : 'en';
  localStorage.setItem('biblion.public.lang', S.lang);
  route();
});
window.addEventListener('hashchange', route);
route();
