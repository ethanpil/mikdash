// Pieces the panels share: a large list row that leads somewhere, a group of them, a titled block, a picture.
import { h } from '../dom.js';
import { ico } from '../console/icons.js';
import { PICTURES } from '../../data/pictures.js';

/** a row that opens something: icon, title, one line under it, a chevron. props: extra attributes */
export const link = (icon, title, sub, run, props = null) => h('button.mk-link', { type: 'button', ...props, on: { click: run } },
  icon ? h('span.mk-link__ico', typeof icon === 'string' ? ico(icon) : icon) : null,
  h('span.mk-link__txt', h('span.mk-link__t', title), sub ? h('span.mk-link__s', sub) : null), h('span.mk-link__go', ico('next')));
export const links = (...rows) => h('div.mk-links', rows);
export const block = (title, ...c) => h('section.mk-sec', title ? h('h3.mk-h', title) : null, ...c);

/** the picture of a place, a tour or a moment (rendered from this very scene, tools/bake/ui-pictures.mjs), or null */
export function picture(id, cls = '') {
  if (!PICTURES.has(id)) return null;
  const img = h('img.mk-pic', { src: `${import.meta.env.BASE_URL}assets/ui/${id}.webp`, alt: '', loading: 'lazy', decoding: 'async', width: 640, height: 360 });
  if (cls) img.classList.add(cls);
  img.addEventListener('error', () => img.remove());
  return img;
}
