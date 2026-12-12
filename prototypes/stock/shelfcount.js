// Counting one shelf from several passes of a phone over it, so that no book is counted twice.
//
// What comes in: the shelf's length and the passes. A pass is a list of sightings
//   { id | null (seen but not recognised), sure: 0..1, x0, x1, barcode? }
// where x0 and x1 are where the spine starts and ends, measured from the shelf's LEFT end, in mm (or as a fraction
// of the shelf when the pass says unit: 'fraction'). The list may be in any order, so a pass made right to left
// needs nothing special. A pass may also say which stretch its photos showed (from, to); without that, the
// stretch from its first sighting to its last is taken.
//
// The method, in three steps:
//
// 1. Inside a pass. The sightings are put in order along the shelf. Two sightings of one pass that cover mostly
//    the same stretch (the overlap is at least half of the wider one) are one book seen in two overlapping
//    photos, since two books cannot stand in the same place. They become one spot.
//
// 2. Bringing a pass onto the shelf's measure. A pass that did not start at the shelf's end, or that judged the
//    scale a little wrong, has all its positions shifted and stretched. The titles that occur exactly once in the
//    pass and exactly once on the shelf so far are landmarks. The landmarks of the two are aligned as sequences
//    (the longest run of them that keeps its order, each within `reach` of its partner), and a straight line
//    (shift and stretch) is fitted through the differences by medians, so that one wrong landmark does not bend
//    it. Titles with several copies are never landmarks: one copy cannot be told from the next.
//
// 3. Aligning the pass with the shelf so far. Both are sequences in order along the shelf. A sequence alignment
//    (dynamic programming, as for comparing two texts) pairs spots with books: a pair is allowed only where the
//    two cover mostly the same stretch, it scores more when the titles agree, and the pairing that scores most
//    in total is taken. An alignment pairs each spot with at most one book and each book with at most one spot,
//    and never crosses, which is what keeps three copies in a row three: a pass can add to a copy's sightings
//    but cannot make a second book of it, and two copies standing in different places cannot fall into one.
//    A spot that pairs with nothing is a book the earlier passes did not see, and is added.
//
// What cannot be told, said plainly:
// - A book that no pass saw is not in the count. It shows only if it leaves a gap wider than `slack`.
// - Copies of one title are told apart by position alone. Once a pass is on the shelf's measure its positions
//   must be right to within half a spine. With a larger error the count of the copies is still right as long as
//   one pass saw them all, but which copy another pass missed is a guess; and where two passes each saw a
//   different single copy, an error of about one spine can make them look like one copy. Both are asked about
//   ("seen once") when the error is smaller, and cannot be noticed when it is that large.
// - A pass with no landmark in common with the others is taken at the positions it gives.
// - The pass that saw the most books is taken as the shelf's true measure.
// - A misreading made the same way by every pass is believed.
// - Two different books side by side, each seen by one pass only and read at overlapping positions, come out as
//   one book with two readings. That is asked about, not settled.
// - `sure` treats the passes as independent witnesses. They are not (same spine, same reader), so it is
//   somewhat too high; it is for ordering the questions, not a probability to rely on.
// - Books lying flat, behind others, or in a second row are not seen at all.
// - A look-alike is asked about only when the look-alike groups are handed in and the edition is in one of them.

const centre = (spot) => (spot.x0 + spot.x1) / 2;
const byCentre = (a, b) => centre(a) - centre(b);
const total = (reads) => reads.reduce((sum, read) => sum + read.sure, 0);
const tenth = (mm) => Math.round(mm * 10) / 10;
const median = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// How much of the wider of two spots the other covers: 1 = the same stretch, 0 or less = apart.
const overlap = (a, b) => (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) / Math.max(a.x1 - a.x0, b.x1 - b.x0);
const samePlace = (a, b) => overlap(a, b) >= 0.5;

