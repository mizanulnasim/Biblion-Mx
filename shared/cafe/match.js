// Finding a café item from a typed name (rulebook M73): its English name,
// Bangla name or another name it is known by; and, for a name that isn't
// one of them, a close one to offer first ("Did you mean Milk?").

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
const namesOf = (item) => [item.name, item.name_bn, ...String(item.aliases || '').split(',')].map(norm).filter(Boolean);

export function matchItem(items, text) {
  const n = norm(text);
  return n ? items.find((i) => namesOf(i).includes(n)) || null : null;
}

// Letters to change to turn one name into the other.
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

// The closest item when a name is a slip or a longer or shorter form of
// one of its names (about one letter in four may differ), else null.
export function similarItem(items, text) {
  const n = norm(text);
  if (n.length < 3) return null;
  let best = null;
  let bestScore = Infinity;
  for (const item of items) {
    for (const name of namesOf(item)) {
      const score = name.length >= 3 && (name.includes(n) || n.includes(name)) ? 0.5 : distance(name, n);
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }
  }
  return bestScore <= Math.max(1, Math.floor(n.length / 4)) ? best : null;
}

// The same name, ignoring case, spaces and punctuation.
export const sameName = (a, b) => norm(a) === norm(b);
