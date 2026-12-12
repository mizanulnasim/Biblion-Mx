// node --test capture.test.mjs : scripted runs of what the camera would report, a frame every 100 ms, with commands
// and reading results dropped in between. No pictures: the observations are written by hand.
import test from 'node:test'; import assert from 'node:assert/strict';
import { capture, CONFIG, TONES, SAYS } from './capture.js';
import { signOver, SIGNS } from './hands.js';

const STEP = 100;
// A bench: one machine, a clock, and short words for what the worker does. Each word returns the actions it caused.
function bench(config) {
  const m = capture(config); let t = 0;
  const b = {
    m,
    // The camera reports the same thing for ms.
    see(o, ms = STEP) {
      const a = [];
      for (const end = t + ms; t < end;) { t += STEP; a.push(...m.frame({ t, still: true, sharp: 0.8, view: null, face: null, place: null, same: null, glare: false, problems: [], ...o })); }
      return a;
    },
    // The hand lays the book down (hand and book in view), lets go, and the book lies still for ms.
    put: (lie, ms = 500) => [...b.see({ board: 'hand+book', still: false, ...lie }, 200), ...b.see({ board: 'book', ...lie }, ms)],
    // The book goes on lying as it lay.
    stay: (lie, ms = STEP) => b.see({ board: 'book', ...lie }, ms),
    // The hand takes the book off and the board is empty for ms.
    clear: (ms = 1200) => [...b.see({ board: 'hand', still: false }, 200), ...b.see({ board: 'empty' }, ms)],
    // A hand alone over the board, read as n raised fingers, for so many frames (five make a sign).
    show: (n, frames = 5, more) => b.see({ board: 'hand', still: false, hand: hand(n), ...more }, frames * STEP),
    order: (name) => m.command(name, t),
    read: (r) => m.reading(r),
  };
  return b;
}
// What handIn gives for a hand with n fingers raised: made up here, no picture is read.
const hand = (n, sure = true, x = 300) => ({ fingers: n, edge: 'bottom', palm: [x, 500], sure });
const lying = (face, i, more) => ({ view: 'lying', face, place: [100 + 80 * i, 100, 0], same: 0.9, ...more });
const standing = (i, more) => ({ view: 'standing', face: 'spine', place: [100 + 80 * i, 300, 0], ...more });
const open = (page, more) => ({ view: 'open', face: page, place: [200, 200, 0], ...more });
// A whole book: three placings of each cover, three standing, one open page.
function whole(b, more) {
  const a = [];
  for (const face of ['front', 'back']) for (let i = 0; i < 3; i++) a.push(...b.put(lying(face, i, more)));
  for (let i = 0; i < 3; i++) a.push(...b.put(standing(i, more)));
  return [...a, ...b.put(open('details', more))];
}
const tones = (a) => a.filter((x) => x.do === 'tone').map((x) => x.name);
const said = (a) => a.filter((x) => x.do === 'say').map((x) => x.key);
const keeps = (a) => a.filter((x) => x.do === 'keep');
const kinds = (a) => a.map((x) => (x.do === 'tone' ? x.name : x.do === 'say' ? x.key : x.do));

test('a frame is kept only when the book has lain still, alone, for long enough', () => {
  const b = bench(), f = lying('front', 0);
  assert.deepEqual(b.see({ board: 'hand+book', ...f }, 1000), [], 'a hand in view: never kept, however still');
  assert.deepEqual(b.see({ board: 'book', still: false, ...f }, 500), [], 'still moving');
  assert.deepEqual(b.see({ board: 'book', ...f }, 300), [], 'still, but not yet for 300 ms');
  assert.deepEqual(b.see({ board: 'book', ...f }), [
    { do: 'keep', book: 1, view: 'lying', face: 'front', placing: 1, frame: 1900 }, { do: 'tone', name: 'kept', book: 1 }]);
  assert.deepEqual(b.see({ board: 'book', ...f }, 1000), [], 'the same frame again changes nothing');
});

test('a book creeping across the board is not still, whatever the camera says', () => {
  const b = bench(); let a = [];
  for (let i = 0; i < 10; i++) a.push(...b.stay(lying('front', 0, { place: [100 + 5 * i, 100, 0] })));
  assert.deepEqual(a, []);
  assert.equal(keeps(b.stay(lying('front', 0, { place: [145, 100, 0] }), 300)).length, 1);
});

test('the sharpest glare-free frame of a placing is kept, and a better one replaces it', () => {
  const b = bench(), f = lying('front', 0);
  assert.equal(keeps(b.put({ ...f, sharp: 0.6 }, 400))[0].frame, 600);
  assert.deepEqual(b.stay({ ...f, sharp: 0.62 }), [], 'not better by enough');
  assert.deepEqual(b.stay({ ...f, sharp: 0.9 }), [{ do: 'keep', book: 1, view: 'lying', face: 'front', placing: 1, frame: 800, replaces: 600 }], 'replaced without a tone');
  assert.deepEqual(b.stay({ ...f, sharp: 0.99, glare: true }), [], 'glare never replaces glare-free');
  assert.equal(b.m.state().kept.length, 1);
});

test('a frame with glare is kept when there is nothing better, and gives way to one without', () => {
  const b = bench(), f = lying('back', 0);
  assert.equal(keeps(b.put({ ...f, sharp: 0.9, glare: true }, 400)).length, 1);
  const a = b.stay({ ...f, sharp: 0.5 });
  assert.equal(a[0].replaces, 600);
  assert.equal(b.m.state().kept[0].glare, false);
});

test('a placing is new only when the book moved or turned enough', () => {
  const b = bench();
  assert.equal(keeps(b.put(lying('front', 0))).length, 1);
  assert.deepEqual(b.put(lying('front', 0, { place: [125, 110, 10] })), [], 'moved 27 mm and turned 10°: the same placing');
  assert.equal(keeps(b.put(lying('front', 0, { place: [100, 100, 25] })))[0].placing, 2, 'turned 25°');
  assert.equal(keeps(b.put(lying('front', 0, { place: [150, 100, 0] })))[0].placing, 3, 'moved 50 mm');
  assert.deepEqual(b.put(lying('front', 0, { place: [100, 100, 350] })), [], '350° is 10° from 0°');
  assert.equal(keeps(b.put(lying('back', 0)))[0].placing, 4, 'the other cover in the same place is new');
});

test('what is still missing is told, and the last needed frame gets the "complete" tone', () => {
  const b = bench();
  assert.deepEqual(b.m.missing(), [
    { view: 'lying', face: 'front', more: 3, key: 'need.lying.front' }, { view: 'lying', face: 'back', more: 3, key: 'need.lying.back' },
    { view: 'standing', face: null, more: 3, key: 'need.standing' }, { view: 'open', face: null, more: 1, key: 'need.open' }]);
  b.put(lying('front', 0)); b.put(standing(0)); b.put(standing(0, { face: 'fore-edge' }));
  assert.deepEqual(b.m.missing().map((x) => [x.key, x.more]), [['need.lying.front', 2], ['need.lying.back', 3], ['need.standing', 1], ['need.open', 1]]);
  const c = bench();
  assert.deepEqual(tones(whole(c)), [...Array(9).fill('kept'), 'complete']);
  assert.deepEqual(c.m.missing(), []);
  assert.deepEqual(tones(c.put(lying('front', 3))), ['kept'], 'more placings are still kept');
});

