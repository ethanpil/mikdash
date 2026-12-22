// Builds the photo's tree with three-mesh-bvh (SAH) and packs it into the two flat float arrays the tracing shader reads.
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { NODE_W, TRI_ROW, TRI_W, STACK } from './bvh.js';

/**
 * @param {Float32Array} pos  9 floats a triangle (relative to the camera, world axes)
 * @param {Uint32Array} pack  2 a triangle: [colour, surface], both below 2^24 (exact in a float)
 * @returns {{ nodes: Float32Array, nodeH: number, tris: Float32Array, triH: number, count: number, nodeCount: number }}
 *   nodes: [min.xyz, a][max.xyz, b]: inner node a = right child (the left one follows it), b = 0; leaf a = first triangle,
 *   b = triangle count. tris: [v0, colour][v1, surface][v2, 0], in leaf order.
 */
function buildBVH(pos, pack) {
  const count = pos.length / 9;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  const bvh = new MeshBVH(g, { strategy: SAH, targetLeafSize: 3, maxDepth: STACK - 6, verbose: false, setBoundingBox: false });
  const root = bvh._roots[0];
  const f = new Float32Array(root), u = new Uint32Array(root), u16 = new Uint16Array(root);
  const n = f.length / 8;
  const nodeH = Math.max(1, Math.ceil((n * 2) / NODE_W));
  const nodes = new Float32Array(NODE_W * nodeH * 4);
  for (let i = 0; i < n; i++) {
    const s = i * 8;
    const leaf = u16[s * 2 + 15] === 0xffff;
    nodes[s] = f[s]; nodes[s + 1] = f[s + 1]; nodes[s + 2] = f[s + 2];
    nodes[s + 3] = leaf ? u[s + 6] : i + u[s + 6];
    nodes[s + 4] = f[s + 3]; nodes[s + 5] = f[s + 4]; nodes[s + 6] = f[s + 5];
    nodes[s + 7] = leaf ? u16[s * 2 + 14] : 0;
  }
  const index = g.index.array;
  const triH = Math.max(1, Math.ceil(count / TRI_ROW));
  const tris = new Float32Array(TRI_W * triH * 4);
  for (let i = 0; i < count; i++) {
    const t = (index[i * 3] / 3) | 0; // (the build moves whole triangles)
    const s = t * 9, d = i * 12;
    for (let k = 0; k < 3; k++) {
      // vertex order inside a triangle does not matter: both sides are hit
      tris[d + k * 4] = pos[s + k * 3]; tris[d + k * 4 + 1] = pos[s + k * 3 + 1]; tris[d + k * 4 + 2] = pos[s + k * 3 + 2];
    }
    tris[d + 3] = pack[t * 2]; tris[d + 7] = pack[t * 2 + 1];
  }
  return { nodes, nodeH, tris, triH, count, nodeCount: n };
}

self.onmessage = (e) => {
  try {
    const r = buildBVH(e.data.pos, e.data.pack);
    self.postMessage(r, [r.nodes.buffer, r.tris.buffer]);
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
