// The camera that follows the action of a stop from the air: "Follow the action" on the tour's card.
//
//   createDrone(app) -> { start(stop, settled, { veiled }), stop(), tick(), running, zoom, debug }
//     start: resolves (true) once the first picture is ready: with veiled the caller holds the veil until then.
//     stop: the camera stays where it is, the lens is the visitor's again. The caller puts him back on his feet.
//
// How it works (docs/decisions/drone.md): the simulation is a pure function of the minute, so the choreography is asked
// beforehand where its people will be (drone/probe.js), the one to follow is chosen for the whole next half minute
// (drone/story.js), and the camera's way is planned through it so that his face and hands are seen, nothing stands
// between, and nothing is hit (drone/plan.js, drone/sight.js). The planning runs in slices of a few milliseconds before the
// simulation's update; the flight itself only reads a line from two arrays. While it flies, ctx.player is in the
// bird's-eye mode with position and heading at the camera. The visitor's own look or step ends it (tours/engine.js).
import { PRIORITY } from '../core/engine.js';
import { EYE_HEIGHT, m2w } from '../core/units.js';
import { createProbe, PT } from './drone/probe.js';
import { createSight } from './drone/sight.js';
import { tellStory } from './drone/story.js';
import { planShot, bodiesOf } from './drone/plan.js';

const DEG = Math.PI / 180, hyp = Math.hypot;
const N = 45, STEP = 0.5;             // what is looked ahead: 45 half seconds
const AGAIN = 9, LAP = 4;             // seconds before its end at which the next stretch is begun, and where it takes over
const SLICE = 3, SLICE_FIRST = 7, SLICE_VEILED = 22; // ms of planning a frame (of a sixtieth of a second: slower frames take more)
const LENS = 50, LENS_ROOM = 60, LENS_TALL = 62;      // degrees: outdoors, in a room, on an upright phone
const ZOOM = [0.5, 2.4];
const VISTA = 25;                     // metres from the stop beyond which a place is looked at from the stop (plan.js glide)
const SWING = Math.cos(30 * DEG), LATE = 12; // the most a new stretch turns the view by gliding; seconds in which a stop's people may still arrive
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrapT = (d) => ((d % 1440) + 2160) % 1440 - 720;

