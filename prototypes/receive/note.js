// The publisher's delivery note (challan or invoice) as read, set against the catalogue: the expected list that
// books are ticked off against. Nothing is photographed or recognised here: a note is what a reader would give,
//   { publisher, date, number, lines: [{ title, quantity, unitPrice, discount?, terms: 'bought' | 'consignment' }] }
// where unitPrice is the printed price in whole Taka and discount is the publisher's discount in per cent.
// A delivery with no note has an empty list, and delivery.js adds a line as each title passes.
//
// A catalogue entry is one edition: { id, work, title, volume?, aliases?, author, translator?, publisher, barcode?,
// price, printing?, editionNumber?, year?, grams?, follows? } and whatever else the shop keeps (subject, tags).
import { naming, plain, sameName, say, similarity } from './text.js';

export const TERMS = Object.freeze(['bought', 'consignment']);
// Titles at least this alike are asked about, not taken as the same and not taken as unknown. Reasoned from a few
// made-up titles, not measured: a dropped article or a volume number stays above it, another title falls far below.
export const NEAR = 0.7;
const SHOWN = 3;

const whole = (value) => Number.isSafeInteger(value) && value >= 0;

// What a line costs the shop: the printed price less the discount, to the whole Taka, for the line as a whole.
export const lineCost = ({ unitPrice, discount = 0 }, copies) => Math.round(copies * unitPrice * (100 - discount) / 100);

const checked = (note) => {
  if (!Array.isArray(note.lines)) throw new Error('A delivery note has lines.');
  note.lines.forEach((line, i) => {
    const at = `Line ${i + 1}`;
    if (!plain(line.title)) throw new Error(`${at} has no title.`);
    if (!whole(line.quantity) || line.quantity < 1) throw new Error(`${at}: not a number of copies: ${line.quantity}`);
    if (!whole(line.unitPrice)) throw new Error(`${at}: not a price in whole Taka: ${line.unitPrice}`);
    if (!whole(line.discount ?? 0) || line.discount > 100) throw new Error(`${at}: not a discount in per cent: ${line.discount}`);
    if (!TERMS.includes(line.terms)) throw new Error(`${at}: bought or consignment?`);
  });
  return note;
};

export const names = (record) => [[record.title, record.volume].filter(Boolean).join(' '), ...(record.aliases ?? [])];
const alike = (title, record) => Math.max(...names(record).map((name) => similarity(title, name)));

// One line -> how it sits in the catalogue:
//   exact    one edition has this name and this publisher (of twins at two prices, the one at the note's price)
//   near     a name close to it, the name under another publisher, or twins the price does not tell apart: asked
//   unknown  nothing like it: a new book, to be taken in when it is shown
const matchLine = (line, catalogue, publisher) => {
  const scored = catalogue.map((record) => ({ record, score: alike(line.title, record) })).sort((a, b) => b.score - a.score);
  const house = scored.filter(({ record, score }) => score === 1 && (!publisher || sameName(publisher, record.publisher)));
  const priced = house.filter(({ record }) => record.price === line.unitPrice);
  const one = house.length === 1 ? house[0] : priced.length === 1 ? priced[0] : null;
  if (one) return { match: 'exact', edition: one.record.id, candidates: [] };
  const close = (house.length ? house : scored.filter(({ score }) => score >= NEAR)).slice(0, SHOWN);
  if (!close.length) return { match: 'unknown', edition: null, candidates: [] };
  const first = naming(close[0].record);
  return {
    match: 'near',
    edition: null,
    candidates: close.map(({ record, score }) => ({ id: record.id, score: Math.round(score * 100) / 100 })),
    ask: say(`The note says "${line.title}". Is it ${first.en}?`, `চালানে লেখা “${line.title}”। এটি কি ${first.bn}?`),
  };
};

// The note and the catalogue -> the expected list. No note (null) -> an empty list that fills as books pass.
export const expectedList = (note, catalogue) => {
  if (!note) return { publisher: null, date: null, number: null, lines: [] };
  const { publisher = null, date = null, number = null, lines } = checked(note);
  return {
    publisher,
    date,
    number,
    lines: lines.map((line, i) => ({
      line: i + 1,
      title: line.title,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount ?? 0,
      terms: line.terms,
      cost: lineCost(line, line.quantity),
      ...matchLine(line, catalogue, publisher),
    })),
  };
};

// The near matches still to be answered, in the note's order.
export const asks = (list) => list.lines.filter((line) => line.match === 'near').map(({ line, ask, candidates }) => ({ line, ask, candidates }));

// The answer to a near match: one of the editions shown, or null for "none of these", which leaves a new book.
export const answerLine = (list, number, edition) => {
  const asked = list.lines.find((line) => line.line === number && line.match === 'near');
  if (!asked) throw new Error(`Line ${number} is not waiting for an answer.`);
  if (edition !== null && !asked.candidates.some((candidate) => candidate.id === edition)) throw new Error(`${edition} was not one of the editions shown.`);
  const { ask, ...rest } = asked;
  const settled = { ...rest, match: edition ? 'exact' : 'unknown', edition, candidates: [] };
  return { ...list, lines: list.lines.map((line) => (line === asked ? settled : line)) };
};

// With no note: the line a title makes for itself as it passes. A new book whose price was not read has none yet.
export const builtLine = (list, { title, quantity, unitPrice, terms = null, discount = 0, edition }) => ({
  ...list,
  lines: [...list.lines, {
    line: list.lines.length + 1, title, quantity, unitPrice, discount, terms, match: 'exact', edition, candidates: [], built: true,
    cost: whole(unitPrice) ? lineCost({ unitPrice, discount }, quantity) : null,
  }],
});
