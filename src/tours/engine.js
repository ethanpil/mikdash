// Runs the guided tours (index.js) and the moments (moments.js): goes to a stop's place and hour, turns to its view, and
// shows its card (title, text, sources, Back / Pause / Next / End). A stop moves on by itself after a time to read it and
// to look; looking round or walking holds the tour, "Go on" returns to the stop's view. Between stops: a short fade, or a
// walk (walk: true).
import { h, fill, setText } from '../ui/dom.js';
import { ico } from '../ui/console/icons.js';
import { t, L } from '../ui/i18n/index.js';
import { refName } from '../ui/refs.js';
import { parseCitation } from '../ui/sources.js';
import { addDays } from '../ui/format.js';
import { m2w, w2m } from '../core/units.js';
import { TOURS } from './index.js';
import { MOMENTS } from './moments.js';

const WORDS_S = 2.3, LOOK_S = 4, MIN_S = 9; // reading speed (words a second), time to look, the shortest stop
const STRAY_M = 2; // farther than this from the stop, going on takes a fade

export function createTours(app) {
  const { ctx } = app;
  let tour = null; // { def, stops, i, state: 'moving' | 'on' | 'held' | 'paused' | 'end', left, total, pose, back }
  let token = 0;
  let veil = 0; // the token of the last to draw the veil: whoever is superseded lifts it, unless another has taken it over
  const lift = (my) => { if (veil === my) app.fade(0, 300); };

  // ---------------- poses ----------------
  /** a point given as [X, Y, Z] site amot or { el, f } (a part of a building's box) → world, or null */
  function point(l) {
    if (Array.isArray(l)) return m2w(l[0], l[1], l[2] ?? 0);
    const b = l?.el ? (ctx.elOpt?.(l.el) || ctx.site?.elements?.[l.el])?.box : null;
    return b ? m2w(...[0, 1, 2].map((k) => b.min[k] + (b.max[k] - b.min[k]) * (l.f?.[k] ?? 0.5))) : null;
  }
  /** where to stand and what to look at: { target, look (world) | null, heading, pitch } */
  function poseOf(s) {
    const ev = s.event ? app.findEvent(s.event) : null;
    const target = s.at ? { at: s.at } : ev ? app.data.viewTarget(ev) : null;
    let look = s.look ? point(s.look) : null;
    if (!look && ev && s.heading == null) {
      const q = app.data.eventPos(ev);
      if (q) look = m2w(q[0], q[1], (Number.isFinite(q[2]) ? q[2] : target?.at?.[2] ?? 0) + 2.6);
    }
    return { target, look, heading: s.heading, pitch: s.pitch ?? 0 };
  }
  function lookOf(pose) {
    if (pose.look) { const q = app.travel.lookAtWorld(pose.look); if (q) return { heading: q.heading, pitch: Math.max(-28, Math.min(28, q.up ?? q.pitch)) }; }
    return pose.heading != null ? { heading: pose.heading, pitch: pose.pitch } : null;
  }
  function turn(pose, ms = 0) {
    const q = lookOf(pose);
    if (!q) return;
    if (ms) app.travel.turnTo(q.heading, q.pitch, ms); else ctx.player.setLook(q.heading, q.pitch);
  }
  /** the next date (today included) of the kind asked for: 'weekday' (Sunday to Thursday), 'shabbat', 'rosh-chodesh' */
  function toDay(kind) {
    const T = ctx.time;
    if (!T || !kind) return;
    if (kind === 'rosh-chodesh') { if (!T.occasions?.includes('rosh-chodesh')) { const d = T.nextOccasion?.('rosh-chodesh'); if (d) T.setDate(d); } return; }
    const ok = () => (kind === 'shabbat' ? T.dayType === 'shabbat' : T.dayType === 'weekday');
    for (let i = 0; i < 8 && !ok(); i++) T.setDate(addDays(T.dateString, 1));
  }
  /** be at a stop: under the veil, set the hour, stand, look */
  async function placeAt(s, { my }) {
    const P = ctx.player;
    const pose = poseOf(s);
    if (!pose.target) return null;
    veil = my;
    await app.fade(1, 260);
    if (my !== token) { lift(my); return null; }
    try { ctx.inspect?.show?.cancel?.(); } catch { /* none running */ }
    P.cancel?.();
    if (P.mode === 'fly') P.setMode('walk');
    const m = ctx.time.resolve(s.t);
    if (Number.isFinite(m)) ctx.time.set(m);
    P.teleport(pose.target);
    turn(pose);
    // let the figures of the new hour come up behind the veil
    await new Promise((r) => { setTimeout(r, 350); });
    if (my !== token) { lift(my); return null; }
    turn(pose);
    await app.fade(0, 420);
    return pose;
  }

  // ---------------- the card ----------------
  const count = h('p.mk-tour__n');
  const title = h('h2.mk-tour__t', { tabindex: '-1' });
  const text = h('p.mk-tour__p');
  const src = h('p.mk-tour__src');
  const bar = h('i');
  const prog = h('div.mk-tour__prog', { 'aria-hidden': 'true' }, bar);
  const bBack = h('button.mk-btn', { type: 'button', on: { click: () => step(-1) } }, ico('prev'), h('span', t('Back')));
  const pIco = h('span.mk-ib'), pTxt = h('span');
  const bPause = h('button.mk-btn', { type: 'button', on: { click: () => toggle() } }, pIco, pTxt);
  const nTxt = h('span', t('Next'));
  const bNext = h('button.mk-btn.mk-btn--primary', { type: 'button', on: { click: () => step(1) } }, nTxt, ico('next'));
  const bEnd = h('button.mk-panel__btn.mk-tour__end', { type: 'button', on: { click: () => end() } }, h('span', t('End tour')), ico('close'));
  const acts = h('div.mk-tour__acts', bBack, bPause, bNext);
  const el = h('section.mk-tour.mk-live', { hidden: true, 'aria-label': t('Guided tour') },
    h('div.mk-tour__head', count, bEnd), h('div.mk-tour__body', title, text, src), prog, acts);

  function paintState() {
    const st = tour?.state;
    const held = st === 'held' || st === 'paused';
    pIco.replaceChildren(ico(held ? 'play' : 'pause'));
    setText(pTxt, held ? t('Go on') : t('Pause'));
    el.dataset.state = st || '';
    bPause.disabled = st === 'moving';
  }
  const srcLine = (list) => [t('From: '), ...(list || []).flatMap((r, i) => {
    const n = refName(r), c = parseCitation(r);
    const at = n.foreign ? { lang: 'en', dir: 'ltr' } : {};
    return [i ? ' · ' : null, c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer', ...at }, n.text) : h('span', at, n.text)];
  })];
  function paintStop() {
    const s = tour.stops[tour.i], n = tour.stops.length;
    setText(count, `${L(tour.def.title)} · ${t('Stop {i} of {n}', { i: tour.i + 1, n }).replace(/ /g, '\u00a0')}`);
    setText(title, L(s.title));
    setText(text, L(s.text));
    fill(src, srcLine(s.sources));
    src.hidden = !s.sources?.length;
    bBack.hidden = tour.i === 0;
    setText(nTxt, tour.i === n - 1 ? t('Finish') : t('Next'));
    bar.style.transform = 'scaleX(0)';
    acts.replaceChildren(bBack, bPause, bNext);
    paintState();
    el.querySelector('.mk-tour__body').scrollTop = 0;
    app.shell?.updateFree();
  }
  function paintEnd() {
    setText(count, L(tour.def.title));
    setText(title, t('That was the tour'));
    setText(text, t('You are still in the Temple. Walk on from here, or take another tour.'));
    src.hidden = true;
    bar.style.transform = 'scaleX(1)';
    acts.replaceChildren(
      h('button.mk-btn', { type: 'button', on: { click: () => { end(); app.open('tours', { from: 'nav' }); } } }, h('span', t('Another tour'))),
      h('button.mk-btn.mk-btn--primary', { type: 'button', on: { click: () => end() } }, ico('walk'), h('span', t('Walk freely'))));
    paintState();
    app.shell?.updateFree();
    app.announce(`${title.textContent}. ${text.textContent}`);
    title.focus({ preventScroll: true });
  }
  const secondsFor = (s) => Math.max(MIN_S, s.stay || 0, L(s.text).split(/\s+/).length / WORDS_S + LOOK_S);

  // ---------------- running ----------------
  async function go(i, { walk = true } = {}) {
    const my = ++token;
    const s = tour.stops[i];
    tour.i = i;
    tour.state = 'moving';
    tour.walking = tour.touched = false;
    paintStop();
    app.announce(`${t('Stop {i} of {n}', { i: i + 1, n: tour.stops.length })}. ${L(s.title)}. ${L(s.text)}`);
    let pose = null;
    if (walk && s.walk && !app.reducedMotion()) {
      pose = poseOf(s);
      const m = ctx.time.resolve(s.t);
      if (Number.isFinite(m)) ctx.time.set(m);
      let ok = false;
      tour.walking = true;
      try { ok = await ctx.player.goTo(pose.target, { way: 'walk', pace: 1.6, label: { en: s.title.en } }); } catch { ok = false; }
      if (my !== token || !tour) return;
      tour.walking = false;
      if (ok) turn(pose, 900);
      else {
        // a hand on the controls stopped the walk: the tour waits where the visitor stands
        const p = ctx.player.position, q = m2w(...pose.target.at);
        if (Math.hypot(p.x - q.x, p.z - q.z) > STRAY_M && tour.touched) { tour.touched = false; tour.pose = pose; tour.total = tour.left = secondsFor(s); tour.state = 'held'; paintState(); return; }
        pose = await placeAt(s, { my });
      }
    } else pose = await placeAt(s, { my });
    if (my !== token || !tour) return;
    tour.pose = pose;
    tour.total = tour.left = secondsFor(s);
    tour.state = 'on';
    paintState();
  }
  function step(d) {
    if (!tour) return;
    if (tour.state === 'end') return;
    const i = tour.i + d;
    if (i >= tour.stops.length) { token++; tour.state = 'end'; paintEnd(); return; }
    if (i < 0) return;
    go(i, { walk: d > 0 });
  }
  /** pause, or go on: back to the stop's view if the visitor looked away or walked off */
  function toggle() {
    if (!tour) return;
    if (tour.state === 'on') { tour.state = 'paused'; paintState(); app.announce(t('Paused')); return; }
    if (tour.state !== 'held' && tour.state !== 'paused') return;
    const pose = tour.pose, at = pose?.target?.at;
    if (at) {
      const s = w2m(ctx.player.position);
      if (Math.hypot(s.X - at[0], s.Y - at[1]) * 0.48 > STRAY_M || ctx.player.mode === 'fly') { go(tour.i, { walk: false }); return; }
      turn(pose, 700);
    }
    tour.state = 'on';
    paintState();
  }
  async function start(id) {
    const def = TOURS.find((x) => x.id === id);
    if (!def) return false;
    app.close();
    app.welcomeOpen() && app.welcome.enter(null);
    let stops = null;
    try { stops = (await def.load()).default; } catch (e) { console.error('[tours] load', e); app.toast(t('The tour could not be loaded. Check the connection and try again.')); return false; }
    if (!tour) saved = { speed: ctx.time.speed, paused: ctx.time.paused };
    tour = { def, stops, i: 0, state: 'moving', left: 0, total: 1, pose: null };
    ctx.time.pause(false);
    ctx.time.setSpeed(1);
    toDay('weekday');
    el.hidden = false;
    app.root.classList.add('mk-touring');
    app.onTour?.(true);
    title.focus({ preventScroll: true });
    go(0, { walk: false });
    return true;
  }
  let saved = null;
  function end() {
    if (!tour) return;
    token++;
    tour = null;
    if (saved) { ctx.time.setSpeed(saved.speed); ctx.time.pause(saved.paused); saved = null; }
    ctx.player.cancel?.();
    app.fade(0, 200);
    el.hidden = true;
    app.root.classList.remove('mk-touring');
    app.onTour?.(false);
    app.announce(t('The tour has ended. You can walk freely.'));
  }
  // looking round or walking holds the tour (a tap alone does not)
  ctx.bus.on('player:intent', (e) => {
    if (!tour || !['look', 'move', 'fly'].includes(e?.kind)) return;
    if (tour.walking && e.kind !== 'look') { tour.touched = true; return; }
    if (tour.state === 'on') { tour.state = 'held'; paintState(); }
  });

  // ---------------- moments ----------------
  async function moment(id) {
    const m = MOMENTS.find((x) => x.id === id);
    if (!m) return false;
    end();
    app.close();
    const my = ++token;
    veil = my;
    await app.fade(1, 200);
    if (my !== token) { lift(my); return false; }
    toDay(m.day);
    ctx.time.pause(false);
    ctx.time.setSpeed(1);
    const pose = await placeAt(m, { my });
    if (pose) { app.announce(`${L(m.title)}. ${L(m.text)}`); app.toast(`${L(m.title)} · ${L(m.text)}`, 5000); }
    return !!pose;
  }

  let acc = 0;
  return {
    el, start, end, moment, step, toggle, placeAt: (s) => placeAt(s, { my: ++token }),
    get running() { return !!tour; },
    get state() { return tour ? { id: tour.def.id, i: tour.i, n: tour.stops.length, state: tour.state, left: tour.left } : null; },
    /** after a change of language: the same stop, said anew */
    resume(st) { if (st) start(st.id).then((ok) => { if (ok && st.i) go(st.i, { walk: false }); }); },
    tick(dt) {
      if (tour?.state !== 'on') return;
      tour.left -= dt;
      acc += dt;
      if (acc >= 0.1) { acc = 0; bar.style.transform = `scaleX(${Math.max(0, Math.min(1, 1 - tour.left / tour.total)).toFixed(3)})`; }
      if (tour.left <= 0) step(1);
    },
  };
}