// The title most of the weight is behind; null when nothing was recognised.
const bestId = (reads) => {
  const weight = new Map();
  for (const read of reads) if (read.id !== null) weight.set(read.id, (weight.get(read.id) ?? 0) + read.sure);
  return [...weight].reduce((best, entry) => (entry[1] > best[1] ? entry : best), [null, -1])[0];
};

// Two spots that are one book: every reading kept, the position averaged over all the sightings.
const join = (a, b) => ({
  x0: (a.x0 * a.k + b.x0 * b.k) / (a.k + b.k),
  x1: (a.x1 * a.k + b.x1 * b.k) / (a.k + b.k),
  k: a.k + b.k,
  reads: [...a.reads, ...b.reads],
});

// Step 1: a pass as spots in order along the shelf, in mm, with photo overlaps folded together.
const spotsOf = (pass, number, length) => {
  const scale = pass.unit === 'fraction' ? length : 1;
  const sightings = pass.sightings.map(({ id, sure, x0, x1, barcode }) => {
    if (id !== null && (typeof id !== 'string' || !id)) throw new Error('A sighting needs an id, or null.');
    if (!(sure >= 0 && sure <= 1)) throw new Error(`Not a confidence between 0 and 1: ${sure}`);
    if (!Number.isFinite(x0) || !Number.isFinite(x1) || x0 === x1) throw new Error('A sighting needs where it starts and ends.');
    // A barcode is read exactly or not at all.
    const read = { pass: number, id, sure: barcode ? 1 : sure, ...(barcode && { barcode }) };
    return { x0: Math.min(x0, x1) * scale, x1: Math.max(x0, x1) * scale, k: 1, reads: [read] };
  });
  const spots = [];
  for (const sighting of sightings.sort(byCentre)) {
    const last = spots.at(-1);
    if (last && samePlace(last, sighting)) spots[spots.length - 1] = join(last, sighting);
    else spots.push(sighting);
  }
  const shown = pass.from === undefined ? spots.map((s) => [s.x0, s.x1]).flat() : [pass.from * scale, pass.to * scale];
  return { spots, span: shown.length ? [Math.min(...shown), Math.max(...shown)] : null };
};

// The pairing of two sequences that scores most without crossing. score() gives null where a pair is not allowed
// and a number above 0 where it is. Returns the pairs as [index in a, index in b].
const align = (a, b, score) => {
  const best = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  const paired = (i, j) => {
    const s = score(a[i - 1], b[j - 1]);
    return s === null ? -1 : best[i - 1][j - 1] + s;
  };
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) best[i][j] = Math.max(best[i - 1][j], best[i][j - 1], paired(i, j));
  }
  const pairs = [];
  for (let i = a.length, j = b.length; i && j;) {
    if (best[i][j] === paired(i, j)) pairs.unshift([(i -= 1), (j -= 1)]);
    else if (best[i][j] === best[i - 1][j]) i -= 1;
    else j -= 1;
  }
  return pairs;
};

// Step 2: the rule that brings a pass's positions onto the shelf's measure.
const measureOf = (books, spots, reach) => {
  const landmarks = (list) => {
    const ids = list.map((spot) => bestId(spot.reads));
    return list.filter((_, i) => ids[i] !== null && ids.indexOf(ids[i]) === ids.lastIndexOf(ids[i]));
  };
  const [onShelf, inPass] = [landmarks(books), landmarks(spots)];
  const near = (book, spot) =>
    (bestId(book.reads) === bestId(spot.reads) && Math.abs(centre(book) - centre(spot)) <= reach ? 1 : null);
  const marks = align(onShelf, inPass, near).map(([i, j]) => ({ x: centre(inPass[j]), off: centre(onShelf[i]) - centre(inPass[j]) }));
  if (!marks.length) return (x) => x;
  // The stretch is judged only from landmarks far enough apart that a few mm of error cannot tilt it.
  const slopes = marks.flatMap((p, i) => marks.slice(i + 1).filter((q) => q.x - p.x > reach).map((q) => (q.off - p.off) / (q.x - p.x)));
  const stretch = slopes.length ? median(slopes) : 0;
  const shift = median(marks.map((mark) => mark.off - stretch * mark.x));
  return (x) => x + shift + stretch * x;
};

