// Registers the service worker (sw.js) of a built site, after the scene has settled: its downloads must not compete with
// the first view. Nothing in dev, on plain http, or where the browser has none.
// Once a page: a change of language mounts the interface anew.
let asked = false;
export async function registerWorker() {
  if (!import.meta.env.PROD || !globalThis.isSecureContext || !navigator.serviceWorker || asked) return;
  asked = true;
  try {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI);
    await navigator.serviceWorker.register(new URL('sw.js', base), { scope: base.pathname });
    const reg = await navigator.serviceWorker.ready;
    const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name.split('#')[0]))].filter((u) => u.startsWith(base.href));
    reg.active?.postMessage({ type: 'keep', urls });
  } catch (e) { console.warn('[pwa] no offline copy:', e.message); }
}
