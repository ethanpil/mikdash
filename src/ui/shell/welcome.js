// The first screen: over a daylight picture of the Temple (the one behind the loading bar, index.html), one line on what
// this is and three doors — take a tour, walk freely, pick a moment — with the language and the sound. It opens on every
// visit but a reload that resumes where you were, and from the search ("The first screen again"). A door opens on to the
// live scene: the picture fades into it, with the list of tours or of moments open where one of those was pressed. Walking freely starts where the
// scene stands: at the outer steps, slightly before dawn.
import { h, setText } from '../dom.js';
import { ico } from '../console/icons.js';
import { t, getLang } from '../i18n/index.js';
import { TOURS } from '../../tours/index.js';
import { logo } from './logo.js';
import { soundOn, soundToggle } from './sound.js';

export function createWelcome(app) {
  const { ctx } = app;
  let open = false;
  const still = h('div.mk-still', { 'aria-hidden': 'true', hidden: true }, document.querySelector('#boot picture')?.cloneNode(true) || null);
  let fading = null;
  /** the picture gives way to the live scene */
  function reveal() {
    if (still.hidden) return;
    const done = () => { still.hidden = true; fading = null; };
    fading = app.reducedMotion() ? null : still.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-in-out' });
    if (fading) fading.onfinish = done; else done();
  }

  const door = (cls, icon, title, text, run) => h(`button.mk-door${cls}`, { type: 'button', on: { click: (e) => { enter(e); run(); } } },
    h('span.mk-door__ico', ico(icon)), h('span.mk-door__t', title), h('span.mk-door__s', text));
  const tour = door('.mk-door--main', 'show', t('Take a tour'), t('Choose from {n}: a day, Shabbat, the festivals', { n: TOURS.length }), () => app.open('tours', { from: 'nav' }));
  const walk = door('', 'walk', t('Walk freely'), t('Start at the outer steps, just before dawn'), () => app.tellHow());
  const moment = door('', 'time', t('Pick a moment'), t('Every service of the day and the year'), () => app.open('moments', { from: 'nav' }));

  const langs = h('div.mk-seg', { role: 'group', 'aria-label': `${t('Language')} · Language · שפה` },
    [['en', 'English'], ['he', 'עברית']].map(([id, label]) => h('button', { type: 'button', lang: id, 'aria-pressed': getLang() === id ? 'true' : 'false', on: { click: () => app.setLanguage(id) } }, label)));
  const sndIco = h('span.mk-ib'), sndTxt = h('span');
  const snd = h('button.mk-btn.mk-welcome__snd', { type: 'button', on: { click: () => { soundToggle(ctx); paint(); } } }, sndIco, sndTxt);
  function paint() {
    const on = soundOn(ctx);
    sndIco.replaceChildren(ico(on ? 'soundOn' : 'soundOff'));
    setText(sndTxt, on ? t('Sound is on') : t('Sound is off'));
    snd.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  paint();
  const el = h('section.mk-welcome', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mk-welcome-title', 'aria-describedby': 'mk-welcome-text', hidden: true },
    h('div.mk-welcome__card',
      logo('mk-welcome__logo'),
      h('h1.mk-welcome__title', { id: 'mk-welcome-title' }, t('The Second Temple')),
      h('p.mk-welcome__text', { id: 'mk-welcome-text' }, t('A full simulation of the Second Temple Era based on traditional Jewish sources.')),
      h('div.mk-welcome__doors', tour, walk, moment),
      h('div.mk-welcome__foot', langs, snd)));

  function show(quick = false) {
    open = true;
    paint();
    app.root.classList.add('mk-intro-open');
    if (fading) { fading.onfinish = null; fading.cancel(); fading = null; }
    still.hidden = !still.firstChild;
    el.hidden = false;
    el.classList.toggle('is-in', !quick);
    app.applyInput?.();
    requestAnimationFrame(() => tour.focus({ preventScroll: true }));
  }
  function enter(e) {
    if (!open) return;
    open = false;
    el.hidden = true;
    reveal();
    app.root.classList.remove('mk-intro-open');
    // a browser starts sound only inside a real click or tap
    if (e?.isTrusted && soundOn(ctx)) { try { if (ctx.audio?.unlock) ctx.audio.unlock()?.catch?.(() => {}); else ctx.bus.emit('audio:unlock'); } catch { /* ignore */ } }
    try { localStorage.setItem('mikdash.seen', '1'); } catch { /* ignore */ }
    if (el.contains(document.activeElement)) document.activeElement.blur();
    app.applyInput?.();
    app.onWelcomeClosed?.();
  }
  return { el, still, dispose() {}, get open() { return open; }, show, enter };
}
