// The interface (ARCHITECTURE.md §13; docs/console-design.md).
//   ctx.settings = { get(key), set(key, value), all(), defs, define(def), isSet(key) }   localStorage 'mikdash.<key>';
//                  bus 'settings:change'
//   ctx.ui       = { toast(msg, ms?), fade(to, ms) | fade(ms) -> Promise, open(section, opts?), close(), toggle(section),
//                    panel, hints(on), enter(), card(ref | hit), search(q?, { scope }), banner(zone | {en, he}),
//                    tour(id), moment(id), setLanguage('en'|'he'), setLevel('simple'|'scholar'), modules, console, map }
//                    sections: 'explore' | 'now' | 'map' | 'more', and the pages 'tours' | 'places' | 'nearby' | 'order' |
//                    'moments' | 'time' | 'listen' | 'learn' | 'settings' | 'help' | 'about' (older names still work:
//                    'here' and 'info' → explore, or a place's card with { zone }; 'happening' → now)
// fade(to 0..1, ms) moves the black veil (the player's teleport contract: fade(1, 220) … fade(0, 320));
// fade(ms) alone dips to black, resolves when black, then lifts by itself.
// A change of language or reading level mounts the interface again in place; ctx.ui stays the same object.
// Nothing is mounted when ctx.params.ui is false (shot=1 or ui=0); the interface's code is then never loaded.
import { createSettings } from './settings.js';
import { setLang } from './i18n/index.js';

export async function init(ctx) {
  const p = ctx.params || {};
  ctx.settings = createSettings(ctx.bus, { ignoreStorage: !!p.shot });

  // field of view: the URL (?fov=) wins; otherwise the saved setting
  const urlFov = p.raw?.has?.('fov');
  const applyFov = () => {
    if (urlFov || !ctx.camera) return;
    const f = ctx.settings.get('fov');
    if (Number.isFinite(f) && Math.abs(ctx.camera.fov - f) > 0.01) { ctx.camera.fov = f; ctx.camera.updateProjectionMatrix(); }
  };
  applyFov();
  ctx.bus.on('settings:change', (e) => { if (e?.key === 'fov') applyFov(); });

  if (!p.ui || typeof document === 'undefined') {
    const noModules = { register: () => () => {}, unregister() {}, has: () => false, get: () => null };
    ctx.ui = {
      toast() {}, fade: async () => {}, open: () => false, close() {}, toggle() {}, panel: null, hints() {}, enter() {}, enabled: false,
      card: () => false, search() {}, banner() {}, tour: async () => false, moment: async () => false, setLanguage() {}, setLevel() {},
      modules: noModules, console: null, map: null,
    };
    return;
  }

  const [{ mountUi }] = await Promise.all([import('./app.js'), setLang(ctx.settings.get('language')).catch((e) => console.error('[ui] language', e))]);
  let ui = null;
  const mount = (keep) => { ui = mountUi(ctx, { keep, remount }); };
  async function remount(keep) {
    try { await setLang(ctx.settings.get('language')); } catch (e) { console.error('[ui] language', e); ui.toast('The language could not be loaded. Check the connection and try again.'); return; }
    ui.dispose();
    mount(keep);
  }
  mount(null);
  // callers keep ctx.ui: it reads through to whichever mount is current
  ctx.ui = new Proxy({ enabled: true }, {
    get: (o, k) => (k in o ? o[k] : ui[k]),
    set: (o, k, v) => { o[k] = v; return true; },
    has: (o, k) => k in o || k in ui,
  });

  // the screenshot tool's --keep-ui mode waits for __mikdashReady, which main.js only sets for shot=1: some frames after
  // the first drawn one (main.js compiles the shaders between 'ready' and 'firstFrame'), with the typeface in
  ctx.bus.on('firstFrame', () => {
    let n = 0;
    const wait = () => {
      if (++n < 30) { requestAnimationFrame(wait); return; }
      const cap = new Promise((r) => { setTimeout(r, 5000); });
      Promise.race([Promise.resolve(document.fonts?.ready), cap]).finally(() => { if (globalThis.__mikdashReady !== true) globalThis.__mikdashReady = true; });
    };
    requestAnimationFrame(wait);
  });
}
