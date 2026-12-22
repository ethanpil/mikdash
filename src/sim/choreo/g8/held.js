// Things that move every frame with the man who holds or waves them, where one prop in one hand is not enough: the two
// lambs and the loaves on both forearms, the golden table between four men.
import { AMAH } from '../../../core/units.js';

const DEG = Math.PI / 180;
/** free props placed by hand each frame: held.put(i, X, Y, Z, h) shows one, held.clear() before a frame hides the rest */
export class Held {
  constructor(ctx, names) {
    this.items = names.map((n, i) => { let a = null; try { a = ctx.people?.spawnProp?.(n, { seed: 0x9700 + i }) || null; } catch { a = null; } a?.setVisible(false); return { a, vis: false, want: false }; });
  }
  begin() { for (const s of this.items) s.want = false; return this; }
  put(i, X, Y, Z, h = 0, tilt = 0) {
    const s = this.items[i];
    if (!s?.a) return this;
    s.want = true;
    s.a.setSite(X, Y, Z); s.a.setHeading(h);
    if (tilt) { const o = s.a.object3D; o.rotation.order = 'YXZ'; o.rotation.x = tilt; o.updateMatrix(); o.updateMatrixWorld(true); }
    return this;
  }
  end() { for (const s of this.items) if (s.a && s.vis !== s.want) { s.vis = s.want; s.a.setVisible(s.want); } return this; }
  hide() { return this.begin().end(); }
}
/** the site point fwd and right metres from a man at p facing h, up metres over his floor */
export const from = (p, h, fwd, right, up = 0) => {
  const s = Math.sin(h * DEG), c = Math.cos(h * DEG);
  return [p[0] + (s * fwd + c * right) / AMAH, p[1] + (c * fwd - s * right) / AMAH, p[2] + up / AMAH];
};