test('a lying book whose cover cannot be told is kept, and counts for neither cover', () => {
  const b = bench();
  assert.equal(keeps(b.put(lying(null, 0))).length, 1);
  assert.deepEqual(b.m.missing().slice(0, 2).map((x) => x.more), [3, 3]);
});

test('a settled book that cannot be kept is said once, with the reason', () => {
  const b = bench(), f = lying('front', 0);
  assert.deepEqual(b.put({ ...f, sharp: 0.2 }, 1800), [], 'given time to come sharp');
  assert.deepEqual(kinds(b.stay({ ...f, sharp: 0.2 })), ['not-kept', 'problem.soft']);
  assert.deepEqual(b.stay({ ...f, sharp: 0.2 }, 3000), [], 'said once');
  assert.deepEqual(tones(b.stay(f)), ['kept'], 'and kept as soon as it can be');
  assert.deepEqual(kinds(b.put(lying('front', 1, { problems: ['cut', 'on-ruler'] }), 1900)), ['not-kept', 'problem.cut', 'problem.on-ruler']);
  assert.deepEqual(kinds(b.put({ same: 0.9 }, 1900)), ['not-kept', 'problem.view']);
  assert.equal(b.m.state().kept.length, 1);
  b.put(lying('front', 2));
  assert.deepEqual(b.stay(lying('front', 2, { sharp: 0.2 }), 3000), [], 'going soft after a frame was kept is no complaint');
});

test('an empty board for a second proposes the end and says what is missing; a shorter gap does not', () => {
  const b = bench();
  b.put(lying('front', 0));
  assert.deepEqual(b.clear(500), []);
  assert.deepEqual(tones(b.put(lying('front', 1))), ['kept'], 'no proposal, no "continued"');
  assert.deepEqual(b.clear(1000), []);
  assert.deepEqual(b.see({ board: 'empty' }), [
    { do: 'tone', name: 'end-proposed', book: 1 }, { do: 'say', key: 'need.lying.front', n: 1 }, { do: 'say', key: 'need.lying.back', n: 3 },
    { do: 'say', key: 'need.standing', n: 3 }, { do: 'say', key: 'need.open', n: 1 }]);
  assert.deepEqual(b.see({ board: 'empty' }, 5000), [], 'proposed once');
  assert.equal(b.m.state().mode, 'proposed');
});

test('a mistaken empty board: the same book put back continues it', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear();
  assert.deepEqual(kinds(b.put(lying('front', 1))), ['continued', 'keep', 'kept']);
  assert.deepEqual([b.m.state().mode, b.m.state().book, b.m.state().books.length, b.m.state().kept.length], ['book', 1, 0, 2]);
});

test('after a proposed end a different book closes the first and begins the next', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear();
  const a = b.put(lying('front', 0, { same: 0.1 }));
  assert.deepEqual(a[0], { do: 'closed', book: 1, ask: 1, changed: true, frames: [600], missing: a[0].missing });
  assert.equal(a[0].missing.length, 4);
  assert.deepEqual(kinds(a), ['closed', 'closed', 'keep', 'kept']);
  assert.equal(keeps(a)[0].book, 2);
  assert.equal(b.m.state().books[0].reading, 'waiting');
});

test('after a proposed end "next" closes the book; "next" with nothing to close says so', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear();
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed']);
  assert.deepEqual(kinds(b.order('next')), ['nothing']);
  assert.deepEqual(b.see({ board: 'empty' }, 3000), [], 'an empty book proposes nothing');
});

test('when it cannot be told whether the book is the same, it asks once and waits for "go on" or "next"', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear();
  assert.deepEqual(kinds(b.put(lying('front', 1, { same: null }))), ['which-book', 'ask.same-or-next']);
  assert.deepEqual(b.stay(lying('front', 1, { same: 0.45 }), 2000), [], 'asked once, nothing kept meanwhile');
  assert.deepEqual(kinds(b.order('go-on')), ['continued']);
  assert.deepEqual(kinds(b.stay(lying('front', 1, { same: 0.1 }))), ['keep', 'kept'], 'no hand came in since: the worker\'s word stands');
  assert.equal(b.m.state().kept.length, 2);

  const d = bench();
  d.put(lying('front', 0)); d.clear();
  assert.deepEqual(kinds(d.order('go-on')), ['continued'], '"go on" with the board still empty');
  assert.deepEqual(d.see({ board: 'empty' }, 1000), [], 'the empty second is counted afresh');
  assert.deepEqual(tones(d.see({ board: 'empty' })), ['end-proposed']);

  const c = bench();
  c.put(lying('front', 0)); c.clear(); c.put(lying('front', 1, { same: null }));
  assert.deepEqual(kinds(c.order('next')), ['closed', 'closed']);
  const a = c.stay(lying('front', 1, { same: null }));
  assert.equal(keeps(a)[0].book, 2, 'the book lying there is the next one, kept without being moved');
});

test('"retake" drops the last kept view, and the book must be moved or lifted before it is kept again', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('front', 1));
  assert.deepEqual(b.order('retake'), [{ do: 'drop', book: 1, view: 'lying', face: 'front', placing: 2, frame: 1300 }, { do: 'tone', name: 'retake', book: 1 }]);
  assert.deepEqual(b.stay(lying('front', 1), 1000), [], 'lying as it lay: not kept again');
  assert.deepEqual(b.put(lying('front', 1)), [], 'a hand over it (a sign) does not count as moving it');
  assert.equal(keeps(b.put(lying('front', 2)))[0].placing, 3);
  assert.deepEqual(kinds([...b.order('retake'), ...b.order('retake')]), ['drop', 'retake', 'drop', 'retake']);
  assert.deepEqual(b.m.state().kept, []);
  assert.deepEqual(kinds(b.order('retake')), ['nothing']);
  b.clear(300);
  assert.equal(keeps(b.put(lying('front', 2))).length, 1, 'lifted off and put back in the same place: kept');
});

test('"do over" clears the book and keeps its number', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('back', 1));
  assert.deepEqual(kinds(b.order('do-over')), ['drop', 'drop', 'do-over']);
  assert.equal(b.m.missing().length, 4);
  assert.deepEqual(b.stay(lying('back', 1), 1000), []);
  assert.equal(keeps(b.put(lying('front', 2)))[0].book, 1);
  assert.deepEqual(kinds(bench().order('do-over')), ['nothing']);
});

