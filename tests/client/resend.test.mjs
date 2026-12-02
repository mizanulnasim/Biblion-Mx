// Sending again: which failures are retried, and a write tried again after
// a lost reply keeps its op id. The last tests run api.js itself against a
// stand-in for the browser's fetch.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpMemory, sendWithRetry } from '../../client/src/offline/resend.js';

function retrySetup(outcomes) {
  let clock = 0;
  let calls = 0;
  const waits = [];
  const send = async () => {
    const { after, reply } = outcomes[calls++];
    clock += after;
    if (!reply) throw new Error('failed');
    return reply;
  };
  const run = () => sendWithRetry(send, { delays: [600, 1200], slowMs: 10000, now: () => clock, wait: async (ms) => { waits.push(ms); } });
  return { run, waits, calls: () => calls };
}

test('a quick failure is tried again, twice at most', async () => {
  const twice = retrySetup([{ after: 50 }, { after: 50 }, { after: 50, reply: { ok: true } }]);
  assert.deepEqual(await twice.run(), { ok: true });
  assert.deepEqual(twice.waits, [600, 1200]);
  const never = retrySetup([{ after: 50 }, { after: 50 }, { after: 50 }]);
  assert.equal(await never.run(), null);
  assert.equal(never.calls(), 3);
});

test('a failure after a long wait is not tried again', async () => {
  const slow = retrySetup([{ after: 45000 }, { after: 50, reply: { ok: true } }]);
  assert.equal(await slow.run(), null);
  assert.equal(slow.calls(), 1);
});

test('the op memory keeps the newest ids and forgets on request', () => {
  const memory = createOpMemory(2);
  memory.keep('a', '1');
  memory.keep('b', '2');
  memory.keep('a', '1');
  memory.keep('c', '3');
  assert.equal(memory.get('b'), undefined);
  assert.equal(memory.get('a'), '1');
  memory.forget('a');
  assert.equal(memory.get('a'), undefined);
  assert.equal(memory.get('c'), '3');
});

// ---- api.js with a stand-in browser ---------------------------------------

const sent = [];
let answer = () => { throw new Error('offline'); };
let clock = 1000000;
globalThis.window = { BIBLION_CONFIG: { API_URL: 'https://example.test/api' } };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.fetch = async (url, { body }) => {
  sent.push(JSON.parse(body));
  return { ok: true, json: async () => answer() };
};
const { ApiError, write } = await import('../../client/src/core/api.js');
const saved = () => ({ ok: true, data: { status: 'saved' } });
// A reply that never comes: the whole wait passes, then the try fails.
const lostReply = () => {
  clock += 45000;
  throw new Error('timeout');
};

test('a write tried again after a lost reply carries the same op id, once', async (t) => {
  t.mock.method(Date, 'now', () => clock);
  sent.length = 0;
  answer = lostReply;
  await assert.rejects(write('rota.withdraw', { id: 'R1' }), (err) => err instanceof ApiError && err.code === 'NETWORK');
  assert.equal(sent.length, 1, 'no second try after a full wait');
  answer = saved;
  assert.equal((await write('rota.withdraw', { id: 'R2' })).status, 'saved');
  assert.equal((await write('rota.withdraw', { id: 'R1' })).status, 'saved');
  assert.equal((await write('rota.withdraw', { id: 'R1' })).status, 'saved');
  const ids = sent.map((b) => b.op_id);
  assert.notEqual(ids[1], ids[0], 'another write has its own id');
  assert.equal(ids[2], ids[0], 'the retry reuses the id');
  assert.notEqual(ids[3], ids[0], 'after a definite reply the id is forgotten');
});

test('a long write (a photo) is remembered too, and an id the page chose is kept', async (t) => {
  t.mock.method(Date, 'now', () => clock);
  sent.length = 0;
  const photo = { id: 'T1', name: 'guide.jpg', mime: 'image/jpeg', data: 'x'.repeat(5000) };
  answer = lostReply;
  await assert.rejects(write('tasks.guide.add', photo));
  answer = saved;
  await write('tasks.guide.add', photo);
  await write('rota.withdraw', { id: 'R3' }, { opId: 'chosen' });
  assert.equal(sent[1].op_id, sent[0].op_id);
  assert.equal(sent[2].op_id, 'chosen');
});
