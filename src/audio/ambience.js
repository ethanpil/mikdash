// Ambience director — the base loop stack of report §36.3: the pyre's crackle, the amah's water, birds,
// sheep from the Moked corner, crowd murmur that dies at the magrefah (Tamid 5:6), gentle wind, night
// insects, torches near the observer: recordings (recordings.js; docs/decisions/sound-recordings.md), steady ones as
// loops and the rest as single sounds at chance moments, so that nothing comes round. Gains follow the sun and the date (ctx.time), the fires' live intensity
// and position (ctx.fx), and a population estimate (overridable). Positions come from the site model; where it
// does not fix a source (the birds) the placement is a labelled reconstruction (docs/decisions/audio.md).
import { Vector3 } from 'three';
import { m2w } from '../core/units.js';
import { CUE_LIB } from './library.js';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _stepPos = new Vector3();
const MAX_DIST = { torch: 16, 'water-channel': 28, sheep: 80, fire: 220 };
// Jerusalem: mean daily minimum temperature by month (°C, modern climate normals) — reconstruction of the
// night's warmth; crickets call fully April–October, sparsely in March and November, not December–February
const TMIN = [6.4, 6.4, 8.4, 11.9, 15.1, 17.3, 18.9, 18.9, 17.6, 15.6, 11.8, 8.0];
const CRICKETS = [0, 0, 0.3, 1, 1, 1, 1, 1, 1, 1, 0.35, 0];

// lifelike-audio: the wind bed's level over and above the daylight term, a pure function of the sim's absolute time
// (docs/decisions/lifelike-audio.md). Smooth value noise: hash of an integer lattice, smoothstep between knots.
const hashI = (i) => { let h = Math.imul(i | 0, 0x27d4eb2d) ^ 0x165667b1; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hashI(i) * (1 - u) + hashI(i + 1) * u; };
/**
 * Wind gain multiplier (linear) for { ms: sim epoch ms, t: minutes after local midnight, zm: zmanim (minutes),
 * speed: clock rate, cover: today's cumulus coverage 0..~0.16 (env's clouds) }:
 *  - gusts: two octaves of value noise (37 s and 13 s) of sim seconds, −2.7..+3.3 dB, flattened when the clock runs
 *    fast (≥ 30×: a scrubbed clock would only step the level);
 *  - the afternoon breeze: +2 dB from ~5 h after sunrise until an hour after sunset, the quiet before dawn as is
 *    (Jerusalem's sea breeze reaches the hills about midday — reconstruction from the modern climate);
 *  - the weather: a day with cumulus (the early-rain season and the winter) up to +3 dB.
 */
export function windShape({ ms, t, zm, speed = 1, cover = 0 } = {}) {
  let g = 1;
  if (Number.isFinite(ms)) {
    const s = (ms / 1000) % 1048576, depth = 1 - ss(4, 30, Math.abs(speed));
    const n = 0.6 * vnoise(s / 37) + 0.4 * vnoise(s / 13 + 517);
    g *= Math.pow(10, (depth * (n - 0.45) * 6) / 20);
  }
  if (zm && Number.isFinite(t) && Number.isFinite(zm.sunrise) && Number.isFinite(zm.sunset)) {
    g *= 1 + 0.26 * ss(zm.sunrise + 240, zm.sunrise + 360, t) * (1 - ss(zm.sunset, zm.sunset + 60, t));
  }
  return g * (1 + 2.6 * Math.max(0, Math.min(0.16, cover || 0)));
}

/** piecewise-linear through [[x, y], …], flat outside */
const line = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, u] = pts[i - 1], [b, v] = pts[i]; return Math.max(0, u + (v - u) * (x - a) / (b - a || 1)); }
  return pts[pts.length - 1][1];
};
/**
 * The birds and the insects of the hour, 0..1 each, from minutes after midnight and the day's zmanim — a pure function.
 * The dawn chorus begins in the last dark (singers first, the sparrows with the light), is fullest in the hour after
 * sunrise, thins toward the heat of midday and gathers a little before sunset; the swifts scream over the walls morning
 * and evening, in their season only (they nest in Jerusalem from February to June); the insects are fullest in the
 * evening and all but stop before dawn (reconstruction: ordinary habits of these animals in Jerusalem today).
 */
