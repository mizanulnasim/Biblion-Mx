// An event's co-hosts and the emails' title band (owner's choices, 7 Dec
// 2026): saved partners with their logos, picked on an event; the line
// that introduces them in English and Bangla; what the customers' pages
// are told (names and logos only); the emails' pictures, each once, with
// the title band a browser drew, or the text band without one; and who may
// do what. The partners and their logos are made up, the logos drawn here.

import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const SITE = 'https://example.org/app/';

// A made-up logo: a PNG of one flat colour, w × h, as base64.
function png(w, h, [r, g, b]) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const line = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, Buffer.from([r, g, b]))]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(line)))), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
const RED = png(40, 20, [178, 59, 82]);
const BLUE = png(30, 30, [27, 100, 230]);
// A title band as the browser would send it: any real picture will do here.
const BAND = png(56, 25, [74, 112, 95]);

const PARTNERS = [['Shapla Press', 'শাপলা প্রেস', RED], ['Dhaka Film Circle', 'ঢাকা ফিল্ম সার্কেল', BLUE], ['Kathal Studio', 'কাঁঠাল স্টুডিও', RED], ['Nodi Radio', 'নদী রেডিও', null], ['Jonaki Books', 'জোনাকি বুকস', BLUE], ['Meghna Arts', 'মেঘনা আর্টস', RED]];

// A shop with the customers' pages on, a free talk next week, and the
// made-up partners saved the way the event's form saves a new one.
function hosted(count = 2) {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'shop', { 'shop.name': 'Pata Bahar', 'shop.name_bn': 'পাতাবাহার' });
  setSettings(s, 'events', { 'events.public': true });
  const type = s.call(s.manager, 'event_types.save', { name: 'Film night', name_bn: 'সিনেমার রাত', capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const partner = ([name, name_bn, logo]) => s.call(s.manager, 'list.event_partners.save', { name, name_bn, logo, status: 'active' }).data;
  const partners = PARTNERS.slice(0, count).map((p) => partner(p).data);
  const details = { type_id: type, title: 'Winter film night', title_bn: 'শীতের সিনেমা', date: shift(today, 7), start: '18:30', end: '21:00', capacity: 30, price: 0 };
  const save = (more = {}) => s.call(s.manager, 'shop_events.save', { ...details, publish: true, cohosts: partners.map((p) => ({ id: p.id })), ...more }).data;
  const ev = save().record_id;
  const get = (id = ev) => s.call(s.manager, 'shop_events.get', { id }).data;
  const edit = (more) => s.call(s.manager, 'shop_events.save', { ...details, id: ev, version: get().version, cohosts: get().cohost_ids.map((id) => ({ id })), cohost_intro: get().cohost_intro, ...more }).data;
  let n = 0;
  const register = (lang, event_id = ev) => {
    n += 1;
    const email = `guest${n}@example.com`;
    s.call(null, 'public.register', { event_id, name: 'Rima Akter', phone: `018110002${10 + n}`, email, seats: 2, lang, site: SITE });
    return s.state.mails.findLast((m) => m.to === email);
  };
  return { s, type, partner, partners, details, save, ev, get, edit, register };
}

test('only those who run events see the partners, add one, set co-hosts or keep a title band', () => {
  const { s, ev, partners, details, get } = hosted();
  assert.equal(s.call(s.staff, 'list.event_partners').error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'list.event_partners.save', { name: 'Padma Club', status: 'active' }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'event_types.list').error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'shop_events.save', { ...details, cohosts: [{ id: partners[0].id }] }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'shop_events.band', { id: ev, key: get().band.key, en: BAND, bn: BAND }).error.code, 'FORBIDDEN');
  assert.equal(s.call(null, 'list.event_partners').ok, false);
  // A logo opens for those who run events, and for nobody else by its file.
  assert.equal(s.call(s.manager, 'files.get', { id: partners[0].logo }).data.mime, 'image/png');
  assert.equal(s.call(s.staff, 'files.get', { id: partners[0].logo }).error.code, 'NOT_FOUND');
  // Staff see an event's co-hosts as words, and are not told what a band is drawn from.
  const seen = s.call(s.staff, 'shop_events.get', { id: ev }).data;
  assert.equal(seen.with, 'With Shapla Press and Dhaka Film Circle');
  assert.equal('band' in seen, false);
});

