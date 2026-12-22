// Cirrus tile bake (sky-smoke-fire): one tiling single-channel texture, made once at load on the CPU
// (env/clouds.worker.js), so the sky shader reads the cirrus from a texture, one fetch a pixel on every tier, instead of
// evaluating noise in ALU. The cumulus are prepared offline (tools/bake/clouds.py). Pure functions (no DOM, no three):
// the worker runs them, and a Node script can preview them.
//
// The tile spans 160 km: cirrus brush strokes broken into tufts, fibres inside, warped into hooks, in patches;
// rank-equalised over the whole tile (a fraction c of the texels lies above 1 − c, so the shader's threshold
// 1 − coverage covers exactly that share of the layer). It tiles seamlessly; every noise is periodic over it.

/** bump when the bake changes (the worker's IndexedDB cache key) */
export const BAKE_VERSION = 7;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** periodic gradient noise with px × py lattice cells over the unit tile; returns ≈ [−0.7, 0.7] */
function perlin(px, py, rand) {
  const n = px * py, gx = new Float32Array(n), gy = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (u, v) => {
    const x = u * px, y = v * py;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = x - x0, ty = y - y0;
    const i0 = ((x0 % px) + px) % px, j0 = ((y0 % py) + py) % py;
    const i1 = (i0 + 1) % px, j1 = (j0 + 1) % py;
    const k00 = j0 * px + i0, k10 = j0 * px + i1, k01 = j1 * px + i0, k11 = j1 * px + i1;
    const n00 = gx[k00] * tx + gy[k00] * ty;
    const n10 = gx[k10] * (tx - 1) + gy[k10] * ty;
    const n01 = gx[k01] * tx + gy[k01] * (ty - 1);
    const n11 = gx[k11] * (tx - 1) + gy[k11] * (ty - 1);
    const a = fade(tx), b = fade(ty);
    const nx0 = n00 + a * (n10 - n00), nx1 = n01 + a * (n11 - n01);
    return nx0 + b * (nx1 - nx0);
  };
}

/**
 * rank-equalise a Float32Array to bytes: value k / (n − 1) of its sorted order (a uniform distribution). A counting sort over
 * 2¹⁶ bins of the value range (ties within a bin keep their order) — a comparison sort of 1 M indices took ≈ 0.27 s
 */
function equalise(src, out) {
  const n = src.length, B = 65536;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const v = src[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = (B - 1) / Math.max(hi - lo, 1e-12);
  const bin = new Uint16Array(n), count = new Uint32Array(B + 1);
  for (let i = 0; i < n; i++) { const b = Math.floor((src[i] - lo) * k); bin[i] = b; count[b + 1]++; }
  for (let b = 0; b < B; b++) count[b + 1] += count[b];
  const s = 255 / (n - 1);
  for (let i = 0; i < n; i++) out[i] = Math.round(count[bin[i]]++ * s);
}

/**
 * Bake the cirrus tile. size: texels per side (power of two). Returns a Uint8Array (size²).
 * Deterministic for a seed: the same sky on every visit (the per-date variation is an offset and a coverage, clouds.js).
 */
export function bakeClouds(size = 1024, seed = 7411) {
  const rand = mulberry32(seed);
  // skip the draws the old cumulus noises took, so the fibres stay the ones that were accepted: lattices of 4, 8 and 16
  // cells (one draw a cell), cellular noises of 20, 48 and 112 (two) and a 256 lattice
  for (let n = 4 * 4 + 8 * 8 + 16 * 16 + 2 * (20 * 20 + 48 * 48 + 112 * 112) + 256 * 256; n > 0; n--) rand();
  // fibres stretched along u (the wind), warped across, in patches
  const cWarp = perlin(5, 5, rand), cWarp2 = perlin(11, 11, rand);
  const str1 = perlin(6, 40, rand), str2 = perlin(9, 70, rand), tuftN = perlin(7, 18, rand);
  const fib1 = perlin(16, 260, rand), fib2 = perlin(32, 520, rand);
  const patch = perlin(3, 3, rand), patch2 = perlin(7, 7, rand);
  const G = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      // brush strokes (≈ 27 × 4 km, smooth, ridged) broken into tufts of uneven length and strength down the wind, fibres
      // inside them as texture; the cross coordinate bent by a slow warp that also varies along the wind (the hooks of
      // cirrus uncinus where it turns)
      const wv = v + 0.045 * cWarp(u, v) + 0.015 * cWarp2(u, v);
      const s1 = 1 - Math.abs(str1(u, wv) * 1.7), s2 = 1 - Math.abs(str2(u, wv) * 1.7);
      const strokes = Math.max(0, 0.65 * s1 * s1 * s1 + 0.35 * s2 * s2);
      const tuft = Math.min(1, Math.max(0, 0.5 + 1.6 * tuftN(u, wv)));
      const r1 = 1 - Math.abs(fib1(u, wv) * 1.6), r2 = 1 - Math.abs(fib2(u, wv) * 1.6);
      const fibres = 0.55 + 0.45 * (0.6 * r1 * r1 + 0.4 * r2 * r2);
      const p = 0.5 + 0.8 * (0.7 * patch(u, v) + 0.3 * patch2(u, v));
      const pm = Math.min(1, Math.max(0, (p - 0.3) / 0.45));
      G[y * size + x] = strokes * tuft * fibres * (0.03 + 0.97 * pm * pm * (3 - 2 * pm)) + 1e-4 * fibres; // never flat: equalised ranks need no ties
    }
  }
  const out = new Uint8Array(size * size);
  equalise(G, out);
  return out;
}