export function lifeOfHour(t, zm, month = 3) {
  if (!zm || !Number.isFinite(t) || !Number.isFinite(zm.sunrise) || !Number.isFinite(zm.sunset)) return { song: 0.4, sparrows: 0.4, doves: 0.4, swifts: 0, insects: 0.7 };
  const r = zm.sunrise, s = zm.sunset, noon = (r + s) / 2, alot = Number.isFinite(zm.alot) ? zm.alot : r - 75;
  const swiftSeason = month >= 2 && month <= 6 ? 1 : 0;
  return {
    song: line([[r - 55, 0], [r - 30, 0.7], [r - 5, 1], [r + 60, 0.9], [r + 150, 0.45], [noon, 0.3], [s - 120, 0.35], [s - 40, 0.7], [s + 5, 0.5], [s + 20, 0]], t),
    sparrows: line([[r - 22, 0], [r + 10, 0.8], [r + 40, 1], [r + 120, 0.8], [noon - 60, 0.4], [noon + 90, 0.35], [s - 100, 0.5], [s - 30, 0.9], [s, 0.4], [s + 12, 0]], t),
    doves: line([[r - 25, 0], [r, 0.8], [r + 120, 1], [noon, 0.5], [s - 60, 0.7], [s - 5, 0.3], [s + 10, 0]], t),
    swifts: swiftSeason * line([[r + 5, 0], [r + 40, 1], [r + 150, 0.6], [noon, 0.15], [s - 110, 0.5], [s - 45, 1], [s + 5, 0.6], [s + 15, 0]], t),
    insects: t < r ? line([[alot - 200, 1], [alot - 30, 0.3], [alot + 10, 0.12], [r - 25, 0]], t) : 1,
  };
}
/** the chance sounds: mean seconds between them at full activity, and where they are heard from (m from the visitor) */
const CHANCE = {
  songbird: { life: 'song', every: 16, near: 22, far: 60, up: 9, levelDb: -4 },
  doves: { life: 'doves', every: 30, near: 16, far: 45, up: 7, levelDb: 0, bout: 2.3 },
  swifts: { life: 'swifts', every: 19, near: 25, far: 80, up: 26, levelDb: -3 },
};

export class Ambience {
  constructor(ctx, engine) {
    this.ctx = ctx;
    this.engine = engine;
    this.enabled = true;
    this.population = null;   // null = automatic estimate
    this.layers = { wind: 1, insects: 1, birds: 1, sheep: 1, crowd: 1, water: 1, fire: 1, torch: 1, steps: 1 };
    this.next = {};           // chance sounds: performance.now() ms of the next one, by id
    this.last = {};           // … and the take played last (never twice running)
    // lifelike-audio: the visitor's own bare feet (no shoes on the Mount, Berakhot 9:5) — stride state, scalars only
    this.step = { x: 0, y: 0, z: 0, on: false, acc: 0, stair: false, side: 0 };
    this.hushUntil = 0;
    this.hushStart = 0;
    this.prostrateAt = 0;
    this.fireLoops = new Map();
    this.timer = 0;
    this.started = false;
    this.insectTemp = null;
  }

  el(id) { return this.ctx.elOpt?.(id) || this.ctx.site?.elements?.[id] || null; }

  /** a box standing on an element's floor (its top for a floor slab, its bottom for a room), dz amot high */
  slab(id, dz = 3) {
    const e = this.el(id);
    if (!e?.box) return null;
    const z = e.kind === 'floor' ? e.box.max[2] : e.box.min[2];
    return { min: [e.box.min[0], e.box.min[1], z], max: [e.box.max[0], e.box.max[1], z + dz] };
  }

  /** the loops this director plays, with their synthesis options (also used to pre-render them) */
  bedSpecs() {
    const night = (this.ctx.time?.sun?.altitude ?? 10) < -2;
    return [['wind', {}], ['fire', { size: 1 }], night ? ['night-insects', {}] : ['sparrows', {}], ['crowd-murmur', {}], ['crowd-murmur', { far: true }], ['torch', {}]]
      .filter(([id]) => id !== 'night-insects' || this.nightClimate().activity > 0);
  }

