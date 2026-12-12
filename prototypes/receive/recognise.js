// Which book is this? One shown copy, as a recogniser would report it, set against the catalogue:
//   { barcode?: '9990000000017', cover?: [{ id, score }], spine?: [{ id, score }], words?: text | { title, ... } }
// barcode is the digits under the bars; cover and spine are the editions whose pictures from first intake the copy
// looks like, each with a score from 0 to 1; words are what was read from the title page, as recognised text or
// already as { title, volume?, author?, translator?, publisher? }.
//
// The answer is { path, edition?, by?, why, ask?, shares? }:
//   known  this edition, and how it was told (`by`)
//   ask    not sure enough to go on: `ask` says what is wanted and shows the editions it could be
//   new    not in the catalogue. `ask` then shows records it may be the same as ("is this the same as ...?"), so
//          that one book is not entered twice; `shares` names an edition of the same title under another
//          publisher or translator, whose shared details changes.js fills in
// 'changed' is not decided here: a known edition becomes changed when its price photo differs (changes.js).
//
// The rules, from the intake decisions: barcode first, then cover, then spine; a weak match is asked, never
// assumed; a look-alike is never accepted from its cover or spine alone.
import { readImprint } from '../intake/imprint.mjs';
import { names, NEAR } from './note.js';
import { naming, plain, sameName, say, similarity } from './text.js';

// A picture match is taken only at STRONG and CLEAR of the next edition that is not its look-alike; from WEAK up
// it is asked; below WEAK it is no match. Guesses until real covers have been matched: to be set from a trial.
export const STRONG = 0.85;
export const WEAK = 0.6;
export const CLEAR = 0.1;
const SHOWN = 3;

const VIEWS = [
  ['cover', say('its cover', 'প্রচ্ছদ')],
  ['spine', say('its spine', 'পুট')],
];
const BY = {
  barcode: say('its barcode', 'বারকোড'),
  'title-page': say('its title page', 'নামপত্র'),
  person: say('your answer', 'আপনার উত্তর'),
};

const list = (records) => say(records.map((r) => naming(r).en).join(' or '), records.map((r) => naming(r).bn).join(' নাকি '));
const groupOf = (groups, id) => groups.find((group) => group.includes(id)) ?? [id];

const known = (record, by, words) => ({
  path: 'known',
  edition: record.id,
  by,
  why: say(`Known by ${words.en}: ${naming(record).en}.`, `${words.bn} দেখে চেনা গেছে: ${naming(record).bn}।`),
});
const ask = (kind, records, words, path = 'ask') => ({ path, why: words, ask: { kind, candidates: records.map((record) => record.id), words } });
const which = (records) => ask('which', records, say(
  `These cannot be told apart from here: ${list(records).en}. Photograph the price and printing, or choose.`,
  `এখান থেকে আলাদা করা যাচ্ছে না: ${list(records).bn}। দাম ও মুদ্রণের ছবি তুলুন, অথবা বেছে নিন।`,
));

// The title page's words against some editions: the ones with that name, that house and that translator.
// A volume is compared by its number alone ("Volume 2", "খণ্ড ২" and "2" are one).
const numbered = (volume) => plain(volume).replace(/\b(?:volume|vol|part)\b|খণ্ড|পর্ব/g, '').trim();
const titled = (records, words) => records.filter((record) => names(record).some((name) => plain(name) === plain([words.title, numbered(words.volume)].filter(Boolean).join(' '))));
const housed = (records, words) => records.filter((record) => (!words.publisher || sameName(words.publisher, record.publisher))
  && (!words.translator || !record.translator || sameName(words.translator, record.translator)));

// The best picture match: 'strong', 'weak' (with the editions to show) or nothing.
const judge = (candidates, catalogue, groups) => {
  const seen = (candidates ?? []).filter(({ id }) => catalogue.some((record) => record.id === id)).sort((a, b) => b.score - a.score);
  const best = seen[0];
  if (!best || best.score < WEAK) return null;
  const rival = seen.find(({ id }) => !groupOf(groups, best.id).includes(id));
  const strong = best.score >= STRONG && (!rival || best.score - rival.score >= CLEAR);
  return { strong, ids: strong ? [best.id] : seen.filter(({ score }) => score >= WEAK).slice(0, SHOWN).map(({ id }) => id) };
};

// The title page's words, whichever way they were given.
export const titlePage = (observation) => (typeof observation.words === 'string' ? readImprint(observation.words) : observation.words ?? null);

