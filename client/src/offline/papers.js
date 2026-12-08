// Papers waiting on this phone (owner's choice, 8 Dec 2026): a paper
// chosen without a connection is kept here and sends itself later; a paper
// shared into the app from another app (client/sw.js) waits here too.
// These are the rules, apart from the browser so tests can run them.
//   - A waiting paper is one person's: {id, owner, name, mime, blob, size,
//     thumb, created_at, tries, next_try_at}. Its id goes with it as the
//     operation id, so the server never saves it twice.
//   - A shared paper is nobody's yet: {id, owner: '', shared: true, name,
//     mime, blob, size, created_at}. The upload page gives it to the
//     signed-in person (pages/upload.js says when it asks first).
//   - Sent oldest first, one at a time. Only "saved" and a refusal take a
//     paper off; a lost connection or the server's own trouble keeps it.
//   - "This file was uploaded before" counts as sent: it is never tried again.

// The most one person can have waiting on a phone.
export const PAPER_CAPS = Object.freeze({ count: 20, bytes: 50 * 1024 * 1024 });

// Another person's waiting paper, or a shared one nobody took, is deleted after this long.
const KEEP_DAYS = 30;
const DAY_MS = 86400000;
const BASE_DELAY_MS = 5000;
const MAX_DELAY_MS = 30 * 60000;

// Answers that mean "try again later" rather than "this paper is refused".
const LATER = new Set(['NETWORK', 'BUSY', 'SERVER', 'AUTH_REQUIRED', 'UPDATE_APP']);

export const sendsLater = (code) => LATER.has(code);

const oldestFirst = (a, b) => a.created_at - b.created_at;

// One person's waiting papers, in the order they were chosen.
export const waitingFor = (items, owner) => items.filter((i) => !i.shared && i.owner === owner).sort(oldestFirst);

// Papers shared into the app that nobody has taken yet.
export const sharedIn = (items) => items.filter((i) => i.shared).sort(oldestFirst);

// Whether one more paper of `size` bytes can wait for this person.
export function hasRoom(items, owner, size) {
  const own = waitingFor(items, owner);
  return own.length < PAPER_CAPS.count && own.reduce((sum, i) => sum + i.size, size) <= PAPER_CAPS.bytes;
}

// What is deleted unsent: papers that are not this person's, after 30 days.
export const expired = (items, owner, now) => items.filter((i) => (i.shared || i.owner !== owner) && now - i.created_at > KEEP_DAYS * DAY_MS);

export function newPaper({ id, owner, name, mime, blob, thumb, now }) {
  return { id, owner, name, mime, blob, size: blob.size, thumb, created_at: now, tries: 0, next_try_at: 0 };
}

// store: {all, put, remove}. send(paper) resolves to the server's answer
// to the upload ({status: 'saved', record_id, data} or {status: 'rejected',
// error}), or to {status: 'failed', error} when no answer about the paper
// came (no connection, not signed in, no permission). lock(fn) runs fn
// unless another tab is already sending (then resolves null).
export function createPaperSender({ store, send, lock, now }) {
  // Sends this person's papers. started(paper) is told which one is going.
  // Resolves to {sent: [{paper, id, out}], already: [{paper, error}],
  // refused: [{paper, error}]}, or null when another tab is sending.
  function run(owner, started = () => {}) {
    return lock(async () => {
      const report = { sent: [], already: [], refused: [] };
      for (;;) {
        // In order: a paper waiting for its next try holds back the later ones.
        const [next] = waitingFor(await store.all(), owner);
        if (!next || next.next_try_at > now()) break;
        started(next);
        const reply = await send(next);
        if (reply.status === 'saved') {
          await store.remove(next.id);
          report.sent.push({ paper: next, id: reply.record_id, out: reply.data });
          continue;
        }
        if (reply.status === 'failed' && sendsLater(reply.error.code)) {
          // A lost connection is tried as soon as it is back; the server's
          // own trouble a little later each time. Removed meanwhile (the
          // person, another tab): it is not put back.
          const still = (await store.all()).some((i) => i.id === next.id);
          if (still && reply.error.code !== 'NETWORK') {
            const tries = next.tries + 1;
            await store.put({ ...next, tries, next_try_at: now() + Math.min(BASE_DELAY_MS * 2 ** (tries - 1), MAX_DELAY_MS) });
          }
          break;
        }
        await store.remove(next.id);
        const field = reply.error.fields && reply.error.fields.data;
        report[field && field.code === 'val.file_exists' ? 'already' : 'refused'].push({ paper: next, error: reply.error });
      }
      return report;
    });
  }

  return { run };
}
