// fx/smoke-sim.js's decoding, off the main thread. One job: { base, flame? }.
import { decodeSmoke, decodeFlame } from './smoke-decode.js';

self.onmessage = async (e) => {
  try {
    const out = await (e.data.flame ? decodeFlame : decodeSmoke)(e.data.base, (w, h) => new OffscreenCanvas(w, h));
    self.postMessage(out, [(out.wood || out.flame).buffer]);
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
