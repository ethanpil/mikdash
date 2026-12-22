// The three ma'arachot and their coal beds as plain numbers from site.js (altar.maarachah-area), shared by the builder
// (fire.js), the stacking (tools/bake/woodpile.mjs), the burning (burning.js) and the checks.
export function fromParams(p) {
  const a = { tapuach: p.tapuach };
  for (const q of p.piles) a[q.id] = q.box;
  a.key = p.piles.map((q) => `${q.id}:${[...q.box.min, ...q.box.max].join(',')}`).join(';') + `;t:${p.tapuach.center.slice(0, 2)},${p.tapuach.radius},${p.tapuach.height}`;
  return a;
}
export const fromSite = (S) => fromParams((S.elements['altar.maarachah-area'] || S.get?.('altar.maarachah-area')).params);

/** the great pile's bed of coals: an oval about [x, y], the heart where the fire is deepest; its height at the middle (amot) */
export function greatBed(a) {
  const x = a.great.min[0], y = (a.great.min[1] + a.great.max[1]) / 2;
  return { at: [x + 1.9, y], r: [3.6, 4.2], h: 0.42, heart: [x + 2.9, y] };
}
const bump = (X, Y, c, r, h) => { const q = Math.hypot((X - c[0]) / r[0], (Y - c[1]) / r[1]); return q < 1 ? h * Math.pow(1 - q * q, 0.8) : 0; };
/** the top of the coals and the floor at (X, Y), site Z */
export function bedHeight(a, X, Y) {
  const Z = a.great.min[2], G = greatBed(a);
  let h = bump(X, Y, G.at, G.r, G.h);
  for (const k of ['incense', 'kiyum-haesh']) {
    const b = a[k], w = b.max[0] - b.min[0], d = b.max[1] - b.min[1];
    h = Math.max(h, bump(X, Y, [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2], [w * 0.56, d * 0.56], 0.3));
  }
  return Z - 0.02 + h;
}
