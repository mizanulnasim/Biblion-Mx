// The worked examples of the pre-deployment audit (docs/AUDIT_PHASE1.md,
// section 2), each on the real server bundle.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { shop, setSettings } from './shop.mjs';
import { periodKey, periodOf } from '../../shared/hr/pay.js';

const DAY = 86400000;
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const plus = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// A shop from 200 days ago, calendar months, only Karim on a salary.
function base() {
  const s = shop();
  setSettings(s, 'payroll', { 'payroll.unpaid_divisor': 'period_days', 'food.unpaid_rule': 'every_day', 'food.rates': [{ from: '2000-01-01', amount: 0 }], 'accounting.month_start_day': 1 });
  s.call(s.owner, 'start.date.save', { start_date: plus(today(), -200) });
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) if (h.id !== s.ids.karim) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  return s;
}
const statement = (s, name = 'Karim') => s.call(s.owner, 'shareholders.view').data.statements.find((y) => y.name === name);

test('H1: a shareholder\'s salary deduction lowers the advance and what he is owed', () => {
  const s = base();
  s.call(s.owner, 'setup.shareholder.save', { ...s.call(s.owner, 'setup.money').data.shareholders.find((h) => h.id === s.ids.karim), opening_owed: 10000 });
  const save = (f) => s.call(s.owner, 'money.save', { date: today(), party_id: s.ids.karim, ...f }).data.status;
  assert.equal(save({ kind: 'shareholder_advance', amount: 5000, account_id: s.ids.cash }), 'saved');
  assert.deepEqual([statement(s).owed_to_them, statement(s).owes_business, statement(s).settle], [10000, 5000, 5000]);
  assert.equal(save({ kind: 'shareholder_deduction', amount: 5000 }), 'saved');
  assert.deepEqual([statement(s).owed_to_them, statement(s).owes_business, statement(s).settle], [5000, 0, 5000]);
});

test('M5: what a shareholder took on due is in what he owes the business', () => {
  const s = base();
  const contact = s.call(s.owner, 'setup.contact.save', { name: 'Karim (due)', status: 'active', shareholder_id: s.ids.karim }).data.record_id;
  s.call(s.owner, 'money.save', { kind: 'due_taken', date: today(), amount: 2500, party_id: contact });
  assert.deepEqual([statement(s).owes_business, statement(s).settle], [2500, -2500]);
});

test('H2: a leaver\'s statement counts the buyout once', () => {
  const s = base();
  const post = (token, action, payload, reauth) => s.server.post({ action, payload, token, op_id: crypto.randomUUID(), contract: 1, reauth });
  s.call(s.owner, 'users.save', { display_name: 'Owner2', username: 'owner2', role_id: 'ROL-OWNER', status: 'active', password: 'temp-owner2-1' });
  const first = post(null, 'auth.login', { username: 'owner2', password: 'temp-owner2-1' }).data.data.token;
  post(first, 'auth.first_password', { next: 'owner2-pass' }, 'temp-owner2-1');
  const second = post(null, 'auth.login', { username: 'owner2', password: 'owner2-pass' }).data.data.token;
  const nadia = s.call(s.owner, 'setup.shareholder.save', { name: 'Nadia', status: 'active', salary: 0 }).data.record_id;
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 50 }, { shareholder_id: nadia, percent: 50 }] });
  const proposal = s.call(s.owner, 'shares.change.propose', { kind: 'leave', shareholder_id: s.ids.karim, date: today(), shares: [{ shareholder_id: nadia, percent: 100 }], buyout_how: 'now', buyout_amount: 100000 }).data.record_id;
  assert.equal(post(second, 'shares.change.confirm', { id: proposal }, 'owner2-pass').data.status, 'saved');
  const { settlement } = s.call(s.owner, 'shares.changes').data.items[0];
  // The statement's total is settle + buyout.
  assert.equal(settlement.settle + settlement.buyout, 100000);
  assert.equal(statement(s).owed_to_them, 100000);
});

test('H3: the month\'s start day, changed after a month is closed, counts no day twice', () => {
  const s = shop();
  setSettings(s, 'payroll', { 'food.rates': [{ from: '2000-01-01', amount: 0 }] });
  s.call(s.owner, 'start.date.save', { start_date: '2026-10-11' });
  for (const h of s.call(s.owner, 'setup.money').data.shareholders) if (h.id !== s.ids.karim) s.call(s.owner, 'setup.shareholder.save', { ...h, salary: 0 });
  s.call(s.owner, 'shareholders.shares.save', { from: '2000-01-01', shares: [{ shareholder_id: s.ids.karim, percent: 100 }] });
  s.state.now = Date.parse('2026-12-20T12:00:00+06:00');
  s.call(s.owner, 'money.save', { kind: 'income', date: '2026-11-05', amount: 10000, account_id: s.ids.cash });
  assert.equal(s.call(s.owner, 'month.close', { month: '2026-10', skip_reason: 'Test' }).data.status, 'saved');
  // Asked first, with the month that runs short; then saved.
  const all = Object.fromEntries(s.call(s.owner, 'settings.view').data.areas.payroll.map((x) => [x.key, x.value]));
  const ask = s.call(s.owner, 'settings.payroll.save', { ...all, 'accounting.month_start_day': 1 }).data;
  assert.deepEqual([ask.status, ask.prompt], ['needs_input', { month: '2026-11', from: '2026-11-11', to: '2026-11-30' }]);
  assert.equal(s.call(s.owner, 'settings.payroll.save', { ...all, 'accounting.month_start_day': 1, month_start_ok: true }).data.status, 'saved');
  const view = s.call(s.owner, 'month.view', { month: '2026-11' }).data.figures;
  assert.deepEqual([view.period_from, view.period_to, view.other_income], ['2026-11-11', '2026-11-30', 0]);
  assert.equal(s.call(s.owner, 'month.close', { month: '2026-11', skip_reason: 'Test' }).data.status, 'saved');
  assert.equal(statement(s).profit, 10000 + view.profit);
  const december = s.call(s.owner, 'month.view', { month: '2026-12' }).data.figures;
  assert.deepEqual([december.period_from, december.period_to], ['2026-12-01', '2026-12-31']);
});

test('H3: months with a changed start day join end to end, either way', () => {
  for (const [from, to] of [[11, 1], [1, 11], [28, 5], [5, 28]]) {
    const starts = [{ after: '', day: from }, { after: '2026-11', day: to }];
    let day = periodOf('2026-09', starts).from;
    for (const key of ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02']) {
      const p = periodOf(key, starts);
      assert.equal(p.from, day, `${from}→${to} ${key}`);
      assert.equal(periodKey(p.from, starts), key);
      assert.equal(periodKey(p.to, starts), key);
      day = plus(p.to, 1);
    }
  }
});
