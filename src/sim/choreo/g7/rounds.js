// Group G7 — the musaf of the festivals (docs/decisions/festivals.md "The musaf"): Rosh Chodesh's plan (g7/plan.js
// buildMusaf) with the day's own animals (data/schedule-festivals.js musafOf), in rounds of what the rings, the hooks and
// the ramp can hold: two bulls, a ram and seven or eight lambs, the goat in the last round. Every festival but Sukkot
// fits in one round. On Sukkot (13 … 7 bulls, 2 rams, 14 lambs) three rounds show six bulls from start to finish (two
// rounds and four bulls on Hoshana Rabba), all the rams and all the lambs; the other bulls are out of what the model can show in the time, and the text says so ⚙.
// Pure functions of the date: Node can build them (tools/musaf-rounds.mjs checks them on every festival).
import { buildMusaf, ANIMALS, L8, PROCESSIONS, CREWS } from './plan.js';
import { musafOf } from '../../../data/schedule-festivals.js';

export const EV = { slaughter: 'fest-musaf-slaughter', goat: 'fest-musaf-goat', flaying: 'fest-musaf-flaying', limbs: 'fest-musaf-limbs', song: 'fest-musaf-song' };
const MAX_ROUNDS = 3;
/** the day's rounds: [{ key, bulls, rams, lambs, goats }] and what is left out */
export function roundsOf(occ, hebrew, max = MAX_ROUNDS) {
  const out = [], left = { bulls: 0, rams: 0, lambs: 0, goats: 0 };
  for (const m of musafOf(occ, hebrew)) for (const k of Object.keys(left)) left[k] += m[k] || 0;
  const total = { ...left };
  while (out.length < max && (left.bulls || left.rams || left.lambs)) {
    const n = { key: `r${out.length}`, bulls: Math.min(2, left.bulls), rams: Math.min(1, left.rams), lambs: left.lambs === 8 ? 8 : Math.min(7, left.lambs), goats: 0 };
    for (const k of ['bulls', 'rams', 'lambs']) left[k] -= n[k];
    out.push(n);
  }
  if (out.length) { out[out.length - 1].goats = left.goats; left.goats = 0; }
  return { rounds: out, total, left };
}

/** a round's spec for buildMusaf */
export function specOf(n) {
  const lambs = [...ANIMALS.filter((a) => a.kind === 'lamb'), L8].slice(0, n.lambs);
  const animals = [...ANIMALS.filter((a) => a.kind === 'bull').slice(0, n.bulls), ...ANIMALS.filter((a) => a.kind === 'ram').slice(0, n.rams), ...lambs, ...ANIMALS.filter((a) => a.kind === 'goat').slice(0, n.goats)];
  const keys = new Set(animals.map((a) => a.key));
  const procs = [...PROCESSIONS.slice(0, 8), 'L8', 'bullA', 'bullB'].filter((k) => keys.has(k));
  const crews = { teams: CREWS.teams };
  if (n.lambs) crews.lambs = 8 * n.lambs;
  if (n.rams) crews.ram = CREWS.ram;
  if (n.bulls > 0) crews.bullA = CREWS.bullA;
  if (n.bulls > 1) crews.bullB = CREWS.bullB;
  if (n.goats) crews.goat = CREWS.goat;
  return { ev: EV, animals, crews, procs, lay: 'ramp' };
}

/** the day's whole musaf: { rounds: [plans, each with .key and .n], total, left, wine (the last round's) }, or null */
export function buildFestivalMusaf(ctx, sim, max = MAX_ROUNDS) {
  const { rounds, total, left } = roundsOf(ctx.time?.occasions, ctx.time?.hebrew, max);
  if (!rounds.length) return null;
  const plans = [];
  let free;
  for (let i = 0; i < rounds.length; i++) {
    const n = rounds[i], last = i === rounds.length - 1, prev = plans[i - 1];
    // a round's animals come in when the round before has cleared the rings: its bulls' last part taken ⚙
    const at = prev ? prev.at0 + Math.max(...prev.procs.map((p) => p.rowEnd)) - prev.M0 + 4.5 : 0;
    const P = buildMusaf(ctx, sim, { ...specOf(n), at, free, ...(last ? {} : { wine: false }) });
    if (!P) return null;
    P.key = n.key; P.n = n; P.at0 = at;
    if (!last) P.warn = P.warn.filter((w) => !/run past/.test(w));
    free = P.end;
    plans.push(P);
  }
  // a shorter window (Hoshana Rabba: the willow follows) holds a round less
  const win = plans[0].win.limbs, end = plans[plans.length - 1].end;
  if (win && end > win[1] && rounds.length > 1) return buildFestivalMusaf(ctx, sim, rounds.length - 1);
  // a round's hides and carcasses are cleared before the next one's animals are at the rings
  const w = (x) => ((x % 1440) + 1440) % 1440;
  plans.forEach((P, i) => { const nx = plans[i + 1]; if (nx) for (const it of P.items) if (it.name === 'hide_bull' || /^carcass_hung_goat/.test(it.name)) it.show[1] = w(nx.M0 - 6); });
  return { rounds: plans, total, left, wine: plans[plans.length - 1].wine, last: plans[plans.length - 1] };
}
