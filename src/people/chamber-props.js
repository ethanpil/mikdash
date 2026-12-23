// The things in the hands and on the tables of the chambers (docs/decisions/actions-real.md "The chambers"): built from props.js's
// own helpers and drawn with its programs. Added to PROPS with the chambers' poses (chamber.js), after the first view. Frames as
// in props.js: metres, y up, a thing's base at y = 0. Shapes the sources do not give are reconstruction.
import { Vector3, Matrix4 } from 'three';
import { PAT, CLS } from './builder.js';
import { CONTENTS, INSIDE, contentProps } from './contents.js';
import { smooth } from './util.js';
import { KNEAD } from './clips.js';
import { LIFT, PESTLE } from './chamber-clips.js';
import { AMAH } from '../core/units.js';

const V = (x, y, z) => new Vector3(x, y, z);
const rnd = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 47.31 + 3.1) * 9137.7; return s - Math.floor(s); };
/** the cakes of the chavitin (Menachot 6:5; Rambam MK 13:3: twelve of an isaron): radius, thickness (m) ⚙ */
export const CAKE = { r: 0.065, h: 0.013 };

export function chamberProps({ BOWL_POSES, S, vessel, lathe, rod, curve, sg, eul, PALM, ID, PAN_FIST, ISARON, showbreadLoaf, PROPS }) {
  const FREE = { rot: ID(), pos: [0, 0, 0] }, palm = { palm: { grip: [0, 0, 0], rot: PALM }, tray: { grip: [0, 0, 0], rot: ID() }, free: FREE };
  CONTENTS.batter = { h: 0.35, color: '#e2d2ae', rough: 0.7, drop: 0.011, n: 26 };        // flour mixed with oil and warm water
  CONTENTS.broth = { liquid: true, color: '#7a5a30', rough: 0.12, drop: 0.0052, n: 34 };
  CONTENTS.hair = { h: 0.55, color: '#2c211a', rough: 0.95, drop: 0.012, n: 34 };        // the nazir's hair in a bowl, and cast from it
  INSIDE.bowl_clay = INSIDE.bowl;
  INSIDE.cup_clay = { inside: [[0.03, 0.006], [0.042, 0.03], [0.046, 0.07], [0.048, 0.078]] };
  INSIDE.isaron = { inside: [[ISARON.r * 0.98, 0.006], [ISARON.r - 0.0025, ISARON.h - 0.006]] };
  INSIDE.mixing_bowl = { inside: [[0.09, 0.006], [0.128, 0.03], [0.143, 0.07], [0.148, 0.088]] };
  // a round cake: raw, baked (freckled where it lay on the iron) and half of one
  const cake = (B, lod, o = {}) => {
    const { r, h } = { ...CAKE, ...o }, half = !!o.half, n = sg(lod, 26, 12), tint = o.raw ? '#ead9b4' : '#dcb47c';
    S(B, 'bread', { color: tint, rough: o.raw ? 0.6 : 0.75, pat: PAT.NONE });
    B.ellipsoid(V(0, h * 0.52, 0), [r, h * 0.52, r], { nu: n, nv: sg(lod, 8, 4), bone: 0,
      deform: (l) => {
        l.y = Math.sign(l.y) * h * 0.5 * Math.min(1, Math.abs(l.y) / (h * 0.52) * 1.5);
        const a = Math.atan2(l.z, l.x), q = Math.hypot(l.x, l.z) / r; l.multiply(V(1 + 0.03 * Math.sin(3 * a + 1), 1, 1 + 0.03 * Math.sin(3 * a + 1)));
        l.y *= 1 - 0.1 * Math.sin(q * 9 + a * 2) * q; if (half && l.x < 0) l.x *= 0.03; return l;
      },
      shade: (l) => (o.raw ? 0.95 + 0.05 * Math.sin(l.x * 90) * Math.sin(l.z * 80) : (Math.sin(l.x * 170 + 2) * Math.sin(l.z * 150 + 1) > 0.5 ? 0.74 : 0.97)) });
  };
  // the dough: heaped flour with oil and water in it, a shaggy mass, then smooth; n = how many of the six are still in it
  const dough = (B, lod, n) => {
    const q = 0.8 * Math.cbrt(n / 6);
    S(B, 'flour', { color: '#efe4cd', rough: 0.95 });
    B.ellipsoid(V(0, 0.0008, 0), [0.15, 0.0012, 0.12], { nu: sg(lod, 16, 8), nv: 3, bone: 0, lat: [0, 0.5], uvFn: (p) => [p.x, p.z] });
    S(B, 'bread', { color: '#e9d8b2', rough: 0.58, pat: PAT.NONE });
    B.ellipsoid(V(0, 0.002, 0), [0.125 * q, 0.05 * q, 0.098 * q], { nu: sg(lod, 22, 10), nv: sg(lod, 10, 5), bone: 0, deform: (l) => {
      if (l.y < 0) l.y *= 0.04;
      l.y *= 1 - 0.16 * Math.exp(-(((l.z / q - 0.03) / 0.03) ** 2)); l.y += 0.012 * q * Math.exp(-(((l.z / q + 0.045) / 0.018) ** 2)) * smooth(0, 0.02, l.y); return l; } });
  };
  const rough = (B, lod) => {
    S(B, 'flour', { color: '#eadfc4', rough: 0.95 });
    B.ellipsoid(V(0, 0.001, 0), [0.165, 0.014, 0.13], { nu: sg(lod, 18, 9), nv: 4, bone: 0, lat: [0, 0.5], uvFn: (p) => [p.x, p.z] });
    S(B, 'bread', { color: '#e4d2a8', rough: 0.75, pat: PAT.NONE });
    for (let i = 0; i < (lod ? 7 : 16); i++) { const a = i * 2.4, d = 0.09 * Math.sqrt((i + 0.4) / 16), w = 0.026 + 0.016 * rnd(i); B.ellipsoid(V(Math.cos(a) * d * 1.2, 0.012 + 0.03 * (1 - d / 0.1), Math.sin(a) * d), [w, w * 0.8, w], { nu: sg(lod, 8, 5), nv: sg(lod, 6, 3), bone: 0 }); }
  };
  const dish = (B, lod) => { S(B, 'silver'); vessel(B, [[0.001, 0], [0.13, 0], [0.165, 0.008], [0.176, 0.016], [0.178, 0.018]], sg(lod, 30, 14), 0.004); };
  const table = (B, lod, w, d) => {        // trestles and a board: its top at KNEAD.surface
    const h = KNEAD.surface, t = 0.04, leg = (x, z, x1, z1) => { S(B, 'wood', { color: '#6d4c30' }); rod(B, V(x, 0, z), V(x1, h - t, z1), 0.026, 6); };
    S(B, 'wood', { color: '#8b6540' });
    for (let i = 0; i < 3; i++) B.box(V(0, h - t / 2, (i - 1) * (d / 3)), [w, t, d / 3 - 0.004], { shade: (p) => 0.9 + 0.1 * Math.sin(p.x * 23 + i * 2) });
    for (const s of [-1, 1]) for (const q of [-1, 1]) leg(s * (w / 2 - 0.06), q * (d / 2 - 0.02), s * (w / 2 - 0.12), q * (d / 2 - 0.1));
    S(B, 'wood', { color: '#6d4c30' });
    for (const s of [-1, 1]) B.box(V(s * (w / 2 - 0.12), h - t - 0.03, 0), [0.05, 0.05, d - 0.08]);
    B.box(V(0, 0.22, 0), [w - 0.2, 0.035, 0.05]);
  };
  // on both palms (clips lift_n): the right palm under it, `LIFT.x` out from its middle
  const both = { palm: { grip: [LIFT.x, -0.004, 0], rot: PALM }, tray: { grip: [0, -0.02, 0], rot: ID() }, free: FREE };
  // the hide of a lamb or a ram laid open, the flesh side up: its outline round the backbone (z), the flaps of the four legs, the
  // neck; salt strewn on it, `k` of 5 parts of it; half: folded over once
  const spreadHide = (B, lod, k, half) => {
    const nu = sg(lod, 44, 20), nv = sg(lod, 9, 4), bump = (a, c, w) => Math.exp(-(((((a - c + 9.42478) % 6.28318) - 3.14159) / w) ** 2));
    const R = (a) => 0.36 + 0.17 * Math.abs(Math.cos(a)) + 0.14 * (bump(a, 0.62, 0.17) + bump(a, 2.52, 0.17) + bump(a, 3.76, 0.17) + bump(a, 5.66, 0.17)) - 0.05 * bump(a, 1.57, 0.4) + 0.012 * Math.sin(a * 9 + 1) + 0.008 * Math.sin(a * 17);
    const at = (a, q) => { const r = R(a) * q; let x = Math.cos(a) * r, z = Math.sin(a) * r * 0.82, y = 0.006 + 0.004 * Math.sin(x * 19 + z * 7) * q + 0.004 * Math.sin(z * 23 - x * 5) * q; if (half && z > 0) { z = -z; y += 0.014; } return V(x, Math.max(0.002, y) , z); };
    S(B, 'hide', k ? { color: '#e2ccc0' } : {});
    B.grid(nu, nv, (i, j) => { const a = (i / nu) * Math.PI * 2, q = j / nv, p = at(a, q); return { p, u: p.x, v: p.z, w: 0, shade: 0.9 + 0.1 * Math.sin(p.x * 31) * Math.sin(p.z * 27) - 0.16 * smooth(0.86, 1, q) }; }, { wrap: true, inside: V(0, -1, 0) });
    S(B, 'fleeceProp');           // the wool showing round the edge, from under it
    curve(B, Array.from({ length: nu + 1 }, (_, i) => { const p = at((i / nu) * Math.PI * 2, 1.0); p.y += -0.001; return p; }), Array(nu + 1).fill(0.011), sg(lod, 6, 4));
    if (!k) return;
    S(B, 'salt', { rough: 0.9 });
    const N = lod ? 170 : 300, n = Math.round(N * k / 5);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, q = Math.sqrt((i + 0.5) / N * (5 / Math.max(k, 3.2))) * 0.94, p = at(a, Math.min(0.93, q)), w = 0.007 + 0.011 * rnd(i, 3) ** 2;
      B.ellipsoid(p, [w * (1 + 0.5 * rnd(i, 1)), 0.0035 + 0.003 * rnd(i, 2), w], { nu: sg(lod, 6, 5), nv: 2, bone: 0, lat: [-0.1, 0.5], deform: (l) => { l.multiply(V(1 + 0.3 * Math.sin(l.z * 160 + i), 1, 1 + 0.3 * Math.sin(l.x * 190 + i))); return l; } });
    }
  };
  // the day's coin laid out by the seals: a few in a low pile
  const pile = (B, lod, n) => { S(B, 'silver', { rough: 0.45 }); for (let i = 0; i < n; i++) { const a = i * 2.4, r = i < 3 ? 0.013 : 0.006, y = 0.0025 * i; B.tube([{ c: V(Math.cos(a) * r, y, Math.sin(a) * r), rx: 0.0105, rz: 0.0105 }, { c: V(Math.cos(a) * r, y + 0.0024, Math.sin(a) * r), rx: 0.0105, rz: 0.0105 }], { seg: sg(lod, 14, 7), bone: 0, capA: 'flat', capB: 'flat' }); } };
  // the mould that keeps the showbread's form (Menachot 94a "three moulds"): an open box, its two walls inside the frame ⚙
  const W0 = 5 * AMAH / 6 + 0.03, HW = 10 * AMAH / 24;
  const mould = (B, lod) => {
    S(B, 'silver'); const t = 0.005;
    B.box(V(0, t / 2, 0), [W0 + 0.012, t, W0]);
    for (const g of [-1, 1]) { B.box(V(g * (W0 / 2 + 0.006), HW * 0.45, 0), [t, HW * 0.9, W0]); B.box(V(0, 0.03, g * W0 / 2), [W0, 0.06, t]); }
  };
  const raw = (B, lod) => { const set = B.set; B.set = function (o) { return set.call(this, o.pat === PAT.BREAD || o.color === '#d8a866' ? { ...o, color: '#ead9b4', rough: 0.6, pat: PAT.NONE } : o); }; try { B.transform(new Matrix4().makeTranslation(0, 0.006, 0)); showbreadLoaf(B, lod, 0, 3); } finally { B.set = set; B.transform(null); } };
  for (const g of [PROPS.hide.grips, PROPS.dough.grips]) { g.palm ||= { grip: [LIFT.x, -0.004, 0], rot: PALM }; g.tray ||= { grip: [0, -0.02, 0], rot: ID() }; }
  // the ram's body across both palms, let down into the pot (clip pot_in)
  PROPS.lamb_carcass.grips.palm ||= { grip: [0, -0.11, LIFT.x], rot: PALM.clone().multiply(eul(0, 90, 0)) };
  PROPS.salt.grips.fist ||= { grip: [0.088, 0.045, 0], rot: eul(0, -90, 0) }; PROPS.salt.grips.free ||= FREE;
  const big = (o) => ({ big: true, ...o }), heaps = contentProps(S, sg);
  const things = {
    ...Object.fromEntries(Object.entries(heaps).filter(([k]) => /batter|broth|hair/.test(k) && !PROPS[k])),
    coin_pile: { build(B, lod) { pile(B, lod, 7); }, grips: palm },
    seal_bowl: { build(B, lod) { S(B, 'woodDark'); vessel(B, [[0.001, 0], [0.06, 0], [0.085, 0.03], [0.09, 0.05], [0.092, 0.053]], sg(lod, 18, 9)); S(B, 'clay', { color: '#a9795a' }); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.062 * Math.sqrt((i + 0.5) / 22); B.ellipsoid(V(Math.cos(a) * r, 0.02 + 0.006 * rnd(i), Math.sin(a) * r), [0.0145, 0.0034, 0.0145], { nu: sg(lod, 10, 6), nv: 3, bone: 0 }); } }, grips: { ...palm, fist: { grip: [0.088, 0.045, 0], rot: eul(0, -90, 0) } } },
    ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((k) => [`hide_open_${k}`, big({ build(B, lod) { spreadHide(B, lod, k, false); }, grips: { free: FREE } })])),
    hide_turned: big({ build(B, lod) { spreadHide(B, lod, 0, true); }, grips: { free: FREE } }),
    hide_turned_salt: big({ build(B, lod) { spreadHide(B, lod, 5, true); }, grips: { free: FREE } }),
    mould: big({ build(B, lod) { mould(B, lod); }, grips: both }),
    mould_raw: big({ build(B, lod) { mould(B, lod); raw(B, lod); }, grips: both }),
    loaf_raw: big({ build(B, lod) { raw(B, lod); }, grips: both }),
    loaf_baked: big({ build(B, lod) { showbreadLoaf(B, lod, 0, 2); }, grips: both }),
    loaf_stand: big({ build(B, lod) { S(B, 'wood', { color: '#8b6540' }); B.box(V(0, 0.28, 0), [0.88, 0.04, 0.44]); S(B, 'wood', { color: '#6d4c30' }); for (const x of [-0.4, 0.4]) for (const z of [-0.18, 0.18]) B.box(V(x, 0.13, z), [0.05, 0.26, 0.05]); }, grips: { free: FREE } }),
    flour_bin: big({ build(B, lod) {
      S(B, 'wood', { color: '#8b6540' }); vessel(B, [[0.001, 0], [0.2, 0], [0.22, 0.1], [0.225, 0.2], [0.23, 0.21]], sg(lod, 26, 12), 0.014);
      S(B, 'flour'); B.ellipsoid(V(0, 0.15, 0), [0.206, 0.045, 0.206], { nu: sg(lod, 20, 10), nv: 5, bone: 0, lat: [0, 0.5], uvFn: (p) => [p.x, p.z], deform: (l) => { l.y *= 1 - 0.7 * Math.exp(-(((l.x - 0.05) ** 2 + (l.z - 0.03) ** 2) / 0.006)); return l; } });
    }, grips: { free: FREE } }),
    cake_raw: { build(B, lod) { cake(B, lod, { raw: true }); }, grips: palm },
    cake: { build(B, lod) { cake(B, lod); }, grips: palm },
    cake_half: { build(B, lod) { cake(B, lod, { half: true }); }, grips: palm },
    dough_lump: { build(B, lod) { S(B, 'bread', { color: '#e9d8b2', rough: 0.58, pat: PAT.NONE }); B.ellipsoid(V(0, 0.026, 0), [0.041, 0.027, 0.039], { nu: sg(lod, 16, 8), nv: sg(lod, 10, 5), bone: 0 }); }, grips: palm },
    dough_rough: { build(B, lod) { rough(B, lod); }, grips: { free: FREE } },
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`dough_${n}`, { build(B, lod) { dough(B, lod, n); }, grips: { free: FREE } }])),
    isaron: { build(B, lod) {
      const { r, h } = ISARON; S(B, 'silver');
      vessel(B, [[0.001, 0], [r + 0.004, 0], [r + 0.004, 0.006], [r, 0.01], [r, h - 0.006], [r + 0.003, h - 0.002], [r + 0.003, h]], sg(lod, 24, 12), 0.0025);
    }, grips: { fist: { grip: [ISARON.r + 0.006, ISARON.h * 0.8, 0], rot: eul(0, -90, 0) }, tray: { grip: [0, 0, 0], rot: ID() }, palm: { grip: [0, 0, 0], rot: PALM }, pour: { grip: [0, ISARON.h * 0.85, ISARON.r + 0.006], rot: PAN_FIST }, free: FREE } },
    mixing_bowl: { build(B, lod) { S(B, 'silver'); vessel(B, [[0.001, 0], [0.085, 0], [0.13, 0.028], [0.146, 0.07], [0.152, 0.09]], sg(lod, 28, 14)); },
      grips: { fist: { grip: [0.148, 0.075, 0], rot: eul(0, -90, 0) }, tray: { grip: [0, 0, 0], rot: ID() }, pour: { grip: [0, 0.08, 0.148], rot: PAN_FIST }, free: FREE } },
    cup_clay: { build(B, lod) { S(B, 'clay'); vessel(B, [[0.001, 0], [0.034, 0], [0.047, 0.03], [0.05, 0.07], [0.052, 0.08]], sg(lod, 20, 10)); },
      grips: { fist: { grip: [0.05, 0.045, 0], rot: eul(0, -90, 0) }, tray: { grip: [0, 0, 0], rot: ID() }, pour: { grip: [0, 0.05, 0.05], rot: PAN_FIST }, free: FREE } },
    bowl_clay: { build(B, lod) { S(B, 'clay'); vessel(B, [[0.001, 0], [0.06, 0], [0.09, 0.03], [0.1, 0.06], [0.104, 0.065]], sg(lod, 22, 11)); },
      grips: { fist: { grip: [0.1, 0.05, 0], rot: eul(0, -90, 0) }, tray: { grip: [0, 0, 0], rot: ID() }, pour: { grip: [0, 0.05, 0.1], rot: PAN_FIST }, free: FREE } },
    // the pestle of the house of Avtinas ⚙: bronze, a heavy round foot, a shaft long enough for both hands
    pestle: { build(B, lod) {
      const L = PESTLE.len, r = PESTLE.r; S(B, 'bronze');
      lathe(B, [[0.001, 0], [r * 0.6, 0.003], [r * 0.93, 0.014], [r, 0.032], [r * 0.9, 0.06], [0.0185, 0.1], [0.0155, 0.17], [0.0155, L - 0.05], [0.019, L - 0.03], [0.021, L - 0.015], [0.014, L - 0.002], [0.001, L]], sg(lod, 18, 9));
    }, grips: { fist: { grip: [0, PESTLE.held[1], 0], rot: ID() }, free: { rot: eul(PESTLE.lean, 0, 0), pos: [0, 0, 0] } } },
    // a piece of the cooked meat
    meat_cut: { build(B, lod) { S(B, 'flour', { color: '#8a5a40', rough: 0.6, pat: PAT.NONE }); B.ellipsoid(V(0, 0.03, 0), [0.085, 0.032, 0.055], { nu: sg(lod, 16, 8), nv: sg(lod, 10, 5), bone: 0, deform: (l) => { l.multiply(V(1 + 0.12 * Math.sin(l.z * 60), 1 + 0.2 * Math.sin(l.x * 40 + 1), 1 + 0.1 * Math.sin(l.x * 55))); return l; } }); }, grips: palm },
    dish: { build(B, lod) { dish(B, lod); }, grips: both },
    dish_pair: { build(B, lod) { dish(B, lod); B.transform(new Matrix4().makeTranslation(0, 0.012, 0)); dish(B, lod); B.transform(null); }, grips: both },
    // a length of a trunk to sit on
    block_seat: big({ build(B, lod) {
      S(B, 'wood', { color: '#5d4430' }); const n = sg(lod, 20, 9);
      B.tube([[0, 0.21], [0.2, 0.2], [0.44, 0.205]].map(([y, r]) => ({ c: V(0, y, 0), rx: r, rz: r })), { seg: n, bone: 0, shade: (th) => 0.8 + 0.2 * Math.abs(Math.sin((th || 0) * 9)) });
      S(B, 'wood', { color: '#b8956a', rough: 0.8 });
      B.ellipsoid(V(0, 0.44, 0), [0.205, 0.012, 0.205], { nu: n, nv: 3, bone: 0, lat: [0, 0.5], shade: (l) => 0.86 + 0.14 * Math.sin(Math.hypot(l.x, l.z) * 260) });
    }, grips: { free: FREE } }),
    work_table: big({ build(B, lod) { table(B, lod, 1.3, 0.66); }, grips: { free: FREE } }),
    torch_lying: { ...PROPS.torch, grips: { free: { rot: eul(0, 0, 90), pos: [0, 0.034, 0] } } },       // burning, pushed in under a pot
    short_table: big({ build(B, lod) { table(B, lod, 0.94, 0.66); }, grips: { free: FREE } }),
    small_table: big({ build(B, lod) { table(B, lod, 0.95, 0.5); }, grips: { free: FREE } }),
  };
  for (const k of ['seal_bowl', 'mixing_bowl', 'isaron', 'cup_clay', 'bowl_clay']) things[k].poses = BOWL_POSES;      // held level by the rim, not swung with the arm
  return things;
}
