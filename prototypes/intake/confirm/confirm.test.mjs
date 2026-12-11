// node --test confirm.test.mjs : the confirm card's rules, on small made-up books and on the sample file.
import test from 'node:test'; import assert from 'node:assert/strict';
import './confirm.js'; import './data.js';

const C = globalThis.BiblionConfirm, SAMPLE = globalThis.BiblionSample;

const sure = (value, source = 'book') => ({ value, source });
const fields = (over = {}) => ({
  title: sure('Kite Season'), writer: sure('Pola Dighi'), publisher: sure('Tin Pata'), isbn: sure('9789840000017'),
  price: sure('200'), pages: sure('96'), language: sure('en'), binding: sure('paperback'), size: sure('120×180×9', 'measure'),
  ...over,
});
const disagree = { doubt: 'disagree', candidates: [{ value: '350', source: 'book' }, { value: '320', source: 'record' }] };
const unread = { doubt: 'unread', candidates: [] };
const books = () => [
  { id: 'a', fields: fields({ price: disagree, pages: unread }) },
  { id: 'b', fields: fields() },
  { id: 'c', fields: fields({ title: unread }) },
];
const start = () => C.startSession(books());
const book = (s, id) => s.books.find((b) => b.id === id);
const ids = (list) => list.map((b) => b.id);

test('only books with a doubted field need a person', () => {
  const s = start();
  assert.deepEqual(ids(C.toCheck(s)), ['a', 'c']);
  assert.deepEqual(ids(C.saved(s)), ['b']);
  assert.deepEqual(C.doubted(book(s, 'a')), ['price', 'pages']);
  assert.deepEqual(C.doubted(book(s, 'b')), []);
});

test('a card is complete only when every doubted field has a value', () => {
  let s = start();
  assert.deepEqual(C.missing(book(s, 'a')), ['price', 'pages']);
  assert.equal(C.isComplete(book(s, 'a')), false);
  s = C.choose(s, 'a', 'price', 1);
  assert.deepEqual(C.missing(book(s, 'a')), ['pages']);
  s = C.typeValue(s, 'a', 'pages', '212');
  assert.equal(C.isComplete(book(s, 'a')), true);
  assert.equal(C.isComplete(book(s, 'b')), true);
});

test('choosing a candidate keeps its value and where it came from', () => {
  const s = C.choose(start(), 'a', 'price', 1);
  assert.deepEqual(book(s, 'a').fields.price.chosen, { value: '320', source: 'record' });
  assert.equal(book(s, 'a').fields.price.doubt, 'disagree');
});

test('a choice changes nothing in the state it came from', () => {
  const s0 = start(), before = JSON.stringify(s0);
  C.confirm(C.typeValue(C.choose(s0, 'a', 'price', 0), 'a', 'pages', '12'), 'a');
  assert.equal(JSON.stringify(s0), before);
});

test('a choice that changes nothing gives the same state back', () => {
  const s = C.choose(start(), 'a', 'price', 0);
  assert.equal(C.choose(s, 'a', 'price', 0), s);
  assert.equal(C.choose(s, 'a', 'price', 7), s);
  assert.equal(C.choose(s, 'a', 'title', 0), s);
  assert.equal(C.choose(s, 'nobody', 'price', 0), s);
  assert.equal(C.typeValue(s, 'b', 'price', '5'), s);
});

test('a typed value is the person\'s and replaces a tapped one; a tap clears the typing', () => {
  let s = C.choose(start(), 'a', 'price', 0);
  s = C.typeValue(s, 'a', 'price', ' ৩৪০ ');
  assert.deepEqual(book(s, 'a').fields.price.chosen, { value: '340', source: 'person' });
  assert.equal(book(s, 'a').fields.price.typed, ' ৩৪০ ');
  s = C.choose(s, 'a', 'price', 1);
  assert.equal(book(s, 'a').fields.price.typed, '');
  assert.equal(book(s, 'a').fields.price.chosen.source, 'record');
});

test('typing that cannot be the value leaves the field empty and says why', () => {
  let s = C.typeValue(start(), 'a', 'price', 'three hundred');
  assert.equal(book(s, 'a').fields.price.chosen, undefined);
  assert.equal(book(s, 'a').fields.price.typed, 'three hundred');
  assert.deepEqual(C.missing(book(s, 'a')), ['price', 'pages']);
  assert.deepEqual(C.parseTyped('price', 'three hundred'), { ok: false, why: 'number' });
  s = C.typeValue(s, 'a', 'price', '');
  assert.equal(book(s, 'a').fields.price.chosen, undefined);
});