  start() {
    if (this.started) return;
    this.started = true;
    const a = this.engine;
    const loop = (id, opts) => a.loop(id, null, { gain: 0, background: true, ...opts });
    this.wind = loop('wind');
    this.sparrows = loop('sparrows');
    // crowd: the kohanim and Levites on duty (the more distant crowd, a tone lower: men) in the Azarah and the Beit HaMoked; the public
    // in Ezrat Nashim and Ezrat Yisrael, each at its own floor, once the gates open; the Mount's plaza
    const staff = [this.slab('azarah.floor'), this.slab('azarah.moked.hall')].filter(Boolean);
    if (staff.length) this.crowdStaff = loop('crowd-murmur', { people: 1, far: true, rate: 0.92, area: staff });
    const courts = [this.slab('en.floor'), this.slab('azarah.ezrat-yisrael')].filter(Boolean);
    if (courts.length) this.crowdCourts = loop('crowd-murmur', { people: 1, area: courts });
    const plaza = this.slab('mount.floor', 4);
    if (plaza) this.crowdMount = loop('crowd-murmur', { people: 1, far: true, area: plaza });
    // the amah: its open stretches in the Azarah pavement, from the site model (Middot 3:2; Tamid 5:5)
    const segs = this.el('azarah.amah-channel')?.params?.openSegments;
    if (segs?.length) this.water = loop('water-channel', { area: segs.map((s) => ({ min: s.min, max: [s.max[0], s.max[1], s.max[2] + 0.3] })) });
    // sheep: the chamber of the tamid lambs in the Beit HaMoked (Middot 1:6; Arachin 2:5 — at least six)
    const lambs = this.el('azarah.moked.chamber.lambs');
    if (lambs?.box) this.fold = a.toWorld([(lambs.box.min[0] + lambs.box.max[0]) / 2, (lambs.box.min[1] + lambs.box.max[1]) / 2, lambs.box.min[2] + 1]);
    // magrefah → silence (the ketoret); the prostration that follows releases it
    a.onMagrefah = () => this.hush(150);
    a.onProstrate = () => { this.prostrateAt = performance.now(); };
    // a time jump re-poses the day: the clock and population recompute everything, nothing stays hushed
    this.ctx.bus?.on?.('time:jump', () => this.release());
  }

  hush(seconds = 120) { const now = performance.now(); this.hushStart = now; this.hushUntil = now + seconds * 1000; this.prostrateAt = 0; }
  release() { this.hushUntil = 0; this.prostrateAt = 0; }
  setPopulation(n) { this.population = Number.isFinite(n) ? Math.max(0, n) : null; }
  setLayer(name, g) { if (name === 'doves') name = 'birds'; if (name in this.layers) this.layers[name] = Math.max(0, g); }

  /**
   * Automatic population estimate { staff, courts, plaza }. The kohanim and Levites on duty (~60) are inside
   * from before alot until after sunset; the public (weekday baseline: the ma'amad and visitors, "low hundreds",
   * §36.5) fills the courts and the plaza only after the gates open at sunrise with three blasts (Sukkah 5:5;
   * Tamid 3:7). Festivals: setPopulation().
   */
  autoPopulation(alt, zm, t) {
    if (zm && Number.isFinite(t) && Number.isFinite(zm.sunrise) && Number.isFinite(zm.sunset)) {
      const staff = ss(zm.alot - 80, zm.alot, t) * 60 * (1 - ss(zm.sunset + 30, zm.sunset + 90, t));
      const open = ss(zm.sunrise - 5, zm.sunrise + 45, t) * (1 - ss(zm.sunset - 60, zm.sunset + 40, t));
      return { staff, courts: open * 320, plaza: open * 110 };
    }
    const open = ss(-4, 8, alt);
    return { staff: 60 * ss(-18, -10, alt), courts: 320 * open, plaza: 110 * open };
  }

