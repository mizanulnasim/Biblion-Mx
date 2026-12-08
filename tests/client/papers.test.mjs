// Papers waiting on this phone: whose they are, how many fit, the order
// they go in and what each answer does, against an in-memory store and a
// made-up server. Then the built app's share target: the manifest, and the
// service worker taking shared files into the store.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { build } from '../../tools/build.mjs';
import { PAPER_CAPS, createPaperSender, expired, hasRoom, newPaper, sendsLater, sharedIn, waitingFor } from '../../client/src/offline/papers.js';

const DAY = 86400000;

function memoryStore(items = []) {
  const map = new Map(items.map((i) => [i.id, i]));
  return {
    map,
    all: async () => [...map.values()].map((i) => ({ ...i })),
    put: async (item) => { map.set(item.id, { ...item }); },
    remove: async (id) => { map.delete(id); },
  };
}

// A made-up paper of `size` bytes, chosen at time `at`.
const paper = (id, owner, at, size = 100) => newPaper({ id, owner, name: `${id}.txt`, mime: 'text/plain', blob: { size }, thumb: '', now: at });
const shared = (id, at, size = 100) => ({ id, owner: '', shared: true, name: `${id}.txt`, mime: 'text/plain', blob: { size }, size, created_at: at });
const saved = (id) => ({ status: 'saved', record_id: `REC-${id}`, data: { status: 'to_sort' } });
const rejected = (error) => ({ status: 'rejected', error });
const failed = (code) => ({ status: 'failed', error: { code, params: {} } });

function setup(items, replies) {
  const store = memoryStore(items);
  const sent = [];
  let clock = 1000;
  const sender = createPaperSender({
    store,
    send: async (p) => {
      sent.push(p.id);
      return typeof replies === 'function' ? replies(p) : replies[p.id];
    },
    lock: (fn) => fn(),
    now: () => clock,
  });
  return { store, sent, sender, tick: (ms) => { clock += ms; } };
}

test('a waiting paper is one person\'s: lists, room and sending leave other people\'s alone', async () => {
  const items = [paper('b', 'U1', 2), paper('x', 'U2', 1), paper('a', 'U1', 1), shared('s', 0)];
  assert.deepEqual(waitingFor(items, 'U1').map((p) => p.id), ['a', 'b']);
  assert.deepEqual(waitingFor(items, 'U2').map((p) => p.id), ['x']);
  assert.deepEqual(waitingFor(items, '').map((p) => p.id), []);
  assert.deepEqual(sharedIn(items).map((p) => p.id), ['s']);

  const { store, sent, sender } = setup(items, (p) => saved(p.id));
  const report = await sender.run('U1');
  assert.deepEqual(sent, ['a', 'b']);
  assert.deepEqual(report.sent.map((s) => [s.paper.id, s.id]), [['a', 'REC-a'], ['b', 'REC-b']]);
  assert.deepEqual([...store.map.keys()].sort(), ['s', 'x']);
});

test('at most 20 papers or 50 MB wait for one person', () => {
  const twenty = Array.from({ length: PAPER_CAPS.count }, (_, i) => paper(`p${i}`, 'U1', i));
  assert.equal(hasRoom(twenty.slice(1), 'U1', 100), true);
  assert.equal(hasRoom(twenty, 'U1', 100), false);
  assert.equal(hasRoom(twenty, 'U2', 100), true);
  const big = [paper('big', 'U1', 1, PAPER_CAPS.bytes - 500)];
  assert.equal(hasRoom(big, 'U1', 500), true);
  assert.equal(hasRoom(big, 'U1', 501), false);
});

test('another person\'s paper and a shared one nobody took are deleted after 30 days; one\'s own never', () => {
  const now = 100 * DAY;
  const items = [paper('mine-old', 'U1', now - 40 * DAY), paper('theirs-old', 'U2', now - 31 * DAY), paper('theirs-new', 'U2', now - 29 * DAY), shared('shared-old', now - 31 * DAY), shared('shared-new', now - DAY)];
  assert.deepEqual(expired(items, 'U1', now).map((p) => p.id), ['theirs-old', 'shared-old']);
});

