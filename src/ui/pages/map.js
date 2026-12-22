// Map: the plan of the Mount (mappanel.js) as a panel; full height on phones.
import { createMapPanel } from '../mappanel.js';

export function mapSection(app) {
  let panel = null;
  const get = () => { if (!panel) panel = createMapPanel(app); return panel; };
  app.mapPanel = get;
  /** the panel if it has been made (no build as a side effect) */
  app.mapPanelIfMade = () => panel;
  return {
    id: 'map', builtin: true,
    section: {
      id: 'map', label: { en: 'Map', he: 'מפה' }, icon: 'map', order: 30, noScroll: true, fullDetent: true,
      mount(el) {
        const p = get();
        el.classList.add('mk-mapview');
        el.append(p.el);
        return {
          show: (opts) => p.show(opts), hide: () => p.hide(), tick: (dt) => p.tick(dt), update: () => p.update(),
          onEscape: () => p.onEscape(), focusTarget: () => p.focusTarget(),
        };
      },
    },
  };
}