test('what may be typed, field by field', () => {
  const ok = (f, text, value) => assert.deepEqual(C.parseTyped(f, text), { ok: true, value }, `${f}: ${text}`);
  const no = (f, text, why) => assert.deepEqual(C.parseTyped(f, text), { ok: false, why }, `${f}: ${text}`);
  ok('title', '  নদীর   ধারে ', 'নদীর ধারে'); no('title', '   ', 'empty'); no('writer', '', 'empty');
  ok('price', '৳ 350', '350'); ok('price', '৩৫০', '350'); no('price', '0', 'number'); no('price', '35o', 'number');
  ok('pages', '212', '212'); no('pages', '21 2 pages', 'number'); no('pages', '12345', 'number');
  ok('isbn', '978-984-0000-01-7', '9789840000017'); ok('isbn', '০৯৮৪০০০০১X', '098400001X');
  no('isbn', '978984', 'isbn'); no('isbn', '97898400000X7', 'isbn');
  ok('size', '140 x 215 x 18', '140×215×18'); ok('size', '১৪০×২১৫×১৮ mm', '140×215×18'); ok('size', '140,215,18', '140×215×18');
  no('size', '140 215', 'size'); no('size', '140×0×18', 'size');
  ok('language', 'bn', 'bn'); no('language', 'Bangla', 'option'); ok('binding', 'hardcover', 'hardcover');
});

test('an incomplete card cannot be confirmed', () => {
  const s = C.choose(start(), 'a', 'price', 0);
  assert.equal(C.confirm(s, 'a'), s);
  assert.equal(C.confirm(s, 'b'), s);
});

test('confirming saves the card with the chosen values and their sources', () => {
  let s = C.typeValue(C.choose(start(), 'a', 'price', 0), 'a', 'pages', '212');
  s = C.confirm(s, 'a');
  assert.deepEqual(ids(C.toCheck(s)), ['c']);
  assert.deepEqual(ids(C.saved(s)), ['a', 'b']);
  assert.deepEqual(book(s, 'a').fields.price, { value: '350', source: 'book', confirmed: true });
  assert.deepEqual(book(s, 'a').fields.pages, { value: '212', source: 'person', confirmed: true });
  assert.deepEqual(book(s, 'a').fields.title, sure('Kite Season'));
  assert.equal(book(s, 'a').confirmed, true);
  assert.equal(book(s, 'b').confirmed, undefined);
});

test('confirm all takes every complete card and leaves the rest', () => {
  let s = C.typeValue(start(), 'c', 'title', 'Paper Boats');
  assert.deepEqual(C.ready(s), ['c']);
  s = C.typeValue(C.choose(s, 'a', 'price', 1), 'a', 'pages', '90');
  assert.deepEqual(C.ready(s), ['a', 'c']);
  const done = C.confirmAll(s);
  assert.deepEqual(C.toCheck(done), []);
  assert.deepEqual(ids(C.toCheck(C.undo(done))), ['a', 'c']);
  const none = start();
  assert.equal(C.confirmAll(none), none);
});

test('undo goes back one step at a time, to the very start', () => {
  const s0 = start();
  assert.equal(C.canUndo(s0), false);
  assert.equal(C.undo(s0), s0);
  const s1 = C.choose(s0, 'a', 'price', 0), s2 = C.typeValue(s1, 'a', 'pages', '212'), s3 = C.confirm(s2, 'a');
  assert.equal(C.canUndo(s3), true);
  const u2 = C.undo(s3);
  assert.deepEqual(u2.books, s2.books);
  const u1 = C.undo(u2);
  assert.deepEqual(u1.books, s1.books);
  const u0 = C.undo(u1);
  assert.deepEqual(u0.books, s0.books);
  assert.equal(C.canUndo(u0), false);
});

