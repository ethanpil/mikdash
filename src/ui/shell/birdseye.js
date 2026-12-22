// "Bird's-eye": the fly camera, framed well: above the outskirts of the Azarah on the side you stand on, looking down on
// the altar and the Sanctuary. Back to walking returns you to the spot you left.
import { m2w, w2m } from '../../core/units.js';

const AIM = [215, 330.5, 20];       // between the altar and the Ulam
const OUT = 230, UP = 165;          // amot from the aim, and above it

export function createBirdseye(app) {
  const { ctx } = app;
  let left = null; // where the visitor stood
  let rising = false;
  return {
    get on() { return ctx.player?.mode === 'fly'; },
    async up() {
      const P = ctx.player;
      if (!P || P.mode === 'fly') return;
      const s = w2m(P.position);
      rising = true;
      left = { at: [s.X, s.Y, s.Z], heading: P.heading, pitch: P.pitch };
      P.cancel?.();
      let dx = s.X - AIM[0], dy = s.Y - AIM[1];
      const d = Math.hypot(dx, dy);
      // near the middle, or behind the Sanctuary: from the east, the side everything faces
      if (d < 60 || dx < -60) { dx = 1; dy = -0.35; }
      const k = OUT / Math.hypot(dx, dy);
      await app.fade(1, 220);
      P.teleport({ pos: [AIM[0] + dx * k, AIM[1] + dy * k, AIM[2] + UP] });
      rising = false;
      const q = app.travel.lookAtWorld(m2w(...AIM));
      if (q) P.setLook(q.heading, q.up);
      await app.fade(0, 380);
    },
    async down() {
      const P = ctx.player;
      if (!P || P.mode !== 'fly') return;
      if (!left) { P.setMode('walk'); return; }
      const l = left;
      left = null;
      await app.fade(1, 220);
      P.setMode('walk');
      P.teleport({ at: l.at });
      P.setLook(l.heading, l.pitch);
      await app.fade(0, 380);
    },
    /** each frame on foot: a flight ended by the F key, a tour or a moment leaves no spot to go back to */
    onFoot() { if (!rising) left = null; },
    toggle() { return this.on ? this.down() : this.up(); },
  };
}
