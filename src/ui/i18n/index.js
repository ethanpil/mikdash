// The interface's languages. The key of a string is its English text: t('Walk there') is "Walk there" in English and
// the Hebrew of src/ui/i18n/he.js in Hebrew. {name} parts are filled from vars. English needs no file of its own, so a
// string can never be missing; `node src/ui/dev/i18ntest.mjs` checks that every string used has its Hebrew.
// Data (places, rites, roles) carries its own { en, he }: L() reads it, and Lx() marks what has no Hebrew as English.
import { h } from '../dom.js';

let lang = 'en';
let dict = null;

/** set the language ('en' | 'he') and load its dictionary; resolves when t() speaks it */
export async function setLang(l) {
  const next = l === 'he' ? 'he' : 'en';
  if (next === 'he' && !dict) dict = (await import('./he.js')).HE;
  lang = next;
  return lang;
}
export const getLang = () => lang;
export const isHe = () => lang === 'he';
export const dir = () => (lang === 'he' ? 'rtl' : 'ltr');

const put = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : s);
/** the string in the current language */
export function t(s, vars) {
  const v = lang === 'he' ? dict?.[s] : null;
  return put(v ?? s, vars);
}
/** one or many: tn(3, '{n} person', '{n} people') */
export const tn = (n, one, many, vars) => t(n === 1 ? one : many, { n, ...vars });
/** marks a string that is translated later, where it is shown (tables of labels) */
export const N = (s) => s;

/** a data text { en, he } | string in the current language (English when it has no Hebrew) */
export function L(o) {
  if (o == null) return '';
  if (typeof o === 'string') return o;
  return (lang === 'he' ? (o.he || o.en) : (o.en || o.he)) ?? '';
}
/** the same as an element that says which language it is in, when that is not the interface's */
export function Lx(o, tag = 'span', props = null) {
  const text = L(o);
  const foreign = lang === 'he' && text && !(typeof o === 'object' && o.he);
  return h(tag, foreign ? { lang: 'en', dir: 'ltr', ...props } : (props || {}), text);
}
/** props that mark English prose inside a Hebrew page */
export const enProps = () => (lang === 'he' ? { lang: 'en', dir: 'ltr' } : {});
