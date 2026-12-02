// The rules of a draft (drafts.js), apart so they run without a browser.

const DRAFT_DAYS = 7;
const DAY_MS = 86400000;

// One person's draft of one form: the same whatever order the address
// names things in, and apart from every other person's.
export function draftKey(userId, path, about) {
  const parts = Object.keys(about).filter((k) => about[k] !== undefined && about[k] !== '').sort().map((k) => `${k}=${about[k]}`);
  return `${userId}|draft|${path}|${parts.join('&')}`;
}

// A draft is dropped after a week.
export const isFresh = (draft, now) => now - draft.saved_at <= DRAFT_DAYS * DAY_MS;
