// The tables a closed year's rows move out of (rulebook 23.4), the date
// that places a row in a year, and the rows that stay live whatever their
// date: still waiting (a punch to check, an entry flagged and not yet
// looked at, a request not yet decided), open, held for the next hire, or
// owed. A change of details has no date of its own: the day it was asked. The data layer adds archived rows
// back on every read, so figures from the start stay as they were.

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
  Day_Closings: { date: 'date', keep: () => false },
  Tasks: { date: 'due_date', keep: (r) => r.status === 'open' || r.status === 'to_check' || r.status === 'held' },
});
