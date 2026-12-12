// One delivery from a publisher, from the carton to the shelf, as a state that every step returns anew. Nothing
// is stored or sent: the state carries a queue of what is to be sent once there is a connection, and close()
// returns it. So the whole of it works on the phone with no internet.
//
//   start      with or without a delivery note
//   show       one copy of the next title -> known, changed, new, or a question   (showMore: more of the same copy)
//   answer     the person's answer to a question: one of the editions shown, or null for none of them
//   photo      the price-and-printing photo as read -> what changed, if anything  (notChanged: it was misread)
//   count      the copies, said, typed or scanned; checked against the note and, if weighed, the pile
//   damaged    some of them are damaged, and why
//   shelve     the scanned shelf label: holds, damaged copies and the rest are put down in the record
//   close      the summary per title and the totals for the publisher's statement
//
// The person is never held up: showing the next title puts the last one down as far as it got (copies not yet
// shelved are listed as such), and a title shown but never counted is listed, not lost. `state.card` always says,
// in English and Bangla, what was understood and what is wanted next.
//
// A waiting order is { order, edition, copies, at }: held copies go to the oldest first.
import { change, comparePlaces, parsePlace, readLabel, stockAt } from '../stock/places.js';
import { compare, NEEDS, newEditionOf, pickByPhoto, propose, readPricePhoto } from './changes.js';
import { againstNote, pileCheck, readCount } from './count.js';
import { answerLine, asks, builtLine, expectedList, lineCost, NEAR, TERMS } from './note.js';
import { decide, joined, recognise } from './recognise.js';
import { bangla, naming, say, similarity, taka } from './text.js';

const join = (...parts) => {
  const said = parts.filter(Boolean);
  return say(said.map((part) => part.en).join(' '), said.map((part) => part.bn).join(' '));
};
const sum = (rows, of) => rows.reduce((total, row) => total + of(row), 0);

export function start({ note = null, catalogue, groups = [], stock = [], waiting = [], who, at, terms = null, discount = 0, places = { held: 'HELD-1', damaged: 'DAMAGED-1' } }) {
  if (!who || !at) throw new Error('A delivery needs who received it and when.');
  if (terms !== null && !TERMS.includes(terms)) throw new Error('Bought or consignment?');
  if (parsePlace(places.held)?.kind !== 'held' || parsePlace(places.damaged)?.kind !== 'damaged') throw new Error('A delivery needs a held place and a damaged place.');
  const list = expectedList(note, catalogue);
  const open = asks(list);
  return {
    who, at, catalogue, groups, stock, waiting, places, terms, discount, list,
    hasNote: note !== null,
    current: null,
    entries: [],
    uncounted: [],
    queue: [],
    card: note
      ? join(say(`Delivery note ${list.number ?? ''} read: ${list.lines.length} titles.`, `চালান ${list.number ?? ''} পড়া হয়েছে: ${bangla(list.lines.length)}টি বই।`), ...open.map(({ ask }) => ask), say('Show the first book.', 'প্রথম বইটি দেখান।'))
      : say('No delivery note: the list is made as the books pass. Show the first book.', 'চালান নেই: বই দেখানোর সঙ্গে সঙ্গে তালিকা তৈরি হবে। প্রথম বইটি দেখান।'),
  };
}

// The answer to one of the note's near matches, given before or between books.
export const answerNote = (state, line, edition) => {
  const list = answerLine(state.list, line, edition);
  return { ...state, list, card: asks(list)[0]?.ask ?? say('The note is settled.', 'চালানের সব প্রশ্ন মিটেছে।') };
};

const byId = (state, id) => state.catalogue.find((record) => record.id === id);

// The id of a record copied from another: the first of the line with the next number after it.
const nextId = (state, record) => {
  const root = (r) => (r.follows && byId(state, r.follows) ? root(byId(state, r.follows)) : r);
  const first = root(record);
  return `${first.id}.${state.catalogue.filter((other) => root(other) === first).length + 1}`;
};

const wordsOf = (observation) => (observation.words && typeof observation.words === 'object' ? observation.words : {});

