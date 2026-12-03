// The day's email allowance shared by rule: sign-in codes first (at once or
// a plain refusal), then event emails, then the rest; what can't go waits
// in the outbox and nothing is lost without a word.

import test from 'node:test';
import assert from 'node:assert/strict';
import { setSettings, shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const HOUR = 3600000;

// A free public event next week, at midday.
function open() {
  const s = shop();
  s.state.now = Date.parse(`${today}T12:00:00+06:00`);
  setSettings(s, 'events', { 'events.public': true });
  const type = s.call(s.manager, 'event_types.save', { name: 'Reading', price: 0, capacity: 30, status: 'active', tasks: [] }).data.record_id;
  const ev = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Reading circle', date: shift(today, 7), start: '18:00', end: '20:00', capacity: 30, publish: true }).data.record_id;
  const register = (name, n) => {
    s.state.now += 60000;
    return s.call(null, 'public.register', { event_id: ev, name, phone: `0181100000${n}`, email: `${name.toLowerCase()}@example.com`, seats: 1, lang: 'en' }).data;
  };
  const mailOf = (id) => {
    const r = s.call(s.manager, 'shop_events.get', { id: ev }).data.registrations.find((x) => x.id === id);
    return [r.mail, r.mail_error || ''];
  };
  const tickets = () => s.state.mails.filter((m) => /^Your ticket/.test(m.subject)).map((m) => m.to);
  return { s, ev, register, mailOf, tickets };
}

test('allowance 0: registrations are kept and their tickets wait; a sign-in code is refused plainly, not as a fault', () => {
  const { s, register, mailOf, tickets } = open();
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: false });
  s.state.mails = [];
  s.state.quota = 0;
  const a = register('Arif', 1);
  assert.deepEqual([a.status, a.data.status], ['saved', 'free']);
  assert.deepEqual([s.state.mails.length, mailOf(a.record_id)], [0, ['waiting', '']]);
  // A sign-in code can't wait (it lasts minutes): the sign-in says so.
  const login = s.call(null, 'auth.login', { username: 'owner', password: 'owner-pass', device_id: 'new-device' }).data;
  assert.deepEqual([login.status, login.error.code], ['rejected', 'MAIL_LIMIT']);
  // The hourly run finishes and sends nothing; the ticket still waits.
  assert.ok(!Object.values(s.server.job()).includes('failed'));
  assert.deepEqual([tickets(), mailOf(a.record_id)], [[], ['waiting', '']]);
});

test('allowance 5: sign-in codes and event emails use it all, oldest first; other emails wait for more', () => {
  const { s, register, mailOf, tickets } = open();
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: false });
  setSettings(s, 'shop', { 'notify.owner_email': 'alerts@example.com' });
  s.state.badMail = ['cara@example.com'];
  s.state.mails = [];
  s.state.quota = 0;
  const [a, b, c] = [register('Arif', 1), register('Bina', 2), register('Cara', 3)].map((r) => r.record_id);
  s.state.quota = 5;
  s.state.now += HOUR;
  s.server.job();
  // Both went, in the order they were made; the address Gmail refuses is tried again each hour.
  assert.deepEqual(tickets(), ['arif@example.com', 'bina@example.com']);
  assert.deepEqual([mailOf(a), mailOf(b), mailOf(c)], [['sent', ''], ['sent', ''], ['waiting', 'Invalid email: cara@example.com']]);
  assert.equal(s.state.quota, 3);
  // A sign-in code still goes.
  assert.equal(s.call(null, 'auth.login', { username: 'owner', password: 'owner-pass', device_id: 'new-device' }).data.error.code, 'DEVICE_CODE');
  assert.equal(s.state.mails.at(-1).to, 'owner@example.com');
  // A ticket is tried until its event starts, then given up: staff see why, the shareholders are alerted.
  s.state.now += 2 * 24 * HOUR;
  s.server.job();
  assert.equal(mailOf(c)[0], 'waiting');
  s.state.now = Date.parse(`${shift(today, 7)}T18:30:00+06:00`);
  s.server.job();
  assert.deepEqual(mailOf(c), ['failed', 'Invalid email: cara@example.com']);
  const alerts = s.call(s.owner, 'notify.list', {}).data.items.filter((n) => n.text.t === 'ntf.mail_failed');
  assert.deepEqual(alerts.map((n) => n.text.p), [{ to: 'cara@example.com', error: 'Invalid email: cara@example.com' }]);
  // The alert's own email is an operational one: it never uses the day's last ten.
  const alertMails = () => s.state.mails.filter((m) => m.to === 'alerts@example.com').length;
  assert.equal(alertMails(), 0);
  s.state.quota = 10;
  s.state.now += HOUR;
  s.server.job();
  assert.equal(alertMails(), 0);
  // With plenty it goes, once.
  s.state.quota = 100;
  s.state.now += HOUR;
  s.server.job();
  s.state.now += HOUR;
  s.server.job();
  assert.equal(alertMails(), 1);
  assert.deepEqual(tickets(), ['arif@example.com', 'bina@example.com']);
});

test('plenty: emails go at once; a manager sends a ticket again; one waiting is never sent twice, a cancelled one not at all', () => {
  const { s, register, mailOf, tickets } = open();
  s.state.mails = [];
  const a = register('Arif', 1).record_id;
  assert.deepEqual([tickets(), mailOf(a)], [['arif@example.com'], ['sent', '']]);
  // Sent again by a manager; not by staff.
  assert.equal(s.call(s.staff, 'registrations.resend', { id: a }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.manager, 'registrations.resend', { id: a }).data.data.mail, 'sent');
  assert.equal(tickets().length, 2);
  // The allowance runs out: the next two wait. One is sent again twice meanwhile, one is cancelled.
  s.state.quota = 0;
  const b = register('Bina', 2).record_id;
  const c = register('Cara', 3).record_id;
  assert.equal(s.call(s.manager, 'registrations.resend', { id: b }).data.data.mail, 'waiting');
  assert.equal(s.call(s.manager, 'registrations.resend', { id: b }).data.data.mail, 'waiting');
  s.call(s.manager, 'registrations.cancel', { id: c, cancel_kind: 'customer', money: 'none' });
  s.state.quota = 100;
  s.state.now += HOUR;
  s.server.job();
  assert.deepEqual(s.state.mails.slice(2).map((m) => [m.to, m.subject.replace(/: .*/, '')]), [['bina@example.com', 'Your ticket'], ['cara@example.com', 'Registration cancelled']]);
  // Someone with no email address has nothing to send again.
  const walkIn = s.call(s.manager, 'registrations.add', { event_id: s.call(s.manager, 'shop_events.list', {}).data.items[0].id, name: 'Dipu', phone: '01811000009' }).data.record_id;
  assert.equal(s.call(s.manager, 'registrations.resend', { id: walkIn }).data.error.fields.id.code, 'val.no_email');
  assert.equal(mailOf(walkIn)[0], 'none');
});
