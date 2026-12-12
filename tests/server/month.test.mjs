// Month closing and shareholders on the real server bundle: the month's
// profit as v1 works it out, loss carried, shares, loan interest, locking.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop, setSettings, warningsOf } from './shop.mjs';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const lastMonth = () => {
  const d = new Date(`${today().slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

function books() {
  const s = shop();
  // Calendar months, records from 200 days ago; no food allowance.
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  s.ids.cat = s.call(s.owner, 'setup.category.save', { name: 'Hall hire costs', area: 'shared', status: 'active' }).data.record_id;
  s.ids.nadia = s.call(s.owner, 'setup.shareholder.save', { name: 'Nadia', status: 'active', salary: 5000 }).data.record_id;
  // Only Karim and Nadia here: the starting shareholders draw no salary.
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) {
    if (h.id !== s.ids.karim && h.id !== s.ids.nadia) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  }
  return s;
}

const save = (s, fields) => s.call(s.owner, 'money.save', { account_id: s.ids.cash, ...fields }).data;

test('the month\'s profit: sales and income less costs, salaries, owner salaries; split by shares', () => {
  const s = books();
  const month = lastMonth();
  const day = `${month}-05`;
  save(s, { kind: 'income', date: day, amount: 20000, note: 'Event hall hire' });
  save(s, { kind: 'expense', date: day, amount: 6000, category_id: s.ids.cat });
  const view = s.call(s.owner, 'month.view', { month }).data;
  // 20,000 − 6,000 − owner salaries (Karim has none, Nadia 5,000).
  assert.equal(view.figures.profit, 9000);
  assert.equal(view.figures.categories[0].amount, 6000);
  assert.equal(s.call(s.manager, 'month.view', { month }).error.code, 'FORBIDDEN');
  // Shares must add up to 100.
  assert.equal(s.call(s.owner, 'shareholders.shares.save', { from: `${month}-01`, shares: [{ shareholder_id: s.ids.karim, percent: 60 }] }).data.error.fields.shares.code, 'val.shares_total');
  s.call(s.owner, 'shareholders.shares.save', { from: `${month}-01`, shares: [{ shareholder_id: s.ids.karim, percent: 60 }, { shareholder_id: s.ids.nadia, percent: 40 }] });
  assert.deepEqual(s.call(s.owner, 'month.view', { month }).data.figures.shares.map((x) => x.amount), [5400, 3600]);
});

test('closing: the days must be closed; then figures are kept, entries locked, and statements owe the shares', () => {
  const s = books();
  const month = lastMonth();
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] });
  save(s, { kind: 'income', date: `${month}-03`, amount: 15000 });
  assert.equal(s.call(s.owner, 'month.close', { month }).data.error.fields.skip_reason.code, 'val.steps_reason');
  // Records start on the 1st of the month; nothing else to close before it.
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), 1) });
  // Every review ticked but one: closing without it needs a reason, kept.
  const view = () => s.call(s.owner, 'month.view', { month }).data;
  for (const step of view().steps.filter((x) => x.manual && x.id !== 'reports')) s.call(s.owner, 'steps.tick', { list: 'month', ref: month, step: step.id, done: true });
  assert.deepEqual(view().steps.filter((x) => x.state === 'todo').map((x) => x.id), ['reports']);
  const closed = s.call(s.owner, 'month.close', { month, skip_reason: 'Reports looked over by phone' }).data;
  assert.equal(closed.data.profit, 10000);
  // Locked: a manager can't add to it, and the shares can't reach back.
  assert.equal(save(s, { kind: 'income', date: `${month}-04`, amount: 1 }).status, 'rejected');
  assert.equal(s.call(s.owner, 'shareholders.shares.save', { from: `${month}-15`, shares: [{ shareholder_id: s.ids.karim, percent: 100 }] }).data.error.fields.from.code, 'val.month_closed');
  const nadia = s.call(s.owner, 'shareholders.view').data.statements.find((x) => x.name === 'Nadia');
  assert.deepEqual([nadia.salary, nadia.profit, nadia.owed_to_them], [5000, 5000, 10000]);
  // Overdue days after the month ends (0 here: the month has ended), less what was paid.
  setSettings(s, 'payroll', { 'payroll.overdue_days': 0 });
  const overdue = () => s.call(s.owner, 'shareholders.view').data.statements.find((x) => x.name === 'Nadia').profit_overdue;
  assert.equal(overdue(), 5000);
  save(s, { kind: 'profit_share', date: today(), amount: 3000, party_id: s.ids.nadia });
  assert.equal(overdue(), 2000);
  // Home shows everyone's: Karim's 5,000 and Nadia's 2,000.
  assert.deepEqual(warningsOf(s, s.owner, 'home.profit_overdue').map((w) => w.text.p.amount), [{ m: 7000 }]);
  assert.deepEqual(warningsOf(s, s.manager, 'home.profit_overdue'), []);
  // Reopened with a reason, the figures follow the entries again.
  assert.equal(s.call(s.owner, 'month.reopen', { month, reason: 'Missed a bill' }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'month.view', { month }).data.closed, false);
});

test('a loss is made up from later profit before anything is shared', () => {
  const s = books();
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), 1) });
  const month = lastMonth();
  const before = (() => {
    const d = new Date(`${month}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  })();
  // The month before: only Nadia's salary, a 5,000 loss.
  assert.equal(s.call(s.owner, 'month.close', { month: before, skip_reason: 'Reviews not needed here' }).data.data.profit, -5000);
  save(s, { kind: 'income', date: `${month}-03`, amount: 12000 });
  const next = s.call(s.owner, 'month.view', { month }).data.figures;
  assert.deepEqual([next.profit, next.loss_before, next.shareable, next.loss_after], [7000, 5000, 2000, 0]);
});

