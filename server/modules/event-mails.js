// Every email a customer gets about a registration, one function for each
// kind, each taking (db, registration, event, language, data) and giving
// {subject, body, html, images}: received (not a ticket), cancelled with
// the payment kept, cancelled with a refund asked for or on its way,
// refund sent, hold ended, event cancelled. The ticket itself is
// event-ticket-mail.js. Each is one opening sentence, the card and the
// foot (event-mail-look.js); what each says is all in its own function.
// eventMail() writes any of them for the mail outbox, which keeps only the
// registration and the kind, never the text.

import { moneyText, text } from '../kernel/i18n.js';
import { eventFacts } from './event-facts.js';
import { codeShown } from '../../shared/lib/ticket.js';
import { eventMailLook, pictures } from './event-mail-look.js';
import { firstName, ticketMail } from './event-ticket-mail.js';
import { ticketPageOf } from './event-ticket.js';

const METHOD = { bkash: 'sev.method.bkash', bank: 'sev.method.bank', shop: 'sev.method.shop' };
// The reason a customer is told, from the short list (nothing for "other").
const KIND = { customer: 'mail.cancel_kind.customer', event_changed: 'mail.cancel_kind.event_changed' };
// Where a refund goes, by how it was paid.
const COMING = { bkash: 'mail.refund_coming.bkash', bank: 'mail.refund_coming.bank', shop: 'mail.refund_coming.shop' };
const SENT = { bkash: 'mail.refund_sent.bkash', bank: 'mail.refund_sent.bank', shop: 'mail.refund_sent.shop' };
// The payment's own number, in the words of how it was paid.
const TXN_WORD = { bkash: 'mail.txn_word.bkash', bank: 'mail.txn_word.bank' };
const way = (map, r) => map[r.method] || map.shop;
const txnWord = (r, lang) => ({ txn_word: text(lang, TXN_WORD[r.method] || TXN_WORD.bkash) });
const name = (r) => ({ name: firstName(r.name) });

// One of them: the opening sentence, then the card with the event, what
// was registered (and `more` rows), its state where it has one (with the
// reason it was cancelled, where `reason` asks), and the closing line.
function mail(db, r, e, lang, { subject, opening, more = [], state, reason, note, band, faded, page }) {
  const f = eventFacts(db, e, lang);
  const t = (id, params) => text(lang, id, params);
  const look = eventMailLook(db, lang, {
    opening, event: f, images: pictures(db, e, lang), band, faded, note, buttons: page ? [{ label: t('mail.received_open'), href: ticketPageOf(r), quiet: true }] : [],
    rows: [[f.labels.date, f.day], [f.labels.seats, t('gate.seats', { count: r.seats })], ...more, [t('tkt.reference'), codeShown(r.code), { strong: true }], ...(state ? [[t('tkt.l.status'), state, { tone: 'warn' }]] : []),
      ...(reason && KIND[r.cancel_kind] ? [[t('tkt.l.reason'), t(KIND[r.cancel_kind])]] : [])],
  });
  return { subject: t(subject, { title: f.title }), ...look };
}
const cancelled = (lang) => text(lang, 'tkt.state.cancelled');

// At once for a bKash or bank registration: its details have arrived, and
// when the ticket follows (hours: the time staff really have; 0: before the
// event starts). Not a ticket.
function receivedMail(db, r, e, lang, { hours }) {
  return mail(db, r, e, lang, {
    subject: 'mail.received_subject', opening: text(lang, 'mail.received_hello', name(r)), band: text(lang, 'tkt.not_ticket'),
    more: [[text(lang, 'tkt.l.payment'), text(lang, 'tkt.paid_by', { method: text(lang, METHOD[r.method]), amount: moneyText(lang, r.amount) })], [text(lang, r.method === 'bank' ? 'tkt.l.bank_ref' : 'tkt.l.txn'), r.txn_id]],
    note: hours ? text(lang, 'mail.received', { hours }) : text(lang, 'mail.received_before'), page: true,
  });
}

// Cancelled, nothing coming back. kept: what was paid and stays (0 when
// nothing was ever recorded: then money isn't spoken of); ticket: whether
// a ticket had gone out; not_found: a payment was sent and never found.
function cancelledMail(db, r, e, lang, { kept, ticket, not_found: notFound }) {
  return mail(db, r, e, lang, {
    subject: 'mail.cancel_subject', opening: text(lang, ticket ? 'mail.cancelled' : 'mail.cancelled_plain', name(r)), state: cancelled(lang), reason: true, faded: true,
    note: kept ? text(lang, 'mail.cancel_kept', { amount: moneyText(lang, kept) }) : notFound ? text(lang, 'mail.cancel_not_found', txnWord(r, lang)) : '',
  });
}

// Cancelled, with an exceptional refund: asked for (a shareholder decides)
// or approved (it is on its way).
function cancelledRefundMail(db, r, e, lang, { amount, approved, ticket }) {
  return mail(db, r, e, lang, {
    subject: 'mail.cancel_subject', opening: text(lang, ticket ? 'mail.cancelled' : 'mail.cancelled_plain', name(r)), state: cancelled(lang), reason: true, faded: true,
    note: text(lang, approved ? way(COMING, r) : 'mail.cancel_refund_asked', { amount: moneyText(lang, amount) }),
  });
}

// The refund has gone out (or waits at the shop, for cash).
function refundSentMail(db, r, e, lang, { amount }) {
  return mail(db, r, e, lang, {
    subject: 'mail.refund_subject', opening: text(lang, 'mail.refund_hello', name(r)), state: text(lang, 'tkt.state.refunded', { amount }), faded: true,
    note: text(lang, way(SENT, r), { amount: moneyText(lang, amount) }),
  });
}

// The payment wasn't checked before the hold ran out: the seats are released.
function holdEndedMail(db, r, e, lang) {
  return mail(db, r, e, lang, {
    subject: 'mail.hold_subject', opening: text(lang, 'mail.hold_ended', name(r)), state: text(lang, 'tkt.state.ended'), faded: true,
    more: [[text(lang, r.method === 'bank' ? 'tkt.l.bank_ref' : 'tkt.l.txn'), r.txn_id]], note: text(lang, 'mail.hold_paid', txnWord(r, lang)),
  });
}

// Biblion cancelled the event. owed: what comes back in full; check: a
// payment was sent and not yet checked (it is checked first).
function eventCancelledMail(db, r, e, lang, { owed, check }) {
  return mail(db, r, e, lang, {
    subject: 'mail.event_cancel_subject', opening: text(lang, 'mail.event_cancelled', name(r)), state: cancelled(lang), faded: true,
    note: owed ? text(lang, way(COMING, r), { amount: moneyText(lang, owed) }) : check ? text(lang, 'mail.event_refund_check') : '',
  });
}

const WRITERS = { received: receivedMail, ticket: ticketMail, cancelled: cancelledMail, cancelled_refund: cancelledRefundMail, refund_sent: refundSentMail, hold_ended: holdEndedMail, event_cancelled: eventCancelledMail };

// One of them, written now from the registration as it stands. Null when it
// is no longer wanted: the registration is gone, or a ticket whose
// registration is no longer paid, free or to pay at the entrance.
export function eventMail(db, what, regId, data) {
  const r = db.get('Event_Registrations', regId);
  const e = r && db.get('Shop_Events', r.event_id);
  if (!e || !r.email || (what === 'ticket' && !['paid', 'free', 'pay_at_shop'].includes(r.status))) return null;
  return { to: r.email, ...WRITERS[what](db, r, e, r.lang || 'en', data || {}) };
}
