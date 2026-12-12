// Getting started (owner decision): the start date, then each kind of
// opening figure in order. A step marked `manual` is ticked done by a
// shareholder; the others are done when the app sees them.
//   business     business details and Biblion's GPS location (Setup)
//   date         the day records start (opening figures are as at the
//                evening before)
//   users        users and what each may do
//   lists        staff and salaries, café items: staff advances, leave
//                balances and the first café count need them
//   accounts     money account balances
//   shareholders shop cash each shareholder held, and what was owed each way
//   loans        what was owed on each shareholder loan
//   dues         other people's dues
//   suppliers    what was owed to each vendor and publisher
//   advances     staff advances and pay owed
//   leave        staff leave balances
//   stock        the opening book stock, approved by someone else
//   cafe         the first café count
//   policies     every shop policy confirmed (POLICIES)
export const START_STEPS = Object.freeze([
  { id: 'business', manual: true, path: '/setup?area=shop' },
  { id: 'date', manual: false, path: '' },
  { id: 'users', manual: true, path: '/users' },
  { id: 'lists', manual: true, path: '/staff' },
  { id: 'accounts', manual: true, path: '/setup/money' },
  { id: 'shareholders', manual: true, path: '/setup/money' },
  { id: 'loans', manual: true, path: '/shareholders' },
  { id: 'dues', manual: true, path: '/setup/money' },
  { id: 'suppliers', manual: true, path: '/suppliers' },
  { id: 'advances', manual: true, path: '/payroll' },
  { id: 'leave', manual: true, path: '/leave?opening=1' },
  { id: 'stock', manual: false, path: '/books/stocktake' },
  { id: 'cafe', manual: false, path: '/cafe/count' },
  { id: 'policies', manual: false, path: '' },
]);

// The shop's policies a shareholder confirms in Getting started, each
// opening its settings (rulebook 28, step 12); confirmed keeps who and
// when.
export const POLICIES = Object.freeze([
  { id: 'gps', path: '/setup?area=attendance' },
  { id: 'leave_earned', path: '/setup?area=leave' },
  { id: 'flex', path: '/setup?area=attendance' },
  { id: 'breaks', path: '/setup?area=attendance' },
  { id: 'closing', path: '/setup?area=closing' },
  { id: 'device', path: '/settings/attendance' },
  { id: 'outside_hours', path: '/setup?area=attendance' },
  { id: 'holidays', path: '/setup?area=leave' },
  { id: 'leaving', path: '/setup?area=leaving' },
]);
