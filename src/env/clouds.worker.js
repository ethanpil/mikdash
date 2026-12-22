// The clouds' off-thread work (env/clouds.js). One job a worker:
//   { size }  bake the cirrus tile (clouds-core.js, ≈ 0.5 s of CPU), cached in IndexedDB under the bake's version and size,
//             so later visits load it in a few ms
//   { sky }   fetch and decode one prepared cumulus sky (clouds-sky.js)
import { bakeClouds, BAKE_VERSION } from './clouds-core.js';
import { decodeSky } from './clouds-sky.js';

const DB = 'mikdash-clouds', STORE = 'tile';
function idb() {
  return new Promise((res) => {
    try {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch { res(null); }
  });
}
function op(db, mode, fn) {
  return new Promise((res) => {
    try {
      const tx = db.transaction(STORE, mode);
      const rq = fn(tx.objectStore(STORE));
      tx.oncomplete = () => res(rq?.result ?? null);
      tx.onerror = tx.onabort = () => res(null);
    } catch { res(null); }
  });
}

self.onmessage = async (e) => {
  if (e.data?.sky) {
    try {
      const out = await decodeSky(e.data.sky, (w, h) => new OffscreenCanvas(w, h));
      self.postMessage(out, [out.a.buffer, out.b.buffer]);
    } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
    return;
  }
  const size = e.data?.size || 1024;
  const key = `v${BAKE_VERSION}-${size}`;
  const db = await idb();
  let data = null;
  if (db) {
    const v = await op(db, 'readonly', (st) => st.get(key));
    if (v instanceof Uint8Array && v.length === size * size) data = v;
  }
  const cached = !!data;
  if (!data) {
    data = bakeClouds(size);
    if (db) await op(db, 'readwrite', (st) => { st.clear(); return st.put(data, key); });
  }
  db?.close();
  self.postMessage({ data, cached }, [data.buffer]);
};