test('"this file was uploaded before" counts as sent: off the list, never tried again', async () => {
  const error = { code: 'VALIDATION', params: {}, fields: { data: { code: 'val.file_exists', params: { id: 'INT-1' } } } };
  const { store, sent, sender } = setup([paper('a', 'U1', 1), paper('b', 'U1', 2)], { a: rejected(error), b: saved('b') });
  const report = await sender.run('U1');
  assert.deepEqual(report.already.map((r) => [r.paper.id, r.error.fields.data.params.id]), [['a', 'INT-1']]);
  assert.deepEqual(report.refused, []);
  assert.deepEqual(report.sent.map((s) => s.paper.id), ['b']);
  assert.equal(store.map.size, 0);
  await sender.run('U1');
  assert.deepEqual(sent, ['a', 'b']);
});

test('a paper the server refuses is taken off with its reason, and the next one still goes', async () => {
  const tooBig = { code: 'VALIDATION', params: {}, fields: { data: { code: 'val.file_too_big', params: { mb: 10 } } } };
  const { store, sender } = setup([paper('a', 'U1', 1), paper('b', 'U1', 2), paper('c', 'U1', 3)], { a: rejected(tooBig), b: failed('FORBIDDEN'), c: saved('c') });
  const report = await sender.run('U1');
  assert.deepEqual(report.refused.map((r) => [r.paper.id, r.error.code]), [['a', 'VALIDATION'], ['b', 'FORBIDDEN']]);
  assert.deepEqual(report.sent.map((s) => s.paper.id), ['c']);
  assert.equal(store.map.size, 0);
});

test('no connection: everything stays, in order, and goes when it is back', async () => {
  let online = false;
  const { store, sent, sender } = setup([paper('b', 'U1', 2), paper('a', 'U1', 1)], (p) => (online ? saved(p.id) : failed('NETWORK')));
  const report = await sender.run('U1');
  assert.deepEqual(report, { sent: [], already: [], refused: [] });
  // Only the oldest was tried; the later one waits behind it.
  assert.deepEqual(sent, ['a']);
  assert.equal(store.map.size, 2);
  assert.equal(store.map.get('a').next_try_at, 0);
  online = true;
  assert.deepEqual((await sender.run('U1')).sent.map((s) => s.paper.id), ['a', 'b']);
  assert.equal(store.map.size, 0);
});

test('the server\'s own trouble is tried a little later each time, and holds the later papers back', async () => {
  const { store, sent, sender, tick } = setup([paper('a', 'U1', 1), paper('b', 'U1', 2)], { a: failed('SERVER'), b: saved('b') });
  await sender.run('U1');
  assert.equal(store.map.get('a').tries, 1);
  assert.equal(store.map.get('a').next_try_at, 6000);
  await sender.run('U1');
  assert.deepEqual(sent, ['a']);
  tick(5000);
  await sender.run('U1');
  assert.deepEqual(sent, ['a', 'a']);
  assert.equal(store.map.get('a').next_try_at, 16000);
  assert.equal(store.map.size, 2);
  for (const code of ['NETWORK', 'BUSY', 'SERVER', 'AUTH_REQUIRED', 'UPDATE_APP']) assert.equal(sendsLater(code), true);
  for (const code of ['FORBIDDEN', 'VALIDATION', 'NOT_FOUND']) assert.equal(sendsLater(code), false);
});

test('a paper removed while it was being sent is not put back; another tab sending means nothing is sent here', async () => {
  const { store, sender } = setup([paper('a', 'U1', 1)], () => {
    store.map.delete('a');
    return failed('BUSY');
  });
  await sender.run('U1');
  assert.equal(store.map.size, 0);

  const busy = createPaperSender({ store: memoryStore([paper('a', 'U1', 1)]), send: async () => assert.fail('sent'), lock: async () => null, now: () => 0 });
  assert.equal(await busy.run('U1'), null);
});

test('the one being sent is named before it goes', async () => {
  const { sender } = setup([paper('a', 'U1', 1), paper('b', 'U1', 2)], (p) => saved(p.id));
  const started = [];
  await sender.run('U1', (p) => started.push(p.id));
  assert.deepEqual(started, ['a', 'b']);
});

// ---- The built app ---------------------------------------------------------

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'biblion-papers-'));
const { web } = build({ outDir });
test.after(() => fs.rmSync(outDir, { recursive: true, force: true }));

