// node --test ask.test.mjs : the ladder for asking a model, with made-up providers and a clock moved by hand.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeAsker, spent, monthOf } from './ask.js';

const DEC11 = Date.UTC(2026, 11, 11, 9), DAY = 86400000, SECRET = 'Nilufa Ghoramara owes 4,250 taka';

// A clock that only moves when told to; advance() lets everything that was waiting for that moment go on.
function fakeClock(t = DEC11) {
  let waits = [];
  const breathe = () => new Promise((r) => setImmediate(r));
  return {
    now: () => t,
    set(ms) { t = ms; },
    waiting: () => waits.length,
    sleep(ms) {
      const w = { at: t + ms };
      const p = new Promise((res) => { w.res = res; });
      waits.push(w);
      p.cancel = () => { waits = waits.filter((x) => x !== w); };
      return p;
    },
    async advance(ms) {
      await breathe(); t += ms;
      const due = waits.filter((w) => w.at <= t); waits = waits.filter((w) => w.at > t);
      for (const w of due) w.res();
      await breathe();
    },
  };
}

// A made-up provider: answers with what it is given (a value, or a function of the task), and counts its calls.
function fake(answer, cents = 0) {
  const p = { calls: [], cost: () => cents, call(asked) { p.calls.push(asked); return typeof answer === 'function' ? answer(asked) : answer; } };
  return p;
}
const hang = () => new Promise(() => {});
const task = (over = {}) => ({ kind: 'unsure-field', input: 'writer on the spine: Ines Marr?w', private: false, consent: false, good: (r) => r?.sure === true, ...over });
function setup({ free = fake({ sure: true }), paid = fake({ sure: true }, 3), settings = {}, at = DEC11 } = {}) {
  const clock = fakeClock(at), ledger = [];
  const set = { paidOn: true, monthlyCapCents: 100, perTaskTimeoutMs: 10000, ...settings };
  return { free, paid, clock, ledger, settings: set, ask: makeAsker({ providers: { free, paid }, settings: set, clock, ledger }) };
}
const rows = (ledger) => ledger.map((e) => `${e.provider}:${e.outcome}:${e.cents}`);

test('free good: the paid one is never called, and the answer says who gave it', async () => {
  const s = setup({ free: fake({ sure: true, value: 'Ines Marrow' }) });
  assert.deepEqual(await s.ask(task()), { settled: true, by: 'free', result: { sure: true, value: 'Ines Marrow' } });
  assert.equal(s.free.calls.length, 1); assert.equal(s.paid.calls.length, 0);
  assert.deepEqual(rows(s.ledger), ['free:good:0']);
  assert.equal(s.clock.waiting(), 0);
});

test('free not good, then paid good', async () => {
  const s = setup({ free: fake({ sure: false }), paid: fake({ sure: true, value: 'Ines Marrow' }, 3) });
  assert.deepEqual(await s.ask(task()), { settled: true, by: 'paid', result: { sure: true, value: 'Ines Marrow' } });
  assert.deepEqual(rows(s.ledger), ['free:not-good:0', 'paid:good:3']);
  assert.deepEqual(s.paid.calls[0], { kind: 'unsure-field', input: 'writer on the spine: Ines Marr?w' });
});

test('both not good: not settled, so the caller hands it to a person', async () => {
  const s = setup({ free: fake({ sure: false }), paid: fake({ sure: false }, 3) });
  assert.deepEqual(await s.ask(task()), { settled: false, by: null, why: 'paid-not-good', free: 'not-good' });
  assert.deepEqual(rows(s.ledger), ['free:not-good:0', 'paid:not-good:3']);
});

test('paid switched off: only the free one is asked', async () => {
  const s = setup({ free: fake({ sure: false }), settings: { paidOn: false } });
  assert.deepEqual(await s.ask(task()), { settled: false, by: null, why: 'paid-off', free: 'not-good' });
  assert.equal(s.paid.calls.length, 0);
  for (const odd of [undefined, 'yes', 1]) {
    const t = setup({ free: fake(null), settings: { paidOn: odd } });
    assert.equal((await t.ask(task())).why, 'paid-off'); assert.equal(t.paid.calls.length, 0);
  }
});

test('the setting is read at each asking, so the switch works at once', async () => {
  const s = setup({ free: fake({ sure: false }) });
  assert.equal((await s.ask(task())).by, 'paid');
  s.settings.paidOn = false;
  assert.equal((await s.ask(task())).why, 'paid-off');
  assert.equal(s.paid.calls.length, 1);
});

