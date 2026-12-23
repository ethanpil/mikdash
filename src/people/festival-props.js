// The things in the hands of the festival scenes (docs/decisions/festivals.md "Pesach, the omer, Shavuot"): built from
// props.js's own helpers and drawn with its programs. Added to PROPS when such a scene first loads (festival.js), never on
// an ordinary day. Frames as in props.js: metres, y up, a vessel's base at y = 0; a 'fist' grip puts the point on the fist's
// centre. Shapes the sources do not give (the reed bundle, the mill, the sieve's hoop) are reconstruction.
import { Vector3, Matrix4 } from 'three';
import { PAT, CLS } from './builder.js';
import { INSIDE, CONTENTS, PINCHED, RELEASE, contentProps, parseProp } from './contents.js';
import { SLAIN_HANDS } from './clips.js';
import { SIEVE_R, STAFF_PAIR, MILL } from './festival-clips.js';
import { getRig } from './rig.js';
import { AMAH } from '../core/units.js';

const V = (x, y, z) => new Vector3(x, y, z);
const TAU = Math.PI * 2;
const rnd = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 47.31 + 3.1) * 9137.7; return s - Math.floor(s); };
export const TEFACH = AMAH / 6, ETZBA = AMAH / 24;
const circle = (R, y, n = 25) => Array.from({ length: n }, (_, i) => V(Math.cos((i / (n - 1)) * TAU) * R, y, Math.sin((i / (n - 1)) * TAU) * R));

