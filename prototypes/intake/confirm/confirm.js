// The confirm card's rules, with no screen in them: which books need a person, when a card is complete, what a tap or
// typing does, and undo. Nothing is changed in place: every action gives a new state, or the same one when it would
// change nothing. A plain script (no import or export) so the page also opens straight from a folder; the page and the
// tests both read globalThis.BiblionConfirm.
//
//   book    { id, fields, skipped?, notCheckedOnline?, confirmed?, reopened?, remeasure?, fixRecord?, ... }
//           remeasure: the size is doubted and a person sent the book back to the light-box queue; it is not saved
//           fixRecord: on a confirmed book, the details whose value in the shop's record is to be corrected
//   field   sure:     { value, source, confirmed? }           confirmed: a person settled it here
//           doubted:  { doubt, candidates: [{ value, source }], chosen?: { value, source }, typed?, fixRecord? }
//           fixRecord: what the person set for "also correct the shop's record"; left out, the default holds
//   doubt   'disagree' (two sources differ), 'unread', 'photos' (the measures differ), 'single' (one source, nothing
//           to check it against), 'logo' (a mark, no words), 'reopened' (a person opened a sure field)
//   state   { books, history }   a book is "to check" while it has a doubted field or was reopened, "to measure
//           again" while it is marked remeasure, and saved otherwise
globalThis.BiblionConfirm = (() => {
  const FIELDS = ['title', 'writer', 'publisher', 'isbn', 'price', 'pages', 'language', 'binding', 'size'];
  const SOURCES = ['book', 'record', 'internet', 'model', 'person', 'measure'];
  const OPTIONS = { language: ['bn', 'en'], binding: ['paperback', 'hardcover'] };

  const toLatinDigits = (text) => text.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
  const wholeNumber = (text, max) => (/^[0-9]+$/.test(text) && Number(text) >= 1 && Number(text) <= max ? String(Number(text)) : null);

  // What typed text means for a field: { ok: true, value } in the stored form, or { ok: false, why }.
  function parseTyped(field, text) {
    const t = toLatinDigits(text).trim().replace(/\s+/g, ' ');
    const answer = (value, why) => (value ? { ok: true, value } : { ok: false, why });
    if (!t) return answer(null, 'empty');
    if (field === 'price') return answer(wholeNumber(t.replace(/^৳\s?/, ''), 99999), 'number');
    if (field === 'pages') return answer(wholeNumber(t, 9999), 'number');
    if (field === 'isbn') {
      const digits = t.replace(/[-\s]/g, '').toUpperCase();
      return answer(/^([0-9]{13}|[0-9]{9}[0-9X])$/.test(digits) ? digits : null, 'isbn');
    }
    if (field === 'size') {
      const parts = t.replace(/\s?mm$/i, '').split(/\s*[x×*,]\s*|\s+/i).map((p) => wholeNumber(p, 999));
      return answer(parts.length === 3 && parts.every(Boolean) ? parts.join('×') : null, 'size');
    }
    if (OPTIONS[field]) return answer(OPTIONS[field].includes(t) ? t : null, 'option');
    return answer(t, 'empty');
  }

  const doubted = (book) => FIELDS.filter((f) => book.fields[f].doubt);
  const missing = (book) => doubted(book).filter((f) => !book.fields[f].chosen);
  const isComplete = (book) => missing(book).length === 0;
  const needsPerson = (book) => !book.confirmed && !book.remeasure && (doubted(book).length > 0 || book.reopened === true);

  // "Also correct the shop's record": null where it is not offered (the book and the record do not disagree, nothing
  // is chosen, or the choice is the record's own value), else whether it is on. On unless the person says otherwise,
  // except for price, where the shop may mean to charge what its record says.
  function recordFix(book, field) {
    const f = book.fields[field], record = f.doubt === 'disagree' && f.candidates.find((c) => c.source === 'record');
    if (!record || !f.chosen || f.chosen.value === record.value) return null;
    return f.fixRecord ?? field !== 'price';
  }

  const startSession = (books) => ({ books, history: [] });
  const toCheck = (state) => state.books.filter(needsPerson);
  const toRemeasure = (state) => state.books.filter((b) => b.remeasure);
  const saved = (state) => state.books.filter((b) => !needsPerson(b) && !b.remeasure);
  const ready = (state) => toCheck(state).filter(isComplete).map((b) => b.id);

  // One step forward. Steps with the same tag as the one before (typing on in one field) share one place in history.
  function step(state, books, tag) {
    const last = state.history[state.history.length - 1];
    const history = tag && last && last.tag === tag ? state.history : [...state.history, { books: state.books, tag }];
    return { books, history };
  }
  const withBook = (state, id, change) => state.books.map((b) => (b.id === id ? change(b) : b));
  const withField = (state, id, field, value) => withBook(state, id, (b) => ({ ...b, fields: { ...b.fields, [field]: value } }));
  const doubtedField = (state, id, field) => {
    const book = toCheck(state).find((b) => b.id === id);
    return book && book.fields[field] && book.fields[field].doubt ? book.fields[field] : null;
  };

  // A tap on one of the offered values.
  function choose(state, id, field, index) {
    const f = doubtedField(state, id, field), pick = f && f.candidates[index];
    if (!pick || (f.chosen && !f.typed && f.chosen.value === pick.value && f.chosen.source === pick.source)) return state;
    return step(state, withField(state, id, field, { ...f, chosen: { value: pick.value, source: pick.source }, typed: '' }));
  }

  // Typing in a field: the text is kept as typed; it becomes the field's value only when it can be one.
  function typeValue(state, id, field, text) {
    const f = doubtedField(state, id, field);
    if (!f) return state;
    const { chosen, ...rest } = f, parsed = parseTyped(field, text);
    const next = parsed.ok ? { ...rest, typed: text, chosen: { value: parsed.value, source: 'person' } } : { ...rest, typed: text };
    return step(state, withField(state, id, field, next), `type:${id}:${field}`);
  }

  function setRecordFix(state, id, field, on) {
    const f = doubtedField(state, id, field);
    if (!f || recordFix(state.books.find((b) => b.id === id), field) !== !on) return state;
    return step(state, withField(state, id, field, { ...f, fixRecord: on }));
  }

  function settle(book) {
    const fields = { ...book.fields }, kept = (book.fixRecord ?? []).filter((f) => !book.fields[f].doubt);
    for (const f of doubted(book)) fields[f] = { ...book.fields[f].chosen, confirmed: true };
    const { reopened, ...rest } = book;
    return { ...rest, fields, confirmed: true, fixRecord: FIELDS.filter((f) => kept.includes(f) || recordFix(book, f)) };
  }
  function confirmThese(state, ids) {
    return ids.length ? step(state, state.books.map((b) => (ids.includes(b.id) ? settle(b) : b))) : state;
  }
  const confirm = (state, id) => confirmThese(state, ready(state).filter((r) => r === id));
  const confirmAll = (state) => confirmThese(state, ready(state));

  // A saved book sent back to the cards, because a person saw something wrong in it.
  function reopenBook(state, id) {
    if (!saved(state).some((b) => b.id === id)) return state;
    return step(state, withBook(state, id, ({ confirmed, ...b }) => ({ ...b, reopened: true })));
  }

  // A sure field on a card opened for changing: it keeps its value as the choice until another is given.
  function reopenField(state, id, field) {
    const book = toCheck(state).find((b) => b.id === id), f = book && book.fields[field];
    if (!f || f.doubt) return state;
    const kept = { value: f.value, source: f.source };
    return step(state, withField(state, id, field, { doubt: 'reopened', candidates: [kept], chosen: kept }));
  }

  // "Measure again": a card whose size is doubted goes back to the light-box queue, as it stands and not saved.
  function remeasure(state, id) {
    if (!doubtedField(state, id, 'size')) return state;
    return step(state, withBook(state, id, (b) => ({ ...b, remeasure: true })));
  }
  function cancelRemeasure(state, id) {
    if (!toRemeasure(state).some((b) => b.id === id)) return state;
    return step(state, withBook(state, id, ({ remeasure: marked, ...b }) => b));
  }

  // What the session hands on: the ids of the books saved, still to check, and to be measured again.
  const report = (state) => {
    const ids = (books) => books.map((b) => b.id);
    return { saved: ids(saved(state)), toCheck: ids(toCheck(state)), remeasure: ids(toRemeasure(state)) };
  };

  const canUndo = (state) => state.history.length > 0;
  const undo = (state) => (canUndo(state) ? { books: state.history[state.history.length - 1].books, history: state.history.slice(0, -1) } : state);

  return {
    FIELDS, SOURCES, OPTIONS, parseTyped, doubted, missing, isComplete, recordFix, setRecordFix, startSession, toCheck, saved, toRemeasure, ready,
    choose, typeValue, confirm, confirmAll, reopenBook, reopenField, remeasure, cancelRemeasure, report, canUndo, undo,
  };
})();
