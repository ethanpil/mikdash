// The service worker: lets the site open without a connection, once it has been visited. The build (vite.config.js
// serviceWorker) fills in the list of its files and a version made from them; the dev server has none.
//   the page itself        always from the network when there is one (never a stale index.html); the copy kept at install
//                          only when there is none, so that it always matches the files kept with it
//   built files (hashed)   from the cache, else the network: a name never changes its content
//   everything else here   (public/: assets, icons) from the network first, a copy kept for when there is none
// A new version waits until the last tab of the old one is closed: an open page keeps the files it was built with.
const VERSION = '__MK_VERSION__';
const FILES = __MK_FILES__;
const BUILT = `mikdash-built-${VERSION}`, OTHER = 'mikdash-other';
const base = new URL('./', self.location.href);
const url = (f) => new URL(f, base).href;
const built = new Set(FILES.map(url));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(BUILT);
    await c.add(new Request(url('./'), { cache: 'reload' }));
    // (a hashed file may come from the browser's own cache: the page has just loaded most of them)
    for (let i = 0; i < FILES.length; i += 6) await c.addAll(FILES.slice(i, i + 6).map(url));
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('mikdash-') && k !== BUILT && k !== OTHER) await caches.delete(k);
    await self.clients.claim();
  })());
});
// the page tells which files it loaded before this worker was in charge: the ones not built are kept too
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'keep') return;
  e.waitUntil((async () => {
    const c = await caches.open(OTHER);
    for (const u of e.data.urls || []) {
      if (!u.startsWith(base.href) || built.has(u) || await c.match(u)) continue;
      try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch { /* offline again: next visit */ }
    }
  })());
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(base.href) || r.headers.has('range')) return;
  if (r.mode === 'navigate') {
    // another page of the site (the licence texts) is not the app: only the app's own address falls back to it
    const p = new URL(r.url).pathname;
    if (p !== base.pathname && p !== `${base.pathname}index.html`) return;
    e.respondWith(fetch(r).catch(async () => (await caches.match(url('./'), { ignoreSearch: true })) || Response.error()));
    return;
  }
  if (built.has(r.url)) { e.respondWith(caches.match(r.url).then((hit) => hit || fetch(r))); return; }
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(OTHER).then((c) => c.put(r.url, copy)).catch(() => {}); }
      return res;
    } catch (err) {
      const hit = await caches.match(r.url);
      if (hit) return hit;
      throw err;
    }
  })());
});
