// The public events pages (no sign-in): upcoming events, and one event's
// page where a customer registers and sees how to pay (bKash, bank, or at
// the shop). Its own small script, so customers don't download the staff
// app. Text comes from the build (pub.* messages, English and Bangla).

import { formatMessage } from '../../../shared/lib/messages.js';

const STRINGS = window.BIBLION_PUBLIC || { en: {}, bn: {} };
let lang = localStorage.getItem('biblion.public.lang') || (navigator.language.startsWith('bn') ? 'bn' : 'en');
const t = (id, params = {}) => formatMessage(lang, STRINGS[lang][id] || id, params);
const root = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['pub.mon.jan', 'pub.mon.feb', 'pub.mon.mar', 'pub.mon.apr', 'pub.mon.may', 'pub.mon.jun', 'pub.mon.jul', 'pub.mon.aug', 'pub.mon.sep', 'pub.mon.oct', 'pub.mon.nov', 'pub.mon.dec'];
const WEEKDAYS = ['pub.wd.sun', 'pub.wd.mon', 'pub.wd.tue', 'pub.wd.wed', 'pub.wd.thu', 'pub.wd.fri', 'pub.wd.sat'];
const METHOD = { bkash: 'pub.method.bkash', bank: 'pub.method.bank', shop: 'pub.method.shop' };
const STATUS = { pending: 'pub.status.pending', pay_at_shop: 'pub.status.pay_at_shop', free: 'pub.status.free' };
// The server's reasons a registration can't be taken, in the customer's words.
const ERRORS = {
  'val.mobile': 'pub.err.mobile', 'val.required': 'pub.err.required', 'val.seats_left': 'pub.err.seats_left', 'val.cant_register': 'pub.err.cant_register',
  'val.event_closed': 'pub.err.closed', 'val.max': 'pub.err.max', 'val.email': 'pub.err.email',
};
const day = (date) => {
  const d = new Date(`${date}T00:00:00Z`);
  return t('pub.date', { wd: t(WEEKDAYS[d.getUTCDay()]), day: d.getUTCDate(), mon: t(MONTHS[d.getUTCMonth()]), year: d.getUTCFullYear() });
};
// Sold out, or how many places are left once only a few are.
const places = (e) => (e.sold_out ? ` · <strong>${t('pub.full')}</strong>` : e.left !== null ? ` · ${t('pub.left', { count: e.left })}` : '');
const price = (n) => (n ? t('pub.price', { amount: n }) : t('pub.free'));