// Step 3's score: only spots in the same place may pair; agreeing titles first, then an unrecognised one with
// anything, then two different titles (one of them is a misreading).
const sameBook = (book, spot) => {
  if (!samePlace(book, spot)) return null;
  const [a, b] = [bestId(book.reads), bestId(spot.reads)];
  return (a === null || b === null ? 2 : a === b ? 3 : 1) + overlap(book, spot);
};

// The shelf with its books numbered left to right and the list of things to ask the person.
const describe = ({ length, slack, least, spans, empty, lookalikes, books: raw }) => {
  const lookedAt = (x) => spans.filter(([from, to]) => from <= x && x <= to).length;
  const books = [...raw].sort(byCentre).map((book, i) => {
    const id = book.checked ? book.id : bestId(book.reads);
    const mine = book.reads.filter((read) => read.id === id);
    const against = total(book.reads.filter((read) => read.id !== null && read.id !== id));
    const witnessed = 1 - mine.reduce((doubt, read) => doubt * (1 - read.sure), 1);
    const sure = id === null ? 0 : (witnessed * total(mine)) / (total(mine) + against || 1);
    return {
      n: i + 1,
      id,
      x0: tenth(book.x0),
      x1: tenth(book.x1),
      seen: new Set(book.reads.map((read) => read.pass)).size,
      looked: lookedAt(centre(book)),
      sure: book.checked ? 1 : Math.round(sure * 100) / 100,
      reads: book.reads,
      ...(book.checked && { checked: true }),
    };
  });

  const ask = [];
  const stretch = (x0, x1) => ({ x0, x1, width: tenth(x1 - x0) });
  const about = (kind, book, more) => ask.push({ kind, n: book.n, ...stretch(book.x0, book.x1), ...more });
  for (const book of books.filter((b) => !b.checked)) {
    const among = lookalikes.find((group) => group.includes(book.id));
    if (book.id === null) about('unrecognised', book);
    // A look-alike is never decided from its spine, however many passes agree: only its own barcode settles it.
    else if (among && !book.reads.some((read) => read.barcode && read.id === book.id)) about('lookalike', book, { among });
    else if (new Set(book.reads.filter((read) => read.id !== null).map((read) => read.id)).size > 1) about('conflict', book, { reads: book.reads });
    else if (book.seen === 1 && book.looked > 1 && !book.reads.some((read) => read.barcode)) about('once', book);
    else if (book.sure < least) about('unsure', book);
  }
  books.slice(1).forEach((right, i) => {
    const left = books[i];
    const space = tenth(right.x0 - left.x1);
    const settled = empty.some(([x0, x1]) => x0 <= left.x1 && right.x0 <= x1);
    if (space > slack && !settled && lookedAt((left.x1 + right.x0) / 2)) ask.push({ kind: 'gap', ...stretch(left.x1, right.x0) });
    // Two books read as standing partly in the same place: the one fewer passes saw may be the other, seen askew.
    const [doubted, other] = left.seen < right.seen ? [left, right] : [right, left];
    if (-space > slack && !doubted.checked) about('crowded', doubted, { beside: other.n });
  });
  // Stretches only one pass went over have had no second look at all: one question for the stretch, not per book.
  let run = null;
  for (const book of books) {
    if (book.looked > 1 || book.checked) run = null;
    else if (run) Object.assign(run, stretch(run.x0, book.x1));
    else ask.push((run = { kind: 'unchecked', ...stretch(book.x0, book.x1) }));
  }
  let reached = 0;
  for (const [from, to] of [...spans, [length, length]].sort((a, b) => a[0] - b[0])) {
    if (from - reached > slack) ask.push({ kind: 'unseen', ...stretch(tenth(reached), tenth(from)) });
    reached = Math.max(reached, to);
  }
  return { length, slack, least, spans, empty, lookalikes, books, ask: ask.sort((a, b) => a.x0 - b.x0) };
};