// The note's line a book belongs to: for a known edition its own line (or its earlier printing's, or a near match
// that showed it, which the book has then answered); for a new book an unmatched line with a title like its own.
const lineFor = (state, { record, title }) => {
  const open = (line) => !line.built;
  if (record) {
    const ids = [record.id, record.follows].filter(Boolean);
    return state.list.lines.find((line) => open(line) && ids.includes(line.edition))
      ?? state.list.lines.find((line) => open(line) && line.match === 'near' && line.candidates.some(({ id }) => ids.includes(id))) ?? null;
  }
  return title ? state.list.lines.find((line) => open(line) && line.match !== 'exact' && similarity(line.title, title) >= NEAR) ?? null : null;
};

// Everything that follows from what is known of the title in hand: its record, its line, what changed, and the card.
const understood = (state, current) => {
  const { recognition, observation, seen = {} } = current;
  if (recognition.path === 'ask') return { ...current, path: 'ask', card: recognition.ask.words };
  if (recognition.path === 'new') {
    const read = wordsOf(observation);
    const id = `NEW-${state.entries.filter((entry) => entry.path === 'new').length + 1}`;
    const draft = recognition.shares
      ? newEditionOf(byId(state, recognition.shares), read, id)
      : { record: { id, ...(read.title ? { title: read.title } : {}), ...(read.publisher ? { publisher: read.publisher } : {}) }, toConfirm: [], needs: NEEDS };
    if (Number.isInteger(seen.price)) draft.record.price = seen.price;
    if (observation.barcode) draft.record.barcode = String(observation.barcode);
    const line = lineFor(state, { title: read.title });
    const next = recognition.ask
      ? say('Choose one, or say it is none of them.', 'একটি বেছে নিন, অথবা বলুন কোনোটিই নয়।')
      : say('Count the copies now; it is taken in fully afterwards and is not sold until then.', 'এখন কপি গুনুন; পরে পুরো গ্রহণ করা হবে, তার আগে বিক্রি হবে না।');
    return { ...current, path: 'new', record: null, draft, line, check: null, proposal: null, card: join(draft.card ?? recognition.why, next) };
  }
  const record = byId(state, recognition.edition);
  const line = lineFor(state, { record });
  const check = compare(record, { ...seen, barcode: observation.barcode }, line?.unitPrice);
  const differences = current.overruled ? [] : check.differences;
  const proposal = differences.length ? propose(record, differences, nextId(state, record)) : null;
  const price = check.note?.differs
    ? say(`The note prices it at ${taka(check.note.price).en}; the book says ${taka(check.note.printed).en}.`, `চালানে দাম ${taka(check.note.price).bn}; বইয়ে ${taka(check.note.printed).bn}।`)
    : null;
  const found = proposal ? proposal.card
    : !current.seen ? say('Photograph the price and printing.', 'দাম ও মুদ্রণের ছবি তুলুন।')
      : check.unread.includes('price') ? say('The price could not be read from the photo; nothing else differs.', 'ছবি থেকে দাম পড়া যায়নি; আর কিছু আলাদা নয়।')
        : say('Price and printing as recorded.', 'দাম ও মুদ্রণ রেকর্ডের মতোই।');
  const next = current.seen || proposal ? say('Count the copies.', 'কপি গুনুন।') : null;
  return { ...current, path: proposal ? 'changed' : 'known', record, draft: null, line, check, proposal, card: join(recognition.why, found, price, next) };
};

const held = (current) => sum(current.plan?.holds ?? [], (hold) => hold.copies);
const spoiled = (current) => sum(current.damaged, (pile) => pile.copies);

// Where the counted copies go: the waiting orders first, oldest first; the damaged apart; the rest to the shelf
// where the other copies already are (for a changed book, where its earlier printing is), or none: asked.
const planned = (state, current) => {
  const ids = [current.record?.id, current.record?.follows, current.proposal?.record.id].filter(Boolean);
  let left = current.copies - spoiled(current);
  const holds = [];
  const stillWaiting = [];
  for (const order of state.waiting.filter((o) => ids.includes(o.edition) && o.copies > 0).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) {
    const copies = Math.min(order.copies, left);
    left -= copies;
    if (copies) holds.push({ order: order.order, copies });
    if (copies < order.copies) stillWaiting.push({ order: order.order, copies: order.copies - copies });
  }
  const here = current.record ? [...(stockAt(state.stock).byBook.get(current.record.id) ?? [])].filter(([place]) => parsePlace(place).kind === 'shelf') : [];
  const shelf = here.sort((a, b) => b[1] - a[1] || comparePlaces(a[0], b[0]))[0]?.[0] ?? null;
  return { holds, stillWaiting, rest: left, shelf };
};

