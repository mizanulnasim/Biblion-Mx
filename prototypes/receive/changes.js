// What changed on a known book. Once per title per delivery the person photographs where the price and the
// printing or edition are; what was read from it is
//   { price?, printing?, editionNumber?, year?, barcode? }
// (whole Taka; printing as a number or as printed, "reprint"; year the year of this printing; barcode the one the
// copy was recognised by, when it had one). It is compared with the record, and so is the delivery note's price.
//
// The owner's choice: price, printing, and the edition number where the book prints one. So a detail that was not
// read is not compared and not asked for; an edition number the record does not hold yet is filled in, not
// taken for a change.
//
// Decided here, and an open question for the owner: A CHANGE OF PRICE ALONE MAKES A NEW EDITION RECORD, copied
// from the old one, not a new price with a dated history on the same record. The shop's stock is kept by title
// and printed price, and the old copies on the shelf still carry the old printed price: with one record they
// could not be told from the new ones in a count, on a pick list or on the publisher's statement. The new record
// names the one it follows, and the two are look-alikes from then on (same cover, same spine).
import { readImprint } from '../intake/imprint.mjs';
import { bangla, naming, plain, say, taka, western } from './text.js';

const ORDINALS = [
  ['first', '1st', 'প্রথম', '১ম'], ['second', '2nd', 'দ্বিতীয়', '২য়'], ['third', '3rd', 'তৃতীয়', '৩য়'], ['fourth', '4th', 'চতুর্থ', '৪র্থ'],
  ['fifth', '5th', 'পঞ্চম', '৫ম'], ['sixth', '6th', 'ষষ্ঠ', '৬ষ্ঠ'], ['seventh', '7th', 'সপ্তম', '৭ম'], ['eighth', '8th', 'অষ্টম', '৮ম'],
  ['ninth', '9th', 'নবম', '৯ম'], ['tenth', '10th', 'দশম', '১০ম'],
].map((names) => names.map(plain));

// "Second printing", "৩য় মুদ্রণ", "11th" -> the number; other words ("reprint") stay as words; nothing -> null.
const ordinal = (value) => {
  if (Number.isInteger(value)) return value;
  const first = plain(value).split(' ')[0];
  if (!first) return null;
  const named = ORDINALS.findIndex((names) => names.includes(first));
  const figures = /^\d+/.exec(first);
  return named >= 0 ? named + 1 : figures ? Number(figures[0]) : plain(value);
};

// The recognised text of the price-and-printing photo -> what it says. The last printing line is this copy's:
// "... edition" or "সংস্করণ" gives the edition number, any other gives the printing.
export function readPricePhoto(text) {
  const read = readImprint(text);
  const last = read.printings?.at(-1);
  const number = last ? ordinal(last.text) : null;
  const edition = last && /edition|সংস্করণ/i.test(last.text.normalize('NFC'));
  return {
    ...(Number.isInteger(read.price) ? { price: read.price } : {}),
    ...(last && edition && Number.isInteger(number) ? { editionNumber: number } : {}),
    ...(last && !edition ? { printing: number } : {}),
    ...(last?.year ? { year: last.year } : {}),
  };
}

const FIELDS = {
  price: say('price', 'দাম'),
  printing: say('printing', 'মুদ্রণ'),
  editionNumber: say('edition number', 'সংস্করণ সংখ্যা'),
  year: say('year of printing', 'মুদ্রণের বছর'),
  barcode: say('barcode', 'বারকোড'),
};
const as = (field, value) => (field === 'printing' ? ordinal(value) : field === 'barcode' ? western(value).replace(/\D/g, '') : value);
const given = (value) => value !== undefined && value !== null && value !== '';

