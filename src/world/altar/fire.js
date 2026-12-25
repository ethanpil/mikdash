// The altar top: the ash floor of the ma'arachah place, the tapuach and the three ma'arachot (lock #17, R' Yosi).
//
// Tamid 2:2 — the tapuach, the ash mound in the middle of the altar ("at times ~300 kor"); Tamid 2:3 — "they began to
// bring up gizrin (cut pieces) to arrange the fire": all woods are valid except olive and vine, the custom: branch-wood
// (marbiyot) of fig, walnut and oil-tree (pine); Tamid 2:4 — the great pile to the east, its face east, the inner ends
// of the gizrin touching the tapuach, with air between the gizrin where the kindling was lit; Tamid 2:5 — the second
// pile for the incense coals opposite the SW horn, drawn 4 amot north (fine fig wood); Yoma 45a (R' Yosi) — the third
// pile, for keeping the fire. The gizer itself (Zevachim 62b): "the gizrin Moshe made — length an amah, width an amah,
// thickness as the strickle of a heaped se'ah; R' Yirmiyah: in a shortened amah". Positions/sizes from site.js
// altar.maarachah-area params. Second Temple: an ordinary wood fire (fx 'pyre'), smoke straight up; no heavenly glow.
// Movables: 'altar.maarachah.great.pile', '….incense.pile' (plan(p): wood-live.js), 'altar.tapuach' (grow(f),
// heightAt(X, Y)), 'altar.two-logs' (lay(l)), 'altar.ash-cast' (cast(l)) — below.
import { Group, Mesh, OctahedronGeometry, Matrix4, Quaternion, Euler, Vector3, BufferGeometry, Float32BufferAttribute } from 'three';
import { heightField, polarField, logGeometry, logBetween, rng, noise2, Mesher } from './lib.js';
import { laidLog, Field } from './woodpile.js';
import * as LAID from './woodpile-laid.js';
import { LiveWood, LiveBoards, AshCast } from './wood-live.js';
import { fromParams, greatBed, bedHeight } from './pile-shape.js';
import { dressWood } from './wood-tex.js';
import { applyWorldUV, mergeGeometries } from '../geom.js';