const planWords = (state, current) => {
  const { holds, stillWaiting, rest, shelf } = current.plan;
  const bad = spoiled(current);
  return join(
    ...holds.map(({ order, copies }) => say(`Set ${copies} aside for order ${order}.`, `${bangla(copies)} কপি অর্ডার ${order}-এর জন্য আলাদা রাখুন।`)),
    ...stillWaiting.map(({ order, copies }) => say(`Order ${order} still waits for ${copies}.`, `অর্ডার ${order} আরও ${bangla(copies)} কপির অপেক্ষায়।`)),
    bad ? say(`${bad} damaged: to ${state.places.damaged}.`, `${bangla(bad)} কপি নষ্ট: ${state.places.damaged}-এ রাখুন।`) : null,
    !rest ? say('Nothing is left for the shelf. Show the next book.', 'তাকে রাখার মতো কিছু বাকি নেই। পরের বইটি দেখান।')
      : shelf ? say(`${rest} for shelf ${shelf}, where the others are: scan its label.`, `${bangla(rest)} কপি ${shelf} তাকে, যেখানে বাকিগুলো আছে: তাকের লেবেল স্ক্যান করুন।`)
        : say(`${rest} for a shelf. It has no place yet: scan the label of the shelf you choose.`, `${bangla(rest)} কপি তাকে যাবে। এর জায়গা এখনও ঠিক নেই: যে তাকে রাখবেন তার লেবেল স্ক্যান করুন।`),
  );
};

// A line of the note that matched nothing, now that its new book has been shown.
const named = (list, number, edition) => ({
  ...list,
  lines: list.lines.map(({ ask, ...line }) => (line.line === number ? { ...line, match: 'exact', edition, candidates: [] } : { ...line, ...(ask ? { ask } : {}) })),
});

// The title in hand written down as far as it got. `place` is the confirmed shelf, or null: not shelved yet.
const putDown = (state, place) => {
  const current = state.current;
  if (!current) return state;
  if (!current.copies) {
    const shown = current.record ? naming(current.record) : say(current.draft?.record.title ?? 'a book not named', current.draft?.record.title ?? 'নাম জানা যায়নি এমন বই');
    return { ...state, current: null, uncounted: [...state.uncounted, { words: shown, path: current.path }] };
  }
  const { record, proposal, draft, plan, check } = current;
  const base = proposal?.record ?? record ?? draft.record;
  const filled = { ...base, ...(record && !current.overruled ? Object.fromEntries(check.fills.map(({ field, seen }) => [field, seen])) : {}) };
  const bad = spoiled(current);
  const queue = [];
  let { catalogue, groups, stock, list } = state;

  if (proposal) {
    catalogue = [...catalogue, filled];
    groups = joined(groups, record.id, filled.id);
    queue.push({ type: 'new-edition', record: filled, follows: record.id, changed: proposal.changed, toConfirm: proposal.toConfirm });
  } else if (record) {
    if (check.fills.length && !current.overruled) {
      catalogue = catalogue.map((other) => (other === record ? filled : other));
      queue.push({ type: 'details-filled', edition: record.id, fields: check.fills.map(({ field }) => field) });
    }
  } else {
    catalogue = [...catalogue, filled];
    queue.push({ type: 'new-book', record: filled, toConfirm: draft.toConfirm, needs: draft.needs });
  }

  let line = current.line;
  const printed = check?.note?.printed ?? (Number.isInteger(current.seen?.price) ? current.seen.price : filled.price ?? null);
  if (!state.hasNote) {
    list = builtLine(list, { title: filled.title ?? '', quantity: current.copies, unitPrice: printed, terms: state.terms, discount: state.discount, edition: filled.id });
    line = list.lines.at(-1);
  } else if (line && line.match !== 'exact') {
    list = record ? answerLine(list, line.line, line.candidates.find(({ id }) => id === record.id || id === record.follows).id) : named(list, line.line, filled.id);
  }

  const shelved = place ? plan.rest : 0;
  for (const [where, copies] of [[state.places.held, held(current)], [state.places.damaged, bad], [place, shelved]]) {
    if (copies) stock = change(stock, filled.id, where, copies);
  }
  const waiting = state.waiting.map((order) => {
    const hold = plan.holds.find((h) => h.order === order.order);
    return hold ? { ...order, copies: order.copies - hold.copies } : order;
  });
  const stamp = { who: state.who, at: state.at, edition: filled.id };
  queue.push({ type: 'receipt', ...stamp, copies: current.copies, countedBy: current.countBy, line: line?.line ?? null, terms: line?.terms ?? null, unitPrice: line?.unitPrice ?? null });
  plan.holds.forEach((hold) => queue.push({ type: 'hold', ...stamp, ...hold, place: state.places.held }));
  current.damaged.forEach((pile) => queue.push({ type: 'damage', ...stamp, ...pile, place: state.places.damaged }));
  if (shelved) queue.push({ type: 'place', ...stamp, copies: shelved, place });

  const entry = {
    edition: filled.id,
    title: [filled.title, filled.volume].filter(Boolean).join(' '),
    path: current.path,
    by: current.recognition.by ?? null,
    line: line?.line ?? null,
    copies: current.copies,
    damaged: current.damaged,
    holds: plan.holds,
    place,
    shelved,
    unshelved: plan.rest - shelved,
    changed: proposal?.changed ?? [],
    priceDiffers: Boolean(check?.note?.differs),
    ...(record && proposal ? { follows: record.id } : {}),
    ...(current.pile ? { pile: current.pile.verdict } : {}),
    ...(current.strays ? { strays: current.strays } : {}),
  };
  return { ...state, catalogue, groups, stock, list, waiting, current: null, entries: [...state.entries, entry], queue: [...state.queue, ...queue] };
};

