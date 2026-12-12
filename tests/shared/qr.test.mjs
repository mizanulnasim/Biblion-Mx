// The app's own QR codes: the right size for the text, the three finder
// patterns, timing lines, and format information that checks out (level M).
// (Each size was also read back by a QR reader while it was written.)

import test from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix } from '../../shared/lib/qr.js';

const finderAt = (m, r0, c0) => {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      if (m[r0 + r][c0 + c] !== (ring !== 2)) return false;
    }
  }
  return true;
};

// The 15 format bits read back from beside the top-left finder.
function formatBits(m) {
  const at = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]];
  return at.reduce((v, [r, c], i) => v | ((m[r][c] ? 1 : 0) << i), 0);
}

test('sizes grow with the text; finders, timing and format are in place', () => {
  for (const [text, size] of [['hi', 21], ['https://example.com/events.html', 29], ['x'.repeat(100), 41], ['y'.repeat(210), 57]]) {
    const m = qrMatrix(text);
    assert.equal(m.length, size, text.slice(0, 10));
    assert.ok(finderAt(m, 0, 0) && finderAt(m, 0, size - 7) && finderAt(m, size - 7, 0));
    for (let i = 8; i < size - 8; i += 1) assert.equal(m[6][i], i % 2 === 0);
    // Level M is 00: the unmasked format value starts 00 and its BCH remainder is right.
    const value = formatBits(m) ^ 0x5412;
    assert.equal(value >> 13, 0);
    let rest = value;
    for (let i = 14; i >= 10; i -= 1) if (rest & (1 << i)) rest ^= 0x537 << (i - 10);
    assert.equal(rest, 0);
    assert.equal(m[size - 8][8], true, 'the dark module');
  }
  assert.deepEqual(qrMatrix('Biblion'), qrMatrix('Biblion'), 'the same text, the same code');
  assert.throws(() => qrMatrix('z'.repeat(300)));
});