test('"do over" and "retake" during a proposed end', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('front', 1)); b.clear();
  b.order('retake');
  assert.equal(b.m.state().mode, 'proposed', 'a frame is left: the end stays proposed');
  assert.deepEqual(kinds(b.put(lying('front', 1))), ['continued', 'keep', 'kept']);
  b.clear(); b.order('do-over');
  assert.equal(b.m.state().mode, 'book', 'nothing left to end');
  const c = bench();
  c.put(lying('front', 0)); c.clear(); c.order('retake');
  assert.equal(c.m.state().mode, 'book', 'the only frame retaken: nothing left to end');
  assert.equal(keeps(b.put(lying('front', 0, { same: 0.1 })))[0].book, 1, 'an emptied book takes whatever comes');
});

test('"previous entry" reopens the last closed book; the book in hand is set aside whole and comes back', () => {
  const b = bench();
  assert.deepEqual(kinds(b.order('previous')), ['nothing']);
  whole(b); b.clear();
  const second = lying('front', 0, { same: 0.1 });
  b.put(second);
  assert.deepEqual(b.order('previous'), [{ do: 'reopened', book: 1 }, { do: 'tone', name: 'previous', book: 1 }]);
  assert.deepEqual([b.m.state().book, b.m.state().reopened], [1, true]);
  assert.deepEqual(b.stay(second, 1000), [], 'the second book still lying there is not taken into the first');
  b.clear(300);
  assert.equal(keeps(b.put(lying('front', 3)))[0].book, 1);
  assert.deepEqual(kinds(b.clear()), ['end-proposed']);
  const a = b.put(lying('front', 1, { same: 0.1 }), 400);
  assert.deepEqual(kinds(a), ['closed', 'closed'], 'the frame that showed a different book is not kept: whose it is is not known');
  assert.deepEqual([a[0].book, a[0].ask, a[0].changed, a[0].frames.length], [1, 2, true, 11]);
  assert.deepEqual([b.m.state().book, b.m.state().reopened, b.m.state().kept.length], [2, false, 1]);
  assert.equal(keeps(b.put(lying('front', 1)))[0].book, 2);
});

test('"previous entry" twice goes two back; a reopened book left unchanged is not read again', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next'); b.clear(300);
  b.put(lying('front', 0)); b.order('next'); b.clear(300);
  b.read({ book: 2, sure: true });
  b.order('previous');
  const a = b.order('previous');
  assert.deepEqual(a.slice(0, 2), [{ do: 'closed', book: 2, ask: 1, changed: false, frames: [1800], missing: a[0].missing }, { do: 'reopened', book: 1 }]);
  assert.equal(b.m.state().books[1].reading, 'sure');
  assert.deepEqual(kinds(b.order('previous')), ['nothing']);
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed']);
  assert.equal(b.m.state().book, 3);
});

test('"pause" ignores everything but "go on"', () => {
  const b = bench();
  b.put(lying('front', 0));
  assert.deepEqual(kinds(b.order('pause')), ['paused']);
  assert.deepEqual([...b.put(lying('front', 1)), ...b.clear(3000), ...b.put(lying('front', 2, { same: 0.1 }))], []);
  for (const name of ['retake', 'do-over', 'next', 'previous', 'done', 'pause']) assert.deepEqual(kinds(b.order(name)), ['paused']);
  assert.deepEqual([b.m.state().mode, b.m.state().kept.length], ['paused', 1]);
  assert.deepEqual(kinds(b.order('go-on')), ['resumed']);
  assert.deepEqual(kinds(b.put(lying('front', 1))), ['keep', 'kept']);
  assert.deepEqual(kinds(b.order('go-on')), ['nothing']);
});

test('after a pause stillness and emptiness are counted afresh, and the book may have been changed unseen', () => {
  const b = bench(), f = lying('front', 0);
  b.see({ board: 'hand+book', still: false, ...f }, 200); b.stay(f, 200);
  b.order('pause'); b.stay(f, 5000); b.order('go-on');
  assert.deepEqual(b.stay(f, 300), [], 'not kept on the first frame after the pause');
  assert.equal(keeps(b.stay(f)).length, 1);
  b.clear(500); b.order('pause'); b.see({ board: 'empty' }, 5000); b.order('go-on');
  assert.deepEqual(b.see({ board: 'empty' }, 1000), []);
  assert.deepEqual(tones(b.see({ board: 'empty' })), ['end-proposed']);

  const c = bench();
  c.put(f); c.order('pause'); c.order('go-on');
  assert.deepEqual(kinds(c.stay({ ...f, same: 0.1 }, 400)), ['closed', 'closed', 'keep', 'kept'], 'a different book, though no hand was seen');
});

test('pause during a proposed end: the proposal stands when work goes on', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear(); b.order('pause');
  const other = lying('front', 0, { same: 0.1 });
  assert.deepEqual(b.put(other, 3000), []);
  assert.deepEqual(kinds(b.order('next')), ['paused']);
  assert.deepEqual(kinds(b.order('go-on')), ['resumed']);
  assert.equal(b.m.state().mode, 'proposed');
  assert.deepEqual(b.stay(other, 300), [], 'stillness is counted afresh');
  assert.deepEqual(kinds(b.stay(other)), ['closed', 'closed', 'keep', 'kept']);

  const c = bench();
  c.put(lying('front', 0)); c.clear(); c.order('pause'); c.order('go-on');
  assert.deepEqual(kinds(c.put(lying('front', 1))), ['continued', 'keep', 'kept']);
});

test('two books in quick succession, the board never seen empty', () => {
  const b = bench();
  b.put(lying('front', 0));
  const a = b.put(lying('front', 0, { same: 0.1 }));
  assert.deepEqual(kinds(a), ['closed', 'closed', 'keep', 'kept']);
  const a2 = b.put(lying('front', 0, { same: 0.2 }));
  assert.deepEqual([a2[0].book, keeps(a2)[0].book], [2, 3]);
  assert.equal(b.m.state().books.length, 2);
});

test('an unlike reading with no hand seen since, or a likeness that is unknown, does not end a book', () => {
  const b = bench();
  b.put(lying('front', 0));
  assert.equal(keeps(b.stay(lying('front', 1, { same: 0.1 }), 400))[0].book, 1, 'no hand came in: the likeness is not believed');
  assert.equal(keeps(b.put(standing(0, { same: null })))[0].book, 1);
  assert.equal(keeps(b.put(open('details', { same: 0.45 })))[0].book, 1);
  assert.equal(keeps(b.put(lying('back', 0, { same: 0.1, of: 7 })))[0].book, 1, 'a likeness measured against another book is not used');
});

test('a command while the book is being moved loses nothing', () => {
  const b = bench(), moving = { board: 'hand+book', still: false, ...lying('front', 1, { place: [220, 150, 30] }) };
  b.put(lying('front', 0)); b.put(lying('front', 1));
  b.see(moving, 200);
  assert.deepEqual(kinds(b.order('retake')), ['drop', 'retake']);
  b.see(moving, 200);
  assert.equal(keeps(b.stay(lying('front', 2), 400))[0].placing, 3, 'where it lands is kept');
  b.see(moving, 200);
  const a = b.order('next');
  assert.deepEqual([a[0].do, a[0].frames.length], ['closed', 2]);
  assert.equal(keeps(b.stay(lying('front', 1), 400))[0].book, 2, 'what is put down after "next" is the next book');
  b.see({ board: 'hand', still: false }, 200);
  assert.deepEqual(kinds(b.order('previous')), ['reopened', 'previous']);
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed']);
  assert.deepEqual([b.m.state().book, b.m.state().kept.length], [2, 1], 'the book set aside is whole');
});

