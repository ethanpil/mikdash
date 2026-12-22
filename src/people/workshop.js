// The worker that reads the prepared parts and builds the figures from them (build.worker.js): 40 to 460 ms a figure, which
// on the page's own thread would be felt as a hitch. null where there are no module workers; a job that fails is refused,
// and the page then does it itself.
//
//   const shop = openWorkshop();   await shop.read(level, url)   await shop.build(key, lod, level)   shop.close()
import { AMAH_KEY } from '../core/units.js';
import { fromData } from './build.js';

export function openWorkshop() {
  if (typeof Worker === 'undefined') return null;
  let worker, n = 0, dead = false;
  // (the worker has no page URL or storage: it reads the amah standard from its name, core/units.js)
  try { worker = new Worker(new URL('./build.worker.js', import.meta.url), { type: 'module', name: `mikdash-figures amah=${AMAH_KEY}` }); } catch { return null; }
  const open = new Map();
  const close = () => {
    dead = true;
    worker.terminate();
    for (const { reject } of open.values()) reject(new Error('the figures\' worker is closed'));
    open.clear();
  };
  worker.onmessage = ({ data: { id, data, error } }) => {
    const j = open.get(id);
    open.delete(id);
    if (error) j?.reject(new Error(error)); else j?.resolve(data);
  };
  worker.onerror = (e) => { e.preventDefault?.(); close(); };
  const ask = (job, args) => new Promise((resolve, reject) => {
    if (dead) { reject(new Error('the figures\' worker is closed')); return; }
    open.set(++n, { resolve, reject });
    worker.postMessage({ id: n, job, args });
  });
  return { close, read: (level, url) => ask('read', { level, url }), build: (key, lod, level) => ask('build', { key, lod, level }).then(fromData) };
}
