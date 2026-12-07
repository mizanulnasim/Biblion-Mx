// An event's co-hosts (owner's choice, 7 Dec 2026): saved partners
// (Event_Partners, a Setup list), in the order chosen on the event's form,
// and how the event introduces them: "With …", "In association with …",
// "Hosted by <the shop>, … and …", or the event's own words before their
// names. The line of words is written here, once, in the reader's
// language; the event's page, ticket, emails, poster, share pictures,
// registrations list and gate all show it. Where room is short (a ticket
// strip, a poster, a share picture) the short line names the first two
// and says how many more. Their logos are small pictures in Drive.
// The emails' title band (the event's type, title and that line in the
// title lettering) is a picture a browser draws, in English and in Bangla,
// kept with what it was drawn from: one drawn from other words is not used.

import { text } from '../kernel/i18n.js';
import { setting } from '../kernel/settings.js';
import { sha256Hex, utf8Bytes } from '../platform.js';
import { eventWords, shopWords } from './event-words.js';
import { smallPicture } from './files.js';

const INTRO = { with: 'cohost.with', association: 'cohost.association', hosted: 'cohost.hosted' };
// The short line names every co-host up to this many; of more, the first two.
const SHORT_ALL = 3;
const SHORT_NAMED = 2;

// The event's co-hosts, in its order (one deleted since is left out).
export const cohostsOf = (db, e) => (e.cohost_ids || []).map((id) => db.get('Event_Partners', id)).filter((p) => p && p.status !== 'deleted');

// Each co-host's name in one language and whether it has a logo.
export const cohostNames = (db, e, lang) => cohostsOf(db, e).map((p) => ({ name: (lang === 'bn' && p.name_bn) || p.name, logo: Boolean(p.logo) }));

// The line that introduces them ('' with none). Names are joined as the
// language lists them ("A, B and C"); the shop itself comes first where it
// is named as a host. short: for where room is short.
export function cohostLine(db, e, lang, short = false) {
  const names = cohostNames(db, e, lang).map((p) => p.name);
  if (!names.length) return '';
  const intro = e.cohost_intro || 'with';
  const more = short && names.length > SHORT_ALL ? names.length - SHORT_NAMED : 0;
  const said = [...(intro === 'hosted' ? [shopWords(db, lang).name] : []), ...(more ? names.slice(0, SHORT_NAMED) : names)];
  const list = more ? text(lang, 'cohost.more', { names: said.join(', '), count: more })
    : said.length > 1 ? text(lang, 'cohost.and', { names: said.slice(0, -1).join(', '), last: said[said.length - 1] }) : said[0];
  return INTRO[intro] ? text(lang, INTRO[intro], { names: list }) : `${(lang === 'bn' && e.cohost_words_bn) || e.cohost_words} ${list}`;
}

// The co-hosts' logos as {mime, data} (base64), in their order (null for
// one with none); `max`: only the first so many.
export const cohostLogos = (db, e, max = Infinity) => cohostsOf(db, e).slice(0, max).map((p) => smallPicture(db, p.logo));

// Their logos for a customers' page, which may be dark: each with its
// dark logo where one is kept, or else whether it is turned white there
// (if not, the page lays it on a light plate).
export const cohostPageLogos = (db, e) => cohostsOf(db, e).map((p) => {
  const logo = smallPicture(db, p.logo);
  const dark = logo && smallPicture(db, p.logo_dark);
  return logo && { ...logo, ...(dark ? { dark } : p.on_dark === 'white' ? { white: true } : {}) };
});

// What the emails' title band says, in one language.
function bandWords(db, e, lang) {
  const w = eventWords(db, e, lang);
  return { colour: e.colour || setting(db, 'shop.colour'), type: w.type, title: w.title, with: cohostLine(db, e, lang) };
}

// What a band is to be drawn from: its words in both languages, and the
// key that stands for them.
export function bandOf(db, e) {
  const words = { en: bandWords(db, e, 'en'), bn: bandWords(db, e, 'bn') };
  return { ...words, key: sha256Hex(utf8Bytes(JSON.stringify(words))).slice(0, 32) };
}

// The band picture's file id for a language; '' when none was drawn, or
// the event's words have changed since.
export function bandFile(db, e, lang) {
  return e.band && e.band.key === bandOf(db, e).key ? e.band[lang] : '';
}
