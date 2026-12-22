// Group G7 — the figures and props of one round of a musaf (g7/plan.js buildMusaf), for Rosh Chodesh and the festivals.
// Pools are made with the first plan that needs them (the crews of Yoma 2:5–7: up to 123 kohanim), so nothing of it is on
// an ordinary day; their actors are spawned as each first shows.
import { layThrown } from '../../lib/throw.js';
import { runScripts, phaseFn, evalScript, setLead, within, applyFigure } from '../g2/lib.js';

const KIND = { bulls: 'bull', ram: 'ram', lambs: 'lamb', goat: 'goat' };
const SEED_A = { bulls: 0, ram: 1, lambs: 2, goat: 3 };

/**
 * opts: { prefix (pool names), names: { crew key: pool name part }, seed, animals? (pools made by the caller) }. Returns
 * { setPlan(P | null), update(t), hideAll(), props, crews, animals }.
 */
export function createMusafStage(ctx, sim, opts) {
  const S = { animals: { ...(opts.animals || {}) }, crews: {}, props: new SharedProps(ctx), plan: null, out: {}, fo: {}, fns: {}, afns: {}, ffns: [] };
  const crewSeed = (i) => opts.seed + i, keys = Object.keys(opts.names);
  function setPlan(P) {
    S.plan = P;
    S.ffns = [];
    S.props.setPlan(P ? P.items : []);
    layThrown(ctx, `musaf:${opts.prefix}`, P ? P.throwers : []);      // what they throw is the fire's from their hands on
    if (!P) return;
    // (bull-props: the bulls at scale 1 — their flayed carcass, a free prop, takes the figure's place exactly)
    for (const [k, list] of Object.entries(P.animals)) grow(S.animals, k, list.length, () => ({ name: `${opts.prefix}-${k}`, animal: KIND[k], seed: opts.seed + 0x10 + SEED_A[k], importance: 3, ...(KIND[k] === 'bull' ? { scale: 1 } : {}) }));
    // (bull-props: a bull's crews at scale 1 — two or three carry one part between them, its geometry made for HEAVY.pair)
    for (const [k, list] of Object.entries(P.scripts)) grow(S.crews, k, list.length, () => ({ name: opts.names[k].startsWith(opts.prefix) ? opts.names[k] : `${opts.prefix}-${opts.names[k]}`, role: 'kohen', seed: crewSeed(keys.indexOf(k)), importance: k === 'teams' ? 3 : 2, ...(k.startsWith('bull') ? { scale: 1 } : {}) }));
  }
  /** a pool with at least n figures (a later date may need more: the eighth lamb of 16 Nisan) */
  function grow(map, k, n, spec) {
    if (map[k] && map[k].count >= n) return;
    map[k]?.dispose();
    map[k] = sim.pool({ ...spec(), count: n });
    S.fns[k] = []; S.afns[k] = [];
  }
  function update(t) {
    const P = S.plan, out = S.out;
    if (!P) { S.props.hideAll(); return; }
    for (const [k, list] of Object.entries(P.scripts)) runScripts(ctx, S.crews[k], list, t, out, S.fns[k] || (S.fns[k] = []));
    follow(ctx, S, P, t);
    for (const [k, list] of Object.entries(P.animals)) {
      const pool = S.animals[k];
      const fns = S.afns[k] || (S.afns[k] = []);
      for (let i = 0; i < list.length; i++) {
        const sl = pool.slot(i);
        if (!fns[i]) fns[i] = phaseFn(ctx, sl);
        evalScript(list[i], t, out, fns[i]);
        if (out.vis) {
          if (out.zx) sl.place(out.X, out.Y, out.Z); else sl.placeNear(out.X, out.Y, out.Z);
          sl.heading(out.h).pose(out.pose, out.ph).show();
        }
        let lead = null;
        for (const [a, b, pk, si, crew, cs] of P.leads) if (pk === k && si === i && within(t, a, b)) lead = S.crews[crew].slot(cs);
        setLead(sl, out.vis ? lead : null);
      }
    }
    S.props.update(t);
  }
  return { setPlan, update, hideAll: () => S.props.hideAll(), get props() { return S.props; }, get crews() { return S.crews; }, get animals() { return S.animals; } };
}

