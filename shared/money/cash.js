// The notes and coins the drawer is counted in (rulebook 7.1), largest
// first, and what a count of them adds up to.

export const CASH_NOTES = Object.freeze([1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]);

// notes: [{value, count}]
export const notesTotal = (notes) => notes.reduce((sum, n) => sum + n.value * n.count, 0);