// The passes over one shelf -> the merged shelf:
//   books: one entry per physical book, left to right: { n, id, x0, x1, seen (passes that saw it), looked (passes
//          whose photos showed its place), sure, reads (every reading: pass, id, sure, barcode) }
//   ask:   what the person is asked, left to right, each with x0, x1 and width:
//          unrecognised  a book was seen and not recognised
//          lookalike     read as an edition that has look-alikes (`among` lists them) and no barcode was read:
//                        pull it out and show the barcode or title page
//          conflict      the readings of one book disagree (reads lists them)
//          once          several passes looked here and only one saw this book
//          unsure        recognised, but weakly (sure below `least`)
//          crowded       book n is read as standing partly inside book `beside`: one book or two?
//          gap           room between two books that no sighting fills: empty, or something thin?
//          unchecked     only one pass went over this stretch: pass over it again
//          unseen        no pass showed this stretch
// Empty room at either end of a stretch that was looked at is taken as empty and not asked about.
// reach: how far (mm) a pass's positions may be out before step 2. slack: gaps and overlaps up to this many mm
// are not asked about. lookalikes: the look-alike groups (lookalike.js groups), each a list of edition ids;
// without them no book is asked about as a look-alike.
export const mergeShelf = ({ length, passes, reach = 80, slack = 3, least = 0.6, lookalikes = [] }) => {
  if (!(length > 0)) throw new Error('The shelf needs a length.');
  if (!Array.isArray(passes) || !passes.length) throw new Error('A count needs at least one pass.');
  const [first, ...rest] = passes.map((pass, i) => spotsOf(pass, i + 1, length)).sort((a, b) => b.spots.length - a.spots.length);
  let books = first.spots;
  const spans = first.span ? [first.span] : [];
  for (const { spots, span } of rest) {
    const onShelf = measureOf(books, spots, reach);
    const moved = spots.map((spot) => ({ ...spot, x0: onShelf(spot.x0), x1: onShelf(spot.x1) }));
    const pairs = align(books, moved, sameBook);
    const partner = new Map(pairs);
    const paired = new Set(pairs.map(([, j]) => j));
    books = [
      ...books.map((book, i) => (partner.has(i) ? join(book, moved[partner.get(i)]) : book)),
      ...moved.filter((_, j) => !paired.has(j)),
    ].sort(byCentre);
    if (span) spans.push(span.map(onShelf));
  }
  return describe({ length, slack, least, spans, empty: [], lookalikes, books });
};

// The person's answer to one question -> the shelf again, with the questions that remain.
// { id } : "I looked: it is this book" (for a gap: "this book stands there").
// { none: true } : "there is no book there" (for crowded: "it is the same book as its neighbour").
// Unchecked and unseen stretches are answered with another pass, not here.
export const answer = (shelf, question, reply) => {
  if (!shelf.ask.includes(question)) throw new Error('That question is not open on this shelf.');
  if (question.kind === 'unchecked' || question.kind === 'unseen') throw new Error('Make another pass over that stretch.');
  const named = typeof reply.id === 'string' && reply.id !== '';
  if (named === (reply.none === true)) throw new Error('Answer with a book, or with none.');
  const checked = { id: reply.id, checked: true };
  if (question.kind === 'gap') {
    return named
      ? describe({ ...shelf, books: [...shelf.books, { x0: question.x0, x1: question.x1, reads: [], ...checked }] })
      : describe({ ...shelf, empty: [...shelf.empty, [question.x0, question.x1]] });
  }
  return describe({ ...shelf, books: shelf.books.flatMap((book) => (book.n !== question.n ? [book] : named ? [{ ...book, ...checked }] : [])) });
};
