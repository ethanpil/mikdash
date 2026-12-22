// fx/smoke-sim.js's decoding, off the main thread. One job: { base }.
import { decodeSmoke } from './smoke-decode.js';

self.onmessage = async (e) => {
  try {
    const out = await decodeSmoke(e.data.base, (w, h) => new OffscreenCanvas(w, h));
    self.postMessage(out, [out.wood.buffer]);
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
