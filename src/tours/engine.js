// Runs the guided tours (index.js) and the moments (moments.js): goes to a stop's day, place and hour, turns to its view,
// and shows its card (the map, title, hour, text, sources, Back / Pause / Walk there / Next / End). A stop moves on by
// itself after a time to read it and to look (the card counts it down, and the switch beside it stops that); looking round or walking holds the tour, "Go on" returns to the stop's view.
// Between stops: a short fade, or on foot, when there is a way and the visitor asks for it (or the stop says walk: true).
// The clock on a walk: it starts a walk's time before the stop's hour and keeps step with what is left of the way, so that
// the stop's clock stands at stop.t when the visitor arrives (docs/decisions/tours-2.md).
import { h, fill, setText } from '../ui/dom.js';
import { ico } from '../ui/console/icons.js';
import { t, L } from '../ui/i18n/index.js';
import { refName } from '../ui/refs.js';
import { parseCitation } from '../ui/sources.js';
import { placeName } from '../ui/plain.js';
import { createInset } from '../ui/map/inset.js';
import { m2w, w2m, AMAH } from '../core/units.js';
import { zoneAtSite } from '../data/site.js';
import { hourLine } from './hours.js';
import { daysFor } from './days.js';
import { settle } from './find.js';
import { createDrone } from './drone.js';
import { TOURS } from './index.js';
import { MOMENTS } from './moments.js';
import { speedControl } from '../ui/shell/speed.js';
import { soundOn, soundToggle } from '../ui/shell/sound.js';
import { createCardMoves } from './cardmoves.js';