test('loan interest: day by day on the balance, at the loan\'s yearly rate', () => {
  const s = books();
  const month = lastMonth();
  const loan = s.call(s.owner, 'shareholders.loan.save', { shareholder_id: s.ids.nadia, direction: 'given', rate: 36.5, opened: `${month}-01`, status: 'open' }).data.record_id;
  // Nadia lends 10,000 on the 1st: 10,000 × 36.5% ÷ 365 = 10 a day.
  save(s, { kind: 'loan_from_shareholder', date: `${month}-01`, amount: 10000, party_id: s.ids.nadia, loan_id: loan });
  const f = s.call(s.owner, 'month.view', { month }).data.figures;
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  assert.equal(f.interest_owed, days * 10);
  assert.equal(s.call(s.owner, 'shareholders.view').data.loans[0].number, 'L001');
});

test('profit by area: each area\'s own sales and costs, the rest shared, adding up to the profit', () => {
  const s = books();
  const month = lastMonth();
  const day = `${month}-05`;
  const cafeVendor = s.call(s.owner, 'setup.supplier.save', { kind: 'vendor', name: 'Shishir Milk', area: 'cafe', status: 'active' }).data.record_id;
  save(s, { kind: 'expense', date: day, amount: 700, category_id: s.ids.milk });
  save(s, { kind: 'expense', date: day, amount: 6000, category_id: s.ids.cat });
  save(s, { kind: 'vendor_purchase_paid', date: day, amount: 1200, party_id: cafeVendor });
  save(s, { kind: 'income', date: day, amount: 2000, note: 'Hall hire' });
  const f = s.call(s.owner, 'month.view', { month }).data.figures;
  // Café: Milk 700 and Shishir Milk 1,200 of its own; Hall hire costs are shared.
  // No sales: shared costs less shared income (9,000) split half each for break-even.
  assert.deepEqual(f.areas.cafe, { sales: 0, costs: 1900, profit: -1900, break_even: 1900 + 4500 });
  assert.equal(f.areas.books.break_even, f.areas.books.costs + 4500);
  assert.equal(f.areas.shared.income, 2000);
  // Shared costs: 6,000 and Nadia's owner salary of 5,000.
  assert.equal(f.areas.shared.costs, 11000);
  assert.equal(Math.round(f.areas.books.profit + f.areas.cafe.profit + f.areas.shared.income - f.areas.shared.costs), f.profit);
});

