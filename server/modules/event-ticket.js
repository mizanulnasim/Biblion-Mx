// A registration's ticket: its link (the reference code and a check value
// only this server can work out), the link as a QR code, and the address
// of the customer's own page of it. The check
// comes from a secret kept in Script Properties, made on first use: without
// it a reference code alone opens nothing at the gate, so codes can't be
// tried one after another.

import { hmacSha256, getProp, setProp, utf8Bytes, uuid } from '../platform.js';
import { qrMatrix } from '../../shared/lib/qr.js';
import { ticketLink, ticketPage, ticketParts } from '../../shared/lib/ticket.js';

const SECRET = 'TICKET_SECRET';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const CHECK_LENGTH = 6;

function secret() {
  let s = getProp(SECRET);
  if (!s) {
    s = (uuid() + uuid()).replace(/-/g, '');
    setProp(SECRET, s);
  }
  return s;
}

// The check value of a reference code: six letters and digits.
function ticketCheck(code) {
  const mac = hmacSha256(utf8Bytes(code), utf8Bytes(secret()));
  return Array.from({ length: CHECK_LENGTH }, (_, i) => LETTERS[(mac[i] & 255) % LETTERS.length]).join('');
}

// What the ticket's code holds after "t=": the reference and its check.
const ticketToken = (r) => `${r.code}.${ticketCheck(r.code)}`;

// The app's address the ticket opens: the one this build was made for;
// where the build has none (the preview), the address the registration was
// made from.
function siteOf(r) {
  const built = globalThis.BIBLION_SITE || '';
  return /^https?:\/\//.test(built) ? built : r.site || '';
}

// The ONE place a registration's ticket link is made.
export const ticketLinkOf = (r) => ticketLink(siteOf(r), ticketToken(r));

// The customer's own page of the ticket: opened by the same code and check
// as the gate's link, so nothing new can be guessed.
export const ticketPageOf = (r) => ticketPage(siteOf(r), ticketToken(r));

// The ticket's QR code: its link, and the code as rows of true (dark) and
// false, for whoever draws it (an email, a page).
export function ticketQr(r) {
  const link = ticketLinkOf(r);
  return { link, matrix: qrMatrix(link) };
}

// The reference code of a scanned ticket, when its check is right; else ''.
export function ticketCode(text) {
  const parts = ticketParts(text);
  return parts && ticketCheck(parts.code) === parts.check ? parts.code : '';
}