test('"next" on a half-empty second of board, and an unknown command', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear(500);
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed']);
  assert.deepEqual(b.see({ board: 'empty' }, 3000), []);
  assert.deepEqual(kinds(b.order('sing')), ['nothing']);
});

test('frames the camera cannot make out are passed over', () => {
  const b = bench();
  b.put(lying('front', 0)); b.see({ board: 'hand', still: false }, 200);
  let a = [];
  for (let i = 0; i < 12; i++) a.push(...b.see({ board: i % 3 ? 'empty' : 'unknown' }));
  assert.deepEqual(tones(a), ['end-proposed']);
});

test('a reading comes back sure: its own tone', () => {
  const b = bench();
  whole(b); b.order('next');
  assert.deepEqual(b.read({ book: 1, sure: true }), [{ do: 'read', book: 1, result: 'sure', unsure: [], late: false }, { do: 'tone', name: 'sure', book: 1 }]);
  assert.deepEqual(b.read({ book: 1, sure: true }), [], 'a second answer to the same asking is passed over');
  assert.deepEqual(b.read({ book: 9, sure: true }), []);
});

test('an unsure reading arriving after the next book has begun says what is wrong and leaves that book alone', () => {
  const b = bench();
  whole(b); b.clear(); b.put(lying('front', 0, { same: 0.1 }));
  const a = b.read({ book: 1, sure: false, unsure: ['price', 'isbn'] });
  assert.deepEqual(a, [{ do: 'read', book: 1, result: 'unsure', unsure: ['price', 'isbn'], late: false }, { do: 'tone', name: 'unsure', book: 1 },
    { do: 'say', key: 'unsure.price', book: 1 }, { do: 'say', key: 'unsure.isbn', book: 1 }]);
  assert.deepEqual([b.m.state().mode, b.m.state().book, b.m.state().kept.length], ['book', 2, 1]);
  assert.deepEqual(kinds(b.order('previous')), ['reopened', 'previous'], 'and it is put right by going back');
  assert.deepEqual(b.m.state().books[0].unsure, ['price', 'isbn']);
});

test('no answer in time: the book is marked "not yet read" and intake goes on', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next'); b.clear(300);
  assert.deepEqual(tones(b.put(lying('front', 0), 7200)), ['kept']);
  assert.deepEqual(b.stay(lying('front', 0)), [{ do: 'read', book: 1, result: 'unread', unsure: [], late: false }, { do: 'tone', name: 'unread', book: 1 }]);
  assert.deepEqual(tones(b.put(lying('front', 1))), ['kept']);
  assert.deepEqual(b.read({ book: 1, sure: false, unsure: ['title'] }), [{ do: 'read', book: 1, result: 'unsure', unsure: ['title'], late: true }], 'a late answer is recorded without a tone');
  assert.equal(b.m.state().books[0].reading, 'unsure');
});

test('a timeout told from outside does the same, once', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next');
  assert.deepEqual(kinds(b.read({ book: 1, timeout: true })), ['read', 'unread']);
  assert.deepEqual(b.read({ book: 1, timeout: true }), []);
  assert.deepEqual(b.see({ board: 'empty' }, 9000), []);
});

test('an answer to an earlier asking of a book since changed is passed over', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('front', 1)); b.order('next');
  b.order('previous'); b.order('retake');
  assert.equal(b.order('next')[0].ask, 2);
  assert.deepEqual(b.read({ book: 1, ask: 1, sure: true }), []);
  assert.deepEqual(kinds(b.read({ book: 1, ask: 2, sure: true })), ['read', 'sure']);
});

test('a reading that comes back during a pause is held and told on "go on"', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next'); b.order('pause');
  assert.deepEqual(b.read({ book: 1, sure: true }), []);
  assert.deepEqual(kinds(b.order('go-on')), ['resumed', 'read', 'sure']);
  assert.equal(b.m.state().books[0].reading, 'sure');
});

test('"done" closes what is open, ends the session, and only readings are heard after', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next'); b.clear(300);
  b.put(lying('front', 0)); b.put(lying('front', 1));
  b.order('previous');
  const a = b.order('done');
  assert.deepEqual(kinds(a), ['closed', 'closed', 'ended', 'ended']);
  assert.deepEqual([a[0].book, a[0].changed, a[1].book, a[1].frames.length], [1, false, 2, 2]);
  assert.deepEqual([...b.put(lying('front', 2)), ...b.order('retake'), ...b.order('go-on'), ...b.order('previous')], []);
  assert.deepEqual(kinds(b.read({ book: 2, sure: false, unsure: ['pages'] })), ['read', 'unsure', 'unsure.pages']);
  assert.equal(b.m.state().mode, 'ended');
});

test('the numbers sit in one place and can be changed', () => {
  assert.deepEqual(CONFIG.need, { lying: { faces: ['front', 'back'], placings: 3 }, standing: { placings: 3 }, open: { placings: 1 } });
  const b = bench({ emptyFor: 300, need: { standing: { placings: 1 } } });
  assert.deepEqual(b.m.missing().map((x) => x.more), [3, 3, 1, 1]);
  b.put(lying('front', 0));
  assert.deepEqual(tones(b.clear(400)), ['end-proposed']);
});

// ---- Hand signs. ----

test('the signs carry the commands by the names the machine knows', () => {
  assert.deepEqual(SIGNS, ['pause', 'next', 'done', 'previous', 'retake', 'do-over']);
});

test('a sign held over the empty board does what the same word does', () => {
  const b = bench(), v = bench();
  for (const x of [b, v]) { x.put(lying('front', 0)); x.put(lying('front', 1)); x.clear(300); }
  assert.deepEqual(b.show(4, 4), [], 'not yet held long enough');
  assert.deepEqual(b.show(4, 1), [{ do: 'drop', book: 1, view: 'lying', face: 'front', placing: 2, frame: 1300 }, { do: 'tone', name: 'retake', book: 1 }]);
  v.see({ board: 'hand', still: false }, 500);
  assert.deepEqual(v.order('retake'), [{ do: 'drop', book: 1, view: 'lying', face: 'front', placing: 2, frame: 1300 }, { do: 'tone', name: 'retake', book: 1 }]);
  assert.deepEqual(b.show(4, 10), [], 'one visit of the hand, one command');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(1)), ['closed', 'closed'], 'one finger: next book');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(3)), ['reopened', 'previous'], 'three: previous entry');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(5)), ['drop', 'do-over'], 'five: do over');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(2)), ['closed', 'ended', 'ended'], 'two: done');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(b.show(1), [], 'after the end signs do nothing');
});