const WORDS_S = 2.3, LOOK_S = 4, MIN_S = 9; // reading speed (words a second), time to look, the shortest stop
const STRAY_M = 2; // farther than this from the stop, going on takes a fade
const WALK_MIN = 3, WALK_MAX = 1600; // metres: nearer there is nothing to walk, farther no one would
const MPS = 1.4; // the player's walk
/** a long way is walked more briskly from the start: metres up to → pace */
const PACE = [[50, 1.1], [130, 1.6], [300, 2.4], [Infinity, 3.5]], FASTER = 1.8, PACE_MAX = 8;
const SEE_MAP = 5; // seconds the map stays once the stop is reached and it has begun to zoom in, when it is only shown briefly
const FOLD_WALK = 5; // seconds the words of a walk stay up
const SEE_ALL = 1.4, SEE_ALL_SAME = 0.4; // seconds with the whole Mount on the map once the stop is reached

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
  /** the kind of day a stop is shown on */
  let settled = null; // the stop with the minute and view of its action (find.js)
  const kindOf = (s) => s.day || tour?.def.day || 'weekday';
  /** a stop as it will be found, where its day is the one that is shown already (else as it is written) */
  const asToday = (s) => { const d = tour?.days.of.get(kindOf(s)); return !d || d === ctx.time.dateString ? settle(ctx, s) : s; };
  function toDate(date) { if (date && date !== ctx.time.dateString) ctx.time.setDate(date); }

  /** the scenes of a festival are fetched on its date: wait for them behind the veil (8 s at most) */
  const scenes = () => Promise.race([ctx.schedule?.runtime?.loads, new Promise((r) => { setTimeout(r, 8000); })]);

  /** be at a stop: under the veil, set the hour, stand, look */
  async function placeAt(s, { my, date = null }) {
    const P = ctx.player;
    if (!poseOf(s).target) return null;
    veil = my;
    await app.fade(1, 260);
    if (my !== token) { lift(my); return null; }
    try { ctx.inspect?.show?.cancel?.(); } catch { /* none running */ }
    P.cancel?.();
    land(); // (behind the veil: the camera goes on following until it is down)
    if (P.mode === 'fly') P.setMode('walk');
    toDate(date); // (first: the hour is counted from that day's sunrise, and the action is that day's)
    await scenes();
    if (my !== token) { lift(my); return null; }
    const now = settle(ctx, s), pose = poseOf(now), m = ctx.time.resolve(now.t);
    settled = now;
    if (Number.isFinite(m)) ctx.time.set(m);
    P.teleport(pose.target);
    turn(pose);
    // let the figures of the new hour come up behind the veil
    await new Promise((r) => { setTimeout(r, 350); });
    if (my !== token) { lift(my); return null; }
    turn(pose);
    if (tour) findWay();
    // (the drone takes off behind the veil, so that nobody is stood on the ground first and then thrown into the air)
    if (tour && drone && S.get('tourDrone')) {
      tour.pose = pose;
      await takeOff(s, now);
      if (my !== token) { lift(my); return null; }
    }
    await app.fade(0, 420);
    return pose;
  }

  // ---------------- the map ----------------
  const S = ctx.settings;
  // the map: in the upper corner, away from the words. It comes on the way and on arriving, then goes; or stays, or never
  // comes, as the visitor has it (tourMapShow). Made large it stays until it is made small again.
  let mapBig = false, mapFor = 0, mapOn = null, mapGone = 0;
  const map = createInset(app, { onTap: () => growMap() });
  const mapIco = h('span.mk-ib');
  const bSize = h('button.mk-tmap__size', { type: 'button', on: { click: () => growMap() } }, mapIco);
  const bMap = h('button.mk-tool.mk-tour__map', { type: 'button', on: { click: () => keepMap() } }, ico('map'), h('span.mk-tool__t', t('Map')));
  bMap.title = t('Keep the map in view. Without this it shows only on the way and on arriving.');
  const drone = createDrone(app);
  const toggleDrone = () => { if (!drone || !tour || tour.state === 'end') return; S.set('tourDrone', !S.get('tourDrone')); own = false; settleDrone(); };
  const bDrone = h('button.mk-btn.mk-tour__drone', { type: 'button', hidden: !drone, on: { click: toggleDrone } }, ico('drone'), h('span', t('Drone view')));
  bDrone.title = t('Follow the action from the air. The wheel or two fingers bring you nearer.');
  let flying = false;   // the drone has the camera
  let flew = false;
  let aloft = false;    // it brought the visitor up, and he has not been down since (he may have taken the view over from it)
  let own = false;      // he came down by himself at this stop (F, or the pad's button)
  let turning = false;  // on the way up or down behind the veil
  const inAir = () => flying || (aloft && ctx.player.mode === 'fly');
  /** the drone's first picture of a stop: soon, or without waiting for it any longer */
  const takeOff = (s, now) => { flying = aloft = true; return Promise.race([drone.start(s, now, { veiled: true }), new Promise((r) => { setTimeout(r, 2500); })]); };
  /** take the view back from the drone, at once: the visitor stands at the stop again (whoever calls it veils it, or moves him) */
  function land() {
    bDrone.setAttribute('aria-pressed', S.get('tourDrone') ? 'true' : 'false');
    if (!drone || !inAir()) return;
    flying = aloft = false;
    drone.stop();
    if (ctx.player.mode === 'fly') ctx.player.setMode('walk');
    if (tour?.pose?.target) { ctx.player.teleport(tour.pose.target); turn(tour.pose); }
  }
  const wanted = () => S.get('tourDrone') && !own && tour?.state !== 'end';
  /**
   * At a stop: into the air or back to one's feet, as the button says, behind a short veil. Only one of these runs at a time;
   * at its end it looks again, so that a second press (or a new stop) in the meantime is not lost.
   */
  async function settleDrone() {
    bDrone.setAttribute('aria-pressed', S.get('tourDrone') ? 'true' : 'false');
    if (!drone || turning) return;
    turning = true;
    try {
      for (;;) {
        if (!tour?.pose || !['on', 'paused', 'held', 'end'].includes(tour.state)) return;
        const my = token, on = wanted();
        if (on ? flying : !flying && ctx.player.mode !== 'fly') return;
        veil = my;
        await app.fade(1, 160);
        if (my === token && tour) {
          if (tour.state === 'held' && !own) { tour.state = 'on'; paintState(); }
          // (back on his feet first: the drone starts from where the stop is looked at, wherever he has strayed)
          flying = true;
          land();
          if (on && wanted()) await takeOff(tour.stops[tour.i], settled);
        }
        if (my !== token) lift(my);
        else { await app.fade(0, 300); if (wanted() === on) return; }
      }
    } finally { turning = false; }
  }
  /** the visitor left the flight by the walk key (F, or the pad's button): down at the stop, not out of the sky */
  function leftFlight() {
    if (!drone) return;
    if (aloft && !flying && ctx.player.mode !== 'fly') aloft = false;
    if (!flying || turning || ctx.player.mode === 'fly') return;
    if (ctx.player.mode !== 'walk') { flying = aloft = false; drone.stop(); return; } // (a way he chose on the map takes him along)
    ctx.player.setMode('fly'); // (until the veil is up)
    own = true;
    if (tour.state === 'on') { tour.state = 'held'; paintState(); }
    settleDrone();
  }
  const mapBox = h('div.mk-tour__mapbox.mk-live', { role: 'group', 'aria-label': t('Map: where you are'), hidden: true }, map.el, bSize);
  const growMap = () => { mapBig = !mapBig; mapFor = SEE_MAP; paintMap(); shape(); };
  function keepMap() { S.set('tourMapShow', S.get('tourMapShow') === 'stay' ? 'brief' : 'stay'); mapBig = false; mapFor = 0; paintMap(); }
  function paintMap() {
    const v = S.get('tourMapShow'), st = tour?.state;
    const on = !!tour && (mapBig || v === 'stay' || (v === 'brief' && (mapFor > 0 || ['moving', 'walking', 'stray'].includes(st)))) && st !== 'end';
    bMap.setAttribute('aria-pressed', v === 'stay' ? 'true' : 'false');
    const size = on && mapBig ? 'large' : 'small';
    if (on === mapOn && mapBox.dataset.size === size) return;
    mapOn = on;
    mapBox.dataset.size = size;
    mapIco.replaceChildren(ico(mapBig ? 'shrink' : 'grow'));
    bSize.setAttribute('aria-label', mapBig ? t('Smaller map') : t('Larger map'));
    bSize.title = bSize.getAttribute('aria-label');
    clearTimeout(mapGone);
    if (on) { mapBox.hidden = false; mapBox.classList.remove('is-away'); map.show(); } else {
      mapBox.classList.add('is-away'); // (it fades, then it is gone)
      mapGone = setTimeout(() => { mapBox.hidden = true; map.hide(); }, tour ? 420 : 0);
    }
    app.shell?.updateFree();
  }
  /** a stop's place for the map: { X, Y, look, zone, name } */
  function placeOf(pose) {
    const at = pose?.target?.at;
    if (!at) return null;
    const y = Number.isFinite(at[2]) ? at[2] : (ctx.player.floorAtSite?.(at[0], at[1]) ?? 0) / AMAH;
    let zone = null;
    try { zone = zoneAtSite(at[0], at[1], y + 0.4); } catch { /* a place without a name */ }
    const q = pose.look ? w2m(pose.look) : null;
    return { X: at[0], Y: at[1], look: q && [q.X, q.Y], zone, name: zone ? placeName(app, zone) : '' };
  }
  let goal = null;
  /** the whole Mount with the coming stop marked. Returns how long it stays once the stop is reached */
  function showPlace(s, first) {
    const g = placeOf(poseOf(asToday(s))), was = first ? null : goal;
    goal = g;
    if (!g) return 0;
    map.overview(g, { first: !was });
    return was && was.zone === g.zone && Math.hypot(was.X - g.X, was.Y - g.Y) < 40 ? SEE_ALL_SAME : SEE_ALL;
  }

  // ---------------- the card ----------------
  // The card is a caption: the title, the hour and the words over one row of buttons, dark glass that the view shows through.
  // Read, it folds into one line (folded) until the next stop; "More" opens the rest (tools, sources, all stops, End).
  let mini = !!S.get('tourMini'), rate = 1; // the card is one line; how fast time runs
  let folded = false, more = false, upFor = 0, held = false; // folded by itself; the rest is open; seconds the words were up; opened by hand at this stop
  const cName = h('span.mk-tour__name'), cStop = h('span.mk-tour__stop'), cDown = ico('down');
  const count = h('button.mk-tour__n', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'mk-tour-stops', on: { click: () => showStops(stopsBox.hidden) } }, cName, h('span.mk-tour__n2', cStop, cDown));
  const stopsBox = h('ol.mk-tour__stops', { id: 'mk-tour-stops', hidden: true });
  const title = h('h2.mk-tour__t', { tabindex: '-1' });
  const hour = h('p.mk-tour__h', { title: t('The hours of the day are counted from sunrise to sunset. In brackets: when that is today in Jerusalem.') });
  const text = h('p.mk-tour__p');
  const src = h('p.mk-tour__src');
  const bar = h('i');
  const prog = h('div.mk-tour__prog', { 'aria-hidden': 'true' }, bar);
  const btn = (icon, label, run, cls = '') => h(`button.mk-btn${cls}`, { type: 'button', on: { click: run } }, icon ? ico(icon) : null, h('span', label));
  const bBack = btn('prev', t('Back'), () => step(-1));
  const pIco = h('span.mk-ib'), pTxt = h('span');
  const bPause = h('button.mk-btn', { type: 'button', on: { click: () => toggle() } }, pIco, pTxt);
  const bWalk = btn('walk', t('Walk there'), () => { S.set('tourWay', 'walk'); step(1, true); }, '.mk-tour__walk');
  const nTxt = h('span', t('Next')), nLeft = h('span.mk-tour__in', { 'aria-hidden': 'true' });
  const bNext = h('button.mk-btn.mk-tour__next', { type: 'button', on: { click: () => { S.set('tourWay', 'auto'); step(1, false); } } }, h('span.mk-tour__nt', nTxt, ' ', nLeft), ico('next'));
  const bStop = btn('stop', t('Stop here'), () => halt());
  const bFast = btn('fwd', t('Faster'), () => faster());
  const bOn = btn('walk', t('Walk on'), () => go(tour.i, { walk: true }), '.mk-btn--primary');
  const bThere = btn('skip', t('Go straight there'), () => go(tour.i, { walk: false }), '.mk-tour__there');
  const bEnd = h('button.mk-panel__btn.mk-tour__end', { type: 'button', 'aria-label': t('End tour'), title: t('End tour'), on: { click: () => end() } }, h('span', t('End tour')), ico('close'));
  const round = (cls, icon, label, run) => h(`button.mk-round${cls}`, { type: 'button', 'aria-label': label, title: label, on: { click: run } }, ico(icon));
  const bMini = round('.mk-tour__min', 'down', t('Make this small'), () => setMini(true));
  const moreIco = h('span.mk-ib'), moreTxt = h('span');
  const bMore = h('button.mk-btn.mk-tour__more', { type: 'button', on: { click: () => setMore(!more) } }, moreIco, moreTxt);
  // (a narrow phone has the countdown on Next and the switch among the tools)
  const tAuto = h('button.mk-tool.mk-tour__tauto', { type: 'button', on: { click: () => setAuto(!tour?.auto) } }, ico('auto'), h('span.mk-tool__t', t('Auto-play')));
  // the row of tools: how it is seen, how fast, the map, the sound
  const speed = speedControl({ get: () => rate, set: (r) => app.setRate(r), cls: '.mk-tool.mk-tour__speed' });
  const sIco = h('span.mk-ib'), bSound = h('button.mk-tool.mk-tour__sound', { type: 'button', on: { click: () => { soundToggle(ctx); paintSound(); } } }, sIco, h('span.mk-tool__t', t('Sound')));
  let soundWas = null;
  function paintSound() { const on = soundOn(ctx); if (on === soundWas) return; soundWas = on; sIco.replaceChildren(ico(on ? 'soundOn' : 'soundOff')); bSound.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  paintSound();
  const tools = h('div.mk-tour__tools', { role: 'group', 'aria-label': t('How to watch') }, speed.btn, tAuto, bMap, bSound);
  // when it goes on by itself: a countdown, and a switch
  const left = h('span.mk-tour__left', { 'aria-hidden': 'true' });
  const bAuto = h('button.mk-switch.mk-tour__auto', { type: 'button', role: 'switch', 'aria-label': t('Go on by itself'), on: { click: () => setAuto(!tour?.auto) } });
  const goesOn = h('div.mk-tour__goes', left, h('span.mk-tour__autot', { 'aria-hidden': 'true' }, t('Go on by itself')), bAuto);
  // the card made small: one line, with what is needed to watch
  const mTitle = h('span.mk-tour__mt'), mLeft = h('span.mk-tour__ml'), mIco = h('span.mk-ib');
  const mPause = h('button.mk-round', { type: 'button', on: { click: () => toggle() } }, mIco);
  const mNext = round('', 'next', t('Next'), () => step(1));
  const mFull = round('.mk-tour__full', 'up', t('Make this large again'), () => setMini(false));
  const miniBar = h('div.mk-tour__mini', { tabindex: '-1' }, mPause, h('button.mk-tour__mb', { type: 'button', on: { click: () => setMini(false) } }, mTitle, mLeft), mNext, mFull);
  const acts = h('div.mk-tour__acts');
  // (nothing on the card uses the arrow keys: they go on walking)
  const el = h('section.mk-tour.mk-live', { hidden: true, 'aria-label': t('Guided tour'), 'data-arrows': 'walk' },
    miniBar, h('div.mk-tour__head', h('span.mk-tour__grip', { 'aria-hidden': 'true' }), h('div.mk-tour__top', count, title, hour), h('span.mk-tour__headb', bMini, bEnd)),
    h('div.mk-tour__body', text, src), stopsBox, prog, goesOn, tools, speed.row, acts);
  // moved by its head in a wide window; on a phone a stroke down makes it small, and up large again
  el.classList.toggle('is-scholar', S.get('level') === 'scholar'); // (the sources always in sight)
  const moves = createCardMoves(app, el, { mini: () => mini, setMini: (v) => setMini(v), enabled: () => tour?.state !== 'end' });
  /** by the visitor's hand: one line at every stop (remembered), or the words, which then stay up at this stop */
  function setMini(on) { S.set('tourMini', on); folded = false; held = !on; upFor = 0; if (!on && lowWide()) mapBig = false; shape(); }
  /** a phone held sideways: no room for a large map and the words too */
  const lowWide = () => app.layout.mode === 'sheet-landscape';
  /** how the card stands now (the keyboard's place is kept on it) */
  function shape() {
    const on = tour?.state !== 'end' && (folded || !!S.get('tourMini') || (mapBig && lowWide()));
    if (on) { more = false; showStops(false); speed.open(false); }
    el.classList.toggle('is-more', more);
    bMore.setAttribute('aria-expanded', more ? 'true' : 'false');
    setText(moreTxt, more ? t('Less') : t('More'));
    moreIco.replaceChildren(ico(more ? 'down' : 'dots'));
    if (on !== mini || !el.dataset.up) {
      const had = el.contains(document.activeElement);
      mini = on;
      el.dataset.up = '1';
      el.classList.toggle('is-mini', on);
      if (had) (on ? miniBar : title).focus({ preventScroll: true });
      if (tour) paintGoes();
    }
    moves.clamp();
    paintMap();
    app.shell?.updateFree();
    app.updateCaptionGap?.();
  }
  function setMore(on) { more = on; if (!on) { showStops(false); speed.open(false); } upFor = 0; shape(); }
  /** the words come up again (a new stop, or something to choose) */
  function unfold() { folded = held = false; upFor = 0; shape(); }
  /** read, and nobody is at it: the words fold away and leave the view */
  function mayFold(dt) {
    const st = tour.state;
    if (mini || more || held || !S.get('tourFold') || !stopsBox.hidden || !['on', 'held', 'walking'].includes(st)) return;
    if (el.matches(':hover') && !app.coarse || acts.matches(':focus-within') && acts.querySelector(':focus-visible')) return; // (a mouse or the keyboard is on it)
    upFor += dt * (st === 'walking' ? 1 : Math.min(rate, 2));
    if (upFor < (st === 'walking' ? FOLD_WALK : tour.read - 1.5)) return;
    if (st === 'on' && tour.auto && tour.left < 4) return; // (the next stop's words are about to come)
    folded = true;
    shape();
  }
  function setAuto(on) {
    S.set('tourAuto', on);
    if (tour) {
      tour.auto = on;
      // (watched for longer than the stop's own time: a new countdown, not off at once)
      if (on && leftOf() < 8) { tour.readS = Math.min(tour.readS, tour.read - 8 * Math.min(rate, 2)); tour.left = leftOf(); }
    }
    paintGoes();
  }
  /** another speed: the service runs faster, and the stop is over sooner */
  function setRate(r) {
    rate = r || 1;
    speed.paint();
    if (!tour) return;
    if (tour.state === 'paused') toggle();
    if (tour.state === 'walking') { tour.pace = Math.min(PACE_MAX, tour.pace0 * rate); ctx.player.setPace?.(tour.pace); bFast.disabled = tour.pace >= PACE_MAX; } else ctx.time.setSpeed(rate);
    paintGoes();
  }
  /** all the stops, to go to any of them */
  function showStops(on) {
    on = on && !!tour && tour.state !== 'end';
    stopsBox.hidden = !on;
    el.classList.toggle('is-list', on);
    count.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (!on) return;
    stopsBox.replaceChildren(...tour.stops.map((s, i) => h('li', h('button.mk-stop', { type: 'button', 'aria-current': i === tour.i ? 'step' : null, on: { click: () => { showStops(false); go(i); } } },
      h('span.mk-stop__n', String(i + 1)), h('span.mk-stop__t', L(s.title))))));
    requestAnimationFrame(() => stopsBox.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }));
  }

  /** the buttons of the moment; a keyboard's place is kept on the card when its button goes */
  function setActs(...b) {
    const had = acts.contains(document.activeElement);
    acts.replaceChildren(...b);
    acts.classList.toggle('is-words', !b.includes(bNext));
    if (had && !acts.contains(document.activeElement)) title.focus({ preventScroll: true });
  }
  /** does the tour go to this stop on foot when no one chooses? the visitor's last choice, or the stop's own */
  const onFoot = (s) => !!s && !app.reducedMotion() && (S.get('tourWay') === 'walk' || !!s.walk);
  function paintState() {
    const st = tour?.state;
    const held = st === 'held' || st === 'paused' || st === 'stray';
    pIco.replaceChildren(ico(held ? 'play' : 'pause'));
    mIco.replaceChildren(ico(held ? 'play' : 'pause'));
    setText(pTxt, held ? t('Go on') : t('Pause'));
    mPause.setAttribute('aria-label', pTxt.textContent);
    mPause.title = pTxt.textContent;
    mPause.disabled = st === 'moving';
    setText(mTitle, title.textContent);
    mTitle.title = title.textContent;
    paintGoes();
    el.dataset.state = st || '';
    paintMap();
    bPause.disabled = st === 'moving';
    if (tour && !['walking', 'stray', 'end'].includes(st)) {
      const next = tour.stops[tour.i + 1], foot = !!tour.way && onFoot(next);
      bWalk.hidden = !next || tour.way === null;
      bWalk.disabled = !tour.way;
      bWalk.classList.toggle('mk-btn--primary', foot);
      bNext.classList.toggle('mk-btn--primary', !foot);
    }
  }
  const srcLine = (list) => [t('From: '), ...(list || []).flatMap((r, i) => {
    const n = refName(r), c = parseCitation(r);
    const at = n.foreign ? { lang: 'en', dir: 'ltr' } : {};
    return [i ? ' · ' : null, c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer', ...at }, n.text) : h('span', at, n.text)];
  })];
  const paintCount = () => { setText(cName, L(tour.def.title)); setText(cStop, t('Stop {i} of {n}', { i: tour.i + 1, n: tour.stops.length })); count.disabled = false; count.setAttribute('aria-label', `${L(tour.def.title)}. ${cStop.textContent}. ${t('All stops')}`); };
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  /** when the tour goes on: "Next stop in 0:24", or why it does not */
  function paintGoes() {
    if (!tour) return;
    const st = tour.state, last = tour.i === tour.stops.length - 1;
    goesOn.hidden = !['on', 'held', 'paused', 'moving'].includes(st);
    bAuto.setAttribute('aria-checked', tour.auto ? 'true' : 'false');
    tAuto.setAttribute('aria-pressed', tour.auto ? 'true' : 'false');
    const at = mmss(Math.ceil(Math.max(0, tour.left)));
    const s = st === 'moving' ? t('One moment…') : st === 'paused' || st === 'held' ? t('Waiting for you') : !tour.auto ? t('Stays until you press Next') : last ? t('The tour ends in {time}', { time: at }) : t('Next stop in {time}', { time: at });
    setText(left, s);
    const runs = st === 'on' && tour.auto;
    setText(nLeft, runs ? at : '');
    setText(mLeft, st === 'walking' ? (Number.isFinite(tour.leftM) ? t('{n} m to go', { n: Math.max(1, Math.round(tour.leftM)) }) : '') : `${tour.i + 1} / ${tour.stops.length} · ${runs ? at : s}`);
    if (mini && mLeft.title !== s) mLeft.title = s;
    prog.classList.toggle('is-off', !tour.auto);
  }
  function paintStop() {
    const s = tour.stops[tour.i], n = tour.stops.length;
    paintCount();
    showStops(false);
    tools.hidden = false;
    bDrone.hidden = !drone;
    setText(title, L(s.title));
    const T = ctx.time;
    // (the name of the hour belongs to the stop's own day, which may not have come yet)
    setText(hour, hourLine(s, T));
    hour.hidden = !hour.textContent;
    setText(text, L(s.text));
    fill(src, srcLine(s.sources));
    src.hidden = !s.sources?.length;
    bBack.hidden = tour.i === 0;
    setText(nTxt, tour.i === n - 1 ? t('Finish') : t('Next'));
    bar.style.transform = 'scaleX(0)';
    setActs(bBack, bPause, bWalk, bDrone, bMore, bNext);
    paintState();
    el.querySelector('.mk-tour__body').scrollTop = 0;
    app.shell?.updateFree();
  }
  /** on the way to a stop, or stopped on it */
  function paintWalk() {
    const s = tour.stops[tour.i], stray = tour.state === 'stray', to = goal?.name || L(s.title);
    paintCount();
    showStops(false);
    setText(title, stray ? t('You stopped on the way') : t('Walking to: {name}', { name: to }));
    hour.hidden = src.hidden = true;
    setText(text, stray ? t('Look round as long as you like. The next place is {name}.', { name: to }) : '');
    if (!stray) paintLeft();
    bar.style.transform = 'scaleX(0)';
    more = false;
    if (stray) setActs(bOn, bThere); else setActs(bStop, bFast, bThere);
    if (stray) unfold(); else { upFor = 0; shape(); }
    bFast.disabled = tour.pace >= PACE_MAX;
    paintState();
    app.shell?.updateFree();
  }
  function paintLeft() {
    const m = tour.leftM;
    if (mini) paintGoes();
    setText(text, `${Number.isFinite(m) ? `${t('{n} m to go', { n: Math.max(1, Math.round(m)) })} · ` : ''}${t('Next: {name}', { name: L(tour.stops[tour.i].title) })}`);
  }
  function paintEnd() {
    const moved = saved && saved.date !== ctx.time.dateString;
    more = false;
    speed.open(false);
    unfold();
    showStops(false);
    setText(cName, L(tour.def.title));
    setText(cStop, '');
    count.disabled = true;
    count.removeAttribute('aria-label');
    setText(title, t('That was the tour'));
    hour.hidden = true;
    setText(text, moved ? t('You are still in the Temple, on the day of the tour. Walk on from here, or take another tour.') : t('You are still in the Temple. Walk on from here, or take another tour.'));
    src.hidden = true;
    bar.style.transform = 'scaleX(1)';
    setActs(...[btn('show', t('Another tour'), () => { end(); app.open('tours', { from: 'nav' }); }),
      moved ? btn('cal', t('Back to the day you came from'), () => backToDay()) : null,
      btn('walk', t('Walk freely'), () => end({ quiet: true }), '.mk-btn--primary')].filter(Boolean));
    paintState();
    app.shell?.updateFree();
    app.announce(`${title.textContent}. ${text.textContent}`);
    title.focus({ preventScroll: true });
  }
  /** seconds to read a stop and look, and the seconds of the service it wants to be seen for (at the clock's own pace) */
  const readFor = (s) => Math.max(MIN_S, L(s.text).split(/\s+/).length / WORDS_S + LOOK_S);
  /** the seconds left at this speed: the service passes as fast as the clock, and a hurried visitor reads a little faster too */
  const leftOf = () => Math.max((tour.read - tour.readS) / Math.min(rate, 2), (tour.stay - tour.stayS) / rate);

  // ---------------- on foot ----------------
  /** is there a way on foot from this stop to the next? tour.way: undefined (not known yet) | null (none) | { distance } */
  function findWay() {
    const s = tour.stops[tour.i], n = tour.stops[tour.i + 1];
    tour.way = null;
    if (n) {
      const a = poseOf(settled || s).target, b = poseOf(asToday(n)).target;
      if (a && b && !b.pos) {
        if (ctx.nav && !ctx.nav.isReady) tour.way = undefined; // (asked again from tick)
        else { let w = null; try { w = ctx.player.wayTo?.(b, a); } catch (e) { console.error('[tours] way', e); } if (w && w.distance > WALK_MIN && w.distance < WALK_MAX) tour.way = { distance: w.distance }; }
      }
    }
    paintState();
  }
  const site = (pts) => pts?.map((p) => { const s = w2m(p); return [s.X, s.Y]; }) || null;
  /** the stop's hour less the clock, in minutes: positive while it has not come */
  const toHour = (m) => ((m - ctx.time.t + 2160) % 1440) - 720;
  /** walk to stop s: 'there' | 'stopped' (a hand on the controls, or Stop here) | 'none' (no way) | null (superseded) */
  async function walkTo(s, my) {
    const T = ctx.time, date = tour.days.of.get(kindOf(s));
    const same = !date || date === T.dateString;
    if (!same) { // (first the day, behind the veil: where he stands whom the stop follows is known then)
      veil = my;
      await app.fade(1, 240);
      if (my !== token) { lift(my); return null; }
      toDate(date);
      await scenes();
      if (my !== token) { lift(my); return null; }
    }
    const now = settle(ctx, s), pose = poseOf(now), target = pose.target, w = target ? ctx.player.wayTo?.(target) : null;
    if (!w) return 'none';    // (whoever asked goes there behind the veil)
    tour.pace0 = PACE.find(([m]) => w.distance < m)[1];
    tour.pace = Math.min(PACE_MAX, tour.pace0 * rate);
    tour.leftM = w.distance;
    tour.state = 'walking';
    tour.halt = false;
    paintWalk();
    app.announce(`${title.textContent}. ${text.textContent}`);
    map.walk(site(w.path), SEE_ALL_SAME + 0.8);
    // the clock sets out so as to be at the stop's hour with the visitor; a change that can be seen is made behind the veil
    const secs = w.distance / (MPS * tour.pace) + 1;
    const r = same ? (toHour(T.resolve(now.t)) * 60) / secs : NaN;
    if (!(r >= 0.3 && r <= 2.5)) { // (else it is nearly that hour: the clock only goes a little slower or faster)
      if (same) { veil = my; await app.fade(1, 240); }
      if (my !== token) { lift(my); return null; }
      const m = T.resolve(now.t);
      if (Number.isFinite(m)) T.set(Math.max(0, m - secs / 60));
      await new Promise((r2) => { setTimeout(r2, 350); });
      if (my !== token) { lift(my); return null; }
      await app.fade(0, 360);
    }
    if (my !== token) return null;
    settled = now;
    tour.hour = T.resolve(now.t);
    if (tour.halt) return 'stopped';
    let ok = false;
    try { ok = await ctx.player.goTo(target, { way: 'walk', pace: tour.pace, label: { en: s.title.en } }); } catch (e) { console.error('[tours] walk', e); }
    if (my !== token || !tour) return null;
    T.setSpeed(1);
    if (!ok) return 'stopped';
    // (hurried, or held up: the hour is put right behind a blink)
    const off = Number.isFinite(tour.hour) ? toHour(tour.hour) : 0;
    if (off > 0.4 || off < -0.3) {
      veil = my;
      await app.fade(1, 160);
      if (my !== token) { lift(my); return null; }
      T.set(tour.hour);
      await new Promise((r) => { setTimeout(r, 250); });
      if (my !== token) { lift(my); return null; }
      turn(pose);
      await app.fade(0, 260);
    } else turn(pose, 900);
    return 'there';
  }
  /** each frame of a walk: how far, and the clock in step with it */
  function tickWalk() {
    const tr = ctx.player.trip;
    if (!tr || !Number.isFinite(tr.remaining)) return;
    const secs = Math.max(0.5, tr.remaining / (MPS * (tr.effectivePace || tour.pace || 1)) + 0.5);
    if (Number.isFinite(tour.hour)) {
      const d = toHour(tour.hour) * 60;
      ctx.time.setSpeed(d <= 0 ? 0.05 : Math.max(0.2, Math.min(3, d / secs)));
    }
    tour.leftM = tr.remaining;
    if (!(tour.beat = ((tour.beat || 0) + 1) % 12)) {
      paintLeft();
      const p = site(ctx.player.path);
      if (p) { const me = w2m(ctx.player.position); let bi = 0, bd = Infinity; p.forEach(([X, Y], i) => { const d = (X - me.X) ** 2 + (Y - me.Y) ** 2; if (d < bd) { bd = d; bi = i; } }); map.route([[me.X, me.Y], ...p.slice(bi + 1)]); }
    }
  }
  /** stop on the way (also before the first step is taken) */
  function halt() { tour.halt = true; ctx.player.cancel?.(); }
  function faster() {
    if (tour?.state !== 'walking') return;
    tour.pace = Math.min(PACE_MAX, tour.pace * FASTER);
    ctx.player.setPace?.(tour.pace);
    bFast.disabled = tour.pace >= PACE_MAX;
  }

  // ---------------- running ----------------
  async function go(i, { walk = false, first = false } = {}) {
    const my = ++token;
    const s = tour.stops[i];
    tour.i = i;
    if (tour.state === 'walking') { ctx.player.cancel?.(); }
    own = false;
    ctx.time.pause(false);
    ctx.time.setSpeed(1);
    const hold = showPlace(s, first);
    if (walk) {
      // (down from the air to where he set out from)
      if (inAir()) { veil = my; tour.state = 'moving'; paintState(); await app.fade(1, 160); if (my !== token || !tour) { lift(my); return; } land(); app.fade(0, 300); }
      const r = await walkTo(s, my);
      if (r === null || my !== token || !tour) return;
      if (r === 'stopped') { tour.state = 'stray'; paintWalk(); app.announce(`${title.textContent}. ${text.textContent}`); return; }
      if (r === 'there') { map.arrive(0.2); findWay(); at(s, poseOf(settled)); return; }
    }
    tour.state = 'moving';
    tour.way = undefined;
    more = false;
    paintStop();
    unfold();
    say(s, i);
    const pose = await placeAt(s, { my, date: tour.days.of.get(kindOf(s)) });
    if (my !== token || !tour) return;
    map.arrive(hold);
    at(s, pose, true);
  }
  const say = (s, i) => app.announce(`${t('Stop {i} of {n}', { i: i + 1, n: tour.stops.length })}. ${L(s.title)}. ${hour.hidden ? '' : `${hour.textContent}. `}${L(s.text)}`);
  /** the visitor stands at the stop. said: its card is up already */
  function at(s, pose, said = false) {
    tour.pose = pose;
    tour.read = readFor(s); tour.stay = s.stay || 0;
    tour.readS = tour.stayS = tour.stood = 0;
    tour.left = leftOf();
    tour.state = 'on';
    mapFor = SEE_MAP;
    ctx.time.setSpeed(rate);
    if (drone && wanted() !== flying) settleDrone(); // (after a walk; or he changed his mind while the stop was set up)
    if (said) { setText(hour, hourLine(s, ctx.time)); paintState(); } else { paintStop(); unfold(); say(s, tour.i); }
  }
  /** a stop on (1) or back (-1). walk: on foot or not; left out: as the visitor did last */
  function step(d, walk = null) {
    if (!tour || tour.state === 'end') return;
    // on the way: straight to where it leads
    if (d > 0 && (tour.state === 'walking' || tour.state === 'stray')) { go(tour.i); return; }
    const i = tour.i + d;
    if (i >= tour.stops.length) { token++; ctx.time.pause(false); tour.state = 'end'; paintEnd(); if (inAir()) settleDrone(); return; }
    if (i < 0) return;
    go(i, { walk: d > 0 && !!tour.way && (walk ?? onFoot(tour.stops[i])) });
  }
  /** pause, or go on: back to the stop's view if the visitor looked away or walked off */
  function toggle() {
    if (!tour) return;
    if (tour.state === 'walking') { halt(); return; }
    if (tour.state === 'stray') { go(tour.i, { walk: true }); return; }
    // (a pause stops the clock with it: the moment stands still)
    if (tour.state === 'on') { tour.state = 'paused'; ctx.time.pause(true); paintState(); app.announce(t('Paused')); return; }
    if (tour.state !== 'held' && tour.state !== 'paused') return;
    ctx.time.pause(false);
    const pose = tour.pose, p = pose?.target?.at;
    if (drone && S.get('tourDrone') && ctx.player.mode !== 'fly') { own = false; settleDrone(); } // (he had come down: up again)
    else if (drone && S.get('tourDrone')) {
      // from where the visitor looked round it glides back to its way
      if (!flying) { flying = aloft = true; drone.start(tour.stops[tour.i], settled, { resume: true }); }
    } else if (p) {
      const s = w2m(ctx.player.position);
      if (Math.hypot(s.X - p[0], s.Y - p[1]) * AMAH > STRAY_M || ctx.player.mode === 'fly') { go(tour.i); return; }
      turn(pose, 700);
    }
    tour.state = 'on';
    paintState();
  }
  /** from: the date to look for the tour's day from (after a change of language: its own); at: the stop to begin with; auto: does it go on by itself */
  async function start(id, { from = null, keep = null, i = 0, at: first = null, auto = null } = {}) {
    const def = TOURS.find((x) => x.id === id);
    if (!def) return false;
    app.close();
    app.welcomeOpen() && app.welcome.enter(null);
    let stops = null;
    try { stops = (await def.load()).default; } catch (e) { console.error('[tours] load', e); app.toast(t('The tour could not be loaded. Check the connection and try again.')); return false; }
    // a day the calendar does not know is never shown as another
    const days = daysFor(from || ctx.time.dateString, def.day || 'weekday', stops.map((s) => s.day));
    if (!days) { console.warn(`[tours] ${id}: no such day as "${def.day}"`); app.toast(t('This day cannot be shown yet.')); return false; }
    if (days.missing.length) { console.warn(`[tours] ${id}: no such day as ${days.missing.join(', ')}; its stops are left out`); stops = stops.filter((s) => !days.missing.includes(s.day)); }
    if (!stops.length) return false;
    if (first) i = Math.max(0, stops.indexOf(first));
    token++;
    if (!tour) saved = keep || { speed: ctx.time.speed, paused: ctx.time.paused, date: ctx.time.dateString, t: ctx.time.t };
    tour = { def, stops, days, i: 0, state: 'moving', left: 0, pose: null, way: undefined, auto: auto ?? S.get('tourAuto') };
    if (saved.speed >= 1 && saved.speed <= 8) rate = saved.speed;
    rate0 = rate;
    speed.open(false);
    speed.paint();
    ctx.time.pause(false);
    ctx.time.setSpeed(1);
    el.hidden = false;
    mapBig = more = false; mapFor = 0; mapOn = null;
    app.root.classList.add('mk-touring');
    unfold();
    paintMap();
    land();
    app.onTour?.(true);
    title.focus({ preventScroll: true });
    go(Math.min(i, stops.length - 1), { first: true });
    return true;
  }
  let rate0 = 1;    // the speed the tour began with
  let saved = null; // the clock as it was before the tour: { speed, paused, date, t }
  /**
   * The tour is over: the clock has its speed again. The day and the hour stay the tour's: the visitor stands in them, and a
   * jump back would take the scene from under their feet. The end card offers the way back to the day they came from.
   */
  function end({ quiet = false } = {}) {
    if (!tour) return;
    const moved = saved && saved.date !== ctx.time.dateString && tour.state !== 'end' && !quiet;
    token++;
    land();
    tour = null;
    goal = null;
    if (saved) { ctx.time.setSpeed(rate !== rate0 ? rate : saved.speed); ctx.time.pause(saved.paused); saved = null; }
    ctx.player.cancel?.();
    app.fade(0, 200);
    mapBig = false;
    paintMap();
    el.hidden = true;
    app.root.classList.remove('mk-touring');
    app.onTour?.(false);
    app.announce(t('The tour has ended. You can walk freely.'));
    if (moved) app.toast(t('It is still the day of the tour. To change it: Now, then Choose exact time.'), 5000);
  }
  async function backToDay() {
    const was = saved;
    end({ quiet: true });
    if (!was) return;
    const my = ++token;
    veil = my;
    await app.fade(1, 220);
    if (my !== token) { lift(my); return; }
    toDate(was.date);
    ctx.time.set(was.t);
    await new Promise((r) => { setTimeout(r, 350); });
    lift(my);
  }
  // looking round or walking holds the tour (a tap alone does not)
  ctx.bus.on('player:intent', (e) => {
    if (!tour || !['look', 'move', 'fly'].includes(e?.kind)) return;
    if (flying) { if (e.kind === 'fly') return; flying = false; drone.stop(); } // (a hand on the view: it is the visitor's, from where it is, until "Go on")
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
    ctx.time.pause(false);
    ctx.time.setSpeed(1);
    const pose = await placeAt(m, { my, date: m.day ? daysFor(ctx.time.dateString, m.day)?.date : null });
    if (pose) { app.announce(`${L(m.title)}. ${L(m.text)}`); app.toast(`${L(m.title)} · ${L(m.text)}`, 5000); }
    return !!pose;
  }

  let acc = 0;
  return {
    el, mapEl: mapBox, start, end, moment, step, toggle, /** stand at a stop without its tour (the pictures' bake); def: the tour it belongs to, for its day */
    placeAt: (s, def = null) => { const k = s.day || (def && (def.day || 'weekday')); return placeAt(s, { my: ++token, date: k ? daysFor(ctx.time.dateString, k)?.date : null }); },
    get running() { return !!tour; },
    get drone() { return drone; },
    get pose() { return tour?.pose || null; },
    get state() { return tour ? { id: tour.def.id, i: tour.i, n: tour.stops.length, state: tour.state, left: tour.left, auto: tour.auto, rate, way: tour.way?.distance ?? null, date: tour.days.date, keep: saved, map: map.stats, mapOn: !!mapOn, mini, folded, more } : null; },
    /** after a change of language: the same stop, said anew */
    resume(st) { if (st) { rate = st.rate || 1; start(st.id, { from: st.date, keep: st.keep && { ...st.keep, speed: rate }, i: st.i, auto: st.auto }); } },
    get rate() { return tour?.state === 'paused' ? 0 : rate; },
    setRate, toggleDrone,
    /** the card is small, and leaves the view to the scene */
    get mini() { return mini; },
    get folded() { return folded; },
    /** the drone has the camera */
    get flying() { return flying; },
    toggleMini() { if (tour && tour.state !== 'end') setMini(!mini); },
    /** keep the map in view, or not (the M key) */
    toggleMap() { if (tour) keepMap(); },
    retheme() { map.retheme(); },
    tick(dt) {
      if (!tour) return;
      if (mapOn) map.tick(dt);
      if (mapFor > 0 && tour.state !== 'moving' && (mapFor -= dt) <= 0) paintMap();
      mayFold(dt);
      paintSound();
      leftFlight();
      if (flying !== flew) { flew = flying; app.shell?.updateFree(); } // (the thumb stick is not in the drone's picture)
      if (tour.state === 'walking') { tickWalk(); return; }
      if (tour.way === undefined && tour.state !== 'moving' && tour.state !== 'end' && ctx.nav?.isReady) findWay();
      if (tour.state !== 'on') return;
      tour.readS += dt * Math.min(rate, 2); tour.stayS += dt * rate; tour.stood += dt;
      tour.left = leftOf();
      acc += dt;
      if (acc >= 0.1) { acc = 0; bar.style.transform = `scaleX(${tour.left > 0 ? (tour.stood / (tour.stood + tour.left)).toFixed(3) : 1})`; paintGoes(); }
      if (tour.left <= 0 && tour.auto) step(1);
    },
  };
}
