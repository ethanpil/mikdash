// The things in the hands of Sukkot (docs/decisions/festivals.md "Sukkot"): built from props.js's helpers, drawn with its
// programs, added to PROPS when a Sukkot scene first loads (sukkot.js). Frames as in props.js: metres, y up; a 'fist' grip
// puts its point on the fist's centre, thumb along +y, and the way he faces is then −z's ('ahead') unless the grip turns it.
import { Vector3, CatmullRomCurve3 } from 'three';
import { PAT, CLS } from './builder.js';
import { INSIDE, RELEASE } from './contents.js';
import { BRANCH, FAN } from './sukkot-clips.js';
import { AMAH } from '../core/units.js';

const V = (x, y, z) => new Vector3(x, y, z);
const TAU = Math.PI * 2;
const rnd = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 47.31 + 3.1) * 9137.7; return s - Math.floor(s); };
export const TEFACH = AMAH / 6;
const GREEN = { palm: ['#6f8a3c', '#7d9646', '#64803a'], myrtle: ['#3c5a2b', '#476833', '#33502a'], willow: ['#7f9a4c', '#8fa85a', '#6d8a42'] };

export function sukkotProps({ S, vessel, rod, rodY, curve, sg, eul, ID, PROPS }) {
  const flat = (B, color, rough = 0.62) => B.set({ color, rough, metal: 0, pat: PAT.NONE, cls: CLS.FIX, grp: 0 });
  const FREE = { rot: ID(), pos: [0, 0, 0] };
  /** a leaf from p along d (unit), L long and w wide, its flat side facing n; bent a little toward the ground */
  const leaf = (B, p, d, n, L, w, bend = 0.12, seg = 3) => {
    const ax = new Vector3().crossVectors(d, n).normalize(), az = new Vector3().crossVectors(ax, d).normalize();
    const at = (q) => p.clone().addScaledVector(d, L * q).add(V(0, -bend * L * q * q, 0));
    const ring = (q, k) => ({ c: at(q), rx: Math.max(0.0006, w * k), rz: Math.max(0.0004, w * k * 0.16), ax, az });
    B.tube(seg > 3 ? [ring(0, 0.15), ring(0.3, 0.5), ring(0.65, 0.42), ring(1, 0.02)] : [ring(0, 0.18), ring(0.42, 0.5), ring(1, 0.02)], { seg: seg > 3 ? 4 : 3, bone: 0 });
  };
  const spray = (i) => { const a = i * 2.39996 + rnd(i) * 0.5; return V(Math.cos(a), 0, Math.sin(a)); };

  /** the bound three: the palm's closed frond in the middle, three myrtles on its right, two willows on its left (Sukkah 34b; Rambam
   *  Lulav 7:7), the palm's spine a hand and more above them; bound with gold, as the men of Jerusalem did (Sukkah 3:8) */
  const lulav = (B, lod, s = 1) => {
    const y0 = -0.075 * s, top = 0.74 * s;
    flat(B, '#a9a05c'); B.tube([[0, 0.0085, 0.0075], [0.3, 0.0085, 0.007], [0.7, 0.005, 0.0045], [1, 0.001, 0.001]].map(([q, a, b]) => ({ c: V(0, y0 + (top - y0) * q, 0), rx: a * s, rz: b * s })), { seg: sg(lod, 8, 5), bone: 0, capA: 'flat' });
    // the leaves lie closed along the spine, one over the other
    const n = lod ? 5 : 13;
    for (let i = 0; i < n; i++) {
      const q = 0.12 + 0.62 * (i / n), sd = i % 2 ? 1 : -1, L = (top - y0) * Math.min(0.44, 1.0 - q), y = y0 + (top - y0) * q;
      flat(B, GREEN.palm[i % 3], 0.5);
      const a = V(sd * 0.0075 * s, y, 0.004 * s * (i % 3 - 1)), b = V(sd * 0.0045 * s, y + L, 0.002 * s * (i % 3 - 1));
      const d = b.clone().sub(a).normalize(), az = V(0, 0, 1), ax = new Vector3().crossVectors(d, az).normalize();
      B.tube([[0, 0.3], [0.25, 1], [0.7, 0.8], [1, 0.05]].map(([u, k]) => ({ c: a.clone().lerp(b, u), rx: 0.0085 * s * k, rz: 0.0042 * s * k, ax, az })), { seg: sg(lod, 6, 4), bone: 0 });
    }
    // myrtle: upright twigs, leaves in threes close to one another (Sukkah 32b); willow: red stem, long narrow leaves (Sukkah 34a)
    for (let t = 0; t < 5; t++) {
      const my = t < 3, x = (my ? 0.017 + 0.007 * (t % 2) : -0.017 - 0.006 * (t % 2)) * s, z = (my ? (t - 1) * 0.011 : (t - 3.5) * 0.013) * s, H = (my ? 0.46 + 0.02 * t : 0.44 - 0.03 * (t - 3)) * s;
      const tip = V(x * (my ? 2.1 : 2.6), y0 + H, z * 1.9), foot = V(x * 0.7, y0, z * 0.7);
      flat(B, my ? '#6a5a36' : '#8a4a38'); curve(B, [foot, foot.clone().lerp(tip, 0.5).add(V(-x * 0.12, 0, 0)), tip], [0.0024 * s, 0.002 * s, 0.001 * s], 4);
      const rows = lod ? 3 : my ? 13 : 9;
      for (let j = 0; j < rows; j++) {
        const q = 0.32 + 0.68 * ((j + 0.5) / rows), p = foot.clone().lerp(tip, q), per = my ? (lod ? 2 : 3) : (lod ? 1 : 2);
        for (let m = 0; m < per; m++) {
          const a = (m / per) * TAU + j * (my ? 1.05 : 1.7) + t, o = V(Math.cos(a), 0, Math.sin(a)), d = o.clone().multiplyScalar(my ? 0.55 : 0.42).add(V(0, 1, 0)).normalize();
          flat(B, (my ? GREEN.myrtle : GREEN.willow)[(j + m + t) % 3], my ? 0.4 : 0.55);
          leaf(B, p, d, o, (my ? 0.027 : 0.066) * s * (lod ? 1.5 : 1), (my ? 0.0125 : 0.0115) * s * (lod ? 1.5 : 1), my ? 0.02 : 0.16);
        }
      }
    }
    S(B, 'gold'); for (const y of [0.03, 0.055]) B.tube([-0.0032, 0, 0.0032].map((dy, i) => ({ c: V(0, y * s + dy, 0), rx: (0.021 + (i === 1 ? 0.0016 : 0)) * s, rz: (0.0165 + (i === 1 ? 0.0016 : 0)) * s })), { seg: sg(lod, 14, 7), bone: 0 });
  };
  /** the etrog: ridged and bumped, narrower to its tip, the stalk below (held as it grows: the pitam up) */
  const etrog = (B, lod, bitten = false) => {
    flat(B, '#d9b730', 0.42);
    B.ellipsoid(V(0, 0, 0), [0.034, 0.05, 0.034], { nu: sg(lod, 20, 8), nv: sg(lod, 14, 6), bone: 0, deform: (l) => {
      const y = l.y / 0.05, a = Math.atan2(l.z, l.x), w = (1 - 0.2 * Math.max(0, y) - 0.05 * Math.max(0, -y)) * (1 + 0.05 * Math.sin(6 * a + 2.2 * y) + 0.022 * Math.sin(17 * a + 21 * y));
      l.x *= w; l.z *= w;
      if (bitten && y > 0.42) l.y -= (y - 0.42) * 0.05 * (1 + 0.2 * Math.sin(5 * a)); return l; } });
    if (bitten) { flat(B, '#efe6c0', 0.7); B.ellipsoid(V(0, 0.0215, 0), [0.0235, 0.004, 0.0235], { nu: sg(lod, 14, 7), nv: 4, bone: 0 }); flat(B, '#d8cf84', 0.4); B.ellipsoid(V(0, 0.024, 0), [0.0105, 0.0028, 0.0105], { nu: 8, nv: 4, bone: 0 }); } else { flat(B, '#a58a35'); rodY(B, 0.044, 0.062, 0.0042, 0.0026, sg(lod, 7, 4), { capB: 'dome' }); }
    flat(B, '#7c7a3c'); rodY(B, -0.058, -0.045, 0.003, 0.0036, sg(lod, 6, 4), { capA: 'flat' });
  };

  /** the stem of the altar's willow at height y (amot of 11 along it): it leans in over the ledges, clears the altar's edge and bends
   *  an amah over the top (Sukkah 45a and Rashi). x across, −z toward the altar */
  const STEM = [[0, 0], [2.5, -0.25], [5, -0.5], [6.6, -1.02], [8, -1.5], [8.7, -1.95], [9.0, -2.5], [8.85, -3.1], [8.4, -3.55]].map(([y, z]) => V(0, y * AMAH, z * AMAH));
  const bent = new CatmullRomCurve3(STEM, false, 'centripetal'), stem = (q) => bent.getPoint(q);
  const willow = (seed) => ({
    big: true, cache: true,
    grips: { fist: { grip: [0, BRANCH.grip, -BRANCH.lean(BRANCH.grip)], rot: eul(0, 180, 0) }, free: FREE },
    build(B, lod) {
      flat(B, '#6f5a3a', 0.8);
      const n = lod ? 9 : 20; curve(B, Array.from({ length: n + 1 }, (_, i) => stem(i / n)), Array.from({ length: n + 1 }, (_, i) => 0.0165 * (1 - 0.88 * (i / n))), sg(lod, 7, 4), { capA: 'flat' });
      const twigs = lod ? 12 : 26;
      for (let i = 0; i < twigs; i++) {
        const q = 0.36 + 0.64 * ((i + 0.5) / twigs), p = stem(q), o = spray(i + seed * 7), L = (0.62 - 0.3 * (q - 0.3)) * (0.75 + 0.5 * rnd(i, seed));
        if (o.z < -0.25 && q < 0.72) o.z *= -0.5;                 // not into the altar's side
        // a willow's shoots go up and out and hang over at their ends
        const a = p.clone().addScaledVector(o, L * 0.4).add(V(0, L * 0.34, 0)), b = p.clone().addScaledVector(o, L * 0.72).add(V(0, L * 0.18, 0)), c = p.clone().addScaledVector(o, L * 0.86).add(V(0, -L * 0.16, 0));
        flat(B, '#8a5a3c'); curve(B, [p, a, b, c], [0.0042, 0.0032, 0.0022, 0.001], lod ? 3 : 4);
        const n = lod ? 5 : 13;
        for (let j = 0; j < n; j++) {
          const u = 0.16 + 0.84 * ((j + 0.6) / n) * 3 / 3, x = u * 3, m = Math.min(2, Math.floor(x)), P = [p, a, b, c], at = P[m].clone().lerp(P[m + 1], x - m), along = P[m + 1].clone().sub(P[m]).normalize();
          const sd = new Vector3().crossVectors(along, V(0, 1, 0)).normalize().multiplyScalar(j % 2 ? 1 : -1), d = along.clone().addScaledVector(sd, 0.75).add(V(0, -0.25, 0)).normalize();
          flat(B, GREEN.willow[(i + j) % 3], 0.55);
          leaf(B, at, d, V(0, 1, 0), (0.105 + 0.03 * rnd(i, j)) * (lod ? 1.9 : 1), 0.0165 * (lod ? 2.6 : 1), 0.25);
        }
      }
    },
  });
  const strip = (B, y0, y1, w, color, waves, amp) => { // hanging cloth, seen from both sides
    S(B, 'linen', { color });
    const n = 14, f = (j) => { const q = j / n, y = y0 + (y1 - y0) * q; return V(amp * Math.sin(q * waves), y, 0.6 * amp * Math.cos(q * waves * 0.8)); };
    B.tube(Array.from({ length: n + 1 }, (_, j) => ({ c: f(j), rx: w, rz: 0.0022 })), { seg: 6, bone: 0, capA: 'flat', capB: 'flat' });
  };
  const JAR = [[0.001, 0], [0.0533, 0], [0.0932, 0.0444], [0.119, 0.1332], [0.1216, 0.2042], [0.0994, 0.293], [0.0586, 0.3418], [0.0497, 0.3728], [0.0639, 0.395]];   // thirty log (Sukkah 52b): 10.4 l
  RELEASE.pour_high = { at: [0.36, 0.78], kind: 'pour', fall: [0.04, 1.2] };
  RELEASE.tip_jar = { at: [0.36, 0.84], kind: 'pour', fall: [0.03, 0.16] };
  INSIDE.flask = { inside: [[0.0384, 0.004], [0.0562, 0.0339], [0.0553, 0.0932], [0.0316, 0.1271], [0.0104, 0.1441], [0.0096, 0.1737], [0.0155, 0.1822]] };
  INSIDE.oil_jar = { inside: JAR.slice(1).map(([r, y]) => [r - 0.007, Math.max(0.006, y)]) };
  PROPS.flask.big = true;                                          // seen from the court, on the altar
  return {
    lulav: { big: true, build: (B, lod) => lulav(B, lod), grips: { fist: { grip: [0, 0, 0], rot: ID() }, free: { rot: eul(0, 0, 82), pos: [0, 0.03, 0] } } },
    lulav_small: { big: true, build: (B, lod) => lulav(B, lod, 0.72), grips: { fist: { grip: [0, 0, 0], rot: ID() }, free: { rot: eul(0, 0, 82), pos: [0, 0.024, 0] } } },   // a boy's: its spine above seven hands, its myrtle and willow above four (the least are four and three, Sukkah 3:1, 32b)
    etrog: { build: (B, lod) => etrog(B, lod), grips: { fist: { grip: [0, -0.004, 0.006], rot: ID() }, free: { rot: eul(0, 0, 80), pos: [0, 0.033, 0] } } },
    etrog_eaten: { build: (B, lod) => etrog(B, lod, true), grips: { fist: { grip: [0, -0.004, 0.006], rot: ID() }, free: { rot: eul(0, 0, 80), pos: [0, 0.033, 0] } } },
    willow_tall: willow(1), willow_tall_b: willow(2),
    torch_unlit: { big: true, build: PROPS.torch.build, grips: { free: { rot: eul(90, 0, 0), pos: [0, 0.03, 0] } } },   // until it is lit
    torch_upright: { big: true, build: PROPS.torch.build, grips: { free: { rot: ID(), pos: [0, 0.3, 0] } } },   // … standing in its pot
    torch_thrown: { ...PROPS.torch, flame: { ...PROPS.torch.flame, size: 0.62, intensity: 1.35 } },   // fanned by its own flight
    torches_4: { // four in one fist
      big: true, tip: [0, 0.49, 0], flame: { size: 0.42, intensity: 1.2, kind: 'torch' }, cache: true,
      build(B, lod) {
        for (let k = 0; k < 4; k++) {
          const F = FAN(k), a = (F.tilt * Math.PI) / 180, at = (y, o = 0) => V(F.x - Math.sin(a) * y + o * Math.cos(a), Math.cos(a) * y + o * Math.sin(a), F.z), ax = V(Math.cos(a), Math.sin(a), 0);
          const ring = (y, r) => ({ c: at(y), rx: r, rz: r, ax, az: V(0, 0, 1) });
          S(B, 'wood'); B.tube([ring(-0.3, 0.014), ring(0.3, 0.017)], { seg: sg(lod, 8, 5), bone: 0, capA: 'flat' });
          S(B, 'pitch'); B.tube([[0.28, 0.02], [0.33, 0.034], [0.39, 0.037], [0.44, 0.03], [0.455, 0.012]].map(([y, r]) => ring(y, r)), { seg: sg(lod, 9, 5), bone: 0, capB: 'flat' });
        }
      },
      grips: { fist: { grip: [0, 0, 0], rot: ID() }, free: { rot: ID(), pos: [0, 0.3, 0] } },
    },
    oil_jar: { // carried up on the shoulder; emptied by its handle
      big: true, poses: { stand: 'carry_shoulder', walk: 'carry_shoulder_walk' },
      build(B, lod) {
        S(B, 'clay', { color: '#a5694a' }); vessel(B, JAR, sg(lod, 26, 12), 0.007);
        for (const s of [1, -1]) { S(B, 'clay', { color: '#9a5f42' }); curve(B, [V(0, 0.368, s * 0.05), V(0, 0.382, s * 0.093), V(0, 0.346, s * 0.126), V(0, 0.275, s * 0.109)], [[0.014, 0.008], [0.013, 0.008], [0.013, 0.008], [0.015, 0.009]], sg(lod, 8, 5)); }
      },
      grips: { shoulder: { grip: [-0.08, 0.02, 0.02], rot: eul(0, 0, -6) }, pour: { grip: [0, 0.342, 0.126], rot: PROPS.wine_jug.grips.pour.rot }, fist: { grip: [0, 0.342, 0.126], rot: ID() }, free: FREE },
    },
    wick_strip: { build(B) { // a strip of a worn garment being rolled into a wick: rolled above, still cloth below
      S(B, 'linen', { color: '#d9d0bb', pat: PAT.CORD }); rod(B, V(0, -0.16, 0), V(0, 0.05, 0), 0.0065, 7);
      const p = V(0, 0.05, 0); S(B, 'linen', { color: '#cfc5ad' }); curve(B, [p, p.clone().add(V(0.02, 0.05, 0.01)), p.clone().add(V(0.09, 0.07, 0.02))], [[0.007, 0.004], [0.013, 0.003], [0.017, 0.0025]], 6);
    }, grips: { fist: { grip: [0, 0, 0], rot: ID() }, free: { rot: eul(0, 0, 90), pos: [0, 0.007, 0] } } },
    // finished wicks, one to six of them, in a row beside the man who rolls them
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`wicks_${n}`, { build(B, lod) {
      for (let i = 0; i < n; i++) {
        const x = (i % 3) * 0.024 - 0.024 + (i > 2 ? 0.012 : 0), y = i > 2 ? 0.024 : 0.009, q = 0.012 * Math.sin(i * 2.3);
        S(B, 'linen', { color: ['#d9d0bb', '#cfc5ad', '#ded5c0'][i % 3], pat: PAT.CORD }); rod(B, V(x + q, y, -0.13), V(x - q, y, 0.13), 0.009, lod ? 4 : 7);
      }
    }, grips: { free: FREE } }])),
    worn_linen: { big: true, build(B, lod) { // the worn trousers and belts, waiting to be torn (Sukkah 5:3)
      for (let i = 0; i < 6; i++) { S(B, 'linen', { color: ['#d9d0bb', '#e2dac6', '#cbbfa4', '#d3c8ae', '#b7a07a', '#ded5c0'][i] }); B.ellipsoid(V(0.11 * Math.cos(i * 2.4) * (i ? 1 : 0), 0.035 + 0.018 * (i % 3), 0.1 * Math.sin(i * 2.4) * (i ? 1 : 0)), [0.13 - 0.008 * i, 0.035, 0.1], { nu: sg(lod, 18, 9), nv: sg(lod, 8, 5), bone: 0, deform: (l) => { const a = Math.atan2(l.z, l.x); const w = 1 + 0.12 * Math.sin(3 * a + i) + 0.07 * Math.sin(7 * a - i); l.x *= w; l.z *= w; l.y *= 1 + 0.35 * Math.sin(5 * a + 2 * i); return l; } }); }
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.3; S(B, 'linen', { color: i % 2 ? '#8f4038' : '#e0d8c4', pat: PAT.CORD }); curve(B, [V(0.05 * Math.cos(a), 0.09, 0.05 * Math.sin(a)), V(0.15 * Math.cos(a), 0.075, 0.13 * Math.sin(a)), V(0.21 * Math.cos(a + 0.2), 0.012, 0.19 * Math.sin(a + 0.2)), V(0.3 * Math.cos(a + 0.5), 0.008, 0.25 * Math.sin(a + 0.5))], [[0.016, 0.003], [0.016, 0.003], [0.016, 0.003], [0.015, 0.003]], 6); }
    }, grips: { free: FREE } },
  };
}
