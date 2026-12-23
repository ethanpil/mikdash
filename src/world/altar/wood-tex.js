// The firewood's prepared atlas (tools/bake/firewood.py → public/assets/fire/): put on the 'firewood' material after the first
// view (a screenshot: at once). Until then, and if a file fails, the generated walnut bark stays.
import { Texture, RGFormat, SRGBColorSpace, NoColorSpace, RepeatWrapping, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { WOOD } from './woodpile.js';

const load = async (name, srgb, aniso) => {
  const r = await fetch(new URL(`${import.meta.env?.BASE_URL || './'}assets/fire/${name}.webp`, document.baseURI));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const t = new Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.name = `fire:${name}`;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.flipY = false;
  if (/-nrm$/.test(name)) t.format = RGFormat;      // (two channels, as the baked normals are: four would be a second program)
  t.wrapS = RepeatWrapping; t.wrapT = ClampToEdgeWrapping;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  t.anisotropy = aniso;
  t.repeat.set(1 / WOOD.size, 1 / WOOD.high);
  t.needsUpdate = true;
  return t;
};

export function dressWood(ctx, m) {
  if (!m?.map || !globalThis.fetch || ctx.params?.raw?.get?.('mattex') === '0') return Promise.resolve();
  let tex = null;
  const put = () => { if (tex) { [m.map, m.normalMap] = tex; m.roughnessMap = m.aoMap = tex[2]; } };
  const go = () => {
    // (the finer tiers: half as fine again)
    const a = Math.min(8, ctx.quality?.anisotropy || 2), f = (ctx.quality?.textureSize || 0) >= 2048 ? 'wood2' : 'wood';
    return Promise.all([load(`${f}-col`, true, a), load(`${f}-nrm`, false, a), load('wood-orm', false, 1)]).then((t) => { tex = t; put(); }, (e) => console.warn('[altar] firewood textures', e));
  };
  ctx.bus?.on?.('quality:change', () => setTimeout(put, 0));   // (the library sets its own maps again)
  if (ctx.params?.shot) return go();
  return new Promise((ok) => ctx.bus?.on?.('firstFrame', () => setTimeout(() => ok(go()), 1200)) ?? ok(go()));
}