test('the fist pauses and, shown again, goes on; during the pause only the fist is heeded', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear(300);
  assert.deepEqual(kinds(b.show(0)), ['paused']);
  assert.deepEqual([...b.put(lying('front', 1)), ...b.clear(300)], [], 'frames are not heeded');
  assert.deepEqual(kinds(b.show(1)), ['paused'], 'another sign is answered with the pause tone');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(0)), ['resumed']);
  assert.deepEqual([b.m.state().mode, b.m.state().kept.length], ['book', 1]);
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(0)), ['paused'], 'and pauses again');
});

test('no sign from an unsure hand, a hand that wanders, or a hand with a book in sight', () => {
  const b = bench();
  b.put(lying('front', 0)); b.clear(300);
  assert.deepEqual(b.see({ board: 'hand', still: false, hand: hand(1, false) }, 1000), [], 'fingers not counted beyond doubt');
  b.see({ board: 'empty' }, 300);
  let a = [];
  for (let i = 0; i < 10; i++) a.push(...b.see({ board: 'hand', still: false, hand: hand(1, true, 100 + 30 * i) }));
  assert.deepEqual(a, [], 'still coming in');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(b.see({ board: 'hand+book', still: false, hand: hand(1), ...lying('front', 1) }, 1000), [], 'a book is in sight');
  assert.deepEqual(b.see({ board: 'book', hand: hand(1), ...lying('front', 0, { sharp: 0.1 }) }, 1000), []);
  assert.equal(b.m.state().book, 1);
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(1)), ['closed', 'closed']);
});

test('signs are given at the very frames where hands.js gives them, however long the session', () => {
  const m = capture(), list = [], given = [], heard = [];
  const visit = (n, k) => [null, null, null, hand(n, false), ...Array.from({ length: k }, () => hand(n))];
  const frames = [...visit(1, 5), ...visit(4, 9), hand(3), null, ...Array.from({ length: 5 }, () => hand(3)), ...visit(5, 4), ...visit(3, 6),
    ...Array(40).fill(null), ...Array.from({ length: 30 }, (_, i) => hand(1 + (i % 2))), ...Array.from({ length: 5 }, () => hand(4))];
  for (const [i, h] of frames.entries()) {
    list.push(h);
    const sign = signOver(list); if (sign) given.push([i, sign.sign]);
    const a = m.frame({ t: (i + 1) * STEP, board: h ? 'hand' : 'empty', still: false, hand: h });
    if (a.length) heard.push([i, ...tones(a)]);
  }
  assert.deepEqual(given.map((g) => g[1]), ['next', 'retake', 'previous', 'retake']);
  assert.deepEqual(heard, given.map(([i]) => [i, 'nothing']), 'on an empty session each of these has nothing to act on');
});

// ---- Unsure about the book in hand. ----

test('details not read are told at once, while the book is in hand, and only once', () => {
  const b = bench();
  assert.deepEqual(b.read({ book: 1, sure: false, unsure: ['title'] }), [], 'nothing is kept yet: there is nothing it could be about');
  b.put(lying('front', 0));
  assert.deepEqual(b.read({ book: 1, sure: true }), [], 'all well is not news');
  assert.deepEqual(b.read({ book: 1, sure: false, unsure: ['title'] }), [{ do: 'tone', name: 'unsure', book: 1 }, { do: 'say', key: 'unsure.title', book: 1 }]);
  assert.deepEqual(b.read({ book: 1, sure: false, unsure: ['title'] }), [], 'told once');
  assert.deepEqual(kinds(b.read({ book: 1, sure: false, unsure: ['title', 'price'] })), ['unsure', 'unsure.price'], 'only what is new');
  assert.deepEqual([b.m.state().book, b.m.state().unsure, b.m.state().books], [1, ['title', 'price'], []]);
  assert.ok(TONES.includes('refused') && SAYS.includes('again'));
});

test('"next" is refused with the reason while the book is unsure; said again it closes the book as it is', () => {
  const b = bench();
  b.put(lying('front', 0)); b.read({ book: 1, sure: false, unsure: ['title'] });
  assert.deepEqual(b.order('next'), [{ do: 'tone', name: 'refused', book: 1 }, { do: 'say', key: 'unsure.title', book: 1 }]);
  assert.deepEqual([b.m.state().book, b.m.state().books.length], [1, 0]);
  const a = b.order('next');
  assert.deepEqual(kinds(a), ['closed', 'closed']);
  assert.equal(b.m.state().books[0].reading, 'waiting', 'its card is marked by the reading that follows the closing');

  const c = bench();
  c.put(lying('front', 0)); c.read({ book: 1, sure: false, unsure: ['title'] }); c.order('next');
  assert.deepEqual(tones(c.put(lying('front', 1))), ['kept']);
  assert.deepEqual(kinds(c.order('next')), ['refused', 'unsure.title'], 'something was kept since: refused afresh');
  assert.deepEqual(kinds(c.read({ book: 1, sure: true })), ['sure'], 'the reading that clears it has its tone');
  assert.deepEqual(kinds(c.order('next')), ['closed', 'closed']);
});

test('a placing whose measure disagrees is asked for again, and laid again it replaces the old one', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('front', 1));
  assert.deepEqual(b.read({ book: 1, sure: false, again: [1, 7] }), [{ do: 'tone', name: 'unsure', book: 1 },
    { do: 'say', key: 'again', book: 1, view: 'lying', face: 'front', placing: 1 }]);
  assert.deepEqual(b.stay(lying('front', 1), 500), [], 'the book goes on lying where it lay');
  assert.deepEqual(kinds(b.order('next')), ['refused', 'again']);
  assert.deepEqual(b.put(lying('front', 0)), [{ do: 'keep', book: 1, view: 'lying', face: 'front', placing: 1, frame: 2500, replaces: 600 },
    { do: 'tone', name: 'kept', book: 1 }], 'no sharper, and yet it takes the place of the doubted frame');
  assert.deepEqual(b.stay(lying('front', 0), 500), []);
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed'], 'given: nothing stands in the way');
});

test('a doubted placing is not retaken from the book as it lies, and a new placing of that view takes its place', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('front', 1));
  assert.deepEqual(kinds(b.read({ book: 1, sure: false, again: [2] })), ['unsure', 'again']);
  assert.deepEqual(b.stay(lying('front', 1), 1000), [], 'no hand has touched it');
  assert.deepEqual(b.put(lying('back', 0)).map((x) => x.do), ['keep', 'tone'], 'the other cover does not answer for it');
  assert.equal(b.m.state().kept.filter((k) => k.again).length, 1);
  const a = b.put(lying('front', 2));
  assert.deepEqual(a.slice(0, 2), [{ do: 'drop', book: 1, view: 'lying', face: 'front', placing: 2, frame: 1300 },
    { do: 'keep', book: 1, view: 'lying', face: 'front', placing: 4, frame: a[1].frame }]);
  assert.deepEqual(tones(a), ['kept']);
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed']);
});

