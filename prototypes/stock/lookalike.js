// Which editions could be mistaken for one another on a shelf. At intake each new spine is compared with all the
// others, and a pair that could be confused is marked a look-alike; on a shelf a look-alike is never decided from
// its spine (shelfcount.js asks for the copy to be pulled out).
//
// There are no pictures here. An edition's spine is a descriptor written by hand:
//   { id, heightMm, thickMm, colours: ['red', 'cream'], words: { title, writer, publisher, volume } }
// colours are the few dominant ones in order along the spine; words are what can be read on it (publisher is the
// text of the publisher's mark). Everything but the id may be left out, and what is left out is taken to mean
// "not on the spine" for words and "not known" for a measure or the colours. A measure or colours not known on
// either side cannot tell two spines apart, so it never clears a pair.
//
// Three kinds of pair are marked, and nothing else:
//   volume    the same title, writer and publisher; only the volume number differs
//   printing  the same words throughout, at the same size and in the same colours: a reprint, a new price, a
//             paperback and its twin. Price and printing are not on a spine, so the spines are the same
//   no-words  nothing to read on either spine, and the same colours and size
// Different publishers or translators of one title are not marked: their spines differ in words.
//
// What this cannot tell, said plainly: the thresholds below are reasoned, not measured, until real spines have
// been photographed; colours are compared as the names written down, so "red" and "crimson" differ; books of one
// uniform series with different titles are not marked, on the belief that the title can be read; and a spine
// described wrongly at intake is compared wrongly.

// A ruler at intake reads a height to a millimetre or two and a shelf photo at about 10 dots a millimetre does no
// better once the book leans, so two heights within 3 mm are not told apart.
const HEIGHT_MM = 3;
// A new printing on other paper is a few millimetres thicker or thinner, and a spine's edges are the least sharp
// thing in a photo. Volumes of one work are let differ in thickness by any amount: one is often twice the other,
// yet the person glancing at the shelf still reads them as the same book.
const THICK_MM = 3;

const WHY = {
  volume: 'The same words on the spine; only the volume number differs.',
  printing: 'The same words, size and colours: a reprint, a new price or a twin binding.',
  'no-words': 'Nothing to read on either spine, and the same colours and size.',
};

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];

// Words as compared: case, punctuation and spacing do not count.
const text = (value) => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// A volume number however it is written ("2", "Vol. II", "খণ্ড ২") -> the number; other words are kept as words
// ("part two" is not read as 2); nothing -> null.
const numeral = (value) => {
  const last = text(value).split(' ').at(-1).replace(/[০-৯]/g, (digit) => BANGLA_DIGITS.indexOf(digit));
  if (!last) return null;
  if (/^\d+$/.test(last)) return Number(last);
  return ROMAN.includes(last) ? ROMAN.indexOf(last) + 1 : text(value);
};

// The words of a spine as compared. A title that ends in a number, on a spine with no separate volume number,
// is taken as title and volume ("Salt Road 2").
const read = (edition) => {
  const { title, writer, publisher, volume } = edition.words ?? {};
  const tokens = text(title).split(' ');
  const tail = text(volume) === '' && tokens.length > 1 ? numeral(tokens.at(-1)) : null;
  const split = typeof tail === 'number';
  return {
    title: split ? tokens.slice(0, -1).join(' ') : text(title),
    writer: text(writer),
    publisher: text(publisher),
    volume: split ? tail : numeral(volume),
  };
};
const wordless = (words) => !words.title && !words.writer && !words.publisher && words.volume === null;

const near = (a, b, mm) => !(Number.isFinite(a) && Number.isFinite(b)) || Math.abs(a - b) <= mm;
// true or false when both spines' colours are known, null when either is not.
const sameColours = (a, b) => {
  const [x, y] = [a, b].map((edition) => (edition.colours ?? []).map(text));
  return x.length && y.length ? x.join('|') === y.join('|') : null;
};

// Two editions -> why they are look-alikes ('volume', 'printing' or 'no-words'), or null. The same answer
// whichever is given first.
export const alike = (a, b) => {
  const [x, y] = [read(a), read(b)];
  const tall = near(a.heightMm, b.heightMm, HEIGHT_MM);
  const thick = near(a.thickMm, b.thickMm, THICK_MM);
  const colours = sameColours(a, b);
  if (wordless(x) && wordless(y)) return colours === true && tall && thick ? 'no-words' : null;
  if (x.title !== y.title || x.writer !== y.writer || x.publisher !== y.publisher) return null;
  if (x.volume !== y.volume) return tall && colours !== false ? 'volume' : null;
  return tall && thick && colours !== false ? 'printing' : null;
};

const checked = (editions) => {
  const ids = editions.map((edition) => edition.id);
  if (!ids.every((id) => typeof id === 'string' && id)) throw new Error('A spine needs its edition.');
  if (new Set(ids).size !== ids.length) throw new Error('An edition has one spine descriptor.');
  return editions;
};

// At intake: the editions already known that the new one is a look-alike of, [{ id, why, words }].
export const lookalikesOf = (edition, others) => checked([edition, ...others.filter((other) => other.id !== edition.id)])
  .slice(1)
  .flatMap((other) => {
    const why = alike(edition, other);
    return why ? [{ id: other.id, why, words: WHY[why] }] : [];
  });

// Every edition -> the look-alike groups, each a sorted list of ids, as shelfcount.js and cycle.js take them. A
// group is everything joined by pairs, so volumes 1, 2 and 3 are one group, and so are A and C when each is a
// look-alike of B but not of the other. Every pair is compared, which is slow in the thousands; at intake only
// the new edition need be compared (lookalikesOf).
export const groups = (editions) => {
  const group = new Map(checked(editions).map((edition) => [edition.id, [edition.id]]));
  editions.forEach((a, i) => {
    for (const b of editions.slice(i + 1)) {
      const [mine, theirs] = [group.get(a.id), group.get(b.id)];
      if (mine === theirs || !alike(a, b)) continue;
      mine.push(...theirs);
      for (const id of theirs) group.set(id, mine);
    }
  });
  return [...new Set(group.values())].filter((ids) => ids.length > 1).map((ids) => ids.sort()).sort((a, b) => (a[0] < b[0] ? -1 : 1));
};