test('typing in one field is one step to undo, however many letters', () => {
  let s = C.choose(start(), 'a', 'price', 0);
  for (const text of ['2', '21', '212']) s = C.typeValue(s, 'a', 'pages', text);
  assert.equal(book(s, 'a').fields.pages.chosen.value, '212');
  s = C.undo(s);
  assert.equal(book(s, 'a').fields.pages.chosen, undefined);
  assert.equal(book(s, 'a').fields.price.chosen.value, '350');
  s = C.typeValue(C.typeValue(s, 'a', 'pages', '9'), 'c', 'title', 'P');
  s = C.typeValue(s, 'a', 'pages', '96');
  assert.equal(book(C.undo(s), 'a').fields.pages.chosen.value, '9');
});

test('a saved book can be sent back for checking, complete as it stands', () => {
  let s = C.reopenBook(start(), 'b');
  assert.deepEqual(ids(C.toCheck(s)), ['a', 'b', 'c']);
  assert.equal(book(s, 'b').reopened, true);
  assert.equal(C.isComplete(book(s, 'b')), true);
  assert.equal(C.reopenBook(s, 'b'), s);
  s = C.confirm(s, 'b');
  assert.deepEqual(ids(C.saved(s)), ['b']);
  assert.equal(book(s, 'b').reopened, undefined);
});

test('a sure field on a card can be opened for changing; it keeps its value until another is given', () => {
  let s = C.reopenField(start(), 'c', 'writer');
  const f = book(s, 'c').fields.writer;
  assert.deepEqual(f, { doubt: 'reopened', candidates: [{ value: 'Pola Dighi', source: 'book' }], chosen: { value: 'Pola Dighi', source: 'book' } });
  assert.deepEqual(C.missing(book(s, 'c')), ['title']);
  assert.equal(C.reopenField(s, 'c', 'writer'), s);
  assert.equal(C.reopenField(s, 'b', 'writer'), s);
  s = C.typeValue(s, 'c', 'writer', 'Pola Dighee');
  s = C.confirm(C.typeValue(s, 'c', 'title', 'Paper Boats'), 'c');
  assert.deepEqual(book(s, 'c').fields.writer, { value: 'Pola Dighee', source: 'person', confirmed: true });
});

// Correcting the shop's record, where the book and the record disagree and the person does not take the record's value.
const pagesDisagree = { doubt: 'disagree', candidates: [{ value: '212', source: 'book' }, { value: '224', source: 'record' }] };
const twoSources = () => C.startSession([
  { id: 'd', fields: fields({ price: disagree, pages: pagesDisagree, title: { doubt: 'unread', candidates: [{ value: 'Kite Season', source: 'model' }] } }) },
]);

test('correcting the record is offered only when the chosen value differs from the record\'s', () => {
  let s = twoSources();
  assert.equal(C.recordFix(book(s, 'd'), 'pages'), null, 'nothing chosen yet');
  s = C.choose(s, 'd', 'pages', 1);
  assert.equal(C.recordFix(book(s, 'd'), 'pages'), null, 'the record\'s own value');
  s = C.typeValue(s, 'd', 'pages', '224');
  assert.equal(C.recordFix(book(s, 'd'), 'pages'), null, 'typed, but the same as the record');
  s = C.choose(s, 'd', 'title', 0);
  assert.equal(C.recordFix(book(s, 'd'), 'title'), null, 'no record value');
  assert.equal(C.recordFix(book(s, 'd'), 'writer'), null, 'a sure field');
});

test('it is on by default for every detail except price', () => {
  let s = C.choose(C.choose(twoSources(), 'd', 'pages', 0), 'd', 'price', 0);
  assert.equal(C.recordFix(book(s, 'd'), 'pages'), true);
  assert.equal(C.recordFix(book(s, 'd'), 'price'), false);
  s = C.typeValue(C.typeValue(s, 'd', 'pages', '216'), 'd', 'price', '340');
  assert.equal(C.recordFix(book(s, 'd'), 'pages'), true);
  assert.equal(C.recordFix(book(s, 'd'), 'price'), false);
});