test('a partner saved from the event\'s form lands in the Setup list, with a real picture only', () => {
  const { s, partner, partners } = hosted();
  const listed = s.call(s.manager, 'list.event_partners').data.rows;
  assert.deepEqual(listed.map((p) => [p.name, p.name_bn, p.status, Boolean(p.logo)]), [['Dhaka Film Circle', 'ঢাকা ফিল্ম সার্কেল', 'active', true], ['Shapla Press', 'শাপলা প্রেস', 'active', true]]);
  // The event's form is given the same partners to pick from.
  assert.deepEqual(s.call(s.manager, 'event_types.list').data.partners.map((p) => p.id).sort(), partners.map((p) => p.id).sort());
  // Kept in Drive as the picture it is, whatever it was called.
  const file = s.call(s.manager, 'files.get', { id: partners[0].logo }).data;
  assert.deepEqual([file.name, file.mime, file.data], ['Shapla Press.png', 'image/png', RED]);
  // Not a picture (a PDF, plain text), or one too heavy: refused, and no partner is made.
  const pdf = Buffer.from('%PDF-1.4 made up').toString('base64');
  assert.equal(partner(['Padma Club', '', pdf]).error.fields.logo.code, 'val.photo_only');
  assert.equal(partner(['Padma Club', '', Buffer.from('hello there').toString('base64')]).error.fields.logo.code, 'val.photo_only');
  const heavy = Buffer.concat([Buffer.from(RED, 'base64'), Buffer.alloc(61000)]).toString('base64');
  assert.equal(partner(['Padma Club', '', heavy]).error.fields.logo.code, 'val.too_long');
  assert.equal(s.call(s.manager, 'list.event_partners').data.rows.length, 2);
  // Saved again with no picture sent, a partner keeps its logo; a new one replaces it.
  const again = s.call(s.manager, 'list.event_partners.save', { id: partners[0].id, version: partners[0].version, name: 'Shapla Press', name_bn: 'শাপলা প্রেস', status: 'active' }).data.data;
  assert.equal(again.logo, partners[0].logo);
  const changed = s.call(s.manager, 'list.event_partners.save', { id: again.id, version: again.version, name: 'Shapla Press', logo: BLUE, status: 'active' }).data.data;
  assert.notEqual(changed.logo, again.logo);
  assert.equal(s.call(s.manager, 'files.get', { id: changed.logo }).data.data, BLUE);
});

