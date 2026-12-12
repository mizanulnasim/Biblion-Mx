// What an event prints and shares (owner's choice, 4 Dec 2026): its QR code
// large on the screen for a customer at the counter to scan, the QR poster
// (A4), the picture for sharing (square and tall) and, for those who run
// events, its paper tickets: an A4 PDF, five strips of 190 × 55 mm to a
// sheet with cutting marks, every ticket of the event in one file (a
// payment still to check is not a ticket and is left out). Opened without
// an event, it is the code and the poster of the page of all events.
// An event's co-hosts' logos are drawn on each piece. The emails' title
// band is drawn here too, for the event's own page to send (`band`).
//
// The tickets' file stays small: each sheet is one picture of its writing
// and codes in a few flat colours, packed without loss, and the event's
// picture is kept once for the whole file.

import { html, on, render } from '../ui/html.js';
import { errorBox } from '../ui/feedback.js';
import { errorText, whileBusy } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { ownWords, t } from '../core/i18n.js';
import { read, write } from '../core/api.js';
import { getState } from '../core/state.js';
import { A4, pdfPages, toBase64 } from '../ui/files.js';
import { brandReady, imageOf, sheet } from '../ui/brand-print.js';
import { mailBand, qrPoster, sharePicture, stripPicture, ticketStrip } from '../ui/event-art.js';
import { qrMatrix } from '../../../shared/lib/qr.js';
import { SHEET, sheetCount, sheetMarks, stripAt } from '../../../shared/lib/ticket-sheet.js';
import { publicLink } from './event-common.js';

const MM = 72 / 25.4;
// The sheets' writing, in dots to the inch: ten to the millimetre, so a
// square of the QR code is a whole number of dots and 80 tickets stay near 2 MB.
const DPI = 254;

// The code as a drawing: one path of dark squares, with the white margin a
// reader needs around it.
function qrSvg(text) {
  const m = qrMatrix(text);
  const size = m.length + 8;
  let d = '';
  m.forEach((row, r) => row.forEach((dark, c) => {
    if (dark) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  }));
  return html`<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${t('qr.label')}" shape-rendering="crispEdges"><rect class="qr-light" width="${size}" height="${size}"/><path class="qr-dark" d="${d}"/></svg>`;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const pngOf = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

// A sheet's canvas as a PDF picture in at most 256 flat colours (each
// rounded to 16 steps of red, green and blue), packed without loss.
async function flat(canvas) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const keys = new Uint16Array(data.length / 4);
  const count = new Uint32Array(4096);
  const step = (v) => Math.min(15, (v + 8) >> 4);
  for (let i = 0; i < keys.length; i += 1) {
    keys[i] = (step(data[4 * i]) << 8) | (step(data[4 * i + 1]) << 4) | step(data[4 * i + 2]);
    count[keys[i]] += 1;
  }
  // The colours most used keep their place; a rarer one takes the nearest of them.
  const used = [...count.keys()].filter((key) => count[key]).sort((a, b) => count[b] - count[a]);
  const kept = used.slice(0, 256);
  const parts = (key) => [key >> 8, (key >> 4) & 15, key & 15];
  const index = new Uint8Array(4096);
  kept.forEach((key, i) => { index[key] = i; });
  for (const key of used.slice(256)) {
    const [r, g, b] = parts(key);
    let best = 0;
    let far = Infinity;
    kept.forEach((other, i) => {
      const [x, y, z] = parts(other);
      const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2;
      if (d < far) [far, best] = [d, i];
    });
    index[key] = best;
  }
  const out = new Uint8Array(keys.length);
  for (let i = 0; i < keys.length; i += 1) out[i] = index[keys[i]];
  const palette = kept.flatMap(parts).map((v) => (v * 17).toString(16).padStart(2, '0')).join('');
  const packed = await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
  return { bytes: new Uint8Array(packed), width: canvas.width, height: canvas.height, kind: `/ColorSpace [/Indexed /DeviceRGB ${kept.length - 1} <${palette}>] /BitsPerComponent 8 /Filter /FlateDecode` };
}

// The paper tickets of these registrations (their ticket facts) as a PDF.
async function ticketsPdf(tickets, photo, logo, logos) {
  const pictures = {};
  const pages = [];
  for (let n = 0; n < sheetCount(tickets.length); n += 1) {
    const mine = tickets.slice(n * SHEET.per, (n + 1) * SHEET.per);
    const p = sheet(Math.round((SHEET.w * DPI) / 25.4), Math.round((SHEET.h * DPI) / 25.4), SHEET.w);
    const images = [];
    for (const [i, f] of mine.entries()) {
      const at = stripAt(i);
      ticketStrip(p, f, at.x, at.y, Boolean(photo), logo, logos);
      // The event's picture: one for the file (one more where a ticket is in the other language).
      pictures[f.lang] = pictures[f.lang] || await stripPicture(f, photo).jpeg();
      images.push({ ...pictures[f.lang], x: (at.x + SHEET.safe) * MM, y: A4.h - (at.y + SHEET.safe + 32) * MM, w: 48 * MM, h: 32 * MM });
    }
    pages.push({
      images: [{ ...await flat(p.c), x: 0, y: 0, w: A4.w, h: A4.h }, ...images],
      lines: sheetMarks(mine.length).map(([x1, y1, x2, y2]) => [x1 * MM, A4.h - y1 * MM, x2 * MM, A4.h - y2 * MM]),
    });
  }
  return pdfPages(pages);
}

