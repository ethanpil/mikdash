// Travel: going to a place or a rite, on foot along the planned route or at once; the travel bar (where to, how far, "Go
// now", "Stop"); turning to what you came for on arrival; and the action runner for cards (go / see-in-action / follow /
// map / learn / time). Trips run on the player's travel API (goTo(target, { way, pace, label }), setPace, setWay,
// finishTrip) and its bus travel:* events (docs/decisions/console-travel.md).
import { h, setText } from '../dom.js';
import { ico } from './icons.js';
import { w2m, m2w } from '../../core/units.js';
import { showAction } from './eventrow.js';
import { clock } from '../format.js';
import { PACES } from '../settings.js';
import { t, L, N } from '../i18n/index.js';
import { placeName, placeView } from '../plain.js';

const GOING = { walk: [N('Walking there'), N('Walking to: {name}')], run: [N('Running there'), N('Running to: {name}')], instant: ['', ''] };
const going = (way, label) => (label ? t((GOING[way] || GOING.walk)[1], { name: label }) : t((GOING[way] || GOING.walk)[0]));

export function createTravel(app) {
  const { ctx } = app;
  const S = ctx.settings;
  const P = () => ctx.player;

  const defaults = () => ({ way: S.get('travelWay') || 'walk', pace: S.get('travelPace') || 1 });
  function setDefaults(way, pace) {
    if (way) S.set('travelWay', way);
    if (pace) S.set('travelPace', pace);
  }

  // ---------------- the trip ----------------
  let trip = null; // { key, label, way, pace, to, event, distance, remaining, eta, pathSite, cid }
  let token = 0;
  const live = h('div.sr-only', { 'aria-live': 'polite' });
  const say = (t) => { setText(live, ''); requestAnimationFrame(() => setText(live, t)); };

  /**
   * target: goTo target ({ at:[X,Y(,Z)], heading?, look? } | anchor | Vector3). opts: { label (place name), event (title:
   * "watch: …"), eventId, way, pace }. Resolves true on arrival.
   */
  function start(target, opts = {}) {
    const d = defaults();
    const way = opts.way || d.way;
    const pace = opts.pace || d.pace;
    const evTitle = opts.event || null;
    const label = evTitle || opts.label || '';
    const my = ++token;
    const at = Array.isArray(target?.at) ? target.at : null;
    trip = { key: my, label, place: opts.label || null, way, pace, to: at, eventId: opts.eventId || null, evTitle, distance: null, remaining: null, eta: null, pathSite: null, effectivePace: pace };
    app.onTripStart?.(trip);
    if (way !== 'instant') {
      showBar(true);
      // announced once the distance is known (travel:start)
      setTimeout(() => { if (trip?.key === my) say(`${going(way, label)}${trip.distance ? `, ${t('{n} metres', { n: Math.round(trip.distance) })}` : ''}`); }, 350);
    }
    return new Promise((res) => res(P().goTo(target, { way, pace, brisk: true, label: { en: label || 'that spot' } }))).then((ok) => {
      if (my !== token) return ok;
      const done = trip;
      trip = null;
      showBar(false);
      if (ok) {
        faceOnArrival(opts);
        if (way !== 'instant') say(label ? t('You have arrived: {name}', { name: label }) : t('You have arrived'));
      }
      app.onTripEnd?.(ok);
      return ok;
    }).catch((e) => { if (my === token) { trip = null; showBar(false); app.onTripEnd?.(false); } console.error('[ui] goTo failed', e); return false; });
  }
  function goEvent(ev, opts = {}) {
    const target = app.data.viewTarget(ev);
    if (!target) { app.toast(t('This cannot be reached now')); return Promise.resolve(false); }
    return start(target, { ...opts, event: app.eventName(ev), eventId: ev.id, face: { event: ev } });
  }

  // ---------------- arriving: face what you came for (ux-audit F) ----------------
  // An arrival used to keep the stand's own heading: behind a baker's back, or facing a wall with the altar behind you.
  // To an event: the inspect director frames its subject (the event's own see-in-action subject, where it is now). To a
  // place: its centre, when it is more than a few metres off (standing at it, the heading the trip gave is kept).
  /** the heading (deg, the player's convention: 0 = north, 90 = east) and pitch that put world point p in the free area */
  function lookAtWorld(p) {
    const eye = P()?.eye || ctx.camera?.position;
    if (!eye || !p) return null;
    const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
    const flat = Math.hypot(dx, dz);
    const cam = ctx.camera, f = app.layout.free;
    const W = innerWidth, H = innerHeight;
    const tanV = Math.tan(((cam?.fov || 60) * Math.PI) / 360), tanH = tanV * (cam?.aspect || W / H);
    const yawOff = (Math.atan((((f.l - f.r) / 2) / (W / 2)) * tanH) * 180) / Math.PI;
    const pitchOff = (Math.atan((((f.t - f.b) / 2) / (H / 2)) * tanV) * 180) / Math.PI;
    const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    const up = (Math.atan2(dy, flat) * 180) / Math.PI + pitchOff;
    // pitch: kept near the level (an arrival); up: the full angle (a tour's chosen view)
    return { flat, heading: (bearing - yawOff + 360) % 360, pitch: Math.max(-25, Math.min(10, up)), up };
  }
  /** the level heading (deg) with the longest view before a wall (ctx.physics.raycast, 16 rays, once), or null */
  function openHeading() {
    const eye = P()?.eye || ctx.camera?.position;
    const ray = ctx.physics?.raycast;
    if (!eye || !ray) return null;
    const h0 = P().heading ?? 0;
    let best = null, bd = -1;
    for (let i = 0; i < 16; i++) {
      const hd = (h0 + i * 22.5) % 360, r = (hd * Math.PI) / 180;
      const dir = eye.clone().set(Math.sin(r), 0, -Math.cos(r));
      let d = 60;
      try { const hit = ray.call(ctx.physics, eye, dir, 60); if (hit) d = hit.distance; } catch { return null; }
      if (d > bd + 0.5) { bd = d; best = hd; } // (ties keep the heading nearest the one you had)
    }
    return best;
  }
  /** turn to a heading / pitch over ms (eased); any look or move input meanwhile wins */
  function turnTo(heading, pitch, ms = 450) {
    const pl = P();
    if (!pl?.setLook) return;
    const h0 = pl.heading ?? 0, p0 = pl.pitch ?? 0;
    const dh = ((heading - h0 + 540) % 360) - 180;
    if (app.reducedMotion()) { pl.setLook(heading, pitch); return; }
    const t0 = performance.now();
    let stop = false;
    const off = ctx.bus.on('player:intent', (e) => { if (e?.kind === 'look' || e?.kind === 'move') stop = true; });
    const step = () => {
      if (stop) { off?.(); return; }
      const u = Math.min(1, (performance.now() - t0) / ms);
      const e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
      pl.setLook((h0 + dh * e + 360) % 360, p0 + (pitch - p0) * e);
      if (u < 1) requestAnimationFrame(step); else off?.();
    };
    requestAnimationFrame(step);
  }
  function faceOnArrival(opts) {
    const f = opts.face;
    if (!f) return;
    // a frame later: the travel core's own arrival heading is set by then
    requestAnimationFrame(() => {
      try {
        if (f.event) {
          const a = showAction(app, `event:${f.event.id}`);
          if (a && ctx.inspect?.frame) { ctx.inspect.frame(a)?.catch?.(() => {}); return; }
          const q = app.data.eventPos(f.event);
          if (q) { const t = lookAtWorld(m2w(q[0], q[1], (Number.isFinite(q[2]) ? q[2] : w2m(P().position).Z) + 1.3)); if (t && t.flat > 1.5) turnTo(t.heading, t.pitch, 700); }
          return;
        }
        if (f.zone) {
          // the place's own best view, when it has one (src/data/plain.js)
          const v = placeView(ctx, f.zone);
          if (v) { const q = lookAtWorld(m2w(v[0], v[1], v[2])); if (q) { turnTo(q.heading, q.pitch, 900); return; } }
          const m = app.mapModel?.()?.get(f.zone);
          const c = m?.main ? [(m.main[0][0] + m.main[1][0]) / 2, (m.main[0][1] + m.main[1][1]) / 2] : m?.anchor;
          if (!c) return;
          const z = Number.isFinite(m.floorZ) ? m.floorZ : w2m(P().position).Z;
          const t = lookAtWorld(m2w(c[0], c[1], z + 1.2));
          if (t && t.flat > 4) { turnTo(t.heading, Math.max(-12, Math.min(4, t.pitch))); return; }
          // standing at its centre: face the most open way across it (16 level rays; the stand's own heading faced a
          // wall a few metres off in Lishkat HaMetzora'im)
          const open = openHeading();
          if (open != null) turnTo(open, -4);
        }
      } catch (e) { console.error('[ui] face on arrival', e); }
    });
  }
  function goZone(id, opts = {}) {
    const z = app.data.zone(id) || {};
    if (z.stand === null) { app.toast(t('There is nowhere to stand in this place. It is seen from around it.')); return Promise.resolve(false); }
    let p = app.data.point(z.stand);
    const m = app.mapModel?.()?.get(id);
    if (!p && m) p = [m.anchor?.[0] ?? (m.main[0][0] + m.main[1][0]) / 2, m.anchor?.[1] ?? (m.main[0][1] + m.main[1][1]) / 2, m.floorZ];
    if (!p) return Promise.resolve(false);
    return start(Number.isFinite(p[2]) ? { at: [p[0], p[1], p[2]] } : { at: [p[0], p[1]] }, { ...opts, label: placeName(app, id), face: { zone: id } });
  }

  // ---------------- travel core events ----------------
  const mine = (e) => trip && (trip.cid == null || e?.id == null || e.id === trip.cid);
  ctx.bus.on('travel:start', (e) => {
    if (!trip) return;
    trip.cid = e?.id;
    if (Number.isFinite(e?.distance)) { trip.distance = e.distance; trip.remaining = e.distance; }
    if (Number.isFinite(e?.eta)) trip.eta = e.eta;
    paint(true);
  });
  ctx.bus.on('travel:progress', (e) => {
    if (!mine(e)) return;
    if (Number.isFinite(e.remaining)) trip.remaining = e.remaining;
    if (Number.isFinite(e.eta)) trip.eta = e.eta;
    if (Number.isFinite(e.effectivePace)) trip.effectivePace = e.effectivePace;
  });
  ctx.bus.on('travel:pace', (e) => {
    if (!mine(e)) return;
    if (Number.isFinite(e.pace)) trip.pace = e.pace;
    if (e.way) trip.way = e.way;
    paint(true);
  });

  function setPace(p) {
    if (!trip) return;
    const v = P().setPace(p);
    trip.pace = Number.isFinite(v) ? v : p;
    if (PACES.includes(trip.pace)) S.set('travelPace', trip.pace);
    paint(true);
    say(t('Speed {n}×', { n: trip.pace }));
  }
  const step = (d) => {
    if (!trip) return false;
    const i = PACES.indexOf(PACES.reduce((a, b) => (Math.abs(b - trip.pace) < Math.abs(a - trip.pace) ? b : a)));
    const j = Math.max(0, Math.min(PACES.length - 1, i + d));
    if (j !== i) setPace(PACES[j]);
    return true;
  };
  function setWay(w) {
    if (!trip || trip.way === 'instant') return;
    P().setWay(w);
    trip.way = w;
    S.set('travelWay', w);
    paint(true);
  }
  function stop() { try { P()?.cancel?.(); } catch { /* ignore */ } }
  function skip() { if (trip) P().finishTrip(); }

  // ---------------- the bar ----------------
  const icoBox = h('span.mk-travel__ico');
  const txt = h('span.mk-travel__txt');
  const skipBtn = h('button.mk-btn', { type: 'button', on: { click: skip } }, ico('skip'), h('span', t('Go now')));
  const stopBtn = h('button.mk-btn.mk-travel__stop', { type: 'button', on: { click: stop } }, ico('stop'), h('span', t('Stop')));
  const bar = h('div.mk-hud.mk-travel.mk-live', { hidden: true, role: 'group', 'aria-label': t('On the way') },
    h('div.mk-travel__line', icoBox, txt), h('div.mk-hud__acts', skipBtn, stopBtn), live);
  const vignette = h('div.mk-vignette', { 'aria-hidden': 'true' });

  function showBar(on) {
    bar.hidden = !on;
    app.root.classList.toggle('mk-travelling', on);
    if (!on) { vignette.classList.remove('on'); setText(txt, ''); }
    paint(true);
  }
  let lastTxt = '', lastKey = '';
  function paint(force = false) {
    if (!trip) return;
    const key = `${trip.way}|${trip.pace}|${trip.effectivePace}`;
    if (force || key !== lastKey) {
      lastKey = key;
      icoBox.replaceChildren(ico(trip.way === 'run' ? 'run' : 'walk'));
      vignette.classList.toggle('on', (trip.effectivePace || trip.pace) >= 5 && trip.way !== 'instant');
    }
    const parts = [going(trip.way, trip.label)];
    if (Number.isFinite(trip.remaining)) parts.push(t('{n} m', { n: Math.max(1, Math.round(trip.remaining)) }));
    const s = parts.join(' · ');
    if (s !== lastTxt) { lastTxt = s; setText(txt, s); }
  }

  // the planned path in site amot (the route line on the minimap and the map)
  function pathSite() {
    const p = P()?.path;
    if (!Array.isArray(p) || p.length < 2) return null;
    return p.map((v) => { const s = w2m(v); return [s.X, s.Y]; });
  }
  let acc = 0;
  function tick(dt) {
    if (!trip) return;
    acc += dt;
    if (acc < 0.25) return;
    acc = 0;
    const ps = pathSite();
    if (ps) trip.pathSite = ps;
    paint();
  }

  // ---------------- the Go control ----------------
  /**
   * Going somewhere: "Walk there" (the route is walked) and "Go now" (there at once). run(opts): starts the trip with
   * { way }. opts: { label, primary = true, both = true } → an element with one or two buttons.
   */
  function control(run, opts = {}) {
    const walk = h(`button.mk-btn${opts.primary === false ? '' : '.mk-btn--primary'}`, { type: 'button', 'data-act': 'go', on: { click: () => run({ way: defaults().way }) } }, ico('walk'), h('span', opts.label || t('Walk there')));
    if (opts.both === false) return h('span.mk-go', walk);
    return h('span.mk-go', walk, h('button.mk-btn', { type: 'button', 'data-act': 'gonow', on: { click: () => run({ way: 'instant' }) } }, ico('skip'), h('span', t('Go now'))));
  }

  // ---------------- card actions ----------------
  function runAction(a, card, how = {}) {
    if (!a) return;
    try {
      switch (a.kind) {
        case 'go': {
          if (a.target) return start(a.target, { ...how, label: L(card?.title), event: a.eventId ? L(card?.title) : null, eventId: a.eventId, face: a.zone ? { zone: a.zone } : null });
          if (a.eventId) { const ev = ctx.schedule?.byId?.(a.eventId); if (ev) return goEvent(ev, how); }
          if (a.zone) return goZone(a.zone, how);
          return null;
        }
        case 'see-in-action': {
          if (!ctx.inspect?.seeInAction) return null;
          if (trip) stop();
          app.onShowStart?.(); // (a phone sheet drops to mini first: the director frames in the free area it then reads)
          return ctx.inspect.seeInAction(a);
        }
        case 'follow': return ctx.inspect?.follow?.(a.ref || card?.ref || null);
        case 'map': return app.open('map', { zone: a.zone || card?.zone, event: a.eventId || null });
        case 'learn': return a.ref ? app.card(a.ref) : app.open('learn', a.section ? { section: a.section } : {});
        case 'time': {
          if (!ctx.time || !Number.isFinite(a.tSet)) return null;
          if (a.date && a.date !== ctx.time.dateString) ctx.time.setDate(a.date);
          ctx.time.set(a.tSet);
          app.announce?.(t('The time is now about {time}', { time: clock(a.tSet) }));
          return true;
        }
        default:
          if (typeof a.run === 'function') return a.run();
      }
    } catch (e) { console.error('[ui] action failed', a?.kind, e); }
    return null;
  }

  return {
    bar, vignette, lookAtWorld, turnTo,
    defaults, setDefaults,
    start, goEvent, goZone, stop, skip, setPace, setWay,
    faster: () => step(1), slower: () => step(-1),
    get trip() { return trip; },
    control, runAction,
    /** the trip's route in site amot (minimap, map), or null */
    routeSite() {
      if (!trip || trip.way === 'instant') return null;
      const ps = trip.pathSite || pathSite();
      const pos = P()?.position;
      if (!ps) return trip.to && pos ? [[w2m(pos).X, w2m(pos).Y], [trip.to[0], trip.to[1]]] : null;
      if (!pos) return ps;
      const s = w2m(pos);
      let bi = 0, bd = Infinity;
      ps.forEach((q, i) => { const d = (q[0] - s.X) ** 2 + (q[1] - s.Y) ** 2; if (d < bd) { bd = d; bi = i; } });
      return [[s.X, s.Y], ...ps.slice(bi + 1)];
    },
    routeKey: () => (trip ? String(trip.key) : ''),
    tick,
  };
}
