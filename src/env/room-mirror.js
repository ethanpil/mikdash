// What the Kodesh's gold mirrors on tiers without live room probes (low, phones): one 4 KB picture of the room as its
// middle sees it, by day and by lamplight (made by tools/bake/room-mirror.mjs from the medium tier's own probe). Until it lands,
// and if it does not, the gold mirrors an even room.
import { Texture, RepeatWrapping, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, ShaderLib } from 'three';

export function createRoomMirror() {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,128,0)'; // √(1 / 4): the room's mean
  g.fillRect(0, 0, 1, 1);
  const tex = new Texture(c);
  tex.clone = () => tex; // three clones a built-in material's uniforms: one texture for all of them
  tex.name = 'env:room-mirror';
  tex.colorSpace = NoColorSpace;
  tex.flipY = false;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = ClampToEdgeWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  for (const lib of [ShaderLib.standard, ShaderLib.physical]) if (lib?.uniforms) lib.uniforms.mkRoomTex = { value: tex };
  const ready = fetch(`${import.meta.env?.BASE_URL ?? '/'}assets/room/kodesh.webp`)
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
    .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
    .then((img) => { tex.dispose(); tex.image = img; tex.needsUpdate = true; return true; })
    .catch((e) => { console.warn('[env] room mirror unavailable', e); return false; });
  return { texture: tex, ready: () => ready };
}
