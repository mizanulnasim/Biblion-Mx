// Free-hand intake: what to keep, when a book ends, and what each command does. No pictures are looked at here.
//
// The phone films the grey board without stopping while the worker lays one book down in several places and turns:
// lying (front, back), standing, open. Other modules look at each frame and say what they see; this one only decides
// the order of things, and answers with actions for the caller to carry out. It never waits and never looks at a clock:
// time is the `t` of the frames and commands it is given.
//
// What it is given:
//   frame(o)       o = { t (ms), board: 'empty'|'book'|'hand'|'hand+book'|'unknown', still, sharp, view: 'lying'|
//                  'standing'|'open'|null, face (which cover, side or page is up, if known), place: [x mm, y mm,
//                  angle °], same (likeness to the covers of the book now being taken, 0..1, or null), glare,
//                  problems: [names], and optionally id (names the frame; else t) and of (the number of the book
//                  `same` was measured against; a likeness to any book but the present one is not used) and hand
//                  (what handIn of hands.js gave for this frame, or null: the signs are read from these) }
//   command(name, t, source)   'next' | 'do-over' | 'retake' | 'previous' | 'done' | 'pause' | 'go-on'; source says
//                  where it came from, 'voice' | 'hand' | 'screen': one from a source turned off is not heeded
//   reading(r)     r = { book, sure, unsure: [fields], again: [placings whose measure disagrees with the rest] } or
//                  { book, timeout: true }; optionally ask, the number the 'closed' action carried, so that an answer
//                  about a book changed since is passed over. It may come at any time for the book in hand, read
//                  from the frames kept so far, and once for each closing of a book. It may carry known: { W, H, D,
//                  pages, binding, paper }, what is known of the book so far (as weight.js takes it): the weight
//                  is foretold from it
//   weight(text, t, source)    what was said ('voice') or typed ('screen') when it may be the weight read off the
//                  kitchen scale beside the box. It is for the book now open, at any moment: before its first
//                  photo, between placings, or with the board empty before the next book is laid down
// Each returns a list of actions:
//   { do: 'keep', book, view, face, placing, frame, replaces? }   keep this frame (in place of an earlier one)
//   { do: 'drop', book, view, face, placing, frame }              a kept frame is no longer wanted
//   { do: 'tone', name, book }                                    TONES below
//   { do: 'say', key, ... }                                       SAYS below; said after the tone before it
//   { do: 'closed', book, ask, changed, frames, missing }         send the book to be read (when changed)
//   { do: 'reopened', book }
//   { do: 'read', book, result: 'sure'|'unsure'|'unread', unsure, late }   what to mark on the book's card
//   { do: 'weight', book, weight: { grams, source, verdict } | null }      the book's weight is now this
//   { do: 'ended' }
// missing() tells what the present book still needs; state() tells where things stand.
//
// The rules, in short. A frame is kept only when the book has lain still, with no hand in view, for stillFor. Each
// placing keeps its best frame (without glare before with, then the sharper). A placing is new when the book lies
// moveMin or turnMin away from every kept one of the same view and face. The board empty for emptyFor proposes the
// end; the book closes only when a different book is laid down or 'next' is given, and the same book laid back goes
// on. A different book laid down with no empty board between closes the book too, but only if a hand was seen since.
// After 'retake', 'do over', 'next' and 'previous entry' the book lying on the board is not kept as it lies: it must
// be moved or lifted off first. 'Previous entry' sets the book in hand aside whole and takes it up again afterwards.
//
// A hand sign is a command like a spoken one: the fist pauses and, during a pause, goes on. Signs are heeded only
// with no book in sight.
//
// Unsure about the book in hand (owner's decision): it is told at once, with the 'unsure' tone and what is wrong, and
// the book stays open. A placing whose measure disagrees is asked for again: once a hand has been at the book, the
// next fit frame of that placing replaces it, or a new placing of the same view and face takes its place. Details
// not read stay asked for until a reading of the book no longer names them. Until then 'next' and a different book
// laid down are refused with the reason; 'next' given again after that closes the book as it is, and 'do over'
// clears the doubts with the frames. 'Done' is refused once in the same way.
//
// The weight (owner's decision): the number is told back at once, as understood. It is checked against the weight
// foretold from what is known of the book, and with nothing known yet it is taken as it is. A number that fits
// replaces the one before. One that is somewhat off is asked again and kept only when the same number comes a second
// time; one that is far off is not kept. Whatever was kept before stays until another number is kept. When more
// becomes known of the book its weight is judged again: one that no longer fits is asked again while the book is in
// hand, and only marked on a closed book. Text that is not a weight changes nothing and sounds nothing. The weight
// never holds a book up: a book closed without one is "weight missing" in state().
//
// Voice and hand signs can each be turned off (voice: false, hands: false). With voice off nothing is said (no 'say'
// actions) and spoken commands and weights are not heeded; with hands off no sign commands anything. The tones stay, and what
// would have been said is in state().told for the screen.

