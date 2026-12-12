// Words as the receive modules compare and say them. Nothing here knows about books.

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

// Bangla figures read as western ones, and a number written in Bangla figures for a Bangla sentence.
export const western = (value) => String(value ?? '').replace(/[০-৯]/g, (digit) => BANGLA_DIGITS.indexOf(digit));
export const bangla = (value) => String(value).replace(/\d/g, (digit) => BANGLA_DIGITS[digit]);

// Words as compared: case, punctuation, spacing and the kind of figures do not count.
export const plain = (value) => western(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

const pairs = (value) => {
  const letters = [...plain(value).replace(/ /g, '')];
  return letters.length < 2 ? letters : letters.slice(1).map((letter, i) => letters[i] + letter);
};

// How alike two names are, 0 to 1: the share of neighbouring letter pairs they have in common. 1 only when they are
// the same words; "The Salt Road" and "Salt Road" give 0.82, two unrelated titles under 0.3.
export const similarity = (a, b) => {
  const [x, y] = [pairs(a), pairs(b)];
  if (!x.length || !y.length) return 0;
  const left = [...y];
  const shared = x.filter((pair) => {
    const at = left.indexOf(pair);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
  return plain(a) === plain(b) ? 1 : Math.min(2 * shared / (x.length + y.length), 0.99);
};

// A person or a house is the same with a word added ("Heron Gate" and "Heron Gate Publishers").
export const sameName = (a, b) => {
  const [short, long] = [plain(a), plain(b)].sort((x, y) => x.length - y.length);
  return short !== '' && ` ${long} `.includes(` ${short} `);
};

// Everything a person is told is given in both languages; the shop's name in Bangla is বিবলিওন.
export const say = (en, bn) => ({ en, bn });
export const taka = (amount) => say(`Tk ${amount}`, `${bangla(amount)} টাকা`);

// An edition as a person is shown it: its name, its house and its printed price.
export const naming = (record) => {
  const title = [record.title, record.volume].filter(Boolean).join(' ');
  const price = Number.isInteger(record.price) ? taka(record.price) : say('', '');
  const within = (words) => [record.publisher, words].filter(Boolean).join(', ');
  return say(`"${title}" (${within(price.en)})`, `“${title}” (${within(price.bn)})`);
};
