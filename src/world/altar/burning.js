// What burns on the altar's fires, drawn (altar-fire): ctx.altarFire. The rites hand over every part at the moment it leaves
// a kohen's hand; from then on it is this module's: its flight, its rest among the logs, its searing, charring and shrinking,
// the small flames that feed on it, until it is ash. All of it a pure function of the clock (burn-plan.js), so the day can
// be scrubbed.
//
//   ctx.altarFire.lay(owner, items)   what `owner` (a choreo's id) throws on the fire on this date; replaces its former list.
//                                     item: { name (a prop or a burn shape, burn-shapes.js), t (minute it leaves the hand),
//                                     from [X, Y, Z] (site amot), h (its heading there), near [X, Y]?, burn? (minutes), turns?,
//                                     pile? 'great' | 'incense' }. Minutes before 0 are the evening before.
//                                     tag? (for aside()), night? (laid again by its owner for the evening before)
//   ctx.altarFire.aside(tag, {…})     draws the part so tagged to the altar's side and back (Tamid 2:1, 2:5)
//   ctx.altarFire.clear(owner)
//   ctx.altarFire.aim(owner, i)       { X, Y, Z, h } where item i will lie: for the thrower's eyes and the turner's fork
//   ctx.altarFire.list(t)             what lies there at minute t: [{ owner, name, X, Y, Z, char, size }]
import {
  InstancedMesh, InstancedBufferAttribute, MeshStandardMaterial, BufferGeometry, Matrix4, Vector3, DynamicDrawUsage, Group,
} from 'three';
import { BurnPlan, AMAH, shapeOf, burnState, burnsFor, FLIGHT, LEFTOVER, pileField, incenseField } from './burn-plan.js';
import { burnGeometry, burnName, lieOf } from './burn-shapes.js';
import { fromParams } from './pile-shape.js';

const LICKS = 26;                                     // small flames shared out among what burns

