// Scanned stone for the generators (docs/decisions/baked-light.md, "Scanned stone"; sources: docs/ASSETS.md).
//
// A generator draws what the research fixes: courses, block sizes, margins, joints, colours. What it cannot draw is the
// inside of a stone. A set with `scan: [id, size (m), colour, relief (m)]` (sets.js) has that surface laid into it while it
// bakes: the scan's colour variation multiplies the set's own colour, its relief adds to the height. In masonry every
// block takes its own patch of the scan, turned and shifted, so no two stones match and no joint is crossed.
// Nothing is added to the lit programs, and if the files do not load the generators draw as they did.
import { Texture, DataTexture, RGBAFormat, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

/** scan → the scan whose height it uses (polished stones were scanned flat) */
const HEIGHT_OF = { cream: 'dressed', veined: 'dressed', bedded: 'dressed' };
const neutral = new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, RGBAFormat);
neutral.needsUpdate = true;
export const NO_SCAN = { a: neutral, h: neutral };

const loaded = new Map();   // file → Promise<Texture | null>
function load(file, anisotropy) {
  let p = loaded.get(file);
  if (!p) {
    p = (async () => {
      const r = await fetch(`${import.meta.env?.BASE_URL ?? '/'}assets/scan/${file}.webp`);
      if (!r.ok) throw new Error(`${r.status} ${file}`);
      const t = new Texture(await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }));
      t.wrapS = t.wrapT = RepeatWrapping;
      t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
      t.anisotropy = anisotropy;
      t.flipY = false;
      t.name = `scan:${file}`;
      t.needsUpdate = true;
      return t;
    })().catch((e) => { console.warn('[mats] scan not loaded, generated surface kept', e); return null; });
    loaded.set(file, p);
  }
  return p;
}

/** load the scans; resolves to id → { a, h } (missing files: the neutral texture) */
export async function loadScans(ids, px, anisotropy = 2) {
  const out = {};
  await Promise.all([...new Set(ids)].map(async (id) => {
    const [a, h] = await Promise.all([load(`${id}-${px}a`, anisotropy), load(`${HEIGHT_OF[id] || id}-${px}h`, anisotropy)]);
    out[id] = { a: a || neutral, h: h || neutral };
  }));
  return out;
}
