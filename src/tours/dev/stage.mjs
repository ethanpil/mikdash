// The rites on their real clock in Node, seen from a tour's stop: when an action begins, who does it, and how the eye at
// the stop sees him. No browser (people/dev/node-sim.mjs). Used by tourcheck.mjs, daylog.mjs and viewfind.mjs.
import { Vector3 } from 'three';
import { openSim } from '../../people/dev/node-sim.mjs';
import { settle, samePose } from '../find.js';

export const A = 0.48, EYE = 1.62, FOV = 62, RATIO = 16 / 9;
const TAN = Math.tan((FOV * Math.PI) / 360), RAD = Math.PI / 180;
const BASIC = ['weekday', 'friday', 'shabbat'];
export const wrap = (t) => ((t % 1440) + 1440) % 1440;
const plus = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const v3 = (p) => new Vector3(p[0] * A, (p[2] ?? 0) * A, -p[1] * A);

export async function openStage(date = '2026-11-02') {
  const S = await openSim({ date, world: true }), { ctx, rt } = S, T = ctx.time;
  const { PoseBuilder } = await S.load('/src/people/pose.js');
  // (the built doors stand where their men have drawn them; one that only counts stands where it stands now, also after the clock
  // went back: node-sim's own keeps the widest)
  for (const [id, o] of ctx.movables) if (String(id).startsWith('door:') && o.userData?.openGroup && !o.userData.leaves) { const G = new Map(), u = o.userData; u.openGroup = (g, f) => { G.set(g, f); let s = 0; for (const v of G.values()) s += v; u.openAmount = s / G.size; }; }
  const heard = [];
  ctx.audio = { cue: (id) => { heard.push(id); return null; }, tekiahSet: () => { heard.push('tekiahSet'); return null; }, libation: () => { heard.push('libation'); return null; } };
  ctx.bus.on('caption', (e) => { if (e?.id) heard.push(e.id); });
  const builders = new Map();
  const pose = (f) => {
    let P = builders.get(f.rig);
    if (!P) builders.set(f.rig, (P = new PoseBuilder(f.rig)));
    P.reset(); f.C.fn(P, f.rig, Number.isNaN(f.phase) ? 0 : f.phase);
    return P;
  };
  const place = (f, p) => { const a = -f.h * RAD, c = Math.cos(a), s = Math.sin(a); return new Vector3(f.x + (c * p.x + s * p.z) * f.scale, f.y + p.y * f.scale, f.z + (-s * p.x + c * p.z) * f.scale); };
  const X = {
    S, ctx, heard, start: date,
    /** the first plain day of a kind from the start date on; true when there is one */
    async toKind(kind) {
      const is = () => (BASIC.includes(kind) ? T.dayType === kind && !T.occasions.length : T.occasions.includes(kind) && T.dayType !== 'shabbat');
      if (T.dateString !== date || !is()) {
        T.setDate(date);
        if (BASIC.includes(kind)) for (let i = 1; i < 40 && !is(); i++) T.setDate(plus(date, i)); else if (!is()) { const d = T.nextOccasion?.(kind, undefined, { notShabbat: true }); if (d) T.setDate(d); }
        S.at(T.t);
        await Promise.all(rt.entries.map((e) => e.loading).filter(Boolean)); // (a festival's own module comes on its first date)
        rt.plans?.flush?.();
        S.at(T.t);
      }
      return is();
    },
    settle: (stop) => settle(ctx, stop),
    at: (t) => S.at(t),
    /** at t with every module begun: the first call after a jump makes the plans, the second shows them */
    go(t) { S.at(t); rt.plans?.flush?.(); S.at(t); S.at(t); return X; },
    /** play on by dt minutes, sounds and captions included */
    play(dt) {
      T.frameDelta = dt; T.t = wrap(T.t + dt);
      for (const e of rt.entries) e.nextAt = 0;
      rt.update(); T.frameDelta = 0;
    },
    figures: () => S.figures(),
    /** head, chest, hands and feet of a figure in world metres */
    body(f) {
      if (f.animal) { const h = (/bull|ox|cow/.test(f.role) ? 1.3 : 0.75) * f.scale; return { head: new Vector3(f.x, f.y + h, f.z), chest: new Vector3(f.x, f.y + h * 0.6, f.z), hands: [], feet: new Vector3(f.x, f.y, f.z), top: h }; }
      const P = pose(f), at = (n) => place(f, P.world(P.i(n)).p.clone());
      const palm = (s) => { const w = P.world(P.i(`hand_${s}`)); return place(f, new Vector3(0, -0.09, 0).applyQuaternion(w.q).add(w.p)); };
      const head = at('head'); head.y += 0.12;
      return { head, chest: at('chest'), pelvis: at('pelvis'), neck: at('neck'), hands: [palm('r'), palm('l')], feet: new Vector3(f.x, f.y, f.z) };
    },
    door: (id) => { const u = (ctx.movables.get(`door:${id}`) || ctx.movables.get(id))?.userData; return u ? u.openAmount ?? null : null; },
    close: () => S.close(),
  };
  return X;
}