function flesh() {
  const m = new MeshStandardMaterial({ name: 'altar:burning', color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true });
  const U = { bnTime: { value: 0 }, bnGlow: { value: 0 } };
  m.userData.U = U;
  m.customProgramCacheKey = () => 'altar-burning-1';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 bPart;                                  // roughness, how fat, how near an edge
attribute vec4 bState;                                 // brown, char, gloss, ember
attribute vec2 bMore;                                  // ash, seed
varying vec3 vBPart; varying vec4 vBState; varying vec3 vBMore; varying vec3 vBPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBPart = bPart; vBState = bState; vBPos = position;
#ifdef USE_INSTANCING
  vBMore = vec3(bMore, normalize((mat3(instanceMatrix) * objectNormal)).y);
#else
  vBMore = vec3(bMore, objectNormal.y);
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float bnTime, bnGlow;
varying vec3 vBPart; varying vec4 vBState; varying vec3 vBMore; varying vec3 vBPos;
float bnHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bnNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bnHash(i), bnHash(i + vec3(1, 0, 0)), f.x), mix(bnHash(i + vec3(0, 1, 0)), bnHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(bnHash(i + vec3(0, 0, 1)), bnHash(i + vec3(1, 0, 1)), f.x), mix(bnHash(i + vec3(0, 1, 1)), bnHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 bnP = vBPos + vBMore.y * 3.7;
float bnA = bnNoise(bnP * 26.0), bnB = bnNoise(bnP * 85.0 + 4.0);
// seared: the lean darkens to brown, the fat to gold; soot settles on it in patches
vec3 bnRoast = mix(vec3(0.16, 0.062, 0.026), vec3(0.42, 0.2, 0.062), vBPart.y) * (0.7 + 0.6 * bnA);
diffuseColor.rgb = mix(diffuseColor.rgb, bnRoast * (0.45 + 0.75 * dot(diffuseColor.rgb, vec3(0.4))), vBState.x * (0.55 + 0.45 * smoothstep(0.25, 0.6, bnA + 0.3 * vBPart.z)));
// charred from the edges and from below, in creeping patches
float bnEdge = 0.42 * vBPart.z + 0.3 * (0.5 - 0.5 * vBMore.z) + 0.34 * bnA + 0.1 * bnB;
float bnC = smoothstep(0.0, 0.16, vBState.y * 1.3 - (1.0 - bnEdge));
float bnRidge = abs(bnA - 0.5) * 2.0, bnCrack = 1.0 - smoothstep(0.03, 0.16, bnRidge * (0.6 + 0.8 * bnB));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.014, 0.012) * (0.6 + 1.1 * bnB), bnC);
float bnAsh = bnC * vBMore.x * smoothstep(0.35, 0.75, bnB * 0.6 + 0.5 * bnA + 0.35 * vBMore.z);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.325, 0.31), bnAsh * 0.85);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
// melted fat runs and bubbles: small bright beads that come and go
float bnBub = smoothstep(0.62, 0.8, bnNoise(bnP * 130.0 + vec3(0.0, -bnTime * 1.3, 0.0)));
roughnessFactor = mix(vBPart.x, 0.16 + 0.25 * bnBub, vBState.z * (0.35 + 0.65 * vBPart.y));
roughnessFactor = mix(roughnessFactor, 0.9, max(bnC, bnAsh));
diffuseColor.rgb += 0.05 * bnBub * vBState.z * vBPart.y * (1.0 - bnC);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ // what glows: the cracks of the crust and its creeping edge
  float bnRim = bnC * (1.0 - bnC) * 4.0;
  float bnE = vBState.w * (bnC * bnCrack * (1.0 - 0.7 * bnAsh) + 0.5 * bnRim) * (0.75 + 0.25 * sin(bnTime * 2.3 + bnA * 19.0)) * (0.35 + 0.65 * smoothstep(0.9, -0.3, vBMore.z));
  totalEmissiveRadiance += vec3(1.0, 0.2, 0.028) * bnE * bnGlow;
}`);
  };
  return m;
}

export function createBurning(A) {
  const { ctx } = A;
  const area = fromParams(A.el('altar.maarachah-area').params);
  const root = new Group();
  root.name = 'altar:burning';
  A.group.add(root);
  const mat = flesh();
  // the full shapes only for who stands by the fire (on the altar's top), where the machine can: from the court the others do
  let level = 1;
  const heart = new Vector3((area.great.min[0] + area.great.max[0]) / 2 * AMAH, area.great.max[2] * AMAH, -(area.great.min[1] + area.great.max[1]) / 2 * AMAH);
  const lod = () => {
    const d = (ctx.quality?.detail ?? 1) >= 1 && ctx.camera ? ctx.camera.getWorldPosition(_k).distanceTo(heart) : Infinity;
    if (level ? d < 11 : d > 13) level = 1 - level;
    return level;
  };
  const shapes = new Map(), draws = new Map(), owners = new Map();
  /** a shape: its geometry about its middle (world axes) and its points for the contact */
  const shape = (name) => {
    let s = shapes.get(name);
    if (!s) {
      const g = burnGeometry(name, 1), p = g.attributes.position.array, v = new Float32Array(p.length);
      for (let i = 0; i < p.length; i += 3) { v[i] = p[i] / AMAH; v[i + 1] = -p[i + 2] / AMAH; v[i + 2] = p[i + 1] / AMAH; }
      shapes.set(name, (s = shapeOf(v, g.index.array, lieOf(name))));
      s.y0 = g.userData.turned ? -Math.PI / 2 : 0;      // (its length was along the hand)
      g.dispose();
    }
    return s;
  };
  let last = NaN;
  // The plan is worked out in a worker (burn.worker.js): on the page's own thread it held up every frame for seconds after
  // the boot and after each change of the day, and everything that moves with it, the map first of all. Until the new plan
  // has come as far as the hour, the old one of the same day is drawn. Without a worker (Node, a picture) it is done here.
  let plan = new BurnPlan(area, shape), next = null, worker = null, jobs = 0, fresh = false;
  const sent = new Set();
  const covers = (P, t) => P.solved >= P.items.length || P.items[P.solved].t > t;
  try {
    if (typeof Worker === 'function' && !ctx.params?.shot) worker = new Worker(new URL('./burn.worker.js', import.meta.url), { type: 'module', name: 'mikdash-burning' });
  } catch { worker = null; }
  if (worker) {
    worker.onmessage = ({ data }) => {
      const P = next || plan;
      if (P.job !== data.id) return;
      for (const [k, r] of data.done) { const it = P.items[k]; if (!it.pose) Object.assign(it, r, { pose: r.keys[0], under: [] }); }
      if (data.done.length) P.kept = true;
      while (P.solved < P.items.length && P.items[P.solved].pose) P.solved++;
      last = NaN;
    };
    worker.onerror = (e) => { e.preventDefault?.(); console.warn('[altar] the burning is worked out on the page itself', e.message || ''); worker = null; last = NaN; };
  }
  /** hand the day's list to the worker */
  function ask(P, items) {
    const names = [...new Set(P.items.map((it) => it.name))].filter((n) => !sent.has(n));
    P.job = ++jobs;
    worker.postMessage({ id: P.job, area, items, fresh, shapes: names.map((n) => [n, shape(n)]) });
    names.forEach((n) => sent.add(n));
    fresh = false;
  }
  /** the plan of the list as it is now, whether or not it is drawn yet */
  const newest = () => { if (next) { plan = next; next = null; last = NaN; } return plan; };
  const moves = new Map(), seedOf = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h & 0xffff; };
  let day = null, dirty = false, licks = null, live = !!ctx.params?.shot;
  const burning = [];
  const _o = {}, _s = {}, _m = new Matrix4(), _k = new Vector3(), _bx = new Vector3(), _by = new Vector3(), _bz = new Vector3();

  function draw(name, l) {
    const key = l ? name : `${name}+`;
    let d = draws.get(key);
    if (!d) {
      const g0 = burnGeometry(name, l), g = new BufferGeometry();
      for (const k of ['position', 'normal', 'color', 'bPart']) g.setAttribute(k, g0.attributes[k]);
      g.setIndex(g0.index);
      d = { name, g, mesh: null, n: 0, cap: 0 };
      draws.set(key, d);
    }
    return d;
  }
  function room(d, n) {
    if (n <= d.cap) return;
    d.cap = Math.max(4, n + 2);
    const was = d.mesh && { m: d.mesh.instanceMatrix.array, s: d.state.array, b: d.more.array };
    if (d.mesh) { root.remove(d.mesh); d.mesh.dispose(); }
    d.state = new InstancedBufferAttribute(new Float32Array(d.cap * 4), 4).setUsage(DynamicDrawUsage);
    d.more = new InstancedBufferAttribute(new Float32Array(d.cap * 2), 2).setUsage(DynamicDrawUsage);
    d.g.setAttribute('bState', d.state);
    d.g.setAttribute('bMore', d.more);
    d.mesh = new InstancedMesh(d.g, mat, d.cap);
    d.mesh.name = `altar:burning:${d.name}`;
    d.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    d.mesh.frustumCulled = false;
    d.mesh.castShadow = d.mesh.receiveShadow = true;
    // (it grows in the middle of a frame's writing: what is written stays)
    if (was) { d.mesh.instanceMatrix.array.set(was.m); d.state.array.set(was.s); d.more.array.set(was.b); }
    root.add(d.mesh);
  }
  /** the part's matrix: plan pose → world (the plan's X, Y, Z are the world's x, −z, y) */
  function place(o, size) {
    // the columns: the piece's own axes (east, up, south as modelled) turned by yaw, roll about its long axis, then tilted
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw), a = Math.cos(o.roll), b = Math.sin(o.roll);
    const kx = 1 / Math.sqrt(1 + o.sx * o.sx), ky = 1 / Math.sqrt(1 + o.sy * o.sy);
    const ax = (x, y, z, out) => {                    // site vector → woodpile.js turn(), tilted() → world
      const y1 = y * a - z * b, z1 = y * b + z * a, X = x * c - y1 * s, Y = x * s + y1 * c;
      return out.set(X * kx - o.sx * kx * z1, o.sx * kx * X + o.sy * ky * Y + z1 * kx * ky, -(Y * ky - o.sy * ky * z1));
    };
    ax(1, 0, 0, _bx); ax(0, 0, 1, _by); ax(0, -1, 0, _bz);
    _m.makeBasis(_bx, _by, _bz);
    _m.scale(_k.set(size, size, size));
    _m.setPosition(o.X * AMAH, o.Z * AMAH, -o.Y * AMAH);
    return _m;
  }

  function update(t, time) {
    mat.userData.U.bnTime.value = time;
    mat.userData.U.bnGlow.value = 900 * (ctx.fx?.emissionScale ?? ctx.env?.preExposure ?? 1);
    const date = ctx.time?.dateString;
    let other = false;
    if (date !== day) { day = date; dirty = true; other = true; }
    if (dirty) {
      dirty = false; last = NaN;
      const all = [];
      // (a rite that is not of this date has laid nothing for it: its last list is of another day)
      for (const [owner, o] of owners) if (o.date !== date) owners.delete(owner);
      for (const [owner, { items }] of owners) items.forEach((it, i) => all.push({ ...it, name: burnName(it.name), owner, i, key: `${owner}:${i}`, seed: it.seed ?? seedOf(owner) + i }));
      // what still lies there at midnight lies there in the small hours: the evening before was as this one
      for (const it of all.slice()) if (!it.night && it.t >= 0 && it.t + (it.burn ?? burnsFor(it.name) * (it.pace ?? 1)) > 1440) all.push({ ...it, t: it.t - 1440, turns: it.turns?.map((q) => q - 1440), key: `${it.key}y`, i: -1 - it.i });
      const asides = all.filter((it) => it.tag && moves.has(it.tag));
      for (const it of asides) it.aside = moves.get(it.tag);
      // (the same part before midnight, `<tag>~`: it burns at the pace it will have after it)
      for (const it of all) { const S = it.tag?.endsWith('~') && moves.get(it.tag.slice(0, -1)); if (S) it.burn = (S.off + 1440 - it.t - FLIGHT) / LEFTOVER; }
      if (worker) {
        const P = new BurnPlan(area, shape);
        P.set(all);
        if (other || !plan.items.length) { plan = P; next = null; } else next = P;
        try { ask(P, all); } catch (e) { console.warn('[altar] burning', e); worker = null; }
      } else { next = null; plan.set(all); }
    }
    if (next && (covers(next, t) || !worker)) newest();
    if (!licks && ctx.fx?.licks) { licks = ctx.fx.licks(LICKS); last = NaN; }
    const was = level, lv = lod();
    if (t === last && lv === was) return;
    const moved = t !== last || lv !== was;
    last = t;
    if (moved) {
      // (after a jump of the clock, over a few frames)
      if (!worker && !plan.upTo(t, live && !ctx.params?.shot ? 25 : Infinity)) last = NaN;
      for (const d of draws.values()) d.n = 0;
      let nl = 0;
      burning.length = 0;
      for (let k = 0; k < plan.solved; k++) {
        const it = plan.items[k], o = plan.at(k, t, _o);
        if (!o) continue;
        const st = burnState(Math.max(0, o.age), it.burn, _s), S = shape(it.name), d = draw(it.name, lv), i = d.n++;
        room(d, d.n);
        place(o, st.size);
        d.mesh.setMatrixAt(i, _m);
        d.state.setXYZW(i, st.brown, st.char, st.gloss, o.off ? st.ember * 0.35 : st.ember);
        d.more.setXY(i, st.ash, ((it.t * 7.13 + it.i * 1.71) % 10 + 10) % 10);
        if (o.air >= 1 && !o.off && st.flame > 0.02) burning.push(o.X, o.Y, o.Z, S.r * st.size, st.flame, it.i + it.t % 1);
      }
      for (const d of draws.values()) if (d.mesh) {
        d.mesh.count = d.n; d.mesh.visible = d.n > 0;
        d.mesh.instanceMatrix.needsUpdate = d.state.needsUpdate = d.more.needsUpdate = true;
      }
      // the flames that feed on them: two for each while there are few, one when many
      if (licks) {
        const n = burning.length / 6, per = n * 2 <= LICKS ? 2 : 1, step = Math.max(1, n * per / LICKS);
        for (let q = 0; q < n * per && nl < LICKS; q += step, nl++) {
          const b = Math.floor(q / per) * 6, a = q * 2.4 + burning[b + 5] * 6, r = burning[b + 3] * 0.45 * (per - 1 ? 1 : 0.4), f = burning[b + 4];
          const X = burning[b] + Math.cos(a) * r, Y = burning[b + 1] + Math.sin(a) * r, w = (0.24 + 0.32 * burning[b + 3] * AMAH) * (0.8 + 0.4 * ((q * 0.618) % 1));
          licks.set(nl, X * AMAH, burning[b + 2] * AMAH - 0.05, -Y * AMAH, w * (0.6 + 0.4 * f), w * 1.75 * (0.5 + 0.5 * f), f);
        }
        for (let q = nl; q < LICKS; q++) licks.set(q, 0, -100, 0, 0.001, 0.001, 0);
      }
    }
  }

  const api = {
    lay(owner, items) { owners.set(owner, { date: ctx.time?.dateString, items: items || [] }); dirty = true; },
    /** the part laid with `tag` drawn aside from the fire and put back (burn-plan.js `aside`); null: it is not */
    aside(tag, a) { if (a) moves.set(tag, a); else moves.delete(tag); dirty = true; },
    /** the wood's height (site Z) under something `r` amot round (X, Y) on a pile: 'great' | 'incense' */
    top(pile, X, Y, r = 0) {
      const F = pile === 'incense' ? incenseField(area) : pileField(area);
      let h = F.at(X, Y);
      for (let b = 0; b < 8 && r; b++) h = Math.max(h, F.at(X + Math.cos(b * 0.785) * r, Y + Math.sin(b * 0.785) * r));
      return h - 0.03;
    },
    clear(owner) { if (owners.delete(owner)) dirty = true; },
    aim(owner, i) {
      if (dirty) update(Number.isFinite(last) ? last : 0, 0);
      newest();
      const k = plan.items.findIndex((it) => it.owner === owner && it.i === i);
      if (k < 0) return null;
      plan.upTo(plan.items[k].t);
      const p = plan.items[k].pose;
      return { X: p.X, Y: p.Y, Z: p.Z, h: (-(plan.items[k].yaw - shape(plan.items[k].name).y0) * 180) / Math.PI };
    },
    list(t = ctx.time?.t ?? 0) {
      if (dirty) update(t, 0);
      newest().upTo(t);
      const out = [];
      for (let k = 0; k < plan.solved; k++) { const it = plan.items[k], o = plan.at(k, t, {}); if (o) { const s = burnState(Math.max(0, o.age), it.burn, {}); out.push({ owner: it.owner, name: it.name, X: o.X, Y: o.Y, Z: o.Z, air: o.air, off: o.off, age: o.age, char: s.char, size: s.size, flame: s.flame }); } }
      return out;
    },
    get plan() { return newest(); }, area, root, material: mat,
    /** the plan has come as far as the hour */
    get ready() { return !dirty && !next && covers(plan, ctx.time?.t ?? 0); },
  };
  // the parts have come (people/limbs.js): the same things, in their full shapes
  ctx.bus?.on?.('limbs:ready', () => {
    for (const d of draws.values()) { if (d.mesh) { root.remove(d.mesh); d.mesh.dispose(); } d.g.dispose(); }
    draws.clear(); shapes.clear(); sent.clear(); fresh = true; dirty = true;
  });
  let time = 0;
  // (the rest of the day's parts are laid ahead of time, one a frame, so that a jump of the clock finds them lying)
  ctx.bus?.on?.('firstFrame', () => { live = true; });
  const ahead = () => { if (!worker && live && !dirty && plan.solved < plan.items.length) plan._solve(plan.solved++); };
  ctx.engine?.onUpdate?.((dt) => { time += dt; if (Number.isFinite(ctx.time?.t)) { update(ctx.time.t, time); ahead(); } }, 45);
  ctx.altarFire = api;
  return api;
}
