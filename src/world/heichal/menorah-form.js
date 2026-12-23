// The Menorah's lamps as points: where each lamp stands, which way its mouth looks and where its wick burns. One function
// for the model that is built (vessels.js), the flames (kodesh.js) and the men who dress and light them (sim: g3/places.js),
// from site.js's box alone, so a hand that reaches for a wick finds it. Site amot; lamps run east → west (lock #11).
const TF = 1 / 6;
/** the lamp, in tefachim ⚙: a round open bowl drawn out to a mouth for the wick. It holds the half log of a night
 *  (Menachot 89a; Rambam Temidin uMusafin 3:11): ≈ 8.5 cm across and 4 deep inside. Its rim is the Menorah's 18 tefachim. */
export const LAMP = { base: 17.36, h: 0.64, r: 0.58, mouth: 0.8, wick: 0.7 };

/** box: heichal.menorah's; returns [{ x, dir, bowl: [X, Y, Z] (its base), wick: [X, Y, Z] (its burning end) }, …] */
export function menorahLamps(box, n = 7) {
  const cy = (box.min[1] + box.max[1]) / 2, z0 = box.min[2], mid = (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => {
    const x = box.max[0] - (i * (box.max[0] - box.min[0])) / (n - 1);
    // the six look toward the middle one, and it toward the Holy of Holies (Rambam BhB 3:8)
    const dir = i < mid ? -1 : i > mid ? 1 : -1;
    return { x, dir, centre: i === mid, bowl: [x, cy, z0 + LAMP.base * TF], wick: [x + dir * LAMP.wick * TF, cy, z0 + (LAMP.base + LAMP.h + 0.05) * TF] };
  });
}