test('"retake" still redoes only the last placing; "do over" clears every doubt', () => {
  const b = bench();
  b.put(lying('front', 0)); b.put(lying('front', 1)); b.put(lying('front', 2));
  b.read({ book: 1, sure: false, unsure: ['title'], again: [1, 3] });
  assert.deepEqual(b.order('retake').map((x) => x.placing ?? x.name), [3, 'retake']);
  assert.deepEqual(kinds(b.order('next')), ['refused', 'again', 'unsure.title'], 'the first placing and the title are still asked for');
  assert.deepEqual(kinds(b.order('do-over')), ['drop', 'drop', 'do-over']);
  assert.deepEqual(b.m.state().unsure, []);
  b.clear(300); b.put(lying('front', 0));
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed']);
});

test('another book laid down while this one is unsure is refused with the reason, once, and not kept', () => {
  const b = bench(), other = lying('front', 2, { same: 0.1 });
  b.put(lying('front', 0)); b.read({ book: 1, sure: false, unsure: ['isbn'] });
  assert.deepEqual(b.put(other, 400), [{ do: 'tone', name: 'refused', book: 1 }, { do: 'say', key: 'unsure.isbn', book: 1 }]);
  assert.deepEqual(b.stay(other, 2000), [], 'said once, and nothing of the other book is kept');
  assert.deepEqual([b.m.state().book, b.m.state().kept.length], [1, 1]);
  assert.deepEqual(kinds(b.put(lying('front', 1))), ['keep', 'kept'], 'the book itself is taken back');
  assert.deepEqual(kinds(b.clear()), ['end-proposed', 'need.lying.front', 'need.lying.back', 'need.standing', 'need.open', 'unsure.isbn']);
  assert.deepEqual(kinds(b.put(other, 400)), ['refused', 'unsure.isbn'], 'after a proposed end too');
  assert.equal(b.m.state().mode, 'proposed');
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed'], 'the reason was heard: "next" now closes it');
  assert.equal(keeps(b.put(lying('front', 0, { same: 0.1 })))[0].book, 2);
});

test('a book taken up again with its reading still out: the answer marks the card and asks for the placing', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next'); b.clear(300);
  b.order('previous');
  assert.deepEqual(kinds(b.read({ book: 1, ask: 1, sure: false, unsure: ['price'], again: [1] })), ['read', 'unsure', 'unsure.price', 'again']);
  assert.deepEqual(kinds(b.order('next')), ['refused', 'again', 'unsure.price']);
  b.order('pause');
  assert.deepEqual(b.read({ book: 1, sure: true }), []);
  assert.deepEqual(kinds(b.order('go-on')), ['resumed', 'sure'], 'what came during a pause is told when work goes on');
});

test('"done" on an unsure book is refused once with the reason; said again it ends the session', () => {
  const b = bench();
  b.put(lying('front', 0)); b.read({ book: 1, sure: false, unsure: ['title'] });
  assert.deepEqual(b.order('done'), [{ do: 'tone', name: 'refused', book: 1 }, { do: 'say', key: 'unsure.title', book: 1 }]);
  assert.deepEqual([b.m.state().mode, b.m.state().book, b.m.state().books.length], ['book', 1, 0], 'the session stays open');
  assert.deepEqual(kinds(b.order('done')), ['closed', 'ended', 'ended']);
  assert.equal(b.m.state().books[0].reading, 'waiting', 'its card is marked by the reading that follows the closing');

  const c = bench();
  c.put(lying('front', 0)); c.order('next'); c.clear(300);
  c.put(lying('front', 0)); c.read({ book: 2, sure: false, again: [1] });
  c.order('previous');
  assert.deepEqual(kinds(c.order('done')), ['refused', 'again'], 'the book set aside is unsure');
  assert.equal(c.order('done').at(-1).name, 'ended');
});

test('with voice off nothing is said and spoken commands are not heard; signs, the screen and the tones stay', () => {
  assert.equal(CONFIG.voice, true);
  const b = bench({ voice: false });
  b.put(lying('front', 0));
  assert.deepEqual(b.read({ book: 1, sure: false, unsure: ['title'] }), [{ do: 'tone', name: 'unsure', book: 1 }]);
  assert.deepEqual(b.m.state().told, [{ do: 'say', key: 'unsure.title', book: 1 }], 'what would have been said is there for the screen');
  assert.deepEqual(b.m.command('next', 700, 'voice'), [], 'not listening');
  assert.equal(b.m.state().book, 1);
  assert.deepEqual(b.m.command('next', 700, 'screen'), [{ do: 'tone', name: 'refused', book: 1 }]);
  assert.deepEqual([b.m.state().unsure, b.m.state().told.map((x) => x.key)], [['title'], ['unsure.title']], 'the reason of the refusal can be shown');
  assert.deepEqual(tones(b.put(lying('front', 1))), ['kept']);
  assert.deepEqual(b.m.state().told, [], 'the latest tone had nothing to add');
  assert.deepEqual(kinds(b.clear()), ['end-proposed']);
  assert.deepEqual(b.m.state().told.map((x) => [x.key, x.n]), [['need.lying.front', 1], ['need.lying.back', 3], ['need.standing', 3], ['need.open', 1], ['unsure.title', undefined]]);
  assert.deepEqual(kinds(b.show(1)), ['refused'], 'a sign is heeded');
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(kinds(b.show(1)), ['closed', 'closed']);

  const v = bench();
  v.put(lying('front', 0));
  assert.deepEqual(kinds(v.m.command('next', 700, 'voice')), ['closed', 'closed'], 'with voice on a spoken command is heard');
  v.clear(300); v.put(lying('front', 0)); v.read({ book: 2, sure: false, unsure: ['price'] });
  assert.deepEqual(kinds(v.m.command('done', 2000, 'voice')), ['refused', 'unsure.price']);
  assert.deepEqual(v.m.state().told, [{ do: 'say', key: 'unsure.price', book: 2 }], 'and what was said is kept for the screen all the same');
});

test('with hand signs off a sign commands nothing, but the hand still counts as having been at the book', () => {
  const b = bench({ hands: false });
  b.put(lying('front', 0)); b.put(lying('front', 1)); b.read({ book: 1, sure: false, again: [2] });
  b.see({ board: 'empty' }, 300);
  assert.deepEqual(b.show(1, 10), [], 'no command from the sign');
  assert.deepEqual(b.m.command('next', 2500, 'hand'), [], 'nor from a caller that reads signs itself');
  assert.equal(b.m.state().kept[1].again, 'lifted');
  assert.deepEqual(kinds(b.stay(lying('front', 1), 400)), ['keep', 'kept'], 'laid again: the doubted placing is replaced');
  assert.deepEqual(kinds(b.m.command('next', 3000, 'voice')), ['closed', 'closed'], 'voice is its own setting');
});

