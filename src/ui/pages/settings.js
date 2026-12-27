// Settings, the everyday ones first: language, reading level, text size, colours; then moving and looking, what is
// shown, and, folded, the picture quality and the length of the amah. Sound and captions live on the Sound page. The
// quality and the amah shape the world when it is built: the page reloads where you stand and this page opens again.
import { h } from '../dom.js';
import { t, N } from '../i18n/index.js';
import { AMAH_STANDARDS, AMAH_KEY } from '../../core/units.js';
import { TIERS } from '../../core/quality.js';
import { reloadHere } from '../../core/resume.js';
import { createWidgets } from './widgets.js';
import { block, link } from './parts.js';

const LISTEN_KEYS = new Set(['volume', 'ambienceVolume', 'captions', 'musicStyle']);
/** every setting: its name and words that find it in the search */
const LABELS = {
  language: [N('Language'), ['english', 'hebrew', 'עברית', 'שפה']],
  level: [N('Reading level'), ['simple', 'scholar', 'plain', 'terms', 'sources']],
  textSize: [N('Text size'), ['font', 'large', 'bigger', 'zoom', 'accessibility']],
  theme: [N('Colours'), ['theme', 'dark', 'light', 'night', 'color']],
  contrast: [N('High contrast'), ['contrast', 'accessibility', 'sight']],
  reducedMotion: [N('Less motion'), ['motion', 'animation', 'accessibility', 'sickness', 'reduce']],
  travelWay: [N('Pace of going'), ['travel', 'walk', 'run', 'speed']],
  lookMode: [N('Looking round'), ['mouse', 'pointer lock', 'drag', 'look', 'camera']],
  joystick: [N('Thumb stick'), ['joystick', 'touch', 'walk']],
  mouseSensitivity: [N('Speed of turning'), ['mouse', 'sensitivity', 'look speed', 'touch']],
  invertY: [N('Turn up and down the other way'), ['invert', 'mouse', 'y axis']],
  fov: [N('Width of view'), ['fov', 'field of view', 'zoom', 'wide', 'angle']],
  headBob: [N('Sway while walking'), ['bob', 'sway', 'head bob', 'motion']],
  tourFold: [N('Fold a tour’s words away'), ['tour', 'card', 'caption', 'hide', 'minimise', 'small', 'view']],
  tourMapShow: [N('Map on a tour'), ['tour', 'map', 'inset']],
  walkMap: [N('Small map while walking'), ['map', 'walk', 'inset', 'phone']],
  labels: [N('Signs over what is happening'), ['markers', 'labels', 'tags', 'activity']],
  restrictedNotices: [N('Tell me who could enter'), ['restricted', 'access', 'notice', 'kohanim', 'priests']],
  aggadah: [N('Miracles and traditions'), ['aggadah', 'miracles', 'traditions', 'legends']],
  saver: [N('Save battery'), ['battery', 'power', 'saver', 'heat']],
  quality: [N('Picture quality'), ['quality', 'graphics', 'performance', 'low', 'high', 'ultra']],
  amah: [N('Length of the amah'), ['amah', 'cubit', 'measure', 'scale', 'naeh', 'chazon ish', 'feinstein']],
  volume: [N('Volume'), ['volume', 'sound', 'audio', 'loud']],
  ambienceVolume: [N('Background sounds'), ['background', 'ambience', 'birds', 'wind', 'crowd', 'people', 'noise']],
  captions: [N('Captions'), ['subtitles', 'captions', 'hearing']],
  musicStyle: [N('Music'), ['music', 'levites', 'song', 'instruments', 'shiltei hagiborim']],
};
const QUALITY = { auto: N('Automatic'), low: N('Low'), medium: N('Medium'), high: N('High'), ultra: N('Best') };

