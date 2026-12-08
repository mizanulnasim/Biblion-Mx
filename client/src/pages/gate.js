// The gate on an event's day, for everyone signed in: scanning a ticket's
// QR code marks its registration as came at once and says so, green; a
// ticket that can't come in is refused, red, with why, and nothing is
// marked. Under the camera, the registrations (fetched once) to search by
// name, the end of the mobile number or the reference code, each with a
// tick. No money is shown here.
// A phone whose browser can't read QR codes itself (iPhones) uses its own
// camera app: the ticket's link opens this page, which checks it in.
// Nothing is ever shown as marked before the server says so: with no
// connection the page says that, plainly.

import { takeFromAddress } from '../core/router.js';
import { html, on, render } from '../ui/html.js';
import { emptyState, errorBox, facts } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { confirmDialog } from '../ui/dialog.js';
import { errorText } from '../ui/form.js';
import { localDigits, ownWords, t } from '../core/i18n.js';
import { ApiError, read, write } from '../core/api.js';
import { can } from '../core/state.js';
import { clock, dateShort, money, timeOf } from '../core/format.js';
import { latinDigits } from '../../../shared/lib/digits.js';
import { matcher } from '../../../shared/lib/search.js';
import { ticketParts } from '../../../shared/lib/ticket.js';

// How long a result stays before scanning goes on, and how long the same
// code held to the camera is not read again.
const SHOW_MS = 2500;
const SAME_MS = 3000;
const LOOK_MS = 250;
const WHY = { checking: 'tkt.state.checking', unpaid: 'gate.r.unpaid_why', cancelled: 'gate.r.cancelled' };

const seats = (n) => t('gate.seats', { count: n });
const dayOf = (e) => `${dateShort(e.date)}, ${clock(e.start)}`;
const eventDay = (e) => `${ownWords(e, 'title')} · ${dayOf(e)}`;

// What the server (or the connection) said about one ticket. It takes the
// camera's place for a moment: solid green with a large tick for "came",
// solid amber for a payment still being checked (send to the manager),
// solid red with a large cross and the reason for anything else.
function resultView(r) {
  const [head, who, more] = {
    came: [t('tkt.state.came'), r.name],
    undone: [t('gate.r.undone'), r.name],
    already: [t('gate.r.already'), r.name, [t('gate.r.already_at', { time: timeOf(r.came_at) }), seats(r.seats || 0)].join(' · ')],
    checking: [t('tkt.state.checking'), r.name, t('gate.r.checking')],
    unpaid: [t('gate.r.unpaid_why'), r.name, t('gate.r.unpaid')],
    door: [t('gate.r.door', { amount: money(r.due || 0) }), r.name],
    cancelled: [t('gate.r.cancelled'), r.name],
    other: [t('gate.r.other'), r.event ? ownWords(r.event, 'title') : '', r.event ? dayOf(r.event) : ''],
    unknown: [t('gate.r.unknown')],
    offline: [t('gate.r.offline')],
    error: [r.text],
  }[r.result];
  const ok = r.result === 'came';
  const wait = r.result === 'checking';
  return html`<div class="gate-result ${ok ? 'is-ok' : wait ? 'is-wait' : 'is-no'}"><span class="gate-mark" aria-hidden="true">${ok ? '✓' : wait ? '!' : '✕'}</span><strong>${head}</strong>
    ${who ? html`<span class="gate-who">${who}</span>` : ''}${ok && r.seats ? html`<span class="gate-chip">${seats(r.seats)}</span>` : ''}${more ? html`<small>${more}</small>` : ''}</div>`;
}

// The registrations that match what is typed: a name, the reference code,
// or a mobile number by its last four digits (all the gate is given).
function found(rows, typed) {
  const match = matcher(latinDigits(typed).replace(/(\d)[-\s](?=\d)/g, '$1').replace(/(^|\s)\d+(\d{4})(?=\s|$)/g, '$1$2'));
  return match ? rows.filter((r) => match(`${r.name} ${r.code} ${r.phone4}`)) : rows;
}

function rowView(r) {
  // What can't come in says why, in red, and is dimmed; tapping its tick gives the full answer, and marks nothing.
  const why = r.state === 'door' ? t('tkt.state.door', { amount: r.due }) : WHY[r.state] ? t(WHY[r.state]) : '';
  return html`<li class="${why ? 'is-dim' : ''}"><span><strong>${r.name}</strong><small class="pairs"><span>${seats(r.seats)}</span><span>${t('sev.code_line', { code: r.code })}</span><span>${t('gate.phone_ends', { digits: r.phone4 })}</span>${r.came && r.came_at ? html`<span>${t('gate.came_at', { time: timeOf(r.came_at) })}</span>` : ''}</small>
    ${why ? html`<small class="gate-why${r.state === 'checking' ? ' is-wait' : ''}">${why}</small>` : ''}</span>
    ${r.state === 'cancelled' ? '' : html`<button type="button" class="gate-tick" data-act="tick" data-id="${r.id}" aria-pressed="${r.came ? 'true' : 'false'}" aria-label="${t('gate.tick', { name: r.name })}">✓</button>`}</li>`;
}

