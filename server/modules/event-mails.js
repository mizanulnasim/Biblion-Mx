// Every email a customer gets about a registration, one function for each
// kind, each taking (db, registration, event, language, data) and giving
// {subject, body}: received (not a ticket), cancelled with the payment
// kept, cancelled with a refund asked for or on its way, refund sent, hold
// ended, event cancelled. The ticket itself is event-ticket-mail.js. Plain
// words; what each says is all in its own function, so its look can be
// changed there alone. eventMail() writes any of them for the mail outbox,
// which keeps only the registration and the kind, never the text.

import { setting } from '../kernel/settings.js';
import { dayYearText, moneyText, text } from '../kernel/i18n.js';
import { digitsFor } from '../../shared/lib/messages.js';
import { eventWords, shopWords } from './event-words.js';
import { firstName, ticketMail } from './event-ticket-mail.js';

const METHOD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop' };
// The reason a customer is told, from the short list (nothing for "other").
const KIND = { customer: 'mail.cancel_kind.customer', event_changed: 'mail.cancel_kind.event_changed' };
// Where a refund goes, by how it was paid.
const COMING = { bkash: 'mail.refund_coming.bkash', bank: 'mail.refund_coming.bank', shop: 'mail.refund_coming.shop' };
const SENT = { bkash: 'mail.refund_sent.bkash', bank: 'mail.refund_sent.bank', shop: 'mail.refund_sent.shop' };
const way = (map, r) => map[r.method] || map.shop;

// What every one of them ends with: the event, the reference, the shop.
function foot(db, r, e, lang) {
  const words = eventWords(db, e, lang);
  const shop = shopWords(db, lang);
  return [
    '',
    text(lang, 'mail.received_event', { title: words.title, date: dayYearText(lang, e.date), when: `${digitsFor(lang, e.start)}–${digitsFor(lang, e.end)}` }),
    text(lang, 'mail.received_places', { seats: r.seats }),
    text(lang, 'mail.received_ref', { code: r.code }),
    '',
    [shop.name, shop.address, setting(db, 'shop.phone')].filter(Boolean).join(' · '),
  ];
}
const mail = (db, r, e, lang, subject, lines) => ({ subject: text(lang, subject, { title: eventWords(db, e, lang).title }), body: `${[...lines.filter((l) => l !== null), ...foot(db, r, e, lang)].join('\n')}\n` });
const name = (r) => ({ name: firstName(r.name) });

// At once for a bKash or bank registration: its details have arrived, and
// when the ticket follows (hours: the time staff really have; 0: before the
// event starts). Not a ticket.
export function receivedMail(db, r, e, lang, { hours }) {
  return mail(db, r, e, lang, 'mail.received_subject', [
    text(lang, 'mail.received_hello', name(r)),
    hours ? text(lang, 'mail.received', { hours }) : text(lang, 'mail.received_before'),
    text(lang, 'mail.received_not_ticket'),
    '',
    text(lang, 'mail.received_amount', { amount: moneyText(lang, r.amount), method: text(lang, METHOD[r.method]) }),
    text(lang, r.method === 'bank' ? 'mail.received_bank_ref' : 'mail.received_txn', { txn: r.txn_id }),
  ]);
}

// Cancelled, nothing coming back. kept: what was paid and stays (0 when
// nothing was ever recorded: then money isn't spoken of); ticket: whether
// a ticket had gone out; not_found: a payment was sent and never found.
export function cancelledMail(db, r, e, lang, { kept, ticket, not_found: notFound }) {
  return mail(db, r, e, lang, 'mail.cancel_subject', [
    text(lang, ticket ? 'mail.cancelled' : 'mail.cancelled_plain', name(r)),
    KIND[r.cancel_kind] ? text(lang, 'mail.cancel_reason', { reason: text(lang, KIND[r.cancel_kind]) }) : null,
    kept ? text(lang, 'mail.cancel_kept', { amount: moneyText(lang, kept) }) : notFound ? text(lang, 'mail.cancel_not_found') : null,
  ]);
}

// Cancelled, with an exceptional refund: asked for (a shareholder decides)
// or approved (it is on its way).
export function cancelledRefundMail(db, r, e, lang, { amount, approved }) {
  return mail(db, r, e, lang, 'mail.cancel_subject', [
    text(lang, 'mail.cancelled', name(r)),
    KIND[r.cancel_kind] ? text(lang, 'mail.cancel_reason', { reason: text(lang, KIND[r.cancel_kind]) }) : null,
    text(lang, approved ? way(COMING, r) : 'mail.cancel_refund_asked', { amount: moneyText(lang, amount) }),
  ]);
}

// The refund has gone out (or waits at the shop, for cash).
export function refundSentMail(db, r, e, lang, { amount }) {
  return mail(db, r, e, lang, 'mail.refund_subject', [text(lang, way(SENT, r), { amount: moneyText(lang, amount) })]);
}

// The payment wasn't checked before the hold ran out: the seats are released.
export function holdEndedMail(db, r, e, lang) {
  return mail(db, r, e, lang, 'mail.hold_subject', [text(lang, 'mail.hold_ended')]);
}

// Biblion cancelled the event. owed: what comes back in full; check: a
// payment was sent and not yet checked (it is checked first).
export function eventCancelledMail(db, r, e, lang, { owed, check }) {
  return mail(db, r, e, lang, 'mail.event_cancel_subject', [
    text(lang, 'mail.event_cancelled', name(r)),
    owed ? text(lang, way(COMING, r), { amount: moneyText(lang, owed) }) : check ? text(lang, 'mail.event_refund_check') : null,
  ]);
}

const WRITERS = { received: receivedMail, ticket: ticketMail, cancelled: cancelledMail, cancelled_refund: cancelledRefundMail, refund_sent: refundSentMail, hold_ended: holdEndedMail, event_cancelled: eventCancelledMail };

// One of them, written now from the registration as it stands. Null when it
// is no longer wanted: the registration is gone, or a ticket whose
// registration is no longer paid or free.
export function eventMail(db, what, regId, data) {
  const r = db.get('Event_Registrations', regId);
  const e = r && db.get('Shop_Events', r.event_id);
  if (!e || !r.email || (what === 'ticket' && r.status !== 'paid' && r.status !== 'free')) return null;
  return { to: r.email, ...WRITERS[what](db, r, e, r.lang || 'en', data || {}) };
}
