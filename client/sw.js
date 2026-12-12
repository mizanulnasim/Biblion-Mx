// Service worker. The build puts `self.BUILD = {id, shell, start, kept,
// papers}` above this file.
//   - At install: only what the app needs to start (the page, its script
//     and styles, both languages' main messages, fonts, the logo).
//   - After the app has started: every page's code and the messages of the
//     language in use, one by one, so everything then works offline. A
//     file that fails is fetched when it is next asked for.
//   - Kept files (hashed scripts, styles, messages; fonts and images):
//     cache first, and kept when first fetched.
//   - The page itself: network first; if the network takes longer than
//     2.5 s, the cached copy is used.
//   - API calls are never cached here (the app keeps its own copies).
//   - Android Share: files shared into the app are put in the phone's
//     store of waiting papers, never in a cache, and the upload page opens.
// The cache name carries the build id, so every release starts clean; old
// caches are deleted on activate.

/* global BUILD */
const CACHE = `biblion-${BUILD.id}`;
const NETWORK_WAIT_MS = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(BUILD.start)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // "bm-shared" held shared files before they were kept in the store of waiting papers.
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith('biblion-') && k !== CACHE) || k === 'bm-shared').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The rest, for offline use: page code, and messages in this language only.
async function keepRest(lang) {
  const cache = await caches.open(CACHE);
  const other = lang === 'bn' ? 'en' : 'bn';
  for (const file of BUILD.kept.filter((f) => !f.startsWith(`locales/${other}`))) {
    if (await cache.match(file)) continue;
    try {
      const res = await fetch(file);
      if (res.ok) await cache.put(file, res);
    } catch (err) {
      // No connection now: this file is kept when it is next fetched.
      return;
    }
  }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.lang) event.waitUntil(keepRest(event.data.lang));
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const network = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS));
  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
    return (await cache.match(request, { ignoreSearch: true })) || (await network);
  } catch (err) {
    return (await cache.match(request, { ignoreSearch: true })) || (await cache.match('index.html')) || Response.error();
  }
}

// The phone's store of waiting papers: the same database and store the app
// reads (client/src/offline/idb.js). fn(store) does the work in one go.
function papers(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('biblion-papers', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('papers', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('papers', mode);
      const req = fn(tx.objectStore('papers'));
      tx.oncomplete = () => {
        db.close();
        resolve(req && req.result);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

// Android Share (owner's choice, 8 Dec 2026): files shared into the app
// wait in the store of waiting papers as nobody's yet ({shared: true}, the
// rules are in client/src/offline/papers.js), then the upload page opens
// and gives them to the signed-in person. Only the types and sizes an
// upload takes are kept (a photo is made smaller on the page, so it may be
// bigger), and no more than the store's limits; `left` in the address says
// how many were not kept. Nothing shared is put in a cache or sent anywhere
// from here.
async function receiveShare(request) {
  const rules = BUILD.papers;
  const stamp = Date.now();
  let left = 0;
  try {
    const form = await request.formData();
    const held = (await papers('readonly', (store) => store.getAll())).filter((p) => p.shared);
    let count = held.length;
    let bytes = held.reduce((sum, p) => sum + p.size, 0);
    const kept = [];
    for (const file of form.getAll('file')) {
      if (!(file instanceof File)) continue;
      const mime = file.type || (/\.csv$/i.test(file.name) ? 'text/csv' : '');
      const fits = rules.types.includes(mime) && (mime.startsWith('image/') || file.size <= rules.max_bytes);
      if (!fits || count >= rules.count || bytes + file.size > rules.bytes) {
        left++;
        continue;
      }
      count++;
      bytes += file.size;
      kept.push({ id: crypto.randomUUID(), owner: '', shared: true, name: file.name, mime, blob: file.slice(0, file.size, mime), size: file.size, created_at: stamp + kept.length });
    }
    if (kept.length) await papers('readwrite', (store) => kept.forEach((p) => store.put(p)));
  } catch (err) {
    // The phone's store can't be written (it is full or turned off): the
    // upload page still opens and says the files were not kept.
    left = left || 1;
  }
  return Response.redirect(`./#/upload?shared=${stamp}${left ? `&left=${left}` : ''}`, 303);
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(event.request));
    return;
  }
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname.slice(self.registration.scope.length - self.location.origin.length);
  if (BUILD.kept.includes(path) || BUILD.start.includes(path) && !BUILD.shell.includes(path)) {
    event.respondWith(cacheFirst(event.request));
    return;
  }
  if (BUILD.shell.includes(path) || path === '' || event.request.mode === 'navigate') {
    event.respondWith(networkFirst(event.request));
  }
});
