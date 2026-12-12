// The sheet of paper tickets: five strips to an A4 page, inside the page,
// with cutting marks outside the strips.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SHEET, sheetCount, sheetMarks, stripAt } from '../../shared/lib/ticket-sheet.js';

test('five strips of 190 × 55 mm to an A4 page; 80 tickets take 16 pages', () => {
  assert.deepEqual([SHEET.w, SHEET.h, SHEET.strip.w, SHEET.strip.h, SHEET.per], [210, 297, 190, 55, 5]);
  assert.deepEqual([0, 1, 5, 6, 80, 81].map(sheetCount), [0, 1, 1, 2, 16, 17]);
});

test('the strips sit one under another, centred, all inside the page', () => {
  const at = [0, 1, 2, 3, 4].map(stripAt);
  assert.deepEqual(at.map((p) => p.x), [10, 10, 10, 10, 10]);
  assert.deepEqual(at.map((p) => p.y), [11, 66, 121, 176, 231]);
  assert.equal(at[4].y + SHEET.strip.h, SHEET.h - at[0].y);
  assert.equal(at[0].x + SHEET.strip.w, SHEET.w - at[0].x);
});

test('the stub\'s QR code fits the strip with the safe margin to spare', () => {
  assert.equal(SHEET.qr, 28);
  assert.equal(SHEET.safe, 3);
  assert.ok(SHEET.qr + 2 * SHEET.safe < SHEET.strip.h);
});

test('cutting marks: beside every cut and at the two sides, on the page and never on a strip', () => {
  for (const n of [1, 3, 5]) {
    const marks = sheetMarks(n);
    // A mark left and right of each of the n + 1 cuts across, and above and below both sides.
    assert.equal(marks.length, 2 * (n + 1) + 4);
    const top = stripAt(0).y;
    const bottom = top + n * SHEET.strip.h;
    for (const [x1, y1, x2, y2] of marks) {
      assert.ok(Math.min(x1, x2) >= 0 && Math.max(x1, x2) <= SHEET.w && Math.min(y1, y2) >= 0 && Math.max(y1, y2) <= SHEET.h);
      const beside = Math.max(x1, x2) < 10 || Math.min(x1, x2) > 200;
      const beyond = Math.max(y1, y2) < top || Math.min(y1, y2) > bottom;
      assert.ok(beside || beyond, `a mark on a strip: ${[x1, y1, x2, y2]}`);
    }
  }
});