test('the person can turn it on or off; the setting stays while the value is changed, and undo takes it back', () => {
  const s1 = C.choose(C.choose(twoSources(), 'd', 'pages', 0), 'd', 'price', 0);
  const s2 = C.setRecordFix(s1, 'd', 'pages', false), s3 = C.setRecordFix(s2, 'd', 'price', true);
  assert.equal(C.recordFix(book(s3, 'd'), 'pages'), false);
  assert.equal(C.recordFix(book(s3, 'd'), 'price'), true);
  assert.equal(C.recordFix(book(C.typeValue(s3, 'd', 'pages', '216'), 'd'), 'pages'), false);
  assert.equal(C.recordFix(book(C.undo(s3), 'd'), 'price'), false);
  assert.equal(C.recordFix(book(C.undo(C.undo(s3)), 'd'), 'pages'), true);
  assert.equal(C.setRecordFix(s3, 'd', 'price', true), s3, 'nothing to change');
  assert.equal(C.setRecordFix(s1, 'd', 'title', true), s1, 'no record to correct');
  const tookRecord = C.choose(s1, 'd', 'pages', 1);
  assert.equal(C.setRecordFix(tookRecord, 'd', 'pages', false), tookRecord, 'not offered');
});

test('a confirmed card reports which details of the record are to be corrected', () => {
  let s = C.choose(C.choose(C.choose(twoSources(), 'd', 'pages', 0), 'd', 'price', 0), 'd', 'title', 0);
  assert.equal(book(s, 'd').fixRecord, undefined);
  const plain = C.confirm(s, 'd');
  assert.deepEqual(book(plain, 'd').fixRecord, ['pages']);
  assert.deepEqual(book(plain, 'd').fields.pages, { value: '212', source: 'book', confirmed: true });
  assert.equal(book(C.undo(plain), 'd').fixRecord, undefined);
  const both = C.confirm(C.setRecordFix(s, 'd', 'price', true), 'd');
  assert.deepEqual(book(both, 'd').fixRecord, ['price', 'pages']);
  const record = C.confirm(C.choose(C.choose(s, 'd', 'pages', 1), 'd', 'price', 1), 'd');
  assert.deepEqual(book(record, 'd').fixRecord, []);
  const all = C.confirmAll(C.setRecordFix(s, 'd', 'pages', false));
  assert.deepEqual(book(all, 'd').fixRecord, []);
});

test('a card sent back and confirmed again keeps what it reported', () => {
  let s = C.confirm(C.choose(C.choose(C.choose(twoSources(), 'd', 'pages', 0), 'd', 'price', 1), 'd', 'title', 0), 'd');
  s = C.confirm(C.reopenBook(s, 'd'), 'd');
  assert.deepEqual(book(s, 'd').fixRecord, ['pages']);
});

// "Measure again": a book whose size is doubted goes back to the light-box queue instead of being settled here.
const sizeDoubt = { doubt: 'photos', candidates: [{ value: '129×198×18', source: 'measure' }, { value: '129×198×31', source: 'measure' }] };
const withSizeDoubt = () => C.startSession([...books(), { id: 'e', fields: fields({ size: sizeDoubt }) }]);

test('a card whose size is doubted can be marked to measure again; it is then neither to check nor saved', () => {
  const s0 = withSizeDoubt(), s = C.remeasure(s0, 'e');
  assert.deepEqual(ids(C.toCheck(s)), ['a', 'c']);
  assert.deepEqual(ids(C.saved(s)), ['b']);
  assert.deepEqual(ids(C.toRemeasure(s)), ['e']);
  assert.equal(book(s, 'e').confirmed, undefined);
  assert.deepEqual(book(s, 'e').fields, book(s0, 'e').fields);
  assert.deepEqual(ids(C.toRemeasure(s0)), []);
});

test('measure again is only for a card to check whose size is doubted', () => {
  const s = withSizeDoubt();
  assert.equal(C.remeasure(s, 'a'), s, 'doubts, but not about the size');
  assert.equal(C.remeasure(s, 'b'), s, 'a saved book');
  assert.equal(C.remeasure(s, 'nobody'), s);
  const marked = C.remeasure(s, 'e');
  assert.equal(C.remeasure(marked, 'e'), marked, 'already marked');
  const opened = C.reopenField(s, 'c', 'size');
  assert.deepEqual(ids(C.toRemeasure(C.remeasure(opened, 'c'))), ['c'], 'a size the person opened is doubted too');
});