  /**
   * Night climate for the insects: { temp (°C, whole degrees), activity 0..1 } from the date and the hour —
   * the month's mean minimum, interpolated by day, plus ~4 °C early in the night falling to the minimum by dawn.
   */
  nightClimate() {
    const time = this.ctx.time, d = time?.date;
    if (!d?.m) return { temp: 20, activity: 1 };
    const m = d.m - 1, f = ((d.d ?? 15) - 15) / 30.5;
    const j = f >= 0 ? (m + 1) % 12 : (m + 11) % 12, w = Math.abs(f);
    const tmin = TMIN[m] * (1 - w) + TMIN[j] * w;
    const zm = time.zmanim, t = time.t;
    let warm = 0.5;
    if (zm && Number.isFinite(zm.sunset) && Number.isFinite(zm.sunrise) && Number.isFinite(t)) {
      const len = (zm.sunrise - zm.sunset + 1440) % 1440 || 1, into = (t - zm.sunset + 1440) % 1440;
      warm = into <= len ? 1 - into / len : 1;
    }
    const temp = Math.round(tmin + 4 * warm);
    return { temp, activity: CRICKETS[m] * ss(10, 13, temp) };
  }

  update(dt) {
    if (!this.started || !this.enabled) return;
    this.updateSteps(dt);
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    const ctx = this.ctx, time = ctx.time, now = performance.now();
    const alt = time?.sun?.altitude ?? 20;
    const night = ss(-2, -10, alt), day = ss(-8, 3, alt);
    const zone = this.engine.zoneId || '';
    const high = zone === 'roof' || zone === 'har-hamishchah' ? 1.8 : 1;
    const L = this.layers;
    const cover = ctx.env?.clouds?.uniforms?.uCuUV?.value?.w ?? 0; // read-only: today's cumulus (env/clouds.js)
    this.wind?.setGain((0.65 + 0.35 * day) * high * L.wind * windShape({ ms: time?.ms, t: time?.t, zm: time?.zmanim, speed: time?.speed, cover }), 2);
    const life = lifeOfHour(time?.t, time?.zmanim, time?.date?.m);
    this.updateInsects(night * life.insects * L.insects);
    this.sparrows?.setGain(life.sparrows * L.birds, 3);
    this.water?.setGain(L.water * this.near(this.water, 'water-channel'), 1);

    // crowd: population, hush during the ketoret, quieter while the Levites sing
    const auto = this.autoPopulation(alt, time?.zmanim, time?.t);
    const pop = this.population !== null ? { staff: auto.staff, courts: this.population * 0.75, plaza: this.population * 0.25 } : auto;
    // the prostration after the ketoret releases the hush (only one that came after this hush began)
    if (this.prostrateAt > this.hushStart + 1000 && now - this.prostrateAt > 4000) this.release();
    let hush = now < this.hushUntil ? 0.06 : 1;
    for (const v of this.engine.voices) if (v.def.cat === 'music' && v.nodes) { hush = Math.min(hush, 0.45); break; }
    const { staff, courts, plaza } = pop;
    const fall = hush < 1 ? 1.5 : 3;
    if (this.crowdStaff) { this.crowdStaff.setPeople(Math.max(1, staff)); this.crowdStaff.setGain(staff > 4 ? hush * L.crowd : 0, fall); }
    if (this.crowdCourts) { this.crowdCourts.setPeople(Math.max(1, courts)); this.crowdCourts.setGain(courts > 8 ? hush * L.crowd : 0, fall); }
    if (this.crowdMount) { this.crowdMount.setPeople(Math.max(1, plaza)); this.crowdMount.setGain(plaza > 8 ? Math.max(hush, 0.5) * L.crowd : 0, 3); }

    this.updateChance(now, life, hush, day);
    this.updateFires();
  }

