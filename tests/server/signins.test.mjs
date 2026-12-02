// Sign-ins (rulebook 2.4): owners confirm a new device with an emailed
// code; each person sees where they are signed in and signs out other
// devices; owners sign anyone out.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const login = (s, payload) => s.call(null, 'auth.login', { username: 'owner', password: 'owner-pass', ...payload }).data;
const lastCode = (s) => /\b(\d{6})\b/.exec(s.state.mails.at(-1).body)[1];

test('an owner\'s new device needs the emailed code; it is remembered until sign-out', () => {
  const s = shop();
  // Without an email to send it to, no code is asked.
  assert.equal(login(s, { device_id: 'device-a' }).status, 'saved');
  s.call(s.owner, 'me.notify', { email: 'owner@example.com', enabled: false });
  const first = login(s, { device_id: 'device-b', device: 'Phone · Chrome' });
  assert.deepEqual([first.status, first.error.code, first.error.params], ['rejected', 'DEVICE_CODE', { to: 'o…@example.com', wrong: 0 }]);
  assert.equal(s.state.mails.at(-1).to, 'owner@example.com');
  const code = lastCode(s);
  const wrong = login(s, { device_id: 'device-b', code: code === '000000' ? '111111' : '000000' });
  assert.equal(wrong.error.params.wrong, 1);
  // A code is for its own device only.
  assert.equal(login(s, { device_id: 'device-c', code }).error.code, 'DEVICE_CODE');
  const ok = login(s, { device_id: 'device-b', code });
  assert.equal(ok.status, 'saved');
  // Remembered: no code next time on that device.
  assert.equal(login(s, { device_id: 'device-b' }).status, 'saved');
  // Signing out forgets the device.
  s.call(ok.data.token, 'auth.logout');
  assert.equal(login(s, { device_id: 'device-b' }).error.code, 'DEVICE_CODE');
  // Staff and managers are never asked.
  assert.equal(s.call(null, 'auth.login', { username: 'manager', password: 'manager-pass', device_id: 'device-z' }).data.status, 'saved');
});

test('where each person is signed in; signing out other devices; owners sign anyone out', () => {
  const s = shop();
  const other = s.call(null, 'auth.login', { username: 'manager', password: 'manager-pass', device: 'Computer · Firefox' }).data.data.token;
  // The fixture's two sign-ins (first password, then their own) and this one.
  const mine = s.call(s.manager, 'sessions.list').data;
  assert.equal(mine.length, 3);
  assert.equal(mine.filter((x) => x.current).length, 1);
  assert.ok(mine.some((x) => x.device === 'Computer · Firefox'));
  // Not someone else's, unless an owner.
  const ownerSession = s.call(s.owner, 'sessions.list').data[0];
  assert.equal(s.call(s.manager, 'sessions.end', { id: ownerSession.id }).data.error.code, 'FORBIDDEN');
  const userId = s.call(s.owner, 'users.list', {}).data.items.find((u) => u.username === 'manager').id;
  assert.equal(s.call(s.manager, 'sessions.list', { user_id: userId }).error, undefined);
  const theirs = s.call(s.owner, 'sessions.list', { user_id: userId }).data;
  assert.equal(theirs.length, 3);
  // The manager signs out the other device; an owner signs out the rest.
  const firefox = mine.find((x) => x.device === 'Computer · Firefox');
  assert.equal(s.call(s.manager, 'sessions.end', { id: firefox.id }).data.status, 'saved');
  assert.equal(s.call(other, 'home.view').error.code, 'AUTH_REQUIRED');
  const left = s.call(s.owner, 'sessions.list', { user_id: userId }).data;
  assert.equal(left.length, 2);
  for (const x of left) assert.equal(s.call(s.owner, 'sessions.end', { id: x.id }).data.status, 'saved');
  assert.equal(s.call(s.manager, 'home.view').error.code, 'AUTH_REQUIRED');
});