export function buildFire(A) {
  const { el, d, B, ctx } = A;
  const R = rng(A.seed ^ 0x5a17);
  const nz = noise2(A.seed + 17);
  const maar = el('altar.maarachah-area');
  const Z = maar.box.min[2];
  const [mx0, my0] = maar.box.min, [mx1, my1] = maar.box.max;
  const tp = maar.params.tapuach;
  const [tcx, tcy] = tp.center;
  const TR = tp.radius, TH = tp.height;
  const piles = Object.fromEntries(maar.params.piles.map((p) => [p.id, p]));
  const ASH = 'ash';
  const BARK = A.mat('timber_burn_walnut', A.mat('timber_bark_walnut', 'timber_rough'));
  const ASHB = A.mat('ash_burn', 'ash');
  // charred wood and charcoal: the materials task's timber_charred once it exists; meanwhile the darkest non-metal key
  // (glass_dark: charcoal's satin black) — never the fresh bark, which hid the burnt core
  const CHAR = A.mat('timber_charred', A.mat('glass_dark', BARK));

  // ---------------------------------------------------------------- the tapuach: heaped ash at its angle of repose
  // a broad, slightly flattened crown, straight flanks (tan ≈ 0.84, 40°: site.js's 3 high on a radius of 4 leaves no
  // room for gentler flanks), a soft talus toe running 0.6 amah past the radius into the floor drift.
  // qa-r2-fix-world: a heap of dumped, slumping ash, not a turned dome ⚙ — the crest stands off-centre toward the west
  // (the ash is raked up onto it from the fires on the east, Tamid 2:2, so the east flank is the long one), the
  // footprint is an irregular oval pushed out in a few slump tongues, the flanks carry broad low-frequency swells and
  // shallow chutes where loose ash has run down the fall line, and (detail ≥ 2) shovel scoops.
  // Everything is sampled in plan (X, Y), so the surface is continuous through the crown (no pinched star).
  const SL = 0.84, RE = TR + 0.6;
  const span = 2 * TH / SL - RE, rTot = RE - span;      // flank length; crown radius + toe width
  const rCr = rTot * 0.6, rFl = rCr + span, apr = RE - rFl;
  const prof = (r) => (r <= rCr ? TH - (SL / (2 * rCr)) * r * r
    : r <= rFl ? TH - SL * rCr / 2 - SL * (r - rCr)
      : r < RE ? (SL / (2 * apr)) * (RE - r) * (RE - r) : 0);
  const RT = rng(A.seed ^ 0x7a9c);                       // the heap's own stream (nothing else on the altar moves)
  const angD = (a, b) => { let x = (a - b) % (2 * Math.PI); if (x > Math.PI) x -= 2 * Math.PI; if (x < -Math.PI) x += 2 * Math.PI; return x; };
  const tongues = Array.from({ length: 4 }, (_, i) => ({ a: (i / 4) * 2 * Math.PI + 0.9 + RT() * 1.1, w: 0.32 + 0.22 * RT(), amp: 0.04 + 0.05 * RT() }));
  const chutes = Array.from({ length: d >= 2 ? 9 : d >= 1 ? 6 : 0 }, () => ({ a: RT() * 2 * Math.PI, w: 0.22 + 0.2 * RT(), dep: 0.07 + 0.08 * RT() }));
  const SKEW = [-0.5, 0.25];                             // the crest's offset from the centre (amot) ⚙
  // (scaled by 0.96 so the mean footprint stays site.js's: the tongues push it out ≤ ½ amah in a few directions)
  const lobe = (t) => 0.96 * (1 + 0.06 * Math.cos(2 * (t - 0.5)))              // an oval, its long axis WSW–ENE
    * (1 + 0.085 * nz(Math.cos(t) * 0.9 + 3.1, Math.sin(t) * 0.9 + 7.3, 2) + 0.03 * nz(Math.cos(t) * 2.2 + 11, Math.sin(t) * 2.2 + 5, 2))
    + tongues.reduce((s, g) => s + g.amp * Math.exp(-((angD(t, g.a) / g.w) ** 2)), 0);
  const scoops = [];
  if (d >= 2) for (let i = 0; i < 6; i++) {
    const a = R() * Math.PI * 2, rr = TR * (0.45 + 0.35 * R());
    scoops.push({ x: tcx + Math.cos(a) * rr, y: tcy + Math.sin(a) * rr, a, w: 0.35 + 0.2 * R(), l: 0.55 + 0.3 * R(), dep: 0.1 + 0.08 * R() });
  }
  const tapZ = (X, Y) => {
    let dx = X - tcx, dy = Y - tcy, t = Math.atan2(dy, dx);
    const r0 = Math.hypot(dx, dy) / (RE * lobe(t));
    if (r0 >= 1) return Z - 0.03;
    // the crest carried off-centre: the profile is read about a centre that moves with the height (none at the toe)
    const k = (1 - r0) * (1 - r0);
    dx -= SKEW[0] * k; dy -= SKEW[1] * k; t = Math.atan2(dy, dx);
    const r01 = Math.min(0.999, Math.hypot(dx, dy) / (RE * lobe(t)));
    const flank = Math.sin(Math.PI * Math.min(1, r01 * 1.15));     // 0 at the crown's centre and at the toe
    let h = prof(r01 * RE) * (1 + 0.07 * Math.cos(t - 3.6));          // a little fuller toward the WSW
    h += 0.24 * nz(X * 0.26 + 13, Y * 0.26 - 7, 2) * flank;                                // broad swells of the dumps
    for (const g of tongues) h += 1.6 * g.amp * Math.exp(-((angD(t, g.a) / g.w) ** 2)) * Math.max(0, Math.sin(Math.PI * Math.min(1, (r01 - 0.45) / 0.55)));
    if (d >= 1) {
      h += 0.16 * nz(X * 0.45 + 4, Y * 0.45 - 2, 3) * flank;                               // lumps of dumped shovelfuls
      // chutes down the fall line on the flanks, widening toward the toe
      const fl = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (r01 - 0.3) / 0.68))));
      for (const c of chutes) { const q = angD(t, c.a) * r01 * RE / (c.w * (0.6 + 0.6 * r01)); h -= c.dep * Math.exp(-q * q) * fl; }
    }
    if (d >= 2) h += 0.07 * nz(X * 1.6 - 9, Y * 1.6 + 3, 2) * flank;                       // slumps
    // the crest is dumped ash too: lumps over the crown as well (they fade out toward the toe, which meets the floor)
    const crown = Math.max(0, 1 - Math.max(0, r01 - 0.55) / 0.35);
    if (d >= 1) h += (0.13 * nz(X * 0.62 + 2, Y * 0.62 + 9, 2) + (d >= 2 ? 0.05 * nz(X * 2.1 + 5, Y * 2.1 - 1, 2) : 0)) * crown * (1 - 0.5 * flank);
    for (const s of scoops) {                                                              // shovel scoops on the flanks
      const ux = X - s.x, uy = Y - s.y, ca = Math.cos(s.a), sa = Math.sin(s.a);
      const along = (ux * ca + uy * sa) / s.l, across = (-ux * sa + uy * ca) / s.w;
      h -= s.dep * Math.exp(-(along * along + across * across) * 2.2);
    }
    return Z - 0.03 + Math.max(0, h);
  };
  const rings = [8, 14, 24, 32][d], segs = [18, 32, 56, 72][d];
  // a movable of its own (grow(f), below); its collider stays the full mound
  const tapGeo = polarField(tcx, tcy, rings, segs, (t) => RE * lobe(t), (r01, t, X, Y) => tapZ(X, Y), (u) => 0.35 * u * u + 0.65 * u);
  ctx.addCollider(tapGeo.clone(), 'altar:tapuach');
  const tapChars = [];

  // ---------------------------------------------------------------- the ash floor of the 24 × 24 (a fine drift, 0 at the edge)
  const n = [1, 24, 40, 56][d];
  const ashH = (X, Y) => {
    const edge = Math.min(X - mx0, mx1 - X, Y - my0, my1 - Y);
    const fall = Math.min(1, Math.max(0, edge / 1.2));
    const dr = Math.hypot(X - tcx, Y - tcy);
    const skirt = Math.max(0, 1 - Math.max(0, dr - TR * 0.85) / 2.5) * 0.12;   // ash spilling off the tapuach
    return Z + fall * (0.025 + 0.03 * (nz(X * 0.45, Y * 0.45, 3) + 1) + skirt);
  };
  // (gate-world-materials: its own mesh in ash_burn — soot and charcoal painted round each arrangement, below; low keeps
  // the flat floor but on a 12 × 12 grid so the soot has vertices to live on)
  const floorGeo = heightField(mx0, my0, mx1, my1, d === 0 ? 24 : n, d === 0 ? 24 : n, d === 0 ? () => Z : ashH);
  // its border is no line: the ash ran out over the stone in a ragged edge
  {
    const p = floorGeo.attributes.position, A0 = A.AMAH;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i) / A0, Y = -p.getZ(i) / A0, ex = X < mx0 + 1e-3 ? -1 : X > mx1 - 1e-3 ? 1 : 0, ey = Y < my0 + 1e-3 ? -1 : Y > my1 - 1e-3 ? 1 : 0;
      if (!ex && !ey) continue;
      const o = 0.5 + 0.42 * nz(X * 0.8 + 3, Y * 0.8 - 5, 2) + 0.2 * nz(X * 2.6, Y * 2.6 + 8, 1);
      p.setX(i, (X + ex * o) * A0); p.setZ(i, -(Y + ey * o) * A0);
      p.setY(i, p.getY(i) + 0.006);
    }
    p.needsUpdate = true;
  }
  const ashParts = [];                                    // [geometry, x(X, Y, r01), z(X, Y, r01)] for the ash_burn mesh

  // ---------------------------------------------------------------- wood (altar-fire)
  // Every log of the three arrangements lies where it came to rest when the pile was stacked (tools/bake/woodpile.mjs →
  // woodpile-laid.js): carried by those under it, air between them, the inner ends on the tapuach's flank, the face with its
  // opening to the east (Tamid 2:4 with Bartenura). Here each becomes a mesh of bark, riven faces and ringed ends on the
  // prepared atlas and is painted by the fire: ---- the burn painting (patch.js MK_BURN), per vertex x char, y ash crust, z
  // ember glow, from how near it lies to its arrangement's heart, the log's own state, and which way it faces: logs char
  // from the heart outward and from below, the burnt ones crust grey-white with ash, and deep in the pile, facing the coals,
  // their cracks glow; the outer ends stay wood, only smoked ⚙
  const area = fromParams(maar.params), GB = greatBed(area);
  if (LAID.LAID_FOR !== area.key) console.warn('[altar] the laid firewood is not for this ma\'arachah: run tools/bake/woodpile.mjs');
  const seg = [8, 12, 16, 20][d], rows = [4, 7, 10, 14][d];
  const RB = rng(A.seed ^ 0xb0b5);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const cenOf = (b) => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
  const heats = [
    { c: GB.heart, rx: 3.1, ry: 3.9, z: Z, h: 2.1 },
    { c: cenOf(area.incense), rx: 1.35, ry: 1.35, z: Z, h: 1.1 },
    { c: cenOf(area['kiyum-haesh']), rx: 1.9, ry: 1.9, z: Z, h: 1.1 },
  ];
  /** how hot it is at a point: 1 in the heart of an arrangement, 0 at its fresh outer faces */
  const heatAt = (X, Y) => {
    let h = 0;
    for (const s of heats) { const q = Math.hypot((X - s.c[0]) / s.rx, (Y - s.c[1]) / s.ry); if (q < 1) h = Math.max(h, 1 - q); }
    return h;
  };
  // how open each place lies: the gaps of a pile are dark. The height of what lies round it, read a little way out along its
  // own normal (the piles whole: a height field of the plain logs)
  const TOP = [LAID.GREAT, LAID.INCENSE, LAID.KIYUM].map((recs) => {
    const xs = recs.map((q) => q[0]), ys = recs.map((q) => q[1]);
    const F = new Field(Math.min(...xs) - 1.6, Math.min(...ys) - 1.6, Math.max(...xs) + 1.6, Math.max(...ys) + 1.6, 0.1, () => Z);
    for (const q of recs) { const g = laidLog(q, 7, 3); F.mesh(g.p, g.idx); }
    return F;
  });
  const openAt = (F, X, Y, z, nx, ny, nz) => {
    let o = 0;
    for (const s of [0.12, 0.35, 0.75]) o += 1 / (1 + 7 * Math.max(0, F.at(X + nx * s, Y + ny * s) - z - nz * s - 0.03) ** 1.3);
    return Math.max(0.16, (o / 3) * (0.72 + 0.28 * Math.min(1, 1.3 + nz)));
  };
  const logGeo = (rec) => {
    const T = TOP[LAID.INCENSE.includes(rec) ? 1 : LAID.KIYUM.includes(rec) ? 2 : 0];
    const L = laidLog(rec, seg, rows, true), n = L.p.length / 3;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), burn = new Float32Array(n * 4);
    const own = RB() * 0.34 - 0.12;                       // the log's own state: laid on lately … long alight
    for (let i = 0; i < n; i++) {
      const X = L.p[i * 3], Y = L.p[i * 3 + 1], Zs = L.p[i * 3 + 2], nx = L.n[i * 3], ny = L.n[i * 3 + 1], nz = L.n[i * 3 + 2];
      pos[i * 3] = X * A.AMAH; pos[i * 3 + 1] = Zs * A.AMAH; pos[i * 3 + 2] = -Y * A.AMAH;
      nor[i * 3] = nx; nor[i * 3 + 1] = nz; nor[i * 3 + 2] = -ny;
      const H = heatAt(X, Y), low = sm(1.5, 0.2, Zs - Z), down = 0.5 - 0.5 * nz;
      // toward the fire: the side turned to the heart
      const to = heats[0], dx = to.c[0] - X, dy = to.c[1] - Y, dl = Math.hypot(dx, dy) || 1, facing = Math.max(0, (nx * dx + ny * dy) / dl);
      // (hours in the fire: it has crept far out along the logs, black before it is ash)
      const S = Math.sqrt(H), h = S * 1.12 + own * (0.3 + S) + 0.2 * H * facing;
      const c = L.cap[i];
      burn[i * 4 + 3] = openAt(T, X, Y, Zs, nx, ny, nz);
      burn[i * 4] = Math.min(1, Math.max(0, h * (0.82 + 0.36 * down) + (c ? 0.06 + 0.12 * H : 0.04 * down)));
      burn[i * 4 + 1] = Math.min(1, Math.max(0, (h - 0.78) * 1.6 * (0.3 + 0.65 * Math.max(0, nz))));
      burn[i * 4 + 2] = Math.min(1, Math.max(0, (H - 0.18) * 1.5 * (0.25 + 0.75 * low) * (0.35 + 0.65 * Math.max(down, facing))));
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(L.uv, 2));
    g.setAttribute('mkBurn', new Float32BufferAttribute(burn, 4));
    g.setIndex(L.idx);
    return g;
  };
  const chars = [];
  const WOODKEY = A.mat('firewood', BARK);
  const woodMat = ctx.mats.get(WOODKEY);
  dressWood(ctx, woodMat);

  // the bed of coals and ash the great pile has burnt down into, deepest at its heart, and the small piles' own heaps
  const gp = piles.great.box;
  const [gx0, gy0, gz0] = gp.min, [gx1, gy1] = gp.max;
  const gcy = (gy0 + gy1) / 2, gcx = (gx0 + gx1) / 2;
  const [bcx, bcy] = GB.at, [brx, bry] = GB.r;
  const bedZ = (X, Y) => { const b = bedHeight(area, X, Y); return b > Z ? b + (d >= 1 ? 0.05 * nz(X * 1.6 + 2, Y * 1.6 - 6, 2) : 0) : b; };
  const bedOf = (cx, cy, rx, ry, big) => ashParts.push([polarField(cx, cy, (big ? [5, 8, 12, 16] : [3, 4, 6, 8])[d], (big ? [18, 26, 36, 48] : [10, 16, 22, 28])[d],
    (t) => 1 / Math.hypot(Math.cos(t) / rx, Math.sin(t) / ry), (r01, t, X, Y) => bedZ(X, Y)), (X, Y, r01) => 0.35 + 0.65 * Math.pow(1 - r01, 0.6), (X, Y, r01) => 0.95 * sm(0.95, 0.3, r01)]);
  bedOf(bcx, bcy, brx, bry, true);
  const crib = (b) => {
    const [cx, cy] = cenOf(b), rr = (b.max[0] - b.min[0]) * 0.55;
    bedOf(cx, cy, rr, rr, false);
    return { cx, cy, rr, z0: Z };
  };
  const cribI = crib(area.incense), cribK = crib(area['kiyum-haesh']);

  // ---------------------------------------------------------------- charcoal and half-burnt chunks (detail ≥ 1)
  if (d >= 1) {
    const oct = new OctahedronGeometry(1, 0);
    const q = new Quaternion(), e = new Euler(), sv = new Vector3(), pv = new Vector3(), mtx = new Matrix4();
    const chunk = (X, Y, Zs, size, list = chars, rnd = R, sink = 0) => {
      e.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3);
      q.setFromEuler(e);
      const sz = size * A.AMAH;
      sv.set(sz * (0.8 + 0.6 * rnd()), sz * (0.45 + 0.3 * rnd()), sz * (0.6 + 0.5 * rnd()));
      pv.set(X * A.AMAH, (Zs + size * (0.12 - sink)) * A.AMAH, -Y * A.AMAH);
      list.push(applyWorldUV(oct.clone().applyMatrix4(mtx.compose(pv, q, sv))));
    };
    // on the mound itself they go with it (the tapuach movable); on the floor drift beyond its toe they stay
    const onHeap = (X, Y, size, rnd, sink) => { const zt = tapZ(X, Y), za = ashH(X, Y); chunk(X, Y, Math.max(zt, za), size, zt >= za ? tapChars : chars, rnd, sink); };
    const nT = [0, 14, 28, 40][d];
    for (let i = 0; i < nT; i++) {                       // scattered over the flanks and toe, thicker toward the toe
      const a = R() * Math.PI * 2, r01 = 0.4 + 0.6 * Math.sqrt(R());
      onHeap(tcx + Math.cos(a) * RE * lobe(a) * r01, tcy + Math.sin(a) * RE * lobe(a) * r01, 0.035 + 0.055 * R(), R, 0);
    }
    // qa-r2-fix-world: dark streaks of charcoal down the fall line — the coarse, half-burnt bits raked up with the ash
    // roll furthest and gather in fans at the toe; most on the east flank, where the fire's ash is thrown up ⚙
    const RS2 = rng(A.seed ^ 0x3c5d);
    const nS = [0, 9, 16, 22][d];
    for (let k = 0; k < nS; k++) {
      const a0 = k < nS * 0.55 ? (RS2() - 0.5) * 2.2 : RS2() * 2 * Math.PI;      // the east sector first
      for (let r01 = 0.3 + 0.15 * RS2(); r01 < 1.04; r01 += 0.035 + 0.04 * RS2()) {
        const n2 = r01 > 0.75 ? 2 : 1;
        for (let j = 0; j < n2; j++) {
          const a = a0 + (RS2() - 0.5) * (0.05 + 0.16 * r01);
          const rr = RE * lobe(a) * Math.min(1.02, r01 + (RS2() - 0.5) * 0.03);
          onHeap(tcx + Math.cos(a) * rr, tcy + Math.sin(a) * rr, 0.025 + 0.04 * RS2() + 0.04 * r01 * RS2(), RS2, 0.18);
        }
      }
    }
    // a few charred stubs of gizrin raked up with the ash, half buried at the toe (not on the east, where the great
    // pile's billets touch the heap) ⚙
    if (d >= 2) for (let i = 0; i < 6; i++) {
      const a = 0.9 + RS2() * (2 * Math.PI - 1.8), r01 = 0.82 + 0.12 * RS2(), rr = RE * lobe(a) * r01;
      const X = tcx + Math.cos(a) * rr, Y = tcy + Math.sin(a) * rr, L = 0.35 + 0.3 * RS2(), yaw = a + Math.PI / 2 + (RS2() - 0.5) * 1.2;
      const p0 = [X - Math.cos(yaw) * L / 2, Y - Math.sin(yaw) * L / 2], p1 = [X + Math.cos(yaw) * L / 2, Y + Math.sin(yaw) * L / 2];
      const r = 0.05 + 0.03 * RS2();
      const { matrix, len } = logBetween([p0[0], p0[1], tapZ(...p0) + r * 0.2], [p1[0], p1[1], tapZ(...p1) + r * 0.2]);
      const g = logGeometry(len, r * A.AMAH * 0.7, r * A.AMAH, seg, RS2, 0.05, 3, 0.8, RS2() * Math.PI);
      tapChars.push(g.side.applyMatrix4(matrix), g.caps.applyMatrix4(matrix));
    }
    const nB = [0, 20, 40, 64][d];
    for (let i = 0; i < nB; i++) {                       // on the great pile's coal bed, round its hollow heart
      const a = R() * Math.PI * 2, rq = Math.sqrt(R()) * 0.85;
      const X = bcx + Math.cos(a) * brx * rq, Y = bcy + Math.sin(a) * bry * rq;
      chunk(X, Y, bedZ(X, Y), 0.06 + 0.09 * R());
    }
    for (const c of [cribI, cribK]) for (let i = 0; i < [0, 6, 12, 18][d]; i++) {   // on the small piles' coal heaps
      const a = R() * Math.PI * 2, rq = Math.sqrt(R()) * 0.9, X = c.cx + Math.cos(a) * c.rr * rq, Y = c.cy + Math.sin(a) * c.rr * rq;
      chunk(X, Y, bedZ(X, Y), 0.04 + 0.05 * R());
    }
  }

  const merged = (list) => (list.length ? mergeGeometries(list, false) : null);
  // the billets and the ash carry the mkBurn attribute, which the StaticBatcher would strip: their own meshes (one per
  // key, as the batcher would have made); the charcoal chunks stay in the batch
  const own = (g, key, name) => {
    if (!g) return;
    g.computeBoundingSphere();
    const mesh = new Mesh(g, ctx.mats.get(key));
    mesh.name = `altar.fire:${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    A.group.add(mesh);
  };
  own(merged(LAID.KIYUM.map(logGeo)), WOODKEY, 'small-piles');
  const live = [];
  if (chars.length) B.geo(merged(chars), CHAR, { collide: false, cast: true });
  // the ash: the floor sooted and strewn with charcoal round each arrangement (x: ~0.8 m beyond its box, fading out with
  // ~0.3 m wobble), the beds' coals and glowing hearts (above)
  {
    const RS3 = rng(A.seed ^ 0x50a7);
    const soots = maar.params.piles.map((p) => ({ b: p.box, k: p.id === 'great' ? 0.95 : 0.85, w: (p.id === 'great' ? 1.4 : 1.0) + 0.3 * RS3(), ph: RS3() * 6.28 }));
    const sootAt = (X, Y) => {
      let s = 0;
      for (const o of soots) {
        const dx = Math.max(o.b.min[0] - X, 0, X - o.b.max[0]), dy = Math.max(o.b.min[1] - Y, 0, Y - o.b.max[1]);
        const w = o.w * (1 + 0.25 * nz(X * 0.9 + o.ph, Y * 0.9 - o.ph, 2));
        s = Math.max(s, o.k * Math.exp(-((dx * dx + dy * dy) / (w * w))));
      }
      return s;
    };
    const list = [[floorGeo, (X, Y) => sootAt(X, Y), () => 0], ...ashParts];
    const geos = list.map(([g, fx, fz]) => {
      const gi = g.index ? g.toNonIndexed() : g;
      const p = gi.attributes.position, out = new Float32Array(p.count * 3);
      // r01 for the beds: recovered from the geometry's own rim (the beds are polar fields about their first vertex)
      const c0 = [p.getX(0), p.getZ(0)];
      let rmax = 0;
      for (let i = 0; i < p.count; i++) rmax = Math.max(rmax, Math.hypot(p.getX(i) - c0[0], p.getZ(i) - c0[1]));
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i) / A.AMAH, Y = -p.getZ(i) / A.AMAH;
        const r01 = g === floorGeo ? 1 : Math.hypot(p.getX(i) - c0[0], p.getZ(i) - c0[1]) / (rmax || 1);
        // (a bed's rim takes the floor's own soot, the floor's soot fades out to its ragged edge: no outline shows)
        const s = sootAt(X, Y), e = Math.min(X - mx0, mx1 - X, Y - my0, my1 - Y);
        out[i * 3] = g === floorGeo ? s * sm(-0.4, 0.9, e) : s + (fx(X, Y, r01) - s) * sm(1, 0.6, r01);
        out[i * 3 + 2] = fz(X, Y, r01);
      }
      gi.setAttribute('mkBurn', new Float32BufferAttribute(out, 3));
      ctx.addCollider(gi.clone(), 'altar:ash');
      return gi;
    });
    own(mergeGeometries(geos, false), ASHB, ASHB);
  }

  // ---------------------------------------------------------------- the great pile and the tapuach as movables
  // The sim (terumat-hadeshen) takes the great pile down to its lowest billets and builds it again with the new gizrin
  // (Tamid 2:3–4), and heaps the raked ash onto the tapuach (Tamid 2:2).
  //   'altar.maarachah.great.pile', 'altar.maarachah.incense.pile'   userData.plan(p), .night(l): which log is taken off and
  //                                 laid on, by whom and when (wood-live.js); without a plan the pile stands whole.
  //   'altar.tapuach'               userData.grow(f): 1 = site.js's mound (r 4, h 3: "at times about 300 kor") … 0 = a low
  //                                 remnant (radius × 0.55, height × 0.25) after the ash was carried out ⚙ scale.
  //                                 heightAt(X, Y): the visible mound's site Z there at the current size (null off it) — the
  //                                 colliders stay static.
  // All report amount / openAmount; the tapuach also answers open(f) (the sim's door-handle contract).
  {
    // every log comes and goes by a hand's or a fork's own minute (wood-live.js), as the rites' plans say
    const pile = (recs, name) => { const w = new LiveWood(A, { recs, geos: recs.map(logGeo), material: woodMat, name }); A.group.add(w.group); A.movables.set(name, w.group); live.push(w); return w; };
    pile(LAID.GREAT, 'altar.maarachah.great.pile');
    pile(LAID.INCENSE, 'altar.maarachah.incense.pile');

    // (grow(f): the mound's radius and height factors)
    const Zb = Z - 0.03, growScale = (g) => [0.55 + 0.45 * g, 0.25 + 0.75 * g];
    const tapZg = (X, Y, sr, sz) => Zb + sz * (tapZ(tcx + (X - tcx) / sr, tcy + (Y - tcy) / sr) - Zb);
    const tap = new Group();
    tap.name = 'altar.tapuach';
    const base = new Vector3(tcx * A.AMAH, (Z - 0.03) * A.AMAH, -tcy * A.AMAH);
    tap.position.copy(base);
    const add = (g, key) => {
      const mesh = new Mesh(g.translate(-base.x, -base.y, -base.z), ctx.mats.get(key));
      mesh.name = `altar.tapuach:${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      tap.add(mesh);
    };
    // the heap's own ash key once materials adds it (greyer, streaked, roughness 1 — qa-r2-fix-world request), else the floor's
    add(tapGeo, A.mat('ash_heap', ASH));
    if (tapChars.length) add(mergeGeometries(tapChars, false), CHAR);
    const tud = {
      kind: 'mound', id: 'altar.tapuach', f: 1,
      get amount() { return tud.f; },
      get openAmount() { return tud.f; },
      grow(f) {
        const v = Math.min(1, Math.max(0, +f || 0));
        tud.f = v;
        const [sr, sz] = growScale(v);
        tap.scale.set(sr, sz, sr);
        return v;
      },
      open(f) { return tud.grow(f); },
      heightAt(X, Y) { const [sr, sz] = growScale(tud.f), h = tapZg(X, Y, sr, sz); return h > Zb + 1e-3 ? h : null; },
    };
    tap.userData = tud;
    A.group.add(tap);
    A.movables.set(tap.name, tap);
  }

  // ---------------------------------------------------------------- ash spilt onto the walkway beside the piles
  // low drifts straddling the ma'arachah line, their rims buried under the walkway and the floor ash (no open edge)
  const drift = (cx, cy, rx, ry, hh) => B.geo(polarField(cx, cy, [2, 3, 4, 5][d], [10, 14, 18, 22][d],
    (t) => 1 / Math.hypot(Math.cos(t) / rx, Math.sin(t) / ry),
    (r01, t, X, Y) => Z - 0.012 + hh * (1 - r01 * r01) * (1 + (d >= 1 ? 0.35 * nz(X * 2.1, Y * 2.1, 2) : 0))), ASH, { collide: false, cast: false });
  drift(mx1 + 0.05, gy0 + 1.1, 0.75, 1.3, 0.05);
  drift(mx1 + 0.1, gcy + 0.4, 0.85, 1.6, 0.06);
  drift(mx1 + 0.05, gy1 - 1.0, 0.7, 1.2, 0.045);
  drift(mx0 - 0.05, (piles.incense.box.min[1] + piles.incense.box.max[1]) / 2, 0.6, 1.0, 0.04);

  // simple solid colliders for the piles (the logs themselves are not colliders)
  const col = new Mesher();
  for (const p of Object.values(piles)) col.box([p.box.min[0] + 0.2, p.box.min[1] + 0.2, p.box.min[2]], [p.box.max[0] - 0.2, p.box.max[1] - 0.2, p.box.max[2] - 0.2]);
  ctx.addCollider(col.geometry(), 'altar:piles');

  // ---------------------------------------------------------------- the two gizrin laid on the great pile (movable)
  // "two gizrei etzim" of the order of the day (Yoma 2:5, 26b; Rambam TuM 2:2), laid to rest on the finished pile ⚙ where
  {
    const two = new LiveBoards(A, { recs: LAID.TWO, geos: LAID.TWO.map(logGeo), material: woodMat, name: 'altar.two-logs' });
    A.group.add(two.group);
    A.movables.set('altar.two-logs', two.group);
    live.push(two);
  }
  // a shovelful of ash on its way from the blade to the heap (Tamid 2:2): 'altar.ash-cast' userData.cast([{ t, from, to }])
  live.push(new AshCast(A, ctx.mats.get(A.mat('ash_heap', ASH)), mergeGeometries));
  A.movables.set('altar.ash-cast', live.at(-1).group);
  ctx.engine?.onUpdate?.(() => { const t = ctx.time?.t; if (Number.isFinite(t)) for (const w of live) w.update(t); }, 45);

  // ---------------------------------------------------------------- fires (fx: 'pyre' — ordinary wood fire, smoke straight up)
  // The great pile burns end to end with two emitters 2.7 amot (1.3 m) apart: fx clusters same-kind fires within 1.6 m
  // into ONE light, which takes the fire-shadow slot — a second, unshadowed light leaked through the altar onto the
  // yesod and the pavement. Both emitters smoke, so the great pile's column is two overlapping, fire-lit columns —
  // wider and denser than the small piles' single thin ones.
  // The merged light sits at the candela-weighted mean, +28.55: under the kevesh's plane extended (+28.97 there), so the
  // ramp's top gets none of it. Without .inner's light it would be +28.90, still under the plane, with a quarter less on
  // the altar top. Where a pyre's light stands is fx's to decide (world-3-fix r2: render request).
  const gMain = [gcx + 0.4, gcy, Z + 0.9], gInner = [gcx + 0.4 - 2.7, gcy + 0.3, Z + 0.4];
  A.fires.push(ctx.addFire({ id: 'altar.maarachah.great', kind: 'pyre', pos: gMain, size: 2.4, intensity: 1, schedule: 'always', smoke: true }));
  A.fires.push(ctx.addFire({ id: 'altar.maarachah.great.inner', kind: 'pyre', pos: gInner, size: 1.9, intensity: 0.9, schedule: 'always', smoke: true }));
  const cen = (b) => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
  // the incense pile is a bed of coals with low flames; the third pile a modest fire
  const [ix, iy] = cen(piles.incense.box);
  // the two small piles light nothing of their own (light: false — render-env-2): occluded by the great pile's light,
  // they only took two of the budgeted fire-light slots; flames, glow and smoke stay
  A.fires.push(ctx.addFire({ id: 'altar.maarachah.incense', kind: 'pyre', pos: [ix, iy, Z + 0.4], size: 0.75, intensity: 0.6, schedule: 'always', smoke: true, light: false }));
  const [kx, ky] = cen(piles['kiyum-haesh'].box);
  A.fires.push(ctx.addFire({ id: 'altar.maarachah.kiyum', kind: 'pyre', pos: [kx, ky, Z + 0.5], size: 1.15, intensity: 0.75, schedule: 'always', smoke: true, light: false }));

  return { gTop: piles.great.box.max[2], tapuachTop: tapZ(tcx, tcy) };
}
