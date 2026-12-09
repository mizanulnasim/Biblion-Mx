// Promotional emails: who gets them, a shareholder's approval (and edits),
// sending within the daily limit, and the unsubscribe link.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shop } from './shop.mjs';

const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
const shift = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const SITE = 'https://example.github.io/biblion/index.html#/promotion?id=x';

function customers(s) {
  const add = (name, mobile, email) => s.call(s.manager, 'customers.save', { name, mobile, email, different_person: true }).data.record_id;
  const ids = {
    rina: add('Rina', '01711000001', 'rina@example.com'),
    tuhin: add('Tuhin', '01711000002', 'tuhin@example.com'),
    // The same family address: one email only.
    tuhinWife: add('Mitu', '01711000003', 'TUHIN@example.com'),
    noMail: add('Sabbir', '01711000004', ''),
    old: add('Lima', '01711000005', 'lima@example.com'),
  };
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: ids.rina, number: 1, issued_on: today });
  s.call(s.manager, 'members.add', { purchase: 2500, customer_id: ids.old, number: 2, issued_on: shift(today, -800) });
  s.call(s.manager, 'loyalty.free', { customer_id: ids.tuhin });
  return ids;
}

const count = (s, audience, more = {}) => s.call(s.manager, 'promotions.count', { audience, ...more }).data.count;

test('who gets it: each list, active customers with an email, each address once', () => {
  const s = shop();
  const ids = customers(s);
  assert.equal(count(s, 'all'), 3);
  assert.equal(count(s, 'members'), 1);
  assert.equal(count(s, 'members_expired'), 1);
  assert.equal(count(s, 'loyalty'), 1);
  assert.equal(count(s, 'picked', { picked: [{ id: ids.tuhinWife }, { id: ids.noMail }] }), 1);
  assert.equal(s.call(s.manager, 'promotions.save', { subject: 'x', body: 'y', audience: 'picked', picked: [] }).data.error.fields.picked.code, 'val.required');
});

test('a manager writes, a shareholder edits and approves; sending stays within the daily limit; unsubscribing stops it', () => {
  const s = shop();
  const ids = customers(s);
  const id = s.call(s.manager, 'promotions.save', { subject: 'Eid offer', body: '20% off all books this week.', audience: 'all', lang: 'en' }).data.record_id;
  assert.equal(s.call(s.manager, 'promotions.submit', { id, site: SITE }).data.status, 'saved');
  const waiting = s.call(s.owner, 'promotions.get', { id }).data;
  assert.deepEqual([waiting.status, waiting.count, waiting.can_decide], ['waiting', 3, true]);
  // The writer can't approve their own; a staff member can't see it.
  assert.equal(s.call(s.manager, 'promotions.decide', { id, decision: 'approve', site: SITE }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.staff, 'promotions.get', { id }).error.code, 'FORBIDDEN');
  assert.equal(s.call(s.owner, 'notify.list', {}).data.items.some((n) => n.link === `/promotion?id=${id}`), true);
  // The shareholder changes the words, not who gets it.
  const saved = s.call(s.owner, 'promotions.save', { id, version: waiting.version, subject: 'Eid offer: 20% off', body: 'All books, this week.', audience: 'members' }).data;
  assert.equal(saved.status, 'saved');
  // Gmail's limit leaves room for one now (20 are kept for the shop's other emails).
  s.state.quota = 21;
  assert.equal(s.call(s.owner, 'promotions.decide', { id, decision: 'approve', site: SITE }).data.status, 'saved');
  let p = s.call(s.manager, 'promotions.get', { id }).data;
  assert.deepEqual([p.status, p.total, p.sent, p.subject], ['sending', 3, 1, 'Eid offer: 20% off']);
  const first = s.state.mails[0];
  assert.equal(first.subject, 'Eid offer: 20% off');
  assert.match(first.body, /All books, this week\./);
  const link = /https:\/\/example\.github\.io\/biblion\/events\.html#\/unsubscribe\/([0-9a-f]{64})/.exec(first.body);
  assert.ok(link);
  s.state.quota = 100;
  // Rina (first) unsubscribes with her link.
  const unsub = s.call(null, 'public.unsubscribe', { token: link[1] }).data;
  assert.equal(unsub.status, 'saved');
  assert.equal(unsub.record_id, '');
  const missing = s.call(null, 'public.unsubscribe', { token: 'f'.repeat(64) });
  assert.equal((missing.error || missing.data.error).code, 'NOT_FOUND');
  // Lima is no longer a customer before her turn: skipped.
  const lima = s.call(s.manager, 'customers.get', { id: ids.old }).data;
  s.call(s.manager, 'customers.save', { id: lima.id, version: lima.version, name: 'Lima', mobile: lima.mobile, email: lima.email, status: 'inactive' });
  assert.equal(s.server.job().promotions, 1);
  p = s.call(s.manager, 'promotions.get', { id }).data;
  assert.deepEqual([p.status, p.sent], ['sent', 3]);
  assert.deepEqual(s.state.mails.map((m) => m.to), ['rina@example.com', 'tuhin@example.com']);
  // Unsubscribed: not in any list from now on.
  assert.equal(count(s, 'all'), 1);
});