test('the cap is reached in the middle of a month: the paid one is no longer called', async () => {
  const s = setup({ free: fake({ sure: false }), paid: fake({ sure: true }, 40) });
  assert.equal((await s.ask(task())).by, 'paid');
  s.clock.set(DEC11 + 5 * DAY);
  assert.equal((await s.ask(task())).by, 'paid');
  s.clock.set(DEC11 + 9 * DAY);
  assert.deepEqual(await s.ask(task()), { settled: false, by: null, why: 'cap-reached', free: 'not-good' });
  assert.equal(s.paid.calls.length, 2);
  assert.equal(spent(s.ledger, '2026-12').cents, 80);
});

test('the cap counts what failed and what timed out too, since those may be billed all the same', async () => {
  const s = setup({ free: fake({ sure: false }), paid: fake(() => { throw new Error('down'); }, 60) });
  assert.equal((await s.ask(task())).why, 'paid-failed');
  assert.equal((await s.ask(task())).why, 'cap-reached');
  assert.equal(s.paid.calls.length, 1);
});

test('a new calendar month starts the count again', async () => {
  const s = setup({ free: fake({ sure: false }), paid: fake({ sure: true }, 60), at: Date.UTC(2026, 11, 31, 23, 59) });
  assert.equal((await s.ask(task())).by, 'paid');
  assert.equal((await s.ask(task())).why, 'cap-reached');
  s.clock.set(Date.UTC(2027, 0, 1, 0, 1));
  assert.equal((await s.ask(task())).by, 'paid');
  assert.equal(spent(s.ledger, '2026-12').cents, 60); assert.equal(spent(s.ledger, '2027-01').cents, 60);
});

test('the month is the shop\'s calendar month when the settings give its distance from UTC', async () => {
  assert.equal(monthOf(Date.UTC(2026, 11, 31, 19, 0)), '2026-12');
  assert.equal(monthOf(Date.UTC(2026, 11, 31, 19, 0), 360), '2027-01');
  const s = setup({ free: fake({ sure: false }), paid: fake({ sure: true }, 60), settings: { utcOffsetMinutes: 360 }, at: Date.UTC(2026, 11, 31, 17, 0) });
  assert.equal((await s.ask(task())).by, 'paid');
  s.clock.set(Date.UTC(2026, 11, 31, 19, 0));
  assert.equal((await s.ask(task())).by, 'paid');
  assert.deepEqual(s.ledger.filter((e) => e.provider === 'paid').map((e) => e.month), ['2026-12', '2027-01']);
});

test('private input without consent goes to no provider at all', async () => {
  const s = setup();
  for (const t of [task({ private: true }), task({ private: true, consent: 'yes' }), task({ private: undefined }), task({ private: 'no' })]) {
    assert.deepEqual(await s.ask(t), { settled: false, by: null, why: 'private-no-consent' });
  }
  assert.equal(s.free.calls.length + s.paid.calls.length, 0);
  assert.deepEqual(s.ledger, []);
});

test('private input with consent may go to both', async () => {
  const s = setup({ free: fake({ sure: false }) });
  assert.equal((await s.ask(task({ kind: 'bill', private: true, consent: true }))).by, 'paid');
  assert.equal(s.free.calls.length, 1);
});

test('the ledger records when, what kind, who, the estimated cost and the outcome, never the input', async () => {
  const s = setup({ free: fake(() => { throw new Error(`cannot read: ${SECRET}`); }), paid: fake({ sure: true, echo: SECRET }, 7) });
  await s.ask(task({ kind: 'bill', input: SECRET, private: true, consent: true }));
  assert.deepEqual(s.ledger, [
    { at: DEC11, month: '2026-12', kind: 'bill', provider: 'free', cents: 0, outcome: 'failed' },
    { at: DEC11, month: '2026-12', kind: 'bill', provider: 'paid', cents: 7, outcome: 'good' },
  ]);
  assert.ok(!JSON.stringify(s.ledger).includes('Nilufa'));
});