test('how co-hosts are introduced, in English and in Bangla', () => {
  const { s, ev, edit, partners } = hosted(6);
  const line = (lang) => s.call(null, 'public.event', { id: ev }).data.event.with[lang];
  const two = { cohosts: partners.slice(0, 2).map((p) => ({ id: p.id })) };
  const one = { cohosts: [{ id: partners[0].id }] };
  assert.equal(edit({ ...two, cohost_intro: 'with' }).status, 'saved');
  assert.deepEqual([line('en'), line('bn')], ['With Shapla Press and Dhaka Film Circle', 'সঙ্গে শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল']);
  edit({ ...two, cohost_intro: 'association' });
  assert.deepEqual([line('en'), line('bn')], ['In association with Shapla Press and Dhaka Film Circle', 'সহযোগিতায় শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল']);
  // "Hosted by" names the shop first, by its own name from Setup.
  edit({ ...two, cohost_intro: 'hosted' });
  assert.deepEqual([line('en'), line('bn')], ['Hosted by Pata Bahar, Shapla Press and Dhaka Film Circle', 'আয়োজনে পাতাবাহার, শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল']);
  edit({ ...one, cohost_intro: 'hosted' });
  assert.deepEqual([line('en'), line('bn')], ['Hosted by Pata Bahar and Shapla Press', 'আয়োজনে পাতাবাহার ও শাপলা প্রেস']);
  edit({ ...one, cohost_intro: 'with' });
  assert.deepEqual([line('en'), line('bn')], ['With Shapla Press', 'সঙ্গে শাপলা প্রেস']);
  // The event's own words, in both languages, with the names after them.
  assert.deepEqual(Object.keys(edit({ ...two, cohost_intro: 'own', cohost_words: 'Supported by' }).error.fields), ['cohost_words_bn']);
  edit({ ...two, cohost_intro: 'own', cohost_words: 'Supported by', cohost_words_bn: 'সহায়তায়' });
  assert.deepEqual([line('en'), line('bn')], ['Supported by Shapla Press and Dhaka Film Circle', 'সহায়তায় শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল']);
  // No limit on how many: everyone is named on the page; where room is short, the first two and how many more.
  const all = { cohosts: partners.map((p) => ({ id: p.id })), cohost_intro: 'with' };
  edit(all);
  assert.equal(line('en'), 'With Shapla Press, Dhaka Film Circle, Kathal Studio, Nodi Radio, Jonaki Books and Meghna Arts');
  const print = s.call(s.manager, 'shop_events.print', { id: ev, lang: 'en' }).data;
  assert.deepEqual([print.en.with_short, print.bn.with_short], ['With Shapla Press, Dhaka Film Circle and 4 more', 'সঙ্গে শাপলা প্রেস, ঢাকা ফিল্ম সার্কেল ও আরও ৪টি']);
  assert.equal(print.en.with, line('en'));
  // A poster or a ticket is sent every logo (the fourth here has none).
  assert.deepEqual(print.logos.map((x) => x && x.data), [RED, BLUE, RED, null, BLUE, RED]);
  edit({ ...all, cohost_intro: 'hosted' });
  assert.equal(s.call(s.manager, 'shop_events.print', { id: ev, lang: 'en' }).data.en.with_short, 'Hosted by Pata Bahar, Shapla Press, Dhaka Film Circle and 4 more');
  // Three are still all named.
  edit({ cohosts: partners.slice(0, 3).map((p) => ({ id: p.id })), cohost_intro: 'with' });
  assert.equal(s.call(s.manager, 'shop_events.print', { id: ev, lang: 'en' }).data.en.with_short, 'With Shapla Press, Dhaka Film Circle and Kathal Studio');
  // A co-host is a saved partner, each once.
  assert.equal(edit({ cohosts: [{ id: 'EPT-NOSUCH0000' }] }).error.fields.cohosts.code, 'val.not_found');
  edit({ cohosts: [{ id: partners[1].id }, { id: partners[1].id }] });
  assert.equal(line('en'), 'With Dhaka Film Circle');
});

test('the customers\' pages are told the co-hosts\' names and logos, and nothing else of them', () => {
  const { s, ev, partners, save, register } = hosted();
  const page = s.call(null, 'public.event', { id: ev }).data.event;
  assert.deepEqual(page.cohosts, [{ name: 'Shapla Press', name_bn: 'শাপলা প্রেস', logo: true }, { name: 'Dhaka Film Circle', name_bn: 'ঢাকা ফিল্ম সার্কেল', logo: true }]);
  const card = s.call(null, 'public.events', {}).data.items.find((e) => e.id === ev);
  assert.deepEqual([card.with, card.cohosts], [page.with, page.cohosts]);
  // Their logos come in one answer, in their order: pictures only.
  const logos = s.call(null, 'public.logos', { id: ev }).data.logos;
  assert.deepEqual(logos, [{ mime: 'image/png', data: RED }, { mime: 'image/png', data: BLUE }]);
  // For a dark page: a partner's dark logo where one is kept, or else that it is turned white; otherwise nothing more (a light plate).
  const [first, second] = partners;
  s.call(s.manager, 'list.event_partners.save', { id: first.id, version: first.version, name: first.name, name_bn: first.name_bn, status: 'active', logo_dark: BLUE });
  s.call(s.manager, 'list.event_partners.save', { id: second.id, version: second.version, name: second.name, name_bn: second.name_bn, status: 'active', on_dark: 'white' });
  assert.deepEqual(s.call(null, 'public.logos', { id: ev }).data.logos, [{ mime: 'image/png', data: RED, dark: { mime: 'image/png', data: BLUE } }, { mime: 'image/png', data: BLUE, white: true }]);
  // No record id, file id or anything else of a partner leaves by a public action.
  const told = JSON.stringify([page, card, logos, s.call(null, 'public.events', {}).data]);
  for (const p of partners) for (const hidden of [p.id, p.logo]) assert.equal(told.includes(hidden), false, hidden);
  // A customer's own ticket says the same line, in its language.
  const mail = register('bn');
  const t = /#\/t\/([A-Z2-9]{8}\.[a-z2-9]{6})/.exec(mail.body)[1];
  const ticket = s.call(null, 'public.ticket', { t, lang: 'bn' }).data.ticket;
  assert.deepEqual([ticket.with, ticket.cohosts], ['সঙ্গে শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল', [{ name: 'শাপলা প্রেস', logo: true }, { name: 'ঢাকা ফিল্ম সার্কেল', logo: true }]]);
  // An event that isn't listed gives no logos, except to its own ticket.
  const draft = save({ publish: false, title: 'Quiet night' }).record_id;
  assert.equal(s.call(null, 'public.logos', { id: draft }).ok, false);
  s.call(s.manager, 'shop_events.status', { id: ev, status: 'draft' });
  assert.equal(s.call(null, 'public.logos', { id: ev }).ok, false);
  assert.equal(s.call(null, 'public.logos', { id: ev, t }).data.logos.length, 2);
  // An event with no co-hosts says nothing of any.
  const alone = save({ cohosts: [], title: 'Solo night' }).record_id;
  const plain = s.call(null, 'public.event', { id: alone }).data.event;
  assert.deepEqual([plain.with, plain.cohosts], [{ en: '', bn: '' }, []]);
  assert.deepEqual(s.call(null, 'public.logos', { id: alone }).data.logos, []);
});

