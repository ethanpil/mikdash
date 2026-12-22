// Mixes the baked light terms (env/gi.js) for the current Sun or Moon. Runs off the main thread: it decodes the terms it is
// asked for (greyscale WebP: tools/bake/gi-pack.py), keeps them, and returns the two halves of the shader's 3D texture.
import { assertReadable } from '../core/canvas-read.js';

let meta = null, base = '';
const terms = new Map();   // index → Promise<Uint8Array> (4 bands: sqrt a, b / a …)

async function load(t) {
  const r = await fetch(`${base}t${t}.webp`);
  if (!r.ok) throw new Error(`${r.status} t${t}`);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true });
  assertReadable(g);
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const px = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(px.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4];
  return out;
}
const term = (t) => {
  let p = terms.get(t);
  if (!p) { p = load(t); terms.set(t, p); p.catch(() => terms.delete(t)); }
  return p;
};

/** Σ weight × term → RGBA8 in the texture's order (x, y, z), normalised to its own maximum; returns that maximum */
async function mix(list) {
  const [nx, ny, nz] = meta.dims, n = nx * ny * nz;
  const A = new Float32Array(n * 4);
  const src = await Promise.all(list.map(([t]) => term(t)));
  list.forEach(([t, w], k) => {
    const d = src[k], m = (meta.max[t] * w) / 65025;
    for (let i = 0; i < n; i++) {
      const a = d[i] * d[i] * m;
      A[i * 4] += a;
      A[i * 4 + 1] += a * (d[n + i] * (4 / 255) - 2);
      A[i * 4 + 2] += a * (d[2 * n + i] * (4 / 255) - 2);
      A[i * 4 + 3] += a * (d[3 * n + i] * (4 / 255) - 2);
    }
  });
  let max = 1e-9;
  for (let i = 0; i < n; i++) if (A[i * 4] > max) max = A[i * 4];
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n * 4; i += 4) {
    const a = A[i], q = a > 1e-9 ? 63.75 / a : 0;
    out[i] = Math.sqrt(a / max) * 255 + 0.5;
    out[i + 1] = Math.max(0, Math.min(255, A[i + 1] * q + 128));
    out[i + 2] = Math.max(0, Math.min(255, A[i + 2] * q + 128));
    out[i + 3] = Math.max(0, Math.min(255, A[i + 3] * q + 128));
  }
  return { out, max };
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') { meta = m.meta; base = m.base; return; }
    const { out, max } = await mix(m.terms);
    postMessage({ id: m.id, data: out, max }, [out.buffer]);
    for (const t of m.next || []) term(t).catch(() => {});   // the terms the Sun is moving toward
  } catch (err) { postMessage({ id: m.id, error: String(err) }); }
};