test('a call is in the ledger before the provider answers, so two askings at once cannot both slip under the cap', async () => {
  let release;
  const paid = fake(() => new Promise((r) => { release = r; }), 60);
  const s = setup({ free: fake({ sure: false }), paid });
  const first = s.ask(task());
  await s.clock.advance(0);
  assert.deepEqual(rows(s.ledger), ['free:not-good:0', 'paid:pending:60']);
  assert.equal((await s.ask(task())).why, 'cap-reached');
  release({ sure: true });
  assert.equal((await first).by, 'paid');
  assert.equal(paid.calls.length, 1);
});

test('a provider that throws, or refuses, or returns rubbish never throws out of ask', async () => {
  const bad = [() => { throw new Error('boom'); }, () => Promise.reject(new Error('refused')), () => undefined, () => null, () => 'ok?', () => 42, () => ({ sure: 'maybe' })];
  const outcomes = [];
  for (const b of bad) {
    const s = setup({ free: fake(b), paid: fake(b, 1) });
    const r = await s.ask(task());
    assert.equal(r.settled, false); assert.equal(r.by, null);
    outcomes.push(`${r.free}/${r.why}`);
  }
  assert.deepEqual(outcomes, ['failed/paid-failed', 'failed/paid-failed', 'empty/paid-empty', 'empty/paid-empty', 'not-good/paid-not-good', 'not-good/paid-not-good', 'not-good/paid-not-good']);
});

test('a check that throws counts as not good; only a plain true settles', async () => {
  const s = setup({ settings: { paidOn: false } });
  assert.equal((await s.ask(task({ good: () => { throw new Error('bad check'); } }))).free, 'not-good');
  assert.equal((await s.ask(task({ good: () => 'yes' }))).free, 'not-good');
});

test('a hanging free provider is given up on at half the time, and the paid one answers', async () => {
  const s = setup({ free: fake(hang), paid: fake({ sure: true }, 3) });
  let done = null;
  const p = s.ask(task()).then((r) => { done = r; });
  await s.clock.advance(4999);
  assert.equal(done, null); assert.equal(s.paid.calls.length, 0);
  await s.clock.advance(1);
  await p;
  assert.deepEqual(done, { settled: true, by: 'paid', result: { sure: true } });
  assert.deepEqual(rows(s.ledger), ['free:timeout:0', 'paid:good:3']);
  assert.equal(s.clock.waiting(), 0);
});

test('both hang: the answer comes at the timeout and not later', async () => {
  const s = setup({ free: fake(hang), paid: fake(hang, 3) });
  let done = null;
  s.ask(task()).then((r) => { done = r; });
  await s.clock.advance(5000);
  assert.equal(done, null); assert.equal(s.paid.calls.length, 1);
  await s.clock.advance(4999);
  assert.equal(done, null);
  await s.clock.advance(1);
  assert.deepEqual(done, { settled: false, by: null, why: 'paid-timeout', free: 'timeout' });
  assert.equal(s.clock.now() - DEC11, 10000);
  assert.deepEqual(rows(s.ledger), ['free:timeout:0', 'paid:timeout:3']);
});

test('with the paid one off, a hanging free provider gets the whole time and no more', async () => {
  const s = setup({ free: fake(hang), settings: { paidOn: false } });
  let done = null;
  s.ask(task()).then((r) => { done = r; });
  await s.clock.advance(9999);
  assert.equal(done, null);
  await s.clock.advance(1);
  assert.deepEqual(done, { settled: false, by: null, why: 'paid-off', free: 'timeout' });
});

test('a slow free answer leaves the paid one only what remains of the time', async () => {
  let answer;
  const s = setup({ free: fake(() => new Promise((r) => { answer = r; })), paid: fake(hang, 3) });
  let done = null;
  s.ask(task()).then((r) => { done = r; });
  await s.clock.advance(3000);
  answer({ sure: false });
  await s.clock.advance(6999);
  assert.equal(done, null);
  await s.clock.advance(1);
  assert.equal(done.why, 'paid-timeout'); assert.equal(done.free, 'not-good');
});

test('an answer that comes after the time is up changes nothing, even a late failure', async () => {
  let fail;
  const s = setup({ free: fake(() => new Promise((_, rej) => { fail = rej; })), settings: { paidOn: false } });
  let done = null;
  s.ask(task()).then((r) => { done = r; });
  await s.clock.advance(10000);
  fail(new Error('late'));
  await s.clock.advance(0);
  assert.equal(done.free, 'timeout');
  assert.deepEqual(rows(s.ledger), ['free:timeout:0']);
});