import { signOver } from './hands.js';
import { parseWeight, expectedWeight, checkWeight } from './weight.js';

export const CONFIG = {
  stillFor: 300,        // ms the book must lie still, alone on the board, before a frame of it may be kept
  stillWithin: [3, 2],  // mm and degrees: drifting further than this from where the stillness began starts it afresh
  emptyFor: 1000,       // ms of empty board that propose the end of the book
  moveMin: 40,          // mm: moved this far from every kept placing of the same view and face, the placing is new
  turnMin: 20,          // degrees: or turned this far
  sharpMin: 0.4,        // a frame less sharp than this is not kept (in the units of whoever measures `sharp`)
  betterBy: 1.05,       // a frame replaces the kept one of its placing when this many times as sharp
  sameMin: 0.6,         // likeness from which the book on the board is taken for the present one
  otherMax: 0.3,        // likeness up to which it is taken for a different one; between the two it is not known
  complainAfter: 1500,  // ms a settled book may go on being unfit to keep before the reason is said
  readWait: 8000,       // ms after closing with no reading back before the book is marked "not yet read"
  voice: true,          // speak ('say' actions) and heed spoken commands
  hands: true,          // heed hand signs
  handFrames: 30,       // after this many frames in a row without a hand, the hand readings before them are forgotten
  need: {               // how many placings each book needs; the two covers each need their own
    lying: { faces: ['front', 'back'], placings: 3 },
    standing: { placings: 3 },
    open: { placings: 1 },
  },
};

// Every tone the machine asks for; each outcome has its own.
export const TONES = [
  'kept',          // a new placing was kept
  'complete',      // that placing was the last the book needed
  'not-kept',      // the book has settled but cannot be kept; the reason is said after it
  'end-proposed',  // the board is empty: is the book finished? what is missing is said after it
  'continued',     // the same book is back (or 'go on' was given): it goes on
  'which-book',    // a book is back and it cannot be told whether it is the same
  'closed',        // the book is closed
  'sure', 'unsure', 'unread',  // the reading: all sure; something unsure (said after it); not read in time
  'refused',       // the book in hand is unsure and cannot be left yet; the reason is said after it
  'retake', 'do-over', 'previous', 'paused', 'resumed', 'ended',  // the answer to each command
  'nothing',       // the command had nothing to act on
  'weight',        // a weight was kept; the number as understood is said after it
  'weight-again',  // the weight heard is somewhat off for this book: say it once more
  'weight-far',    // the weight heard cannot be this book's: it is not kept
];
// Every text the machine asks to have said, for the wording in English and Bangla. A * stands for a name that
// comes from outside: the cover as the frames name it, a problem as the frame finder names it, a field of the card.
export const SAYS = [
  'need.lying.*',      // n more placings lying with this cover up ('need.lying.front', 'need.lying.back'); carries n
  'need.standing',     // n more placings standing; carries n
  'need.open',         // n more open pages; carries n
  'problem.soft',      // the book lies still but the picture is not sharp
  'problem.view',      // it cannot be told how the book lies
  'problem.*',         // whatever else the frame names in `problems`
  'ask.same-or-next',  // is this the same book? say "go on" or "next"
  'unsure.*',          // this field of the card is unsure or not read ('unsure.title'); carries the book's number
  'again',             // lay it again: this placing's measure disagrees; carries book, view, face and placing
  'weight.heard',      // the weight as understood; carries book and grams
  'weight.again',      // is that right? say it once more; carries book, grams, the reason as checkWeight names it,
                       // and the low and high of the weight foretold
  'weight.far',        // that cannot be this book's weight; carries the same
];

const turned = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const near = (p, q, mm, deg) => Math.hypot(p[0] - q[0], p[1] - q[1]) < mm && turned(p[2], q[2]) < deg;

