// The tables a closed year's rows move out of (rulebook 23.4), the date
// that places a row in a year, and the rows that stay live whatever their
// date: still waiting (a punch to check, an entry flagged and not yet
// looked at, a request not yet decided), open, held for the next hire, or
// owed. A change of details has no date of its own: the day it was asked. The data layer adds archived rows
// back on every read, so figures from the start stay as they were.
// keep(row, year) is also given the year being archived: {cut, now, usedUp}.

export const ARCHIVED = Object.freeze({
  Transactions: { date: 'date', keep: (r) => r.approval === 'waiting' || Boolean(r.flagged_at && !r.looked_at) },
  Stock_Movements: { date: 'date', keep: (r) => r.status === 'waiting' },
  Deliveries: { date: 'date', keep: (r) => r.status === 'waiting' || r.pay_todo > 0 },
  Punches: { date: 'date', keep: (r) => r.status === 'check' },
  Attendance_Fixes: { date: 'date', keep: (r) => r.status === 'waiting' },
  Rota: { date: 'date', keep: (r) => r.waiting },
  Rota_Requests: { date: 'date', keep: (r) => r.status === 'waiting' || r.status === 'partner' },
  Detail_Changes: { date: 'created_at', keep: (r) => r.status === 'waiting' },
  Leaves: { date: 'to', keep: (r) => r.status === 'waiting' },
  Leave_Adjustments: { date: 'date', keep: () => false },
  Cafe_Counts: { date: 'date', keep: () => false },
  // A café batch used up before the year ended (server/modules/cafe-forecast.js);
  // what it held comes off what the counts took, so the rest carries forward.
  Cafe_Batches: { date: 'received_date', keep: (r, year) => !year.usedUp.has(r.id) },
  Day_Closings: { date: 'date', keep: () => false },
  Tasks: { date: 'due_date', keep: (r) => r.status === 'open' || r.status === 'to_check' || r.status === 'held' },
});

// Sign-ins that ended in a closed year leave with it too, but are never
// read back: only a live sign-in is ever checked. The year's activity log
// leaves with it as well, into an archive of its own that Activity log →
// Archived opens (server/modules/year-archive.js).
const ended = (r, year) => r.revoked || r.expires_at <= year.now;
export const SIGN_INS = Object.freeze({ Sessions: ended, Trusted_Devices: ended });
