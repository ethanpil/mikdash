// Stacks the firewood of the three ma'arachot log by log (src/world/altar/woodpile.js) and writes where each log came to rest:
//   node tools/bake/woodpile.mjs        → src/world/altar/woodpile-laid.js
// Run it again when site.js's altar.maarachah-area (the piles' boxes, the tapuach) or the logs' shapes change.
import { writeFileSync } from 'node:fs';
import { SITE } from '../../src/data/site.js';
import { Field, stack, layLog } from '../../src/world/altar/woodpile.js';
import { fromSite, greatBed, bedHeight } from '../../src/world/altar/pile-shape.js';

const area = fromSite(SITE), HEART = greatBed(area).heart;
const stream = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cl = (x) => Math.min(1, Math.max(0, x));

function great() {
  const { min: [x0, y0, Z], max: [x1, y1, zt] } = area.great, [tx, ty] = area.tapuach.center, { radius: TR, height: TH } = area.tapuach;
  const yc = (y0 + y1) / 2, rnd = stream(5786);
  const mound = (X, Y) => { const r = Math.hypot(X - tx, Y - ty); return Z + Math.max(0, Math.min(TH, 0.84 * (TR - r))); };
  const F = new Field(x0 - 3, y0 - 1.5, x1 + 1.5, y1 + 1.5, 0.05, (X, Y) => Math.max(mound(X, Y), bedHeight(area, X, Y)));
  const H = zt - Z;
  // the shape wanted: shoulders leaning in on the south, the north and the face, the heart burnt lower over its coals; on
  // the west it leans on the tapuach's flank
  const shape = (X, Y) => {
    const e = Math.min(Y - y0, y1 - Y), f = x1 - X;
    if (e < 0 || f < 0) return Z - 1;
    const h = Math.hypot((X - HEART[0]) / 1.4, (Y - HEART[1]) / 2.0);
    return Z + (H - 0.12) * cl((e + 0.15) / 0.85) ** 0.75 * cl((f + 0.2) / 0.8) ** 0.7 - (h < 1 ? 0.42 * (1 - h * h) : 0);
  };
  // the face's opening on the east (Bartenura, Tamid 2:4: "its face — the opening and the window of the pile — to the
  // east"): left free, then bridged by three logs, the pile going on above them
  const mouth = (X, Y) => X > x1 - 1.9 && Math.abs(Y - yc) < 0.62;
  const o = { F, rnd, xs: [x0 - 1.6, x1], ys: [y0, y1], len: [1.05, 2.4], r: [0.13, 0.25], across: 0.12, sp: null, least: 0.2 };
  const out = stack({ ...o, target: (X, Y) => (mouth(X, Y) ? Z - 1 : Math.min(shape(X, Y), Z + 0.95)) });
  for (const [k, X] of [x1 - 1.65, x1 - 1.2, x1 - 0.78].entries()) {
    let r = null;                      // (the first of a few logs that lies level there)
    for (let j = 0; j < 24 && !r; j++) r = layLog(F, { X: X + 0.04 * (j % 5 - 2), Y: yc + 0.05 * (k - 1), len: 2.3 + 0.1 * k, r: 0.19 - 0.015 * k, yaw: Math.PI / 2 + 0.05 * (k - 1), roll: k * 2 + j, kind: 0, sp: k, seed: 77 + k + 10 * j }, Infinity, true);
    if (r) out.push(r); else console.warn('lintel', k, 'does not lie');
  }
  out.push(...stack({ ...o, target: (X, Y) => (X > x1 - 0.55 && Math.abs(Y - yc) < 0.7 ? Z - 1 : shape(X, Y)), least: 0.17 }));
  // the two gizrin (Yoma 2:5; Rambam TuM 2:2), of the measure Moshe made them: an amah by an amah and thin (Zevachim 62b).
  // On the finished pile, from its face, north of its middle, out of the way of the limbs thrown from the south ⚙
  const two = [1.35, 2.25].map((d, k) => {
    let r = null;
    for (let j = 0; j < 240 && !r; j++) r = layLog(F, { X: x1 - 1.4 - 0.1 * (j % 15), Y: yc + d - 0.4 + 0.06 * Math.floor(j / 15), len: 1, r: 0.073, yaw: 0.12 - 0.3 * k, roll: 0, kind: 3, sp: 1, seed: 90 + k }, Infinity, true);
    if (!r) console.warn('gizer', k, 'does not lie');
    return r;
  });
  return { out, two };
}

function small(b, sp, seed, r, across) {
  const { min: [x0, y0, Z], max: [x1, y1, zt] } = b, rnd = stream(seed);
  const F = new Field(x0 - 1, y0 - 1, x1 + 1, y1 + 1, 0.05, (X, Y) => bedHeight(area, X, Y));
  const target = (X, Y) => { const e = Math.min(X - x0, x1 - X, Y - y0, y1 - Y); return e < -0.05 ? Z - 1 : Z + (zt - Z - 0.05) * cl((e + 0.2) / 0.6) ** 0.7; };
  return stack({ F, rnd, target, xs: [x0, x1], ys: [y0, y1], len: [0.75, Math.min(1.5, x1 - x0)], r, across, sp, least: 0.13 });
}

const G = great();
const L = { great: G.out, two: G.two, incense: small(area.incense, 0, 41, [0.08, 0.14], 0.5), kiyum: small(area['kiyum-haesh'], null, 43, [0.1, 0.18], 0.5) };
const rows = (a) => `[\n${a.map((r) => `  [${r.join(', ')}],`).join('\n')}\n]`;
writeFileSync(new URL('../../src/world/altar/woodpile-laid.js', import.meta.url),
  `// Written by tools/bake/woodpile.mjs: where each log of the three ma'arachot came to rest, in the order laid. Do not edit.
// [X, Y, Z of its middle (site amot), yaw, roll (rad), slopes along X and Y, length, radius (amot), kind, species, seed]
export const LAID_FOR = '${area.key}';
${Object.entries(L).map(([k, a]) => `export const ${k.toUpperCase()} = ${rows(a)};`).join('\n')}
`);
console.log(Object.entries(L).map(([k, a]) => `${k} ${a.length}`).join(', '), 'top', Math.max(...L.great.map((r) => r[2] + r[8])).toFixed(2));