test('with voice and hand signs both off the screen gives the commands, and the empty board still asks', () => {
  const b = bench({ voice: false, hands: false });
  b.put(lying('front', 0));
  assert.deepEqual(kinds(b.clear()), ['end-proposed']);
  assert.deepEqual([...b.show(1), ...b.m.command('next', 2500, 'voice'), ...b.m.command('next', 2500, 'hand')], []);
  assert.deepEqual(kinds(b.put(lying('front', 1, { same: null }))), ['which-book']);
  assert.deepEqual(b.m.state().told, [{ do: 'say', key: 'ask.same-or-next' }], 'the question is there to be shown');
  assert.deepEqual(kinds(b.m.command('go-on', 3200, 'screen')), ['continued']);
  assert.deepEqual(kinds(b.stay(lying('front', 1))), ['keep', 'kept']);
  b.clear();
  assert.deepEqual(kinds(b.m.command('next', 5000, 'screen')), ['closed', 'closed']);
  assert.deepEqual(kinds(b.m.command('done', 5000, 'screen')), ['ended', 'ended']);

  const c = bench({ voice: false });
  c.put(lying('front', 0)); c.clear(300);
  assert.deepEqual(kinds(c.show(1)), ['closed', 'closed'], 'voice off alone: signs work');
});

// ---- The weight, said or typed beside the box ----

// What is known of a made-up paperback of 212 pages: weight.js foretells 188 to 331 g for it.
const KNOWN = { W: 140, H: 215, D: 16, pages: 212, binding: 'paper', paper: 'offset' };
const kept = (grams, source = 'voice', verdict = 'ok') => ({ grams, source, verdict });

test('a weight said while a book is open is told back at once, as understood, in English or Bangla', () => {
  const b = bench();
  b.put(lying('front', 0));
  assert.deepEqual(b.m.weight('two hundred and fifty grams', 700, 'voice'), [
    { do: 'weight', book: 1, weight: kept(250) }, { do: 'tone', name: 'weight', book: 1 }, { do: 'say', key: 'weight.heard', book: 1, grams: 250 }]);
  assert.deepEqual(b.m.state().weight, kept(250));
  assert.equal(b.m.state().kept.length, 1, 'the frames are left alone');
  assert.deepEqual(b.m.weight('আড়াইশো গ্রাম', 800, 'voice')[0].weight, kept(250));
  assert.deepEqual(b.m.weight('১ কেজি ২০০', 900, 'voice')[0].weight, kept(1200), 'nothing is known of the book yet, so any weight is taken');
  for (const name of ['weight', 'weight-again', 'weight-far']) assert.ok(TONES.includes(name), name);
  for (const key of ['weight.heard', 'weight.again', 'weight.far']) assert.ok(SAYS.includes(key), key);
});

test('words that are not a weight change nothing and sound nothing', () => {
  const b = bench();
  b.put(lying('front', 0));
  for (const text of ['next', 'go on', 'do over', 'two', 'page 212', 'one kilo two', 'hello there', '', '0', '20000']) {
    assert.deepEqual(b.m.weight(text, 700, 'voice'), [], text);
  }
  assert.equal(b.m.state().weight, null);
  assert.deepEqual(kinds(b.m.command('next', 800, 'voice')), ['closed', 'closed'], 'and a command is still a command');
});

test('a weight said before the first photo belongs to the book about to be laid down', () => {
  const b = bench();
  assert.deepEqual(kinds(b.m.weight('250', 0, 'voice')), ['weight', 'weight', 'weight.heard']);
  assert.deepEqual(b.m.state().weight, kept(250));
  whole(b); b.clear(); b.order('next');
  assert.deepEqual(b.m.state().books[0].weight, kept(250));
  assert.deepEqual(b.m.state().books[0].missing, []);
  assert.equal(b.m.state().weight, null, 'the next book starts without one');
});

test('a weight said with the board empty, on the way out, still belongs to the book not yet closed', () => {
  const b = bench();
  b.put(lying('front', 0));
  assert.deepEqual(tones(b.clear()), ['end-proposed']);
  assert.equal(b.m.weight('250 g', 2000, 'voice')[0].book, 1);
  assert.equal(b.m.state().mode, 'proposed', 'the proposed end stands');
  b.order('next');
  assert.deepEqual(b.m.state().books[0].weight, kept(250));
});

test('a weight that fits what is known of the book is kept; a later one that fits replaces it', () => {
  const b = bench();
  b.put(lying('front', 0)); b.read({ book: 1, sure: true, known: KNOWN });
  assert.deepEqual(kinds(b.m.weight('250', 700, 'voice')), ['weight', 'weight', 'weight.heard']);
  assert.deepEqual(b.m.weight('two sixty', 800, 'voice').at(-1), { do: 'say', key: 'weight.heard', book: 1, grams: 260 }, 'changed after being accepted');
  assert.deepEqual(b.m.state().weight, kept(260));
});

test('a weight somewhat off is asked again and kept only when the same number comes a second time', () => {
  const b = bench();
  b.put(lying('front', 0)); b.read({ book: 1, sure: true, known: KNOWN });
  assert.deepEqual(b.m.weight('500', 700, 'voice'), [
    { do: 'tone', name: 'weight-again', book: 1 }, { do: 'say', key: 'weight.again', book: 1, grams: 500, reason: 'heavier', low: 188, high: 331 }]);
  assert.equal(b.m.state().weight, null, 'not kept on the first saying');
  assert.deepEqual(kinds(b.m.weight('150', 800, 'voice')), ['weight-again', 'weight.again'], 'another number that is off is asked in its turn');
  assert.deepEqual(kinds(b.m.weight('500', 900, 'voice')), ['weight-again', 'weight.again'], 'and the first is no longer remembered');
  assert.deepEqual(b.m.weight('five hundred grams', 1000, 'voice'), [
    { do: 'weight', book: 1, weight: kept(500, 'voice', 'ask-again') }, { do: 'tone', name: 'weight', book: 1 }, { do: 'say', key: 'weight.heard', book: 1, grams: 500 }]);
  assert.deepEqual(b.m.state().weight, kept(500, 'voice', 'ask-again'), 'kept, with the doubt marked for the card');
});

test('a weight far off is told at once and not kept; whatever was kept before stays', () => {
  const b = bench();
  b.put(lying('front', 0)); b.read({ book: 1, sure: true, known: KNOWN });
  assert.deepEqual(b.m.weight('25', 700, 'voice'), [
    { do: 'tone', name: 'weight-far', book: 1 }, { do: 'say', key: 'weight.far', book: 1, grams: 25, reason: 'digit-lost', low: 188, high: 331 }]);
  assert.deepEqual(kinds(b.m.weight('25', 800, 'voice')), ['weight-far', 'weight.far'], 'said twice it is still not kept');
  assert.equal(b.m.state().weight, null);
  b.m.weight('250', 900, 'voice');
  assert.deepEqual(kinds(b.m.weight('2500', 1000, 'voice')), ['weight-far', 'weight.far']);
  assert.deepEqual(kinds(b.m.weight('500', 1100, 'voice')), ['weight-again', 'weight.again']);
  assert.deepEqual(b.m.state().weight, kept(250), 'the weight kept before stands until another is kept');
});

