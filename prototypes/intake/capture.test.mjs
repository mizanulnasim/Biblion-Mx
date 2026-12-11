// node --test capture.test.mjs : scripted runs of what the camera would report, a frame every 100 ms, with commands
// and reading results dropped in between. No pictures: the observations are written by hand.
import test from 'node:test'; import assert from 'node:assert/strict';
import { capture, CONFIG } from './capture.js';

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
    order: (name) => m.command(name, t),
    read: (r) => m.reading(r),
  };
  return b;
}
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
