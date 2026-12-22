// The soft marker on the ground where you are walking to: a ring drawn in the page, laid flat by the view's own angle.
import { Vector3 } from 'three';
import { h } from '../dom.js';
import { m2w } from '../../core/units.js';

export function createGoal(app) {
  const { ctx } = app;
  const el = h('div.mk-goal', { 'aria-hidden': 'true', hidden: true }, h('i'));
  const p = new Vector3(), v = new Vector3();
  let key = null, on = false;
  return {
    el,
    tick() {
      const trip = app.travel.trip;
      const to = trip && trip.way !== 'instant' ? trip.to : null;
      if (!to || !Number.isFinite(to[2])) { if (on) { on = false; el.hidden = true; } key = null; return; }
      if (key !== trip.key) { key = trip.key; p.copy(m2w(to[0], to[1], to[2])); }
      const cam = ctx.camera;
      const dx = p.x - cam.position.x, dy = p.y - cam.position.y, dz = p.z - cam.position.z;
      const d = Math.hypot(dx, dy, dz);
      v.copy(p).project(cam);
      const show = v.z < 1 && d > 1.2 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      if (show !== on) { on = show; el.hidden = !show; }
      if (!show) return;
      const px = Math.max(16, Math.min(110, (0.9 / d) * innerHeight / 2 / Math.tan((cam.fov * Math.PI) / 360)));
      const flat = Math.max(0.18, Math.min(1, Math.abs(dy) / d));
      el.style.transform = `translate(${((v.x + 1) * 0.5 * innerWidth).toFixed(1)}px, ${((1 - v.y) * 0.5 * innerHeight).toFixed(1)}px) scale(${(px / 50).toFixed(3)}, ${((px / 50) * flat).toFixed(3)})`;
    },
  };
}