test('a doubted weight never holds the book up', () => {
  const b = bench();
  b.put(lying('front', 0)); b.read({ book: 1, sure: true, known: KNOWN });
  b.m.weight('500', 700, 'voice'); b.m.weight('25', 800, 'voice');
  assert.deepEqual(kinds(b.order('next')), ['closed', 'closed'], '"next" is not refused');
  assert.deepEqual([b.m.state().books[0].weight, b.m.state().books[0].missing], [null, ['weight']]);
  assert.deepEqual(kinds(b.put(lying('front', 1, { same: 0.1 }))), ['keep', 'kept'], 'and the next book is taken');
});

test('a book whose weight was never said is closed all the same, marked "weight missing"', () => {
  const b = bench();
  const a = [...whole(b), ...b.clear(), ...b.order('next')];
  assert.ok(!a.some((x) => x.do === 'weight' || /weight/.test(x.name ?? x.key ?? '')), 'nothing about the weight is sounded or said');
  assert.deepEqual(tones(a).slice(-2), ['end-proposed', 'closed']);
  assert.deepEqual([b.m.state().books[0].weight, b.m.state().books[0].missing], [null, ['weight']]);
  b.put(lying('front', 0, { same: 0.1 })); b.m.weight('300', 20000, 'voice');
  assert.deepEqual(kinds(b.order('done')), ['closed', 'ended', 'ended']);
  assert.deepEqual(b.m.state().books.map((x) => x.missing), [['weight'], []]);
});

test('a weight taken before anything was known is judged again when the book has been measured', () => {
  const b = bench();
  b.m.weight('500', 0, 'voice'); b.put(lying('front', 0));
  assert.deepEqual(b.read({ book: 1, sure: true, known: KNOWN }), [
    { do: 'weight', book: 1, weight: null }, { do: 'tone', name: 'weight-again', book: 1 },
    { do: 'say', key: 'weight.again', book: 1, grams: 500, reason: 'heavier', low: 188, high: 331 }], 'asked again while the book is in hand');
  assert.deepEqual(b.read({ book: 1, sure: true, known: KNOWN }), [], 'and only once');
  assert.deepEqual(kinds(b.m.weight('500', 900, 'voice')), ['weight', 'weight', 'weight.heard'], 'the same number once more settles it');

  const c = bench();
  c.m.weight('25', 0, 'voice'); c.put(lying('front', 0));
  assert.deepEqual(kinds(c.read({ book: 1, sure: true, known: KNOWN })), ['weight', 'weight-far', 'weight.far']);
  assert.equal(c.m.state().weight, null, 'far off: not kept');

  const d = bench();
  d.m.weight('250', 0, 'voice'); d.put(lying('front', 0));
  assert.deepEqual(d.read({ book: 1, sure: true, known: KNOWN }), [], 'a weight that fits is left in peace');
  assert.deepEqual(d.read({ book: 1, sure: false, unsure: ['title'], known: { ...KNOWN, pages: 900 } }).map((x) => x.name ?? x.key ?? x.do),
    ['weight', 'weight-far', 'weight.far', 'unsure', 'unsure.title'], 'told beside whatever else the reading found');
});

test('on a closed book a weight that no longer fits is kept and marked, and nothing is sounded for it', () => {
  const b = bench();
  b.m.weight('500', 0, 'voice'); b.put(lying('front', 0)); b.order('next');
  assert.deepEqual(b.read({ book: 1, ask: 1, sure: true, known: KNOWN }), [
    { do: 'weight', book: 1, weight: kept(500, 'voice', 'ask-again') },
    { do: 'read', book: 1, result: 'sure', unsure: [], late: false }, { do: 'tone', name: 'sure', book: 1 }]);
  assert.deepEqual(b.m.state().books[0].weight, kept(500, 'voice', 'ask-again'));
  assert.deepEqual(b.m.state().books[0].missing, []);
});

test('with voice off a weight is typed: a spoken one is not heard, the tone sounds and the number is there for the screen', () => {
  const b = bench({ voice: false });
  b.put(lying('front', 0)); b.read({ book: 1, sure: true, known: KNOWN });
  assert.deepEqual(b.m.weight('250', 700, 'voice'), [], 'not listening');
  assert.equal(b.m.state().weight, null);
  assert.deepEqual(b.m.weight('২৫০', 800, 'screen'), [{ do: 'weight', book: 1, weight: kept(250, 'screen') }, { do: 'tone', name: 'weight', book: 1 }]);
  assert.deepEqual(b.m.state().told, [{ do: 'say', key: 'weight.heard', book: 1, grams: 250 }]);
  assert.deepEqual(b.m.weight('500', 900, 'screen'), [{ do: 'tone', name: 'weight-again', book: 1 }]);
  assert.deepEqual(b.m.state().told.map((x) => [x.key, x.grams, x.low, x.high]), [['weight.again', 500, 188, 331]], 'the doubt can be shown with the foretold range');
  assert.deepEqual(b.m.weight('abc', 1000, 'screen'), [], 'nonsense typed is not a weight');
  b.order('next');
  assert.deepEqual(b.m.state().books[0].weight, kept(250, 'screen'));

  const v = bench();
  assert.deepEqual(v.m.weight('250', 0, 'screen')[0].weight, kept(250, 'screen'), 'with voice on a weight may be typed too');
});

test('a weight goes to the book taken up again with "previous entry", and the book set aside keeps its own', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('next'); b.clear(300);
  b.put(lying('front', 0)); b.m.weight('410', 2000, 'voice');
  b.order('previous');
  assert.equal(b.m.weight('250', 2100, 'voice')[0].book, 1);
  assert.deepEqual(kinds(b.order('done')), ['closed', 'closed', 'ended', 'ended']);
  assert.deepEqual(b.m.state().books.map((x) => x.weight), [kept(250), kept(410)]);
});

test('during a pause a weight is answered with the pause tone and not taken; after the end it is not heeded', () => {
  const b = bench();
  b.put(lying('front', 0)); b.order('pause');
  assert.deepEqual(b.m.weight('250', 700, 'voice'), [{ do: 'tone', name: 'paused', book: 1 }]);
  assert.deepEqual(b.m.weight('hello', 700, 'voice'), [], 'talk during a pause is passed over');
  b.order('go-on');
  assert.equal(b.m.state().weight, null);
  b.m.weight('250', 800, 'voice'); b.order('done');
  assert.deepEqual(b.m.weight('300', 900, 'voice'), []);
  assert.deepEqual(b.m.state().books[0].weight, kept(250));
});

test('"do over" drops the frames, not the weight: it is the same book', () => {
  const b = bench();
  b.put(lying('front', 0)); b.m.weight('250', 700, 'voice');
  assert.deepEqual(kinds(b.order('do-over')), ['drop', 'do-over']);
  assert.deepEqual(b.m.state().weight, kept(250));
});
