// Things only the festivals use (docs/decisions/festivals.md): the wooden box of the lots and the golden stands of Yom
// Kippur, the poles its bull and goat are carried out on, the red wool, and the shofar of Rosh Hashana. Built by our own
// code like every other prop (props.js, which passes its helpers in).
import { Vector3, Matrix4 } from 'three';

const V = (x, y, z) => new Vector3(x, y, z);
const ID = () => new Matrix4();
const FREE = { free: { rot: ID(), pos: [0, 0, 0] } };

export function festivalProps({ S, sg, curve, eul }) {
  const legs = (B, w, d, h, t) => { for (const x of [-1, 1]) for (const z of [-1, 1]) B.box(V(x * (w / 2 - t), h / 2, z * (d / 2 - t)), [t, h, t]); };
  return {
    // "it was of wood and not a holy vessel, and it held only two hands" (Yoma 39a); on a trestle, so it stands before him ⚙
    kalpi: {
      big: true,
      build(B, lod) {
        S(B, 'woodDark');
        legs(B, 0.4, 0.3, 0.62, 0.045);
        B.box(V(0, 0.635, 0), [0.44, 0.03, 0.34]);
        for (const z of [-1, 1]) B.box(V(0, 0.2, z * 0.115), [0.32, 0.035, 0.025]);
        S(B, 'wood');
        const w = 0.3, d = 0.2, h = 0.17, y = 0.65, t = 0.018;
        B.box(V(0, y + 0.01, 0), [w, 0.02, d]);
        for (const s of [-1, 1]) { B.box(V(s * (w - t) / 2, y + h / 2, 0), [t, h, d]); B.box(V(0, y + h / 2, s * (d - t) / 2), [w - 2 * t, h, t]); }
        S(B, 'woodDark');
        for (const yy of [0.02, h - 0.02]) for (const s of [-1, 1]) B.box(V(0, y + yy, s * (d / 2 + 0.003)), [w + 0.012, 0.022, 0.006]);
        void lod;
      },
      grips: FREE,
    },
    // "he set it on the golden stand that was in the Heichal" (Yoma 5:3–4). The basins have no flat bottom (Pesachim 5:5): its
    // head is a ring that takes the basin's round belly; its lowest point then stands 0.748 m up ⚙ form and height
    gold_stand: {
      big: true,
      build(B, lod) {
        S(B, 'gold');
        const p = [[0.17, 0], [0.17, 0.025], [0.12, 0.05], [0.055, 0.1], [0.04, 0.2], [0.05, 0.3], [0.034, 0.36], [0.034, 0.56], [0.046, 0.65], [0.072, 0.7], [0.084, 0.775], [0.08, 0.79], [0.069, 0.79], [0.056, 0.757], [0.03, 0.737], [0.001, 0.732]];
        B.tube(p.map(([r, y]) => ({ c: V(0, y, 0), rx: r, rz: r })), { seg: sg(lod, 28, 12), bone: 0, capA: 'flat' });
      },
      grips: FREE,
    },
    // two poles with rope slings between them (Zevachim 12:6 "they carried them on poles"); the bull hangs under them.
    // Natural frame: the ground at 0, the way they go −z ⚙ form
    litter_bull: { big: true, build: (B, lod) => litter(B, lod, 0.52, 4.6, 1.545, [0.85, 0.3, -0.3, -0.85], 0.42), grips: FREE },
    litter_goat: { big: true, build: (B, lod) => litter(B, lod, 0, 3.2, 1.545, [0.4, -0.35], 0.62), grips: FREE },
    // a strand of wool dyed crimson: before it whitened and after (Yoma 6:8; 39b); it hangs from its top
    zehorit: { build: (B, lod) => strand(B, lod, '#a8202d'), grips: { free: { rot: ID(), pos: [0, 0, 0] } } },
    zehorit_white: { build: (B, lod) => strand(B, lod, '#e9e5da'), grips: { free: { rot: ID(), pos: [0, 0, 0] } } },
    // Rosh Hashana's in the Mikdash: "its mouth plated with gold" (Rosh Hashana 3:3); a ram's, bent (Rambam Shofar 1:1)
    shofar_gold: {
      build(B, lod) {
        const pts = [], rad = [], n = sg(lod, 18, 9);
        for (let i = 0; i <= n; i++) {
          const t = i / n, a = t * 2.1, R = 0.18;
          pts.push(V(R * (1 - Math.cos(a)), 0.08 - R * Math.sin(a) + 0.05 * t * t, -0.03 * t));
          rad.push(0.0075 + 0.034 * t ** 1.6);
        }
        S(B, 'horn');
        curve(B, pts, rad, sg(lod, 12, 7), {});
        S(B, 'gold');
        const k = Math.round(n * 0.22);
        curve(B, pts.slice(0, k + 1), rad.slice(0, k + 1).map((r) => r + 0.0016), sg(lod, 12, 7), { capA: 'flat' });
        curve(B, pts.slice(n - 1), rad.slice(n - 1).map((r) => r + 0.0018), sg(lod, 12, 7), {});
      },
      grips: { free: { rot: eul(0, 0, 90), pos: [0, 0.04, 0] } },
    },
  };

  function litter(B, lod, half, len, y, slings, drop) {
    S(B, 'wood');
    const xs = half ? [-half, half] : [0];
    for (const x of xs) B.tube([-0.5, -0.17, 0.17, 0.5].map((t) => ({ c: V(x, y - 0.012 * (1 - 4 * t * t), t * len), rx: 0.03, rz: 0.03, ax: V(1, 0, 0), az: V(0, 1, 0) })), { seg: sg(lod, 10, 6), bone: 0, capA: 'flat', capB: 'flat' });
    S(B, 'string', { color: '#a08a68', rough: 0.9 });
    for (const z of slings) {
      const n = sg(lod, 16, 8), pts = [];
      if (half) for (let i = 0; i <= n; i++) { const a = Math.PI * (i / n); pts.push(V(-half * Math.cos(a), y - 0.02 - (drop + 0.62) * Math.sin(a) ** 0.55, z)); }
      else for (let i = 0; i <= n; i++) { const a = Math.PI * 2 * (i / n); pts.push(V(0.17 * Math.sin(a), y - 0.03 - (drop / 2) * (1 - Math.cos(a)), z)); }
      curve(B, pts, pts.map(() => 0.009), sg(lod, 6, 4));
    }
  }
  function strand(B, lod, color) {
    S(B, 'mat', { color });
    for (let q = 0; q < 5; q++) {
      const a = q * 1.26, r = 0.016;
      curve(B, Array.from({ length: 7 }, (_, i) => V(Math.cos(a + i * 0.5) * r, -i * 0.13, Math.sin(a + i * 0.5) * r)), Array(7).fill(0.013), sg(lod, 7, 4), { capA: 'flat', capB: 'flat' });
    }
  }
}
