// Help: three things to know, for the device in hand; the first screen again; every key and gesture, folded.
import { h, fill } from '../dom.js';
import { t, N } from '../i18n/index.js';
import { ico } from '../console/icons.js';
import { DEVICES, controlsEl, ESSENTIALS } from '../controls.js';
import { block, link, links } from './parts.js';

export const HELP_TOPICS = [
  ['controls', N('All keys and gestures'), ['controls', 'keys', 'keyboard', 'mouse', 'touch', 'gamepad', 'screen reader', 'shortcuts']],
  ['welcome', N('The first screen again'), ['intro', 'welcome', 'start again']],
];

export function helpSection(app) {
  app.helpDocs = () => HELP_TOPICS.map(([id, name, kw]) => ({ id: `help:${id}`, kind: 'help', title: { en: name, he: t(name) }, keywords: kw, subtitle: { en: t('Help') } }));
  return {
    id: 'help', builtin: true,
    section: {
      id: 'help', label: { en: 'Help', he: 'עזרה' }, icon: 'help', order: 140, page: true, fullDetent: true,
      mount(el) {
        let device = null;
        const ess = h('ul.mk-ess');
        const devSeg = h('div.mk-seg', { role: 'group', 'aria-label': t('Controls for') });
        const keys = h('div');
        const all = h('details.mk-fold', h('summary', t('All keys and gestures')), devSeg, keys);
        el.append(block(null, ess), links(
          link('show', t('Take a tour'), t('The easiest way to begin'), () => app.open('tours', { from: 'nav' })),
          link('here', t('The first screen again'), null, () => { app.close(); app.welcome.show(); })), all);
        function paint() {
          fill(ess, ESSENTIALS[device].map(([i, s]) => h('li', h('span.mk-link__ico', ico(i)), t(s))));
          fill(devSeg, DEVICES.map((d) => h('button', { type: 'button', 'aria-pressed': d.id === device ? 'true' : 'false', 'data-device': d.id, on: { click: () => { device = d.id; paint(); } } }, t(d.label))));
          keys.replaceChildren(controlsEl(device));
        }
        return {
          show(opts = {}) {
            const m = app.input.mode;
            if (!device) device = m === 'pad' ? 'pad' : m === 'touch' ? 'touch' : 'mouse';
            paint();
            if (opts.topic === 'welcome') { app.close(); app.welcome.show(); return; }
            if (opts.topic === 'controls') { all.open = true; requestAnimationFrame(() => all.scrollIntoView({ block: 'start' })); }
          },
          hide() {},
        };
      },
    },
  };
}