export const gatePage = {
  path: '/gate',
  title: 'nav.gate',
  mount(el, { query }) {
    let event = null;
    let rows = [];
    let typed = '';
    let stream = null;
    let looking = 0;
    let hideTimer = 0;
    // While a result shows the camera reads nothing; while a ticket is
    // with the server nothing else is sent.
    let showing = false;
    let sending = false;
    let shown = null;
    let last = { text: '', at: 0 };
    let gone = false;

    const slot = (name) => el.querySelector(`[data-slot="${name}"]`);
    // How many came of how many seats, large beside the title, and under both a thin line that fills.
    const drawCount = () => render(slot('count'), html`<p class="gate-count"><strong>${localDigits(`${event.came} / ${event.of}`)}</strong> ${t('gate.count')}</p><progress class="gate-bar" max="${event.of || 1}" value="${event.came}"></progress>`);
    const drawRows = () => {
      const list = found(rows, typed);
      render(slot('rows'), list.length ? html`<ul class="gate-rows">${list.map(rowView)}</ul>` : emptyState(t(rows.length ? 'list.no_match' : 'sev.no_registrations')));
    };

    // A result: shown, felt, and after a moment cleared so scanning goes on
    // (one from a ticket's own link stays).
    function show(r, stay = false) {
      clearTimeout(hideTimer);
      shown = r;
      render(slot('result'), resultView(r));
      if (navigator.vibrate) navigator.vibrate(r.result === 'came' ? 80 : [60, 60, 60]);
      showing = !stay;
      if (!stay) {
        hideTimer = setTimeout(() => {
          showing = false;
          if (!gone) render(slot('result'), '');
        }, SHOW_MS);
      }
    }

    // The server's word on one ticket: the count and its row follow it.
    function taken(d) {
      if (d.event && event && d.event.id === event.id && d.result !== 'other') {
        event = { ...event, came: d.event.came, of: d.event.of };
        drawCount();
      }
      const row = rows.find((r) => r.id === d.id);
      if (row && (d.result === 'came' || d.result === 'undone' || d.result === 'already')) {
        row.came = d.result !== 'undone';
        row.came_at = d.came_at;
        drawRows();
      }
    }

    // Sends one check or tick; whatever comes back is shown. Nothing is
    // marked on this screen unless the server marked it.
    async function send(action, payload, stay = false, refused = '') {
      sending = true;
      try {
        const reply = await write(action, payload);
        sending = false;
        if (gone) return null;
        if (reply.status !== 'saved') throw new ApiError(reply.error.code, reply.error.params);
        taken(reply.data);
        show(reply.data, stay);
        return reply.data;
      } catch (err) {
        sending = false;
        if (gone) return null;
        const offline = err instanceof ApiError && err.code === 'NETWORK';
        show(offline ? { result: 'offline' } : { result: 'error', text: refused && err.code === 'FORBIDDEN' ? refused : errorText(err) }, stay);
        return null;
      }
    }

    // What the camera read: a ticket's link goes to the server; anything
    // else is no ticket. The same code held up is read once.
    function scanned(text) {
      const now = Date.now();
      if (sending || showing || (text === last.text && now - last.at < SAME_MS)) return;
      last = { text, at: now };
      const ticket = ticketParts(text);
      if (ticket) send('gate.check', { event_id: event.id, t: ticket.token });
      else show({ result: 'unknown' });
    }

    function stopCamera() {
      clearInterval(looking);
      if (stream) for (const track of stream.getTracks()) track.stop();
      stream = null;
    }

    // The camera, where the browser can read QR codes; else the phone's own.
    async function startCamera() {
      const box = slot('camera');
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return render(box, html`<p class="notice">${t('gate.phone_camera')}</p>`);
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (gone) return stopCamera();
        render(box, html`<div class="gate-cam"><video muted playsinline aria-label="${t('gate.frame')}"></video><p>${t('gate.frame')}</p></div>`);
        const video = box.querySelector('video');
        video.srcObject = stream;
        await video.play();
        looking = setInterval(async () => {
          if (sending || showing || document.hidden) return;
          const codes = await detector.detect(video).catch(() => []);
          if (codes.length) scanned(codes[0].rawValue);
        }, LOOK_MS);
      } catch {
        stopCamera();
        render(box, html`<p class="notice">${t('gate.no_camera')}</p>`);
      }
      return null;
    }

    const eventLinks = (list) => html`<ul class="home-lines">${list.map((e) => html`<li><a href="#/gate?event=${e.id}">${eventDay(e)}</a></li>`)}</ul>`;

    // No event open: today's to choose from; for those who run events,
    // earlier ones too.
    function drawPicker(data) {
      render(el, html`<div class="gate-stage" data-slot="result" role="status" aria-live="assertive"></div>
        <section class="panel"><h2 class="section-title">${t('gate.pick')}</h2>
          ${data.today.length ? eventLinks(data.today) : emptyState(t('gate.none_today'))}
          ${data.others.length ? html`<h3 class="section-title">${t('gate.other_days')}</h3>${eventLinks(data.others)}` : ''}</section>`);
    }

    function drawGate(data) {
      event = data.event;
      rows = data.rows;
      const more = data.today.length > 1 || data.others.length;
      // An open gate takes the whole screen (owner's choice, 3 Dec 2026):
      // the app's bars and menus are put away, and Close brings them back.
      document.body.classList.add('at-gate');
      render(el, html`<p class="alert" data-slot="offline" ${navigator.onLine ? 'hidden' : ''}>${t('gate.offline')}</p>
        <div class="gate-head"><h2 class="section-title">${ownWords(event, 'title')}</h2>
          <a class="icon-btn" href="#${can('events.manage') ? `/shop-event?id=${event.id}` : '/'}" aria-label="${t('common.close')}" title="${t('common.close')}">${icon('close')}</a>
          <small class="muted">${facts(`${t('nav.gate')} · ${dayOf(event)}`)}${event.with ? html`<br>${ownWords(event, 'with')}` : ''}</small><div data-slot="count"></div></div>
        <div class="gate-stage"><div data-slot="camera"></div><div data-slot="result" role="status" aria-live="assertive"></div></div>
        <label class="search"><span class="visually-hidden">${t('gate.search')}</span><input type="search" placeholder="${t('gate.search')}" autocomplete="off" data-role="find"></label>
        <div data-slot="rows"></div>
        <p class="links">${more ? html`<a href="#/gate?pick=1">${t('gate.change')}</a>` : ''}
          ${can('events.manage') ? html`<a href="#/shop-event?id=${event.id}&tab=regs">${t('sev.registrations')}</a>` : ''}</p>`);
      drawCount();
      drawRows();
      startCamera();
    }

    async function load() {
      // Opened from a ticket's own link: checked in first, then its gate.
      const [token] = takeFromAddress('t');
      render(el, html`<div class="gate-stage" data-slot="result" role="status" aria-live="assertive"></div><div aria-busy="true"></div>`);
      const first = token ? await send('gate.check', { t: token }, true) : null;
      const wanted = first && first.result !== 'other' && first.event ? first.event.id : query.event;
      try {
        const { data } = await read('gate.list', wanted ? { event_id: wanted } : {});
        if (gone) return;
        if (data.event && !query.pick) drawGate(data);
        else drawPicker(data);
      } catch (err) {
        if (gone) return;
        render(el, html`<div class="gate-stage" data-slot="result" role="status"></div>${errorBox(errorText(err), true)}`);
      }
      // The pages drawn since took the result's place: it is put back.
      if (token && shown && !gone) render(slot('result'), resultView(shown));
    }

    const off = on(el, 'click', {
      tick: async (ev, btn) => {
        if (sending) return;
        const row = rows.find((r) => r.id === btn.dataset.id);
        // A second tap takes the tick back, after asking.
        if (row.came && !(await confirmDialog({ title: t('gate.undo_title'), body: t('gate.undo_body', { name: row.name }), ok: t('gate.undo'), tone: 'danger' }))) return;
        btn.disabled = true;
        await send('gate.came', { id: row.id, came: !row.came }, false, t('gate.undo_no'));
        if (btn.isConnected) btn.disabled = false;
      },
    });
    const onInput = (ev) => {
      if (ev.target.dataset.role !== 'find') return;
      typed = ev.target.value;
      drawRows();
    };
    const onLine = () => {
      const line = slot('offline');
      if (line) line.hidden = navigator.onLine;
    };
    el.addEventListener('input', onInput);
    window.addEventListener('online', onLine);
    window.addEventListener('offline', onLine);
    load();
    return () => {
      gone = true;
      document.body.classList.remove('at-gate');
      off();
      stopCamera();
      clearTimeout(hideTimer);
      el.removeEventListener('input', onInput);
      window.removeEventListener('online', onLine);
      window.removeEventListener('offline', onLine);
    };
  },
};
