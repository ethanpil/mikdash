// Group G3 — the per-date plan accumulator shared by the morning, song and afternoon builders.
//   L[pool][slot] = [Script, …]  each figure's timelines (non-overlapping)
//   props[name]   = [{ t0, t1, at, h, c }]  free vessels' windows (c: what stands in them, script.js FreeProps)
//   lampOut[i] / lampLight[i]  the morning cleaning and the evening lighting of each lamp (NaN: never)
//   lampFill[i] = { out, in, pour: [a, b] }  when the old wick leaves the lamp, the new one lies in it, the oil runs in
//   stepTools [[name, t0, t1]]  the tools of the lamps in a man's hands (else they lie on the stone's second step)
//   coals [{ on, spread, burn }], ash, incense, silverOut, curtain  what lies on the golden altar, smoke, the silver pan out,
//                                             the gate curtain's wanted amount (keyframes)
//   cues   [{ key, t, sound?: [id, pos, opts], caption?: {en, he}, at, range, kind? }]
//   prost  the people's prostrations (start minutes);  hush [[t0, t1]]
import { baseProp } from '../../../people/contents.js';
import { fitReaches } from '../../lib/hands.js';

// (scale 1: they work at the Menorah and the golden altar, whose clips come to one height above the floor)
export const POOLS = {
  clearing: { role: 'kohen', scale: 1, count: 2, seed: 0x6764, importance: 3 },   // = gates.js clearing men / great-gate opener
  gazit: { role: 'kohen', scale: 1, count: 5, seed: 0x6745, importance: 3 },      // = lotteries' 'gazit:k' circle (3 incense, 4 pan)
  servers: { role: 'kohen', scale: 1, count: 9, seed: 0x6733, importance: 3 },
  brothers: { role: 'kohen', count: 18, seed: 0x6734, importance: 2 },
  segan: { role: 'segan', count: 1, seed: 0x7367, importance: 3 },      // = tamid-morning's segan (Shabbat hand-over)
  kg: { role: 'kohen_gadol', scale: 1, count: 1, seed: 0x6b67, importance: 3 },   // = tamid-morning's Kohen Gadol
  levites: { role: 'levi', count: 13, seed: 0x6735, importance: 3 },      // g3/song.js LEVITES: twelve and the officer
  boys: { role: 'levi_boy', count: 4, seed: 0x6736, importance: 2 },
};
// servers: F friend (am) · M memuneh · I2 incense (pm) · F2 friend (pm) · T1/T2 trumpeters (pm) · W2 wine (pm) · P2 pan · B2 menorah (Shabbat pm)
export const SRV = { F: 0, M: 1, I2: 2, F2: 3, T1: 4, T2: 5, W2: 6, P2: 7, B2: 8 };

export function newDay(W) {
  const L = {};
  for (const k of Object.keys(POOLS)) L[k] = Array.from({ length: POOLS[k].count }, () => []);
  return {
    W, L, props: {}, lampOut: new Array(7).fill(NaN), lampLight: new Array(7).fill(NaN), lampFill: [], stepTools: [],
    coals: [], incense: [], silverOut: [], curtain: [], cues: [], prost: [], hush: [], libs: [], warn: [],
  };
}
export const add = (D, pool, i, S) => { D.L[pool][i].push(S); return S; };
/** when all the timelines are whole: each reach fitted to what it sets down or takes up (lib/hands.js) */
export const finish = (D) => { for (const pool of Object.values(D.L)) for (const list of pool) for (const S of list) fitReaches(S.steps); return D; };
/** a vessel standing free from t0 to t1; name: with what it holds ('machtah_gold:coals/0.8'); c: contents that change */
export const win = (D, name, t0, t1, at, h = 0, c = null) => { (D.props[baseProp(name)] ||= []).push({ t0, t1, at, h, c: c || (name.includes(':') ? name : null) }); };
export const cue = (D, key, t, o) => { D.cues.push({ key: `${key}:${Math.round(t * 10)}`, t, ...o }); };
