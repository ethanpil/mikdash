// The parts of a lamb cut up for the altar (Tamid 4:2–3), as solids made by tools/bake/limbs.py → public/assets/limbs/:
// the hind leg, the fore leg, the tail-piece with the alyah, kidneys and the finger of the liver, the breast, the neck with
// its ribs, heart and lungs, the right flank with the liver, the left with the spine and the spleen, the innards with the
// shanks. props.js builds a limb from its part once they are here (after the first view) and from its own simpler shapes
// until then; the altar's fire (world/altar/burn-shapes.js) burns the same parts.
//   limbs.bin, per part and level: positions (int16 × s / 32767), normals (int8, unused here: the mesh's own are taken),
//   √ colour (3 × uint8), roughness (uint8), pattern id (uint8), then the triangles (uint16)
let parts = null, loading = null;

export const limbsReady = () => !!parts;
/** fetch the parts; resolves true when they are there */
export function loadLimbs() {
  return (loading ||= (async () => {
    const base = new URL(`${import.meta.env?.BASE_URL || './'}assets/limbs/`, document.baseURI);
    const get = async (n) => { const r = await fetch(new URL(n, base)); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r; };
    const [info, bin] = await Promise.all([get('limbs.json').then((r) => r.json()), get('limbs.bin').then((r) => r.arrayBuffer())]);
    setLimbs(info, bin);
    return true;
  })().catch((e) => { console.warn('[people] limbs', e); return false; }));
}
/** (the checks read the files themselves) */
export function setLimbs(info, bin) { parts = { info, bin }; }

/**
 * Put part `name` into a builder. o: { char: burnt black (props.js CHARRED), fell: a hex colour for the skin side's tone,
 * at: [x, y, z], scale }. false when the parts are not loaded.
 */
export function limbInto(B, name, lod = 0, { char = false, tone = null, at = [0, 0, 0], scale = 1, pat: CH = 39 } = {}) {
  const L = parts?.info[name]?.[Math.min(1, lod)];
  if (!L) return false;
  const { at: a, n, s, i, m } = L, P = new Int16Array(parts.bin.slice(a, a + n * 6)), u8 = new Uint8Array(parts.bin), T = new Uint16Array(parts.bin.slice(i, i + m * 2));
  const c0 = a + n * 9, r0 = c0 + n * 3, p0 = r0 + n, b = B.count, k = (s * scale) / 32767;
  for (let q = 0; q < n; q++) {
    const x = P[q * 3] * k + at[0], y = P[q * 3 + 1] * k + at[1], z = P[q * 3 + 2] * k + at[2], pt = u8[p0 + q];
    B.pos.push(x, y, z);
    B.uv.push(x + z * 0.37, y + z * 0.61);                 // (metres: the patterns' scale)
    for (let e = 0; e < 3; e++) {
      const c = (u8[c0 + q * 3 + e] / 255) ** 2;
      B.col.push(char ? 0.012 + 0.02 * c : c * (tone && pt === 20 ? tone[e] : 1));
    }
    B.mat.push(char ? 0.88 : u8[r0 + q] / 255, 0, char ? CH : pt, 0);
    B.si.push(0, 0, 0, 0); B.sw.push(1, 0, 0, 0);
  }
  for (let q = 0; q < m; q++) B.idx.push(b + T[q]);
  return true;
}
