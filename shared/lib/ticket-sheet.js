// The sheet of paper tickets (owner's choice, 4 Dec 2026): A4 upright, five
// strips of 190 × 55 mm one under another with nothing between them, so a
// sheet is cut with five strokes. Everything on a strip keeps 3 mm from its
// edges; its stub holds a QR code 28 mm wide. Measures in millimetres from
// the page's top left corner.

export const SHEET = Object.freeze({ w: 210, h: 297, strip: Object.freeze({ w: 190, h: 55 }), per: 5, safe: 3, qr: 28, mark: 4 });

const LEFT = (SHEET.w - SHEET.strip.w) / 2;
const TOP = (SHEET.h - SHEET.per * SHEET.strip.h) / 2;

// How many sheets these many tickets take.
export const sheetCount = (tickets) => Math.ceil(tickets / SHEET.per);

// Where the strip number i of a sheet (0 to 4) sits.
export const stripAt = (i) => ({ x: LEFT, y: TOP + i * SHEET.strip.h });

// The cutting marks of a sheet holding n strips, each [x1, y1, x2, y2]:
// beside every cut across, left and right, and above and below the two
// sides; all outside the strips.
export function sheetMarks(n) {
  const right = LEFT + SHEET.strip.w;
  const bottom = TOP + n * SHEET.strip.h;
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const y = TOP + i * SHEET.strip.h;
    out.push([LEFT - 1 - SHEET.mark, y, LEFT - 1, y], [right + 1, y, right + 1 + SHEET.mark, y]);
  }
  for (const x of [LEFT, right]) out.push([x, TOP - 1 - SHEET.mark, x, TOP - 1], [x, bottom + 1, x, bottom + 1 + SHEET.mark]);
  return out;
}
