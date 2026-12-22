// The last step of the two box meshers (courts/lib/geo.js, heichal/lib/geo.js gridSolid): the greedy-merged faces, held as
// grid indices, become triangles.
//
// T-junctions: a merged face's long edge used to run past the corners of its smaller neighbours. The rasteriser then left
// single-pixel holes along it (the sky, or a room's far wall, twinkling through a solid wall). Every grid corner some face
// uses is now a vertex of each edge that passes through it, so the solid is watertight.
//
// Ledges (tiers without multisampling: `setLedgeSoftness`): a step a few centimetres deep is thinner than a pixel from
// 20–30 m on, and shows as a dotted dark line that crawls. There its normal leans to the wall it belongs to.
export const LEDGE_MAX = 0.4;   // amot: a face narrower than this, and at least LEDGE_ASPECT times as long, is a ledge
export const LEDGE_ASPECT = 6;
let ledge = 0;
/** 0 (as built) … 1 (a ledge is lit exactly as its wall). Set before the world is built. */
export function setLedgeSoftness(v) { ledge = v; }
export const ledgeSoftness = () => ledge;

/** n leaning toward the wall's outward direction `out` (both unit, site frame) */
export function ledgeNormal(n, out) {
  const v = [0, 1, 2].map((a) => n[a] * (1 - ledge) + out[a] * ledge);
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * quads: [{ axis, dir, p, u0, u1, v0, v1, m }] in indices of the grid G (u × v = +axis); m: the Mesher that takes the face.
 * isSolid(i, j, k): is that grid cell part of the solid?
 */
export function emitGridQuads(quads, G, isSolid) {
  const n0 = G[0].length, n1 = G[1].length;
  const id = (c) => (c[2] * n1 + c[1]) * n0 + c[0];
  const used = new Set();
  const at = (q, u, v) => { const c = [0, 0, 0]; c[q.axis] = q.p; c[(q.axis + 1) % 3] = u; c[(q.axis + 2) % 3] = v; return c; };
  for (const q of quads) for (const u of [q.u0, q.u1]) for (const v of [q.v0, q.v1]) used.add(id(at(q, u, v)));
  const pos = (c) => [G[0][c[0]], G[1][c[1]], G[2][c[2]]];
  for (const q of quads) {
    // the outline, counter-clockwise seen from +axis, with every used corner on the way
    const ring = [];
    const put = (u, v, corner) => { const c = at(q, u, v); if (corner || used.has(id(c))) ring.push(pos(c)); };
    for (let u = q.u0; u < q.u1; u++) put(u, q.v0, u === q.u0);
    for (let v = q.v0; v < q.v1; v++) put(q.u1, v, v === q.v0);
    for (let u = q.u1; u > q.u0; u--) put(u, q.v1, u === q.u1);
    for (let v = q.v1; v > q.v0; v--) put(q.u0, v, v === q.v1);
    if (q.dir < 0) ring.reverse();
    const nrm = ledge > 0 ? leaned(q, G, isSolid) : null;
    const tri = nrm ? (a, b, c) => q.m.triN(a, b, c, nrm, nrm, nrm) : (a, b, c) => q.m.tri(a, b, c);
    if (ring.length === 4) { tri(ring[0], ring[1], ring[2]); tri(ring[0], ring[2], ring[3]); continue; }
    const mid = [0, 1, 2].map((a) => { let lo = Infinity, hi = -Infinity; for (const r of ring) { lo = Math.min(lo, r[a]); hi = Math.max(hi, r[a]); } return (lo + hi) / 2; });
    for (let i = 0; i < ring.length; i++) tri(ring[i], ring[(i + 1) % ring.length], mid);
  }
}

/** the leaned normal of a ledge face, or null when the face is not one */
function leaned(q, G, isSolid) {
  const ua = (q.axis + 1) % 3, va = (q.axis + 2) % 3;
  const du = G[ua][q.u1] - G[ua][q.u0], dv = G[va][q.v1] - G[va][q.v0];
  const thinU = du < dv, thin = thinU ? du : dv, long = thinU ? dv : du;
  if (thin > LEDGE_MAX || long < thin * LEDGE_ASPECT) return null;
  // outward: the side on which the solid under the face ends
  const c = [0, 0, 0];
  c[q.axis] = q.dir > 0 ? q.p - 1 : q.p;
  c[ua] = q.u0; c[va] = q.v0;
  const a = thinU ? ua : va;
  c[a] = thinU ? q.u1 : q.v1;
  const plus = !isSolid(c[0], c[1], c[2]);
  c[a] = (thinU ? q.u0 : q.v0) - 1;
  const minus = !isSolid(c[0], c[1], c[2]);
  if (plus === minus) return null;
  const out = [0, 0, 0], n = [0, 0, 0];
  out[a] = plus ? 1 : -1;
  if (a === 2) return null;   // a jamb's or a plinth's edge: its wall is not the face above or below it
  n[q.axis] = q.dir;
  return ledgeNormal(n, out);
}