// ---------------------------------------------------------------- the eye
/** an eye at a stop: { eye, f, r, u } (feet at `at`, site amot; looking at a point or along heading / pitch) */
export function eyeOf({ at, look, heading, pitch = 0 }) {
  const eye = v3(at); eye.y += EYE;
  let h, p;
  if (look) { const d = v3(look).sub(eye); h = Math.atan2(d.x, -d.z); p = Math.atan2(d.y, Math.hypot(d.x, d.z)); } else { h = heading * RAD; p = pitch * RAD; }
  p = Math.max(-28 * RAD, Math.min(28 * RAD, p)); // (the engine's own limit)
  const f = new Vector3(Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)), r = new Vector3(Math.cos(h), 0, Math.sin(h));
  return { eye, f, r, u: new Vector3().crossVectors(r, f), h, p };
}
/** where a point falls in the picture: x, y from -1 to 1 and the depth in metres */
export function project(E, q) {
  const d = q.clone().sub(E.eye), z = d.dot(E.f);
  return { x: d.dot(E.r) / (z * TAN * RATIO), y: d.dot(E.u) / (z * TAN), z };
}
/** the shortest distance between the sight line a→b and an upright man (or beast) at p */
function gap(a, b, p, y0, y1) {
  let best = 9;
  for (let i = 1; i < 24; i++) { const k = i / 24, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k; if (y > y0 - 0.1 && y < y1 + 0.05) best = Math.min(best, Math.hypot(x - p.x, z - p.z)); }
  return best;
}
/** how the eye sees a man: his share of the picture's height, from which side (0 front, 90 side, 180 back), what hides him */
export function sight(X, E, f, others = X.figures(), wall = null) {
  const b = X.body(f), top = project(E, b.head.clone().setY(b.head.y + 0.1)), foot = project(E, b.feet), c = project(E, b.chest);
  if (c.z < 0.3) return { seen: false, share: 0, side: 180, dist: c.z, hands: 0, why: 'behind the eye' };
  const dx = E.eye.x - f.x, dz = E.eye.z - f.z, to = Math.atan2(dx, -dz) / RAD, side = Math.abs(((to - f.h + 540) % 360) - 180);
  const near = others.filter((o) => o.slot !== f.slot && Math.hypot(o.x - E.eye.x, o.z - E.eye.z) < Math.hypot(dx, dz) + 0.6
    && !(o.pose === 'bound' && Math.hypot(o.x - f.x, o.z - f.z) < 0.9));      // (what he has on his arms is what is to be seen)
  const hid = (q) => {
    for (const o of near) { const h = o.animal ? (/bull|ox|cow/.test(o.role) ? 1.4 : 0.8) : 1.78 * o.scale; if (gap(E.eye, q, o, o.y, o.y + h) < (o.animal ? 0.4 : 0.24)) return `${o.owner}/${o.pool}#${o.i}`; }
    return wall && wall(E.eye, q) ? 'a wall' : null;
  };
  const inside = (q) => { const s = project(E, q); return s.z > 0.2 && Math.abs(s.x) < 0.96 && Math.abs(s.y) < 0.96; };
  // his own trunk before his hands
  const own = (q) => b.pelvis && gap(E.eye, q.clone().lerp(E.eye, 0.12), f, f.y + 0.8 * f.scale, f.y + 1.5 * f.scale) < 0.13 && side > 100;
  let hands = 0, why = hid(b.head) || hid(b.chest) || '';
  const headIn = inside(b.head) && !why;
  for (const q of b.hands) { const w = !inside(q) ? 'hand out of the picture' : own(q) ? 'hand behind himself' : hid(q); if (!w) hands++; else why ||= w; }
  return { seen: headIn, share: (top.y - foot.y) / 2, side: Math.round(side), dist: +Math.hypot(dx, dz).toFixed(1), hands, why, x: +c.x.toFixed(2), y: +c.y.toFixed(2) };
}

