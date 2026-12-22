// Decode one prepared cumulus sky (tools/bake/clouds.py: two greyscale WebP atlases) into the two RGBA8 arrays env/clouds.js
// uploads. No three, no DOM: clouds.worker.js runs it with an OffscreenCanvas; clouds.js falls back to the main thread.
//   a: N × 3N, top to bottom: alpha, ambient, sunlight from the zenith           → A = (alpha, ambient, zenith, 255)
//   b: 2N × 2N: sunlight from low in the E, S (top), W, N (bottom)               → B = (E, S, W, N)
import { assertReadable } from '../core/canvas-read.js';

/** urls: [a, b]; makeCanvas(w, h) → a canvas with a 2d context. Resolves { a, b, size }. */
export async function decodeSky(urls, makeCanvas) {
  const bitmaps = await Promise.all(urls.map(async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  }));
  const size = bitmaps[0].width;
  const canvas = makeCanvas(size, size);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  assertReadable(g);   // else no cumulus: a clear sky is better than noise
  const a = new Uint8Array(size * size * 4), b = new Uint8Array(size * size * 4);
  const tile = (bitmap, x, y, out, channel) => {
    g.drawImage(bitmap, x, y, size, size, 0, 0, size, size);
    const px = g.getImageData(0, 0, size, size).data;
    for (let i = 0; i < size * size; i++) out[i * 4 + channel] = px[i * 4];
  };
  for (let c = 0; c < 3; c++) tile(bitmaps[0], 0, c * size, a, c);
  for (let c = 0; c < 4; c++) tile(bitmaps[1], (c % 2) * size, (c >> 1) * size, b, c);
  for (const bm of bitmaps) bm.close();
  // the compression's faint ringing in the clear sky would lay a veil over it
  for (let i = 0; i < size * size; i++) { if (a[i * 4] <= 2) a[i * 4] = 0; a[i * 4 + 3] = 255; }
  return { a, b, size };
}