test('break-even shares the shared costs by each area\'s part of the sales', () => {
  const s = books();
  const month = lastMonth();
  // Sales of 10,000: books 4,000, café 6,000; shared costs: Nadia's 5,000.
  assert.equal(s.call(s.owner, 'shift.save', { date: `${month}-05`, net_sales: 10000, books_sales: 4000, cash: 10000, actual_cash: 10000, dues: [] }).data.status, 'saved');
  const f = s.call(s.owner, 'month.view', { month }).data.figures;
  const shared = f.areas.shared.costs - f.areas.shared.income;
  assert.equal(f.areas.books.break_even, Math.round((f.areas.books.costs + shared * 0.4) * 100) / 100);
  assert.equal(f.areas.cafe.break_even, Math.round((f.areas.cafe.costs + shared * 0.6) * 100) / 100);
  const report = s.call(s.owner, 'reports.get', { report: 'monthly', month }).data.model;
  assert.ok(report.blocks.some((b) => b.kind === 'section' && b.title.t === 'rep.break_even'));
});

test('closing keeps the month\'s reports as PDF and Excel, listed on the closing and emailed to shareholders with an address', () => {
  const s = books();
  const month = lastMonth();
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), 1) });
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: true });
  setSettings(s, 'shop', { 'shop.address': 'House 1, Sample Road' });
  s.call(s.owner, 'month.close', { month, skip_reason: 'Reviews not needed here' });
  const { files } = s.call(s.owner, 'month.view', { month }).data;
  assert.deepEqual(files.map((f) => f.name), [
    `Monthly report ${month}.pdf`, `Monthly report ${month}.xlsx`, `Shareholders' monthly report ${month}.pdf`,
    `Shareholders' monthly report ${month}.xlsx`, `Monthly salary report ${month}.pdf`, `Monthly salary report ${month}.xlsx`,
    `Salaries & payslips ${month}.pdf`, `Salaries & payslips ${month}.xlsx`,
  ]);
  // The PDF is the report on the letterhead, with the tokens' colours put in.
  const pdf = Buffer.from(s.call(s.owner, 'files.get', { id: files[0].id }).data.data, 'base64').toString('utf8');
  assert.match(pdf, /House 1, Sample Road/);
  assert.match(pdf, /Profit for the month/);
  assert.doesNotMatch(pdf, /var\(--/);
  // Emailed with all six attached (the daily email being off doesn't matter).
  const mail = s.state.mails.find((m) => m.subject.includes('closed'));
  assert.equal(mail.to, 'owner@example.com');
  assert.equal(mail.attachments.length, 8);
});

test('an advance to a publisher written off is book cost in the month', () => {
  const s = books();
  const month = lastMonth();
  const pub = s.call(s.owner, 'setup.supplier.save', { kind: 'publisher', name: 'Kathgolap', commission: 25, pays_on: 'sale', status: 'active' }).data.record_id;
  const before = s.call(s.owner, 'month.view', { month }).data.figures;
  assert.equal(save(s, { kind: 'publisher_writeoff', date: `${month}-06`, amount: 400, party_id: pub, note: 'Advance not coming back' }).status, 'saved');
  const after = s.call(s.owner, 'month.view', { month }).data.figures;
  assert.deepEqual([after.book_cost - before.book_cost, before.profit - after.profit, after.areas.books.costs - before.areas.books.costs], [400, 400, 400]);
});