export function createDrone(app) {
  const { ctx } = app;
  let probe = null, sight = null, on = false;
  let stop = null, stand = null, standHeading = 0;
  let cur = null, next = null;       // { plan, story, bodies }
  let job = null;                    // { gen, first, resolve }
  const slip = { x: 0, y: 0, z: 0, X: 0, Y: 0, Z: 0, on: 0 }; // where the last line was when this one took over, less this one: it dies away
  let s = 0, zoom = 1, zoomNow = 1, offX = 0, offY = 0, lens0 = 0, blind = 0, clock = 0, retry = 0;
  const pos = { x: 0, y: 0, z: 0 }, aim = { x: 0, y: 0, z: 0 }, P7 = new Float64Array(PT);
  const stats = { plans: 0, ms: 0, peak: 0, blind: 0, sliceMax: 0, sliceFly: 0 };

  // ---------------- planning, in slices
  function* work({ t0, from, opening, wasLead }) {
    const T = ctx.time, still = !!app.reducedMotion?.(), speed = T.paused ? 0 : clamp(T.speed || 1, 0, 60);
    sight.from(stand);
    sight.refresh(stand, 60, true);
    const story = yield* tellStory(ctx, probe, stop, { t0, speed, n: N, step: STEP, stand, heading: standHeading, wasLead, inside: sight.inLeaf });
    const f = story.focus;
    // (the next one to follow is somewhere else: a cut to him, no flight across the court)
    if (from?.aim && story.kind === 'people' && story.any && story.tracks[story.lead[0]].key !== wasLead && hyp(story.chest[0] - from.aim.x, story.chest[2] - from.aim.z) > 3.5) from = null;
    // (the moon, or a hill across the valley: the camera stays about the stop, and what is near it is what matters)
    const far = story.kind === 'place' && hyp(f.x - stand.x, f.z - stand.z) > VISTA, home = far ? stand : f;
    sight.refresh([stand, f], 60);
    // (what a place stop points at is often the middle of something solid: the side of it one sees from the stop)
    if (story.kind !== 'people') {
      const x = stand.x, y = stand.y + EYE_HEIGHT, z = stand.z, L = hyp(f.x - x, f.y - y, f.z - z);
      if (L > 2 && !sight.clear(x, y, z, f.x, f.y, f.z, 0.3)) {
        let q = 0.5;
        while (q < 0.7 * L && !sight.clear(x, y, z, f.x, f.y, f.z, q)) q += 0.25;
        if (q < 0.7 * L) { f.x += ((x - f.x) * q) / L; f.y += ((y - f.y) * q) / L; f.z += ((z - f.z) * q) / L; }
      }
      yield;
    }
    // (the middle of where he goes, and as far round as the camera will be)
    let c = home, reach = 14;
    if (story.kind === 'people') {
      const C = story.chest, m = 3 * (N - 1), h = 3 * (N >> 1);
      c = f.clone().set((C[0] + C[m] + C[h]) / 3, (C[1] + C[m + 1] + C[h + 1]) / 3, (C[2] + C[m + 2] + C[h + 2]) / 3);
      reach = Math.min(24, 12 + 0.5 * hyp(C[m] - C[0], C[m + 2] - C[2]));
    } else reach = far ? 24 : Math.min(24, 8 + story.radius);
    yield* sight.survey(c, reach);
    const others = [];
    // (those of other modules and of the crowds near by stand still for the plan)
    const mine = new Set(story.tracks.map((x) => x.slot));
    for (const e of ctx.schedule?.runtime?.entries || []) if (e.relevant) for (const p of e.pools) for (const q of p.slots) if (q.want && q.placed && !mine.has(q) && hyp(q.pos.x - home.x, q.pos.z - home.z) < 30) others.push(q.pos.x, q.pos.y, q.pos.z, p.spec?.animal ? 0.9 : 1.7, -1);
    for (const c of ctx.people?.system?.crowds || []) if (c?.visible && c.x) for (let i = 0; i < c.count; i++) if (hyp(c.x[i] - home.x, c.z[i] - home.z) < 25) others.push(c.x[i], c.y[i], c.z[i], 1.7, -1);
    const bodies = bodiesOf(story, others);
    yield;
    const cam = ctx.camera, tall = cam.aspect < 0.8, room = sight.roomAt(f.x, f.y, f.z);
    const sun = T.sun?.altitude > 2 ? T.sun.dir : null;
    const plan = yield* planShot(story, sight, {
      fov: tall ? LENS_TALL : room ? LENS_ROOM : LENS, aspect: cam.aspect || 1.6, free: freeShare(), sun, still, from, opening, bodies,
    });
    return { plan, story, bodies, company: story.kind === 'people' ? 0 : company(f) };
  }
  /** how many of the schedule's people stand within a dozen metres */
  function company(f) {
    let m = 0;
    for (const e of ctx.schedule?.runtime?.entries || []) if (e.relevant) for (const p of e.pools) for (const q of p.slots) if (q.want && q.placed && Math.abs(q.pos.y - f.y) < 7 && hyp(q.pos.x - f.x, q.pos.z - f.z) < 12) m++;
    return m;
  }
  function begin(o) {
    job?.resolve?.(false);
    job = { ...o, gen: work(o), ms: 0, resolve: o.resolve || null };
  }
  function slice(dt = 0.016) {
    if (!on || !job) return;
    const t0 = performance.now(), most = job.veiled ? SLICE_VEILED : (cur ? SLICE : SLICE_FIRST) * clamp(dt * 60, 1, 4);
    let r = null;
    try { do r = job.gen.next(); while (!r.done && performance.now() - t0 < most); } catch (e) { console.error('[drone] plan', e); const j = job; job = null; retry = 3; j.resolve?.(false); return; }
    const ms = performance.now() - t0;
    job.ms += ms; stats.ms += ms; stats.sliceMax = Math.max(stats.sliceMax, ms); if (cur) stats.sliceFly = Math.max(stats.sliceFly, ms);
    if (!r.done) return;
    const j = job;
    job = null;
    stats.plans++; stats.peak = Math.max(stats.peak, j.ms);
    r.value.t0 = j.t0; r.value.at = j.at;
    if (j.first || !cur) { cur = r.value; next = null; slip.on = 0; s = clampS(sinceStart(cur)); snapLens(); j.resolve?.(true); } else next = r.value;
  }
  const speedOf = () => (ctx.time.paused ? 0 : ctx.time.speed || 1);
  const endOf = (c) => (c.plan.m - 1) * c.plan.dt;
  const sinceStart = (c) => (c.story.speed > 0 ? (wrapT(ctx.time.t - c.t0) * 60) / c.story.speed : 0);
  const clampS = (x) => clamp(x, 0, 1e4);

  // ---------------- the picture
  function freeShare() { const f = app.layout?.free || {}, W = innerWidth || 1, H = innerHeight || 1; return { w: 1 - ((f.l || 0) + (f.r || 0)) / W, h: 1 - ((f.t || 0) + (f.b || 0)) / H }; }
  function lens(v) { const c = ctx.camera; if (Math.abs(c.fov - v) < 0.01) return; c.fov = v; c.updateProjectionMatrix(); }
  function snapLens() { lens(cur.plan.fov); }
  /** the line at second x: a cubic through its points, which stops short at a cut */
  function along(plan, x) {
    const { pos: P, aim: A, cut, m, dt } = plan, u = clamp(x / dt, 0, m - 1), i = Math.min(m - 1, Math.floor(u));
    let f = u - i, j = Math.min(m - 1, i + 1);
    if (j !== i && cut[j]) { j = i; f = 0; }
    const h = i > 0 && !cut[i] ? i - 1 : i, l = j < m - 1 && !cut[j + 1] ? j + 1 : j;
    const f2 = f * f, f3 = f2 * f, a = -0.5 * f3 + f2 - 0.5 * f, b = 1.5 * f3 - 2.5 * f2 + 1, c = -1.5 * f3 + 2 * f2 + 0.5 * f, d = 0.5 * f3 - 0.5 * f2;
    pos.x = a * P[3 * h] + b * P[3 * i] + c * P[3 * j] + d * P[3 * l]; pos.y = a * P[3 * h + 1] + b * P[3 * i + 1] + c * P[3 * j + 1] + d * P[3 * l + 1]; pos.z = a * P[3 * h + 2] + b * P[3 * i + 2] + c * P[3 * j + 2] + d * P[3 * l + 2];
    aim.x = a * A[3 * h] + b * A[3 * i] + c * A[3 * j] + d * A[3 * l]; aim.y = a * A[3 * h + 1] + b * A[3 * i + 1] + c * A[3 * j + 1] + d * A[3 * l + 1]; aim.z = a * A[3 * h + 2] + b * A[3 * i + 2] + c * A[3 * j + 2] + d * A[3 * l + 2];
  }
  function fly(dt) {
    if (!on) return;
    const pl = ctx.player, cam = ctx.camera;
    if (pl.mode !== 'fly') return;
    clock += dt;
    if (!cur) {
      if (!job && (retry -= dt) <= 0 && retry > -1) begin({ t0: ctx.time.t, first: true, opening: true });
      return;
    }
    // where on the line: the simulation's own clock, so that the camera is with the man it was planned for
    const v = speedOf(), c0 = cur;
    if (c0.story.speed > 0 && v > 0) s = sinceStart(c0); else s += dt;
    // the clock was moved, or runs at another pace: another story
    if ((Math.abs(v - c0.story.speed) > 0.01 && !(c0.story.speed === 0 && v === 0)) || s < -0.6 || s > endOf(c0) + 6) { if (!job?.first) begin({ t0: ctx.time.t, first: true, from: v !== c0.story.speed && s > -0.6 && s < endOf(c0) + 6 ? here() : null, opening: false }); }
    s = clampS(s);
    const end = endOf(c0);
    if (next && s >= next.at - 1e-3) {
      // (a stretch that came late begins a little into itself: the difference is let out over a second or two)
      along(c0.plan, s);
      const x = pos.x, y = pos.y, z = pos.z, X = aim.x, Y = aim.y, Z = aim.z;
      cur = next; next = null; s = c0.story.speed > 0 ? clampS(sinceStart(cur)) : 0;
      along(cur.plan, s);
      const d = hyp(x - pos.x, y - pos.y, z - pos.z);
      const ax = X - x, ay = Y - y, az = Z - z, bx = aim.x - pos.x, by = aim.y - pos.y, bz = aim.z - pos.z;
      const face = (ax * bx + ay * by + az * bz) / (hyp(ax, ay, az) * hyp(bx, by, bz) || 1);
      // (far off, or another way round: a cut and not a swing)
      slip.on = d < 3 && face > SWING && !app.reducedMotion?.() ? 1 : 0;
      slip.x = x - pos.x; slip.y = y - pos.y; slip.z = z - pos.z; slip.X = X - aim.x; slip.Y = Y - aim.y; slip.Z = Z - aim.z;
    }
    else if (!next && !job && s > end - AGAIN) {
      const at = Math.max(s + 1.5, end - LAP), k = Math.min(N - 1, Math.round(at / STEP));
      along(c0.plan, at);
      const lead = c0.story.lead ? c0.story.tracks[c0.story.lead[k]]?.key : null;
      begin({ t0: (c0.t0 + (at * c0.story.speed) / 60 + 1440) % 1440, from: { pos: { ...pos }, aim: { ...aim } }, wasLead: lead, opening: false, at });
    }
    along(cur.plan, s);
    if (slip.on > 0) {
      slip.on = Math.max(0, slip.on - dt / 2.2);
      const u = slip.on * slip.on * (3 - 2 * slip.on);
      pos.x += slip.x * u; pos.y += slip.y * u; pos.z += slip.z * u; aim.x += slip.X * u; aim.y += slip.Y * u; aim.z += slip.Z * u;
    }
    // the visitor's wheel: nearer or farther along the same line of sight
    zoomNow += (zoom - zoomNow) * (1 - Math.exp(-dt / 0.18));
    if (Math.abs(zoomNow - 1) > 0.004) {
      const dx = pos.x - aim.x, dy = pos.y - aim.y, dz = pos.z - aim.z, d = hyp(dx, dy, dz) || 1;
      let z = Math.max(zoomNow, Math.min(1, 1.3 / d));
      if (z > 1) { let q = z; for (let i = 0; i < 5 && !sight.clear(pos.x, pos.y, pos.z, aim.x + dx * (q + 0.45 / d), aim.y + dy * (q + 0.45 / d), aim.z + dz * (q + 0.45 / d), 0); i++) q = 1 + (q - 1) * 0.6; z = q; }
      pos.x = aim.x + dx * z; pos.y = aim.y + dy * z; pos.z = aim.z + dz * z;
    }
    // the picture's middle is the middle of what the card leaves free
    const f = app.layout?.free, tan = Math.tan((cam.fov * DEG) / 2), W = innerWidth || 1, H = innerHeight || 1;
    const wx = f ? (f.l - f.r) / W : 0, wy = f ? (f.b - f.t) / H : 0, q = clock < 0.2 ? 1 : 1 - Math.exp(-dt / 0.5);
    offX += (wx - offX) * q; offY += (wy - offY) * q;
    const dx = aim.x - pos.x, dy = aim.y - pos.y, dz = aim.z - pos.z, flat = hyp(dx, dz);
    const pitch = clamp(Math.atan2(dy, flat) - Math.atan(offY * tan), -1.45, 1.45);
    const yaw = Math.atan2(-dx, -dz) + Math.atan((offX * tan * (cam.aspect || 1)) / Math.max(0.3, Math.cos(pitch)));
    pl.velocity?.set?.(0, 0, 0);
    pl.position.set(pos.x, pos.y - EYE_HEIGHT, pos.z);
    pl.setLook(-yaw / DEG, pitch / DEG);
    cam.position.set(pos.x, pos.y, pos.z);
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
    guard(dt);
  }
  const here = () => { const c = ctx.camera; return { pos: { x: c.position.x, y: c.position.y, z: c.position.z }, aim: { ...aim } }; };

  /** a few times a second: is the man really there, and seen? (another module's man may have stepped in between) */
  let tick4 = 0, tick1 = 0;
  function guard(dt) {
    if ((tick4 += dt) < 0.25) return;
    const d = tick4;
    tick4 = 0;
    const S = cur.story;
    // a door leaf or a curtain that comes to where the camera is: away from it, by a cut
    if ((tick1 += d) > 0.5 && !job?.first) {
      tick1 = 0;
      sight.refresh([pos, S.focus], 60);
      if (sight.stale || sight.gap(pos.x, pos.y, pos.z) < 0.1) { next = null; begin({ t0: ctx.time.t, first: true, from: null, opening: false }); return; }
    }
    if (job?.first) return;
    // (a feast's people may be made ready only when its day is come: once they stand there, they are the story)
    if (S.kind !== 'people') {
      if (clock > LATE || !stop.event || /^(thing|place|crowd)$/.test(S.hint?.subject || '') || /^(door|cue):/.test(stop.act || '')) return;
      const m = company(S.focus);
      if (m > cur.company && (!cur.company || m > cur.company + 2)) { next = null; begin({ t0: ctx.time.t, first: true, from: null, opening: false }); }
      return;
    }
    const k = clamp(Math.round(s / STEP), 0, N - 1), tr = S.tracks[S.lead[k]], sl = tr?.slot;
    let ok = true;
    if (sl?.actor && sl.want) {
      probe.points(sl, sl.actor, P7);
      ok = sight.clear(pos.x, pos.y, pos.z, P7[3], P7[4], P7[5], 0.2) && hyp(P7[3] - S.head[3 * k], P7[5] - S.head[3 * k + 2]) < 1.5;
    } else ok = !tr || !tr.on[k];
    blind = ok ? 0 : blind + d;
    if (!ok) stats.blind += d;
    if (blind > 1.2 && !job && cur.plan.seen[k] > 0.4) { blind = -4; begin({ t0: ctx.time.t, first: true, from: app.reducedMotion?.() ? null : here(), opening: false, wasLead: tr?.key }); }
  }

  // ---------------- nearer and farther: the wheel, or two fingers
  const byWheel = (e) => { if (!on) return; e.preventDefault(); setZoom(zoom * Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 24 : 1), -240, 240) * 0.0014)); };
  const fingers = new Map();
  let span = 0;
  const spread = () => { const [a, b] = [...fingers.values()]; return hyp(a.x - b.x, a.y - b.y) || 1; };
  const finger = (e) => {
    if (!on || e.pointerType !== 'touch') return;
    if (e.type === 'pointerdown') { if (e.target !== ctx.renderer.domElement) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); span = fingers.size === 2 ? spread() : 0; return; }
    const p = fingers.get(e.pointerId);
    if (!p) return;
    if (e.type !== 'pointermove') { fingers.delete(e.pointerId); span = 0; return; }
    p.x = e.clientX; p.y = e.clientY;
    if (fingers.size !== 2 || !span) return;
    e.stopImmediatePropagation(); // (not a look round)
    const n = spread();
    setZoom((zoom * span) / n);
    span = n;
  };
  const TOUCH = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
  function setZoom(z) { zoom = clamp(z, ZOOM[0], ZOOM[1]); }
  function listen(yes) {
    const el = ctx.renderer?.domElement, f = yes ? 'addEventListener' : 'removeEventListener';
    el?.[f]('wheel', byWheel, { passive: false });
    for (const k of TOUCH) window[f](k, finger, true);
  }

  // the clock was set (the engine does so at a stop, the visitor on the dial): what was planned is for another hour
  ctx.bus.on('time:jump', () => { if (on && cur) { next = null; begin({ t0: ctx.time.t, first: true, opening: false }); } });
  ctx.engine.onUpdate(slice, PRIORITY.sim - 1);
  ctx.engine.onUpdate(fly, PRIORITY.player + 1);

  return {
    /** follow what happens at a stop. The visitor stands there; or, with resume, the camera is still in the air near it */
    start(st, settled, { veiled = false, resume = false } = {}) {
      probe ||= createProbe(ctx, { m2w });
      sight ||= createSight(ctx);
      const pl = ctx.player;
      stop = { ...(settled || st), drone: st?.drone, act: st?.act, find: st?.find };
      if (!resume || !stand) { stand = pl.position.clone(); standHeading = pl.heading; }
      if (!on) { lens0 = ctx.settings?.get?.('fov') || ctx.camera.fov; listen(true); }
      on = true;
      cur = next = null; slip.on = 0; blind = 0; clock = 0; zoomNow = zoom; retry = 0;
      pl.setMode('fly');
      pl.velocity?.set?.(0, 0, 0);
      return new Promise((resolve) => { begin({ t0: ctx.time.t, first: true, opening: !resume, from: resume && !app.reducedMotion?.() ? { pos: { ...ctx.camera.position }, aim: null } : null, veiled, resolve }); });
    },
    stop() {
      if (!on) return;
      on = false;
      job?.resolve?.(false);
      job = cur = next = null;
      fingers.clear(); span = 0;
      listen(false);
      if (lens0) lens(lens0);
    },
    get running() { return on; },
    get zoom() { return zoom; },
    set zoom(z) { setZoom(z); },
    debug: { stats, get cur() { return cur; }, get next() { return next; }, get job() { return job; }, get s() { return s; }, get sight() { return sight; }, get probe() { return probe; } },
  };
}