export const eventPrintPage = {
  path: '/event-print',
  title: 'nav.event_print',
  // The emails' title band of an event (band: its words in English and
  // Bangla, and their key), drawn in both languages and sent to be kept.
  async band(id, band) {
    await brandReady(JSON.stringify(band));
    const drawn = async (lang) => toBase64((await mailBand(band[lang]).jpeg()).bytes);
    return write('shop_events.band', { id, key: band.key, en: await drawn('en'), bn: await drawn('bn') });
  },
  mount(el, { query }) {
    const shop = getState().meta.shop;
    const link = publicLink(query.id);
    let d = null;
    let lang = getState().lang === 'bn' ? 'bn' : 'en';
    let photo = null;
    let logos = [];
    // The words of the poster: the event's, or those of the page of all events.
    const words = () => (d ? d[lang] : { title: t('qr.all_title'), line: t('qr.all_line'), scan: t('qr.scan_all') });
    const art = async (sample) => {
      photo = photo || (d && d.photo_id ? await read('files.get', { id: d.photo_id }).then(({ data }) => imageOf(data.mime, data.data)).catch(() => null) : null);
      if (d && !logos.length) logos = await Promise.all(d.logos.map((x) => (x ? imageOf(x.mime, x.data).catch(() => null) : null)));
      return brandReady(sample);
    };
    const name = () => (d ? d.title : 'events').replace(/[^\p{L}\p{N}]+/gu, '-');
    const draw = () => render(el, html`<section class="card qr-box">
      ${d ? html`<p><a href="#/shop-event?id=${d.id}">← ${d.title}</a></p>` : ''}
      ${d && !d.public_open ? html`<p class="notice notice-warn">${t('qr.public_off')}</p>` : ''}
      ${qrSvg(link)}
      <p class="qr-scan">${t(d ? 'qr.scan' : 'qr.scan_all')}</p>
      <p class="help">${t('qr.help')}</p>
      ${d ? html`<p class="form-actions">${['en', 'bn'].map((l) => html`<button type="button" class="btn btn-small" data-act="lang" data-lang="${l}" aria-pressed="${l === lang}">${t(l === 'en' ? 'evp.lang.en' : 'evp.lang.bn')}</button>`)}</p>` : ''}
      <div class="form-actions"><button type="button" class="btn btn-primary" data-act="poster">${t('qr.poster')}</button>
        ${d ? html`<button type="button" class="btn" data-act="picture">${t('evp.picture')}</button><button type="button" class="btn" data-act="picture" data-tall="1">${t('evp.picture_tall')}</button>` : ''}
        <button type="button" class="btn" data-act="copy">${t('sev.copy_link')}</button></div>
      ${d && d.tickets.length ? html`<h2 class="section-title">${t('tkt.print_all')}</h2><p class="help">${t('evp.tickets', { count: d.tickets.length, sheets: sheetCount(d.tickets.length) })}</p>
        <div class="form-actions"><button type="button" class="btn" data-act="tickets">${t('tkt.print_all')}</button></div>` : ''}</section>`);
    // The tickets asked for: all of the event's, or one registration's.
    const tickets = async (btn, only) => {
      const list = d.tickets.filter((f) => !only || f.id === only);
      const { logo } = await art(JSON.stringify(list));
      download(new Blob([await ticketsPdf(list, photo, logo, logos)], { type: 'application/pdf' }), `tickets-${name()}.pdf`);
    };
    const busy = (btn, work) => whileBusy(btn, t('tkt.making'), () => work().catch((err) => toast(errorText(err), 'error')));
    const off = on(el, 'click', {
      lang: (ev, btn) => {
        lang = btn.dataset.lang;
        draw();
      },
      copy: () => navigator.clipboard.writeText(link).then(() => toast(t('sev.link_copied'))).catch(() => toast(link)),
      poster: (ev, btn) => busy(btn, async () => {
        const w = words();
        const { logo } = await art(JSON.stringify(w));
        const p = qrPoster(w, link, photo, logo, [ownWords(shop, 'address'), (shop.phone || '').replace(/ /g, '\u00a0')].filter(Boolean).join(' · '), logos);
        download(new Blob([pdfPages([{ images: [{ ...await p.jpeg(), x: 0, y: 0, w: A4.w, h: A4.h }] }])], { type: 'application/pdf' }), `poster-${name()}.pdf`);
      }),
      picture: (ev, btn) => busy(btn, async () => {
        const { logo } = await art(JSON.stringify(d[lang]));
        download(await pngOf(sharePicture(d[lang], link, Boolean(btn.dataset.tall), photo, logo, logos)), `${name()}-${btn.dataset.tall ? '1350' : '1080'}.png`);
      }),
      tickets: (ev, btn) => busy(btn, () => tickets(btn)),
    });
    if (!query.id) draw();
    else {
      render(el, html`<div aria-busy="true"></div>`);
      read('shop_events.print', { id: query.id, lang }).then(({ data }) => {
        d = data;
        draw();
        // Straight from a registration's row: that one ticket.
        if (query.ticket) return tickets(null, query.ticket);
        return null;
      }).catch((err) => render(el, errorBox(errorText(err), true)));
    }
    return off;
  },
};