export function festivalProps({ S, vessel, rod, rodY, curve, sg, eul, ID, PROPS, levelGrip, clips }) {
  // what else a vessel may hold here, and what its poses let go of
  CONTENTS.barley = { h: 0.32, color: '#c9a55c', rough: 0.9, drop: 0.0042, n: 46 };
  CONTENTS.ears = { h: 0.55, color: '#cba95c', rough: 0.9, drop: 0.0085, n: 60 };
  CONTENTS.meal = { h: 0.3, color: '#e0cfa2', rough: 0.97, drop: 0.0032, n: 46 };      // barley ground and sifted
  CONTENTS.levonah = { h: 0.4, color: '#e9dcb4', rough: 0.6, drop: 0.0052, n: 26 };    // frankincense
  RELEASE.tip_basket = { at: [0.42, 0.72], kind: 'pour', fall: [0.12, 0.9] };
  RELEASE.lay_handful = { at: [0.5, 0.68], kind: 'pour', fall: [0, 0.05] };
  PINCHED.lay_handful = { name: '_pinch', side: 'r', c: parseProp('_pinch:meal/1>0') };
  RELEASE.sift = { at: [0, 1], kind: 'sift', fall: [0, 0.34] };
  Object.assign(INSIDE, {
    kuppah: { inside: [[0.12, 0.012], [0.17, 0.05], [0.19, 0.16], [0.196, 0.17]] },
    sieve: { inside: [[0.1, 0.012], [0.19, 0.03], [0.228, 0.072]] },
    omer_vessel: { inside: [[0.07, 0.006], [0.115, 0.04], [0.13, 0.085], [0.134, 0.095]] },
  });
  const all = contentProps(S, sg), FREE = { rot: ID(), pos: [0, 0, 0] };
  const flat = (B, color) => B.set({ color, rough: 0.6, metal: 0, pat: PAT.NONE, cls: CLS.FIX, grp: 0 });
  const rimFist = (r, y) => ({ grip: [r, y, 0], rot: eul(0, -90, 0) });
  // on both palms (clips carry_two / wave_pair): the right palm's grip, reaching over to the middle between the two
  const TWO = levelGrip(clips.carry_two.fn, 0.012);         // level on both palms, whatever the hands' own tilt
  const twoPose = { carry: 'carry_two', carry_walk: 'carry_two_walk', stand: 'carry_two', walk: 'carry_two_walk' };
  const onShoulder = { stand: 'carry_shoulder', walk: 'carry_shoulder_walk' };
  const basketGrips = (R, y) => ({
    tray: { grip: [0, 0, 0], rot: ID() }, shoulder: PROPS.basket.grips.shoulder || { grip: [-0.05, 0, 0], rot: ID() }, rims: PROPS.basket.grips.rims, fist: rimFist(R - 0.006, y - 0.01), free: FREE,
  });

  /** the seven kinds heaped on a basket (Bikkurim 1:3): grapes, figs, pomegranates, dates and olives; ears round the rim */
  const fruit = (B, lod, R, y, seed) => {
    const kinds = [['#4a2440', 0.03], ['#7a2c22', 0.043], ['#5b3a22', 0.021], ['#6d7a35', 0.018], ['#b48a3c', 0.03], ['#8a3f5a', 0.03]];
    const n = lod ? 14 : 34;
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.4) / n), a = i * 2.4 + seed, r = q * R * 0.86, [c, s] = kinds[(i * 7 + seed) % kinds.length], w = s * (0.85 + 0.3 * rnd(i, seed));
      flat(B, c);
      B.ellipsoid(V(Math.cos(a) * r, y + 0.07 * (1 - q * q) + 0.01 * rnd(i, 4), Math.sin(a) * r), [w, w * 0.95, w], { nu: sg(lod, 9, 5), nv: sg(lod, 6, 3), bone: 0 });
    }
    for (let i = 0; i < (lod ? 6 : 16); i++) {
      const a = i * 0.98 + seed, r = R * 0.9, tip = V(Math.cos(a) * (r + 0.06), y + 0.1 + 0.05 * rnd(i, 2), Math.sin(a) * (r + 0.06));
      const from = V(Math.cos(a) * r * 0.8, y, Math.sin(a) * r * 0.8), d = tip.clone().sub(from).normalize();
      S(B, 'reed', { color: i % 2 ? '#d3b264' : '#c39b4d' });
      rod(B, from, tip, 0.0018, 4);
      curve(B, [0, 0.4, 0.8, 1].map((q) => tip.clone().addScaledVector(d, q * 0.07)), [0.004, 0.0085, 0.007, 0.001], sg(lod, 6, 4));
    }
  };
  /** a young dove tied by its feet to the basket's side: at angle a, its breast forward along the rim */
  const dove = (B, lod, a) => {
    const out = V(Math.cos(a), 0, Math.sin(a)), t = V(-Math.sin(a), 0, Math.cos(a)), c = out.clone().multiplyScalar(0.236).setY(0.075);
    const m = new Matrix4().makeBasis(out, V(0, 1, 0), t.clone().negate());
    const e = (col, along, up, r) => { flat(B, col); B.ellipsoid(c.clone().addScaledVector(t, along).add(V(0, up, 0)), r, { nu: sg(lod, 12, 6), nv: sg(lod, 8, 4), bone: 0, xf: m }); };
    e('#9aa1ab', 0, 0, [0.04, 0.043, 0.075]); e('#7f8793', -0.03, 0.014, [0.043, 0.032, 0.066]); e('#646b75', -0.09, -0.004, [0.024, 0.009, 0.045]);
    e('#6d7f78', 0.056, 0.022, [0.022, 0.03, 0.022]); e('#8f97a3', 0.07, 0.042, [0.019, 0.02, 0.022]);
    S(B, 'horn'); B.ellipsoid(c.clone().addScaledVector(t, 0.097).add(V(0, 0.038, 0)), [0.0035, 0.0035, 0.011], { nu: 6, nv: 4, bone: 0, xf: m });
    S(B, 'string'); curve(B, [c.clone().add(V(0, -0.035, 0)), out.clone().multiplyScalar(0.2).setY(0.05), out.clone().multiplyScalar(0.21).setY(0.165), out.clone().multiplyScalar(0.18).setY(0.15)], [0.0022, 0.0022, 0.0022, 0.0022], 4);
  };
  const basket = (mat, seed, doves) => ({
    big: true, poses: onShoulder, grips: basketGrips(0.196, 0.16),
    build(B, lod) {
      S(B, mat);
      vessel(B, [[0.001, 0], [0.13, 0], [0.17, 0.04], [0.19, 0.15], [0.196, 0.16]], sg(lod, 26, 12), mat === 'reed' ? 0.008 : 0.003);
      if (!lod) for (const y of mat === 'reed' ? [0.03, 0.065, 0.1, 0.155] : [0.045, 0.155]) { S(B, mat); curve(B, circle(y < 0.04 ? 0.13 + y : 0.168 + 0.024 * Math.min(1, (y - 0.03) / 0.12), y), Array(25).fill(0.0055), 5); }
      fruit(B, lod, 0.185, 0.14, seed);
      if (doves) for (const a of [-0.55, 0.75]) dove(B, lod, a);   // beside it, not on the fruit (Bikkurim 3:5)
    },
  });

  return {
    ...Object.fromEntries(['barley', 'ears', 'meal', 'levonah'].flatMap((k) => [[`_s_${k}`, all[`_s_${k}`]], [`_d_${k}`, all[`_d_${k}`]]])),
    // ---- the eve of Pesach
    staff_smooth: { // "thin smooth staffs": on his shoulder and on his fellow's (Pesachim 5:9); lies along its own x
      big: true, grips: { free: FREE },
      build(B, lod) {
        const L = STAFF_PAIR.apart / 2 + 0.24;
        S(B, 'wood', { color: '#a5845a' }); rod(B, V(-L, 0, 0), V(L, 0, 0), 0.0135, sg(lod, 10, 6));
        S(B, 'string'); for (const x of [-0.016, 0.016]) curve(B, circle(0.0155, 0, 9).map((p) => V(x, p.x, p.z)), Array(9).fill(0.003), 5);
      },
    },
    pesach_pack: { // "each puts his Pesach in its hide and slings it behind him" (Pesachim 65b): the skin of its legs over both
      // shoulders to his fists (the hands of carry_slain)
      flesh: true, big: true, grips: { shoulder: { rot: ID() }, free: FREE },
      poses: { stand: 'carry_slain', walk: 'carry_slain_walk', carry_shoulder: 'carry_slain', carry_shoulder_walk: 'carry_slain_walk' },
      build(B, lod, cls) {
        const man = getRig('man'), d = man.dims, k = d.H / 1.67;
        const A = cls === 'shoulder' ? V(d.shX * 0.86, man.rest[man.index.uarm_r].y + 0.072 * k, 0.03 * k) : V(0, 0.92 * k, 0.29 * k);
        const C = V(0, 1.18 * k, 0.29 * k).sub(A);
        S(B, 'fleeceProp');
        B.ellipsoid(C, [0.2 * k, 0.26 * k, 0.12 * k], { nu: sg(lod, 28, 14), nv: sg(lod, 18, 9), bone: 0,
          deform: (l) => { const y = l.y / (0.26 * k), a = Math.atan2(l.z, l.x), w = 1 + 0.07 * Math.sin(3 * a + 4 * y) + 0.05 * Math.sin(7 * a - 5 * y) - 0.16 * Math.max(0, y); l.x *= w; l.z *= w; l.y *= 1 + 0.05 * Math.sin(2 * a); return l; } });
        S(B, 'hide'); B.ellipsoid(C.clone().add(V(0.02, 0.225 * k, -0.005)), [0.115 * k, 0.05 * k, 0.085 * k], { nu: sg(lod, 16, 8), nv: sg(lod, 8, 4), bone: 0 });
        if (cls !== 'shoulder') return;
        for (const [s, sx] of [['r', 1], ['l', -1]]) {
          const [x, y, z] = SLAIN_HANDS[s], F = V(x * k, d.H * y, z * k).sub(A);
          const at = (px, py, pz) => V(sx * px * k, py * k, pz * k).sub(A);
          const pts = [C.clone().add(V(sx * 0.1 * k, 0.17 * k, 0)), at(0.135, 1.46, 0.1), at(0.135, 1.49, 0), at(0.125, 1.42, -0.105), F.clone().add(V(0, 0.03, 0)), F.clone().add(V(0, -0.09, -0.012))];
          S(B, 'fleeceProp'); curve(B, pts, [[0.05, 0.04], [0.036, 0.026], [0.034, 0.022], [0.03, 0.02], [0.02, 0.018], [0.013, 0.012]], sg(lod, 10, 6));
          S(B, 'horn', { color: '#3a302a' }); B.ellipsoid(pts[5].clone().add(V(0, -0.02, 0)), [0.014, 0.022, 0.016], { nu: 8, nv: 5, bone: 0 });
        }
      },
    },
    // ---- the omer (Menachot 10:1–4)
    kuppah: { big: true, poses: onShoulder, grips: basketGrips(0.206, 0.17),   // the reapers' baskets
      build(B, lod) {
        S(B, 'reed'); vessel(B, [[0.001, 0], [0.13, 0], [0.178, 0.045], [0.2, 0.16], [0.206, 0.17]], sg(lod, 26, 12), 0.009);
        S(B, 'reed', { color: '#a88650' });
        for (const y of lod ? [0.165] : [0.045, 0.085, 0.125, 0.165]) curve(B, circle(0.178 + 0.026 * ((y - 0.045) / 0.12), y), Array(25).fill(0.0075), 5);
      } },
    ears_heap: { grips: { free: FREE }, build(B, lod) { // cut ears
      for (let i = 0; i < (lod ? 26 : 90); i++) {
        const a = i * 2.4, r = 0.17 * Math.sqrt(rnd(i, 1)), y = 0.012 + 0.08 * (1 - (r / 0.17) ** 2) * rnd(i, 2), b = rnd(i, 3) * TAU;
        const d = V(Math.cos(b), 0.35 * (rnd(i, 5) - 0.3), Math.sin(b)).normalize(), c = V(Math.cos(a) * r, y, Math.sin(a) * r);
        S(B, 'reed', { color: ['#cfae62', '#bf9a4c', '#d9bd78'][i % 3] });
        curve(B, [-0.5, -0.2, 0.25, 0.5].map((q) => c.clone().addScaledVector(d, q * 0.075)), [0.003, 0.0075, 0.006, 0.0008], sg(lod, 6, 4));
        if (!lod) { S(B, 'reed', { color: '#d8bf80' }); rod(B, c.clone().addScaledVector(d, -0.036), c.clone().addScaledVector(d, -0.05 - 0.07 * rnd(i, 7)), 0.0013, 3); }
      }
    } },
    reeds: { // "with reeds and stalks", so as not to crush it: a soft bundle bound at the hand
      grips: { fist: { grip: [0, 0, 0], rot: ID() }, free: { rot: eul(0, 0, 90), pos: [0, 0.03, 0] } },
      build(B, lod) {
        const n = lod ? 7 : 15;
        for (let i = 0; i < n; i++) {
          const a = i * 2.4, r = 0.014 * Math.sqrt(i / n), R = 0.05 * Math.sqrt(i / n);
          S(B, 'reed', { color: i % 3 ? '#b9a864' : '#9fa45c' });
          curve(B, [V(Math.cos(a) * r, -0.09, Math.sin(a) * r), V(Math.cos(a) * r, 0.05, Math.sin(a) * r), V(Math.cos(a) * R, 0.5 + 0.1 * rnd(i, 2), Math.sin(a) * R)], [0.005, 0.005, 0.003], sg(lod, 6, 4));
        }
        S(B, 'string'); for (const y of [-0.055, 0.06]) curve(B, circle(0.0215, y, 9), Array(9).fill(0.003), 5);
      } },
    abuv: { // the roasters' pipe, pierced so that the fire has hold of all of it; turned by the bent end of its rod (+x)
      grips: { free: FREE }, build(B, lod) {
        const R = 0.085, L = 0.19, x1 = L + 0.12;
        S(B, 'copper'); rod(B, V(-L, 0, 0), V(L, 0, 0), R, sg(lod, 20, 10));
        rod(B, V(-L - 0.12, 0, 0), V(x1, 0, 0), 0.008, 8); rod(B, V(x1, 0, 0), V(x1, 0.058, 0), 0.007, 8); rod(B, V(x1 - 0.004, 0.055, 0), V(x1 + 0.1, 0.055, 0), 0.0085, 8);
        flat(B, '#160e0a');
        if (!lod) for (let i = 0; i < 60; i++) { const row = Math.floor(i / 12), a = ((i % 12) / 12) * TAU + (row % 2) * 0.26; B.ellipsoid(V(-0.15 + row * 0.075, Math.cos(a) * R, Math.sin(a) * R), [0.007, 0.003, 0.007], { nu: 6, nv: 3, bone: 0, xf: new Matrix4().makeRotationX(a) }); }
      } },
    abuv_stand: { grips: { free: FREE }, build(B) { S(B, 'iron'); for (const x of [-0.25, 0.25]) for (const z of [-0.12, 0.12]) rod(B, V(x, 0, z), V(x, 0.43, -z * 0.06), 0.012, 6); } },
    mill_base: { grips: { free: FREE }, build(B, lod) { // the men's mill, the hand's: a lower stone in its flour trough
      S(B, 'wood'); vessel(B, [[0.001, 0], [0.29, 0], [0.31, 0.07], [0.312, 0.075]], sg(lod, 28, 14), 0.014);
      S(B, 'clay', { color: '#5f5a55' }); curve(B, [V(0, 0.01, 0), V(0, 0.2, 0)], [0.2, 0.195], sg(lod, 28, 14), { capB: 'flat' });
      S(B, 'flour', { color: '#d9c79a' }); B.grid(sg(lod, 28, 14), 3, (i, j) => { const a = (i / sg(lod, 28, 14)) * TAU, r = [0.198, 0.225, 0.26, 0.288][j], y = [0.075, 0.07, 0.045, 0.014][j]; return { p: V(Math.cos(a) * r, y + 0.006 * Math.sin(5 * a), Math.sin(a) * r), u: Math.cos(a) * r, v: Math.sin(a) * r, w: 0 }; }, { wrap: true, inside: V(0, -1, 0) });
    } },
    mill_top: { grips: { free: FREE }, build(B, lod) { // the upper stone and its peg, MILL.r from the axis
      S(B, 'clay', { color: '#726c64' }); curve(B, [V(0, 0, 0), V(0, 0.015, 0), V(0, 0.085, 0), V(0, 0.098, 0), V(0, 0.07, 0)], [0.185, 0.192, 0.186, 0.05, 0.035], sg(lod, 28, 14), { capA: 'flat', capB: 'flat' });
      S(B, 'wood'); rod(B, V(MILL.r, 0.08, 0), V(MILL.r, 0.31, 0), 0.0125, 8); 
    } },
    sieve: { // a hoop of bent wood with a cloth in it
      grips: { fist: rimFist(SIEVE_R, 0.045), free: FREE }, build(B, lod) {
        const R = SIEVE_R, n = sg(lod, 30, 16);
        S(B, 'wood', { color: '#a88453' }); for (const [r, inv] of [[R, 0], [R - 0.006, 1]]) curve(B, [V(0, 0, 0), V(0, 0.078, 0)], [r, r], n, { invert: !!inv });
        S(B, 'mat', { color: '#cfc3a6' });
        for (const up of [1, -1]) B.grid(n, 1, (i, j) => { const a = (i / n) * TAU, r = j * (R - 0.004); return { p: V(Math.cos(a) * r, 0.012 + up * 0.001, Math.sin(a) * r), u: Math.cos(a) * r, v: Math.sin(a) * r, w: 0 }; }, { wrap: true, inside: V(0, -9 * up, 0) });
        S(B, 'flour', { color: '#d9c79a' }); B.grid(n, 3, (i, j) => { const a = (i / n) * TAU, q = j / 3, r = q * R * 0.66 * (1 + 0.08 * Math.sin(3 * a)); return { p: V(Math.cos(a) * r, 0.014 + 0.018 * (1 - q * q), Math.sin(a) * r), u: Math.cos(a) * r, v: Math.sin(a) * r, w: 0 }; }, { wrap: true, inside: V(0, -9, 0) });
      } },
    barley_spread: { grips: { free: FREE }, build(B, lod) { // spread on the floor of the court, where the wind blows over it
      const nu = sg(lod, 34, 16), nv = sg(lod, 8, 4);
      S(B, 'flour', { color: '#c4a05a', rough: 0.92 });
      B.grid(nu, nv, (i, j) => { const a = (i / nu) * TAU, q = j / nv, r = q * 0.62 * (1 + 0.07 * Math.sin(3 * a) + 0.05 * Math.sin(5 * a + 1)); return { p: V(Math.cos(a) * r * 1.25, j === nv ? -0.004 : 0.016 + 0.012 * (1 - q) + 0.004 * Math.sin(9 * a + 14 * q), Math.sin(a) * r), u: Math.cos(a) * r, v: Math.sin(a) * r, w: 0 }; }, { wrap: true, inside: V(0, -9, 0) });
    } },
    barley_heap: { grips: { free: FREE }, build(B, lod) { // the grain that has come out of one heap of ears, or that is gathered from the floor
      const nu = sg(lod, 34, 16), nv = sg(lod, 8, 4);
      S(B, 'flour', { color: '#c4a05a', rough: 0.92 });
      B.grid(nu, nv, (i, j) => { const a = (i / nu) * TAU, q = j / nv, r = q * 0.24 * (1 + 0.07 * Math.sin(3 * a) + 0.05 * Math.sin(5 * a + 1)); return { p: V(Math.cos(a) * r * 1.1, j === nv ? -0.004 : 0.016 + 0.012 * (1 - q) + 0.004 * Math.sin(9 * a + 14 * q), Math.sin(a) * r), u: Math.cos(a) * r, v: Math.sin(a) * r, w: 0 }; }, { wrap: true, inside: V(0, -9, 0) });
    } },
    omer_vessel: { // the service vessel of the tenth, on both palms
      poses: twoPose, grips: { palm: TWO, fist: rimFist(0.133, 0.09), tray: { grip: [0, 0, 0], rot: ID() }, free: FREE },
      build(B, lod) { S(B, 'gold'); vessel(B, [[0.001, 0], [0.07, 0], [0.118, 0.035], [0.134, 0.085], [0.139, 0.098]], sg(lod, 28, 13), 0.004); } },
    sluice_board: { // the board that stops the channel's outlet on the eve of Pesach ⚙ (Pesachim 64a: "they stop it up")
      big: true, grips: { tray: { grip: [0, 0.2, 0], rot: eul(90, 0, 0) }, free: FREE },
      build(B, lod) {
        S(B, 'wood', { color: '#6b4c30' });
        for (let i = 0; i < 3; i++) B.box(V(0, 0.08 + i * 0.158, 0), [0.46, 0.155, 0.028], { bone: 0 });
        S(B, 'wood', { color: '#553a24' });
        for (const x of [-0.13, 0.13]) B.box(V(x, 0.24, 0.021), [0.05, 0.44, 0.016], { bone: 0 });
      } },
    // ---- Shavuot
    shtei_halechem: { // 7 × 4 handbreadths, horns of 4 fingers, leavened (Menachot 11:4; Rambam TuM 8:10)
      big: true, poses: twoPose, grips: { palm: TWO, tray: { grip: [0, 0, 0], rot: ID() }, free: FREE },
      build(B, lod) { twoLoaf(B, lod, S, sg); } },
    // … and what is left of it as it is given out, three quarters, a half and a quarter
    ...Object.fromEntries([1, 2, 3].map((k) => [`shtei_halechem_${k}`, { big: true, poses: twoPose, grips: { palm: TWO, tray: { grip: [0, 0, 0], rot: ID() }, free: FREE }, build(B, lod) { twoLoaf(B, lod, S, sg, k / 4); } }])),
    // ---- the first fruits: the rich in vessels of silver and gold, the poor in baskets of peeled willow (Bikkurim 3:8)
    bikkurim_willow: basket('reed', 1, true),
    bikkurim_silver: basket('silver', 3, false),
    bikkurim_gold: basket('gold', 5, false),
  };
}

