// More: the switches wanted most (sound, full screen, language), then search, learning, sound, settings, help and the credits,
// each a page, and the sections modules add.
import { h, listen } from '../dom.js';
import { t, L, getLang } from '../i18n/index.js';
import { ico } from '../console/icons.js';
import { soundOn, soundToggle } from '../shell/sound.js';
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
        const quick = (label, icon, run, cls = '') => h(`button.mk-quick${cls}`, { type: 'button', on: { click: run } }, h('span.mk-ib', ico(icon)), h('span', label));
        const snd = quick('', 'soundOn', () => { soundToggle(ctx); paintQuick(); }, '.mk-quick--snd');
        const full = document.fullscreenEnabled ? quick('', 'full', () => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); }) : null;
        const lang = quick(getLang() === 'he' ? 'English' : 'עברית', 'word', () => app.setLanguage(getLang() === 'he' ? 'en' : 'he'));
        lang.lang = getLang() === 'he' ? 'en' : 'he';
        const paintQuick = () => {
          const on = soundOn(ctx);
          snd.firstChild.replaceChildren(ico(on ? 'soundOn' : 'soundOff'));
          snd.lastChild.textContent = on ? t('Sound is on') : t('Sound is off');
          if (full) full.lastChild.textContent = document.fullscreenElement ? t('Leave full screen') : t('Full screen');
        };
        listen(document, 'fullscreenchange', paintQuick);
        el.append(h('div.mk-quicks', snd, full, lang), box);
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
        return { show() { paintQuick(); if (!!ctx.photo?.available !== !!box.querySelector('[data-open="photo"]')) paint(); }, hide() {} }; // (it is offered only where the picture quality carries it)
      },
    },
  };
}
