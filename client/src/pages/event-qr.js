// QR codes for the customer event pages (owner's request): a customer scans
// it with their own phone, opens the event's page (or the list of events)
// and books and pays there themselves. Shown large on screen for a customer
// at the counter to scan, and printed as an A4 poster in Biblion's look (the
// event's picture, the event, the code, how to book). The codes come from
// the app's own QR maker (shared/lib/qr.js).

import { html } from '../ui/html.js';
import { formDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { errorText } from '../ui/form.js';
import { t, localDigits, ownWords } from '../core/i18n.js';
import { dateShort, money } from '../core/format.js';
import { read } from '../core/api.js';
import { getState } from '../core/state.js';
import { A4, pdfPages } from '../ui/files.js';
import { brandReady, imageOf, sheet } from '../ui/brand-print.js';
import { qrMatrix } from '../../../shared/lib/qr.js';

// The code as a drawing: one path of dark squares, with the white margin
// (4 modules) a reader needs around it.
function qrSvg(text) {
  const m = qrMatrix(text);
  const size = m.length + 8;
  let d = '';
  m.forEach((row, r) => row.forEach((on, c) => {
    if (on) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  }));
  return html`<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${t('qr.label')}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="white"/><path d="${d}"/></svg>`;
}

// The poster, on A4 at 150 dpi, laid out in points.
const PX = { w: 1240, h: 1754 };
const W = A4.w;

function picture(p, photo, logo) {
  const { ctx, B, k } = p;
  const h = 300;
  if (photo) {
    // Filled and cropped to fit, never stretched.
    const scale = Math.max((W * k) / photo.width, (h * k) / photo.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W * k, h * k);
    ctx.clip();
    ctx.drawImage(photo, (W * k - photo.width * scale) / 2, (h * k - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
    ctx.restore();
    return h;
  }
  ctx.fillStyle = B.tint;
  ctx.fillRect(0, 0, W * k, 170 * k);
  p.image(logo, (W - 90) / 2, 26, 90);
  return 170;
}

async function poster({ link, type, title, lines, scan, photo, colour, paid }) {
  const art = await brandReady();
  const shop = getState().meta.shop;
  const p = sheet(PX.w, PX.h, W, colour);
  const { ctx, B, k } = p;
  const pad = 56;
  let y = picture(p, photo, art.logo) + 44;
  if (type) {
    p.text(type.toUpperCase(), W / 2, y, { family: B.label, size: 16, colour: B.sage, width: W - 2 * pad });
    y += 40;
  }
  y += (p.wrap(title.toUpperCase(), W / 2, y, 40, { family: B.label, size: 40, width: W - 2 * pad, min: 22 }) - 1) * 40;
  for (const [i, line] of lines.entries()) {
    y += i ? 22 : 30;
    p.text(line, W / 2, y, { size: i ? 15 : 17, weight: i ? 400 : 600, colour: i ? B.muted : B.ink, width: W - 2 * pad });
  }
  // The code, its modules on whole pixels so it prints sharp.
  const m = qrMatrix(link);
  const modulePx = Math.floor((210 * k) / (m.length + 8));
  const sidePx = modulePx * (m.length + 8);
  const left = Math.round((W * k - sidePx) / 2);
  const top = Math.round((y + 24) * k);
  ctx.fillStyle = B.paper;
  ctx.fillRect(left, top, sidePx, sidePx);
  ctx.fillStyle = B.ink;
  m.forEach((row, r) => row.forEach((on, c) => {
    if (on) ctx.fillRect(left + (c + 4) * modulePx, top + (r + 4) * modulePx, modulePx, modulePx);
  }));
  y = (top + sidePx) / k + 26;
  p.text(scan, W / 2, y, { family: B.label, size: 22, colour: B.sage, width: W - 2 * pad });
  // How to pay, and that tickets aren't refunded: only for an event with a price.
  if (paid) {
    p.text(t('qr.pay'), W / 2, y + 24, { size: 14, colour: B.muted, width: W - 2 * pad });
    p.text(t('tkt.no_refund'), W / 2, y + 42, { size: 12, colour: B.muted, width: W - 2 * pad });
  }
  p.text(link, W / 2, y + (paid ? 60 : 24), { size: 10, colour: B.muted, width: W - 2 * pad, min: 6 });
  // Biblion at the foot, with the leaves.
  p.dots(pad, A4.h - 70, W - pad, A4.h - 70, B.dots);
  p.image(art.logo, pad, A4.h - 60, 30);
  p.text([ownWords(shop, 'address'), shop.phone].filter(Boolean).join(' · '), pad + 42, A4.h - 38, { size: 10, colour: B.muted, align: 'left', width: W - 2 * pad - 42 });
  const im = await p.jpeg();
  return pdfPages([{ images: [{ ...im, x: 0, y: 0, w: A4.w, h: A4.h }] }]);
}

// The QR dialog: the code large for a customer to scan, the link, and the
// poster to print. what: { link, title, type, date, start, end, venue,
// photo_id, price } for one event (its price, or that it is free, is on
// the poster), or { link, all: true } for the list.
export function showQr(what, publicOff) {
  const title = what.all ? t('qr.all_title') : what.title;
  const when = what.all ? [t('qr.all_line')]
    : [dateShort(what.date, true), [`${localDigits(what.start)}–${localDigits(what.end)}`, what.venue].filter(Boolean).join(' · '), what.price ? t('qr.price', { amount: money(what.price) }) : t('sev.free')];
  const scan = t(what.all ? 'qr.scan_all' : 'qr.scan');
  const dialog = formDialog(t('qr.title'), html`<div class="qr-box">
    ${publicOff ? html`<p class="notice notice-warn">${t('qr.public_off')}</p>` : ''}
    ${qrSvg(what.link)}
    <p class="qr-scan">${scan}</p>
    <p class="muted">${title}<br>${when.join(' · ')}</p>
    <p class="help">${t('qr.help')}</p>
    <div class="form-actions"><button type="button" class="btn btn-primary" data-act="poster">${t('qr.poster')}</button>
      <button type="button" class="btn" data-act="copy">${t('sev.copy_link')}</button></div></div>`);
  dialog.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'copy') {
      await navigator.clipboard.writeText(what.link).then(() => toast(t('sev.link_copied'))).catch(() => toast(what.link));
      return;
    }
    act.setAttribute('aria-busy', 'true');
    try {
      const photo = what.photo_id ? await read('files.get', { id: what.photo_id }).then(({ data }) => imageOf(data.mime, data.data)).catch(() => null) : null;
      const bytes = await poster({ link: what.link, type: what.all ? '' : what.type, title, lines: when, scan, photo, colour: what.colour, paid: Boolean(what.price) });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      a.download = what.all ? 'events-qr.pdf' : `qr-${what.title}.pdf`;
      a.click();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      act.removeAttribute('aria-busy');
    }
  });
}