// ---------------------------------------------------------------- the action
const isPose = (f, what) => samePose(f.pose, what) || samePose(f.slot?._pose, what);
/** who near the eye is in the action at this instant (25 m, before the eye, as the live check counts) */
export function doing(X, E, what, all = false) {
  return X.figures().filter((f) => { if (!isPose(f, what)) return false; const dx = f.x - E.eye.x, dz = f.z - E.eye.z, d = Math.hypot(dx, dz); return all || (d < 25 && (d < 2 || (dx * Math.sin(E.h) - dz * Math.cos(E.h)) / d > 0.55)); });
}
/** is a crowd near the eye in the action (its members are not figures: they are judged from the picture) */
const crowdIn = (X, E, what) => X.S.rt.entries.some((e) => (e.crowds || []).some((c) => c.want && c._pose === what && Math.hypot(c.pos.x - E.eye.x, c.pos.z - E.eye.z) < 25));
/**
 * The begin of a stop's action at or after minute t: { t0 (minute) | null, who (its figure's slot), had (already in it), end }.
 * span: how many seconds to look; step: seconds.
 */
export function begins(X, act, t, E, span, step = 0.5) {
  const [, how, what] = act.match(/^(\w+):(.*)$/), { ctx, heard } = X, dt = step / 60;
  ctx.player.position.copy(E.eye).setY(E.eye.y - EYE);
  ctx.player.heading = E.h / RAD;
  X.at(t);
  for (let i = 0; i < 3; i++) X.play(1e-5);
  if (how === 'pose') {
    const had = new Map(doing(X, E, what).map((f) => [f.slot, f]));
    let many = crowdIn(X, E, what);
    for (let u = 0; u <= span; u += step) {
      X.at(t + u / 60);
      const now = doing(X, E, what), one = now.find((f) => !had.has(f.slot));
      if (one) { let end = u; for (; end < u + 240; end += step) { X.at(t + end / 60); if (!X.figures().some((f) => f.slot === one.slot && isPose(f, what))) break; } return { t0: t + u / 60, after: u, who: one.slot, owner: `${one.owner}/${one.pool}#${one.i}`, had: had.size, len: end - u }; }
      const c = crowdIn(X, E, what);
      if (c && !many) return { t0: t + u / 60, after: u, crowd: true };
      many = c;
      for (const k of [...had.keys()]) if (!now.some((f) => f.slot === k)) had.delete(k);
    }
    return { t0: null, had: had.size };
  }
  if (how === 'door') {
    const d0 = X.door(what);
    if (d0 == null) return { t0: null, why: 'no such movable' };
    for (let u = 0; u <= span; u += step) { X.at(t + u / 60); if (Math.abs(X.door(what) - d0) > 0.01) return { t0: t + u / 60, after: u, d0 }; }
    return { t0: null, d0 };
  }
  heard.length = 0;
  for (let u = 0; u <= span; u += step) { X.play(dt); if (heard.includes(what)) return { t0: t + (u + step) / 60, after: u + step }; }
  return { t0: null, why: heard.length ? `heard ${[...new Set(heard)].join(', ')}` : '' };
}
/** a minute as a stop writes it, from the nearest anchor of the day */
export function clockName(X, t) {
  const z = X.ctx.time.zmanim, d = (a) => ((t - a + 720 + 1440) % 1440) - 720, L = [['alot', z.alot], ['sunrise', z.sunrise], ['sunset', z.sunset], ['tzeit', z.tzeit]].filter((a) => Number.isFinite(a[1])).map(([n, a]) => [n, d(a)]).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]))[0];
  return `${L[0]}${L[1] < 0 ? '' : '+'}${L[1].toFixed(2)}`;
}
