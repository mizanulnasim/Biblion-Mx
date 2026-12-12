// A small promise wrapper over IndexedDB. Two databases, three stores:
//   queue   entries saved on this phone, keyed by op_id
//   cache   copies of reads, keyed by "<user id>|<action>|<payload>"
//   papers  papers waiting to be uploaded, keyed by id; in a database of
//           its own, which the service worker writes to as well (sw.js)

const STORES = { queue: ['biblion', 'op_id'], cache: ['biblion', 'key'], papers: ['biblion-papers', 'id'] };
const VERSION = 1;
const opening = {};

function open(name) {
  if (!opening[name]) {
    opening[name] = new Promise((resolve, reject) => {
      const req = indexedDB.open(name, VERSION);
      req.onupgradeneeded = () => {
        for (const store of Object.keys(STORES)) if (STORES[store][0] === name) req.result.createObjectStore(store, { keyPath: STORES[store][1] });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return opening[name];
}

function run(store, mode, fn) {
  return open(STORES[store][0]).then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  }));
}

// The same small interface the tests implement in memory.
export function idbStore(name) {
  return {
    all: () => run(name, 'readonly', (s) => s.getAll()),
    keys: () => run(name, 'readonly', (s) => s.getAllKeys()),
    get: (key) => run(name, 'readonly', (s) => s.get(key)),
    put: (value) => run(name, 'readwrite', (s) => s.put(value)),
    remove: (key) => run(name, 'readwrite', (s) => s.delete(key)),
  };
}
