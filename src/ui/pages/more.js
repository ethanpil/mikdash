// More: search, learning, sound, settings, help and the credits, and the sections modules add. Six rows, each a page.
import { h } from '../dom.js';
import { t, L } from '../i18n/index.js';
import { link } from './parts.js';
import { TABS } from '../shell/shell.js';

export function moreSection(app) {
  const { ctx } = app;
  return {
    id: 'more', builtin: true,
    section: {
      id: 'more', label: { en: 'More', he: 'עוד' }, icon: 'more', order: 40,
      mount(el) {
        const page = (icon, title, sub, id) => link(icon, title, sub, () => app.open(id, { from: 'nav' }), { 'data-open': id });
        const box = h('div.mk-links');
        el.append(box);
        function paint() {
          const extra = app.modules.sections().map((r) => r.def).filter((d) => !d.builtin && !TABS.includes(d.section.id));
          box.replaceChildren(...[
            link('search', t('Search'), t('Places, services, people, words'), () => app.search(), { 'data-open': 'search' }),
            page('learn', t('Learn'), t('A dictionary, the people, the offerings, how it was built'), 'learn'),
            ctx.photo?.available ? link('camera', t('Take a photo'), t('A picture of what you see'), () => { app.close(); ctx.photo.open(); }, { 'data-open': 'photo' }) : null,
            page('soundOn', t('Sound'), t('Volume, captions and the Levites’ music'), 'listen'),
            page('settings', t('Settings'), t('Language, text size, colours, movement'), 'settings'),
            page('help', t('Help'), t('How to move and look round'), 'help'),
            page('about', t('About and credits'), t('Who made this, and from which sources'), 'about'),
            ...extra.map((d) => page(d.section.icon || 'learn', L(d.section.label) || d.section.id, '', d.section.id)),
          ].filter(Boolean));
        }
        app.modules.onChange(paint);
        paint();
        return { show() { if (!!ctx.photo?.available !== !!box.querySelector('[data-open="photo"]')) paint(); }, hide() {} }; // (it is offered only where the picture quality carries it)
      },
    },
  };
}