const shown = (state, observation) => {
  const current = understood(state, { observation, recognition: recognise(observation, state), damaged: [] });
  return { ...state, current, card: current.card };
};

// One copy of the next title. The title before it is put down as far as it got.
export const show = (state, observation) => shown(putDown(state, null), observation);

// More of the copy in hand (its barcode, its title page) after a question.
export const showMore = (state, observation) => {
  if (!state.current) return show(state, observation);
  const next = shown(state, { ...state.current.observation, ...observation });
  return { ...next, current: understood(next, { ...next.current, seen: state.current.seen }) };
};

const need = (state, what) => ({ ...state, card: what });
const FIRST = say('Show a book first.', 'আগে একটি বই দেখান।');

// The answer to the question on the card: the edition chosen, or null for "none of these".
export const answer = (state, edition) => {
  if (!state.current?.recognition.ask) return need(state, say('Nothing is being asked.', 'এখন কোনো প্রশ্ন নেই।'));
  const current = understood(state, { ...state.current, overruled: false, recognition: decide(state.current.recognition, edition, state) });
  return { ...state, current, card: current.card };
};

// The price-and-printing photo, as read or as its recognised text. Between twins it also says which one this is.
export const photo = (state, read) => {
  if (!state.current) return need(state, FIRST);
  const seen = typeof read === 'string' ? readPricePhoto(read) : read;
  const { recognition } = state.current;
  const twin = recognition.ask?.kind === 'which' ? pickByPhoto(recognition.ask.candidates.map((id) => byId(state, id)), seen) : null;
  const current = understood(state, { ...state.current, seen, overruled: false, recognition: twin ? decide(recognition, twin.id, state) : recognition });
  const withPlan = current.copies ? { ...current, plan: planned(state, current) } : current;
  return { ...state, current: withPlan, card: current.card };
};

// The card said something changed and it has not: the photo was misread. The book stays the known edition.
export const notChanged = (state) => {
  if (state.current?.path !== 'changed') return need(state, say('Nothing is marked as changed.', 'কিছুই বদলেছে বলে ধরা হয়নি।'));
  const current = understood(state, { ...state.current, overruled: true });
  const withPlan = current.copies ? { ...current, plan: planned(state, current) } : current;
  return { ...state, current: withPlan, card: join(say('Kept as the known edition; nothing changed.', 'চেনা সংস্করণ হিসেবেই রাখা হলো; কিছু বদলায়নি।'), current.copies ? planWords(state, withPlan) : say('Count the copies.', 'কপি গুনুন।')) };
};

