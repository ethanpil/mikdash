// The photo's ray-tracing structure: a bounding-volume tree over the snapshot's triangles, built by bvh.worker.js
// (three-mesh-bvh stays out of the photo's own chunk: sharing it with the player's would split the boot's files anew).

export const NODE_W = 4096;          // node texture: 2 texels a node
export const TRI_ROW = 1365;         // triangle texture: 3 texels a triangle, TRI_ROW triangles a row
export const TRI_W = TRI_ROW * 3;
export const STACK = 48;             // the shader's traversal stack

/** build off the main thread (the arrays go to the worker); `signal` aborts. Resolves to buildBVH's result (bvh.worker.js) */
export async function buildAsync(pos, pack, signal = null) {
  const worker = new Worker(new URL('./bvh.worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const end = (fn, v) => { worker.terminate(); signal?.removeEventListener('abort', stop); fn(v); };
    const stop = () => end(reject, new DOMException('left the photo', 'AbortError'));
    signal?.addEventListener('abort', stop);
    worker.onmessage = (e) => (e.data.error ? end(reject, new Error(e.data.error)) : end(resolve, e.data));
    worker.onerror = (e) => end(reject, new Error(e.message || 'the photo worker failed'));
    if (signal?.aborted) { stop(); return; }
    worker.postMessage({ pos, pack }, [pos.buffer, pack.buffer]);
  });
}
