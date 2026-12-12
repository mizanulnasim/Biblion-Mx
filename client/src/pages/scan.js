// Reading codes with the phone's back camera, where the browser can
// (BarcodeDetector: Chrome on Android; not Safari on an iPhone, where the
// title is typed). Loaded only when asked for: a book's ISBN barcode where
// a title is picked (sales, deliveries, stock count, customer orders), the
// gate's ticket QR codes, and this page, which opens the title scanned.

import { html, on, render } from '../ui/html.js';
import { adds } from '../ui/icons.js';
import { formDialog } from '../ui/dialog.js';
import { emptyState, errorBox } from '../ui/feedback.js';
import { errorText } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { t } from '../core/i18n.js';
import { read } from '../core/api.js';
import { can } from '../core/state.js';
import { pageAt } from '../core/pages.js';

const LOOK_MS = 250;
// A book's barcode: its ISBN as EAN-13 (older ones EAN-8 or UPC-A).
const BOOK_CODES = ['ean_13', 'ean_8', 'upc_a'];

// The camera in `box`, looked at every quarter second for codes of
// `formats`; onCode(text) for each read. Resolves to stop(); rejects when
// the browser can't read codes or the camera isn't allowed.
async function camera(box, formats, onCode, label) {
  const detector = new window.BarcodeDetector({ formats });
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  render(box, html`<div class="gate-cam ${formats.includes('qr_code') ? '' : 'is-wide'}"><video muted playsinline aria-label="${label}"></video><p>${label}</p></div>`);
  const video = box.querySelector('video');
  video.srcObject = stream;
  let looking = 0;
  const stop = () => {
    clearInterval(looking);
    for (const track of stream.getTracks()) track.stop();
  };
  try {
    await video.play();
  } catch (err) {
    stop();
    throw err;
  }
  let busy = false;
  looking = setInterval(async () => {
    if (busy || document.hidden) return;
    busy = true;
    const codes = await detector.detect(video).catch(() => []);
    busy = false;
    if (codes.length) onCode(codes[0].rawValue);
  }, LOOK_MS);
  return stop;
}

// An ISBN as its 13 digits (a 10-digit one turned into its 978 form).
function isbn13(text) {
  const raw = String(text || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  if (raw.length !== 10) return raw;
  const body = `978${raw.slice(0, 9)}`;
  const sum = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

const bookOf = (books, code) => books.find((b) => b.isbn && isbn13(b.isbn) === isbn13(code)) || null;

// Scans one book's barcode in a dialog: onBook(book, boot) with the title
// it is. A barcode no title has is said so; someone who keeps the book
// list may add it as a new title with its ISBN, and it is picked (boot is
// then read again, with it).
async function pickBook(boot, onBook) {
  const dialog = formDialog(t('scan.title'), html`<div data-slot="camera"></div><div data-slot="found" role="status" aria-live="polite"></div>`);
  const found = dialog.querySelector('[data-slot="found"]');
  let stop = null;
  let last = '';
  dialog.addEventListener('close', () => stop && stop());
  const unknown = (code) => render(found, html`<p class="notice notice-warn">${t('scan.unknown', { isbn: code })}</p>
    ${can('books.catalog') ? html`<div class="form-actions"><button type="button" class="btn btn-primary" data-act="add" data-isbn="${code}">${adds(t('books.add'))}</button></div>` : ''}`);
  on(dialog, 'click', {
    add: (e, btn) => {
      dialog.close();
      pageAt('/books').then((page) => page.addTitle({ isbn: btn.dataset.isbn }, boot.publishers, async (reply) => {
        const fresh = (await read('books.boot')).data;
        const book = fresh.books.find((b) => b.id === reply.record_id);
        if (book) onBook(book, fresh);
      })).catch((err) => toast(errorText(err), 'error'));
    },
  });
  try {
    stop = await camera(dialog.querySelector('[data-slot="camera"]'), BOOK_CODES, (code) => {
      if (code === last) return;
      last = code;
      const book = bookOf(boot.books, code);
      if (!book) return unknown(code);
      dialog.close();
      return onBook(book, boot);
    }, t('scan.frame'));
    if (!dialog.open) stop();
  } catch {
    render(dialog.querySelector('[data-slot="camera"]'), html`<p class="notice">${t('scan.no_camera')}</p>`);
  }
}

export const scanPage = {
  path: '/scan',
  title: 'nav.scan',
  perm: 'books.view',
  camera,
  pickBook,
  // A title found by its barcode opens as on Books.
  mount(el) {
    let stop = null;
    let gone = false;
    const open = (book, boot) => pageAt('/books').then((page) => page.open(book, boot.publishers, () => {})).catch((err) => toast(errorText(err), 'error'));
    render(el, html`<section class="panel"><h2 class="section-title">${t('nav.scan')}</h2><div data-slot="camera" aria-busy="true"></div><div data-slot="found" role="status" aria-live="polite"></div></section>`);
    (async () => {
      const box = el.querySelector('[data-slot="camera"]');
      box.removeAttribute('aria-busy');
      if (!('BarcodeDetector' in window)) return render(box, emptyState(t('scan.cannot')));
      let boot = null;
      try {
        boot = (await read('books.boot')).data;
      } catch (err) {
        return render(box, errorBox(errorText(err), true));
      }
      let last = '';
      try {
        stop = await camera(box, BOOK_CODES, (code) => {
          if (code === last || document.querySelector('dialog[open]')) return;
          last = code;
          const book = bookOf(boot.books, code);
          if (book) open(book, boot);
          else render(el.querySelector('[data-slot="found"]'), html`<p class="notice notice-warn">${t('scan.unknown', { isbn: code })}</p>`);
        }, t('scan.frame'));
        if (gone) stop();
      } catch {
        render(box, html`<p class="notice">${t('scan.no_camera')}</p>`);
      }
      return null;
    })();
    return () => {
      gone = true;
      if (stop) stop();
    };
  },
};