// The copies: { said } | { typed } | { scans }, with { pileGrams } when the pile was put on the scale. Giving the
// count accepts what the card shows (a change, a new book); notChanged() or answer() put it right before or after.
export const count = (state, { pileGrams, ...given }) => {
  if (!state.current) return need(state, FIRST);
  if (state.current.path === 'ask') return need(state, join(say('Which book this is must be settled first.', 'আগে ঠিক করতে হবে এটি কোন বই।'), state.current.recognition.ask.words));
  const target = state.current.proposal?.record ?? state.current.record ?? state.current.draft.record;
  const counted = readCount(given, target);
  if (!counted.copies) return need(state, counted.ask);
  const { line } = state.current;
  const noteCheck = line ? againstNote(counted.copies + sum(state.entries.filter((entry) => entry.line === line.line), (entry) => entry.copies), line.quantity) : null;
  const pile = pileGrams === undefined ? null : pileCheck({ pileGrams, copyGrams: target.grams, counted: counted.copies });
  const base = { ...state.current, copies: counted.copies, countBy: counted.by, noteCheck, pile, ...(counted.strays ? { strays: counted.strays } : {}) };
  const bounded = { ...base, damaged: spoiled(base) > base.copies ? [] : base.damaged };
  const current = { ...bounded, plan: planned(state, bounded) };
  const strays = counted.strays ? say(`${counted.strays.length} in the pile had another barcode: put them aside and show them as their own title.`, `স্তূপের ${bangla(counted.strays.length)}টিতে অন্য বারকোড: সরিয়ে রেখে আলাদা বই হিসেবে দেখান।`) : null;
  const said = noteCheck?.words ?? say(`${counted.copies} copies.`, `${bangla(counted.copies)} কপি।`);
  return { ...state, current, card: join(said, pile?.words, strays, planWords(state, current)) };
};

// Some of the counted copies are damaged; they go to the damaged place with the reason, for return to the publisher.
export const damaged = (state, copies, reason) => {
  const current = state.current;
  if (!current?.copies) return need(state, say('Count the copies first.', 'আগে কপি গুনুন।'));
  if (!Number.isInteger(copies) || copies < 1 || spoiled(current) + copies > current.copies) return need(state, say(`Not a number of damaged copies out of ${current.copies}.`, `${bangla(current.copies)} কপির মধ্যে নষ্ট কপির সংখ্যা ঠিক নয়।`));
  if (!reason) return need(state, say('What is the damage? It goes to the publisher with the copies.', 'কী ক্ষতি হয়েছে? কপির সঙ্গে তা প্রকাশককে জানানো হবে।'));
  const marked = { ...current, damaged: [...current.damaged, { copies, reason }] };
  const next = { ...marked, plan: planned(state, marked) };
  return { ...state, current: next, card: planWords(state, next) };
};

// The scanned shelf label confirms where the rest go, and the title is put down. A label other than the one
// proposed is taken as it is: the person is standing at the shelf. With nothing left for a shelf no label is needed.
export const shelve = (state, scan) => {
  const current = state.current;
  if (!current?.copies) return need(state, say('Count the copies first.', 'আগে কপি গুনুন।'));
  const done = say('Recorded. Show the next book.', 'লেখা হয়েছে। পরের বইটি দেখান।');
  if (!current.plan.rest) return { ...putDown(state, null), card: done };
  const place = readLabel(scan);
  const kind = place && parsePlace(place).kind;
  if (!place) return need(state, say('That is not a place label. Scan the label on the shelf.', 'এটি জায়গার লেবেল নয়। তাকের লেবেলটি স্ক্যান করুন।'));
  if (kind === 'held' || kind === 'damaged') return need(state, say('That place is for held or damaged copies. Scan a shelf.', 'ওই জায়গা আলাদা রাখা বা নষ্ট কপির জন্য। একটি তাক স্ক্যান করুন।'));
  const moved = current.plan.shelf && current.plan.shelf !== place ? say(`Put at ${place}, not ${current.plan.shelf}.`, `${current.plan.shelf} নয়, ${place}-এ রাখা হলো।`) : null;
  return { ...putDown(state, place), card: join(moved, done) };
};

const FLAGS = {
  short: say('short', 'কম'),
  extra: say('extra', 'বেশি'),
  'wrong book': say('not on the note', 'চালানে নেই'),
  damaged: say('damaged', 'নষ্ট'),
  'price differs': say('price differs from the note', 'দাম চালানের সঙ্গে মেলে না'),
  new: say('new book, to be taken in', 'নতুন বই, গ্রহণ বাকি'),
  changed: say('changed: new edition record', 'বদলেছে: নতুন সংস্করণের রেকর্ড'),
  'not shelved': say('not shelved yet', 'এখনও তাকে রাখা হয়নি'),
};

