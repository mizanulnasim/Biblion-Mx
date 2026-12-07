// The ticket email of an event registration: the ticket itself, to show at
// the entrance. One line, then the ticket as everywhere else (event-facts.js):
// the event, who and how many seats, the one status line, the reference
// code in letters beside its one QR code (drawn as a table, so it needs no
// picture), and under it the way to the customer's own ticket page and to
// their calendar. In the language of the page the customer used.

import { text } from '../kernel/i18n.js';
import { ticketFacts } from './event-facts.js';
import { ticketQr } from './event-ticket.js';
import { eventMailLook, pictures } from './event-mail-look.js';

// The name a customer is greeted by: its first word.
export const firstName = (name) => String(name).trim().split(/\s+/)[0];

// The event as a link that adds it to the reader's Google calendar.
function calendarLink(e, f) {
  const stamp = (time) => new Date(Date.parse(`${e.date}T${time}:00+06:00`)).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const part = (value) => encodeURIComponent(value);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${part(f.title)}&dates=${stamp(e.start)}/${stamp(e.end)}&location=${part([f.place, f.address].filter(Boolean).join(', '))}`;
}

// The ticket: subject, plain text, HTML and its pictures.
export function ticketMail(db, r, e, lang) {
  const f = ticketFacts(db, r, e, lang);
  const l = f.labels;
  const mail = eventMailLook(db, lang, {
    opening: text(lang, 'mail.ticket_ready', { name: firstName(r.name) }), event: f, images: pictures(db, e, lang),
    rows: [[l.date, f.day], [l.time, f.hours], [l.place, f.place || f.address, { small: f.place ? f.address : '' }]],
    who: [[l.name, f.name, { strong: true }], [l.seats, f.seats], [l.entry, f.status, { tone: 'ok' }]],
    qr: { matrix: ticketQr(r).matrix, show: l.show, code: f.code },
    note: r.amount ? text(lang, 'tkt.no_refund') : '',
    buttons: [{ label: text(lang, 'tkt.download'), href: f.page }, { label: text(lang, 'tkt.calendar'), href: calendarLink(e, f), quiet: true }],
  });
  return { subject: text(lang, 'mail.ticket_subject', { title: f.title, date: f.day }), ...mail };
}