/** one of the two loaves: a slab a little domed and browned, its four corners drawn up into horns; along x.
 *  left: how much of its length is left, the broken end toward +x */
export function twoLoaf(B, lod, S, sg, left = 1) {
  const X = (q) => -1 + (q + 1) * left, mid = left < 1 ? 1 - left + (left < 0.5 ? -0.36 : 0) : 0;      // what is left lies before him; the last quarter on his left palm
  const L = 7 * TEFACH, W = 4 * TEFACH, h = 4 * ETZBA, nu = sg(lod, 28, 14), nv = sg(lod, 18, 9);
  const ramp = (q, a) => Math.pow(Math.max(0, Math.abs(q) - a) / (1 - a), 1.4);
  const top = (x, z) => h * (0.62 + 0.14 * Math.cos(x * 1.4) * Math.cos(z * 1.4) - 0.2 * Math.pow(Math.max(Math.abs(x), Math.abs(z)), 10)) + h * 0.95 * ramp(x, 0.62) * ramp(z, 0.4) + 0.003 * Math.sin(x * 9 + z * 5);
  S(B, 'bread', { color: '#9c7343' });
  B.grid(nu, nv, (i, j) => { const x = X((i / nu) * 2 - 1), z = (j / nv) * 2 - 1; return { p: V(((x + mid) * L) / 2, top(x, z), (z * W) / 2), u: (x * L) / 2, v: (z * W) / 2, w: 0, shade: 1 - 0.18 * Math.pow(Math.max(Math.abs(x), Math.abs(z)), 6) }; }, { inside: V(0, -9, 0) });
  S(B, 'bread', { color: '#b38d5a' });
  const side = (n, at) => B.grid(n, 3, (i, j) => { const [x, z] = at((i / n) * 2 - 1), y = top(x, z) * (j / 3), o = 1 + 0.018 * Math.sin((j / 3) * Math.PI); return { p: V(((x * o + mid) * L) / 2, y, (z * W * o) / 2), u: (i / n) * 0.5, v: y, w: 0 }; }, { inside: V(0, 0.03, 0) });
  side(nu, (q) => [X(q), -1]); side(nu, (q) => [X(q), 1]); side(nv, (q) => [-1, q]);
  if (left < 1) S(B, 'bread', { color: '#ecd6ab' });               // the crumb where it was broken
  side(nv, (q) => [X(1) + (left < 1 ? 0.03 * Math.sin(q * 9) + 0.02 * Math.sin(q * 23) : 0), q]);
  B.grid(1, 1, (i, j) => ({ p: V(((X(i * 2 - 1) + mid) * L) / 2, 0, ((j * 2 - 1) * W) / 2), u: i * L, v: j * W, w: 0 }), { inside: V(0, 9, 0) });
}
