// What a customer reads about an event and the shop, in their language:
// the Bangla words where they are written, else the English ones.

import { setting } from '../kernel/settings.js';

// An event's Bangla words as typed (empty where none), for the pages that
// show either language.
export function eventBangla(db, e) {
  const type = db.get('Event_Types', e.type_id);
  return { type_bn: (type && type.name_bn) || '', title_bn: e.title_bn || '', venue_bn: e.venue_bn || '', description_bn: e.description_bn || '' };
}

// An event's type, title, place and description in one language.
export function eventWords(db, e, lang) {
  const type = db.get('Event_Types', e.type_id);
  const bn = lang === 'bn' ? eventBangla(db, e) : {};
  return { type: bn.type_bn || (type ? type.name : ''), title: bn.title_bn || e.title, venue: bn.venue_bn || e.venue, description: bn.description_bn || e.description };
}

// The shop's Bangla name, description and address as set (empty where not).
export const shopBangla = (db) => ({ name_bn: setting(db, 'shop.name_bn'), tagline_bn: setting(db, 'shop.tagline_bn'), address_bn: setting(db, 'shop.address_bn') });

// The shop's name and address in one language.
export function shopWords(db, lang) {
  const bn = lang === 'bn' ? shopBangla(db) : {};
  return { name: bn.name_bn || setting(db, 'shop.name'), address: bn.address_bn || setting(db, 'shop.address') };
}