/**
 * A bull's groups while they carry (g7/plan.js bullFile): the group's centre Script evaluated once, its men set across
 * it — dx amot to the left of its heading — in its pose and phase (in step), the part in the lead's (the first's) hands.
 * Their own Scripts are hidden over the window. A pure function of t, as everything here.
 */
function follow(ctx, S, P, t) {
  const o = S.fo, F = P.follow || [];
  for (let i = 0; i < F.length; i++) {
    const f = F[i];
    if (!within(t, f.t0, f.t1)) continue;
    const pool = S.crews[f.crew];
    if (!S.ffns[i]) S.ffns[i] = phaseFn(ctx, pool.slot(f.slots[0]));
    evalScript(f.script, t, o, S.ffns[i]);
    if (!o.vis) continue;
    const X = o.X, Y = o.Y, pr = o.pr, pl = o.pl, r = (o.h * Math.PI) / 180, lx = -Math.cos(r), ly = Math.sin(r);
    for (let m = 0; m < f.slots.length; m++) {
      o.X = X + f.dx[m] * lx; o.Y = Y + f.dx[m] * ly;
      o.pr = m ? null : pr; o.pl = m ? null : pl;
      applyFigure(pool.slot(f.slots[m]), o);
    }
  }
}

/**
 * Free props sharing actors (people.spawnProp): items { name, show: [t0, t1], keys: [{ t, X, Y, Z, h }] } are packed per
 * name onto as few actors as their windows allow (first fit), so the walk's limbs of ten processions need a bull's
 * worth of actors, not 150. update(t) shows each actor's item of the moment.
 */
export class SharedProps {
  constructor(ctx) { this.ctx = ctx; this.byName = new Map(); this.slots = []; }
  _actor(name, i) {
    let list = this.byName.get(name);
    if (!list) { list = []; this.byName.set(name, list); }
    while (list.length <= i) {
      let a = null;
      try { a = this.ctx.people?.spawnProp?.(name, { seed: 0x7c40 + list.length }) || null; } catch { a = null; }
      a?.setVisible(false);
      list.push({ a, vis: false, X: NaN, Y: NaN, Z: NaN, h: NaN, items: [] });
    }
    return list[i];
  }
  setPlan(items) {
    for (const list of this.byName.values()) for (const s of list) { s.items = []; this._vis(s, false); }
    const span = (it) => (((it.show[1] - it.show[0]) % 1440) + 1440) % 1440;
    const sorted = [...items].sort((a, b) => a.show[0] - b.show[0]);
    for (const it of sorted) {
      let i = 0;
      for (;; i++) {
        const s = this._actor(it.name, i);
        // free when none of its items overlaps this one (cyclic windows)
        if (!s.items.some((o) => within(it.show[0], o.show[0], o.show[1]) || within(o.show[0], it.show[0], it.show[1]))) { s.items.push(it); break; }
      }
      void span;
    }
    this.slots = [...this.byName.values()].flat();
  }
  update(t) {
    for (const s of this.slots) {
      if (!s.a) continue;
      let on = null;
      for (const it of s.items) if (within(t, it.show[0], it.show[1])) { on = it; break; }
      if (on) { const k = on.keys[0]; this._place(s, k); }
      this._vis(s, !!on);
    }
  }
  hideAll() { for (const s of this.slots) this._vis(s, false); }
  _vis(s, on) { if (s.a && s.vis !== on) { s.vis = on; s.a.setVisible(on); } }
  _place(s, k) {
    if (!(Math.abs(s.X - k.X) <= 1e-4 && Math.abs(s.Y - k.Y) <= 1e-4 && Math.abs(s.Z - k.Z) <= 1e-4)) { s.X = k.X; s.Y = k.Y; s.Z = k.Z; s.a.setSite(k.X, k.Y, k.Z); }
    if (!(Math.abs(s.h - k.h) <= 1e-4)) { s.h = k.h; s.a.setHeading(k.h); }
  }
  get count() { return this.slots.length; }
  get shown() { let n = 0; for (const s of this.slots) if (s.vis) n++; return n; }
}
