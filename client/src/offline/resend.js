// Two rules for sending again, kept apart from the browser so tests can
// run them.

// Runs `send`, trying again only after a quick failure: one that took
// `slowMs` or longer has kept the person waiting long enough. Resolves to
// the reply, or null when it could not be sent.
export async function sendWithRetry(send, { delays, slowMs, now, wait }) {
  for (let attempt = 0; ; attempt++) {
    const started = now();
    try {
      return await send();
    } catch (err) {
      if (attempt >= delays.length || now() - started >= slowMs) return null;
      await wait(delays[attempt]);
    }
  }
}

// The op ids of writes whose reply never came, by what was sent. The server
// may have saved such a write, so the same write tried again must carry the
// same id (the server never applies an id twice). Holds the newest `limit`.
export function createOpMemory(limit) {
  const ids = new Map();
  return {
    get: (key) => ids.get(key),
    keep(key, id) {
      ids.delete(key);
      ids.set(key, id);
      if (ids.size > limit) ids.delete(ids.keys().next().value);
    },
    forget: (key) => ids.delete(key),
  };
}