const row = (title, line, entries, hasNote) => {
  const received = sum(entries, (entry) => entry.copies);
  const bad = sum(entries, (entry) => sum(entry.damaged, (pile) => pile.copies));
  const noted = line && !line.built ? line.quantity : null;
  const flags = [
    noted !== null && received < noted && 'short',
    noted !== null && received > noted && 'extra',
    hasNote && !line && 'wrong book',
    bad > 0 && 'damaged',
    entries.some((entry) => entry.priceDiffers) && 'price differs',
    entries.some((entry) => entry.path === 'new') && 'new',
    entries.some((entry) => entry.path === 'changed') && 'changed',
    entries.some((entry) => entry.unshelved > 0) && 'not shelved',
  ].filter(Boolean);
  const gap = noted === null ? 0 : Math.abs(received - noted);
  const counts = noted === null
    ? say(`received ${received}`, `পাওয়া গেছে ${bangla(received)}`)
    : say(`noted ${noted}, received ${received}`, `চালানে ${bangla(noted)}, পাওয়া গেছে ${bangla(received)}`);
  const tell = (flag, language) => `${FLAGS[flag][language]}${flag === 'short' || flag === 'extra' ? ` ${language === 'en' ? gap : bangla(gap)}` : flag === 'damaged' ? ` ${language === 'en' ? bad : bangla(bad)}` : ''}`;
  return {
    title,
    line: line?.line ?? null,
    terms: line?.terms ?? null,
    editions: [...new Set(entries.map((entry) => entry.edition))],
    noted,
    received,
    damaged: bad,
    reasons: entries.flatMap((entry) => entry.damaged.map((pile) => pile.reason)),
    flags,
    words: say(
      `${title}: ${counts.en}${flags.length ? `: ${flags.map((flag) => tell(flag, 'en')).join('; ')}` : ''}.`,
      `${title}: ${counts.bn}${flags.length ? `: ${flags.map((flag) => tell(flag, 'bn')).join('; ')}` : ''}।`,
    ),
  };
};

// The end of the delivery: the title in hand is put down, then
//   summary    one row per title, with what the publisher is to be told: short, extra, wrong book, damaged,
//              price differs, new, changed (and "not shelved", which is the shop's own matter)
//   totals     for the publisher's statement, bought and consignment apart: what the note says, what was received
//              in good order at the note's prices, and what goes back damaged. Nothing is settled here: the
//              differences are listed for the publisher
//   uncounted  titles shown but never counted
//   asks       near matches on the note that no book and no person answered
//   queue      everything to send when there is a connection
export function close(state) {
  const done = putDown(state, null);
  const summary = [
    ...done.list.lines.map((line) => row(line.title, line, done.entries.filter((entry) => entry.line === line.line), done.hasNote)),
    ...done.entries.filter((entry) => entry.line === null).map((entry) => row(entry.title || entry.edition, null, [entry], done.hasNote)),
  ];
  const totals = {};
  for (const line of done.list.lines) {
    const key = line.terms ?? 'unstated';
    const total = totals[key] ??= { noted: { copies: 0, amount: 0 }, received: { copies: 0, amount: 0 }, damaged: { copies: 0, amount: 0 } };
    const result = summary.find((r) => r.line === line.line);
    const priced = Number.isInteger(line.unitPrice);
    const add = (part, copies) => { part.copies += copies; part.amount += priced ? lineCost(line, copies) : 0; };
    if (!line.built) add(total.noted, line.quantity);
    add(total.received, result.received - result.damaged);
    add(total.damaged, result.damaged);
  }
  const notOnNote = sum(summary.filter((r) => r.flags.includes('wrong book')), (r) => r.received);
  const queue = [...done.queue, { type: 'delivery-closed', who: done.who, at: done.at, publisher: done.list.publisher, note: done.list.number, totals }];
  const flagged = summary.filter((r) => r.flags.length).length;
  return {
    state: done,
    summary,
    totals,
    notOnNote,
    uncounted: done.uncounted,
    asks: asks(done.list),
    queue,
    card: say(
      `Delivery closed: ${summary.length} titles, ${flagged} with something to settle. ${queue.length} things wait to be sent.`,
      `ডেলিভারি শেষ: ${bangla(summary.length)}টি বই, ${bangla(flagged)}টিতে মীমাংসার কিছু আছে। ${bangla(queue.length)}টি তথ্য পাঠানোর অপেক্ষায়।`,
    ),
  };
}
