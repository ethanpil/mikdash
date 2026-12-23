// The wood chamber (Middot 2:5), staged by chambers-daily: "there the kohanim with blemishes would check the wood for worms, and any
// wood in which a worm was found was unfit for the altar". A sorter sits with a heap before him: he takes a billet on his knees, turns
// it over, and lays it on the good heap at his left or on the wormy one at his right; one man brings the next load from the store,
// another carries off what is sorted. How they divided the work, the heaps and the minutes ⚙ (how often a worm is found: one in seven ⚙).
import { SORT } from '../../../people/chamber-clips.js';
import { LOAD } from '../../../people/clips.js';
import { atHand } from './bench.js';
import { rand } from '../../lib/core.js';

const Z = 6;
const SEATS = [{ at: [367.2, 364.6, Z], face: 66 }, { at: [382.2, 364.9, Z], face: 300 }];
const PILE = [[372.4, 393.4, Z], [379.6, 393.4, Z]];                     // before the pile along the north wall
const STACK = Array.from({ length: 10 }, (_, i) => [389.2, 362.4 + 2.0 * i, Z]);   // sorted loads, along the east piles
const REJECT = Array.from({ length: 12 }, (_, i) => [355.4 + 1.9 * (i % 3), 361.6 + 1.05 * Math.floor(i / 3), Z]);
export const CYCLE = 2.7;
const EACH = 0.6, REACH = 0.05;

