// Nothing on the altar's fire hangs in the air, lies beyond the wood or goes through a log: node src/world/altar/dev/pile-check.mjs
// The wood as it is laid (woodpile-laid.js), then full days' offerings as the choreographies throw them (from the south, the
// east and the sovev), at several moments of each part's burning. In the app: sim/dev/tests/altar-fire.js, every kind of day.
import { readFileSync, existsSync } from 'node:fs';
import { BurnPlan, shapeOf, AMAH } from '../burn-plan.js';
import { burnGeometry, burnName, lieOf } from '../burn-shapes.js';
import { fromSite } from '../pile-shape.js';
import { SITE } from '../../../data/site.js';
import { setLimbs } from '../../../people/limbs.js';
import { checkPlan, failures } from './check-core.js';

const L = new URL('../../../../public/assets/limbs/', import.meta.url), m = new Map();
const shape = (n) => {
  if (!m.has(n)) {
    const g = burnGeometry(n, 1), p = g.attributes.position.array, v = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) { v[i] = p[i] / AMAH; v[i + 1] = -p[i + 2] / AMAH; v[i + 2] = p[i + 1] / AMAH; }
    const s = shapeOf(v, g.index.array, lieOf(n));
    s.y0 = g.userData.turned ? -Math.PI / 2 : 0;
    m.set(n, s);
  }
  return m.get(n);
};
const area = fromSite(SITE), G = area.great;
const LAMB = ['limb_head', 'limb', 'limb_foreleg', 'limb_foreleg', 'limb_oketz', 'limb', 'limb_chazeh', 'limb_gerah', 'limb_dofen', 'limb_dofen_l', 'entrails_bazach'];
const BULL = ['bull_head', 'bull_leg', 'bull_leg', 'bull_foreleg', 'bull_foreleg', 'bull_oketz', 'bull_chazeh', 'bull_neck', 'bull_dofen', 'bull_dofen', 'entrails_bull', 'entrails_bull1'];
const at = (list, t0, dt, side, o = {}) => list.map((name, i) => ({ name: burnName(name), t: t0 + i * dt, h: side === 'south' ? 0 : 270,
  from: side === 'south' ? [G.min[0] + 1.2 + (i % 5) * 1.15, G.min[1] - 1.1, G.min[2] + 2.65] : [G.max[0] + 1, G.min[1] + 1 + (i % 6) * 1.2, G.min[2] + 2.65], key: `${name}@${t0 + i * dt}`, seed: i + t0, ...o }));
const days = {
  'a weekday: the two temidim, private offerings, the night': [...at([...LAMB, 'solet', 'chavitin'], 440, 0.6, 'south'), ...at([...LAMB, 'solet', 'chavitin'], 870, 0.6, 'south'),
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => at([...LAMB, 'solet'], 480 + 45 * k, 0.05, 'east', { pace: 0.5 })), ...[0, 1, 2, 3].flatMap((k) => at(['eimurim', 'eimurim_goat', 'bird_head', 'bird'], 500 + 70 * k, 9, 'east', { pace: 0.5 })),
    ...at(['limb_oketz', 'limb_chazeh', 'limb_gerah'], 1030, 11, 'east', { burn: 640, turns: [1100, 1200, 1380] })],
  'Rosh Chodesh: two bulls, a ram, seven lambs': [...at(LAMB, 440, 0.6, 'south'), ...[0, 1].flatMap((k) => at(BULL, 520 + 9 * k, 0.1, 'east')), ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => at([...LAMB, 'solet'], 545 + 6 * k, 0.07, 'east'))],
  'a full day of the public\'s offerings': [...at(LAMB, 440, 0.6, 'south'), ...Array.from({ length: 26 }, (_, k) => at(k % 3 ? [...LAMB, 'solet'] : ['bird_head', 'bird', 'bird_head', 'bird', 'solet', 'eimurim', 'eimurim_goat', 'solet', 'bird_head', 'bird', 'eimurim'], 470 + 13 * k, k % 3 ? 0.05 : 1.1, k % 2 ? 'east' : 'south', { pace: 0.5, seed: k * 31 })).flat(),
    // the birds from the south-east corner (Zevachim 6:5)
    ...Array.from({ length: 24 }, (_, k) => at(['bird_head', 'bird'], 476 + 13 * k, 0.4, 'east', { pace: 0.5, seed: k, from: [G.max[0] + 4, G.min[1] - 9.5, G.min[2] - 0.5] })).flat()],
  'the showbread\'s frankincense': [0, 1].map((k) => ({ name: 'bazichin', pile: 'incense', t: 500 + k, near: [(area.incense.min[0] + area.incense.max[0]) / 2 + 0.35 * (k ? 1 : -1), (area.incense.min[1] + area.incense.max[1]) / 2], from: [area.incense.min[0], area.incense.max[1] + 1, 27.3], key: `b${k}` })),
};
// --dense: at 25 moments of each part's burning instead of 4 (minutes)
const dense = process.argv.includes('--dense') ? (it) => Array.from({ length: 25 }, (_, i) => it.t + 0.02 + (P1.end(it) - it.t - 0.02) * (i + 0.37) / 26) : null, P1 = new BurnPlan(area, shape);
let bad = 0;                                        // (the simple stand-ins lie there only until the prepared parts have come: twice the slack)
for (const limbs of [false, true]) {
  if (limbs) { if (!existsSync(L)) break; const b = readFileSync(new URL('limbs.bin', L)); setLimbs(JSON.parse(readFileSync(new URL('limbs.json', L))), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); m.clear(); }
  for (const [name, items] of Object.entries(days)) {
    const P = new BurnPlan(area, shape), t0 = performance.now();
    P.set(items); P.upTo(1e5);
    const ms = performance.now() - t0, r = checkPlan(P, dense), f = failures(r, limbs ? 1 : 2), mx = (k) => (Math.max(...r.map((w) => w[k])) * 48).toFixed(1);
    bad += f.length;
    console.log(`${f.length ? 'FAIL' : 'ok  '} ${name} (${limbs ? 'prepared' : 'simple'} parts): ${items.length} parts in ${ms.toFixed(0)} ms; worst: ${mx('float')} cm of air, ${mx('cut')} cm into what is under it, ${mx('out')} cm past the wood; held by one side with ${(r.map((w) => w.hang).sort((a, b) => a - b)[Math.floor(0.95 * r.length)] * 48).toFixed(0)} cm of air under the other: 5 % of them; highest heap ${(mx('high') / 100).toFixed(1)} m`);
    for (const w of f.slice(0, +process.env.N || 6)) console.log(`     ${w.key}: air ${(w.float * 48).toFixed(1)} cut ${(w.cut * 48).toFixed(1)} out ${(w.out * 48).toFixed(1)} at ${w.t?.toFixed(0)}/${w.tc?.toFixed(0)}`);
  }
}
console.log(bad ? `${bad} parts do not lie properly` : 'everything lies on the wood');
process.exit(bad ? 1 : 0);
