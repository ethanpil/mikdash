// How fast time runs, for whoever does not want to watch a long service at its own pace: 1×, 1.5×, 2×, 4×, 8×. One control in
// two places: beside the strip at the top (walking about), and on a tour's card. A button that says the speed of the moment;
// it opens a row with the choices. The keys < and > go one step slower or faster.
import { h, setText, listen } from '../dom.js';
import { ico } from '../console/icons.js';
import { t } from '../i18n/index.js';

export const RATES = [1, 1.5, 2, 4, 8];
export const rateText = (r) => `${+r.toFixed(2)}×`;

/** get(): the speed now (0: stopped), set(r): another (0 stops the clock). pause: offer a stop as well */
export function speedControl({ get, set, pause = false, cls = '' }) {
  const val = h('span.mk-speed__v', { dir: 'ltr' }), word = h('span.mk-speed__w', t('Speed'));
  const btn = h(`button.mk-speed${cls}`, { type: 'button', 'aria-expanded': 'false', on: { click: () => open(row.hidden) } }, ico('fwd'), word, val);
  const opts = [...(pause ? [0] : []), ...RATES].map((r) => h('button', {
    type: 'button', 'data-rate': r, 'aria-pressed': 'false', 'aria-label': r ? t('{n} times as fast', { n: r }) : t('Stop the clock'),
    on: { click: () => { set(r); paint(); open(false); btn.focus({ preventScroll: true }); } },
  }, r ? h('span', { dir: 'ltr' }, rateText(r)) : ico('pause')));
  const row = h('div.mk-seg.mk-speed__row', { hidden: true, role: 'group', 'aria-label': t('How fast time runs') }, opts);
  // (a press anywhere else puts the choices away)
  listen(document, 'pointerdown', (e) => { if (!row.hidden && !row.contains(e.target) && !btn.contains(e.target)) open(false); }, true);
  let last = null;
  function open(on) {
    row.hidden = !on;
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  function paint() {
    const r = get();
    if (r === last) return;
    last = r;
    setText(val, r ? rateText(r) : t('Stopped'));
    btn.classList.toggle('is-fast', r !== 1);
    btn.setAttribute('aria-label', r === 1 ? t('Speed: {n}', { n: rateText(r) }) : r ? t('Speed: {n} times', { n: +r.toFixed(2) }) : t('Speed: the clock is stopped'));
    for (const b of opts) b.setAttribute('aria-pressed', +b.dataset.rate === r ? 'true' : 'false');
  }
  paint();
  return { btn, row, paint, open, get isOpen() { return !row.hidden; } };
}
/** the next step up (1) or down (-1) from r */
export const stepRate = (r, d) => (d > 0 ? RATES.find((x) => x > r) ?? r /* (or faster still, by the exact-time page) */ : [...RATES].reverse().find((x) => x < r) ?? RATES[0]);