/** the day's sorting between a and b (minutes of the day), n sorters → what each man does, and the heaps in bench */
export function sortWood(bench, seed, a, b, n) {
  const B = bench.place([375, 372, Z]);
  const plans = [], loads = [], goods = [];
  for (let s = 0; s < n; s++) {
    const S = SEATS[s], H = S.face, jobs = [];
    B.lie('block_seat', S.at[0], S.at[1], Z, 20 * s, a - 30, b + 30);
    const heap = (w) => { const [x, z] = SORT.heap[w]; return [...atHand(S.at, H, x, -z), Z]; };
    const HC = heap('c'), HG = heap('good'), HB = heap('bad'), hc = H + 90, hg = H + 90 - SORT.turn.good, hb = H + 90 - SORT.turn.bad;
    let bad = 0, badFrom = null;
    const cycles = Math.floor((b - a - 1.2 - s * CYCLE / 2) / CYCLE);
    for (let j = 0; j < cycles; j++) {
      const T = a + 1 + s * CYCLE / 2 + j * CYCLE;
      loads.push({ t: T, at: HC, h: hc, from: PILE[s], s, back: H });
      let from = T, good = 0, gFrom = 0;
      for (let i = 0; i < 4; i++) {
        const t0 = T + 0.08 + i * EACH, up = t0 + REACH * 0.55, lay = t0 + EACH - 0.035 - REACH * 0.45;
        const worm = rand(seed, 'worm', s, j, i) < 1 / 7 && bad < 2;
        B.lie(`firewood_${4 - i}`, HC[0], HC[1], Z, hc, from, up); from = up;
        jobs.push({ t0, q: 3 - i, up, lay, to: worm ? `log_bad_${bad}` : `log_good_${good}` });
        if (worm) { if (bad) B.lie('firewood_1', HB[0], HB[1], Z, hb, badFrom, lay); bad++; badFrom = lay; }
        else { if (good) B.lie(`firewood_${good}`, HG[0], HG[1], Z, hg, gFrom, lay); good++; gFrom = lay; }
      }
      const tg = T + 0.08 + 4 * EACH + 0.06;
      if (good) { B.lie(`firewood_${good}`, HG[0], HG[1], Z, hg, gFrom, tg); goods.push({ t: tg, name: `firewood_${good}`, at: HG, back: H - SORT.turn.good, s, to: 'stack' }); }
      if (bad === 2 || (j === cycles - 1 && bad)) { B.lie(`firewood_${bad}`, HB[0], HB[1], Z, hb, badFrom, tg + 0.75); goods.push({ t: tg + 0.75, name: `firewood_${bad}`, at: HB, back: H - SORT.turn.bad, s, to: 'reject' }); bad = 0; }
    }
    plans.push(jobs);
  }
  loads.sort((p, q) => p.t - q.t); goods.sort((p, q) => p.t - q.t);
  // each load carried off keeps its place among the last ones (then others lie there ⚙)
  { let g = 0, r = 0; for (const o of goods) { const st = o.to === 'stack'; o.spot = st ? STACK[g++ % STACK.length] : REJECT[r++ % REJECT.length]; } }
  const ahead = LOAD.hold[2] * -1 + 0.06;
  const facing = (at, h) => { const p = atHand(at, h, 0, -ahead); return [p[0], p[1], Z]; };       // where a man facing h stands with the load at `at` under his palms
  // (between the two stations and the stack: north of the sorters, along Y 370.2; from the store: east of the low pile)
  const way = (p, q) => {
    const s = Math.sign(q[0] - p[0]);
    if (Math.max(p[1], q[1]) > 385) return p[0] < 376 && q[0] < 376 ? (p[1] > q[1] ? [[373.6, 380], [373.2, 370]] : [[373.2, 370], [373.6, 380]]) : [];
    if (Math.abs(q[0] - p[0]) < 5) return [];
    if (Math.min(p[0], q[0]) < 361) { const x = Math.max(p[0], q[0]); if (x < 372) return [[367.6, 361.4]]; return s > 0 ? [[363.6, 368.6], [x - 1.2, 370.2]] : [[x - 1.2, 370.2], [363.6, 368.6]]; }
    return [...(p[1] < 369 ? [[p[0] + s * 1.6, 370.2]] : []), ...(q[1] < 369 ? [[q[0] - s * 1.6, 370.2]] : [])];
  };
  const len = (p, q) => { const L = [p, ...way(p, q), q]; let d = 0; for (let i = 1; i < L.length; i++) d += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]) * 0.48; return d; };
  const W = (it, to, o = {}) => { const e = it.end; if (Math.hypot(e.X - to[0], e.Y - to[1]) > 0.05) it.walkTo([[e.X, e.Y, e.Z], ...way([e.X, e.Y], to).map((p) => [p[0], p[1], Z]), to], o.v || 1.05, o); };
  /** a load taken up from the floor (or put down: back) → the minute it leaves the floor (is on it) */
  const take = (it, tIn, h, name, pile = false) => {
    const d = 0.045, L = pile ? 'take_load_2' : 'take_load_0';
    it.stand(d * 0.45, h, { pose: L, phase: (k) => LOAD.take * k, turn: false });
    const t = tIn + it.T;
    it.stand(d * 0.55, h, { pose: L, phase: (k) => LOAD.take + (1 - LOAD.take) * k, prop: name, turn: false });
    it.stand(0.032, h, { pose: 'shoulder_load', phase: (k) => k, prop: name, turn: false });
    return t;
  };
  const put = (it, tIn, h, name, at) => {
    const d = 0.045;
    it.stand(0.032, h, { pose: 'shoulder_load', phase: (k) => 1 - k, prop: name, at });
    it.stand(d * 0.5, h, { pose: 'take_load_0', phase: (k) => 1 - (1 - LOAD.take) * k, prop: name, turn: false });
    const t = tIn + it.T;
    it.stand(d * 0.4, h, { pose: 'take_load_0', phase: (k) => LOAD.take * (1 - k), turn: false });
    return t;
  };
  const CARRY = { pose: 'carry_load_walk', hand: 'left', v: 0.95 };
  return {
    seats: SEATS,
    step: (s) => { const S = SEATS[s], p = atHand(S.at, S.face, 0, 0.42); return [p[0], p[1], Z]; },
    /** the sorter: from the minute he sits (tIn + it.T) until b */
    sorter(it, tIn, s, end) {
      const S = SEATS[s], now = () => tIn + it.T;
      it.stand(0.06, S.face, { pose: 'sit', at: S.at, ease: 0.025 });
      for (const j of plans[s]) {
        if (j.t0 < now()) continue;
        it.stand(j.t0 - now(), S.face, { pose: 'sit', at: S.at });
        const c = `log_c_${j.q}`, o = { at: S.at, turn: false };
        it.stand(j.up - now(), S.face, { ...o, pose: c, phase: (k) => 0.55 * k });
        it.stand(REACH * 0.45, S.face, { ...o, pose: c, phase: (k) => 0.55 + 0.45 * k, prop: 'billet' });
        it.stand(j.lay - REACH * 0.55 - now(), S.face, { ...o, pose: 'log_look', phase: (k, u) => (u * 60) / 9 % 1, prop: 'billet' });
        it.stand(j.lay - now(), S.face, { ...o, pose: j.to, phase: (k) => 0.55 * k, prop: 'billet' });
        it.stand(REACH * 0.45, S.face, { ...o, pose: j.to, phase: (k) => 0.55 + 0.45 * k });
      }
      if (end > now()) it.stand(end - now(), S.face, { pose: 'sit', at: S.at });
    },
    /** the man who brings the loads from the store */
    bringer(it, tIn, end) {
      const now = () => tIn + it.T;
      for (const o of loads) {
        const h = o.back + 180, to = facing(o.at, h), D = len(o.from, to), need = D / 0.95 / 60 + 0.045 + 0.032 + 0.032 + 0.045 * 0.5;
        const t0 = o.t - need - 0.02;
        if (now() + 0.02 > t0 - len([it.end.X, it.end.Y], o.from) / 1.05 / 60) continue;
        W(it, o.from);
        it.stand(t0 - now(), 0, { at: o.from });
        take(it, tIn, 0, 'firewood_4', true);
        W(it, to, { ...CARRY, prop: 'firewood_4' });
        const w = o.t - 0.032 - 0.045 * 0.5 - now(); if (w > 0) it.stand(w, h, { at: to, pose: 'carry_load', hand: 'left', prop: 'firewood_4' });
        put(it, tIn, h, 'firewood_4', to);
      }
      if (end > now()) { W(it, PILE[0]); if (end > now()) it.stand(end - now(), 160); }
    },
    /** … and the man who carries off what is sorted */
    remover(it, tIn, end) {
      const now = () => tIn + it.T;
      for (const o of goods) {
        const h = o.back + 180, to = facing(o.at, h), D = len([it.end.X, it.end.Y], to);
        const t0 = o.t - 0.045 * 0.45;
        if (now() + D / 1.05 / 60 > t0 + 0.004) { console.warn('[woodstore] a load missed', o.t); continue; }
        W(it, to);
        it.stand(t0 - now(), h, { at: to });
        take(it, tIn, h, o.name);
        const st = o.to === 'stack', hs = st ? 90 : 180, sp = facing(o.spot, hs);
        W(it, sp, { ...CARRY, prop: o.name });
        o.laid = put(it, tIn, hs, o.name, sp);
        const nx = goods.filter((q) => q.to === o.to), i = nx.indexOf(o);
        o.next = nx[i + (st ? STACK.length : REJECT.length)]?.t ?? b + 60;
        B.lie(o.name, o.spot[0], o.spot[1], Z, hs + 90, o.laid, o.next);
      }
      if (end > now()) it.stand(end - now(), 220);
    },
  };
}