  /**
   * Single sounds at chance moments (seconds of real time): a songbird, a dove's few calls, swifts passing over,
   * a lamb of the chamber of the lambs. Each bird calls from its own place round the visitor; none while the court is
   * hushed or the clock runs fast.
   */
  updateChance(now, life, hush, day) {
    const quiet = hush < 0.4 || Math.abs(this.ctx.time?.speed ?? 1) > 30 || this.engine.ac?.state !== 'running';
    const due = (id, every) => {
      const wait = () => now + 1000 * every * (0.45 + 1.1 * Math.random());
      const at = this.next[id];
      if (!(at <= now + 3000 * every) || at < now - 5000) this.next[id] = wait(); // the first one, a slower hour's leftover, or after a hush
      if (quiet || this.next[id] > now) return false;
      this.next[id] = wait();
      return true;
    };
    for (const id in CHANCE) {
      const c = CHANCE[id], a = life[c.life] * (this.layers.birds > 0 ? 1 : 0);
      if (a < 0.03 || !due(id, c.every / a)) continue;
      const L = this.engine.listener, h = Math.random() * Math.PI * 2, d = c.near + (c.far - c.near) * Math.random();
      const pos = new Vector3(L.x + Math.cos(h) * d, L.y + c.up * (0.6 + 0.8 * Math.random()), L.z + Math.sin(h) * d);
      const n = c.bout ? 2 + Math.floor(Math.random() * 3) : 1;
      for (let i = 0; i < n; i++) this.chance(id, pos, { levelDb: c.levelDb - 5 * (1 - a), gain: this.layers.birds, delay: i * (c.bout || 0) });
    }
    if (this.fold && this.layers.sheep > 0) {
      const d = this.fold.distanceTo(this.engine.listener), g = 1 - ss(MAX_DIST.sheep * 0.6, MAX_DIST.sheep, d);
      if (g > 0.02 && due('sheep', 26 + 90 * (1 - day))) this.chance('sheep', this.fold, { levelDb: -9, gain: g * this.layers.sheep, kind: Math.random() < 0.8 ? 'lamb' : 'ram' });
    }
  }

  chance(id, pos, opts) {
    const n = id === 'sheep' && opts.kind === 'ram' ? 2 : CUE_LIB[id].variants;
    let v = Math.floor(Math.random() * n);
    if (v === this.last[id]) v = (v + 1) % n;
    this.last[id] = v;
    this.engine.cue(id, pos, { ...opts, variant: v, rate: 0.96 + 0.08 * Math.random(), background: true, maxLatency: 4 });
  }

  /**
   * The visitor's own footsteps (lifelike-audio): one barefoot step per stride walked on the ground (not flying, not
   * travelling faster than a run, not a jump of the camera); a stride with an abrupt rise or drop of the feet (a stair's
   * snap, not a ramp's slope) is a step set down on a stair. Per frame: a few scalar reads, no allocation; a cue per step.
   */
  updateSteps(dt) {
    const st = this.step, p = this.ctx.player, f = p?.position;
    if (!f || !(dt > 0) || p.mode === 'fly' || !p.grounded || !this.layers.steps || this.engine.ac?.state !== 'running') { st.on = false; return; }
    if (!st.on) { st.on = true; st.x = f.x; st.y = f.y; st.z = f.z; st.acc = 0; st.stair = false; return; }
    const dx = f.x - st.x, dz = f.z - st.z, dy = f.y - st.y, d = Math.hypot(dx, dz);
    st.x = f.x; st.y = f.y; st.z = f.z;
    if (d > 7.5 * Math.max(dt, 1 / 60) || Math.abs(dy) > 1) { st.acc = 0; st.stair = false; return; } // a jump, or faster than a run: silent
    if (Math.abs(dy) > 0.1 && Math.abs(dy) > 0.6 * d) st.stair = true;
    if (d < 0.05 * dt) return; // standing
    st.acc += d;
    const v = d / Math.max(dt, 1 / 240), stride = v < 1.6 ? 0.72 : Math.min(2.2, 0.72 + (v - 1.6) * 0.27); // (a runner's steps are longer, not a drum roll)
    if (st.acc < stride) return;
    st.acc -= stride;
    if (st.acc > stride) st.acc = 0;
    st.side ^= 1;
    _stepPos.set(f.x, f.y + 0.05, f.z);
    this.engine.cue('footsteps', _stepPos, { steps: 1, surface: st.stair ? 'stair' : undefined, levelDb: -10 + (st.side ? 0 : -1), gain: this.layers.steps });
    st.stair = false;
  }