test('a shareholder\'s own goes out at once; sent back with a reason; cancelling stops the rest', () => {
  const s = shop();
  customers(s);
  const own = s.call(s.owner, 'promotions.save', { subject: 'Poetry night', body: 'Join us.', audience: 'all' }).data.record_id;
  assert.equal(s.call(s.owner, 'promotions.submit', { id: own, site: 'javascript:alert(1)' }).data.error.fields.site.code, 'val.required');
  s.state.quota = 21;
  s.call(s.owner, 'promotions.submit', { id: own, site: SITE });
  assert.equal(s.call(s.owner, 'promotions.get', { id: own }).data.status, 'sending');
  s.call(s.owner, 'promotions.cancel', { id: own, reason: 'Date changed' });
  s.state.quota = 100;
  assert.equal(s.server.job().promotions, 0);
  assert.equal(s.state.mails.length, 1);
  const mine = s.call(s.manager, 'promotions.save', { subject: 'Offer', body: 'Text', audience: 'loyalty' }).data.record_id;
  s.call(s.manager, 'promotions.submit', { id: mine, site: SITE });
  assert.equal(s.call(s.owner, 'promotions.decide', { id: mine, decision: 'send_back' }).data.error.fields.reason.code, 'val.required');
  s.call(s.owner, 'promotions.decide', { id: mine, decision: 'send_back', reason: 'Say which days' });
  const back = s.call(s.manager, 'promotions.get', { id: mine }).data;
  assert.deepEqual([back.status, back.sent_back_reason, back.can_edit], ['draft', 'Say which days', true]);
});

test('an event\'s participants, and an email promoting an event links to its public page', () => {
  const s = shop();
  customers(s);
  const type = s.call(s.manager, 'event_types.save', { name: 'Reading circle', price: 0, capacity: 20, status: 'active', tasks: [] }).data.record_id;
  const ev = s.call(s.manager, 'shop_events.save', { type_id: type, title: 'Monsoon songs evening', date: shift(today, 5), start: '18:00', end: '20:00', capacity: 20, listed: true, publish: true, no_tasks: true }).data.record_id;
  s.call(s.manager, 'registrations.add', { event_id: ev, name: 'Rina', phone: '01711000001' });
  assert.equal(count(s, 'event', { event_id: ev }), 1);
  assert.equal(count(s, 'event_type', { type_id: type }), 1);
  const id = s.call(s.owner, 'promotions.save', { subject: 'Next reading', body: 'Come again.', audience: 'all', link_event_id: ev, lang: 'bn' }).data.record_id;
  s.call(s.owner, 'promotions.submit', { id, site: SITE });
  const body = s.state.mails.find((m) => m.subject === 'Next reading').body;
  assert.match(body, /Monsoon songs evening/);
  assert.match(body, /events\.html#\/e\//);
  assert.match(body, /আর পেতে না চাইলে এখানে ক্লিক করুন: .*events\.html#\/unsubscribe\/[0-9a-f]{64}/);
});