test('a book to measure again is not saved by any confirm, and nothing on it can be chosen', () => {
  const s = C.remeasure(C.choose(withSizeDoubt(), 'e', 'size', 0), 'e');
  assert.deepEqual(C.ready(s), []);
  assert.equal(C.confirm(s, 'e'), s);
  assert.equal(C.confirmAll(s), s);
  assert.equal(C.choose(s, 'e', 'size', 1), s);
  assert.equal(C.typeValue(s, 'e', 'size', '129 198 20'), s);
  assert.equal(C.reopenBook(s, 'e'), s);
  const rest = C.confirmAll(C.typeValue(s, 'c', 'title', 'Paper Boats'));
  assert.deepEqual(ids(C.saved(rest)), ['b', 'c']);
  assert.deepEqual(ids(C.toRemeasure(rest)), ['e']);
});

test('measure again can be undone, or the book brought back with what was chosen on it', () => {
  const s1 = C.choose(withSizeDoubt(), 'e', 'size', 0), s2 = C.remeasure(s1, 'e');
  assert.deepEqual(C.undo(s2).books, s1.books);
  const back = C.cancelRemeasure(s2, 'e');
  assert.deepEqual(back.books, s1.books);
  assert.deepEqual(ids(C.toCheck(back)), ['a', 'c', 'e']);
  assert.deepEqual(ids(C.toRemeasure(C.undo(back))), ['e']);
  assert.equal(C.cancelRemeasure(s1, 'e'), s1, 'not marked');
  assert.equal(C.cancelRemeasure(s2, 'a'), s2);
});

test('the session reports which books are saved, still to check, and to measure again', () => {
  const s = withSizeDoubt();
  assert.deepEqual(C.report(s), { saved: ['b'], toCheck: ['a', 'c', 'e'], remeasure: [] });
  assert.deepEqual(C.report(C.remeasure(s, 'e')), { saved: ['b'], toCheck: ['a', 'c'], remeasure: ['e'] });
});

// The sample file: made-up books that show each kind of doubt.
const isbn13Ok = (s) => [...s].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0;

test('the sample has 12 books, 5 of them for a person, with every kind of doubt', () => {
  const s = C.startSession(SAMPLE);
  assert.equal(s.books.length, 12);
  assert.equal(C.toCheck(s).length, 5);
  assert.equal(C.saved(s).length, 7);
  assert.equal(new Set(ids(s.books)).size, 12);
  const doubts = new Set(C.toCheck(s).flatMap((b) => C.doubted(b).map((f) => b.fields[f].doubt)));
  for (const kind of ['disagree', 'unread', 'photos', 'single', 'logo']) assert.ok(doubts.has(kind), kind);
  assert.ok(C.toCheck(s).some((b) => b.skipped));
  assert.ok(C.toCheck(s).some((b) => b.notCheckedOnline));
  assert.ok(C.toCheck(s).some((b) => C.doubted(b).some((f) => b.fields[f].candidates.length === 0)));
});

test('in the sample one book can be measured again, which leaves 4 of 12 for a person and 1 to measure again', () => {
  const s0 = C.startSession(SAMPLE), canBe = ids(C.toCheck(s0)).filter((id) => C.remeasure(s0, id) !== s0);
  assert.deepEqual(canBe, ['b07']);
  const s = C.remeasure(s0, 'b07');
  assert.deepEqual([C.toCheck(s).length, s.books.length, C.toRemeasure(s).length, C.saved(s).length], [4, 12, 1, 7]);
});

test('every sample book has every field, well formed, and an ISBN that could not be a real one', () => {
  for (const b of SAMPLE) {
    assert.deepEqual(Object.keys(b.fields).sort(), [...C.FIELDS].sort(), b.id);
    for (const [name, f] of Object.entries(b.fields)) {
      const values = f.doubt ? f.candidates : [f];
      assert.ok(f.doubt || f.value, `${b.id} ${name}`);
      for (const v of values) {
        assert.ok(C.SOURCES.includes(v.source), `${b.id} ${name} source`);
        assert.deepEqual(C.parseTyped(name, v.value), { ok: true, value: v.value }, `${b.id} ${name} ${v.value}`);
      }
    }
    for (const v of b.fields.isbn.doubt ? b.fields.isbn.candidates : [b.fields.isbn]) {
      assert.equal(v.value.length, 13, b.id);
      assert.equal(isbn13Ok(v.value), false, `${b.id} ISBN ${v.value} must have a wrong check digit`);
    }
  }
});