test('the emails carry each logo once and the line of words; the text band until a title band is drawn', () => {
  const { s, ev, get, edit, register, save } = hosted();
  const first = register('en');
  // Each picture once: the shop's logo and the two co-hosts'.
  assert.deepEqual(Object.keys(first.inlineImages).sort(), ['cohost0', 'cohost1', 'logo']);
  assert.equal(first.inlineImages.cohost0._buf.toString('base64'), RED);
  for (const name of ['cohost0', 'cohost1', 'logo']) assert.equal(first.htmlBody.split(`cid:${name}"`).length, 2, name);
  assert.match(first.htmlBody, /alt="Shapla Press"/);
  // No band yet: the title and the line are in writing, as before.
  assert.match(first.htmlBody, />Winter film night<\/div><div[^>]*>With Shapla Press and Dhaka Film Circle<\/div>/);
  assert.match(first.body, /Film night: Winter film night\nWith Shapla Press and Dhaka Film Circle\n/);
  // The event's page is told what to draw; a band drawn from other words is refused.
  const due = get().band;
  assert.deepEqual([due.en, due.bn.title, due.bn.with], [{ colour: due.bn.colour, type: 'Film night', title: 'Winter film night', with: 'With Shapla Press and Dhaka Film Circle' }, 'শীতের সিনেমা', 'সঙ্গে শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল']);
  assert.equal(s.call(s.manager, 'shop_events.band', { id: ev, key: 'made-up-key', en: BAND, bn: BAND }).data.error.code, 'CONFLICT');
  assert.equal(s.call(s.manager, 'shop_events.band', { id: ev, key: due.key, en: Buffer.from('not a picture').toString('base64'), bn: BAND }).data.error.fields.en.code, 'val.photo_only');
  const BAND_BN = png(56, 25, [10, 20, 30]);
  assert.equal(s.call(s.manager, 'shop_events.band', { id: ev, key: due.key, en: BAND, bn: BAND_BN }).data.status, 'saved');
  assert.equal(get().band, null);
  // Now the band is a picture at the top, in the reader's language, its alt text the title.
  const en = register('en');
  assert.deepEqual(Object.keys(en.inlineImages).sort(), ['band', 'cohost0', 'cohost1', 'logo']);
  assert.match(en.htmlBody, /<img src="cid:band" width="560" alt="Winter film night"/);
  assert.equal(en.inlineImages.band._buf.toString('base64'), BAND);
  assert.doesNotMatch(en.htmlBody, />Winter film night</);
  const bn = register('bn');
  assert.match(bn.htmlBody, /<img src="cid:band" width="560" alt="শীতের সিনেমা"/);
  assert.equal(bn.inlineImages.band._buf.toString('base64'), BAND_BN);
  // The plain text still says everything.
  assert.match(bn.body, /সিনেমার রাত: শীতের সিনেমা\nসঙ্গে শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল\n/);
  // The title changes: the old band is no longer used, and a new one is asked for.
  assert.equal(edit({ title: 'Spring film night' }).status, 'saved');
  assert.notEqual(get().band.key, due.key);
  const after = register('en');
  assert.equal('band' in after.inlineImages, false);
  assert.match(after.htmlBody, />Spring film night</);
  // Drawn again, the pictures it replaces go to Drive's bin.
  const live = () => Object.values(s.state.files).filter((f) => /^band-/.test(f.name) && !f.trashed).length;
  assert.equal(live(), 2);
  assert.equal(s.call(s.manager, 'shop_events.band', { id: ev, key: get().band.key, en: BAND, bn: BAND_BN }).data.status, 'saved');
  assert.equal(live(), 2);
  assert.match(register('en').htmlBody, /<img src="cid:band" width="560" alt="Spring film night"/);
  // An event with no co-hosts: the shop's logo alone, as before, and its own band once drawn.
  const alone = save({ cohosts: [], title: 'Solo night' }).record_id;
  const plain = register('en', alone);
  assert.deepEqual(Object.keys(plain.inlineImages), ['logo']);
  assert.match(plain.htmlBody, /<td valign="top">&nbsp;<\/td><td width="60" align="right" valign="top"><img src="cid:logo" width="50"/);
  assert.doesNotMatch(plain.htmlBody, /cohost|With /);
  s.call(s.manager, 'shop_events.band', { id: alone, key: get(alone).band.key, en: BAND, bn: BAND });
  assert.deepEqual(Object.keys(register('en', alone).inlineImages).sort(), ['band', 'logo']);
});