async function call(action, payload = {}, write = false) {
  const body = { action, payload, contract: 1, client_now: new Date().toISOString(), ...(write ? { op_id: crypto.randomUUID() } : {}) };
  const res = await fetch(window.BIBLION_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const reply = await res.json();
  if (!reply.ok) throw reply.error;
  return reply.data;
}

function frame(inner) {
  root.innerHTML = `<header class="pub-head"><a href="#/" class="pub-brand"><img src="assets/biblion-logo.png" alt="" class="pub-logo"> Biblion</a>
    <button type="button" class="btn btn-small" data-lang>${lang === 'en' ? 'বাংলা' : 'English'}</button></header><main class="pub-main">${inner}</main>`;
  document.documentElement.lang = lang;
  document.body.classList.toggle('bn', lang === 'bn');
}

// Each event's photo, loaded after the page shows.
async function photos() {
  for (const img of root.querySelectorAll('img[data-photo]')) {
    try {
      const p = await call('public.photo', { id: img.dataset.photo });
      img.src = `data:${p.mime};base64,${p.data}`;
      img.hidden = false;
    } catch (err) {
      img.remove();
    }
  }
}

function card(e) {
  return `<a class="pub-card" href="#/e/${esc(e.id)}">${e.photo ? `<img data-photo="${esc(e.id)}" alt="" hidden class="pub-photo">` : ''}
    <div class="pub-card-body"><span class="muted">${esc(e.type)}</span><h2>${esc(e.title)}</h2>
    <p>${day(e.date)} · ${esc(e.start)}–${esc(e.end)}${e.venue ? ` · ${esc(e.venue)}` : ''}</p>
    <p><strong>${price(e.price)}</strong>${places(e)}</p></div></a>`;
}

async function listPage() {
  frame(`<p class="muted">${t('pub.loading')}</p>`);
  const d = await call('public.events');
  if (!d.open) return frame(`<p>${t('pub.closed')}</p>`);
  frame(`<h1>${t('pub.title', { shop: esc(d.shop) })}</h1>${d.items.length ? `<div class="pub-cards">${d.items.map(card).join('')}</div>` : `<p>${t('pub.none')}</p>`}`);
  return photos();
}

// How to pay by the chosen way, step by step.
function steps(method, pay, amount) {
  if (method === 'bkash') {
    return `<ol class="pub-steps"><li>${t('pub.bkash.payment')}</li><li>${t('pub.bkash.merchant_no', { number: esc(pay.bkash.number) })}</li>
      <li>${t('pub.amount', { amount })}</li><li>${t('pub.bkash.reference')}</li><li>${t('pub.txn_step')}</li></ol>`;
  }
  if (method === 'bank') {
    const b = pay.bank;
    return `<dl class="pub-bank"><dt>${t('pub.bank.bank')}</dt><dd>${esc(b.bank)}</dd><dt>${t('pub.bank.name')}</dt><dd>${esc(b.name)}</dd>
      <dt>${t('pub.bank.number')}</dt><dd>${esc(b.number)}</dd>${b.branch ? `<dt>${t('pub.bank.branch')}</dt><dd>${esc(b.branch)}</dd>` : ''}${b.routing ? `<dt>${t('pub.bank.routing')}</dt><dd>${esc(b.routing)}</dd>` : ''}</dl>
      <ol class="pub-steps"><li>${t('pub.amount', { amount })}</li><li>${t('pub.bank.reference')}</li><li>${t('pub.txn_step')}</li></ol>`;
  }
  return `<p>${t('pub.shop_steps', { shop: esc(pay.shop.name), address: esc(pay.shop.address) })}</p>`;
}

async function eventPage(id) {
  frame(`<p class="muted">${t('pub.loading')}</p>`);
  let d;
  try {
    d = await call('public.event', { id });
  } catch (err) {
    return frame(`<p>${t('pub.not_found')}</p><p><a href="#/">${t('pub.back')}</a></p>`);
  }
  const e = d.event;
  const methods = e.price ? [d.pay.bkash && 'bkash', d.pay.bank && 'bank', 'shop'].filter(Boolean) : [];
  const full = e.sold_out;
  frame(`<p><a href="#/">${t('pub.back')}</a></p>
    <article class="pub-event">${e.photo ? `<img data-photo="${esc(e.id)}" alt="" hidden class="pub-photo">` : ''}
      <span class="muted">${esc(e.type)}</span><h1>${esc(e.title)}</h1>
      <p><strong>${day(e.date)} · ${esc(e.start)}–${esc(e.end)}</strong>${e.venue ? ` · ${esc(e.venue)}` : ''}</p>
      <p><strong>${price(e.price)}</strong>${places(e)}</p>
      ${full ? `<p class="pub-done">${t('pub.sold_out_note')}</p>` : ''}
      ${e.description ? `<p class="pub-desc">${esc(e.description).replace(/\n/g, '<br>')}</p>` : ''}</article>
    ${full ? '' : `<form class="pub-form" novalidate>
      <h2>${t('pub.register')}</h2>
      <label>${t('pub.name')}<input name="name" required maxlength="80" autocomplete="name"></label>
      <label>${t('pub.phone')}<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX"></label>
      <label>${t('pub.email_required')}<input name="email" type="email" required autocomplete="email"></label>
      <label>${t('pub.seats')}<input name="seats" inputmode="numeric" value="1"></label>
      <label class="pub-hidden" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      ${methods.length ? `<fieldset><legend>${t('pub.how_pay')}</legend>${methods.map((m, i) => `<label class="pub-radio"><input type="radio" name="method" value="${m}" ${i ? '' : 'checked'}> ${t(METHOD[m])}</label>`).join('')}</fieldset>
        <div class="pub-steps-slot"></div>
        <div class="pub-txn"><label>${t('pub.txn')}<input name="txn_id" maxlength="40" autocomplete="off"></label>
          <label>${t('pub.payer')}<input name="payer" inputmode="tel" maxlength="20"></label></div>` : ''}
      <p class="pub-error" role="alert"></p>
      <button type="submit" class="btn btn-primary">${t('pub.submit')}</button></form>`}`);
  const form = root.querySelector('form');
  if (form) {
    const amount = () => e.price * (Number(form.elements.seats.value) || 1);
    const showSteps = () => {
      const m = form.elements.method ? form.elements.method.value : '';
      if (!m) return;
      root.querySelector('.pub-steps-slot').innerHTML = steps(m, d.pay, amount());
      root.querySelector('.pub-txn').hidden = m === 'shop';
    };
    form.addEventListener('change', showSteps);
    showSteps();
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const r = await call('public.register', { event_id: e.id, name: v.name, phone: v.phone, email: v.email || null, lang, seats: Number(v.seats) || 1, method: v.method || null, txn_id: v.txn_id || null, payer: v.payer || null, website: v.website || null }, true);
        if (r.status !== 'saved') throw r.error;
        form.outerHTML = `<section class="pub-done"><h2>${t('pub.thanks')}</h2><p>${t('pub.your_code', { code: esc(r.data.code) })}</p><p>${t(STATUS[r.data.status], { amount: r.data.amount })}</p></section>`;
      } catch (err) {
        const field = err && err.fields && Object.values(err.fields)[0];
        const id = field && field.code === 'val.seats_left' && field.params.left === null ? 'pub.err.too_many' : (field && ERRORS[field.code]) || 'pub.err.general';
        root.querySelector('.pub-error').textContent = t(id, field ? field.params : {});
        button.disabled = false;
      }
    });
  }
  return photos();
}

// A promotional email's unsubscribe link: asks first, so a link opened by
// a mail scanner doesn't unsubscribe anyone.
async function unsubscribePage(token) {
  frame(`<section class="pub-done"><h1>${t('pub.unsub.title')}</h1><p>${t('pub.unsub.ask')}</p>
    <p class="pub-error" role="alert"></p><button type="button" class="btn btn-primary" data-unsub>${t('pub.unsub.confirm')}</button></section>`);
  root.querySelector('[data-unsub]').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try {
      const r = await call('public.unsubscribe', { token }, true);
      if (r.status !== 'saved') throw r.error;
      root.querySelector('.pub-done').innerHTML = `<h1>${t('pub.unsub.done_title')}</h1><p>${t('pub.unsub.done', { shop: esc(r.data.shop) })}</p><p><a href="#/">${t('pub.unsub.see_events')}</a></p>`;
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