test('the manifest offers the app as a share target for the upload types, at an address under the app\'s own', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(web, 'manifest.webmanifest'), 'utf8'));
  const target = manifest.share_target;
  assert.equal(target.method, 'POST');
  assert.equal(target.enctype, 'multipart/form-data');
  // Relative, so it holds under GitHub Pages' sub-path; and inside the scope.
  assert.equal(target.action, './share-target');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './#/');
  assert.deepEqual(Object.keys(target.params), ['files']);
  assert.deepEqual(target.params.files, [{ name: 'file', accept: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/csv', 'text/plain', '.csv'] }]);
  // The service worker is at the scope's root under a fixed name, and answers that address.
  const sw = fs.readFileSync(path.join(web, 'sw.js'), 'utf8');
  assert.match(sw, /endsWith\('\/share-target'\)/);
  assert.match(fs.readFileSync(path.join(web, 'index.html'), 'utf8'), /<link rel="manifest" href="manifest\.webmanifest">/);
});

// The built service worker, run against a made-up phone: `papers` is what
// its store of waiting papers holds; `cached` every cache it opened.
function serviceWorker(papers = []) {
  const listeners = {};
  const cached = [];
  const request = (work) => {
    const req = {};
    setImmediate(() => {
      req.result = work();
      if (req.onsuccess) req.onsuccess();
    });
    return req;
  };
  const indexedDB = {
    open(name, version) {
      assert.deepEqual([name, version], ['biblion-papers', 1]);
      return request(() => ({
        close() {},
        transaction(store) {
          assert.equal(store, 'papers');
          const tx = {
            objectStore: () => ({
              getAll: () => request(() => papers.slice()),
              put: (item) => { papers.push(item); },
            }),
          };
          setImmediate(() => setImmediate(() => tx.oncomplete()));
          return tx;
        },
      }));
    },
  };
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    location: { origin: 'https://example.test' },
    registration: { scope: 'https://example.test/biblion/' },
  };
  const caches = { open: async (name) => { cached.push(name); return { match: async () => null, put: async () => {} }; } };
  const context = { self, caches, indexedDB, crypto, URL, File, Date, Promise, setTimeout, Response: { redirect: (url, status) => ({ url, status }) } };
  vm.runInNewContext(fs.readFileSync(path.join(web, 'sw.js'), 'utf8').replace('self.BUILD =', 'const BUILD = self.BUILD ='), context);
  return {
    cached,
    async share(files) {
      const form = new FormData();
      for (const f of files) form.append('file', f);
      let answer = null;
      listeners.fetch({
        request: { method: 'POST', url: 'https://example.test/biblion/share-target', formData: async () => form },
        respondWith: (reply) => { answer = reply; },
      });
      return answer;
    },
  };
}

test('files shared into the app are kept in the store of waiting papers as nobody\'s, never in a cache', async () => {
  const papers = [];
  const sw = serviceWorker(papers);
  const reply = await sw.share([
    new File(['made-up note'], 'note.txt', { type: 'text/plain' }),
    new File(['a,b\n1,2\n'], 'rows.csv', { type: '' }),
    new File(['<p>made up</p>'], 'page.html', { type: 'text/html' }),
  ]);
  assert.equal(reply.status, 303);
  assert.match(reply.url, /^\.\/#\/upload\?shared=\d+&left=1$/);
  assert.deepEqual(papers.map((p) => [p.name, p.mime, p.owner, p.shared, p.size]), [['note.txt', 'text/plain', '', true, 12], ['rows.csv', 'text/csv', '', true, 8]]);
  assert.equal(await papers[0].blob.text(), 'made-up note');
  assert.ok(papers[0].created_at < papers[1].created_at);
  assert.notEqual(papers[0].id, papers[1].id);
  assert.deepEqual(sharedIn(papers).map((p) => p.name), ['note.txt', 'rows.csv']);
  assert.deepEqual(sw.cached, []);
});

test('a shared file over 10 MB, or one more than the phone keeps, is left out and counted', async () => {
  const full = Array.from({ length: PAPER_CAPS.count - 1 }, (_, i) => shared(`s${i}`, i));
  const sw = serviceWorker(full);
  const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' });
  const reply = await sw.share([big, new File(['one'], 'one.txt', { type: 'text/plain' }), new File(['two'], 'two.txt', { type: 'text/plain' })]);
  assert.match(reply.url, /&left=2$/);
  assert.equal(full.length, PAPER_CAPS.count);
  assert.equal(full.at(-1).name, 'one.txt');
});