test('a loan open at the start date carries what was owed then; loan entries naming no loan are listed until linked', () => {
  const s = books();
  const start = plus(today(), -200);
  const loan = s.call(s.owner, 'shareholders.loan.save', { shareholder_id: s.ids.nadia, direction: 'given', rate: 0, opened: plus(start, -30), status: 'open', opening: 10000 }).data.record_id;
  const view = () => s.call(s.owner, 'shareholders.view').data;
  assert.equal(view().loans.find((l) => l.id === loan).balance, 10000);
  assert.equal(s.call(s.owner, 'start.view').data.steps.find((x) => x.id === 'loans').info.count, 1);
  // Repaid by the shop, without naming the loan.
  const id = save(s, { kind: 'loan_repayment', date: today(), amount: 4000, party_id: s.ids.nadia, direction: 'out' }).record_id;
  assert.deepEqual(view().unlinked.map((e) => [e.id, e.amount]), [[id, 4000]]);
  assert.equal(s.call(s.owner, 'shareholders.loan.link', { id, loan_id: loan }).data.status, 'saved');
  assert.deepEqual([view().unlinked.length, view().loans.find((l) => l.id === loan).balance], [0, 6000]);
  assert.equal(s.call(s.manager, 'shareholders.loan.link', { id, loan_id: loan }).error.code, 'FORBIDDEN');
});