test('a partner an event uses can\'t be deleted; one made inactive stays on the events that have it', () => {
  const { s, ev, partners, partner, details, get, edit } = hosted();
  const remove = (p) => s.call(s.owner, 'list.event_partners.remove', { id: p.id, version: p.version }).data;
  assert.deepEqual([remove(partners[0]).error.code, remove(partners[0]).error.params.count], ['IN_USE', 1]);
  // Only a shareholder deletes, and only one no event has.
  const spare = partner(['Padma Club', 'পদ্মা ক্লাব', null]).data;
  assert.equal(s.call(s.manager, 'list.event_partners.remove', { id: spare.id, version: spare.version }).data.error.code, 'FORBIDDEN');
  assert.equal(remove(spare).status, 'saved');
  assert.equal(s.call(s.manager, 'shop_events.save', { ...details, cohosts: [{ id: spare.id }] }).data.error.fields.cohosts.code, 'val.not_found');
  // Inactive: kept where it is already chosen, not offered to another event.
  const off = s.call(s.manager, 'list.event_partners.save', { id: partners[1].id, version: partners[1].version, name: partners[1].name, name_bn: partners[1].name_bn, status: 'inactive' }).data;
  assert.equal(off.status, 'saved');
  assert.equal(edit({ title: 'Winter film night' }).status, 'saved');
  assert.deepEqual(get().cohost_ids, partners.map((p) => p.id));
  assert.equal(s.call(s.manager, 'shop_events.save', { ...details, cohosts: [{ id: partners[1].id }] }).data.error.fields.cohosts.code, 'val.not_found');
  // Taken off the event, it can be deleted.
  edit({ cohosts: [{ id: partners[0].id }] });
  assert.equal(remove({ id: partners[1].id, version: off.data.version }).status, 'saved');
  assert.equal(s.call(null, 'public.event', { id: ev }).data.event.with.en, 'With Shapla Press');
});

test('staff papers: the registrations list has the line under its title, and the gate has it in words only', () => {
  const { s, ev, register } = hosted();
  register('en');
  const files = s.call(s.manager, 'shop_events.export', { id: ev }).data.data;
  const pdf = Buffer.from(s.call(s.manager, 'files.get', { id: files.pdf }).data.data, 'base64').toString('utf8');
  assert.match(pdf, /<p>With Shapla Press and Dhaka Film Circle<\/p>/);
  // The gate (for an event of today): the line in both languages, and still no money, email or whole mobile.
  s.state.now = Date.parse(`${shift(today, 7)}T17:00:00+06:00`);
  const gate = s.call(s.staff, 'gate.list', { event_id: ev }).data;
  assert.deepEqual([gate.event.with, gate.event.with_bn], ['With Shapla Press and Dhaka Film Circle', 'সঙ্গে শাপলা প্রেস ও ঢাকা ফিল্ম সার্কেল']);
  assert.deepEqual(Object.keys(gate.rows[0]).sort(), ['came', 'came_at', 'code', 'id', 'name', 'phone4', 'seats', 'state']);
  assert.doesNotMatch(JSON.stringify(gate), /example\.com|0181100|EPT-|logo/);
});
