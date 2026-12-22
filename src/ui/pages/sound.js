// Sound: on / off, volume, the background's own volume, captions, how the Levites' music is voiced, the last captions (tap one to see it again), and
// the place where audio modules (a narration, a guide) mount their controls.
import { h, he } from '../dom.js';
import { t, isHe } from '../i18n/index.js';
import { createWidgets } from './widgets.js';
import { soundOn, soundToggle } from '../shell/sound.js';
import { block } from './parts.js';

export function soundSection(app) {
  const { ctx } = app;
  return {
    id: 'listen', builtin: true,
    section: {
      id: 'listen', label: { en: 'Sound', he: 'צלילים' }, icon: 'soundOn', order: 120, page: true, fullDetent: true,
      mount(el) {
        const w = createWidgets(app);
        const snd = h('button.mk-switch', { type: 'button', role: 'switch', 'aria-label': t('Sound'), on: { click: () => soundToggle(ctx) } });
        const paint = () => snd.setAttribute('aria-checked', soundOn(ctx) ? 'true' : 'false');
        paint();
        ctx.bus.on('settings:change', (e) => { if (e?.key === 'volume') paint(); });
        const modules = h('div');
        const log = h('ol.mk-caplog');
        const logBox = h('details.mk-fold', h('summary', t('What was heard')), h('p.mk-p.mk-muted', t('Choose one to see it again.')), log);
        el.append(
          block(null,
            w.row(null, t('Sound'), null, snd),
            w.row('volume', t('Volume'), null, w.range('volume', t('Volume'), { min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` }), true),
            w.row('ambienceVolume', t('Background sounds'), t('The people, the birds, the wind and the fire. Lower them to hear mostly the service itself.'),
              w.range('ambienceVolume', t('Background sounds'), { min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` }), true),
            w.row('captions', t('Captions'), t('The calls and the songs, written on the screen'), w.toggle('captions', t('Captions'))),
            w.row('musicStyle', t('Music'), t('How the Levites’ song is played. The tunes themselves are not known; these are made for this walk.'),
              w.seg('musicStyle', t('Music'), [['mishnah', t('As in the Mishnah')], ['sg1612', t('A later reading')]]), true)),
          modules, logBox);
        const mounted = new Map(); // module id -> { el, handle }
        function syncModules() {
          const recs = app.modules.listenBlocks();
          const ids = new Set(recs.map((r) => r.def.id));
          for (const [id, m] of mounted) if (!ids.has(id)) { try { m.handle?.dispose?.(); } catch { /* ignore */ } m.el.remove(); mounted.delete(id); }
          for (const r of recs) {
            if (mounted.has(r.def.id)) continue;
            const box = h('section.mk-sec', { 'data-module': r.def.id }, h('h3.mk-h', app.modules.t(r.def.title) || r.def.id));
            const handle = app.modules.call(r, 'listen.mount', r.def.listen.mount, box, r.api);
            modules.append(box);
            mounted.set(r.def.id, { el: box, handle });
          }
          for (const old of modules.querySelectorAll('.mk-modsets')) old.remove();
          const defs = Object.entries(ctx.settings.defs).filter(([, d]) => d.module && (d.group || 'listen') === 'listen');
          if (defs.length) modules.append(h('section.mk-sec.mk-modsets', defs.map(([k, d]) => w.moduleRow(k, d))));
        }
        app.modules.onChange(syncModules);
        syncModules();
        let shown = -1;
        function renderLog() {
          const list = app.captions.log;
          if (list.length === shown) return;
          shown = list.length;
          logBox.hidden = !list.length;
          log.replaceChildren(...[...list].reverse().map((c) => h('li', h('button.mk-near__b', { type: 'button', on: { click: () => app.captions.replay(c) } },
            c.he && (isHe() || !c.en) ? he(c.he, 'mk-near__t') : h('span.mk-near__t', c.en), h('span.mk-near__d', app.captions.timeOf(c))))));
        }
        app.captions.onLog(() => { shown = -1; });
        return {
          show() { shown = -1; renderLog(); for (const m of mounted.values()) m.handle?.update?.(); },
          hide() {},
          update() { renderLog(); for (const m of mounted.values()) { try { m.handle?.update?.(); } catch { /* ignore */ } } },
        };
      },
    },
  };
}