test('a task or settings that make no sense reach no provider', async () => {
  const s = setup();
  for (const t of [null, {}, task({ kind: 'poem' }), task({ good: null })]) assert.deepEqual(await s.ask(t), { settled: false, by: null, why: 'bad-task' });
  for (const ms of [0, -5, undefined, 'soon', Infinity]) {
    const t = setup({ settings: { perTaskTimeoutMs: ms } });
    assert.deepEqual(await t.ask(task()), { settled: false, by: null, why: 'no-timeout-set' });
    assert.equal(t.free.calls.length, 0);
  }
  assert.equal(s.free.calls.length, 0);
});

test('no cap set, or a cost that cannot be estimated: the paid one is not called', async () => {
  for (const cap of [undefined, -1, 'lots', NaN]) {
    const s = setup({ free: fake(null), settings: { monthlyCapCents: cap } });
    assert.equal((await s.ask(task())).why, 'no-cap-set'); assert.equal(s.paid.calls.length, 0);
  }
  for (const cost of [() => NaN, () => -2, () => '3', () => { throw new Error('no price list'); }]) {
    const paid = fake({ sure: true }); paid.cost = cost;
    const s = setup({ free: fake(null), paid });
    assert.equal((await s.ask(task())).why, 'cost-unknown'); assert.equal(paid.calls.length, 0);
  }
  const s = setup({ free: fake(null), settings: { monthlyCapCents: 0 } });
  assert.equal((await s.ask(task())).why, 'cap-reached');
});

test('a missing provider is passed over', async () => {
  const clock = fakeClock(), settings = { paidOn: true, monthlyCapCents: 100, perTaskTimeoutMs: 10000 };
  const onlyPaid = makeAsker({ providers: { paid: fake({ sure: true }, 2) }, settings, clock, ledger: [] });
  assert.deepEqual(await onlyPaid(task()), { settled: true, by: 'paid', result: { sure: true } });
  const onlyFree = makeAsker({ providers: { free: fake(null) }, settings, clock, ledger: [] });
  assert.deepEqual(await onlyFree(task()), { settled: false, by: null, why: 'no-paid', free: 'empty' });
  const none = makeAsker({ providers: {}, settings, clock, ledger: [] });
  assert.deepEqual(await none(task()), { settled: false, by: null, why: 'no-paid', free: 'none' });
});

test('a ledger or clock that breaks does not throw out of ask, and no provider is called unrecorded', async () => {
  const free = fake({ sure: true }), clock = fakeClock();
  const ask = makeAsker({ providers: { free }, settings: { perTaskTimeoutMs: 1000 }, clock, ledger: { push() { throw new Error('disk full'); }, [Symbol.iterator]: [][Symbol.iterator] } });
  assert.deepEqual(await ask(task()), { settled: false, by: null, why: 'error' });
  assert.equal(free.calls.length, 0);
});

test('every kind of task is taken', async () => {
  const s = setup();
  for (const kind of ['unsure-field', 'tags', 'search-filters', 'bill', 'question']) assert.equal((await s.ask(task({ kind }))).by, 'free');
  assert.deepEqual(s.ledger.map((e) => e.kind), ['unsure-field', 'tags', 'search-filters', 'bill', 'question']);
});

test('spent: the month\'s sum for a settings screen', async () => {
  const s = setup({ free: fake((a) => ({ sure: a.kind === 'tags' })), paid: fake((a) => ({ sure: a.kind === 'bill' }), 4) });
  await s.ask(task({ kind: 'tags' }));
  await s.ask(task({ kind: 'bill' }));
  await s.ask(task({ kind: 'question' }));
  s.clock.set(Date.UTC(2027, 0, 3));
  await s.ask(task({ kind: 'tags' }));
  assert.deepEqual(spent(s.ledger, '2026-12'), { month: '2026-12', cents: 8, calls: 5, free: { calls: 3, cents: 0, good: 1 }, paid: { calls: 2, cents: 8, good: 1 } });
  assert.deepEqual(spent(s.ledger, '2027-01'), { month: '2027-01', cents: 0, calls: 1, free: { calls: 1, cents: 0, good: 1 }, paid: { calls: 0, cents: 0, good: 0 } });
  assert.deepEqual(spent([], '2026-12'), { month: '2026-12', cents: 0, calls: 0, free: { calls: 0, cents: 0, good: 0 }, paid: { calls: 0, cents: 0, good: 0 } });
});
