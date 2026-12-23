// The festival scenes' toolkit (docs/decisions/festivals.md "Building a scene"). Not a choreo module itself: the runtime
// loads only src/sim/choreo/*.js, and a festival's registrar there imports its scenes on the festival's date only.
//
//   festivalModule({ lead, lag, importance, bounds, parts })  the module's default export: one part per event
//   datedSet(ctx, name, build)                                a structure or object that stands only on that date
//   datedFires(ctx, list)                                     fires of the same kind
//   CourtCrowd(sim, …) and AREAS                              people standing, praying or streaming in the courts
//
// Everything a part shows is a pure function of the clock, as in every choreo module (runtime.js).
import { Group } from 'three';
import { StaticBatcher, siteBoxGeometry } from '../../../world/geom.js';
import { compileLater } from '../../../render/warmup.js';
import { near, wrap } from '../../lib/core.js';
import { say } from '../g6/common.js';

// ------------------------------------------------------------------------------------------------ parts of a module
/**
 * A module out of parts, one for each event it stages:
 *   parts: { [eventId]: {
 *     lead?, lag?       minutes before / after the event the part still shows something (default 2 / 2)
 *     init?(k)          once, when the module loads: make pools, crowds and sets, and return them (the part's state)
 *     plan?(k, ev, S)   once a date the event runs on: scripts, places, times. Kept as S.plan
 *     update(k, m, S, ev)  pose everything. m: minutes since the event began (negative before it), so FESTIVAL_ACTIONS'
 *                       minutes can be used as they stand
 *     hide?(k, S)       the event is far: hide what is not a pool or a crowd (those are hidden by the runtime)
 *   } }
 * k = { ctx, sim, t, z, say, own, parts }: own = what the module's init returned, parts = the parts' states by event id; t the clock in minutes, z today's zmanim; say(key, tCue, at, text, { id, dur, range, sound })
 * a caption and a sound once when play crosses the minute tCue (g6/common.js say; never on a jump of the clock). A part whose event does not run today does nothing.
 * bounds: [min, max] in amot, where the module's figures are (the runtime updates far ones less often).
 */
export function festivalModule({ parts, bounds = null, init, update, release, ...own }) {
  const P = Object.entries(parts);
  const LEAD = Math.max(own.lead ?? 2, ...P.map(([, p]) => p.lead ?? 2)), LAG = Math.max(own.lag ?? 2, ...P.map(([, p]) => p.lag ?? 2));
  return {
    ...own, lead: LEAD, lag: LAG,
    init(ctx, events, sim) {
      if (bounds) sim.setBounds(...bounds);
      const S = { k: null, own: {}, parts: {}, gen: -1 };
      const k = S.k = { ctx, sim, t: 0, get z() { return ctx.time.zmanim; }, say: (key, tCue, at, text, o) => say(ctx, S, sim, key, wrap(tCue), at, text, o) };
      k.parts = S.parts;
      S.own = k.own = init?.(k) || {};
      for (const [id, p] of P) { const s = p.init?.(k) || {}; s.on = false; s.plan = null; S.parts[id] = s; }
      return S;
    },
    update(ctx, S, t, dt, sim) {
      const k = S.k;
      k.t = t;
      const fresh = S.gen !== sim.generation;
      S.gen = sim.generation;
      update?.(k, S.own);
      for (const [id, p] of P) {
        const s = S.parts[id], ev = sim.events.find((e) => e.id === id) || null;
        if (fresh) s.plan = ev && p.plan ? p.plan(k, ev, s) : null;
        const on = !!ev && near(t, ev.t0, ev.t1, p.lead ?? 2, p.lag ?? 2);
        if (s.on && !on) p.hide?.(k, s);
        s.on = on;
        if (on) p.update(k, signed(t, ev.t0, p.lead ?? 2), s, ev);
      }
    },
    release(ctx, S) {
      release?.(S.k, S.own);
      for (const [id, p] of P) { const s = S.parts[id]; if (s.on) { s.on = false; p.hide?.(S.k, s); } }
    },
    debug: (S) => P.filter(([id]) => S.parts[id].on).map(([id]) => id).join(', ') || 'idle',
  };
}
/** minutes since t0; negative within `lead` before it */
const signed = (t, t0, lead) => { const m = wrap(t - t0); return m >= 1440 - lead - 1e-6 ? m - 1440 : m; };

// ------------------------------------------------------------------------------------------------ dated structures
/**
 * A structure or object that exists only on its date (lampstands, branches, a lottery box, a ramp): built the first time
 * the module loads, never on an ordinary day.
 *   const lamps = datedSet(ctx, 'sbh.lampstands', (b) => { b.box([300, 320, 6], [301, 321, 30], 'gold_vessel'); });
 *   lamps.show(true);            in update(); it starts hidden
 * b.box(min, max, material)  a box in amot; b.geo(geometry, material) any world-space geometry in metres (units.m2w,
 * world/geom.js). Materials are the world's keys (world/materials). One mesh a material: keep the materials few. A set
 * that moves as a whole: set.group.position / rotation (metres, −z north), then set.moved().
 *
 * It is not a collider: the walk grid and the static sun shadow (low) are baked for the ordinary day, so a visitor can walk
 * through it and on low it casts no shadow. Stand views clear of it, and keep people's paths off it by hand.
 */