export function recognise(observation, { catalogue, groups = [] }) {
  const byId = (id) => catalogue.find((record) => record.id === id);
  const words = titlePage(observation);
  const read = words && plain(words.title) ? words : null;
  const barcode = String(observation.barcode ?? '').replace(/\D/g, '');

  // 1. The barcode. Twins (a reprint at a new price keeps its barcode) are narrowed by the title page, then asked.
  const coded = barcode ? catalogue.filter((record) => record.barcode === barcode) : [];
  if (coded.length === 1) return known(coded[0], 'barcode', BY.barcode);
  if (coded.length > 1) {
    const narrowed = read ? housed(titled(coded, read), read) : coded;
    return narrowed.length === 1 ? known(narrowed[0], 'barcode', BY.barcode) : which(narrowed.length ? narrowed : coded);
  }

  // 2. The cover, then the spine. A barcode that is in no record means this edition is not in the catalogue,
  //    whatever it looks like: what it looks like is then only shown as "the same as ...?".
  const like = new Set();
  for (const [view, viewWords] of VIEWS) {
    const match = judge(observation[view], catalogue, groups);
    if (!match) continue;
    if (barcode || !match.strong) {
      match.ids.flatMap((id) => groupOf(groups, id)).forEach((id) => like.add(id));
      if (barcode) continue;
      const shown = [...like].map(byId);
      return ask('confirm', shown, say(`It looks like ${list(shown).en}, but not surely. Which is it?`, `দেখে মনে হচ্ছে ${list(shown).bn}, তবে নিশ্চিত নয়। কোনটি?`));
    }
    const twins = groupOf(groups, match.ids[0]).map(byId);
    if (twins.length === 1) return known(twins[0], view, viewWords);
    const narrowed = read ? housed(titled(twins, read), read) : [];
    if (narrowed.length === 1) return known(narrowed[0], 'title-page', BY['title-page']);
    if (narrowed.length > 1) return which(narrowed);
    if (!read) {
      return ask('barcode-or-title-page', twins, say(
        `By ${viewWords.en} this is ${list(twins).en}: look-alikes. Show the barcode or the title page.`,
        `${viewWords.bn} দেখে এটি ${list(twins).bn}: দেখতে একই রকম। বারকোড বা নামপত্র দেখান।`,
      ));
    }
    twins.forEach((record) => like.add(record.id));
  }

  // 3. The title page alone.
  const sameTitle = read ? titled(catalogue, read) : [];
  const same = read ? housed(sameTitle, read) : [];
  if (!barcode && same.length === 1) return known(same[0], 'title-page', BY['title-page']);
  if (!barcode && same.length > 1) return which(same);
  if (!barcode && !read && !observation.cover?.length && !observation.spine?.length) {
    return ask('show-again', [], say('Nothing could be told from this. Show the barcode, the cover or the title page.', 'এ থেকে কিছু বোঝা যায়নি। বারকোড, প্রচ্ছদ বা নামপত্র দেখান।'));
  }

  // Not in the catalogue. Whatever it is close to is shown before anything is entered.
  const other = sameTitle.find((record) => !same.includes(record));
  if (other && !like.size) {
    return {
      path: 'new',
      shares: other.id,
      why: say(`A new edition of a known title: ${naming(other).en} is in the catalogue under another publisher or translator.`, `চেনা বইয়ের নতুন সংস্করণ: ${naming(other).bn} অন্য প্রকাশক বা অনুবাদকের নামে তালিকায় আছে।`),
    };
  }
  same.forEach((record) => like.add(record.id));
  if (read) catalogue.filter((record) => !sameTitle.includes(record) && Math.max(...names(record).map((name) => similarity(read.title, name))) >= NEAR).forEach((record) => like.add(record.id));
  if (like.size) {
    const shown = [...like].slice(0, SHOWN).map(byId);
    return ask('same-as', shown, say(`Not in the catalogue as shown. Is this the same as ${list(shown).en}?`, `যেভাবে দেখানো হয়েছে সেভাবে তালিকায় নেই। এটি কি ${list(shown).bn}-এর সমান?`), 'new');
  }
  return { path: 'new', why: say('Not in the catalogue: a new book, to be taken in once.', 'তালিকায় নেই: নতুন বই, একবার পুরো গ্রহণ করতে হবে।') };
}

// The person's answer to an ask: one of the editions shown, or null for "none of these". A person who has looked
// may choose between look-alikes; it is the cover and the spine that may not.
export function decide(result, edition, { catalogue }) {
  if (!result.ask) throw new Error('Nothing was asked.');
  if (edition === null) return { path: 'new', why: say('None of the editions shown: a new book.', 'দেখানো কোনোটিই নয়: নতুন বই।') };
  if (!result.ask.candidates.includes(edition)) throw new Error(`${edition} was not one of the editions shown.`);
  return known(catalogue.find((record) => record.id === edition), 'person', BY.person);
}

// The look-alike groups with two editions joined: a record copied from another without new photos has its cover
// and spine, so the two can only be told apart by barcode, title page or price.
export const joined = (groups, a, b) => {
  const touched = groups.filter((group) => group.includes(a) || group.includes(b));
  return [...groups.filter((group) => !touched.includes(group)), [...new Set([a, b, ...touched.flat()])].sort()];
};
