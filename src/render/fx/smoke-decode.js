// Decode the simulated smoke (tools/bake/smoke.py: a greyscale WebP atlas) into the layers of fx/smoke-sim.js's array
// texture. No three, no DOM: smoke.worker.js runs it with an OffscreenCanvas; else it runs on the main thread.
//   wood.webp: four planes stacked, each `cols` frames a row → RGBA8 layers (√ depth, √ front light, √ top light, side)
import { assertReadable } from '../../core/canvas-read.js';

/** base: the directory of the files; makeCanvas(w, h) → a canvas. Resolves { info, wood }. */
export async function decodeSmoke(base, makeCanvas) {
  const get = async (name) => {
    const res = await fetch(new URL(name, base).href);
    if (!res.ok) throw new Error(`${res.status} ${name}`);
    return res;
  };
  const [info, bitmap] = await Promise.all([
    get('smoke.json').then((r) => r.json()),
    get('wood.webp').then(async (r) => createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })),
  ]);
  const canvas = makeCanvas(bitmap.width, bitmap.height);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  assertReadable(g);   // else the noise column stays
  g.drawImage(bitmap, 0, 0);
  const px = g.getImageData(0, 0, bitmap.width, bitmap.height).data, width = bitmap.width;
  bitmap.close();
  const W = info.wood;
  const wood = new Uint8Array(W.w * W.h * W.frames * 4);
  const plane = Math.ceil(W.frames / W.cols) * W.h;
  for (let c = 0; c < 4; c++) {
    for (let f = 0; f < W.frames; f++) {
      let from = ((c * plane + Math.floor(f / W.cols) * W.h) * width + (f % W.cols) * W.w) * 4;
      let at = f * W.w * W.h * 4 + c;
      for (let y = 0; y < W.h; y++, from += width * 4) for (let x = 0; x < W.w; x++, at += 4) wood[at] = px[from + x * 4];
    }
  }
  return { info, wood };
}