// One intake session. config changes any of CONFIG's numbers; `need` is changed one view at a time.
export function capture(config = {}) {
  const c = { ...CONFIG, ...config, need: { ...CONFIG.need, ...config.need } };
  const blank = (id) => ({ id, kept: [], count: 0, asks: 0, asked: 0, sent: null, reading: null, unsure: [], warned: false, weight: null, asking: null, foretold: null });
  const books = [];        // the books closed so far, in order; one of them may be reopened
  let fresh = blank(1);    // the book not yet closed
  let cur = fresh;         // the book frames go to: the fresh one, or a reopened one while the fresh one is set aside
  let mode = 'book';       // 'book' | 'proposed' (end proposed) | 'paused' | 'ended'
  let resume = null;       // the mode to go back to after a pause
  let now = 0;             // the latest time heard of
  let still = null;        // since when and where the book has lain still: { t, place, kept, told }
  let emptySince = null;   // since when the board has been empty
  let touched = false;     // a hand or an empty board was seen since the last settled frame
  let rest = null;         // how the book lay when last seen settled; forgotten once no book is in sight
  let hold = null;         // a lie that is not to be kept until the book is moved from it
  let asked = false;       // "is this the same book?" has been asked in this proposed end
  const held = [];         // what readings would have sounded during a pause, for when work goes on
  const hands = [];        // the frames' hand readings, oldest first, back to the last long stretch without a hand
  let handless = 0;        // how many frames in a row have had no hand reading
  let told = [];           // what was (to be) said after the latest tone, voice on or off

  const tone = (name, book = cur.id) => ({ do: 'tone', name, book });
  const say = (key, more) => ({ do: 'say', key, ...more });
  const drop = (b, k) => ({ do: 'drop', book: b.id, view: k.view, face: k.face, placing: k.placing, frame: k.frame });
  // What makes book b unsure, ready to be said: the placings to lay again, then the details not read. A kept frame's
  // `again` is 'asked' from when its placing is asked for again, and 'lifted' once a hand has been at the book since.
  const doubts = (b = cur) => [
    ...b.kept.filter((k) => k.again).map((k) => say('again', { book: b.id, view: k.view, face: k.face, placing: k.placing })),
    ...b.unsure.map((f) => say('unsure.' + f, { book: b.id }))];
  // Book b's weight becomes w (null: none is kept), for the caller's record.
  const weigh = (b, w) => { b.weight = w; return { do: 'weight', book: b.id, weight: w && { ...w } }; };
  // A weight that does not fit book b: the tone and what to say. Somewhat off, the number is remembered as asked
  // again; far off, it is forgotten.
  function misfit(b, grams, { verdict, reason }) {
    const far = verdict === 'far';
    b.asking = far ? null : grams;
    return [tone(far ? 'weight-far' : 'weight-again', b.id), say(far ? 'weight.far' : 'weight.again', { book: b.id, grams, reason, low: b.foretold.low, high: b.foretold.high })];
  }
  // Whether a frame shows the book lying as a kept frame or a remembered lie has it.
  const alike = (k, o) => k.view === o.view && k.face === (o.face ?? null) && near(k.place, o.place, c.moveMin, c.turnMin);

  // What book b still needs: one entry for each view (and cover) short of its placings.
  function missing(b = cur) {
    const out = [];
    for (const [view, n] of Object.entries(c.need)) for (const face of n.faces ?? [null]) {
      const more = n.placings - b.kept.filter((k) => k.view === view && (face === null || k.face === face)).length;
      if (more > 0) out.push({ view, face, more, key: 'need.' + view + (face ? '.' + face : '') });
    }
    return out;
  }

  // Close book b. It is to be read (again) only if its kept frames differ from those last sent; a book emptied by
  // "do over" has nothing to read. The fresh book joins the closed ones and a new fresh one is begun.
  function shut(b, out) {
    const frames = b.kept.map((k) => k.frame), changed = frames.join() !== b.sent;
    if (changed) Object.assign(b, { sent: frames.join(), asks: b.asks + 1, asked: now, reading: frames.length ? 'waiting' : null, unsure: [] });
    b.warned = false;
    out.push({ do: 'closed', book: b.id, ask: b.asks, changed, frames, missing: missing(b) });
    if (b === fresh) { books.push(b); fresh = blank(b.id + 1); }
    cur = fresh;
  }

  // Record how a book's reading came out and give its tone. An answer after "not yet read" is recorded silently:
  // by then the worker is busy with another book, and the card waits in the list.
  function mark(b, result, unsure, out) {
    const late = b.reading === 'unread';
    Object.assign(b, { reading: result, unsure });
    out.push({ do: 'read', book: b.id, result, unsure, late });
    if (!late) out.push(tone(result, b.id), ...unsure.map((f) => say('unsure.' + f, { book: b.id })));
  }

  // Take note of the time; books whose reading has not come back within readWait are marked "not yet read".
  function clock(t, out) {
    now = Math.max(now, t);
    for (const b of books) if (b.reading === 'waiting' && now - b.asked >= c.readWait) mark(b, 'unread', [], out);
  }

  // A book lies settled and alone. Decide whose it is, then keep the frame if it is a new placing, a better
  // picture of a kept one, or a placing asked for again. A different book is refused while the present one is
  // unsure: the reason is said once for each time it is laid down, and whose the next frame is is judged afresh.
  function settled(o, out) {
    const lie = o.view && o.place;
    if (hold) { if (!lie || alike(hold, o)) return; hold = null; }
    const moved = touched, same = o.of == null || o.of === cur.id ? o.same : null;
    touched = false;
    if (cur.kept.length && (mode === 'proposed' || moved)) {
      const other = same != null && same <= c.otherMax, known = other || (same != null && same >= c.sameMin);
      if (other && doubts().length) {
        touched = true;
        if (!still.told) { still.told = cur.warned = true; out.push(tone('refused'), ...doubts()); }
        return;
      }
      if (mode === 'proposed' && !known) {
        if (!asked) out.push(tone('which-book'), say('ask.same-or-next'));
        asked = true;
        return;
      }
      if (mode === 'proposed' && !other) out.push(tone('continued'));
      mode = 'book';
      if (other) {
        const back = cur !== fresh;
        shut(cur, out); out.push(tone('closed', out.at(-1).book));
        // A reopened book has closed and the book set aside is taken up again: this frame was judged against the
        // reopened one, so whose it is must be judged afresh on the next.
        if (back && fresh.kept.length) { touched = true; return; }
      }
    }
    rest = lie ? { view: o.view, face: o.face ?? null, place: o.place } : null;
    const why = !lie ? ['view'] : o.problems?.length ? o.problems : o.sharp < c.sharpMin ? ['soft'] : null;
    if (why) {
      if (!still.kept && !still.told && o.t - still.t >= c.stillFor + c.complainAfter) { still.told = true; out.push(tone('not-kept'), ...why.map((w) => say('problem.' + w))); }
      return;
    }
    const frame = o.id ?? o.t, glare = !!o.glare, was = cur.kept.find((k) => alike(k, o));
    still.kept = true;
    if (!was) {
      const short = missing().length, old = cur.kept.findIndex((k) => k.again && k.view === o.view && k.face === (o.face ?? null));
      if (old >= 0) out.push(drop(cur, cur.kept.splice(old, 1)[0]));
      cur.kept.push({ view: o.view, face: o.face ?? null, place: o.place, placing: ++cur.count, frame, sharp: o.sharp, glare, again: null });
      out.push({ do: 'keep', book: cur.id, view: o.view, face: o.face ?? null, placing: cur.count, frame }, tone(short && !missing().length ? 'complete' : 'kept'));
    } else if (was.again === 'lifted' || (was.glare && !glare) || (was.glare === glare && o.sharp >= was.sharp * c.betterBy)) {
      out.push({ do: 'keep', book: cur.id, view: was.view, face: was.face, placing: was.placing, frame, replaces: was.frame });
      if (was.again) out.push(tone('kept'));
      Object.assign(was, { frame, sharp: o.sharp, glare, again: null });
    } else return;
    cur.warned = false;
  }

  // One frame's observation of the board. Nothing is done during a pause; after the end only late readings are
  // still timed.
  function look(o) {
    const out = [];
    if (mode === 'paused') return out;
    clock(o.t, out);
    if (mode === 'ended' || o.board === 'unknown') return out;
    if (o.board !== 'book') {
      still = null; touched = true;
      for (const k of cur.kept) if (k.again) k.again = 'lifted';
      if (o.board !== 'hand+book') rest = hold = null;
      if (o.board !== 'empty') { emptySince = null; return out; }
      emptySince ??= o.t;
      if (mode === 'book' && cur.kept.length && o.t - emptySince >= c.emptyFor) {
        mode = 'proposed'; asked = false;
        out.push(tone('end-proposed'), ...missing().map((x) => say(x.key, { n: x.more })), ...doubts());
      }
      return out;
    }
    emptySince = null;
    if (!o.still) { still = null; return out; }
    if (!still || (o.place && still.place && !near(o.place, still.place, ...c.stillWithin))) still = { t: o.t, place: o.place, kept: false, told: false };
    if (o.t - still.t >= c.stillFor) settled(o, out);
    return out;
  }

  // What goes out to the caller: what was to be said after the latest tone is remembered, and left out with voice off.
  function answer(out) {
    if (out.some((x) => x.do === 'tone')) told = out.filter((x) => x.do === 'say');
    return c.voice ? out : out.filter((x) => x.do !== 'say');
  }

  // One frame: what the board shows, then the hand. The frame's hand reading joins the earlier ones (none while a
  // book is in sight), and a sign just given is carried out as the command it stands for, during a pause too.
  function frame(o) {
    const out = look(o);
    if (!c.hands) return answer(out);
    hands.push(o.board === 'book' || o.board === 'hand+book' ? null : o.hand ?? null);
    handless = hands.at(-1) ? 0 : handless + 1;
    if (handless >= c.handFrames) hands.splice(0, hands.length - c.handFrames);
    const sign = signOver(hands)?.sign;
    if (sign) out.push(...obey(sign === 'pause' && mode === 'paused' ? 'go-on' : sign, o.t));
    return answer(out);
  }

  // What each command does when work is not paused. Each answers with its own tone, or 'nothing' when there was
  // nothing for it to act on. After the first four the book on the board must be moved before it is kept again.
  const orders = {
    // Close the present book as it stands. An unsure book is not closed the first time: the reason is said.
    next(out) {
      if (!cur.kept.length) return out.push(tone('nothing'));
      if (doubts().length && !cur.warned) { cur.warned = true; return out.push(tone('refused'), ...doubts()); }
      shut(cur, out); out.push(tone('closed', out.at(-1).book));
      mode = 'book'; hold = rest;
    },
    // This book from the start: every kept frame of it is dropped, and its doubts with them; its number stays.
    'do-over'(out) {
      if (!cur.kept.length) return out.push(tone('nothing'));
      out.push(...cur.kept.splice(0).map((k) => drop(cur, k)), tone('do-over'));
      cur.unsure = [];
      mode = 'book'; hold = rest;
    },
    // Drop the placing kept last; given again it drops the one before. A proposed end stands while frames are left.
    retake(out) {
      if (!cur.kept.length) return out.push(tone('nothing'));
      out.push(drop(cur, cur.kept.pop()), tone('retake'));
      if (!cur.kept.length) mode = 'book';
      hold = rest;
    },
    // Reopen the closed book before the present one. A reopened book is closed again on the way; the fresh book
    // is left as it is and taken up again when the reopened one closes.
    previous(out) {
      const i = cur === fresh ? books.length - 1 : books.indexOf(cur) - 1;
      if (i < 0) return out.push(tone('nothing'));
      if (cur !== fresh) shut(cur, out);
      cur = books[i]; mode = 'book'; hold = rest;
      out.push({ do: 'reopened', book: cur.id }, tone('previous'));
    },
    // End the session: a reopened book and a begun one are closed with what they have. While either is unsure the
    // session is not ended the first time: the reason is said.
    done(out) {
      const open = [...new Set([cur, fresh])].filter((b) => b.kept.length);
      if (open.some((b) => doubts(b).length && !b.warned)) {
        for (const b of open) b.warned = true;
        return out.push(tone('refused'), ...open.flatMap((b) => doubts(b)));
      }
      if (cur !== fresh) shut(cur, out);
      if (fresh.kept.length) shut(fresh, out);
      mode = 'ended';
      out.push({ do: 'ended' }, tone('ended'));
    },
    // Stop heeding frames and commands until "go on".
    pause(out) { resume = mode; mode = 'paused'; out.push(tone('paused')); },
    // Outside a pause: the answer to a proposed end, "it is the same book, go on".
    'go-on'(out) {
      if (mode !== 'proposed') return out.push(tone('nothing'));
      mode = 'book'; emptySince = null;
      out.push(tone('continued'));
    },
  };

  // A command, by voice or hand sign. During a pause everything but "go on" is answered with the pause tone and
  // changes nothing; "go on" takes work up where it stopped, stillness and emptiness counted afresh, and then lets
  // the readings that came back meanwhile be heard. After the end commands do nothing.
  function obey(name, t) {
    const out = [];
    if (mode === 'ended') return out;
    if (mode === 'paused') {
      if (name !== 'go-on') return [tone('paused')];
      mode = resume; still = emptySince = null; touched = true;
      out.push(tone('resumed'), ...held.splice(0));
      clock(t, out);
      return out;
    }
    clock(t, out);
    if (orders[name]) orders[name](out); else out.push(tone('nothing'));
    return out;
  }

  // A command from outside. One spoken with voice off, or signed with hand signs off, is not heeded at all.
  const command = (name, t, source) => ((source === 'voice' && !c.voice) || (source === 'hand' && !c.hands) ? [] : answer(obey(name, t)));

  // A reading has come back, or was given up on. A closed book takes it only when waiting for it or marked "not
  // yet read", and its card is marked. The book in hand takes one at any time once it has a frame: what is newly
  // unsure is told at once, and so is its being sure after all; the placings to lay again are asked for.
  function reading(r) {
    const out = [], b = r.book === cur.id ? cur : books.find((x) => x.id === r.book);
    const due = b && (b.reading === 'waiting' || (b.reading === 'unread' && !r.timeout));
    const inHand = b === cur && mode !== 'ended' && !r.timeout && cur.kept.length > 0;
    if (!b || (r.ask != null && r.ask !== b.asks) || !(due || inHand)) return out;
    if (r.timeout) mark(b, 'unread', [], out);
    else {
      if (r.known) foretell(b, r.known, inHand, out);
      const unsure = r.sure ? [] : r.unsure ?? [], had = doubts(b).length;
      const lay = inHand && !r.sure ? b.kept.filter((k) => r.again?.includes(k.placing)) : [], newly = lay.filter((k) => !k.again);
      const news = due ? [] : unsure.filter((f) => !b.unsure.includes(f)).map((f) => say('unsure.' + f, { book: b.id }));
      if (inHand) for (const k of b.kept) k.again = lay.includes(k) ? k.again ?? 'asked' : null;
      if (due) mark(b, r.sure ? 'sure' : 'unsure', unsure, out); else b.unsure = unsure;
      news.unshift(...newly.map((k) => say('again', { book: b.id, view: k.view, face: k.face, placing: k.placing })));
      if (news.length) b.warned = false;
      if (!due && news.length) out.push(tone('unsure', b.id));
      out.push(...news);
      if (!due && had && !doubts(b).length) out.push(tone('sure', b.id));
    }
    return mode === 'paused' ? (held.push(...out), []) : answer(out);
  }

  // What was said or typed, when it is a weight: for the present book, told back at once. During a pause it is
  // answered with the pause tone and not taken; spoken with voice off, or after the end, it is not heeded.
  function weight(text, t, source) {
    const heard = parseWeight(text), out = [];
    if (!heard || mode === 'ended' || (source === 'voice' && !c.voice)) return out;
    if (mode === 'paused') return answer([tone('paused')]);
    clock(t, out);
    const { grams } = heard, fit = checkWeight(grams, cur.foretold);
    if (fit.verdict === 'ok' || (fit.verdict === 'ask-again' && cur.asking === grams)) {
      cur.asking = null;
      out.push(weigh(cur, { grams, source, verdict: fit.verdict }), tone('weight'), say('weight.heard', { book: cur.id, grams }));
    } else out.push(...misfit(cur, grams, fit));
    return answer(out);
  }

  // More is known of book b: its weight is foretold afresh and a weight already kept is judged again. One that no
  // longer fits is asked again while the book is in hand; on a closed book it stays, marked with the verdict.
  function foretell(b, known, inHand, out) {
    b.foretold = expectedWeight(known);
    const fit = b.weight && checkWeight(b.weight.grams, b.foretold);
    if (!fit || fit.verdict === b.weight.verdict) return;
    if (fit.verdict === 'ok' || !inHand) return out.push(weigh(b, { ...b.weight, verdict: fit.verdict }));
    const { grams } = b.weight;
    out.push(weigh(b, null), ...misfit(b, grams, fit));
  }

  // Where things stand: the mode, the present book, its kept frames (`again` set on those asked for again), its
  // details not read and its weight, what was to be said after the latest tone, and every closed book with its
  // reading (null: nothing to read, 'waiting', 'sure', 'unsure', 'unread'), its weight, and what it was saved
  // without (['weight'] when no weight was kept).
  const record = (b) => b.weight && { ...b.weight };
  const state = () => ({
    mode, book: cur.id, reopened: cur !== fresh, kept: cur.kept.map((k) => ({ ...k })), unsure: cur.unsure, weight: record(cur), told,
    books: books.map((b) => ({ id: b.id, reading: b.reading, unsure: b.unsure, frames: b.kept.map((k) => k.frame), weight: record(b), missing: b.weight ? [] : ['weight'] })),
  });

  return { frame, command, reading, weight, missing, state };
}