  /** the insects bed at tonight's temperature: a warmer night's calls are quicker and higher (cross-faded, by 2 °C) */
  updateInsects(g) {
    const { temp, activity } = this.nightClimate();
    const gain = g * activity;
    if (gain > 0.01 && (this.insectTemp === null || Math.abs(temp - this.insectTemp) >= 2)) {
      this.insects?.stop(3);
      this.insectTemp = temp;
      this.insects = this.engine.loop('night-insects', null, { gain: 0, background: true, rate: Math.max(0.88, Math.min(1.06, 1 + (temp - 20) * 0.012)) });
    }
    this.insects?.setGain(gain, 3);
  }

  /** 0..1 distance gate for small sources (keeps them virtual beyond where they could be heard) */
  near(handle, id) {
    const v = [...this.engine.loops].find((l) => l.handle === handle);
    if (!v) return 0;
    const d = this.engine.sourcePos(v).distanceTo(this.engine.listener);
    return 1 - ss(MAX_DIST[id] * 0.7, MAX_DIST[id], d);
  }

  /** one loop per fire, following it (carried torches) and ending with it (fx.remove) */
  updateFires() {
    const ctx = this.ctx;
    const list = ctx.fx?.list?.() || (ctx.fires || []).map((f) => ({ id: f.id, kind: f.kind, intensity: f.intensity ?? 1, pos: f.pos }));
    const listener = this.engine.listener, seen = new Set(), torches = [], pyres = [];
    for (const f of list) {
      if (!f?.pos || f.id == null) continue;
      const kind = f.kind;
      if (kind === 'lamp' || kind === 'menorah') continue; // oil lamps are silent
      seen.add(f.id);
      const pos = f.pos.isVector3 ? f.pos : Array.isArray(f.pos) ? m2w(f.pos[0], f.pos[1], f.pos[2] ?? 0) : new Vector3(f.pos.x, f.pos.y, f.pos.z);
      let h = this.fireLoops.get(f.id);
      if (!h) {
        if (kind === 'torch') h = this.engine.loop('torch', pos, { gain: 0, background: true });
        else if (kind === 'pyre') h = this.engine.loop('fire', pos, { gain: 0, size: 1, background: true });
        else h = this.engine.loop('fire', pos, { gain: 0, size: 0.35, levelDb: -9, background: true }); // hearth (the Moked's medurah), brazier
        this.fireLoops.set(f.id, h);
      } else h.setPosition(pos);
      const inten = Math.max(0, Math.min(1.5, f.intensity ?? 1)), d = pos.distanceTo(listener);
      if (kind === 'torch') { torches.push({ h, d, inten }); continue; }
      const g = inten > 0.02 ? (0.35 + 0.65 * Math.min(1, inten)) * this.layers.fire * (1 - ss(MAX_DIST.fire * 0.7, MAX_DIST.fire, d)) : 0;
      if (kind === 'pyre') pyres.push({ h, d, g }); else h.setGain(g, 1.5);
    }
    for (const [id, h] of this.fireLoops) if (!seen.has(id)) { h.stop(0.5); this.fireLoops.delete(id); }
    // only the nearest few torches are voiced (dozens burn on the walls at night)
    const k = this.engine.tier === 'low' ? 1 : this.engine.tier === 'medium' ? 2 : 3;
    // the altar carries several fires side by side: the nearest burning ones sound, together as loud as one great fire
    const lit = pyres.filter((p) => p.g > 0).sort((a, b) => a.d - b.d).slice(0, k + 1);
    for (const p of pyres) p.h.setGain(lit.includes(p) ? p.g / Math.sqrt(lit.length) : 0, 1.5);
    torches.sort((a, b) => a.d - b.d);
    torches.forEach((t, i) => t.h.setGain(i < k && t.inten > 0.05 && t.d < MAX_DIST.torch ? Math.min(1, t.inten) * this.layers.torch * (1 - ss(MAX_DIST.torch * 0.6, MAX_DIST.torch, t.d)) : 0, 1));
  }
}
