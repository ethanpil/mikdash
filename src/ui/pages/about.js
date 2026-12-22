// About and credits: what this is, what it follows, the software, the typeface and the licences.
import { h } from '../dom.js';
import { t, enProps } from '../i18n/index.js';
import { logo } from '../shell/logo.js';
import { block, link, links } from './parts.js';

/** the licence texts of the bundled code, as vite.config.js build.license emits them beside the page */
export const LICENSES_URL = 'third-party-licenses.md';
/** the typeface's own licence file, copied beside it (public/fonts) */
export const FONT_LICENSE_URL = 'fonts/Assistant-OFL.txt';
export const CREDITS = [
  ['three.js', 'https://threejs.org/', 'MIT'],
  ['three-mesh-bvh', 'https://github.com/gkjohnson/three-mesh-bvh', 'MIT'],
  ['postprocessing', 'https://github.com/pmndrs/postprocessing', 'Zlib'],
  // as README: n8ao's package.json says ISC, the LICENSE file it ships is CC0 1.0
  ['N8AO', 'https://github.com/N8python/n8ao', 'ISC; its LICENSE file is CC0 1.0'],
];
const ext = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

export function aboutSection(app) {
  return {
    id: 'about', builtin: true,
    section: {
      id: 'about', label: { en: 'About and credits', he: 'אודות וקרדיטים' }, icon: 'about', order: 150, page: true, fullDetent: true,
      mount(el) {
        el.append(
          h('div.mk-brand', logo(), h('div', h('p.mk-brand__n', { lang: 'en', dir: 'ltr' }, 'Mikdash'), h('p.mk-brand__he', { lang: 'he', dir: 'rtl' }, 'מקדש'))),
          h('p.mk-p.mk-p--lead', t('A walk through the Second Temple in its last years, built from the words of the Mishnah, the Talmud, the Rambam and the classic commentators.')),
          h('p.mk-p', t('Where the books are silent, for example on faces, tunes or the minute of the clock, the scene fills in modestly and says so.')),
          h('p.mk-p', t('Faces are never of real people. A figure is a role: a priest of the morning watch, a Levite at the gate.')),
          links(link('learn', t('How this was made'), t('Which books it follows'), () => app.open('learn', { section: 'method', from: 'nav' }))),
          block(t('Credits'),
            h('ul.mk-list', enProps(), CREDITS.map(([name, href, lic]) => h('li', ext(href, name), ` (${lic})`)),
              h('li', 'Typeface: ', ext('https://github.com/hafontia/Assistant', 'Assistant'), ', ', h('a', { href: FONT_LICENSE_URL, target: '_blank', rel: 'noopener' }, 'SIL Open Font License 1.1')),
              h('li', 'Background sounds: public-domain field recordings from ', ext('https://archive.org/details/radio-aporee-maps', 'Radio Aporee'), ' and others (listed in docs/ASSETS.md)'),
              h('li', 'Scans of stone and soil: ', ext('https://ambientcg.com/', 'ambientCG'), ', ', ext('https://polyhaven.com/', 'Poly Haven'), ' (CC0 1.0)'),
              h('li', 'Source texts open on ', ext('https://www.sefaria.org/', 'Sefaria')),
              h('li', h('a', { href: LICENSES_URL, target: '_blank', rel: 'noopener' }, 'The full licence texts')))));
        return { show() {}, hide() {} };
      },
    },
  };
}
