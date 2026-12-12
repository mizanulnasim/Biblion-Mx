// The ladder for asking a model: the free service first, the paid one only when needed and allowed. No calls are made
// here: the providers, the clock and the ledger are handed in (the real calls and the key live on the server).
//
// The owner's rule: first free, then paid, behind a setting; nothing waits for it; what stays unsure goes to a person.
//   makeAsker({ providers: { free, paid }, settings, clock, ledger }) -> ask(task)
//   provider   { call({ kind, input }) -> result or a promise of one, cost({ kind, input }) -> estimated cents }
//   settings   { paidOn, monthlyCapCents, perTaskTimeoutMs, utcOffsetMinutes (the shop's distance from UTC, for where
//              a month ends; 0 if left out) }, read anew at every asking, so a switch works at once
//   clock      { now() -> ms, sleep(ms) -> a promise kept after ms, which may carry cancel() }
//   ledger     a list; one line is pushed for every call, before the provider is waited for
//   task       { kind, input, private, consent, good(result) -> true when the result settles the matter }
// ask(task) always answers, and never later than perTaskTimeoutMs:
//   { settled: true, by: 'free' | 'paid', result }
//   { settled: false, by: null, why, free }   why: what stopped it last; free: how the free call went, when one was due
// A ledger line is { at, month, kind, provider, cents, outcome }: never the input, a result or an error's words.
// Outcomes: 'good', 'not-good' (the check said no), 'empty' (no result), 'failed' (it threw or refused), 'timeout',
// and 'pending' while the call is out.

const KINDS = ['unsure-field', 'tags', 'search-filters', 'bill', 'question'];
const LATE = Symbol('late');

// The calendar month a moment falls in, as 'YYYY-MM', for a place offsetMinutes ahead of UTC.
export const monthOf = (ms, offsetMinutes = 0) => new Date(ms + offsetMinutes * 60000).toISOString().slice(0, 7);

// A month's sum for a settings screen: estimated cents and calls, and for each provider how many settled the matter.
export function spent(ledger, month) {
  const out = { month, cents: 0, calls: 0, free: { calls: 0, cents: 0, good: 0 }, paid: { calls: 0, cents: 0, good: 0 } };
  for (const e of ledger) {
    if (e.month !== month) continue;
    out.cents += e.cents; out.calls++;
    const p = out[e.provider];
    p.calls++; p.cents += e.cents; if (e.outcome === 'good') p.good++;
  }
  return out;
}

export function makeAsker({ providers = {}, settings = {}, clock, ledger }) {
  const month = () => monthOf(clock.now(), settings.utcOffsetMinutes || 0);

  // A provider's estimate for a task, in cents; null when it gives none that can be counted.
  function estimate(name, asked) {
    try { const c = providers[name].cost(asked); return typeof c === 'number' && c >= 0 && Number.isFinite(c) ? c : null; } catch { return null; }
  }

  // Why the paid provider may not be called now; '' when it may. The cap counts the estimates of every call of the
  // month, those still out and those that failed too, and this call must fit under it.
  function barred(asked) {
    if (!providers.paid) return 'no-paid';
    if (settings.paidOn !== true) return 'paid-off';
    const cap = settings.monthlyCapCents;
    if (typeof cap !== 'number' || !(cap >= 0)) return 'no-cap-set';
    const cents = estimate('paid', asked);
    if (cents === null) return 'cost-unknown';
    return spent(ledger, month()).cents + cents > cap ? 'cap-reached' : '';
  }

  // One call to one provider, given up on after ms. Written in the ledger first, the outcome filled in after.
  async function call(name, task, asked, ms) {
    const line = { at: clock.now(), month: month(), kind: task.kind, provider: name, cents: estimate(name, asked) ?? 0, outcome: 'pending' };
    ledger.push(line);
    const timer = clock.sleep(ms);
    let result;
    try {
      result = await Promise.race([Promise.resolve().then(() => providers[name].call(asked)), Promise.resolve(timer).then(() => LATE)]);
      if (result === LATE) line.outcome = 'timeout';
      else if (result === undefined || result === null) line.outcome = 'empty';
      else {
        let ok = false;
        try { ok = task.good(result) === true; } catch { ok = false; }
        line.outcome = ok ? 'good' : 'not-good';
      }
    } catch { line.outcome = 'failed'; }
    timer?.cancel?.();
    return { outcome: line.outcome, result };
  }

  // The ladder. Private input without consent goes nowhere. The free provider gets half the time when the paid one
  // may follow, else all of it; the paid one gets what is left.
  async function ladder(task) {
    const no = (why, free) => (free === undefined ? { settled: false, by: null, why } : { settled: false, by: null, why, free });
    if (!task || !KINDS.includes(task.kind) || typeof task.good !== 'function') return no('bad-task');
    if (task.private !== false && task.consent !== true) return no('private-no-consent');
    const limit = settings.perTaskTimeoutMs;
    if (typeof limit !== 'number' || !(limit > 0) || !Number.isFinite(limit)) return no('no-timeout-set');
    const asked = { kind: task.kind, input: task.input }, start = clock.now();
    let free = 'none';
    if (providers.free) {
      const got = await call('free', task, asked, barred(asked) ? limit : limit / 2);
      if (got.outcome === 'good') return { settled: true, by: 'free', result: got.result };
      free = got.outcome;
    }
    const bar = barred(asked), left = limit - (clock.now() - start);
    if (bar) return no(bar, free);
    if (left <= 0) return no('timeout', free);
    const got = await call('paid', task, asked, left);
    return got.outcome === 'good' ? { settled: true, by: 'paid', result: got.result } : no(`paid-${got.outcome}`, free);
  }

  // Never throws: whatever breaks, the answer is "not settled" and the caller hands the matter to a person.
  return async function ask(task) {
    try { return await ladder(task); } catch { return { settled: false, by: null, why: 'error' }; }
  };
}
