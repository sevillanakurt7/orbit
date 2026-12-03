/* ORBIT — database layer (IndexedDB)
 * IndexedDB is a real, transactional, indexed database that ships inside every
 * modern browser. No server or install is needed. You can inspect it in
 * Chrome/Edge DevTools → Application → IndexedDB → orbit_db.
 *
 * Tables follow the SRS §6.1 data entities (see O.SCHEMA in data.js and docs/DATABASE.md).
 */
(function () {
  const O = window.ORBIT;
  const NAME = 'orbit_db';
  const VERSION = 1;
  // table name → primary key
  const STORES = {
    users: 'id', roles: 'role', items: 'id', movements: 'id', adjustment_notes: 'id',
    orders: 'id', order_items: 'id', status_history: 'id', settings: 'key',
    audit_log: 'id', test_results: 'id',
  };
  // table → [[index name, key path, unique?]]  (unique indexes are enforced by the database itself)
  const INDEXES = {
    users: [['username', 'username', true]],
    movements: [['itemId', 'itemId', false], ['userId', 'userId', false]],
    adjustment_notes: [['movementId', 'movementId', false]],
    orders: [['ref', 'ref', true]],
    order_items: [['orderId', 'orderId', false]],
    status_history: [['orderId', 'orderId', false]],
    test_results: [['tcId', 'tcId', false]],
  };
  let db = null;

  const wrap = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });

  function open() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) { rej(new Error('IndexedDB is not available in this browser.')); return; }
      let rq;
      try { rq = indexedDB.open(NAME, VERSION); } catch (e) { rej(e); return; }
      rq.onupgradeneeded = () => {
        const d = rq.result;
        Object.entries(STORES).forEach(([name, key]) => {
          if (d.objectStoreNames.contains(name)) return;
          const os = d.createObjectStore(name, { keyPath: key });
          (INDEXES[name] || []).forEach(([n, path, unique]) => os.createIndex(n, path, { unique }));
        });
      };
      rq.onsuccess = () => { db = rq.result; res(db); };
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => rej(new Error('Database is open in another tab version. Close other ORBIT tabs and reload.'));
    });
  }

  const getAll = (name) => wrap(db.transaction(name, 'readonly').objectStore(name).getAll());

  async function loadAll() {
    const out = {};
    for (const n of Object.keys(STORES)) out[n] = await getAll(n);
    return out;
  }

  // One atomic transaction: either every table is written or none is.
  function saveAll(tables) {
    return new Promise((res, rej) => {
      const tx = db.transaction(Object.keys(STORES), 'readwrite');
      Object.keys(STORES).forEach((n) => {
        const os = tx.objectStore(n);
        os.clear();
        (tables[n] || []).forEach((row) => os.put(row));
      });
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error || new Error('Database transaction was cancelled.'));
    });
  }

  async function counts() {
    const out = {};
    for (const n of Object.keys(STORES)) out[n] = await wrap(db.transaction(n, 'readonly').objectStore(n).count());
    return out;
  }

  O.db = { NAME, VERSION, STORES, INDEXES, open, getAll, loadAll, saveAll, counts, isOpen: () => !!db };
})();