export function settingsSection(app) {
  const { ctx } = app;
  const S = ctx.settings;
  const valueText = (k) => { const v = S.get(k); return typeof v === 'boolean' ? (v ? t('On') : t('Off')) : ''; };
  const nameOf = (k) => (LABELS[k] ? t(LABELS[k][0]) : app.modules.t(S.defs[k]?.label) || k);
  // for the search: every setting, with its value where it is on or off
  app.settingDocs = () => [...Object.keys(LABELS), ...Object.entries(S.defs).filter(([, d]) => d.module).map(([k]) => k)]
    .map((k) => ({ id: `setting:${k}`, kind: 'setting', title: { en: LABELS[k]?.[0] || nameOf(k), he: nameOf(k) }, keywords: LABELS[k]?.[1] || [], subtitle: { en: valueText(k) } }));
  /** a switch for a search result's row */
  app.settingInline = (k) => {
    if (S.defs[k]?.type !== 'bool') return null;
    const b = h('button.mk-switch', { type: 'button', role: 'switch', 'aria-label': nameOf(k), 'aria-checked': S.get(k) ? 'true' : 'false' });
    b.addEventListener('click', (e) => { e.stopPropagation(); S.set(k, !S.get(k)); b.setAttribute('aria-checked', S.get(k) ? 'true' : 'false'); });
    return b;
  };
  /** open the page that holds a setting, at its control */
  app.openSetting = (k) => {
    const id = LISTEN_KEYS.has(k) || (S.defs[k]?.module && (S.defs[k].group || 'listen') === 'listen') ? 'listen' : 'settings';
    app.open(id, { from: 'nav', focus: false });
    requestAnimationFrame(() => {
      const row = app.root.querySelector(`.mk-view.is-current [data-setting="${CSS.escape(k)}"]`);
      if (!row) return;
      const fold = row.closest('details');
      if (fold) fold.open = true;
      row.scrollIntoView({ block: 'center', behavior: app.reducedMotion() ? 'auto' : 'smooth' });
      row.classList.add('is-focus');
      setTimeout(() => row.classList.remove('is-focus'), 1600);
      row.querySelector('button, input')?.focus({ preventScroll: true });
    });
  };

  return {
    id: 'settings', builtin: true,
    section: {
      id: 'settings', label: { en: 'Settings', he: 'הגדרות' }, icon: 'settings', order: 130, page: true, fullDetent: true,
      mount(el) {
        const w = createWidgets(app);
        const seg = (k, help, opts, o) => w.row(k, nameOf(k), help, w.seg(k, nameOf(k), opts, o), true);
        const sw = (k, help) => w.row(k, nameOf(k), help, w.toggle(k, nameOf(k)));
        const rng = (k, help, o) => w.row(k, nameOf(k), help, w.range(k, nameOf(k), o), true);
        function reload(key) {
          app.toast(t('One moment, building it again…'));
          try { sessionStorage.setItem('mikdash.resumeMenu', 'settings'); } catch { /* ignore */ }
          // the changed one is read from storage after the reload, so its URL parameter goes; the other stays (a shared
          // ?amah=chazonish link keeps its scale when the quality changes, a ?q= its tier when the amah does)
          reloadHere(ctx, { delay: 250, resume: true, edit: (q) => { q.delete(key === 'quality' ? 'q' : 'amah'); if (q.has('amah')) q.set('amah', AMAH_KEY); } });
        }
        // a ?q= link overrides the stored choice (core/quality.js resolveTier): show what runs, and let any other pick apply
        const qUrl = new URLSearchParams(location.search).get('q');
        const qCur = TIERS[qUrl] ? qUrl : S.get('quality');
        const modBox = h('div');
        el.append(
          block(t('Reading'),
            w.row('language', 'Language · שפה', null, w.seg('language', 'Language · שפה', [['en', 'English'], ['he', 'עברית']], { onPick: (v) => app.setLanguage(v) }), true),
            seg('level', t('Simple uses plain words. Scholar adds the Hebrew terms, the sources and the measures.'), [['simple', t('Simple')], ['scholar', t('Scholar')]], { onPick: (v) => app.setLevel(v) }),
            seg('textSize', null, [100, 115, 130, 150].map((n) => [n, `${n}%`])),
            seg('theme', t('Automatic follows the hour in the Temple: dark at night.'), [['light', t('Light')], ['dark', t('Dark')], ['auto', t('Automatic')]]),
            sw('contrast', null)),
          block(t('Moving and looking'),
            seg('travelWay', t('When you choose a place, or tap the ground'), [['walk', t('Walk')], ['run', t('Run')]]),
            seg('lookMode', app.coarse ? null : t('Drag with the mouse, or click once and just move it (Esc lets it go)'), [['drag', t('Drag')], ['lock', t('Move the mouse')]]),
            app.touch ? sw('joystick', t('The left thumb walks, the right thumb looks round. On by itself on a touch screen.')) : null,
            rng('mouseSensitivity', null, { min: 0.2, max: 3, step: 0.05, fmt: (v) => `${v.toFixed(2)}×` }),
            sw('invertY', null), sw('reducedMotion', t('Fewer animations, no sway')), sw('headBob', null)),
          block(t('What is shown'),
            sw('tourFold', t('Once there was time to read them, one line stays. A press on it brings them back.')),
            seg('tourMapShow', null, [['brief', t('On arriving')], ['stay', t('Always')], ['off', t('Never')]]),
            app.layout.isSheet || app.touch ? sw('walkMap', t('On a phone, outside a tour. A tap on it opens the map.')) : null,
            sw('labels', null), sw('restrictedNotices', t('A short line when you come where only some people were allowed')), sw('aggadah', t('Wonders the Sages tell of, shown softly and marked'))),
          h('details.mk-fold', h('summary', t('Picture and measures')),
            seg('quality', t('Automatic suits most devices. A change builds the scene again.'), Object.entries(QUALITY).map(([k, v]) => [k, t(v)]), { current: qCur, onPick: (v) => { if (v === qCur) return; S.set('quality', v); reload('quality'); } }),
            sw('saver', t('Fewer frames a second. Turns on by itself when the battery is low.')),
            rng('fov', null, { min: 40, max: 95, step: 1, fmt: (v) => `${Math.round(v)}°` }),
            seg('amah', t('The unit every measure is given in, now {n} cm. A change builds the scene again.', { n: Math.round(AMAH_STANDARDS[AMAH_KEY].meters * 1000) / 10 }),
              [['naeh', t('R’ Chaim Naeh')], ['feinstein', t('R’ Moshe Feinstein')], ['chazonish', t('Chazon Ish')]], { current: AMAH_KEY, onPick: (v) => { if (v === AMAH_KEY) return; S.set('amah', v); reload('amah'); } })),
          modBox,
          link('soundOn', t('Sound and captions'), null, () => app.open('listen', { from: 'nav' })),
          h('p.mk-p.mk-muted', t('Your choices are kept on this device only.')),
        );
        // module settings, by their group (not 'listen')
        function syncMods() {
          const by = new Map();
          for (const [k, d] of Object.entries(S.defs)) if (d.module && (d.group || 'listen') !== 'listen') by.set(d.group, [...(by.get(d.group) || []), w.moduleRow(k, d)]);
          modBox.replaceChildren(...[...by.entries()].map(([g, rows]) => block(g[0].toUpperCase() + g.slice(1), ...rows)));
        }
        app.modules.onChange(syncMods);
        syncMods();
        return { show() {}, hide() {} };
      },
    },
  };
}