export function datedSet(ctx, name, build) {
  if (!ctx.mats) { const g = new Group(), none = { group: g, show: () => none, moved: () => none, dispose() {} }; return none; }   // no world (the checks without a browser)
  const batch = new StaticBatcher(ctx, name);
  const opt = { collide: false };
  build({
    box: (min, max, mat, o) => batch.add(siteBoxGeometry(min, max), mat, { ...opt, ...o }),
    geo: (g, mat, o) => batch.add(g, mat, { ...opt, ...o }),
  });
  const group = batch.build();
  group.visible = false;
  group.userData.dated = true; // (tours/drone/sight.js: it stands in the camera's way like a wall, though it is no collider)
  group.matrixAutoUpdate = false;
  ctx.scene.add(group);
  // its materials are the world's, but a program may still be missing for this tier: made in the background, and the set
  // stays hidden until they are linked (a clock jump then shows it a moment later, never a frozen frame)
  let ready = false, want = false;
  Promise.resolve(ctx.renderer ? compileLater(ctx, group) : null).catch(() => {}).then(() => { ready = true; group.visible = want; });
  return {
    group,
    show(b = true) { want = !!b; const v = want && ready; if (group.visible !== v) group.visible = v; return this; },
    moved() { group.userData.moves = true; group.updateMatrix(); group.updateMatrixWorld(true); return this; },
    dispose() { group.removeFromParent(); group.traverse((o) => o.geometry?.dispose()); },
  };
}

/**
 * Fires that exist only while they are shown: [{ id, kind, pos: [X, Y, Z], size (metres) }] as ctx.fx.add. show(true) adds them,
 * unlit; sim.fireWant(id, 0..1) in the same update lights them; show(false) takes them away.
 */
export function datedFires(ctx, list) {
  let on = false;
  return {
    show(b = true) {
      if (!!b === on || !ctx.fx?.add) return this;
      on = !!b;
      for (const f of list) if (on) ctx.fx.add({ intensity: 0, schedule: 'service', smoke: false, ...f }); else ctx.fx.remove(f.id);
      return this;
    },
  };
}

// ------------------------------------------------------------------------------------------------ crowds
/**
 * Where people stand, in amot. Israel's court is two strips either side of the chambers by the Nikanor gate; the
 * northern one is the ma'amad's place, where ketoret-morning stands its thirty people at the morning incense, so a
 * festival's crowd there is hidden meanwhile (CourtCrowd does it).
 */
export const AREAS = {
  israelNorth: { min: [244.6, 349], max: [254.6, 386.5], z: 13.5, heading: 268, shared: true },
  israelSouth: { min: [244.6, 265], max: [254.6, 311], z: 13.5, heading: 276 },
  womenWest: { min: [282, 270], max: [300, 391], z: 6, heading: 270 },
  womenMiddle: { min: [303, 270], max: [350, 391], z: 6, heading: 270 },
  galleryNorth: { min: [303.5, 394.8], max: [351.5, 397.2], z: 16, heading: 200 },
  gallerySouth: { min: [303.5, 263.8], max: [351.5, 266.2], z: 16, heading: 340 },
  /** through the Nikanor gate, westward (a walking crowd flows along its heading and wraps at the region's ends) */
  nikanorIn: { min: [249, 328.2], max: [262, 332.8], z: 13.5, heading: 270, flow: true },
};
/**
 * People in one of the AREAS (or a region of your own of the same form). count is the number on the highest tier: low
 * draws 0.35 of it, medium 0.6 (runtime CROWD_SCALE), and the figure budget may thin it further (quality.maxFigures × 4
 * figures in all, nearest first). So ask for what the place would hold, 40 to 80 to a strip, and let the tiers thin it;
 * several crowds of 20 to 40 thin better by distance than one of 200.
 *   const c = new CourtCrowd(sim, 'israelSouth', { count: 50, roles: { israelite: 6, elder: 1 } });
 *   c.show('stand');  c.show('prostrate', phase);  not called in an update: hidden
 */
export class CourtCrowd {
  constructor(sim, area, { count = 40, roles = { israelite: 6, elder: 1, child: 0.6 }, seed = 1, room = true, ...spec } = {}) {
    const A = typeof area === 'string' ? AREAS[area] : area;
    this.sim = sim;
    this.shared = !!A.shared;
    this.c = sim.crowd({
      roles, count, seed: 0x9000 + seed, region: { min: A.min, max: A.max, z: A.z }, heading: A.heading, pose: A.flow ? 'walk' : 'stand',
      ...(room && !A.flow ? { layout: 'prostrate' } : {}), ...spec,
    });
  }
  show(pose = null, phase) {
    if (this.shared && maamadStands(this.sim)) return this;
    this.c.show(true);
    if (pose) this.c.pose(pose, phase);
    return this;
  }
}
/** ketoret-morning's own people are in the northern strip now */
export function maamadStands(sim) {
  const S = sim.ctx.schedule?.runtime?.choreo?.('ketoret-morning')?.state;
  return !!S?.crowds?.some((c) => c.want);
}