test('month steps the app works out: salaries left to pay, a utility billed before but not this month, the data check', () => {
  const s = books();
  const month = lastMonth();
  const before = (() => {
    const d = new Date(`${month}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  })();
  const users = s.call(s.owner, 'users.list', {}).data.items;
  s.call(s.owner, 'staff.save', { reason: 'Registered for the test', status: 'active', name: 'Sumi', user_id: users.find((u) => u.username === 'staff').id, joined_on: plus(today(), -200), salary: 12000, work_start: '10:00', work_end: '18:00', days_off: [] });
  save(s, { kind: 'expense', date: `${month}-03`, amount: 900, category_id: s.ids.cat, utility: 'electricity', bill_month: before });
  const step = (id) => s.call(s.owner, 'month.view', { month }).data.steps.find((x) => x.id === id);
  assert.deepEqual([step('salaries').state, step('salaries').params.count], ['todo', 1]);
  assert.deepEqual([step('utilities').state, step('utilities').params.count], ['todo', 1]);
  save(s, { kind: 'expense', date: `${month}-20`, amount: 950, category_id: s.ids.cat, utility: 'electricity', bill_month: month });
  assert.equal(step('utilities').state, 'done');
  assert.equal(step('data_check').manual, undefined);
});

test('owner salary from its date is paid by days; a month whose shares changed is shared by days', () => {
  const s = books();
  const month = lastMonth();
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const nadia = s.call(s.owner, 'setup.money').data.shareholders.find((x) => x.id === s.ids.nadia);
  s.call(s.owner, 'setup.shareholder.save', { ...nadia, salary: 3000, salary_from: `${month}-11` });
  const f = () => s.call(s.owner, 'month.view', { month }).data.figures;
  const salary = Math.round(((3000 * (days - 10)) / days) * 100) / 100;
  assert.deepEqual(f().owner_salary_by.find((x) => x.shareholder_id === s.ids.nadia), { shareholder_id: s.ids.nadia, amount: salary });
  // Karim alone until the 10th, then half each.
  s.call(s.owner, 'shareholders.shares.save', { from: `${month}-01`, shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  s.call(s.owner, 'shareholders.shares.save', { from: `${month}-11`, shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] });
  save(s, { kind: 'income', date: `${month}-05`, amount: 100000, note: 'Hall hire' });
  const shares = f().shares;
  const karim = Math.round(((100 * 10 + 50 * (days - 10)) / days) * 10000) / 10000;
  assert.equal(shares.find((x) => x.shareholder_id === s.ids.karim).percent, karim);
  assert.equal(Math.round(shares.reduce((t, x) => t + x.percent, 0)), 100);
});

test('what the business owes a shareholder, item by item: paid oldest first, each paid, partly paid or overdue', () => {
  const s = books();
  const month = lastMonth();
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] });
  save(s, { kind: 'income', date: `${month}-04`, amount: 20000, note: 'Hall hire' });
  const view = () => s.call(s.owner, 'month.view', { month }).data;
  for (const step of view().steps.filter((x) => x.manual)) s.call(s.owner, 'steps.tick', { list: 'month', ref: month, step: step.id, done: true });
  s.call(s.owner, 'month.close', { month, skip_reason: 'Test' });
  setSettings(s, 'payroll', { 'payroll.overdue_days': 0 });
  const items = () => s.call(s.owner, 'shareholders.view').data.statements.find((x) => x.id === s.ids.nadia).items;
  // Nadia: her owner salary 5,000 and profit share 7,500 (half of 20,000 − 5,000).
  assert.deepEqual(items().map((x) => [x.kind, x.amount]), [['salary', 5000], ['profit', 7500]]);
  save(s, { kind: 'owner_salary', date: today(), amount: 6000, party_id: s.ids.nadia });
  assert.deepEqual(items().map((x) => [x.kind, x.state.status, x.state.left]), [['salary', 'paid', 0], ['profit', 'overdue', 6500]]);
});

test('a change of shares: proposed by one shareholder, confirmed by another with their password; a leaver\'s exit completes at no cash held', () => {
  const s = books();
  s.call(s.owner, 'users.save', { display_name: 'Second owner', username: 'owner2', role_id: 'ROL-OWNER', status: 'active', password: 'owner2-temp' });
  const temp = s.call(null, 'auth.login', { username: 'owner2', password: 'owner2-temp' }).data.data.token;
  s.call(temp, 'auth.first_password', { next: 'owner2-pass' });
  const owner2 = s.call(null, 'auth.login', { username: 'owner2', password: 'owner2-pass' }).data.data.token;
  const as2 = (action, payload, reauth) => s.server.post({ action, payload, token: owner2, op_id: crypto.randomUUID(), contract: 1, reauth }).data;
  const date = today();
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] });
  const propose = (fields) => s.call(s.owner, 'shares.change.propose', { kind: 'leave', shareholder_id: s.ids.nadia, date, buyout_how: 'now', buyout_amount: 30000, ...fields }).data;
  assert.equal(propose({ shares: [{ shareholder_id: s.ids.karim, percent: 90 }] }).error.fields.shares.code, 'val.shares_total');
  assert.equal(propose({ shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: s.ids.nadia, percent: 50 }] }).error.fields.shares.code, 'val.leaver_keeps');
  const id = propose({ shares: [{ shareholder_id: s.ids.karim, percent: 100 }] }).record_id;
  // Not by the one who proposed it; the other asks for the password.
  assert.equal(s.call(s.owner, 'shares.change.confirm', { id }).data.error.code, 'OWN_ENTRY');
  assert.equal(as2('shares.change.confirm', { id }).error.code, 'REAUTH');
  assert.equal(as2('shares.change.confirm', { id }, 'owner2-pass').status, 'saved');
  const change = s.call(s.owner, 'shares.changes').data.items[0];
  assert.equal(change.status, 'confirmed');
  assert.equal(change.settlement.buyout, 30000);
  const nadia = () => s.call(s.owner, 'shareholders.view').data.statements.find((x) => x.id === s.ids.nadia);
  assert.equal(nadia().buyout, 30000);
  assert.ok(nadia().items.some((x) => x.kind === 'buyout' && x.amount === 30000));
  // The cash she holds must be 0 before the exit completes.
  const held = s.call(s.owner, 'setup.account.save', { name: 'Cash with Nadia', kind: 'owner', opening: 500, shareholder_id: s.ids.nadia, status: 'active' }).data.record_id;
  assert.equal(s.call(s.owner, 'shares.change.complete', { id }).data.error.fields.id.code, 'val.cash_held');
  s.call(s.owner, 'money.save', { kind: 'transfer', date, amount: 500, account_id: held, to_account_id: s.ids.cash });
  assert.equal(s.call(s.owner, 'shares.change.complete', { id }).data.status, 'saved');
  assert.equal(s.call(s.owner, 'setup.money').data.shareholders.find((x) => x.id === s.ids.nadia).status, 'inactive');
});
