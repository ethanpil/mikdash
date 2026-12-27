// How near a map that goes with the visitor stands: near enough to read the names of the place they are in and of what
// lies round it, and never so near, out on the open Mount, that no wall is in sight.

/** amot from a point to the nearest edge of a rectangle (inside it too) */
const toEdge = (r, X, Y) => {
  const dx = Math.max(r[0][0] - X, 0, X - r[1][0]), dy = Math.max(r[0][1] - Y, 0, Y - r[1][1]);
  return dx || dy ? Math.hypot(dx, dy) : Math.min(X - r[0][0], r[1][0] - X, Y - r[0][1], r[1][1] - Y);
};
const inside = (r, X, Y) => X > r[0][0] && X < r[1][0] && Y > r[0][1] && Y < r[1][1];

const COURTS_AT = 0.55;    // from this scale the courts have names of their own (px an amah)
const BEYOND = 16;         // amot shown outside the Temple's wall to one who stands inside it
/**
 * The view round a visitor at (X, Y) on a map whose half is `half` px → { X, Y, k }; best: how near among the courts.
 * Near an outer wall it leans inward. Outside the Temple it leans toward it, so that its courts are in sight with their names wherever they can be; farther
 * off it shows the nearest wall and gates of the Mount.
 */
export function nearView(model, X, Y, half, best) {
  const r = model.temple;
  if (inside(r, X, Y)) {
    // (by an outer wall it leans inward: beyond it lies bare ground with nothing to read)
    const reach = half / best, lean = (v, a, b) => Math.max(v - reach / 2, Math.min(v + reach / 2, a + reach < b - reach ? Math.max(a + reach, Math.min(b - reach, v)) : (a + b) / 2));
    return { X: lean(X, r[0][0] - BEYOND, r[1][0] + BEYOND), Y: lean(Y, r[0][1] - BEYOND, r[1][1] + BEYOND), k: best };
  }
  const d = toEdge(r, X, Y), dm = Math.abs(toEdge(model.presets.mount.rect, X, Y)), kt = Math.min(best, (half * 1.45) / (d + 45));
  if (kt < COURTS_AT && dm + 34 < d) return { X, Y, k: Math.max(Math.min(best, half / 250), Math.min(best, half / (dm + 34))) };
  // (toward the floor of the nearest court, not its wall)
  const to = [Math.max(r[0][0] + 50, Math.min(r[1][0] - 50, X)), Math.max(r[0][1] + 50, Math.min(r[1][1] - 50, Y))], s = Math.min(1, (half * 0.5) / kt / Math.max(1, Math.hypot(to[0] - X, to[1] - Y)));
  return { X: X + (to[0] - X) * s, Y: Y + (to[1] - Y) * s, k: kt };
}

/** the point `far` amot along a way from its beginning (its end, where that is nearer) */
export function alongPath(path, far) {
  let left = far, p = path[0];
  for (let i = 1; i < path.length; i++) {
    const q = path[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d >= left) return [p[0] + ((q[0] - p[0]) * left) / d, p[1] + ((q[1] - p[1]) * left) / d];
    left -= d; p = q;
  }
  return p;
}