// The record beside what was seen ->
//   differences  [{ field, recorded, seen, from: 'book' | 'note' }]: what makes this a changed book
//   fills        [{ field, seen }]: printed on the book, not yet in the record; written into the same record
//   unread       the details the photo did not give (never asked for; the price is worth a second look)
//   note         { price, printed, differs }: the note's price beside the price printed on the book, which is
//                the publisher's matter whether or not the record changes
// A note's price that differs from the record counts as a change only while the book's own price is unread:
// once the book has been read, the book says what the book's price is.
export function compare(record, seen = {}, notePrice) {
  const differences = [];
  const fills = [];
  for (const field of Object.keys(FIELDS)) {
    if (!given(seen[field])) continue;
    if (!given(record[field])) { if (field !== 'price') fills.push({ field, seen: seen[field] }); continue; }
    if (as(field, record[field]) !== as(field, seen[field])) differences.push({ field, recorded: record[field], seen: seen[field], from: 'book' });
  }
  if (given(notePrice) && !given(seen.price) && given(record.price) && notePrice !== record.price) {
    differences.push({ field: 'price', recorded: record.price, seen: notePrice, from: 'note' });
  }
  const printed = given(seen.price) ? seen.price : record.price;
  return {
    differences,
    fills,
    unread: ['price', 'printing'].filter((field) => !given(seen[field])),
    note: given(notePrice) ? { price: notePrice, printed, differs: given(printed) && notePrice !== printed } : null,
  };
}

const shown = (field, value) => (field === 'price' ? taka(value) : say(String(value), bangla(value)));

// A changed book -> the new edition record: the old one copied, with ONLY the changed details different, and the
// card that says which. The weight is carried over to be confirmed: a copy is weighed again when something changed.
export function propose(record, differences, id) {
  if (!differences.length) throw new Error('Nothing changed.');
  const changed = differences.map(({ field }) => field);
  const lines = differences.map(({ field, recorded, seen, from }) => {
    const [was, now] = [shown(field, recorded), shown(field, seen)];
    const source = from === 'note' ? say(' (from the delivery note; the book was not read)', ' (চালান থেকে; বই থেকে পড়া যায়নি)') : say('', '');
    return say(`${FIELDS[field].en}: ${was.en} -> ${now.en}${source.en}`, `${FIELDS[field].bn}: ${was.bn} -> ${now.bn}${source.bn}`);
  });
  return {
    record: { ...record, ...Object.fromEntries(differences.map(({ field, seen }) => [field, as(field, seen)])), id, follows: record.id },
    changed,
    toConfirm: given(record.grams) ? ['grams'] : [],
    card: say(
      `${naming(record).en} has changed: ${lines.map((line) => line.en).join('; ')}. A new edition record is made with only this changed.`,
      `${naming(record).bn} বদলেছে: ${lines.map((line) => line.bn).join('; ')}। শুধু এটুকু বদলে নতুন সংস্করণের রেকর্ড হবে।`,
    ),
  };
}

// The newest of some twins: the one none of the others follows. Null when they are not one line of printings.
const newest = (records) => {
  const last = records.filter((record) => !records.some((other) => other.follows === record.id));
  return last.length === 1 ? last[0] : null;
};

// Twins that share a barcode and a title page (a book kept at two prices) -> the one the photo fits in every
// detail it gives. When it fits none of them the book has changed again, and the newest is the one it is set
// against. Null when the photo gave nothing or fits several, and then the person is asked.
export function pickByPhoto(records, seen) {
  if (!Object.keys(FIELDS).some((field) => given(seen[field]))) return null;
  const fitting = records.filter((record) => !compare(record, seen).differences.length);
  return fitting.length === 1 ? fitting[0] : fitting.length ? null : newest(records);
}

const SHARED = ['work', 'title', 'volume', 'author', 'subject', 'tags', 'description'];
// What a new book still needs once: its full intake.
export const NEEDS = Object.freeze(['photos', 'size', 'weight', 'details']);

// A known title in a new edition from another publisher or translator: a new book for its body, but what the two
// editions share is filled in from the known one, each such detail marked "to confirm". What the title page gave
// (publisher, translator) is the new edition's own.
export function newEditionOf(known, read, id) {
  const shared = SHARED.filter((field) => given(known[field]));
  const own = Object.fromEntries(['publisher', 'translator'].filter((field) => given(read[field])).map((field) => [field, read[field]]));
  return {
    record: { ...Object.fromEntries(shared.map((field) => [field, known[field]])), ...own, id },
    toConfirm: shared,
    needs: NEEDS,
    card: say(
      `A new edition of ${naming(known).en}. Filled in from it, to confirm: ${shared.join(', ')}. Still needed: ${NEEDS.join(', ')}.`,
      `${naming(known).bn}-এর নতুন সংস্করণ। সেখান থেকে বসানো হয়েছে, নিশ্চিত করুন: ${shared.join(', ')}। এখনও লাগবে: ছবি, মাপ, ওজন, বিবরণ।`,
    ),
  };
}
